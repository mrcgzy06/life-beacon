/**
 * Offline Satellite GNSS GPS Service with Persistent Storage Cache
 *
 * Acquires and permanently caches real-time satellite coordinates (Lat, Lng, Alt, Accuracy)
 * into AsyncStorage so that if the app restarts under rubble where GNSS signal is blocked,
 * the last safe satellite coordinates remain immediately available for BLE & 2G SMS dispatch.
 */

import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { GpsLocation } from '@lifebeacon/core';

const GPS_STORAGE_KEY = '@lifebeacon_last_gps_v1';

let cachedLastLocation: GpsLocation | null = null;

async function persistGpsLocation(loc: GpsLocation): Promise<void> {
  cachedLastLocation = loc;
  try {
    await AsyncStorage.setItem(GPS_STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // Non-fatal storage error
  }
}

async function loadPersistedGpsLocation(): Promise<GpsLocation | null> {
  if (cachedLastLocation) return cachedLastLocation;
  try {
    const raw = await AsyncStorage.getItem(GPS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GpsLocation;
      if (typeof parsed.latitude === 'number' && typeof parsed.longitude === 'number') {
        cachedLastLocation = parsed;
        return parsed;
      }
    }
  } catch {
    // Ignore corrupt cache
  }
  return null;
}

function getWebGeolocation(): Promise<GpsLocation | null> {
  return new Promise((resolve) => {
    const nav = (globalThis as any).navigator;
    if (!nav || !nav.geolocation) {
      resolve(null);
      return;
    }
    nav.geolocation.getCurrentPosition(
      (pos: any) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          altitudeMeters: pos.coords.altitude != null ? Math.round(pos.coords.altitude) : null,
          accuracyMeters: Math.round(pos.coords.accuracy || 15),
          timestampMs: pos.timestamp || Date.now(),
        });
      },
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 60000 }
    );
  });
}

export async function initGpsTracker(): Promise<GpsLocation | null> {
  // 1. Önce kalıcı hafızadaki son güvenli uydu koordinatını yükle (enkaz altı güvencesi)
  await loadPersistedGpsLocation();

  // 2. Web tarayıcı ortamında HTML5 Geolocation kullan
  if (Platform.OS === 'web') {
    const webLoc = await getWebGeolocation();
    if (webLoc) {
      await persistGpsLocation(webLoc);
    }
    return cachedLastLocation;
  }

  // 3. Android / iOS donanım GNSS uydusunu sorgula
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      return cachedLastLocation;
    }

    // Önce son bilinen sistem konumunu al (anında, 0 pil maliyeti)
    const lastKnown = await Location.getLastKnownPositionAsync();
    if (lastKnown) {
      await persistGpsLocation({
        latitude: lastKnown.coords.latitude,
        longitude: lastKnown.coords.longitude,
        altitudeMeters: lastKnown.coords.altitude != null ? Math.round(lastKnown.coords.altitude) : null,
        accuracyMeters: Math.round(lastKnown.coords.accuracy || 10),
        timestampMs: lastKnown.timestamp,
      });
    }

    // Güncel yüksek hassasiyetli uydu sabitlemesi iste
    const current = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });

    if (current) {
      await persistGpsLocation({
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
        altitudeMeters: current.coords.altitude != null ? Math.round(current.coords.altitude) : null,
        accuracyMeters: Math.round(current.coords.accuracy || 5),
        timestampMs: current.timestamp,
      });
    }
  } catch (err) {
    console.log('[GPS Service] Uydu sinyali alinamadi (son kayitli konum korunuyor):', (err as any)?.message);
  }

  return cachedLastLocation;
}

export function getLastCachedGps(): GpsLocation | null {
  return cachedLastLocation;
}

export function setManualGps(lat: number, lng: number, alt: number = 40): GpsLocation {
  const loc: GpsLocation = {
    latitude: lat,
    longitude: lng,
    altitudeMeters: alt,
    accuracyMeters: 3,
    timestampMs: Date.now(),
  };
  persistGpsLocation(loc);
  return loc;
}
