@echo off
chcp 65001 >nul 2>nul
rem Підключає сповіщення про китів до вашого Telegram-бота (див. README_UA.md, розділ «Як підключити Telegram»).
cd /d "%~dp0"
node telegram_setup.js
echo.
pause
