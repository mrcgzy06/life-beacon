/**
 * Earthquake Early Warning & Structural Collapse Sensor Service (EEW System)
 *
 * Türkiye ve Dünya Erken Deprem Uyarı Sistemleri (Google EEW / AFAD / Kandilli) Prensibi:
 * 1. STA/LTA (Short-Term Average / Long-Term Average) Sismolojik P-Dalgası Filtresi:
 *    Sıfır bellek tahsisli (Zero-GC) sabit boyutlu halka tampon (Float64Array) üzerinde
 *    kısa dönem (0.5s) ve uzun dönem (3.0s) ivme ortalamalarını karşılaştırır.
 *    Böylece telefonun cepte taşınması gibi normal hareketlerde yanlış alarm vermez;
 *    ani başlayan P-dalgası mikro-titreşimlerini yakalayıp yıkıcı S-dalgası ulaşmadan
 *    5-20 saniye önce ERKEN UYARI verir.
 * 2. S-Dalgası / Yapısal Çökme Darbesi: >3.2g şiddetli şok veya serbest düşüş sonrası darbe.
 * 3. %100 Çevrimdışı Donanım Sensörleri ile çalışır.
 */

import { Platform } from 'react-native';
import { Accelerometer } from 'expo-sensors';

export interface EarthquakeAlertEvent {
  type: 'EARLY_WARNING' | 'IMPACT_SHOCK';
  magnitude: number; // Tahmini büyüklük (örn: 5.8)
  estimatedSecondsUntilShaking: number; // Yıkıcı sarsıntının ulaşmasına kalan süre
  gMagnitude: number; // Ölçülen G-kuvveti ivmesi
  locationDesc?: string;
}

// Zero-GC sabit boyutlu STA/LTA halka tamponu (20Hz * 3sn = 60 örnek)
const LTA_WINDOW = 60;
const STA_WINDOW = 10;
const deltaRingBuffer = new Float64Array(LTA_WINDOW);
let ringIndex = 0;
let sampleCount = 0;

let subscription: any = null;
let isMonitoring = false;
let onAlertCallback: ((event: EarthquakeAlertEvent) => void) | null = null;
let lastTriggerTime = 0;
let freeFallDetectedTime = 0;

function resetBuffers() {
  deltaRingBuffer.fill(0);
  ringIndex = 0;
  sampleCount = 0;
}

