@echo off
chcp 65001 >nul 2>nul
rem Оновлює стан паперових записів F1, F2 і F3 (без справжніх грошей).
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto nonode
node paper_forward2.js
set "RC=%ERRORLEVEL%"
echo.
if "%RC%"=="0" (echo Готово. Стан записано у файл STATUS_UA.md у цій папці.) else (echo Оновлення не вдалося, стан не змінено. Спробуйте ще раз пізніше.)
pause
exit /b %RC%
:nonode
echo Node.js не знайдено на цьому комп'ютері. Встановіть Node.js із сайту nodejs.org і запустіть цей файл ще раз.
pause
exit /b 9
