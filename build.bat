@echo off
setlocal enabledelayedexpansion

set MODE=%1
if "%MODE%"=="" set /p MODE=Build mode [onedir/onefile] (default onedir):
if /I "%MODE%"=="onefile" (set MODE=onefile) else (set MODE=onedir)
set MB_BUILD_MODE=%MODE%

set VER=%2
if "%VER%"=="" set /p VER=Enter version (e.g. 1.8.0):
if "%VER%"=="" set VER=1.0.0

taskkill /F /IM MessageBit.exe >nul 2>&1
timeout /t 1 /nobreak >nul

where uv >nul 2>nul
if %errorlevel%==0 goto build_uv
goto build_venv

:build_uv
echo [1/2] uv found. Syncing dependencies...
uv sync
if errorlevel 1 goto fail
echo [2/2] Building %MODE% ^| version %VER% ...
uv run python make_version.py %VER%
uv run pyinstaller --noconfirm --clean messagebit.spec
if errorlevel 1 goto fail
goto done

:build_venv
echo uv not found. Falling back to a local virtual environment.
where python >nul 2>nul
if errorlevel 1 (
    echo Python not found. Install Python 3.11+ from https://www.python.org/downloads/ and retry.
    pause
    exit /b 1
)
if not exist .venv (
    echo [1/4] Creating .venv ...
    python -m venv .venv
    if errorlevel 1 goto fail
)
call .venv\Scripts\activate.bat
echo [2/4] Reading dependencies from pyproject.toml ...
python -c "import tomllib; d=tomllib.load(open('pyproject.toml','rb')); open('.build-reqs.txt','w').write(chr(10).join(d['project']['dependencies']))"
if errorlevel 1 goto fail
echo [3/4] Installing dependencies ...
python -m pip install --upgrade pip >nul
pip install -r .build-reqs.txt
if errorlevel 1 goto fail
pip install pyinstaller
if errorlevel 1 goto fail
del .build-reqs.txt >nul 2>&1
echo [4/4] Building %MODE% ^| version %VER% ...
python make_version.py %VER%
pyinstaller --noconfirm --clean messagebit.spec
if errorlevel 1 goto fail
goto done

:done
echo.
echo Build finished: mode %MB_BUILD_MODE%, version %VER%
echo   onedir  -^> dist\MessageBit\MessageBit.exe
echo   onefile -^> dist\MessageBit.exe
pause
exit /b 0

:fail
echo.
echo Build failed.
pause
exit /b 1
