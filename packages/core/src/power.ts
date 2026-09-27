/**
 * LifeBeacon Ultra-Low Power & Survival Duty Cycle Engine
 * Calculates battery drain budgets, adaptive duty cycle parameters,
 * and remaining survival hours for the 72-96 hour Golden Survival Window.
 */

import { PowerSaveMode } from './types.js';

export interface PowerBudgetReport {
  mode: PowerSaveMode;
  chirpIntervalMs: number;
  radioActiveDurationMs: number;
  estimatedCurrentMa: number;
  estimatedSurvivalHours: number;
  isEcoFlashRecommended: boolean;
  recommendations: string[];
}

export interface PowerBudgetInput {
  batteryPercent: number;          // 0 - 100
  batteryCapacityMah?: number;     // Standard smartphone battery: defaults to 4000 mAh
  isTorchActive: boolean;
  isEcoFlash: boolean;
  isScreenOn: boolean;
  userSelectedMode?: PowerSaveMode;
}

/**
 * Evaluates device power consumption and calculates exact survival hours.
 */
export function calculatePowerBudget(input: PowerBudgetInput): PowerBudgetReport {
  const capacityMah = input.batteryCapacityMah || 4000;
  const remainingMah = (Math.max(1, Math.min(100, input.batteryPercent)) / 100) * capacityMah;

  // Determine optimal power mode based on battery % if not manually forced
  let mode = input.userSelectedMode || PowerSaveMode.NORMAL;
  if (!input.userSelectedMode) {
    if (input.batteryPercent <= 15) {
      mode = PowerSaveMode.CRITICAL_96H;
    } else if (input.batteryPercent <= 40) {
      mode = PowerSaveMode.SURVIVAL_72H;
    } else {
      mode = PowerSaveMode.NORMAL;
    }
  }

  let chirpIntervalMs = 1500;
  let radioActiveDurationMs = 15;
  let baseRadioMa = 0.15; // Average current for BLE advertising

  switch (mode) {
    case PowerSaveMode.CRITICAL_96H:
      chirpIntervalMs = 10000; // 10 seconds interval
      radioActiveDurationMs = 10;
      baseRadioMa = 0.02;
      break;
    case PowerSaveMode.SURVIVAL_72H:
      chirpIntervalMs = 4000;  // 4 seconds interval
      radioActiveDurationMs = 12;
      baseRadioMa = 0.05;
      break;
    case PowerSaveMode.NORMAL:
    default:
      chirpIntervalMs = 1500;  // 1.5 seconds interval
      radioActiveDurationMs = 15;
      baseRadioMa = 0.15;
      break;
  }

  // Baseline deep sleep standby current (Android / iOS kernel in standby)
  let totalCurrentMa = 12.0 + baseRadioMa;

  // Screen Impact:
  // Pure AMOLED black (0 nits) draws ~3-5 mA.
  // Full white/colored screen draws ~250-450 mA!
  if (input.isScreenOn) {
    totalCurrentMa += 220.0;
  } else {
    totalCurrentMa += 3.0;
  }

  // Flashlight Impact:
  // Continuous torch draws ~350-500 mA (drains full battery in 3-6 hours).
  // Eco-Flash (30ms pulse every 3000ms): average current is only ~3.5 mA!
  if (input.isTorchActive) {
    if (input.isEcoFlash) {
      totalCurrentMa += 4.0; // 30ms pulse
    } else {
      totalCurrentMa += 320.0; // Continuous LED
    }
  }

  const rawHours = remainingMah / totalCurrentMa;
  const estimatedSurvivalHours = Math.max(1, Math.round(rawHours * 10) / 10);

  const recommendations: string[] = [];
  if (input.isTorchActive && !input.isEcoFlash) {
    recommendations.push('Flaş sürekli açıkken pil 3-5 saatte biter! "Eko-Çakar" moduna geçin.');
  }
  if (input.isScreenOn) {
    recommendations.push('Ekranı açık bırakmayın! "Ekranı Karart ve Kilitle (Cep Modu)" ile 0 Watt tüketime geçin.');
  }
  if (input.batteryPercent <= 20) {
    recommendations.push('Kritik pil seviyesi: Cihaz otomatik olarak 96 Saat Hayatta Kalma moduna alındı.');
  }

  return {
    mode,
    chirpIntervalMs,
    radioActiveDurationMs,
    estimatedCurrentMa: Math.round(totalCurrentMa * 10) / 10,
    estimatedSurvivalHours,
    isEcoFlashRecommended: input.isTorchActive && !input.isEcoFlash,
    recommendations,
  };
}
