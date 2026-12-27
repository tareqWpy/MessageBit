import logging
import os
import secrets
import sys
import threading
import time
import webbrowser

import uvicorn

import config as appconfig
import i18n
import winutil
from core.protocol import Modem
from core.mock import MockModem
from service.store import Store
from service.poller import Poller
from service.presence import should_suppress, attending
from ui.server import create_app
from notify import notify
from notifier import Notifier, NotifyApi
from version import APP_NAME, APP_VERSION


NOTIFY_WINDOW_TITLE = "MessageBitNotify"
MUTEX_NAME = "MessageBit_SingleInstance"


log = logging.getLogger("messagebit.app")
WINDOW_TITLE = "{} {}".format(APP_NAME, APP_VERSION)


def resource_path(rel):
    base = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(base, rel)


def style_titlebar(ui_state):
    if not sys.platform.startswith("win"):
        return
    hwnd = 0
    for _ in range(60):
        hwnd = winutil.find_window(WINDOW_TITLE)
        if hwnd:
            break
        time.sleep(0.1)
    if not hwnd:
        log.warning("titlebar: window not found")
        return
    theme = ui_state.get("theme") or "dark"
    winutil.apply_app_mode(theme)
    for _ in range(12):
        winutil.apply_titlebar_attrs(hwnd, ui_state.get("theme") or "dark")
        time.sleep(0.4)
    log.info("titlebar styled (%s)", ui_state.get("theme") or "dark")


def style_notify_window(notifier):
    if not sys.platform.startswith("win"):
        return
    try:
        hwnd = 0
        for _ in range(80):
            hwnd = winutil.find_window(NOTIFY_WINDOW_TITLE)
            if hwnd:
                break
            time.sleep(0.1)
        if not hwnd:
            log.warning("notify window not found for styling")
            return
        winutil.set_tool_window_style(hwnd)
        notifier.set_hwnd(hwnd)
        log.info("notify window styled")
        for _ in range(100):
            if notifier._loaded:
                break
            time.sleep(0.1)
        notifier.prime()
        notifier.ready = True
        log.info("notify window primed")
    except Exception:
        log.warning("notify window styling failed", exc_info=True)


def setup_logging():
    handlers = [logging.FileHandler(appconfig.log_path(), encoding="utf-8")]
    if sys.stdout is not None:
        handlers.append(logging.StreamHandler(sys.stdout))
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
        handlers=handlers,
    )


class Server(uvicorn.Server):
    def install_signal_handlers(self):
        pass


