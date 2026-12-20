@echo off
setlocal
echo === ULTRON setup (only needed once) ===
set "PY="
if exist "%SystemRoot%\py.exe" "%SystemRoot%\py.exe" -3.12 -c "print()" >nul 2>&1 && set "PY=%SystemRoot%\py.exe -3.12"
if not defined PY (
    echo Python 3.12 not found. Installing it with winget...
    "%LOCALAPPDATA%\Microsoft\WindowsApps\winget.exe" install -e --id Python.Python.3.12 --accept-package-agreements --accept-source-agreements
    if exist "%SystemRoot%\py.exe" set "PY=%SystemRoot%\py.exe -3.12"
)
if not defined PY (
    echo Could not find or install Python 3.12.
    exit /b 1
)
echo Creating environment...
%PY% -m venv "%~dp0.venv" || exit /b 1
echo Installing packages (a few minutes)...
"%~dp0.venv\Scripts\python.exe" -m pip install --upgrade pip
"%~dp0.venv\Scripts\python.exe" -m pip install -r "%~dp0requirements.txt" || exit /b 1
echo Downloading the offline voices (about 125 MB)...
"%~dp0.venv\Scripts\python.exe" -m piper_tts.download_voices --download-dir "%~dp0voices" ru_RU-dmitri-medium en_GB-alan-medium
echo Setup complete.
exit /b 0
