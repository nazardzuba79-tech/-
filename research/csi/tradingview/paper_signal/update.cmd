@echo off
rem Оновлює стан паперової перевірки «CSI Сигнал» (без справжніх грошей).
cd /d "%~dp0"
node paper_signal.js
echo.
echo Готово. Стан записано у файл STATUS_UA.md у цій папці.
pause
