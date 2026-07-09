@echo off
chcp 65001 >nul
title 초등 똑똑 사전 서버
cd /d "%~dp0"

rem Node.js 경로를 PATH에 추가
set "PATH=C:\Program Files\nodejs;%PATH%"

echo ============================================
echo    초등 똑똑 사전 서버를 켜는 중이에요...
echo ============================================
echo.

rem 필요한 부품이 없으면 처음 한 번 설치
if not exist node_modules (
  echo  처음 실행이라 준비 중이에요. 조금만 기다려 주세요...
  call npm install
  echo.
)

rem 3초 뒤 브라우저를 자동으로 열어줌 (백그라운드)
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 3; Start-Process 'http://localhost:3000'"

echo  잠시 후 브라우저가 자동으로 열려요.
echo  (안 열리면 직접 http://localhost:3000 으로 접속하세요)
echo.
echo  * 서버를 끄려면 이 창에서 Ctrl + C 를 누르거나 창을 닫으세요.
echo  --------------------------------------------
echo.

node server.js

pause
