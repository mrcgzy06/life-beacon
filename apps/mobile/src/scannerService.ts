/**
 * Mobile Rescuer Scanner Service (Kurtarma / Radar Modu)
 * Manages BLE Central Scanning, Mesh WebSocket, and GPS Merging.
 */

import {
  decodeLifeBeacon,
  decodeIBeaconFallback,
  encodeLifeBeacon,
  DecodedBeacon,
  RSSIKalmanFilter,
  estimateDistanceMeters,
  DEFAULT_DISASTER_PROPAGATION,
  BloodGroup,
  AgeGroup,
  PacketType,
  LifeBeaconPayload,
} from '@lifebeacon/core';
import Constants from 'expo-constants';

export interface DiscoveredSurvivorRecord {
  beacon: DecodedBeacon;
  kalmanFilter: RSSIKalmanFilter;
  lastSeenTimestamp: number;
}

function getRelayIp(): string {
  const hostUri = Constants.expoConfig?.hostUri || (Constants as any).manifest?.debuggerHost || '';
  return hostUri ? hostUri.split(':')[0] : '192.168.0.17';
}

export class MobileScannerService {
  private isScanning: boolean = false;
  private survivorsMap: Map<number, DiscoveredSurvivorRecord> = new Map();
  private onUpdateCallback: ((survivors: DecodedBeacon[]) => void) | null = null;
  private ws: WebSocket | null = null;
  private reconnectTimer: any = null;
  private pollInterval: any = null;

  public setUpdateListener(callback: (survivors: DecodedBeacon[]) => void) {
    this.onUpdateCallback = callback;
  }

  public startScanning() {
    this.isScanning = true;
    this.survivorsMap.clear();
    console.log('[LifeBeacon Scanner] BLE Taraması Başlatıldı...');
    this.connectRelay();
    this.fetchRecentSurvivors();

    // Periyodik olarak (2.5s) son sinyalleri sorgula
    this.pollInterval = setInterval(() => {
      if (this.isScanning) {
        this.fetchRecentSurvivors();
      }
    }, 2500);
  }

