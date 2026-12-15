@echo off
title Baccarat - Sao luu du lieu cu tren may
chcp 65001 >nul
echo Tệp này chỉ sao lưu dữ liệu cũ trên máy. Để sao lưu VPS, xem key-server\README.md.
call "%~dp0key-server\start.bat" backup
if not errorlevel 1 pause
