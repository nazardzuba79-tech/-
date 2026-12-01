@echo off
rem Оновлює стан паперової перевірки трендових правил (без справжніх грошей).
cd /d "%~dp0"
node paper_swing.js
echo.
echo Готово. Стан записано у файл STATUS_UA.md у цій папці.
pause
