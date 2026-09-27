@echo off
title LifeBeacon - Uzaktan Erisim (Cloudflare Hizli Tunel)
echo ========================================================
echo   LifeBeacon: Uzaktan Test ve Mobil Baglanti Modu
echo ========================================================
echo.
echo Bu mod, ayni Wi-Fi aginda olmadan (4G/5G mobil veri veya dis ag)
echo telefonunuzun tarayicisindan veya Expo'dan tek tikla erismenizi saglar.
echo.

cd /d "D:\Antigravity\life-beacon\apps\mobile"

:: Onceki acik kalan portlari temizle
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":3000" ^| findstr "LISTENING"') do taskkill /f /pid %%a >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":8082" ^| findstr "LISTENING"') do taskkill /f /pid %%a >nul 2>&1

:: 1. Mesh Relay Baslat
start "LifeBeacon Mesh Relay (Port 8082)" /min node relay.js

:: 2. Web Sunucusunu Baslat
start "LifeBeacon Web Server (Port 3000)" /min node serve_web.js

:: 3. Cloudflare Hizli Tuneli Baslat
echo Cloudflare Edge Tuneli aciliyor...
"C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --url http://localhost:3000
pause
