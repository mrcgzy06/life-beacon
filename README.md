# 🚨 LifeBeacon: Çevrimdışı BLE-Beacon Enkaz & Afet Triyaj Radarı

> **Sıfır İnternet. Sıfır SIM Kart. Sıfır Hücresel Şebeke.**  
> Sadece Bluetooth Low Energy (BLE) antenini kullanarak enkaz altından hayat kurtaran açık kaynaklı insani afet protokolü ve arama kurtarma radar sistemi.

---

## 📌 Problem ve Çözüm
Büyük depremlerde ve bina çökmelerinde baz istasyonları ve elektrik şebekesi dakikalar içinde çöker. Enkaz altındaki insanların cebindeki telefonlar çalışmaya devam etse de dış dünyaya ulaşamaz.

**LifeBeacon**, bu kör noktayı aşmak için tasarlandı:
1. **Kurban Modu (Fener):** Deprem anında ekranı karartıp gereksiz tüm çipleri kapatarak 72+ saat boyunca her 2 saniyede bir 17 baytlık optimize BLE sinyali (kan grubu, bilinç durumu, batarya, derinlik vb.) fırlatır.
2. **Kurtarma Modu (Radar):** Arama kurtarma ekiplerinin elindeki telefon veya $4'lık ESP32 çubuk dedektör; enkaz üzerinde gezerken sinyalleri yakalar, 1D Kalman filtresi ile sinyal gürültüsünü temizler ve Geiger sayacı gibi sesli/görsel yönlendirme yapar.

---

## 🏛️ Proje Mimarisi

```
D:\Antigravity\life-beacon/
├── spec/
│   └── PROTOCOL_SPEC.md         # LCP-v1 (LifeBeacon Chirp Protocol) Resmi Şartnamesi
├── packages/
│   └── core/                     # Çekirdek Protokol & Algoritmalar (TypeScript)
│       ├── src/
│       │   ├── packet.ts         # 17-Baytlık ikili sıkıştırma & çözümleme
│       │   ├── crc16.ts          # CRC16-CCITT sağlama kontrolü
│       │   ├── kalman.ts         # 1D Adaptif Kalman RSSI gürültü filtresi
│       │   ├── propagation.ts    # Enkaz ve beton sönümleme yayılım modeli
│       │   ├── triage.ts         # START triyaj aciliyet hesaplayıcı
│       │   └── ibeacon.ts        # iOS arka plan iBeacon uyumluluk köprüsü
│       └── tests/
│           └── test_suite.mjs    # Kapsamlı otomatik birim testleri (%100 Başarı)
├── apps/
│   ├── web-radar/                # İnteraktif Web Radar & Enkaz Simülatörü (Vite + Canvas + WebAudio)
│   │   ├── src/
│   │   │   ├── audio.ts          # Web Audio API tabanlı Geiger ses sentezleyici
│   │   │   ├── simulation.ts     # Enkaz, betonarme plakalar ve kazazede simülasyonu
│   │   │   ├── renderer.ts       # Taktiksel 2D radar arayüzü
│   │   │   └── main.ts           # Etkileşim ve kontrol döngüsü
│   └── mobile/                   # Android & iOS Mobil İstemci Mimarisi
│       └── src/
│           ├── beaconService.ts  # Arka plan fener servisi
│           ├── scannerService.ts # Arka plan radar tarayıcısı
│           ├── SurvivorScreen.tsx# OLED batarya korumalı kurban arayüzü
│           └── RadarScreen.tsx   # Arama kurtarma taktiksel HUD arayüzü
└── firmware/
    └── esp32/
        └── esp32_resq_radar.ino  # $4 ESP32 + OLED + Buzzer Taşınabilir Enkaz Çubuğu
```

---

## 🚀 Hızlı Başlangıç

### 1. Çekirdek Testleri Çalıştırma
```bash
cd D:\Antigravity\life-beacon\packages\core
npm test
```
*Tüm CRC16, 17-bayt paketleme, Kalman gürültü azaltma, iOS uyumluluk ve triyaj testleri yerel olarak çalıştırılır.*

### 2. İnteraktif Web Radarı & Enkaz Simülatörünü Başlatma
```bash
cd D:\Antigravity\life-beacon\apps\web-radar
npm run dev
```
*Tarayıcınızda açılan ekranda mavi radar çubuğunu enkaz üzerinde gezdirerek Geiger sayacı sesini dinleyebilir ve kazazedelerin durumunu canlı triyaj panelinden inceleyebilirsiniz.*

### 3. $4'lık ESP32 Dedektör Çubuğunu Yükleme
`firmware/esp32/esp32_resq_radar.ino` dosyasını Arduino IDE veya PlatformIO ile herhangi bir standart ESP32 kartına yükleyip I2C OLED ve Buzzer bağlayarak hemen bağımsız bir donanım dedektörü elde edebilirsiniz.

---

## 📄 Lisans
Bu proje açık kaynaklıdır ve **Apache 2.0** lisansı ile korunmaktadır. İnsani amaçlarla dünyanın herhangi bir yerindeki arama kurtarma ekibi, devlet kurumu veya gönüllü tarafından özgürce kullanılabilir, geliştirilebilir ve çatallanabilir.
