@echo off
setlocal

set VER=%1
if "%VER%"=="" set /p VER=Enter version (e.g. 1.0.0):
if "%VER%"=="" set VER=1.0.0

where uv >nul 2>nul
if errorlevel 1 (
    echo uv not found. Install it first:
    echo   powershell -c "irm https://astral.sh/uv/install.ps1 ^| iex"
    pause
    exit /b 1
)

taskkill /F /IM MessageBit.exe >nul 2>&1
taskkill /F /IM mifi-sms.exe >nul 2>&1
timeout /t 1 /nobreak >nul

uv sync
if errorlevel 1 (
    echo uv sync failed.
    pause
    exit /b 1
)

uv run python make_version.py %VER%
uv run pyinstaller --noconfirm --clean mifi-sms.spec

echo.
echo Build finished: dist\MessageBit\MessageBit.exe  (version %VER%)
pause
