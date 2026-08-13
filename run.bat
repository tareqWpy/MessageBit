@echo off
setlocal enabledelayedexpansion

where uv >nul 2>nul
if %errorlevel%==0 goto run_uv
goto run_venv

:run_uv
uv sync
uv run python make_version.py
uv run python app.py
exit /b %errorlevel%

:run_venv
echo uv not found. Falling back to a local virtual environment.
where python >nul 2>nul
if errorlevel 1 (
    echo Python not found. Install Python 3.11+ from https://www.python.org/downloads/ and retry.
    pause
    exit /b 1
)
if not exist .venv (
    python -m venv .venv
    if errorlevel 1 goto fail
    call .venv\Scripts\activate.bat
    python -c "import tomllib; d=tomllib.load(open('pyproject.toml','rb')); open('.build-reqs.txt','w').write(chr(10).join(d['project']['dependencies']))"
    if errorlevel 1 goto fail
    python -m pip install --upgrade pip >nul
    pip install -r .build-reqs.txt
    if errorlevel 1 goto fail
    del .build-reqs.txt >nul 2>&1
) else (
    call .venv\Scripts\activate.bat
)
python make_version.py
python app.py
exit /b %errorlevel%

:fail
echo.
echo Setup failed.
pause
exit /b 1
