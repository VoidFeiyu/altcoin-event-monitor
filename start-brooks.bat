@echo off
setlocal
cd /d "%~dp0"
set "BROOKS_PYTHON=.venv\Scripts\python.exe"
if not exist "%BROOKS_PYTHON%" set "BROOKS_PYTHON=..\.venv\Scripts\python.exe"
if not exist "%BROOKS_PYTHON%" (
    echo Set up the virtual environment and install requirements as described in README.md.
    pause
    exit /b 1
)
"%BROOKS_PYTHON%" -m klinebot.alpha_web --open --page signals %*
if errorlevel 1 pause
