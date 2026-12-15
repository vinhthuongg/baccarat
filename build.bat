@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
set "result=1"
pushd "%~dp0" || (
    echo Không mở được thư mục dự án.
    goto :finish
)

set "ps=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
set "npm_config_prefer_offline=true"

rem Check the target before updating either build.
"%ps%" -NoProfile -NonInteractive -Command "$exe = Join-Path $PWD 'dist\Baccarat.exe'; if (Get-Process -Name Baccarat -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }) { exit 1 }; exit 0"
if errorlevel 1 (
    echo Hãy thoát Baccarat.exe trong khay hệ thống rồi chạy lại build.bat.
    goto :done
)

echo [1/2] Đang kiểm thử và đóng gói V79-Mobile...
"%ps%" -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File ".\v79-mobile\build.ps1"
if errorlevel 1 (
    echo Không thể build V79-Mobile. Đã dừng trước khi tạo Baccarat.exe.
    goto :done
)

echo [2/2] Đang tạo Baccarat.exe...
"%ps%" -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File ".\desktop\build.ps1" -LicenseServer "https://27.102.128.151:9443"
if errorlevel 1 (
    echo Đã build V79-Mobile nhưng không tạo được Baccarat.exe. Xem lỗi phía trên.
    goto :done
)

set "result=0"
echo.
echo Build thành công. Các tệp đã được cập nhật trong thư mục dist.
echo   dist\V79-Mobile\index.html
echo   dist\V79-Mobile.zip
echo   dist\Baccarat.exe

:done
popd
:finish
if /i not "%~1"=="--no-pause" (
    echo.
    echo Nhấn phím bất kỳ để đóng cửa sổ.
    pause >nul
)
exit /b %result%
