@echo off
setlocal
title ULTRON launcher
rem First run: create the private Python environment and install everything.
if not exist "%~dp0.venv\Scripts\pythonw.exe" (
    call "%~dp0setup.bat"
    if errorlevel 1 (
        echo.
        echo Setup failed. Read the messages above.
        pause
        exit /b 1
    )
)
rem Start Ultron without a black console window.
start "" "%~dp0.venv\Scripts\pythonw.exe" "%~dp0app.py"
exit /b 0
