@echo off
chcp 65001 >nul
title Nosso Album - servidor local
cd /d "%~dp0"

where python >nul 2>nul
if %errorlevel%==0 goto :run

echo Python nao encontrado no PATH.
echo Instale em https://python.org  ou use: npx serve
pause
exit /b 1

:run
echo.
echo  ============================================
echo   Nosso Album aberto em http://localhost:5500
echo   Feche esta janela para parar o servidor.
echo  ============================================
echo.
start "" /min cmd /c "timeout /t 2 >nul & start "" http://localhost:5500/"
python servir.py 5500
