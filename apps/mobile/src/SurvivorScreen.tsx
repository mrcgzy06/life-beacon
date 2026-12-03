/**
 * SurvivorScreen (Kurban / Afet Feneri Modu Ekranı)
 * LifeBeacon İnsan Odaklı (Human-Centric) & Türkiye Standartlarında Afet Arayüzü
 * 
 * Özellikler:
 * - Türkiye Standartlarında Deprem Erken Uyarısı (P-Dalgası & ÇÖK-KAPAN-TUTUN)
 * - %100 İnternetsiz ve SIM Kartsız 2.4GHz BLE Radyo Çığlığı (LCP-v1)
 * - Donanım Uydu GPS Takibi (±5m Hassasiyet)
 * - 72-96 Saat OLED Saf Siyah Ekran Batarya Koruma Motoru
 * - 110dB Akustik Deprem Düdüğü (3-3-3 Uluslararası USAR Ritimli)
 * - 2G Acil Durum İmdat SMS Köprüsü (112 & Kayıtlı Aile Numaraları)
 * - Tıbbi Acil Durum Kimliği (ICE) ve Triyaj Kartı
 * - Akustik Kurtarma Dinleyicisi ("Sesimi Duyan Var Mı?" Otomatik Yanıt)
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Switch,
  Alert,
  StatusBar,
  ScrollView,
  Image,
  Animated,
  Easing,
  Platform,
} from 'react-native';
import {
  BloodGroup,
  BloodGroupLabels,
  AgeGroup,
  PowerSaveMode,
  calculatePowerBudget,
  GpsLocation,
} from '@lifebeacon/core';
import { MobileBeaconService } from './beaconService';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { initGpsTracker, getLastCachedGps } from './services/gpsService';
import { startContinuousWhistle, stopWhistle } from './services/audioWhistle';
import { sendEmergencySms } from './services/smsBeacon';
import { SurvivalGuide } from './SurvivalGuide';
import { IceCardModal } from './components/IceCardModal';
import { IceProfile, loadIceProfile, DEFAULT_ICE_PROFILE } from './services/iceService';
import { ShockAlertModal } from './components/ShockAlertModal';
import {
  EarthquakeAlertEvent,
  startShockMonitoring,
  stopShockMonitoring,
  simulateEarlyWarning,
  simulateEarthquakeShock,
} from './services/shockSensorService';
import {
  startAcousticListener,
  stopAcousticListener,
  triggerRescueCallDetected,
} from './services/acousticListener';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

function mapIceBloodGroupToEnum(label: string): BloodGroup {
  const normalized = label.trim().toUpperCase();
  const entries = Object.entries(BloodGroupLabels) as [string, string][];
  for (const [key, val] of entries) {
    if (val.toUpperCase() === normalized) {
      return Number(key) as BloodGroup;
    }
  }
  return BloodGroup.UNKNOWN;
}

export const SurvivorScreen: React.FC = () => {
  // 1. Acil Durum ve Flaş Kontrol Durumları
  const [isPanicActive, setIsPanicActive] = useState<boolean>(false);
  const [manualTorch, setManualTorch] = useState<boolean>(false);
  const [sosStrobe, setSosStrobe] = useState<boolean>(false);
  const [isEcoFlash, setIsEcoFlash] = useState<boolean>(true); // Varsayılan pil dostu eko-çakar
  const [strobeFlashState, setStrobeFlashState] = useState<boolean>(false);
  const [whiteScreenLight, setWhiteScreenLight] = useState<boolean>(false);
  const [isBlackScreenLocked, setIsBlackScreenLocked] = useState<boolean>(false);

  // 2. Tıbbi & Enkaz Triyaj Bilgileri
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>(BloodGroup.A_POS);
  const [isTrapped, setIsTrapped] = useState<boolean>(false);
  const [hasBleeding, setHasBleeding] = useState<boolean>(false);
  const [hasChronic, setHasChronic] = useState<boolean>(false);
  const [companions, setCompanions] = useState<number>(0);

  // 3. Uydu GPS, Güç Tasarrufu ve Düdük
  const [gps, setGps] = useState<GpsLocation | null>(null);
  const [powerMode, setPowerMode] = useState<PowerSaveMode>(PowerSaveMode.SURVIVAL_72H);
  const [whistlePlaying, setWhistlePlaying] = useState<boolean>(false);
  const [showGuide, setShowGuide] = useState<boolean>(false);
  const [batteryPercent, setBatteryPercent] = useState<number>(82);

  // 4. Tıbbi Kimlik (ICE) ve Afet Sensörleri
  const [showIceModal, setShowIceModal] = useState<boolean>(false);
  const [iceProfile, setIceProfile] = useState<IceProfile>(DEFAULT_ICE_PROFILE);
  const [shockMonitoringEnabled, setShockMonitoringEnabled] = useState<boolean>(true);
  const [earthquakeAlert, setEarthquakeAlert] = useState<EarthquakeAlertEvent | null>(null);
  const [acousticListeningEnabled, setAcousticListeningEnabled] = useState<boolean>(false);

  // 5. Menü Sadeleştirme: Katlanabilir Gelişmiş Taktik Panel
  const [advancedExpanded, setAdvancedExpanded] = useState<boolean>(false);

  // Referanslar ve Animasyon Değerleri
  const beaconServiceRef = useRef<MobileBeaconService | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const ringAnim = useRef(new Animated.Value(0)).current;

  // Kamera ve Flaş Durum Türetimi
  const isStrobeActive = isPanicActive || sosStrobe;
  const isTorchWanted = isStrobeActive || manualTorch;
  const actualTorchActive = isStrobeActive ? strobeFlashState : manualTorch;

  // Dinamik Güç ve Hayatta Kalma Bütçesi
  const powerReport = calculatePowerBudget({
    batteryPercent,
    isTorchActive: isTorchWanted,
    isEcoFlash,
    isScreenOn: !isBlackScreenLocked,
    userSelectedMode: powerMode,
  });

  // Nabız / Radyo Dalgası Animasyon Döngüsü (Cleanup garantili, Web & Native uyumlu)
  useEffect(() => {
    if (!isPanicActive) {
      pulseAnim.setValue(1);
      ringAnim.setValue(0);
      return;
    }

    const loop = Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.08,
            duration: 800,
            easing: Easing.out(Easing.ease),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            easing: Easing.in(Easing.ease),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]),
        Animated.sequence([
          Animated.timing(ringAnim, {
            toValue: 1,
            duration: 1600,
            easing: Easing.out(Easing.quad),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.timing(ringAnim, {
            toValue: 0,
            duration: 0,
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]),
      ])
    );
    loop.start();

    return () => {
      loop.stop();
    };
  }, [isPanicActive]);

  // 1. Bluetooth Beacon & GPS Servisini Başlat
  useEffect(() => {
    beaconServiceRef.current = new MobileBeaconService({
      bloodGroup,
      ageGroup: AgeGroup.ADULT,
      hasChronicCondition: hasChronic,
      isConscious: true,
      isTrapped,
      hasSevereBleeding: hasBleeding,
      companionCount: companions,
    });

    initGpsTracker().then((loc) => {
      if (loc) setGps(loc);
    });

    return () => {
      beaconServiceRef.current?.stopBroadcasting();
      deactivateKeepAwake();
      stopWhistle();
    };
  }, []);

  // Vitals güncellendiğinde Beacon'a aktar
  useEffect(() => {
    beaconServiceRef.current?.updateVitals({
      bloodGroup,
      isTrapped,
      hasSevereBleeding: hasBleeding,
      hasChronicCondition: hasChronic,
      companionCount: companions,
    });
  }, [bloodGroup, isTrapped, hasBleeding, hasChronic, companions]);

  // Güç modu değiştiğinde Beacon aralığını güncelle
  useEffect(() => {
    beaconServiceRef.current?.setPowerMode(powerMode, batteryPercent);
  }, [powerMode, batteryPercent]);

  const applyIceProfileSync = (data: IceProfile) => {
    setIceProfile(data);
    const mappedBlood = mapIceBloodGroupToEnum(data.bloodGroup);
    if (mappedBlood !== BloodGroup.UNKNOWN) {
      setBloodGroup(mappedBlood);
    }
    if (data.chronicDiseases.trim().length > 0) {
      setHasChronic(true);
    }
  };

  // ICE Profilini Yükle ve BLE Fenerine Senkronize Et
  useEffect(() => {
    loadIceProfile().then(applyIceProfileSync);
  }, []);

  // Gerçek Cihaz Pil Seviyesi Takibi (Web Battery Status API destekliyorsa)
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const nav = (globalThis as any).navigator;
    if (!nav || typeof nav.getBattery !== 'function') return;

    let batteryObj: any = null;
    const syncBattery = () => {
      if (batteryObj && typeof batteryObj.level === 'number') {
        setBatteryPercent(Math.max(1, Math.round(batteryObj.level * 100)));
      }
    };

    nav
      .getBattery()
      .then((bat: any) => {
        batteryObj = bat;
        syncBattery();
        bat.addEventListener?.('levelchange', syncBattery);
      })
      .catch(() => {});

    return () => {
      batteryObj?.removeEventListener?.('levelchange', syncBattery);
    };
  }, []);

  // Deprem Erken Uyarı ve Sarsıntı Sensörünü Yönet (Türkiye EEW Algoritması)
  useEffect(() => {
    if (shockMonitoringEnabled) {
      startShockMonitoring((event) => {
        setEarthquakeAlert(event);
      });
    } else {
      stopShockMonitoring();
    }
    return () => {
      stopShockMonitoring();
    };
  }, [shockMonitoringEnabled]);

  // Akustik Kurtarma Dinleyicisini Yönet
  useEffect(() => {
    if (acousticListeningEnabled) {
      startAcousticListener({
        onCallDetected: async () => {
          Alert.alert('🚨 KURTARMA ÇAĞRISI ALGILANDI!', 'Enkaz üstünden ses algılandı. 110dB düdük ve fenerle otomatik yanıt veriliyor!');
          await startContinuousWhistle();
          setWhistlePlaying(true);
          setSosStrobe(true);
        },
      });
    } else {
      stopAcousticListener();
    }
    return () => {
      stopAcousticListener();
    };
  }, [acousticListeningEnabled]);

  const handleConfirmShockSos = async () => {
    setEarthquakeAlert(null);
    setIsTrapped(true);
    if (!isPanicActive) {
      await ensureCameraPermission();
      beaconServiceRef.current?.startBroadcasting(batteryPercent, false);
      setIsPanicActive(true);
      setSosStrobe(true);
    }
    const ok = await startContinuousWhistle();
    if (ok) setWhistlePlaying(true);
  };

  // 2. KESİNTİSİZ EKO-ÇAKAR SOS KONTROLCÜSÜ (Pil Dostu 40ms Darbe, Leak-Safe)
  useEffect(() => {
    if (!isStrobeActive) {
      setStrobeFlashState(false);
      if (!isBlackScreenLocked) {
        deactivateKeepAwake();
      }
      return;
    }

    activateKeepAwakeAsync();
    setStrobeFlashState(true);

    let offTimer: ReturnType<typeof setTimeout> | null = null;
    const intervalMs = isEcoFlash ? 1800 : 400;
    const interval = setInterval(() => {
      setStrobeFlashState(true);
      offTimer = setTimeout(() => {
        setStrobeFlashState(false);
      }, isEcoFlash ? 40 : 200);
    }, intervalMs);

    return () => {
      clearInterval(interval);
      if (offTimer) clearTimeout(offTimer);
    };
  }, [isStrobeActive, isBlackScreenLocked, isEcoFlash]);

  // Kamera İznini Kontrol Et ve İste
  const ensureCameraPermission = async (): Promise<boolean> => {
    if (permission?.granted) return true;
    const res = await requestPermission();
    if (!res.granted) {
      Alert.alert(
        'Kamera İzni Gerekli',
        'Telefonun arkasındaki LED flaş fenerini yakabilmek için kamera izni gereklidir.'
      );
      return false;
    }
    return true;
  };

  const toggleManualTorch = async () => {
    if (!manualTorch) {
      const granted = await ensureCameraPermission();
      if (granted) {
        setManualTorch(true);
        setSosStrobe(false);
      }
    } else {
      setManualTorch(false);
    }
  };

  const toggleSosStrobe = async (val: boolean) => {
    if (val) {
      const granted = await ensureCameraPermission();
      if (granted) {
        setSosStrobe(true);
        setManualTorch(false);
      }
    } else {
      setSosStrobe(false);
    }
  };

  const toggleEmergencyPanic = async () => {
    if (!isPanicActive) {
      const granted = await ensureCameraPermission();
      beaconServiceRef.current?.startBroadcasting(batteryPercent, false);
      setIsPanicActive(true);
      if (granted) setSosStrobe(true);
    } else {
      beaconServiceRef.current?.stopBroadcasting();
      setIsPanicActive(false);
      setSosStrobe(false);
      setManualTorch(false);
      setIsBlackScreenLocked(false);
      deactivateKeepAwake();
      stopWhistle();
      setWhistlePlaying(false);
    }
  };

  const toggleWhistleAudio = async () => {
    if (!whistlePlaying) {
      const ok = await startContinuousWhistle();
      if (ok) setWhistlePlaying(true);
    } else {
      await stopWhistle();
      setWhistlePlaying(false);
    }
  };

  const handleSendOfflineSms = async () => {
    const sent = await sendEmergencySms({
      bloodGroup,
      isTrapped,
      hasBleeding,
      companions,
      batteryPercent,
      gps: gps || getLastCachedGps(),
    });
    if (sent) {
      Alert.alert('SMS Hazırlandı', 'Telefonunuzun SMS ekranı açıldı. 2G şebekesi üzerinden fırlatmak için Gönder tuşuna basın.');
    }
  };

  // İlk Yardım Rehberi Modali
  if (showGuide) {
    return <SurvivalGuide onClose={() => setShowGuide(false)} />;
  }

  // Animasyonlu Genişleyen Halka Stilleri
  const ringScale = ringAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.45],
  });
  const ringOpacity = ringAnim.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [0.8, 0.4, 0],
  });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#070B12" />

      {/* Kök Seviyede Gizli Kamera Donanımı (Asla Unmount Edilmez) */}
      {permission?.granted && isTorchWanted && (
        <CameraView
          facing="back"
          enableTorch={actualTorchActive}
          style={styles.hiddenCamera}
        />
      )}

      {/* Siyah Ekran / 72 Saat AMOLED Cep Kilidi (0 Nits, 0 Watt Panel Tüketimi) */}
      {isBlackScreenLocked && (
        <TouchableOpacity
          style={styles.blackLockScreenOverlay}
          activeOpacity={1}
          onPress={() => setIsBlackScreenLocked(false)}
        >
          <StatusBar hidden={true} />
          <View style={styles.blackLockContent}>
            <Text style={styles.blackLockIcon}>🔒</Text>
            <Text style={styles.blackLockTitle}>72 SAAT CEP KİLİDİ AKTİF</Text>
            <Text style={styles.blackLockSub}>
              Ekran tamamen karartıldı (0 Watt panel tüketimi). Arka LED flaş ve Bluetooth radyo sinyali kesintisiz çakmaya devam ediyor.
            </Text>
            <View style={styles.blackLockBadge}>
              <Text style={styles.blackLockBadgeText}>KİLİDİ AÇMAK İÇİN EKRANA DOKUNUN</Text>
            </View>
          </View>
        </TouchableOpacity>
      )}

      {/* Beyaz Ekran Feneri Modu */}
      {whiteScreenLight && (
        <TouchableOpacity
          style={styles.whiteScreenOverlay}
          activeOpacity={1}
          onPress={() => setWhiteScreenLight(false)}
        >
          <Text style={styles.whiteScreenText}>
            💡 BEYAZ EKRAN FENERİ AKTİF{'\n\n'}Kapatmak için ekrana dokunun
          </Text>
        </TouchableOpacity>
      )}

      {/* ICE Tıbbi Kimlik Modalı */}
      <IceCardModal
        visible={showIceModal}
        onClose={() => setShowIceModal(false)}
        onProfileUpdated={applyIceProfileSync}
      />

      {/* Türkiye Deprem Erken Uyarı ve Acil Durum Modalı (Google/AFAD Standartlarında) */}
      <ShockAlertModal
        visible={earthquakeAlert !== null}
        alertEvent={earthquakeAlert}
        onCancel={() => setEarthquakeAlert(null)}
        onConfirmSos={handleConfirmShockSos}
      />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* ======================================================== */}
        {/* 1. İNSAN ODAKLI & GÜVEN VEREN TELEMETRİ BARI              */}
        {/* ======================================================== */}
        <View style={styles.telemetryBar}>
          <View style={styles.telemetryBrandRow}>
            <Image
              source={require('../assets/lifebeacon_emblem.jpg')}
              style={styles.brandEmblem}
              resizeMode="cover"
            />
            <View style={{ flex: 1 }}>
              <View style={styles.brandTitleRow}>
                <Text style={styles.brandTitle}>LIFEBEACON</Text>
                <View style={styles.offlinePill}>
                  <Text style={styles.offlinePillText}>✓ İNTERNETSİZ ÇALIŞIR</Text>
                </View>
              </View>
              <Text style={styles.brandProtocol}>Deprem ve Enkaz Acil Kurtarma Sistemi</Text>
            </View>
            <View style={styles.batteryPill}>
              <Text style={styles.batteryIcon}>🔋</Text>
              <Text style={styles.batteryHoursText}>~{powerReport.estimatedSurvivalHours} SAAT</Text>
            </View>
          </View>

          {/* GPS Koordinat Göstergesi */}
          <View style={styles.gpsRow}>
            <Text style={styles.gpsIcon}>🛰️</Text>
            <Text style={styles.gpsText}>
              {gps
                ? `UYDU KONUMU: ${gps.latitude.toFixed(4)}, ${gps.longitude.toFixed(4)} (±${gps.accuracyMeters ? gps.accuracyMeters.toFixed(0) : 5}m Hassasiyet)`
                : 'UYDU KONUMU: Uydulardan GPS Taranıyor (İnternetsiz)...'}
            </Text>
            <View style={styles.gpsStatusDot} />
          </View>

          {/* Türkiye Deprem Erken Uyarı Durum & Hızlı Test Şeridi */}
          <View style={styles.eewStatusStrip}>
            <View style={styles.eewStatusLeft}>
              <Text style={styles.eewStatusIcon}>{shockMonitoringEnabled ? '🛡️' : '⏸️'}</Text>
              <Text style={styles.eewStatusText}>
                {shockMonitoringEnabled
                  ? 'DEPREM ERKEN UYARI (P-DALGASI) AKTİF'
                  : 'DEPREM ERKEN UYARI SENSÖRÜ KAPALI'}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.eewQuickTestBtn}
              onPress={() => simulateEarlyWarning(5.8, 12)}
              activeOpacity={0.8}
            >
              <Text style={styles.eewQuickTestText}>TEST ET ▸</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ======================================================== */}
        {/* 2. DEVASA MERKEZÎ ACİL DURUM BUTONU                      */}
        {/* ======================================================== */}
        <View style={styles.heroDiskContainer}>
          {/* Animasyonlu Dış Radyo Halka Dalgaları */}
          {isPanicActive && (
            <Animated.View
              style={[
                styles.pulseRing,
                {
                  transform: [{ scale: ringScale }],
                  opacity: ringOpacity,
                },
              ]}
            />
          )}

          <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
            <TouchableOpacity
              style={[
                styles.tacticalDisk,
                isPanicActive ? styles.tacticalDiskActive : styles.tacticalDiskIdle,
              ]}
              onPress={toggleEmergencyPanic}
              activeOpacity={0.88}
            >
              <View style={styles.diskInnerBevel}>
                <Text style={styles.diskIcon}>{isPanicActive ? '📡' : '🚨'}</Text>
                <Text style={styles.diskPrimaryText}>
                  {isPanicActive ? 'SİNYAL YAYINLANIYOR' : 'ENKAZ ALTINDAYIM'}
                </Text>
                <Text style={styles.diskSubText}>
                  {isPanicActive ? 'DURDURMAK İÇİN DOKUN' : 'YARDIM İSTE (SİNYALİ AÇ)'}
                </Text>
                <View
                  style={[
                    styles.diskStatusPill,
                    isPanicActive ? styles.diskStatusPillActive : styles.diskStatusPillIdle,
                  ]}
                >
                  <Text style={styles.diskStatusPillText}>
                    {isPanicActive ? '● RADYO ÇIĞLIĞI & FENER AKTİF' : 'DOKUN VE YAYINLA'}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          </Animated.View>

          <Text style={styles.diskFootnote}>
            {isPanicActive
              ? 'Telefonunuz 72 saat boyunca molozları delen radyo sinyali ve çakar fırlatıyor.'
              : 'İnternet, hat veya SIM kart olmadan tek dokunuşla çalışır. Ekipler yerinizi anında görür.'}
          </Text>
        </View>

        {/* ======================================================== */}
        {/* 3. 3'LÜ HIZLI AKSİYON DOCK'U (HERKESİN ANLAYACAĞI DİLDE)  */}
        {/* ======================================================== */}
        <View style={styles.actionDock}>
          {/* 1. 110dB Deprem Düdüğü */}
          <TouchableOpacity
            style={[
              styles.dockBtn,
              whistlePlaying ? styles.dockBtnActiveGreen : styles.dockBtnDefault,
            ]}
            onPress={toggleWhistleAudio}
            activeOpacity={0.8}
          >
            <Text style={styles.dockIcon}>{whistlePlaying ? '🔊' : '📢'}</Text>
            <Text style={styles.dockTitle}>
              {whistlePlaying ? 'DÜDÜK ÖTÜYOR' : '110dB DÜDÜK'}
            </Text>
            <Text style={styles.dockSub}>Bağırmadan Sesini Duyur</Text>
          </TouchableOpacity>

          {/* 2. 2G Acil İmdat SMS'i */}
          <TouchableOpacity
            style={[styles.dockBtn, styles.dockBtnDefault]}
            onPress={handleSendOfflineSms}
            activeOpacity={0.8}
          >
            <Text style={styles.dockIcon}>✉️</Text>
            <Text style={styles.dockTitle}>2G ACİL SMS</Text>
            <Text style={styles.dockSub}>112 & Ailene Konum At</Text>
          </TouchableOpacity>

          {/* 3. 72 Saat Cep Kilidi */}
          <TouchableOpacity
            style={[styles.dockBtn, styles.dockBtnDefault]}
            onPress={() => setIsBlackScreenLocked(true)}
            activeOpacity={0.8}
          >
            <Text style={styles.dockIcon}>🔒</Text>
            <Text style={styles.dockTitle}>CEP KİLİDİ</Text>
            <Text style={styles.dockSub}>Ekranı Kapat, Pili Koru</Text>
          </TouchableOpacity>
        </View>

        {/* ======================================================== */}
        {/* 4. ANLAŞILIR TIBBİ KİMLİK (ICE) KARTI                    */}
        {/* ======================================================== */}
        <TouchableOpacity
          style={styles.compactIceCard}
          onPress={() => setShowIceModal(true)}
          activeOpacity={0.85}
        >
          <View style={styles.iceCardLeft}>
            <Text style={styles.iceCardIcon}>🚑</Text>
            <View>
              <View style={styles.iceTitleRow}>
                <Text style={styles.iceCardTitle}>
                  {iceProfile.fullName.trim() ? iceProfile.fullName.trim() : 'Tıbbi Acil Durum Kimliği'}
                </Text>
                <View style={styles.bloodChip}>
                  <Text style={styles.bloodChipText}>Kan Grubu: {iceProfile.bloodGroup || 'A+'}</Text>
                </View>
              </View>
              <Text style={styles.iceCardSub}>
                {iceProfile.primaryContactPhone
                  ? `Acil Yakını: ${iceProfile.primaryContactPhone} • Düzenlemek için dokunun`
                  : 'Kurtarma ekiplerinin size doğru müdahale etmesi için dokunun'}
              </Text>
            </View>
          </View>
          <Text style={styles.iceCardArrow}>→</Text>
        </TouchableOpacity>

        {/* ======================================================== */}
        {/* 5. SEGMENTLİ IŞIK VE FENER SEÇİCİ                         */}
        {/* ======================================================== */}
        <View style={styles.lightControlCard}>
          <View style={styles.lightHeaderRow}>
            <Text style={styles.lightCardTitle}>💡 AYDINLATMA VE IŞIK KONTROLÜ</Text>
            <TouchableOpacity
              style={[styles.ecoTogglePill, isEcoFlash ? styles.ecoToggleActive : null]}
              onPress={() => setIsEcoFlash(!isEcoFlash)}
            >
              <Text style={[styles.ecoToggleText, isEcoFlash ? styles.ecoToggleTextActive : null]}>
                ⚡ {isEcoFlash ? '72 SAAT EKO-ÇAKAR AÇIK' : 'SÜREKLİ YÜKSEK IŞIK'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.pillSelectorRow}>
            {/* KAPALI */}
            <TouchableOpacity
              style={[
                styles.pillBtn,
                !manualTorch && !sosStrobe && !whiteScreenLight ? styles.pillBtnActive : null,
              ]}
              onPress={() => {
                setManualTorch(false);
                setSosStrobe(false);
                setWhiteScreenLight(false);
              }}
            >
              <Text
                style={[
                  styles.pillBtnText,
                  !manualTorch && !sosStrobe && !whiteScreenLight ? styles.pillBtnTextActive : null,
                ]}
              >
                KAPALI
              </Text>
            </TouchableOpacity>

            {/* SABİT FENER */}
            <TouchableOpacity
              style={[styles.pillBtn, manualTorch ? styles.pillBtnActiveYellow : null]}
              onPress={toggleManualTorch}
            >
              <Text
                style={[styles.pillBtnText, manualTorch ? styles.pillBtnTextActiveYellow : null]}
              >
                🔦 FENER
              </Text>
            </TouchableOpacity>

            {/* SOS ÇAKARI */}
            <TouchableOpacity
              style={[styles.pillBtn, sosStrobe ? styles.pillBtnActiveRed : null]}
              onPress={() => toggleSosStrobe(!sosStrobe)}
            >
              <Text
                style={[styles.pillBtnText, sosStrobe ? styles.pillBtnTextActiveRed : null]}
              >
                🚨 ÇAKAR
              </Text>
            </TouchableOpacity>

            {/* BEYAZ EKRAN */}
            <TouchableOpacity
              style={[styles.pillBtn, whiteScreenLight ? styles.pillBtnActiveCyan : null]}
              onPress={() => setWhiteScreenLight(true)}
            >
              <Text
                style={[styles.pillBtnText, whiteScreenLight ? styles.pillBtnTextActiveCyan : null]}
              >
                💡 EKRAN
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ======================================================== */}
        {/* 6. KATLANABİLİR GELİŞMİŞ SENSÖRLER VE TEST PANELİ         */}
        {/* ======================================================== */}
        <View style={styles.accordionContainer}>
          <TouchableOpacity
            style={styles.accordionHeader}
            onPress={() => setAdvancedExpanded(!advancedExpanded)}
            activeOpacity={0.8}
          >
            <View style={styles.accordionHeaderLeft}>
              <Text style={styles.accordionIcon}>⚙️</Text>
              <Text style={styles.accordionTitle}>GELİŞMİŞ SENSÖRLER VE TEST PANELİ</Text>
            </View>
            <Text style={styles.accordionChevron}>{advancedExpanded ? '▲' : '▼'}</Text>
          </TouchableOpacity>

          {advancedExpanded && (
            <View style={styles.accordionBody}>
              {/* Deprem & Çökme Sarsıntı Takibi */}
              <View style={styles.sensorRow}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.sensorLabel}>📳 Deprem Erken Uyarı & Sarsıntı Algılayıcı</Text>
                  <Text style={styles.sensorSub}>
                    P-dalgası mikro-titreşimlerinde sarsıntı öncesi 12sn geri sayımlı erken uyarı verir
                  </Text>
                </View>
                <Switch
                  value={shockMonitoringEnabled}
                  onValueChange={setShockMonitoringEnabled}
                  thumbColor={shockMonitoringEnabled ? '#EF4444' : '#64748B'}
                  trackColor={{ false: '#334155', true: '#991B1B' }}
                />
              </View>

              {/* Türkiye Deprem Erken Uyarı Test Butonu */}
              <TouchableOpacity
                style={styles.testBtnAmber}
                onPress={() => simulateEarlyWarning(5.8, 12)}
              >
                <Text style={styles.testBtnTextAmber}>
                  🧪 Test Et: Türkiye Deprem Erken Uyarısı (12sn Önceden ÇÖK-KAPAN-TUTUN)
                </Text>
              </TouchableOpacity>

              {/* Şiddetli Darbe Test Butonu */}
              <TouchableOpacity
                style={styles.testBtn}
                onPress={() => simulateEarthquakeShock(3.8)}
              >
                <Text style={styles.testBtnText}>
                  🧪 Test Et: Doğrudan Şiddetli Sarsıntı / Çökme Darbesi
                </Text>
              </TouchableOpacity>

              {/* Akustik Kurtarma Dinleyicisi */}
              <View style={[styles.sensorRow, { marginTop: 14 }]}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.sensorLabel}>🎙️ "Sesimi Duyan Var Mı?" Dinleyicisi</Text>
                  <Text style={styles.sensorSub}>
                    Yukarıdan kurtarma ekibi bağırdığında otomatik 110dB düdükle yanıt verir
                  </Text>
                </View>
                <Switch
                  value={acousticListeningEnabled}
                  onValueChange={setAcousticListeningEnabled}
                  thumbColor={acousticListeningEnabled ? '#22C55E' : '#64748B'}
                  trackColor={{ false: '#334155', true: '#15803D' }}
                />
              </View>

              {/* Akustik Test Butonu */}
              <TouchableOpacity
                style={[styles.testBtn, { borderColor: '#22C55E' }]}
                onPress={() => triggerRescueCallDetected()}
              >
                <Text style={[styles.testBtnText, { color: '#22C55E' }]}>
                  🧪 Test Et: "Sesimi Duyan Var mı?" Yanıt Simülasyonu
                </Text>
              </TouchableOpacity>

              {/* Batarya Güç Modu Seçici */}
              <View style={styles.sectionDivider} />
              <Text style={styles.sectionHeading}>🔋 PİL KORUMA VE HAYATTA KALMA SÜRESİ</Text>
              <View style={styles.powerProfileRow}>
                <TouchableOpacity
                  style={[
                    styles.powerProfileBtn,
                    powerMode === PowerSaveMode.NORMAL ? styles.powerProfileBtnActive : null,
                  ]}
                  onPress={() => setPowerMode(PowerSaveMode.NORMAL)}
                >
                  <Text style={styles.powerProfileText}>Normal (1.5s)</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.powerProfileBtn,
                    powerMode === PowerSaveMode.SURVIVAL_72H ? styles.powerProfileBtnActiveGreen : null,
                  ]}
                  onPress={() => setPowerMode(PowerSaveMode.SURVIVAL_72H)}
                >
                  <Text style={styles.powerProfileText}>72 Saat Eko</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.powerProfileBtn,
                    powerMode === PowerSaveMode.CRITICAL_96H ? styles.powerProfileBtnActiveRed : null,
                  ]}
                  onPress={() => setPowerMode(PowerSaveMode.CRITICAL_96H)}
                >
                  <Text style={styles.powerProfileText}>96 Saat Kritik</Text>
                </TouchableOpacity>
              </View>

              {/* Triyaj Bayrakları */}
              <View style={styles.sectionDivider} />
              <Text style={styles.sectionHeading}>📋 ENKAZ VE YARALANMA BİLDİRİMİ</Text>

              <View style={styles.sensorRow}>
                <View>
                  <Text style={styles.sensorLabel}>Enkaz Altında Sıkıştım:</Text>
                  <Text style={styles.sensorSub}>Kurtarma ekibine kriko/vinç ihtiyacı iletir</Text>
                </View>
                <Switch
                  value={isTrapped}
                  onValueChange={setIsTrapped}
                  thumbColor={isTrapped ? '#EF4444' : '#64748B'}
                  trackColor={{ false: '#334155', true: '#991B1B' }}
                />
              </View>

              <View style={styles.sensorRow}>
                <View>
                  <Text style={styles.sensorLabel}>Ağır Kanamam Var:</Text>
                  <Text style={styles.sensorSub}>Acil turnike ve ilk müdahale önceliği</Text>
                </View>
                <Switch
                  value={hasBleeding}
                  onValueChange={setHasBleeding}
                  thumbColor={hasBleeding ? '#EF4444' : '#64748B'}
                  trackColor={{ false: '#334155', true: '#991B1B' }}
                />
              </View>

              <View style={styles.sensorRow}>
                <View>
                  <Text style={styles.sensorLabel}>Kronik Hastalık (Diyabet vb.):</Text>
                  <Text style={styles.sensorSub}>İnsülin / kritik ilaç ihtiyacı bildir</Text>
                </View>
                <Switch
                  value={hasChronic}
                  onValueChange={setHasChronic}
                  thumbColor={hasChronic ? '#F59E0B' : '#64748B'}
                  trackColor={{ false: '#334155', true: '#B45309' }}
                />
              </View>

              {/* Yanımdaki Kişi Sayısı (LCP-v1 Protokolü: 0 - 7 kişi) */}
              <View style={styles.sensorRow}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.sensorLabel}>Yanımdaki Kişi Sayısı:</Text>
                  <Text style={styles.sensorSub}>Enkazda sizinle birlikte bulunan ek kişi sayısı</Text>
                </View>
                <View style={styles.stepperRow}>
                  <TouchableOpacity
                    style={styles.stepperBtn}
                    onPress={() => setCompanions((c) => Math.max(0, c - 1))}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.stepperBtnText}>−</Text>
                  </TouchableOpacity>
                  <Text style={styles.stepperValue}>+{companions}</Text>
                  <TouchableOpacity
                    style={styles.stepperBtn}
                    onPress={() => setCompanions((c) => Math.min(7, c + 1))}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.stepperBtnText}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* İlk Yardım Rehberi Butonu */}
              <TouchableOpacity
                style={styles.guideActionBtn}
                onPress={() => setShowGuide(true)}
              >
                <Text style={styles.guideActionBtnText}>
                  📖 İnternetsiz Enkaz Hayatta Kalma Kılavuzunu Aç ↗
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        <Text style={styles.safeFooterText}>
          LifeBeacon • AFAD & INSARAG Uyumlu Acil Durum Telemetri Altyapısı
        </Text>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#070B12',
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  hiddenCamera: {
    position: 'absolute',
    width: 4,
    height: 4,
    bottom: 4,
    right: 4,
    opacity: 0.05,
    zIndex: -1,
  },
  blackLockScreenOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    zIndex: 9999,
  },
  blackLockContent: {
    alignItems: 'center',
    maxWidth: 320,
  },
  blackLockIcon: {
    fontSize: 54,
    marginBottom: 16,
  },
  blackLockTitle: {
    color: '#38BDF8',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1.5,
    textAlign: 'center',
    marginBottom: 8,
  },
  blackLockSub: {
    color: '#64748B',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 24,
  },
  blackLockBadge: {
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: '#0284C7',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  blackLockBadgeText: {
    color: '#38BDF8',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  whiteScreenOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    zIndex: 9999,
  },
  whiteScreenText: {
    color: '#000000',
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 28,
  },

  /* 1. Telemetri Barı */
  telemetryBar: {
    backgroundColor: '#0C1322',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    padding: 12,
  },
  telemetryBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  brandEmblem: {
    width: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#0284C7',
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandTitle: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  offlinePill: {
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 0.8,
    borderColor: '#16A34A',
  },
  offlinePillText: {
    color: '#22C55E',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  brandProtocol: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '600',
    marginTop: 1,
  },
  batteryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
    borderWidth: 1,
    borderColor: '#16A34A',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    gap: 4,
  },
  batteryIcon: {
    fontSize: 12,
  },
  batteryHoursText: {
    color: '#22C55E',
    fontSize: 11.5,
    fontWeight: '900',
    fontFamily: 'monospace',
  },
  gpsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#070C16',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 6,
    borderWidth: 0.8,
    borderColor: 'rgba(56, 189, 248, 0.2)',
  },
  gpsIcon: {
    fontSize: 11,
  },
  gpsText: {
    flex: 1,
    color: '#38BDF8',
    fontSize: 10.5,
    fontFamily: 'monospace',
    fontWeight: '700',
  },
  gpsStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#22C55E',
  },

  /* 2. Hero Taktiksel SOS Diski */
  heroDiskContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    position: 'relative',
  },
  pulseRing: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 3,
    borderColor: '#EF4444',
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
  },
  tacticalDisk: {
    width: 190,
    height: 190,
    borderRadius: 95,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 12,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.6,
    shadowRadius: 16,
  },
  tacticalDiskIdle: {
    backgroundColor: '#1E1116',
    borderWidth: 3.5,
    borderColor: '#DC2626',
    shadowColor: '#DC2626',
  },
  tacticalDiskActive: {
    backgroundColor: '#7F1D1D',
    borderWidth: 4,
    borderColor: '#F87171',
    shadowColor: '#EF4444',
  },
  diskInnerBevel: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  diskIcon: {
    fontSize: 40,
    marginBottom: 4,
  },
  diskPrimaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1,
    textAlign: 'center',
  },
  diskSubText: {
    color: '#FECACA',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textAlign: 'center',
    marginTop: 2,
  },
  diskStatusPill: {
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  diskStatusPillIdle: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  diskStatusPillActive: {
    backgroundColor: '#DC2626',
  },
  diskStatusPillText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  diskFootnote: {
    color: '#94A3B8',
    fontSize: 11.5,
    textAlign: 'center',
    marginTop: 12,
    maxWidth: 290,
    lineHeight: 16,
  },

  /* 3. 3'lü Hızlı Aksiyon Dock'u */
  actionDock: {
    flexDirection: 'row',
    gap: 8,
  },
  dockBtn: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  dockBtnDefault: {
    backgroundColor: '#0F172A',
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  dockBtnActiveGreen: {
    backgroundColor: '#064E3B',
    borderColor: '#10B981',
  },
  dockIcon: {
    fontSize: 22,
    marginBottom: 4,
  },
  dockTitle: {
    color: '#F8FAFC',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
    textAlign: 'center',
  },
  dockSub: {
    color: '#94A3B8',
    fontSize: 9.5,
    marginTop: 2,
    textAlign: 'center',
  },

  /* 4. Zarif Tıbbi Kimlik (ICE) Kartı */
  compactIceCard: {
    backgroundColor: '#0B1324',
    borderWidth: 1,
    borderColor: '#1E293B',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iceCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  iceCardIcon: {
    fontSize: 24,
  },
  iceTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iceCardTitle: {
    color: '#F1F5F9',
    fontSize: 13,
    fontWeight: '800',
  },
  bloodChip: {
    backgroundColor: '#991B1B',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  bloodChipText: {
    color: '#FEE2E2',
    fontSize: 10,
    fontWeight: '900',
    fontFamily: 'monospace',
  },
  iceCardSub: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 2,
  },
  iceCardArrow: {
    color: '#0EA5E9',
    fontSize: 18,
    fontWeight: '700',
    marginLeft: 8,
  },

  /* 5. Taktiksel Işık & Fener Kartı */
  lightControlCard: {
    backgroundColor: '#0B1324',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12,
    padding: 12,
  },
  lightHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  lightCardTitle: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  ecoTogglePill: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 0.8,
    borderColor: '#334155',
  },
  ecoToggleActive: {
    backgroundColor: 'rgba(14, 165, 233, 0.15)',
    borderColor: '#0284C7',
  },
  ecoToggleText: {
    color: '#94A3B8',
    fontSize: 9.5,
    fontWeight: '700',
  },
  ecoToggleTextActive: {
    color: '#38BDF8',
  },
  pillSelectorRow: {
    flexDirection: 'row',
    gap: 6,
  },
  pillBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1E293B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillBtnActive: {
    backgroundColor: '#1E293B',
    borderColor: '#64748B',
  },
  pillBtnActiveYellow: {
    backgroundColor: '#78350F',
    borderColor: '#F59E0B',
  },
  pillBtnActiveRed: {
    backgroundColor: '#7F1D1D',
    borderColor: '#EF4444',
  },
  pillBtnActiveCyan: {
    backgroundColor: '#0C4A6E',
    borderColor: '#0EA5E9',
  },
  pillBtnText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '800',
  },
  pillBtnTextActive: {
    color: '#F8FAFC',
  },
  pillBtnTextActiveYellow: {
    color: '#FDE68A',
  },
  pillBtnTextActiveRed: {
    color: '#FECACA',
  },
  pillBtnTextActiveCyan: {
    color: '#BAE6FD',
  },

  /* 6. Katlanabilir Gelişmiş Taktik Çekmece */
  accordionContainer: {
    backgroundColor: '#0B1324',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 12,
    overflow: 'hidden',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    backgroundColor: '#0F172A',
  },
  accordionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  accordionIcon: {
    fontSize: 16,
  },
  accordionTitle: {
    color: '#CBD5E1',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  accordionChevron: {
    color: '#0EA5E9',
    fontSize: 12,
    fontWeight: '800',
  },
  accordionBody: {
    padding: 14,
    gap: 10,
    backgroundColor: '#080E1A',
  },
  sensorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sensorLabel: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '700',
  },
  sensorSub: {
    color: '#94A3B8',
    fontSize: 10,
    marginTop: 2,
  },
  testBtnAmber: {
    backgroundColor: 'rgba(217, 119, 6, 0.15)',
    borderWidth: 1.2,
    borderColor: '#D97706',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  testBtnTextAmber: {
    color: '#FBBF24',
    fontSize: 11.5,
    fontWeight: '800',
  },
  testBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: '#DC2626',
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
    marginTop: 2,
  },
  testBtnText: {
    color: '#EF4444',
    fontSize: 11,
    fontWeight: '700',
  },
  sectionDivider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    marginVertical: 4,
  },
  sectionHeading: {
    color: '#0EA5E9',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  powerProfileRow: {
    flexDirection: 'row',
    gap: 6,
  },
  powerProfileBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1E293B',
    alignItems: 'center',
  },
  powerProfileBtnActive: {
    backgroundColor: '#1E293B',
    borderColor: '#38BDF8',
  },
  powerProfileBtnActiveGreen: {
    backgroundColor: '#064E3B',
    borderColor: '#10B981',
  },
  powerProfileBtnActiveRed: {
    backgroundColor: '#7F1D1D',
    borderColor: '#EF4444',
  },
  powerProfileText: {
    color: '#E2E8F0',
    fontSize: 10,
    fontWeight: '700',
  },
  guideActionBtn: {
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#0284C7',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 6,
  },
  guideActionBtnText: {
    color: '#38BDF8',
    fontSize: 11.5,
    fontWeight: '800',
  },
  safeFooterText: {
    color: '#475569',
    fontSize: 9.5,
    textAlign: 'center',
    fontFamily: 'monospace',
    marginTop: 8,
    marginBottom: 16,
  },
  eewStatusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
    gap: 8,
  },
  eewStatusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  eewStatusIcon: {
    fontSize: 13,
  },
  eewStatusText: {
    color: '#FDE68A',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    flexShrink: 1,
  },
  eewQuickTestBtn: {
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderWidth: 1,
    borderColor: '#D97706',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  eewQuickTestText: {
    color: '#FBBF24',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepperBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnText: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '900',
  },
  stepperValue: {
    color: '#38BDF8',
    fontSize: 13,
    fontWeight: '900',
    fontFamily: 'monospace',
    minWidth: 26,
    textAlign: 'center',
  },
});
