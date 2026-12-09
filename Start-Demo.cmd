@echo off
cd /d "%~dp0"
if not exist node_modules (
  call npm ci
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
echo Patel Optics - Demo: http://127.0.0.1:5175
call npm run dev
pause
