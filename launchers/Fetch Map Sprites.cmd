@echo off
rem Double-click to download the FE8 unit map sprites the scenario viewer draws.
rem They come from the community FE-Repo on GitHub (see assets\mapsprites\CREDITS.md)
rem and are not committed. Needs an internet connection. Safe to re-run.
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install it from https://nodejs.org and try again.
  pause
  exit /b 1
)
node --no-warnings tools\assetgen\mapsprites.ts %*
echo.
pause
