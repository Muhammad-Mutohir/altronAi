@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title ULTRON setup
echo ==================================================
echo   ULTRON setup - installs everything by itself
echo   Ustanovka ULTRON - vse stavitsya samo (5-15 min)
echo ==================================================
echo.
if exist ".venv\ultron_ready.txt" del ".venv\ultron_ready.txt"

rem ---------------------------------------------------------------- 1. Python 3.12
echo [1/6] Python 3.12...
call :find_python
if defined PY goto have_python
echo       not found - downloading from python.org (27 MB)...
set "PYSETUP=%TEMP%\python-3.12.10-amd64.exe"
set "PYURL=https://www.python.org/ftp/python/3.12.10/python-3.12.10-amd64.exe"
call :download "%PYURL%" "%PYSETUP%"
if not exist "%PYSETUP%" goto try_winget
echo       installing (1-2 minutes, no admin rights needed)...
"%PYSETUP%" /quiet InstallAllUsers=0 PrependPath=1 Include_test=0 Include_doc=0 Include_launcher=0
del "%PYSETUP%" >nul 2>&1
call :find_python
if defined PY (
    echo python=installed_by_ultron> install-info.txt
    goto have_python
)
:try_winget
where winget >nul 2>&1
if errorlevel 1 goto no_python
echo       trying winget...
winget install -e --id Python.Python.3.12 --scope user --accept-package-agreements --accept-source-agreements
call :find_python
if not defined PY goto no_python
echo python=installed_by_ultron> install-info.txt

:have_python
echo       OK: %PY%

rem ---------------------------------------------------------------- 2. Visual C++ runtime
echo [2/6] Microsoft Visual C++ runtime...
if exist "%SystemRoot%\System32\msvcp140.dll" if exist "%SystemRoot%\System32\vcruntime140_1.dll" (
    echo       OK
    goto vc_done
)
echo       missing - installing (Windows may ask for permission, click Yes)...
call :download "https://aka.ms/vs/17/release/vc_redist.x64.exe" "%TEMP%\vc_redist.x64.exe"
if exist "%TEMP%\vc_redist.x64.exe" "%TEMP%\vc_redist.x64.exe" /install /quiet /norestart
del "%TEMP%\vc_redist.x64.exe" >nul 2>&1
:vc_done

rem ---------------------------------------------------------------- 3. WebView2 (draws the window)
echo [3/6] Microsoft Edge WebView2...
set "WV=HKLM\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
set "WVU=HKCU\Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
reg query "%WV%" /v pv >nul 2>&1 && goto wv_ok
reg query "%WVU%" /v pv >nul 2>&1 && goto wv_ok
echo       missing - installing...
call :download "https://go.microsoft.com/fwlink/p/?LinkId=2124703" "%TEMP%\MicrosoftEdgeWebview2Setup.exe"
if exist "%TEMP%\MicrosoftEdgeWebview2Setup.exe" "%TEMP%\MicrosoftEdgeWebview2Setup.exe" /silent /install
del "%TEMP%\MicrosoftEdgeWebview2Setup.exe" >nul 2>&1
goto wv_done
:wv_ok
echo       OK
:wv_done

rem ---------------------------------------------------------------- 4. packages
echo [4/6] Ultron's own Python environment and packages (needs internet)...
"%PY%" -m venv ".venv"
if errorlevel 1 goto failed
".venv\Scripts\python.exe" -m pip install --no-cache-dir --upgrade pip
".venv\Scripts\python.exe" -m pip install --no-cache-dir -r requirements.txt
if errorlevel 1 goto failed

rem ---------------------------------------------------------------- 5. voices
echo [5/6] Offline voices (125 MB)...
".venv\Scripts\python.exe" -m piper_tts.download_voices --download-dir voices ru_RU-dmitri-medium en_GB-alan-medium
if errorlevel 1 echo       Could not download now - Ultron will use the online voice.

rem ---------------------------------------------------------------- 6. speech recognition model
echo [6/6] Speech recognition model (150 MB)...
".venv\Scripts\python.exe" -c "from faster_whisper import WhisperModel; WhisperModel('base', device='cpu', compute_type='int8', download_root='models')"
if errorlevel 1 echo       Could not download now - it will download on first start.

echo ok> ".venv\ultron_ready.txt"
echo.
echo ==================================================
echo   Setup complete! / Ustanovka zavershena!
echo   To remove Ultron later: Uninstall-Ultron.bat
echo ==================================================
if /i not "%~1"=="/quiet" pause
exit /b 0

rem ================================================================ helpers
:download
curl.exe -L --fail -s -o "%~2" "%~1" >nul 2>&1
if not exist "%~2" powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol='Tls12'; Invoke-WebRequest -UseBasicParsing -Uri '%~1' -OutFile '%~2'" >nul 2>&1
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
echo  Could not install Python automatically (no internet?).
echo  Ne udalos ustanovit Python (net interneta?).
echo  1. Install it by hand / Ustanovi vruchnuyu:
echo     https://www.python.org/ftp/python/3.12.10/python-3.12.10-amd64.exe
echo     tick / postav galochku "Add python.exe to PATH" - "Install Now"
echo  2. Run Start-Ultron.bat again / Snova zapusti Start-Ultron.bat
echo ==================================================
start "" "https://www.python.org/ftp/python/3.12.10/python-3.12.10-amd64.exe"
pause
exit /b 1

:failed
echo.
echo SETUP FAILED (often: no internet, or antivirus blocked it).
echo OSHIBKA USTANOVKI (chasto: net interneta ili antivirus).
echo Fix it and run Start-Ultron.bat again.
pause
exit /b 1
