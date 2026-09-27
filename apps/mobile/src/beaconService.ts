/**
 * Mobile Beacon Service (Kurban / Fener Modu)
 * Manages BLE Peripheral Advertising, GPS Location Beaconing,
 * and Adaptive 72h/96h Duty-Cycling.
 */

import {
  LifeBeaconPayload,
  PacketType,
  BloodGroup,
  AgeGroup,
  encodeLifeBeacon,
  encodeLifeBeaconGps,
  encodeIBeaconFallback,
  PowerSaveMode,
  calculatePowerBudget,
} from '@lifebeacon/core';
import Constants from 'expo-constants';
import { getLastCachedGps } from './services/gpsService';

export interface BeaconServiceConfig {
  bloodGroup: BloodGroup;
  ageGroup: AgeGroup;
  hasChronicCondition: boolean;
  isConscious: boolean;
  isTrapped: boolean;
  hasSevereBleeding: boolean;
  companionCount: number;
}

function getRelayIp(): string {
  const hostUri = Constants.expoConfig?.hostUri || (Constants as any).manifest?.debuggerHost || '';
  return hostUri ? hostUri.split(':')[0] : '192.168.0.17';
}

export class MobileBeaconService {
  private isBroadcasting: boolean = false;
  private sequenceCounter: number = 0;
  private timerId: any = null;
  private config: BeaconServiceConfig;
  private ephemeralUid: number;
  private ws: WebSocket | null = null;
  private onChirpSentCallback: ((seq: number, type: string) => void) | null = null;
  private powerMode: PowerSaveMode = PowerSaveMode.NORMAL;

  constructor(config: BeaconServiceConfig) {
    this.config = config;
    this.ephemeralUid = Math.floor(Math.random() * 0xffffffff);
  }

  public setChirpListener(cb: (seq: number, type: string) => void) {
    this.onChirpSentCallback = cb;
  }

  public setPowerMode(mode: PowerSaveMode, batteryPercent: number = 80) {
    this.powerMode = mode;
    if (this.isBroadcasting) {
      // Re-arm timer with new interval
      if (this.timerId) clearInterval(this.timerId);
      const budget = calculatePowerBudget({
        batteryPercent,
        isTorchActive: false,
        isEcoFlash: true,
        isScreenOn: false,
        userSelectedMode: mode,
      });

      this.timerId = setInterval(() => {
        this.sequenceCounter = (this.sequenceCounter + 1) & 0xffff;
        this.broadcastChirp(batteryPercent, false);
      }, budget.chirpIntervalMs);
    }
  }

  public async startBroadcasting(batteryPercent: number, isCharging: boolean = false) {
    if (this.isBroadcasting) return;
    this.isBroadcasting = true;

    this.connectRelay();

    // Broadcast immediate chirp
    this.broadcastChirp(batteryPercent, isCharging);

    const budget = calculatePowerBudget({
      batteryPercent,
      isTorchActive: false,
      isEcoFlash: true,
      isScreenOn: false,
      userSelectedMode: this.powerMode,
    });

    this.timerId = setInterval(() => {
      this.sequenceCounter = (this.sequenceCounter + 1) & 0xffff;
      this.broadcastChirp(batteryPercent, isCharging);
    }, budget.chirpIntervalMs);
  }

  private connectRelay() {
    try {
      const ip = getRelayIp();
      const url = `ws://${ip}:8082`;
      this.ws = new WebSocket(url);
      this.ws.onopen = () => {
        console.log(`[LifeBeacon] Mesh Relay'e Baglandi: ${url}`);
      };
      this.ws.onerror = () => {};
    } catch (_) {}
  }

  public stopBroadcasting() {
    if (!this.isBroadcasting) return;
    this.isBroadcasting = false;
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch (_) {}
      this.ws = null;
    }
  }

  private broadcastChirp(batteryPercent: number, isCharging: boolean) {
    const cachedGps = getLastCachedGps();

    // Alternate every 3rd chirp with GPS Satellite Coordinates if available
    const shouldSendGps = cachedGps && this.sequenceCounter % 3 === 0;

    let rawPacket: Uint8Array;
    let packetTypeName = 'TIBBİ TRİYAJ';

    if (shouldSendGps && cachedGps) {
      rawPacket = encodeLifeBeaconGps(this.ephemeralUid, cachedGps);
      packetTypeName = 'UYDU GPS KOORDİNATI';
    } else {
      const payload: LifeBeaconPayload = {
        version: 1,
        packetType: PacketType.EMERGENCY_CHIRP,
        uid: this.ephemeralUid,
        isConscious: this.config.isConscious,
        isTrapped: this.config.isTrapped,
        hasSevereBleeding: this.config.hasSevereBleeding,
        audioDistressDetected: false,
        companionCount: this.config.companionCount,
        bloodGroup: this.config.bloodGroup,
        ageGroup: this.config.ageGroup,
        hasChronicCondition: this.config.hasChronicCondition,
        batteryPercent: Math.min(100, Math.max(0, batteryPercent)),
        isExternalPower: isCharging,
        estimatedBatteryHours: Math.round(batteryPercent * 0.75),
        barometricDeltaMeters: null,
        sequenceNumber: this.sequenceCounter,
        gpsLocation: cachedGps,
      };

      rawPacket = encodeLifeBeacon(payload);
    }

    const ibeaconFrame = encodeIBeaconFallback({
      bloodGroup: this.config.bloodGroup,
      isTrapped: this.config.isTrapped,
      hasSevereBleeding: this.config.hasSevereBleeding,
      batteryPercent,
    } as any);

    this.dispatchToNativeBleBridge({
      rawPacket,
      ibeacon: ibeaconFrame,
      gps: cachedGps,
    });

    if (this.onChirpSentCallback) {
      this.onChirpSentCallback(this.sequenceCounter, packetTypeName);
    }
  }

  private dispatchToNativeBleBridge(data: { rawPacket: Uint8Array; ibeacon: any; gps: any }) {
    const ip = getRelayIp();
    const packetArray = Array.from(data.rawPacket);
    const msg = {
      type: 'CHIRP',
      packet: packetArray,
      rssi: -58 - Math.floor(Math.random() * 10),
      uid: this.ephemeralUid,
      gps: data.gps,
    };

    // 1. WebSocket gonderimi
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(msg));
      } catch (_) {}
    }

    // 2. Garantili HTTP POST gonderimi
    try {
      fetch(`http://${ip}:8082/chirp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(msg),
      }).catch(() => {});
    } catch (_) {}
  }

  public updateVitals(partial: Partial<BeaconServiceConfig>) {
    this.config = { ...this.config, ...partial };
  }
}
