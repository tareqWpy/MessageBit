import logging
import os
import shutil
import sys

import config
from version import APP_NAME, AUMID

log = logging.getLogger("messagebit.notify")

_backend = None

try:
    from winotify import Notification

    _backend = "winotify"
except Exception:
    try:
        from win11toast import toast as _win_toast

        _backend = "win11"
    except Exception:
        _backend = None


def _bundled(name):
    base = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
    path = os.path.join(base, "assets", name)
    return path if os.path.exists(path) else ""


_safe_icon_cache = None


def safe_icon():
    global _safe_icon_cache
    if _safe_icon_cache is not None:
        return _safe_icon_cache
    src = _bundled("icon.png")
    if not src:
        _safe_icon_cache = ""
        return ""
    try:
        dest = os.path.join(config.data_dir(), "icon.png")
        if not os.path.exists(dest):
            shutil.copyfile(src, dest)
        _safe_icon_cache = dest
    except Exception:
        _safe_icon_cache = ""
    return _safe_icon_cache


def _clean(text):
    return str(text).replace("&", "＆").replace("<", "‹").replace(">", "›")


def _beep():
    if not sys.platform.startswith("win"):
        return
    try:
        import winsound

        winsound.MessageBeep(winsound.MB_ICONASTERISK)
    except Exception:
        pass


def register_aumid(display_name=APP_NAME):
    if not sys.platform.startswith("win"):
        return
    try:
        import winreg

        sub = r"Software\Classes\AppUserModelId\%s" % AUMID
        key = winreg.CreateKey(winreg.HKEY_CURRENT_USER, sub)
        winreg.SetValueEx(key, "DisplayName", 0, winreg.REG_SZ, display_name)
        icon = safe_icon()
        if icon:
            winreg.SetValueEx(key, "IconUri", 0, winreg.REG_SZ, icon)
        winreg.CloseKey(key)
    except Exception:
        log.warning("aumid registry write failed", exc_info=True)
    try:
        import ctypes

        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(AUMID)
    except Exception:
        log.warning("set aumid on process failed", exc_info=True)


register_aumid()


def notify(title, message, sound=True):
    title = _clean(title)
    message = _clean(message)
    log.info("notify() backend=%s sound=%s title=%s", _backend, sound, title)
    played = False
    try:
        if _backend == "winotify":
            icon = safe_icon()
            note = Notification(app_id=AUMID, title=title, msg=message, icon=icon) if icon \
                else Notification(app_id=AUMID, title=title, msg=message)
            if sound:
                try:
                    from winotify import audio

                    note.set_audio(audio.Default, loop=False)
                    played = True
                except Exception:
                    played = False
            note.show()
            log.info("winotify toast shown (audio=%s)", played)
        elif _backend == "win11":
            _win_toast(title, message)
            played = True
        else:
            log.warning("no notification backend available")
    except Exception:
        log.warning("notification failed", exc_info=True)
    if sound and not played:
        _beep()
