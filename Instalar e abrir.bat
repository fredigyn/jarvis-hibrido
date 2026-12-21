@echo off
setlocal
title Jarvis Hibrido - instalacao
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao foi encontrado no PATH.
  goto :fail
)

if not exist "node_modules\electron\package.json" (
  echo Instalando as dependencias do projeto...
  call npm install --no-audit --no-fund
  if errorlevel 1 goto :fail
)

if not exist "node_modules\electron\dist\electron.exe" (
  echo Baixando o Electron ^(so na primeira vez^)...
  call npx --no-install install-electron
)
if not exist "node_modules\electron\dist\electron.exe" node "node_modules\electron\install.js"
if not exist "node_modules\electron\dist\electron.exe" (
  echo Nao foi possivel baixar o Electron.
  goto :fail
)

powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\create-shortcut.ps1"
if errorlevel 1 goto :fail

echo Abrindo o Jarvis Hibrido...
start "" "node_modules\electron\dist\electron.exe" "%CD%"
echo.
echo Pronto. Da proxima vez use o atalho "Jarvis Hibrido" na area de trabalho.
timeout /t 6 >nul
exit /b 0

:fail
echo.
echo A instalacao parou. Leia a mensagem acima.
pause
exit /b 1
