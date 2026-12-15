@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
pushd "%~dp0.." || exit /b 1
if not exist "key-server\.venv\Scripts\python.exe" (
    echo Hãy tạo môi trường Python của key-server theo README.md trước.
    popd
    pause
    exit /b 1
)
"key-server\.venv\Scripts\python.exe" -X utf8 -B ".artifacts\backend_update.py" %1
set "status=%errorlevel%"
popd
if /i not "%~1"=="--build-only" pause
exit /b %status%
