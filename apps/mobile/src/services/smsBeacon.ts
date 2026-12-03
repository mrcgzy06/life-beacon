/**
 * Offline 2G/GSM Emergency SMS Dispatcher
 * Pre-formats and launches an emergency SMS containing exact satellite GPS coordinates,
 * blood group, entrapment triage status, and ICE medical profile.
 * Operates through 2G GSM cellular control channels without requiring 4G/5G mobile internet.
 */

import { Linking, Platform } from 'react-native';
import { BloodGroup, BloodGroupLabels, GpsLocation } from '@lifebeacon/core';
import { loadIceProfile, formatIceSmsSummary } from './iceService';

export interface EmergencySmsData {
  bloodGroup: BloodGroup;
  isTrapped: boolean;
  hasBleeding: boolean;
  companions: number;
  batteryPercent: number;
  gps: GpsLocation | null;
  targetPhone?: string; // e.g. "112" or relative's number
}

export async function formatEmergencySmsAsync(data: EmergencySmsData): Promise<string> {
  const blood = BloodGroupLabels[data.bloodGroup];
  const trappedStr = data.isTrapped ? 'EVET' : 'HAYIR';
  const bleedStr = data.hasBleeding ? 'EVET' : 'HAYIR';

  let locationStr = 'Bilinmiyor (Enkaz Altinda)';
  if (data.gps) {
    locationStr = `${data.gps.latitude.toFixed(6)}, ${data.gps.longitude.toFixed(6)} (±${data.gps.accuracyMeters || 5}m)\nHarita: https://maps.google.com/?q=${data.gps.latitude},${data.gps.longitude}`;
  }

  const ice = await loadIceProfile();
  const iceSummary = formatIceSmsSummary(ice);

  return (
    `[AFAD / 112 ACIL IMDAT MESAJI]\n` +
    `ENKAZ ALTINDAYIM YARDIM EDIN!\n` +
    `Konum: ${locationStr}\n` +
    `Kan Grubu: ${blood}\n` +
    `Sıkışma: ${trappedStr} | Ağır Kanama: ${bleedStr}\n` +
    `Yanımdaki Kişi: +${data.companions}\n` +
    `Batarya: %${data.batteryPercent}` +
    `${iceSummary}\n` +
    `LifeBeacon LCP-v1 Radyo Sinyali Aktif!`
  );
}

export async function sendEmergencySms(data: EmergencySmsData): Promise<boolean> {
  const ice = await loadIceProfile();
  const bodyText = await formatEmergencySmsAsync(data);
  const body = encodeURIComponent(bodyText);

  // If primary contact exists, set as recipient, else default to 112 or empty
  let recipient = data.targetPhone;
  if (!recipient) {
    if (ice.primaryContactPhone.trim()) {
      recipient = ice.primaryContactPhone.trim();
    } else {
      recipient = '112';
    }
  }

  // Platform-specific SMS URI scheme
  const separator = Platform.OS === 'ios' ? '&' : '?';
  const url = `sms:${recipient}${separator}body=${body}`;

  // Web tarayıcılarında sms: bağlantısı yanında metni panoya da kopyala (kesintisiz yedek)
  if (Platform.OS === 'web') {
    try {
      const nav = (globalThis as any).navigator;
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(bodyText);
      }
    } catch {}
  }

  try {
    const supported = await Linking.canOpenURL(url);
    if (supported) {
      await Linking.openURL(url);
      return true;
    } else {
      // Fallback without recipient
      await Linking.openURL(`sms:${separator}body=${body}`);
      return true;
    }
  } catch (err) {
    console.error('[SMS Beacon] SMS uygulamasi baslatilamadi:', err);
    return Platform.OS === 'web';
  }
}
