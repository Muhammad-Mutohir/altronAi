@echo off
setlocal EnableExtensions
cd /d "%~dp0"
echo ==================================================
echo   ULTRON setup (needed only once, takes 5-15 min)
echo ==================================================
echo.

call :find_python
if defined PY goto have_python

echo Python 3.12 was not found. Downloading it from python.org (27 MB)...
echo Python 3.12 ne naiden. Skachivayu s python.org...
set "PYSETUP=%TEMP%\python-3.12.10-amd64.exe"
set "PYURL=https://www.python.org/ftp/python/3.12.10/python-3.12.10-amd64.exe"
curl.exe -L --fail -o "%PYSETUP%" "%PYURL%"
if not exist "%PYSETUP%" powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol='Tls12'; Invoke-WebRequest -UseBasicParsing -Uri '%PYURL%' -OutFile '%PYSETUP%'"
if not exist "%PYSETUP%" goto try_winget
echo Installing Python (1-2 minutes, no admin rights needed)...
"%PYSETUP%" /quiet InstallAllUsers=0 PrependPath=1 Include_test=0 Include_doc=0 Include_launcher=1 InstallLauncherAllUsers=0
del "%PYSETUP%" >nul 2>&1
call :find_python
if defined PY goto have_python

:try_winget
where winget >nul 2>&1
if errorlevel 1 goto no_python
echo Trying winget...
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
for %%L in ("%SystemRoot%\py.exe" "%LOCALAPPDATA%\Programs\Python\Launcher\py.exe" "py.exe") do (
  if not defined PY (
    for /f "delims=" %%E in ('"%%~L" -3.12 -c "import sys;print(sys.executable)" 2^>nul') do set "PY=%%E"
  )
)
exit /b 0

:no_python
echo.
echo ==================================================
echo  Could not install Python automatically.
echo  Ne udalos ustanovit Python avtomaticheski.
echo.
echo  1. Open / Otkroy:
echo     https://www.python.org/ftp/python/3.12.10/python-3.12.10-amd64.exe
echo  2. Run it, tick "Add python.exe to PATH", click "Install Now".
echo     Zapusti, postav galochku "Add python.exe to PATH", nazhmi "Install Now".
echo  3. Run Start-Ultron.bat again / Snova zapusti Start-Ultron.bat
echo ==================================================
start "" "https://www.python.org/ftp/python/3.12.10/python-3.12.10-amd64.exe"
pause
exit /b 1

:failed
echo.
echo SETUP FAILED. Read the messages above (often: no internet, or antivirus blocked it).
echo Fix it and run setup.bat again.
pause
exit /b 1
