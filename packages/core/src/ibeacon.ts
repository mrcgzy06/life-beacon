import {
  IBEACON_PROXIMITY_UUID,
  LCP_CURRENT_VERSION,
  BloodGroup,
  AgeGroup,
  LifeBeaconPayload,
  PacketType,
} from './types.js';
import { assessTriage } from './triage.js';

export interface IBeaconData {
  uuid: string;
  major: number; // 16-bit uint (0 - 65535)
  minor: number; // 16-bit uint (0 - 65535)
  measuredPower: number; // RSSI at 1 meter (typically -59 dBm)
}

/**
 * Encodes vital triage telemetry into iBeacon Major and Minor 16-bit integers.
 * Used for iOS devices broadcasting in the background when screen is locked.
 */
export function encodeIBeaconFallback(
  payload: LifeBeaconPayload,
  measuredPower: number = -59
): IBeaconData {
  // Major: [4 bits Version | 4 bits Vital | 4 bits Blood | 4 bits Age & Chronic]
  let major = 0;
  major |= ((payload.version & 0x0f) << 12);

  let vitalNibble = 0;
  if (payload.isConscious) vitalNibble |= (1 << 0);
  if (payload.isTrapped) vitalNibble |= (1 << 1);
  if (payload.hasSevereBleeding) vitalNibble |= (1 << 2);
  if (payload.audioDistressDetected) vitalNibble |= (1 << 3);
  major |= ((vitalNibble & 0x0f) << 8);

  major |= ((payload.bloodGroup & 0x0f) << 4);

  let ageChronicNibble = (payload.ageGroup & 0x03) << 2;
  if (payload.hasChronicCondition) ageChronicNibble |= (1 << 1);
  major |= (ageChronicNibble & 0x0f);

  // Minor: [7 bits Battery % | 9 bits Ephemeral UID Short Hash]
  let minor = 0;
  const bat7 = Math.min(100, Math.max(0, payload.batteryPercent)) & 0x7f;
  minor |= (bat7 << 9);

  const uid9 = (payload.uid ^ (payload.uid >>> 16)) & 0x01ff;
  minor |= uid9;

  return {
    uuid: IBEACON_PROXIMITY_UUID,
    major: major & 0xffff,
    minor: minor & 0xffff,
    measuredPower,
  };
}

/**
 * Decodes iBeacon Major and Minor numbers back into triage telemetry.
 */
export function decodeIBeaconFallback(
  major: number,
  minor: number,
  rawRssi?: number
) {
  const version = (major >> 12) & 0x0f;
  const vitalNibble = (major >> 8) & 0x0f;
  const isConscious = (vitalNibble & (1 << 0)) !== 0;
  const isTrapped = (vitalNibble & (1 << 1)) !== 0;
  const hasSevereBleeding = (vitalNibble & (1 << 2)) !== 0;
  const audioDistressDetected = (vitalNibble & (1 << 3)) !== 0;

  const bloodGroup = ((major >> 4) & 0x0f) as BloodGroup;
  const ageChronicNibble = major & 0x0f;
  const ageGroup = ((ageChronicNibble >> 2) & 0x03) as AgeGroup;
  const hasChronicCondition = (ageChronicNibble & (1 << 1)) !== 0;

  const batteryPercent = (minor >> 9) & 0x7f;
  const shortUid = minor & 0x01ff;

  const fallbackPayload: LifeBeaconPayload = {
    version,
    packetType: PacketType.EMERGENCY_CHIRP,
    uid: shortUid,
    isConscious,
    isTrapped,
    hasSevereBleeding,
    audioDistressDetected,
    companionCount: 0,
    bloodGroup,
    ageGroup,
    hasChronicCondition,
    batteryPercent,
    isExternalPower: false,
    estimatedBatteryHours: Math.round(batteryPercent * 0.72),
    barometricDeltaMeters: null,
    sequenceNumber: 0,
  };

  const triage = assessTriage(fallbackPayload);

  return {
    ...fallbackPayload,
    isIBeaconFallback: true,
    rawRssi,
    triage,
    timestampMs: Date.now(),
  };
}
