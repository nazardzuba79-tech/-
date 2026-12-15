@echo off
rem Оновлює стан паперової перевірки «шорт як страховка» (без справжніх грошей).
cd /d "%~dp0"
node paper_hedge.js
echo.
echo Готово. Стан записано у файл STATUS_UA.md у цій папці.
pause
