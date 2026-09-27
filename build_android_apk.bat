@echo off
title LifeBeacon - Android APK Derleyici
echo ========================================================
echo   LifeBeacon: Android Standalone APK Uretici
echo ========================================================
echo.
echo Bu betik, Google Play gerektirmeden tum Android telefonlara
echo dogrudan kurulabilen bagimsiz bir APK dosyasi (.apk) uretir.
echo.
cd /d "D:\Antigravity\life-beacon\apps\mobile"

echo EAS Bulut Derleyicisi Baslatiliyor...
echo.
call npx eas build --platform android --profile preview
pause
