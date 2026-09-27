@echo off
title LifeBeacon Mobile - Her Yerden Baglan (Tunnel Modu)
echo ========================================================
echo   LifeBeacon Mobile: Farkli Ag / Mobil Veri Testi
echo ========================================================
echo.
echo Bu mod, telefonunuz bilgisayarla AYNI Wi-Fi aginda OLMADIGINDA
echo (ornek: telefon 4G/5G mobil verideyken veya baska bir Wi-Fi'dayken)
echo guvenli tunel uzerinden calismanizi saglar.
echo.
cd /d "D:\Antigravity\life-beacon\apps\mobile"

:: Onceki acik kalan portlari temizle
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":8081" ^| findstr "LISTENING"') do taskkill /f /pid %%a >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":8082" ^| findstr "LISTENING"') do taskkill /f /pid %%a >nul 2>&1

start "LifeBeacon Mesh Relay (Port 8082)" /min node relay.js

echo Tunel baglantisi aciliyor, QR kod yukleniyor...
echo.
call npx expo start --tunnel
pause
