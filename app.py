import logging
import os
import secrets
import sys
import threading
import time
import webbrowser

import uvicorn

import config as appconfig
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


log = logging.getLogger("messagebit.app")
WINDOW_TITLE = "{} {}".format(APP_NAME, APP_VERSION)


def resource_path(rel):
    base = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(base, rel)


_mutex_handle = None


def acquire_single_instance():
    if not sys.platform.startswith("win"):
        return True
    import ctypes

    global _mutex_handle
    _mutex_handle = ctypes.windll.kernel32.CreateMutexW(None, False, "MessageBit_SingleInstance")
    if ctypes.windll.kernel32.GetLastError() == 183:
        return False
    return True


def activate_existing():
    if not sys.platform.startswith("win"):
        return
    try:
        import ctypes

        hwnd = ctypes.windll.user32.FindWindowW(None, WINDOW_TITLE)
        if hwnd:
            ctypes.windll.user32.ShowWindow(hwnd, 9)
            ctypes.windll.user32.SetForegroundWindow(hwnd)
    except Exception:
        pass


_own_hwnd = None


def _get_own_hwnd():
    global _own_hwnd
    import ctypes
    from ctypes import wintypes

    user32 = ctypes.windll.user32
    user32.IsWindow.argtypes = [wintypes.HWND]
    user32.IsWindow.restype = wintypes.BOOL
    if _own_hwnd and user32.IsWindow(_own_hwnd):
        return _own_hwnd

    pid = ctypes.windll.kernel32.GetCurrentProcessId()
    user32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
    user32.IsWindowVisible.argtypes = [wintypes.HWND]
    user32.IsWindowVisible.restype = wintypes.BOOL
    user32.GetWindowTextLengthW.argtypes = [wintypes.HWND]
    user32.GetWindowTextLengthW.restype = ctypes.c_int
    found = []

    WNDENUMPROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

    def _cb(hwnd, _lparam):
        wpid = wintypes.DWORD()
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(wpid))
        length = user32.GetWindowTextLengthW(hwnd)
        if wpid.value == pid and user32.IsWindowVisible(hwnd) and length > 0:
            buf = ctypes.create_unicode_buffer(length + 1)
            user32.GetWindowTextW(hwnd, buf, length + 1)
            if buf.value != NOTIFY_WINDOW_TITLE:
                found.append(hwnd)
        return True

    user32.EnumWindows(WNDENUMPROC(_cb), 0)
    _own_hwnd = found[0] if found else None
    return _own_hwnd


def win_probe():
    try:
        import ctypes
        from ctypes import wintypes

        user32 = ctypes.windll.user32
        kernel32 = ctypes.windll.kernel32
        kernel32.GetTickCount.restype = wintypes.DWORD

        class LASTINPUTINFO(ctypes.Structure):
            _fields_ = [("cbSize", wintypes.UINT), ("dwTime", wintypes.DWORD)]

        info = LASTINPUTINFO()
        info.cbSize = ctypes.sizeof(info)
        user32.GetLastInputInfo(ctypes.byref(info))
        idle_seconds = max(0.0, (int(kernel32.GetTickCount()) - int(info.dwTime)) / 1000.0)

        hwnd = _get_own_hwnd()
        if not hwnd:
            return None, idle_seconds
        user32.GetForegroundWindow.restype = wintypes.HWND
        user32.IsIconic.restype = wintypes.BOOL
        user32.IsIconic.argtypes = [wintypes.HWND]
        fg = user32.GetForegroundWindow()
        is_min = bool(user32.IsIconic(hwnd))
        focused = bool(fg) and int(hwnd) == int(fg) and not is_min
        return focused, idle_seconds
    except Exception:
        log.warning("win_probe failed", exc_info=True)
        return None, None


def _titlebar_colors(theme):
    if theme == "light":
        return ctypes_int(0), ctypes_int(0x00F7F5F4), ctypes_int(0x00211B11), ctypes_int(0x00EDE9E6)
    return ctypes_int(1), ctypes_int(0x00342C1F), ctypes_int(0x00EFEDE9), ctypes_int(0x003A3022)


def ctypes_int(value):
    import ctypes

    return ctypes.c_int(value)


def _apply_titlebar_attrs(hwnd, theme):
    import ctypes

    dwm = ctypes.windll.dwmapi
    dark, caption, text, border = _titlebar_colors(theme)
    for attr, val in ((20, dark), (35, caption), (36, text), (34, border)):
        try:
            dwm.DwmSetWindowAttribute(hwnd, attr, ctypes.byref(val), 4)
        except Exception:
            pass