  private connectRelay() {
    if (!this.isScanning) return;
    try {
      const ip = getRelayIp();
      const url = `ws://${ip}:8082`;
      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        console.log(`[LifeBeacon Scanner] Mesh Radar Baglandi: ${url}`);
      };

      this.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string);
          if (msg.type === 'CHIRP' && Array.isArray(msg.packet)) {
            const rawData = new Uint8Array(msg.packet);
            this.handleRawBleAdvertisement(rawData, msg.rssi || -60, undefined, undefined, msg.gps);
          }
        } catch (err) {
          console.error('[LifeBeacon Scanner] Mesaj cozumleme hatasi:', err);
        }
      };

      this.ws.onclose = () => {
        if (this.isScanning) {
          this.reconnectTimer = setTimeout(() => this.connectRelay(), 2000);
        }
      };

      this.ws.onerror = () => {};
    } catch (_) {}
  }

  private async fetchRecentSurvivors() {
    try {
      const ip = getRelayIp();
      const res = await fetch(`http://${ip}:8082/recent`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.chirps)) {
          for (const item of data.chirps) {
            if (item && Array.isArray(item.packet)) {
              this.handleRawBleAdvertisement(
                new Uint8Array(item.packet),
                item.rssi || -62,
                undefined,
                undefined,
                item.gps
              );
            }
          }
        }
      }
    } catch (_) {}
  }

  public stopScanning() {
    this.isScanning = false;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.pollInterval) clearInterval(this.pollInterval);
    if (this.ws) {
      try {
        this.ws.close();
      } catch (_) {}
      this.ws = null;
    }
    console.log('[LifeBeacon Scanner] BLE Taraması Durduruldu.');
  }

  /**
   * Called whenever native BLE hardware or Mesh Relay receives an advertisement packet
   */
  public handleRawBleAdvertisement(
    serviceData: Uint8Array | null,
    rssi: number,
    ibeaconMajor?: number,
    ibeaconMinor?: number,
    injectedGps?: any
  ) {
    if (!this.isScanning) return;

    let decoded: DecodedBeacon | null = null;

    // 1. Standart 17-bayt LCP-v1 paketi
    if (serviceData && serviceData.length >= 17) {
      decoded = decodeLifeBeacon(serviceData, rssi);
    }

    // 2. iOS iBeacon Fallback
    if (!decoded && ibeaconMajor !== undefined && ibeaconMinor !== undefined) {
      decoded = decodeIBeaconFallback(ibeaconMajor, ibeaconMinor, rssi) as DecodedBeacon;
    }

    if (!decoded) return;

    if (injectedGps && !decoded.gpsLocation) {
      decoded.gpsLocation = injectedGps;
    }

    // Kalman filtresini guncelle veya olustur
    let record = this.survivorsMap.get(decoded.uid);
    if (!record) {
      record = {
        beacon: decoded,
        kalmanFilter: new RSSIKalmanFilter(0.12, 3.5),
        lastSeenTimestamp: Date.now(),
      };
      this.survivorsMap.set(decoded.uid, record);
    } else {
      // Merge GPS coordinates and medical vitals across frames
      if (decoded.packetType === PacketType.GPS_COORDINATES_CHIRP && decoded.gpsLocation) {
        record.beacon.gpsLocation = decoded.gpsLocation;
      } else {
        const existingGps = record.beacon.gpsLocation;
        record.beacon = {
          ...decoded,
          gpsLocation: decoded.gpsLocation || existingGps,
        };
      }
    }

    // RSSI Kalman filtreleme ve enkaz mesafe hesaplama
    const smoothedRssi = record.kalmanFilter.update(rssi);
    record.beacon.filteredRssi = Math.round(smoothedRssi * 10) / 10;
    record.beacon.estimatedDistanceMeters = estimateDistanceMeters(
      smoothedRssi,
      0,
      DEFAULT_DISASTER_PROPAGATION
    );

    record.lastSeenTimestamp = Date.now();

    this.notifySubscribers();
  }

  public injectTestSurvivor(
    bloodGroup: BloodGroup = BloodGroup.A_POS,
    isTrapped: boolean = true,
    hasBleeding: boolean = false
  ) {
    const testPayload: LifeBeaconPayload = {
      version: 1,
      packetType: PacketType.EMERGENCY_CHIRP,
      uid: Math.floor(Math.random() * 0xffff),
      isConscious: true,
      isTrapped,
      hasSevereBleeding: hasBleeding,
      audioDistressDetected: false,
      companionCount: 0,
      bloodGroup,
      ageGroup: AgeGroup.ADULT,
      hasChronicCondition: false,
      batteryPercent: 82,
      isExternalPower: false,
      estimatedBatteryHours: 62,
      barometricDeltaMeters: -1.8,
      sequenceNumber: 1,
      gpsLocation: {
        latitude: 41.008237,
        longitude: 28.978358,
        altitudeMeters: 38,
        accuracyMeters: 4,
        timestampMs: Date.now(),
      },
    };

    const raw = encodeLifeBeacon(testPayload);
    const mockRssi = isTrapped ? -62 : -74;
    this.handleRawBleAdvertisement(raw, mockRssi, undefined, undefined, testPayload.gpsLocation);
  }

  private notifySubscribers() {
    if (!this.onUpdateCallback) return;

    // 12 saniyeden uzun suredir sinyal gelmeyenleri temizle
    const now = Date.now();
    for (const [uid, record] of this.survivorsMap.entries()) {
      if (now - record.lastSeenTimestamp > 12000) {
        this.survivorsMap.delete(uid);
      }
    }

    // Triyaj aciliyetine ve mesafeye gore sirala
    const list = Array.from(this.survivorsMap.values())
      .map((r) => r.beacon)
      .sort((a, b) => b.triage.urgencyScore - a.triage.urgencyScore);

    this.onUpdateCallback(list);
  }
}
