@echo off
chcp 65001 >nul
where node >nul 2>nul || (echo Node.js 20+ is required: https://nodejs.org & pause & exit /b 1)
node "%~dp0install.mjs"
pause
