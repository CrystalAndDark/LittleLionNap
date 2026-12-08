@echo off
setlocal

rem 一键启动本地联调环境（Go API + Web，可选微信开发者工具）
rem 参数原样传给 dev.ps1，例如：
rem   dev.cmd -NoMp
rem   set PG_REST_BASE_URL=http://127.0.0.1:3000 && dev.cmd

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0dev.ps1" %*
if errorlevel 1 pause
