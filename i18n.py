STRINGS = {
    "fa": {
        "tray.open": "باز کردن",
        "tray.quit": "خروج",
        "label.unknown": "ناشناس",
        "folder.default": "پوشه",
    },
    "en": {
        "tray.open": "Open",
        "tray.quit": "Quit",
        "label.unknown": "Unknown",
        "folder.default": "Folder",
    },
}


def normalize(lang):
    return lang if lang in STRINGS else "fa"


def t(lang, key):
    table = STRINGS[normalize(lang)]
    if key in table:
        return table[key]
    return STRINGS["fa"].get(key, key)
