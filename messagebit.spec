# -*- mode: python ; coding: utf-8 -*-
import os

from PyInstaller.utils.hooks import collect_submodules

ONEFILE = os.environ.get("MB_BUILD_MODE", "onedir").strip().lower() == "onefile"

hiddenimports = []
hiddenimports += collect_submodules("uvicorn")
hiddenimports += collect_submodules("fastapi")
hiddenimports += collect_submodules("pydantic")
hiddenimports += ["webview", "pystray", "PIL", "winotify", "win11toast"]

a = Analysis(
    ["app.py"],
    pathex=[],
    binaries=[],
    datas=[
        ("assets/icon.png", "assets"),
        ("assets/fonts/*.woff2", "assets/fonts"),
        ("assets/memoji/*", "assets/memoji"),
        ("ui/static/*", "ui/static"),
        ("ui/templates/*", "ui/templates"),
    ],
    hiddenimports=hiddenimports,
    hookspath=[],
    runtime_hooks=[],
    excludes=[],
    noarchive=False,
)

pyz = PYZ(a.pure)

version_file = "version_info.txt" if os.path.exists("version_info.txt") else None

if ONEFILE:
    exe = EXE(
        pyz,
        a.scripts,
        a.binaries,
        a.datas,
        [],
        exclude_binaries=False,
        name="MessageBit",
        console=False,
        disable_windowed_traceback=False,
        icon="assets/icon.ico",
        version=version_file,
    )
else:
    exe = EXE(
        pyz,
        a.scripts,
        [],
        exclude_binaries=True,
        name="MessageBit",
        console=False,
        disable_windowed_traceback=False,
        icon="assets/icon.ico",
        version=version_file,
    )

    coll = COLLECT(
        exe,
        a.binaries,
        a.datas,
        name="MessageBit",
    )
