@echo off
rem Оновлює стан паперового рахунку з плечем (без справжніх грошей).
cd /d "%~dp0"
node paper_leverage.js
echo.
echo Готово. Стан записано у файл STATUS_UA.md у цій папці.
pause