def build_context():
    cfg = appconfig.load()
    store = Store(appconfig.db_path())
    if cfg.get("use_mock"):
        modem = MockModem()
    else:
        modem = Modem(cfg["modem_ip"], cfg["modem_user"], cfg["modem_pass"])

    ui_state = {
        "hidden": False,
        "focused": True,
        "active": None,
        "last_activity": time.time(),
        "presence_ts": time.time(),
    }

    def probe():
        if sys.platform.startswith("win"):
            focused_win, idle_win = winutil.win_probe(NOTIFY_WINDOW_TITLE)
            idle_seconds = idle_win if idle_win is not None \
                else max(0.0, time.time() - ui_state.get("last_activity", 0))
            if focused_win is None:
                focused = bool(ui_state.get("focused", True)) and not ui_state.get("hidden")
            else:
                focused = focused_win
            return focused, idle_seconds
        focused = bool(ui_state.get("focused", True)) and not ui_state.get("hidden")
        idle_seconds = max(0.0, time.time() - ui_state.get("last_activity", 0))
        return focused, idle_seconds

    def attending_now():
        focused, idle_seconds = probe()
        return attending(focused, idle_seconds, cfg.get("idle_notify_seconds", 30))

    ui_state["probe"] = probe
    ui_state["attending_now"] = attending_now

    notifier = Notifier(cfg, ui_state)
    ui_state["notifier"] = notifier

    def on_new(messages):
        contacts = store.contacts_map()
        focused, idle_seconds = probe()
        threshold = cfg.get("idle_notify_seconds", 30)
        presence_age = time.time() - ui_state.get("presence_ts", 0)
        log.info(
            "on_new: %d msg(s) focused=%s idle=%.0fs active=%s age=%.0fs thr=%ds",
            len(messages), focused, idle_seconds, ui_state.get("active"), presence_age, threshold,
        )
        for message in messages:
            number = message.get("number", "")
            suppressed = should_suppress(focused, ui_state.get("active"), number,
                                         idle_seconds, threshold, presence_age)
            muted = store.is_muted(number)
            blocked = store.is_blocked(number)
            if suppressed or muted or blocked:
                log.info("skip notify num=%s suppressed=%s muted=%s blocked=%s",
                         number, suppressed, muted, blocked)
                continue
            name = contacts.get(number, number) or i18n.t(cfg.get("language", "fa"), "label.unknown")
            body = message.get("content", "")
            log.info("notifying new message from %s", name)
            unread = store.unread_count_for(number)
            delivered = False
            try:
                delivered = notifier.push(number, name, body[:200], message.get("ts"),
                                          unread, store.get_avatar(number))
            except Exception:
                log.warning("custom notify failed", exc_info=True)
                delivered = False
            if not delivered:
                notify("{}".format(name), body[:150], sound=cfg.get("notify_sound", True))

    poller = Poller(
        modem,
        store,
        mode=cfg.get("poll_mode"),
        interval=cfg["poll_interval"],
        active_interval=cfg.get("active_poll_interval", 5),
        max_interval=cfg.get("max_poll_interval", 60),
        maintenance_interval=cfg.get("maintenance_interval", 30),
        auto_delete=cfg["auto_delete"],
        keep_on_device=cfg["keep_on_device"],
        drain_outbox=cfg["drain_outbox"],
        keep_sent_on_device=cfg["keep_sent_on_device"],
        on_new=on_new,
        presence=ui_state,
    )
    return {
        "config": cfg,
        "store": store,
        "modem": modem,
        "poller": poller,
        "token": secrets.token_urlsafe(32),
        "ui_state": ui_state,
    }


def build_tray_menu(lang, on_open, on_quit):
    import pystray
    return pystray.Menu(
        pystray.MenuItem(i18n.t(lang, "tray.open"), lambda icon, item: on_open(), default=True),
        pystray.MenuItem(i18n.t(lang, "tray.quit"), lambda icon, item: on_quit(icon)),
    )


def install_tray_rtl(get_lang):
    if not sys.platform.startswith("win"):
        return
    try:
        from pystray._util import win32
    except Exception:
        return
    original = getattr(win32, "TrackPopupMenuEx", None)
    if original is None or getattr(original, "_mb_wrapped", False):
        return
    tpm_layout_rtl = 0x8000

    def wrapped(hMenu, fuFlags, x, y, hwnd, lptpm):
        try:
            if get_lang() == "fa":
                fuFlags |= tpm_layout_rtl
        except Exception:
            pass
        return original(hMenu, fuFlags, x, y, hwnd, lptpm)

    wrapped._mb_wrapped = True
    win32.TrackPopupMenuEx = wrapped


def make_tray(on_open, on_quit, lang="fa"):
    try:
        import pystray
        from PIL import Image, ImageDraw
    except Exception:
        return None

    icon_path = resource_path(os.path.join("assets", "icon.png"))
    if os.path.exists(icon_path):
        image = Image.open(icon_path)
    else:
        image = Image.new("RGB", (64, 64), (15, 17, 21))
        draw = ImageDraw.Draw(image)
        draw.rectangle([14, 20, 50, 44], outline=(59, 130, 246), width=3)
        draw.polygon([(24, 44), (24, 54), (34, 44)], fill=(59, 130, 246))

    icon = pystray.Icon("messagebit", image, WINDOW_TITLE,
                        build_tray_menu(lang, on_open, on_quit))
    return icon


