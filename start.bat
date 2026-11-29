@echo off
title Digital Queue Management System - Government Office
cls
echo ======================================================================
echo    GOVERNMENT CITIZEN SERVICE CENTER - QUEUE MANAGEMENT SYSTEM
echo ======================================================================
echo.

:: Check Node.js
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not found on your system!
    echo Please install Node.js from https://nodejs.org/ to run the server.
    echo.
    pause
    exit /b 1
)

:: Clear port 3000 if occupied
echo Checking and freeing port 3000...
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr :3000 ^| findstr LISTENING 2^>nul') do (
    taskkill /f /pid %%a >nul 2>&1
)

echo Starting web server on http://localhost:3000 ...
echo.

:: Open browser
start http://localhost:3000

:: Run server directly with live terminal logs
node server.js
pause
