@echo off
title LifeBeacon Mobile - Telefon Test Baslatici (Android ve iOS)
echo ========================================================
echo   LifeBeacon Mobile: Android ve iOS Telefon Testi
echo ========================================================
echo.
cd /d "D:\Antigravity\life-beacon\apps\mobile"

:: Onceki acik kalan 8081 ve 8082 portlarini temizle
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":8081" ^| findstr "LISTENING"') do taskkill /f /pid %%a >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":8082" ^| findstr "LISTENING"') do taskkill /f /pid %%a >nul 2>&1

if not exist node_modules (
  echo Ilk kurulum yapiliyor, paketler yukleniyor...
  call npm install
)

echo.
echo ========================================================
echo   1. Mesh Radar Iletisim Sunucusu Baslatiliyor (Port: 8082)...
start "LifeBeacon Mesh Relay (Port 8082)" /min node relay.js

echo   2. Expo Gelistirici Sunucusu Baslatiliyor (Port: 8081)...
echo.
echo   * iPhone veya Android ile ekrandaki QR KODU okutun.
echo   * VEYA Expo Go icinde 'Enter URL manually' secip su adresi yazin:
echo     exp://192.168.0.17:8081
echo.
echo   * Bir telefonda AFET FENERI acikken, digerinde ENKAZ RADARI
echo     birbirini canli olarak bulacaktir.
echo.
echo   (Ipuclari: Konsola tiklarsaniz Windows duraklayabilir, Enter'a basin)
echo ========================================================
echo.

call npx expo start
pause
