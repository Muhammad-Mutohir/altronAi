# Removes Ultron completely. Started by Uninstall-Ultron.bat from a copy in %TEMP%,
# so the Ultron folder itself can be deleted.
param([Parameter(Mandatory = $true)][string]$AppDir)

$ErrorActionPreference = "SilentlyContinue"
$AppDir = [IO.Path]::GetFullPath($AppDir).TrimEnd('\')

# Safety: only ever delete a real Ultron folder, never a drive or a user folder.
$looksLikeUltron = (Test-Path "$AppDir\app.py") -and (Test-Path "$AppDir\ultron\brain.py") -and (Test-Path "$AppDir\Start-Ultron.bat")
$protected = @($env:USERPROFILE, $env:SystemRoot, $env:ProgramFiles, "$env:USERPROFILE\Desktop",
               "$env:USERPROFILE\Documents", "$env:USERPROFILE\Downloads") | ForEach-Object { $_.TrimEnd('\') }
if (-not $looksLikeUltron -or $AppDir.Length -le 3 -or $protected -contains $AppDir) {
    Write-Host "Refusing to delete '$AppDir': it does not look like an Ultron folder." -ForegroundColor Red
    Read-Host "Press Enter to close"
    exit 1
}

Write-Host "Removing ULTRON from $AppDir" -ForegroundColor Red

Write-Host "[1/5] Stopping Ultron..."
Get-CimInstance Win32_Process -Filter "Name='pythonw.exe' OR Name='python.exe'" |
    Where-Object { $_.ExecutablePath -like "$AppDir\*" -or $_.CommandLine -like "*$AppDir*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Start-Sleep -Seconds 2

Write-Host "[2/5] Removing autostart..."
Remove-Item "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup\Ultron.cmd" -Force

Write-Host "[3/5] Removing temporary files and caches..."
Remove-Item "$env:TEMP\ultron_voice" -Recurse -Force
# speech model left by older Ultron versions
Remove-Item "$env:USERPROFILE\.cache\huggingface\hub\models--Systran--faster-whisper-base" -Recurse -Force

Write-Host "[4/5] Removing Python if Ultron installed it..."
$info = Get-Content "$AppDir\install-info.txt" -Raw
if ($info -match "python=installed_by_ultron") {
    $keys = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*"
    $py = Get-ItemProperty $keys | Where-Object { $_.DisplayName -like "Python 3.12*" -and $_.QuietUninstallString } | Select-Object -First 1
    if ($py) {
        Write-Host "      uninstalling $($py.DisplayName)..."
        Start-Process cmd.exe -ArgumentList "/c", $py.QuietUninstallString -Wait -WindowStyle Hidden
    }
} else {
    Write-Host "      Python was already on this PC before Ultron - kept."
}

Write-Host "[5/5] Deleting the Ultron folder..."
for ($i = 0; $i -lt 5 -and (Test-Path $AppDir); $i++) {
    Remove-Item $AppDir -Recurse -Force
    if (Test-Path $AppDir) { Start-Sleep -Seconds 2 }
}

if (Test-Path $AppDir) {
    Write-Host "Some files are still in use. Restart the PC and delete this folder by hand: $AppDir" -ForegroundColor Yellow
} else {
    Write-Host "Ultron was removed completely." -ForegroundColor Green
}
Write-Host "Microsoft WebView2 and Visual C++ runtime are shared Windows parts used by other programs, so they stay."
Read-Host "Press Enter to close"
Remove-Item $PSCommandPath -Force