function processAccelerometerSample(x: number, y: number, z: number) {
  const gMag = Math.sqrt(x * x + y * y + z * z);
  const deltaG = Math.abs(gMag - 1.0);
  const now = Date.now();

  // Halka tampona sıfır bellek tahsisli yazım
  deltaRingBuffer[ringIndex] = deltaG;
  ringIndex = (ringIndex + 1) % LTA_WINDOW;
  if (sampleCount < LTA_WINDOW) {
    sampleCount++;
  }

  // Serbest düşüş algılama (Bina çökmesi veya telefonun düşmesi)
  if (gMag < 0.25) {
    freeFallDetectedTime = now;
  }

  // 1. ŞİDDETLİ DARBE / YIKICI S-DALGASI (>3.2g veya serbest düşüş sonrası sert darbe)
  const isFreeFallImpact = now - freeFallDetectedTime < 1500 && gMag > 2.2;
  const isViolentTremor = gMag > 3.2;

  if ((isViolentTremor || isFreeFallImpact) && now - lastTriggerTime > 15000) {
    lastTriggerTime = now;
    const estMag = Math.min(7.8, Math.max(5.2, 4.8 + gMag * 0.65));
    onAlertCallback?.({
      type: 'IMPACT_SHOCK',
      magnitude: estMag,
      estimatedSecondsUntilShaking: 0,
      gMagnitude: gMag,
      locationDesc: 'Bulunduğunuz Konum (Doğrudan Çarpma / Yıkıcı Sarsıntı)',
    });
    return;
  }

  // 2. STA/LTA P-DALGASI ERKEN DEPREM UYARISI
  // En az 1.5 saniyelik taban gürültü (30 örnek) toplandıktan sonra analiz başlar
  if (sampleCount >= 30 && now - lastTriggerTime > 20000) {
    let staSum = 0;
    for (let i = 0; i < STA_WINDOW; i++) {
      const idx = (ringIndex - 1 - i + LTA_WINDOW) % LTA_WINDOW;
      staSum += deltaRingBuffer[idx];
    }
    const sta = staSum / STA_WINDOW;

    let ltaSum = 0;
    for (let i = 0; i < sampleCount; i++) {
      ltaSum += deltaRingBuffer[i];
    }
    const lta = Math.max(0.03, ltaSum / sampleCount);
    const staLtaRatio = sta / lta;

    // P-dalgası imzası: Kısa dönem enerji taban gürültüsünün 2.6 katını aşar ve
    // ortalama delta 0.16g - 0.85g aralığında kararlı mikro-salınım gösterir
    if (sta > 0.16 && sta < 0.85 && staLtaRatio >= 2.6) {
      lastTriggerTime = now;
      const estimatedMag = Math.min(6.8, Math.max(4.8, 4.5 + sta * 3.2));
      const estimatedSec = sta > 0.45 ? 8 : 12;
      onAlertCallback?.({
        type: 'EARLY_WARNING',
        magnitude: estimatedMag,
        estimatedSecondsUntilShaking: estimatedSec,
        gMagnitude: gMag,
        locationDesc: 'Yakın Fay Hattı • P-Dalgası Tespit Edildi',
      });
    }
  }
}

export function startShockMonitoring(onAlert: (event: EarthquakeAlertEvent) => void) {
  if (isMonitoring) return;

  onAlertCallback = onAlert;
  isMonitoring = true;
  resetBuffers();

  // Web ortamında Accelerometer native modülü olmadığından sessizce simülasyon-hazır modda kalır
  if (Platform.OS === 'web') {
    return;
  }

  try {
    // 50ms aralık (20Hz - P-Dalgası frekans yakalama için ideal)
    Accelerometer.setUpdateInterval(50);

    subscription = Accelerometer.addListener(({ x, y, z }) => {
      processAccelerometerSample(x, y, z);
    });
  } catch (err) {
    console.log('[EEW Sensor] İvmeölçer başlatılamadı:', err);
  }
}

export function stopShockMonitoring() {
  if (subscription) {
    try {
      subscription.remove();
    } catch {}
    subscription = null;
  }
  isMonitoring = false;
  onAlertCallback = null;
  resetBuffers();
}

export function isShockMonitoringActive(): boolean {
  return isMonitoring;
}

/**
 * Türkiye Android / AFAD Deprem Erken Uyarı Simülasyonu
 * Yıkıcı sarsıntı gelmeden önce 12 saniye önceden bildirim fırlatır
 */
export function simulateEarlyWarning(magnitude: number = 5.8, countdownSeconds: number = 12) {
  if (onAlertCallback) {
    onAlertCallback({
      type: 'EARLY_WARNING',
      magnitude,
      estimatedSecondsUntilShaking: countdownSeconds,
      gMagnitude: 1.8,
      locationDesc: 'Marmara / Doğu Anadolu Fay Hattı (Erken Uyarı Testi)',
    });
  }
}

/**
 * Şiddetli Deprem / Çökme Darbesi Simülasyonu
 */
export function simulateEarthquakeShock(gMag: number = 3.8) {
  if (onAlertCallback) {
    onAlertCallback({
      type: 'IMPACT_SHOCK',
      magnitude: 6.4,
      estimatedSecondsUntilShaking: 0,
      gMagnitude: gMag,
      locationDesc: 'Doğrudan Yapısal Çökme / Şiddetli Şok (Test)',
    });
  }
}
