@echo off
chcp 65001 >nul 2>nul
rem Оновлює паперовий тест шорту після пробою коридору (без справжніх грошей).
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
echo Оновлення може тривати 5-30 хвилин. Не закривайте це вікно.
node forward_confluence.js
set "RC=%ERRORLEVEL%"
echo.
if "%RC%"=="0" (echo Готово. Стан записано у файл STATUS_UA.md у цій папці.) else (echo Оновлення не вдалося, стан не змінено. Спробуйте ще раз пізніше.)
pause
exit /b %RC%
:nonode
echo Node.js не знайдено на цьому комп'ютері. Встановіть Node.js із сайту nodejs.org і запустіть цей файл ще раз.
pause
exit /b 9
