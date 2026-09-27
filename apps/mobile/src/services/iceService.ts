/**
 * In Case of Emergency (ICE) Offline Medical Profile Service
 * Stores critical personal identity, allergies, chronic illnesses, and
 * primary/secondary family emergency contacts using AsyncStorage.
 * Fully operational offline without network or cloud dependency.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

export interface IceProfile {
  fullName: string;
  bloodGroup: string;
  birthYear: string;
  primaryContactName: string;
  primaryContactPhone: string;
  secondaryContactName: string;
  secondaryContactPhone: string;
  allergies: string;
  chronicDiseases: string;
  medications: string;
  emergencyNotes: string;
}

const STORAGE_KEY = '@lifebeacon_ice_profile_v1';

export const DEFAULT_ICE_PROFILE: IceProfile = {
  fullName: '',
  bloodGroup: 'Bilinmiyor',
  birthYear: '',
  primaryContactName: '',
  primaryContactPhone: '',
  secondaryContactName: '',
  secondaryContactPhone: '',
  allergies: '',
  chronicDiseases: '',
  medications: '',
  emergencyNotes: '',
};

let cachedProfile: IceProfile | null = null;

export async function loadIceProfile(): Promise<IceProfile> {
  if (cachedProfile) return cachedProfile;

  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: IceProfile = { ...DEFAULT_ICE_PROFILE, ...JSON.parse(raw) };
      cachedProfile = parsed;
      return parsed;
    }
  } catch (err) {
    console.log('[ICE Service] Profil yuklenirken hata:', err);
  }

  const defaultProfile: IceProfile = { ...DEFAULT_ICE_PROFILE };
  cachedProfile = defaultProfile;
  return defaultProfile;
}

export async function saveIceProfile(profile: IceProfile): Promise<boolean> {
  try {
    cachedProfile = { ...profile };
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    console.log('[ICE Service] Tibbi kimlik profili basariyla kaydedildi.');
    return true;
  } catch (err) {
    console.error('[ICE Service] Profil kaydedilemedi:', err);
    return false;
  }
}

export function getCachedIceProfile(): IceProfile | null {
  return cachedProfile;
}

export function formatIceSmsSummary(profile: IceProfile): string {
  const parts: string[] = [];
  if (profile.fullName.trim()) parts.push(`ISIM: ${profile.fullName.trim()}`);
  if (profile.bloodGroup && profile.bloodGroup !== 'Bilinmiyor') parts.push(`KAN: ${profile.bloodGroup}`);
  if (profile.chronicDiseases.trim()) parts.push(`KRONIK: ${profile.chronicDiseases.trim()}`);
  if (profile.allergies.trim()) parts.push(`ALERJI: ${profile.allergies.trim()}`);
  if (profile.medications.trim()) parts.push(`ILAC: ${profile.medications.trim()}`);
  return parts.length > 0 ? `\n[TIBBI KIMLIK]: ${parts.join(' | ')}` : '';
}
