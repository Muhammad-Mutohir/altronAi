@echo off
setlocal
cd /d "%~dp0"
title Uninstall ULTRON
echo ==================================================
echo   This removes ULTRON completely from this PC:
echo   the program, its packages, voices, models, settings,
echo   keys, memory, autostart, and Python if Ultron installed it.
echo.
echo   Polnostyu udalit ULTRON s etogo kompyutera?
echo ==================================================
if /i not "%~1"=="/yes" (
    choice /c YN /m "Remove Ultron / Udalit"
    if errorlevel 2 exit /b 0
)
copy /y "%~dp0ultron\uninstall.ps1" "%TEMP%\ultron_uninstall.ps1" >nul
start "Uninstall ULTRON" powershell -NoProfile -ExecutionPolicy Bypass -File "%TEMP%\ultron_uninstall.ps1" -AppDir "%~dp0."
exit /b 0
