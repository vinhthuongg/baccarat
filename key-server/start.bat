@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
set "PYTHONUTF8=1"
set "KEY_HOME=%LOCALAPPDATA%\BaccaratKeys"
set "KEY_DOMAIN="
if not exist ".venv\Scripts\python.exe" (
    python -m venv .venv
    if errorlevel 1 goto failed
)
".venv\Scripts\python.exe" -c "import django,waitress,cryptography,whitenoise" >nul 2>&1
if errorlevel 1 (
    ".venv\Scripts\python.exe" -m pip install --only-binary=:all: -r requirements.txt
    if errorlevel 1 goto failed
)
".venv\Scripts\python.exe" start.py %1
if errorlevel 1 goto failed
popd
exit /b 0
:failed
echo Không thể hoàn tất. Hãy kiểm tra thông báo phía trên.
pause
popd
exit /b 1
