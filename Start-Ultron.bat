@echo off
setlocal
cd /d "%~dp0"
title ULTRON launcher
rem First run (or an unfinished setup): install everything.
if not exist ".venv\ultron_ready.txt" (
    call "%~dp0setup.bat" /quiet
    if errorlevel 1 exit /b 1
)
rem Start Ultron without a black console window.
start "" "%~dp0.venv\Scripts\pythonw.exe" "%~dp0app.py"
exit /b 0