def main():
    setup_logging()
    if not winutil.acquire_single_instance(MUTEX_NAME):
        winutil.activate_existing(WINDOW_TITLE)
        return
    ctx = build_context()
    cfg = ctx["config"]
    host = cfg["web_host"]
    port = cfg["web_port"]
    url = "http://{}:{}".format(host, port)

    app = create_app(ctx)
    server = Server(uvicorn.Config(app, host=host, port=port, log_config=None, log_level="warning"))
    server_thread = threading.Thread(target=server.run, daemon=True)
    server_thread.start()

    for _ in range(50):
        if server.started:
            break
        time.sleep(0.1)

    ctx["poller"].start()

    stop_event = threading.Event()
    state = {"window": None}
    ui_state = ctx["ui_state"]

    def quit_app(icon=None):
        if stop_event.is_set():
            return
        stop_event.set()
        try:
            ctx["poller"].stop()
        except Exception:
            pass
        server.should_exit = True
        if icon is not None:
            try:
                icon.stop()
            except Exception:
                pass
        if state["window"] is not None:
            try:
                state["window"].destroy()
            except Exception:
                pass
        threading.Timer(1.5, lambda: os._exit(0)).start()

    def foreground_window():
        winutil.foreground(winutil.get_own_hwnd(NOTIFY_WINDOW_TITLE))

    def open_window():
        ui_state["hidden"] = False
        ui_state["focused"] = True
        ui_state["last_activity"] = time.time()
        ui_state["presence_ts"] = time.time()
        if state["window"] is not None:
            try:
                state["window"].show()
                try:
                    state["window"].maximize()
                except Exception:
                    pass
                foreground_window()
                return
            except Exception:
                pass
        webbrowser.open(url)

    icon = make_tray(open_window, quit_app, cfg.get("language", "fa"))
    install_tray_rtl(lambda: cfg.get("language", "fa"))

    def apply_language(lang):
        if icon is None:
            return
        try:
            icon.menu = build_tray_menu(lang, open_window, quit_app)
            icon.update_menu()
        except Exception:
            log.warning("apply_language failed", exc_info=True)

    ui_state["apply_language"] = apply_language

    try:
        import webview

        class Api:
            def toggle_fullscreen(self):
                try:
                    state["window"].toggle_fullscreen()
                except Exception:
                    pass

            def maximize(self):
                try:
                    state["window"].maximize()
                except Exception:
                    pass

        window = webview.create_window(
            WINDOW_TITLE, url, width=1040, height=720, min_size=(900, 560), js_api=Api(),
            text_select=True,  # off by default; style.css limits it to the message text
        )
        state["window"] = window

        notifier = ui_state.get("notifier")
        if notifier is not None:
            try:
                notify_window = webview.create_window(
                    NOTIFY_WINDOW_TITLE, url + "/notify",
                    width=360, height=88, x=-32000, y=0, min_size=(120, 1),
                    frameless=True, on_top=True, hidden=True, resizable=False,
                    background_color="#1f2c34", js_api=NotifyApi(notifier),
                )
                notifier.set_window(notify_window)
                notifier.set_main(window, open_window)

                def _on_notify_loaded():
                    notifier._loaded = True
                    log.info("notify page loaded")

                try:
                    notify_window.events.loaded += _on_notify_loaded
                except Exception:
                    notifier._loaded = True
                threading.Thread(
                    target=lambda: style_notify_window(notifier), daemon=True
                ).start()
            except Exception:
                log.warning("notify window creation failed", exc_info=True)

        def on_closing():
            ui_state["hidden"] = True
            window.hide()
            return False

        def on_minimized():
            ui_state["hidden"] = True
            ui_state["focused"] = False

        def on_restored():
            ui_state["hidden"] = False
            ui_state["focused"] = True
            ui_state["last_activity"] = time.time()
            ui_state["presence_ts"] = time.time()

        window.events.closing += on_closing
        for name, handler in (("minimized", on_minimized), ("restored", on_restored),
                              ("shown", on_restored)):
            try:
                getattr(window.events, name).__iadd__(handler)
            except Exception:
                pass
        if icon is not None:
            icon.run_detached()
        ui_state["apply_theme"] = lambda theme: winutil.apply_native_theme(theme, WINDOW_TITLE)
        threading.Thread(target=lambda: style_titlebar(ui_state), daemon=True).start()
        try:
            webview.start(gui="edgechromium")
        except Exception:
            webview.start()
        quit_app(icon)
    except Exception:
        if icon is not None:
            icon.run_detached()
        webbrowser.open(url)
        stop_event.wait()


if __name__ == "__main__":
    main()
