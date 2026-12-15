@echo off
title Auto Update Data SPTI -> GitHub -> Vercel & Colab
powershell -ExecutionPolicy Bypass -File "%~dp0scripts\auto_update_data.ps1"
echo.
pause
