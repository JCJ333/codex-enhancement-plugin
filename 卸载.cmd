@echo off
setlocal
chcp 65001 >nul
set "PSModulePath="
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0卸载.ps1" %*
