@echo off
rem Switch the console to UTF-8 so the Ukrainian messages below are readable.
chcp 65001 >nul 2>nul
rem Оновлює звіт про великі гаманці (лише інформація, нічого не купує і не продає).
cd /d "%~dp0"
node watch.js
echo.
echo Готово. Звіт записано у файл WATCH_UA.md у цій папці.
pause
