@echo off
setlocal

set MODE=%1
if "%MODE%"=="" set MODE=onefile
if /I "%MODE%"=="onedir" (set MODE=onedir) else (set MODE=onefile)
set MB_BUILD_MODE=%MODE%

set VER=%2

taskkill /F /IM MessageBit.exe >nul 2>&1
timeout /t 1 /nobreak >nul

set PY=python
%PY% --version >nul 2>nul
if not errorlevel 1 goto have_py
set PY=py -3
%PY% --version >nul 2>nul
if not errorlevel 1 goto have_py
goto no_python

:have_py
echo Installing uv (via pip)...
%PY% -m pip install --upgrade uv
if errorlevel 1 goto fail

echo Syncing dependencies with uv...
%PY% -m uv sync
if errorlevel 1 goto fail

echo Building %MODE% ...
if "%VER%"=="" (%PY% -m uv run python make_version.py) else (%PY% -m uv run python make_version.py %VER%)
%PY% -m uv run pyinstaller --noconfirm --clean messagebit.spec
if errorlevel 1 goto fail

echo.
echo Build finished: %MB_BUILD_MODE%
echo   onefile -^> dist\MessageBit.exe
echo   onedir  -^> dist\MessageBit\MessageBit.exe
pause
exit /b 0

:no_python
echo Python not found. Install Python 3.11+ from https://www.python.org/downloads/ and retry.
pause
exit /b 1

:fail
echo.
echo Build failed.
pause
exit /b 1
