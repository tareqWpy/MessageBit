@echo off
setlocal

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
%PY% make_version.py
%PY% app.py
exit /b %errorlevel%

:no_python
echo Python not found. Install Python 3.11+ from https://www.python.org/downloads/ and retry.
pause
exit /b 1

:fail
echo.
echo Setup failed.
pause
exit /b 1
