@echo off
title Ruong Dau Lau - dev server
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo [!] Chua cai Node.js. Tai ban LTS tai https://nodejs.org roi chay lai file nay.
  pause
  exit /b 1
)
node -v
if not exist node_modules (
  echo Dang cai thu vien lan dau, mat 1-2 phut...
  call npm install
  if errorlevel 1 (
    echo [!] npm install loi.
    pause
    exit /b 1
  )
)
call npm run dev
pause
