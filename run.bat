@echo off
setlocal

where uv >nul 2>nul
if errorlevel 1 (
    echo uv not found. Install it first:
    echo   powershell -c "irm https://astral.sh/uv/install.ps1 ^| iex"
    pause
    exit /b 1
)

uv sync
uv run python make_version.py
uv run python app.py
