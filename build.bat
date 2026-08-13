@echo off
setlocal

set MODE=%1
if "%MODE%"=="" set MODE=onefile
if /I "%MODE%"=="onedir" (set MODE=onedir) else (set MODE=onefile)
set MB_BUILD_MODE=%MODE%

set VER=%2

taskkill /F /IM MessageBit.exe >nul 2>&1
timeout /t 1 /nobreak >nul

if exist ".venv\Scripts\python.exe" goto have_env

uv --version >nul 2>nul
if not errorlevel 1 goto use_uv
goto use_pip

:use_uv
echo Creating environment with uv...
uv sync
if errorlevel 1 goto fail
goto have_env

:use_pip
echo uv not available. Creating .venv with pip...
where python >nul 2>nul
if errorlevel 1 goto no_python
python -m venv .venv
if errorlevel 1 goto fail
.venv\Scripts\python.exe -m pip install --upgrade pip >nul
.venv\Scripts\python.exe -c "import tomllib; d=tomllib.load(open('pyproject.toml','rb')); open('.build-reqs.txt','w').write(chr(10).join(d['project']['dependencies']))"
if errorlevel 1 goto fail
.venv\Scripts\python.exe -m pip install -r .build-reqs.txt
if errorlevel 1 goto fail
del .build-reqs.txt >nul 2>&1
goto have_env

:have_env
set PY=.venv\Scripts\python.exe
echo Ensuring PyInstaller is installed...
%PY% -m pip show pyinstaller >nul 2>nul || %PY% -m pip install pyinstaller
if errorlevel 1 goto fail
echo Building %MODE% ...
if "%VER%"=="" (%PY% make_version.py) else (%PY% make_version.py %VER%)
%PY% -m PyInstaller --noconfirm --clean messagebit.spec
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
