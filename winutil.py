import logging
import sys

log = logging.getLogger("messagebit.winutil")

ERROR_ALREADY_EXISTS = 183
SW_RESTORE = 9

GWL_EXSTYLE = -20
WS_EX_TOOLWINDOW = 0x00000080
WS_EX_NOACTIVATE = 0x08000000
WS_EX_APPWINDOW = 0x00040000

SWP_NOSIZE = 0x0001
SWP_NOMOVE = 0x0002
SWP_NOZORDER = 0x0004
SWP_NOACTIVATE = 0x0010
SWP_FRAMECHANGED = 0x0020

DWMWA_USE_IMMERSIVE_DARK_MODE = 20
DWMWA_BORDER_COLOR = 34
DWMWA_CAPTION_COLOR = 35
DWMWA_TEXT_COLOR = 36

SPI_GETWORKAREA = 0x0030

ABM_GETSTATE = 4
ABM_GETTASKBARPOS = 5
ABS_AUTOHIDE = 1
ABE_BOTTOM = 3

UXTHEME_SET_PREFERRED_APP_MODE = 135
UXTHEME_FLUSH_MENU_THEMES = 136
APPMODE_FORCE_DARK = 2
APPMODE_FORCE_LIGHT = 3

CORNER_RADIUS = 16

_mutex_handle = None
_own_hwnd = None


def _is_win():
    return sys.platform.startswith("win")


def _rect_type():
    import ctypes
    from ctypes import wintypes

    class RECT(ctypes.Structure):
        _fields_ = [("left", wintypes.LONG), ("top", wintypes.LONG),
                    ("right", wintypes.LONG), ("bottom", wintypes.LONG)]

    return RECT


def acquire_single_instance(name):
    if not _is_win():
        return True
    import ctypes

    global _mutex_handle
    _mutex_handle = ctypes.windll.kernel32.CreateMutexW(None, False, name)
    if ctypes.windll.kernel32.GetLastError() == ERROR_ALREADY_EXISTS:
        return False
    return True


def find_window(title):
    if not _is_win():
        return 0
    import ctypes

    return ctypes.windll.user32.FindWindowW(None, title)


def activate_existing(title):
    if not _is_win():
        return
    try:
        import ctypes

        hwnd = ctypes.windll.user32.FindWindowW(None, title)
        if hwnd:
            ctypes.windll.user32.ShowWindow(hwnd, SW_RESTORE)
            ctypes.windll.user32.SetForegroundWindow(hwnd)
    except Exception:
        pass


def foreground(hwnd):
    if not _is_win() or not hwnd:
        return
    try:
        import ctypes

        ctypes.windll.user32.SetForegroundWindow(hwnd)
    except Exception:
        pass


def get_own_hwnd(exclude_title=""):
    if not _is_win():
        return None
    import ctypes
    from ctypes import wintypes

    global _own_hwnd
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
            if buf.value != exclude_title:
                found.append(hwnd)
        return True

    user32.EnumWindows(WNDENUMPROC(_cb), 0)
    _own_hwnd = found[0] if found else None
    return _own_hwnd


def win_probe(exclude_title=""):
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

        hwnd = get_own_hwnd(exclude_title)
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


def ctypes_int(value):
    import ctypes

    return ctypes.c_int(value)


def titlebar_colors(theme):
    if theme == "light":
        return ctypes_int(0), ctypes_int(0x00F7F5F4), ctypes_int(0x00211B11), ctypes_int(0x00EDE9E6)
    return ctypes_int(1), ctypes_int(0x00342C1F), ctypes_int(0x00EFEDE9), ctypes_int(0x003A3022)


def apply_titlebar_attrs(hwnd, theme):
    import ctypes

    dwm = ctypes.windll.dwmapi
    dark, caption, text, border = titlebar_colors(theme)
    attrs = (
        (DWMWA_USE_IMMERSIVE_DARK_MODE, dark),
        (DWMWA_CAPTION_COLOR, caption),
        (DWMWA_TEXT_COLOR, text),
        (DWMWA_BORDER_COLOR, border),
    )
    for attr, val in attrs:
        try:
            dwm.DwmSetWindowAttribute(hwnd, attr, ctypes.byref(val), 4)
        except Exception:
            pass


