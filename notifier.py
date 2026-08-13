import json
import logging
import sys

import winutil

log = logging.getLogger("messagebit.notifier")

CARD_MARGIN = 14
BOTTOM_GAP = 26
PARK_X = -32000
PARK_Y = 0


class Notifier:
    def __init__(self, config, ui_state=None):
        self.config = config
        self.ui_state = ui_state if ui_state is not None else {}
        self.window = None
        self.hwnd = None
        self.main_window = None
        self.main_opener = None
        self.ready = False
        self._loaded = False
        self._shown = False
        self._visible = False

    def set_window(self, window):
        self.window = window

    def set_hwnd(self, hwnd):
        self.hwnd = hwnd

    def set_main(self, window, opener):
        self.main_window = window
        self.main_opener = opener

    def available(self):
        return sys.platform.startswith("win") and self.window is not None and self.ready

    def push(self, number, name, text, ts=None, unread=None, avatar=None):
        if not self.config.get("notify_custom", True):
            return False
        if not self.available():
            return False
        payload = {
            "number": str(number or ""),
            "name": name or "",
            "text": text or "",
            "ts": ts,
            "unread": unread,
            "avatar": avatar,
            "theme": self.ui_state.get("theme") or "dark",
            "accent": self.ui_state.get("accent"),
            "duration": int(self.config.get("notify_duration", 6) or 6),
            "lang": self.config.get("language", "fa"),
        }
        script = "window.pushNotif(" + json.dumps(payload, ensure_ascii=False) + ")"
        try:
            self.window.evaluate_js(script)
        except Exception:
            log.warning("push evaluate_js failed", exc_info=True)
            return False
        log.info("custom notify pushed num=%s", payload["number"])
        if self.config.get("notify_sound", True):
            winutil.play_sound()
        return True

    def prime(self):
        window = self.window
        if window is None:
            return
        try:
            window.move(PARK_X, PARK_Y)
            window.show()
            self._shown = True
            self._visible = False
        except Exception:
            log.warning("prime failed", exc_info=True)

    def _corner(self, w_log, h_log, scale):
        area = winutil.work_area()
        right = int(area.right / scale)
        top = int(area.top / scale)
        bottom = int(area.bottom / scale)
        x = right - w_log - CARD_MARGIN
        if self.config.get("notify_position", "top-right") == "bottom-right":
            extra = 0
            try:
                info = winutil.taskbar_info()
                if info and info["edge"] == winutil.ABE_BOTTOM and info["autohide"]:
                    extra = int(max(0, info["height"] / scale))
            except Exception:
                extra = 0
            y = bottom - h_log - BOTTOM_GAP - extra
        else:
            y = top + CARD_MARGIN
        return x, y

    def place(self, width, height):
        window = self.window
        if window is None:
            return
        try:
            scale = winutil.dpi_scale(self.hwnd)
            w_log = max(1, int(round(width)))
            h_log = max(1, int(round(height)))
            x, y = self._corner(w_log, h_log, scale)
            window.resize(w_log, h_log)
            window.move(x, y)
            winutil.round_window_corners(
                self.hwnd, int(round(w_log * scale)), int(round(h_log * scale)), scale)
            if not self._shown:
                window.show()
                self._shown = True
            self._visible = True
        except Exception:
            log.warning("place failed", exc_info=True)

    def hide(self):
        self._visible = False
        try:
            if self.window is not None:
                self.window.move(PARK_X, PARK_Y)
        except Exception:
            pass

    def open_chat(self, number):
        try:
            if self.main_opener:
                self.main_opener()
        except Exception:
            log.warning("main opener failed", exc_info=True)
        try:
            if self.main_window is not None:
                arg = json.dumps(str(number))
                self.main_window.evaluate_js("window.openChatFromNotif(" + arg + ")")
        except Exception:
            log.warning("open_chat evaluate_js failed", exc_info=True)


class NotifyApi:
    def __init__(self, notifier):
        self._notifier = notifier

    def resize(self, width, height):
        try:
            self._notifier.place(float(width), float(height))
        except Exception:
            log.warning("api.resize failed", exc_info=True)
        return True

    def hide(self):
        self._notifier.hide()
        return True

    def open_chat(self, number):
        self._notifier.open_chat(number)
        return True
