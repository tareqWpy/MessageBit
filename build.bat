@echo off
setlocal

set MODE=%1
if "%MODE%"=="" set /p MODE=Build mode [onedir/onefile] (default onedir):
if /I "%MODE%"=="onefile" (set MODE=onefile) else (set MODE=onedir)
set MB_BUILD_MODE=%MODE%

set VER=%2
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
timeout /t 1 /nobreak >nul

uv sync
if errorlevel 1 (
    echo uv sync failed.
    pause
    exit /b 1
)

uv run python make_version.py %VER%
uv run pyinstaller --noconfirm --clean messagebit.spec

echo.
echo Build finished: mode %MB_BUILD_MODE%, version %VER%
echo   onedir  -^> dist\MessageBit\MessageBit.exe
echo   onefile -^> dist\MessageBit.exe
pause
