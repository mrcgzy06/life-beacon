# LifeBeacon Mobil Entegrasyon & İzin Rehberi (Android & iOS)

Bu doküman, Android ve iOS cihazların ekran kapalıyken veya arka plandayken BLE yayınını (Beacon) ve taramasını (Radar) kesintisiz sürdürebilmesi için gereken yerel yapılandırmaları açıklar.

---

## 1. Android Yapılandırması (`AndroidManifest.xml`)

Android 12+ (API 31+) ve önceki sürümler için aşağıdaki izinler gereklidir:

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="org.lifebeacon.app">

    <!-- BLE İzinleri (Android 12+) -->
    <uses-permission android:name="android.permission.BLUETOOTH_ADVERTISE" />
    <uses-permission android:name="android.permission.BLUETOOTH_SCAN"
                     android:usesPermissionFlags="neverForLocation" />
    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />

    <!-- BLE İzinleri (Legacy Android 11 ve altı) -->
    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />

    <!-- Arka Plan ve Ekran Kapalıyken Çalışma İzinleri -->
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />
    <uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />

    <application ...>
        <!-- Arka Plan Fener Servisi -->
        <service
            android:name=".services.LifeBeaconForegroundService"
            android:foregroundServiceType="connectedDevice"
            android:exported="false" />
    </application>
</manifest>
```

### Pil Optimizasyonunu Devre Dışı Bırakma (72+ Saat Hayatta Kalma)
Android Doze modunun BLE reklamlarını uyutmaması için kullanıcıdan `ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` talep edilir.

---

## 2. iOS Yapılandırması (`Info.plist`)

Apple ekosistemi için aşağıdaki anahtarlar eklenmelidir:

```xml
<key>NSBluetoothAlwaysUsageDescription</key>
<string>LifeBeacon, enkaz ve afet anında hücresel ağ olmadan arama kurtarma ekiplerine acil durum sinyali göndermek için Bluetooth kullanır.</string>

<key>NSBluetoothPeripheralUsageDescription</key>
<string>LifeBeacon fener modu ile enkaz altında hayat sinyali yaymak için Bluetooth gereklidir.</string>

<key>UIBackgroundModes</key>
<array>
    <!-- Arka planda BLE tarama ve radar dinleme -->
    <string>bluetooth-central</string>
    <!-- Arka planda iBeacon uyumlu fener yayını -->
    <string>bluetooth-peripheral</string>
</array>
```

> [!TIP]
> iOS'ta ekran kilitlendiğinde CoreBluetooth serbest ServiceData yayını yapamaz. Bu durumda `MobileBeaconService`, otomatik olarak **iBeacon Fallback Modu**na geçerek Major (16-bit) ve Minor (16-bit) sayılarına sıkıştırılmış hayati triyaj verilerini fırlatmaya devam eder.