def apply_app_mode(theme):
    if not sys.platform.startswith("win"):
        return
    try:
        import ctypes

        uxtheme = ctypes.windll.uxtheme
        set_mode = uxtheme[135]
        set_mode.argtypes = [ctypes.c_int]
        set_mode.restype = ctypes.c_int
        set_mode(2 if theme != "light" else 3)
        uxtheme[136]()
    except Exception:
        log.warning("app mode set failed", exc_info=True)


def apply_native_theme(theme):
    if not sys.platform.startswith("win"):
        return
    import ctypes

    apply_app_mode(theme)
    hwnd = ctypes.windll.user32.FindWindowW(None, WINDOW_TITLE)
    if hwnd:
        _apply_titlebar_attrs(hwnd, theme)


def style_titlebar(ui_state):
    if not sys.platform.startswith("win"):
        return
    import ctypes

    user32 = ctypes.windll.user32
    hwnd = 0
    for _ in range(60):
        hwnd = user32.FindWindowW(None, WINDOW_TITLE)
        if hwnd:
            break
        time.sleep(0.1)
    if not hwnd:
        log.warning("titlebar: window not found")
        return
    theme = ui_state.get("theme") or "dark"
    apply_app_mode(theme)
    for _ in range(12):
        _apply_titlebar_attrs(hwnd, ui_state.get("theme") or "dark")
        time.sleep(0.4)
    log.info("titlebar styled (%s)", ui_state.get("theme") or "dark")


def style_notify_window(notifier):
    if not sys.platform.startswith("win"):
        return
    try:
        import ctypes
        from ctypes import wintypes

        user32 = ctypes.windll.user32
        user32.GetWindowLongW.restype = ctypes.c_long
        user32.GetWindowLongW.argtypes = [wintypes.HWND, ctypes.c_int]
        user32.SetWindowLongW.restype = ctypes.c_long
        user32.SetWindowLongW.argtypes = [wintypes.HWND, ctypes.c_int, ctypes.c_long]

        hwnd = 0
        for _ in range(80):
            hwnd = user32.FindWindowW(None, NOTIFY_WINDOW_TITLE)
            if hwnd:
                break
            time.sleep(0.1)
        if not hwnd:
            log.warning("notify window not found for styling")
            return
        gwl_exstyle = -20
        ws_ex_toolwindow = 0x00000080
        ws_ex_noactivate = 0x08000000
        ws_ex_appwindow = 0x00040000
        current = user32.GetWindowLongW(hwnd, gwl_exstyle)
        new_style = (current | ws_ex_toolwindow | ws_ex_noactivate) & ~ws_ex_appwindow
        user32.SetWindowLongW(hwnd, gwl_exstyle, new_style)
        try:
            swp = 0x0001 | 0x0002 | 0x0004 | 0x0010 | 0x0020  # NOSIZE|NOMOVE|NOZORDER|NOACTIVATE|FRAMECHANGED
            user32.SetWindowPos(hwnd, 0, 0, 0, 0, 0, swp)
        except Exception:
            pass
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
            focused_win, idle_win = win_probe()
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
            name = contacts.get(number, number) or "ناشناس"
            body = message.get("content", "")
            log.info("notifying new message from %s", name)
            unread = store.unread_count_for(number)
            delivered = False
            try:
                delivered = notifier.push(number, name, body[:200], message.get("ts"), unread)
            except Exception:
                log.warning("custom notify failed", exc_info=True)
                delivered = False
            if not delivered:
                notify("{}".format(name), body[:150], sound=cfg.get("notify_sound", True))

    poller = Poller(
        modem,
        store,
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


def make_tray(on_open, on_quit):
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

    menu = pystray.Menu(
        pystray.MenuItem("باز کردن", lambda icon, item: on_open(), default=True),
        pystray.MenuItem("خروج", lambda icon, item: on_quit(icon)),
    )
    icon = pystray.Icon("messagebit", image, WINDOW_TITLE, menu)
    return icon


def main():
    setup_logging()
    if not acquire_single_instance():
        activate_existing()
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
        if not sys.platform.startswith("win"):
            return
        try:
            import ctypes

            hwnd = _get_own_hwnd()
            if hwnd:
                ctypes.windll.user32.SetForegroundWindow(hwnd)
        except Exception:
            pass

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

    icon = make_tray(open_window, quit_app)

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
            WINDOW_TITLE, url, width=1040, height=720, min_size=(900, 560), js_api=Api()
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
        ui_state["apply_theme"] = apply_native_theme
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
