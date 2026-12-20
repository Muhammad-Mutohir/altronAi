@echo off
setlocal EnableExtensions
cd /d "%~dp0"
echo ==================================================
echo   ULTRON setup (needed only once, takes 5-15 min)
echo ==================================================
echo.

call :find_python
if defined PY goto have_python

echo Python 3.12 was not found. Installing it with winget...
where winget >nul 2>&1
if errorlevel 1 goto no_winget
winget install -e --id Python.Python.3.12 --scope user --accept-package-agreements --accept-source-agreements
call :find_python
if defined PY goto have_python
goto no_python

:have_python
echo Using Python: %PY%
echo.
if exist ".venv\ultron_ready.txt" del ".venv\ultron_ready.txt"
echo [1/3] Creating the private Python environment...
"%PY%" -m venv ".venv"
if errorlevel 1 goto failed
echo [2/3] Installing packages (needs internet, a few minutes)...
".venv\Scripts\python.exe" -m pip install --upgrade pip
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 goto failed
echo [3/3] Downloading the offline voices (about 125 MB)...
".venv\Scripts\python.exe" -m piper_tts.download_voices --download-dir voices ru_RU-dmitri-medium en_GB-alan-medium
if errorlevel 1 echo Voices could not be downloaded now. Ultron will use the online voice instead.
echo ok> ".venv\ultron_ready.txt"
echo.
echo Setup complete. Start Ultron with Start-Ultron.bat
if /i not "%~1"=="/quiet" pause
exit /b 0

:find_python
set "PY="
for %%P in (
  "%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
  "%ProgramFiles%\Python312\python.exe"
  "%ProgramFiles(x86)%\Python312\python.exe"
) do if not defined PY if exist "%%~P" set "PY=%%~P"
if defined PY exit /b 0
for %%L in ("%SystemRoot%\py.exe" "%LOCALAPPDATA%\Programs\Python\Launcher\py.exe") do (
  if not defined PY if exist "%%~L" (
    for /f "delims=" %%E in ('"%%~L" -3.12 -c "import sys;print(sys.executable)" 2^>nul') do set "PY=%%E"
  )
)
exit /b 0

:no_winget
echo.
echo winget is not available on this PC.
:no_python
echo.
echo Could not find or install Python 3.12.
echo Install it by hand: https://www.python.org/downloads/release/python-3128/
echo (tick "Add python.exe to PATH"), then run setup.bat again.
pause
exit /b 1

:failed
echo.
echo SETUP FAILED. Read the messages above (often: no internet, or antivirus blocked it).
echo Fix it and run setup.bat again.
pause
exit /b 1
