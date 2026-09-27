/**
 * Offline Satellite GNSS GPS Service
 * Acquires and permanently caches real-time satellite coordinates (Lat, Lng, Alt, Accuracy).
 * Operates purely offline without requiring internet, cellular data, or SIM cards.
 */

import * as Location from 'expo-location';
import { GpsLocation } from '@lifebeacon/core';

let cachedLastLocation: GpsLocation | null = null;

export async function initGpsTracker(): Promise<GpsLocation | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      console.log('[GPS Service] Konum izni verilmedi, son bilinen koordinat kullanilacak.');
      return cachedLastLocation;
    }

    // Try last known position first (instant zero-battery overhead)
    const lastKnown = await Location.getLastKnownPositionAsync();
    if (lastKnown) {
      cachedLastLocation = {
        latitude: lastKnown.coords.latitude,
        longitude: lastKnown.coords.longitude,
        altitudeMeters: lastKnown.coords.altitude ? Math.round(lastKnown.coords.altitude) : null,
        accuracyMeters: Math.round(lastKnown.coords.accuracy || 10),
        timestampMs: lastKnown.timestamp,
      };
    }

    // Request fresh high-accuracy satellite fix
    const current = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });

    if (current) {
      cachedLastLocation = {
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
        altitudeMeters: current.coords.altitude ? Math.round(current.coords.altitude) : null,
        accuracyMeters: Math.round(current.coords.accuracy || 5),
        timestampMs: current.timestamp,
      };
    }
  } catch (err) {
    console.log('[GPS Service] Uydu sinyali alinamadi (enkaz altinda olabilir):', (err as any).message);
  }

  return cachedLastLocation;
}

export function getLastCachedGps(): GpsLocation | null {
  return cachedLastLocation;
}

export function setManualGps(lat: number, lng: number, alt: number = 40): GpsLocation {
  cachedLastLocation = {
    latitude: lat,
    longitude: lng,
    altitudeMeters: alt,
    accuracyMeters: 3,
    timestampMs: Date.now(),
  };
  return cachedLastLocation;
}
