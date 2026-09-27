@echo off
title LifeBeacon - GitHub Senkronizasyonu
echo ========================================================
echo   LifeBeacon: GitHub Guncelleyici
echo ========================================================
echo.

cd /d "D:\Antigravity\life-beacon"

echo Degisiklikler taranıyor...
git status --short

echo.
set /p commitMsg="Commit mesaji girin (Bos birakirsaniz otomatik mesaj kullanilir): "
if "%commitMsg%"=="" set commitMsg="update: sync latest code and visual updates"

git add .
git commit -m "%commitMsg%"
git push origin main

echo.
echo ========================================================
echo   GitHub basariyla guncellendi!
echo   https://github.com/mrcgzy06/life-beacon
echo ========================================================
pause