def apply_app_mode(theme):
    if not _is_win():
        return
    try:
        import ctypes

        uxtheme = ctypes.windll.uxtheme
        set_mode = uxtheme[UXTHEME_SET_PREFERRED_APP_MODE]
        set_mode.argtypes = [ctypes.c_int]
        set_mode.restype = ctypes.c_int
        set_mode(APPMODE_FORCE_DARK if theme != "light" else APPMODE_FORCE_LIGHT)
        uxtheme[UXTHEME_FLUSH_MENU_THEMES]()
    except Exception:
        log.warning("app mode set failed", exc_info=True)


def apply_native_theme(theme, title):
    if not _is_win():
        return
    import ctypes

    apply_app_mode(theme)
    hwnd = ctypes.windll.user32.FindWindowW(None, title)
    if hwnd:
        apply_titlebar_attrs(hwnd, theme)


def set_tool_window_style(hwnd):
    import ctypes
    from ctypes import wintypes

    user32 = ctypes.windll.user32
    user32.GetWindowLongW.restype = ctypes.c_long
    user32.GetWindowLongW.argtypes = [wintypes.HWND, ctypes.c_int]
    user32.SetWindowLongW.restype = ctypes.c_long
    user32.SetWindowLongW.argtypes = [wintypes.HWND, ctypes.c_int, ctypes.c_long]

    current = user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
    new_style = (current | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE) & ~WS_EX_APPWINDOW
    user32.SetWindowLongW(hwnd, GWL_EXSTYLE, new_style)
    try:
        swp = SWP_NOSIZE | SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED
        user32.SetWindowPos(hwnd, 0, 0, 0, 0, 0, swp)
    except Exception:
        pass


def work_area():
    import ctypes

    rect = _rect_type()()
    ctypes.windll.user32.SystemParametersInfoW(SPI_GETWORKAREA, 0, ctypes.byref(rect), 0)
    return rect


def taskbar_info():
    import ctypes
    from ctypes import wintypes

    rect_type = _rect_type()

    class APPBARDATA(ctypes.Structure):
        _fields_ = [("cbSize", wintypes.DWORD), ("hWnd", wintypes.HWND),
                    ("uCallbackMessage", wintypes.UINT), ("uEdge", wintypes.UINT),
                    ("rc", rect_type), ("lParam", wintypes.LPARAM)]

    shell = ctypes.windll.shell32
    state = APPBARDATA()
    state.cbSize = ctypes.sizeof(state)
    flags = int(shell.SHAppBarMessage(ABM_GETSTATE, ctypes.byref(state)))
    pos = APPBARDATA()
    pos.cbSize = ctypes.sizeof(pos)
    shell.SHAppBarMessage(ABM_GETTASKBARPOS, ctypes.byref(pos))
    return {
        "autohide": bool(flags & ABS_AUTOHIDE),
        "edge": int(pos.uEdge),
        "height": int(pos.rc.bottom) - int(pos.rc.top),
    }


def dpi_scale(hwnd=None):
    try:
        import ctypes

        user32 = ctypes.windll.user32
        dpi = 0
        if hwnd:
            try:
                dpi = int(user32.GetDpiForWindow(hwnd))
            except Exception:
                dpi = 0
        if not dpi:
            try:
                dpi = int(user32.GetDpiForSystem())
            except Exception:
                dpi = 0
        if not dpi:
            return 1.0
        return max(0.5, dpi / 96.0)
    except Exception:
        return 1.0


def round_window_corners(hwnd, width, height, scale):
    if not hwnd:
        return
    try:
        import ctypes

        radius = max(2, int(round(CORNER_RADIUS * scale)))
        rgn = ctypes.windll.gdi32.CreateRoundRectRgn(
            0, 0, int(width) + 1, int(height) + 1, radius, radius
        )
        ctypes.windll.user32.SetWindowRgn(hwnd, rgn, True)
    except Exception:
        log.warning("round corners failed", exc_info=True)


def play_sound():
    if not _is_win():
        return
    try:
        import winsound

        winsound.MessageBeep(winsound.MB_ICONASTERISK)
    except Exception:
        pass
