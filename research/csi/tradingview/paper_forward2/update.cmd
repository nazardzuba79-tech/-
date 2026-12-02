@echo off
rem Оновлює стан двох паперових записів F1 і F2 (без справжніх грошей).
cd /d "%~dp0"
node paper_forward2.js
echo.
echo Готово. Стан записано у файл STATUS_UA.md у цій папці.
pause
