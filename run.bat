@echo off
setlocal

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

%PY% -m uv run python make_version.py
%PY% -m uv run python app.py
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
