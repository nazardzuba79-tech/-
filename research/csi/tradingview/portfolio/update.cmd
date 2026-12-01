@echo off
rem Оновлює список альткоїнів за правилом CSI Портфель (без справжніх грошей).
cd /d "%~dp0"
node portfolio_scan.js
echo.
echo Готово. Стан записано у файл STATUS_UA.md у цій папці.
pause
