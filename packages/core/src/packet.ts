import {
  LCP_MAGIC_BYTE_0,
  LCP_MAGIC_BYTE_1,
  LCP_CURRENT_VERSION,
  LCP_PACKET_LENGTH,
  PacketType,
  BloodGroup,
  AgeGroup,
  LifeBeaconPayload,
  DecodedBeacon,
  GpsLocation,
} from './types.js';
import { computeCRC16, verifyCRC16 } from './crc16.js';
import { assessTriage } from './triage.js';

/**
 * Encodes a standard emergency chirp payload into a 17-byte binary LCP-v1 frame.
 */
export function encodeLifeBeacon(payload: LifeBeaconPayload): Uint8Array {
  // If this is a dedicated GPS coordinates packet, dispatch to GPS encoder
  if (payload.packetType === PacketType.GPS_COORDINATES_CHIRP && payload.gpsLocation) {
    return encodeLifeBeaconGps(payload.uid, payload.gpsLocation);
  }

  const buffer = new Uint8Array(LCP_PACKET_LENGTH);
  const view = new DataView(buffer.buffer);

  // Byte 0-1: Magic bytes "RQ"
  buffer[0] = LCP_MAGIC_BYTE_0;
  buffer[1] = LCP_MAGIC_BYTE_1;

  // Byte 2: Version (4 bits) | PacketType (4 bits)
  const ver = (payload.version & 0x0f) << 4;
  const type = payload.packetType & 0x0f;
  buffer[2] = ver | type;

  // Byte 3-6: Ephemeral UID (uint32 big-endian)
  view.setUint32(3, payload.uid >>> 0, false);

  // Byte 7: Vital Flags (uint8)
  let vitalByte = 0;
  if (payload.isConscious) vitalByte |= (1 << 0);
  if (payload.isTrapped) vitalByte |= (1 << 1);
  if (payload.hasSevereBleeding) vitalByte |= (1 << 2);
  if (payload.audioDistressDetected) vitalByte |= (1 << 3);
  vitalByte |= ((payload.companionCount & 0x07) << 4);
  buffer[7] = vitalByte;

  // Byte 8: Medical & Triage (uint8)
  let medByte = 0;
  medByte |= (payload.bloodGroup & 0x0f);
  medByte |= ((payload.ageGroup & 0x03) << 4);
  if (payload.hasChronicCondition) medByte |= (1 << 6);
  buffer[8] = medByte;

  // Byte 9: Battery % (0-100) and External Power flag
  let batByte = Math.min(100, Math.max(0, payload.batteryPercent)) & 0x7f;
  if (payload.isExternalPower) batByte |= (1 << 7);
  buffer[9] = batByte;

  // Byte 10: Estimated Battery Hours remaining (0-255)
  buffer[10] = Math.min(255, Math.max(0, payload.estimatedBatteryHours));

  // Byte 11-12: Barometric Delta in 0.1m increments (int16 big-endian)
  if (payload.barometricDeltaMeters === null || payload.barometricDeltaMeters === undefined) {
    view.setInt16(11, 0x7fff, false); // Sensor unavailable marker
  } else {
    const rawDelta = Math.round(payload.barometricDeltaMeters * 10);
    const clampedDelta = Math.min(32766, Math.max(-32767, rawDelta));
    view.setInt16(11, clampedDelta, false);
  }

  // Byte 13-14: Sequence Number (uint16 big-endian)
  view.setUint16(13, payload.sequenceNumber & 0xffff, false);

  // Byte 15-16: CRC16-CCITT computed over bytes 0-14
  const crc = computeCRC16(buffer, 15);
  view.setUint16(15, crc, false);

  return buffer;
}

/**
 * Encodes offline satellite GPS coordinates into a 17-byte LCP-v1 binary frame.
 * Packed with centimeter precision worldwide:
 * Lat * 10^7 (int32, 4 bytes)
 * Lng * 10^7 (int32, 4 bytes)
 */
export function encodeLifeBeaconGps(uid: number, gps: GpsLocation): Uint8Array {
  const buffer = new Uint8Array(LCP_PACKET_LENGTH);
  const view = new DataView(buffer.buffer);

  // Byte 0-1: Magic bytes "RQ"
  buffer[0] = LCP_MAGIC_BYTE_0;
  buffer[1] = LCP_MAGIC_BYTE_1;

  // Byte 2: Version 1 | PacketType.GPS_COORDINATES_CHIRP (2)
  buffer[2] = ((LCP_CURRENT_VERSION & 0x0f) << 4) | (PacketType.GPS_COORDINATES_CHIRP & 0x0f);

  // Byte 3-6: UID (uint32)
  view.setUint32(3, uid >>> 0, false);

  // Byte 7-10: Latitude scaled by 10^7 (-90 to +90 degrees, cm accuracy)
  const clampedLat = Math.min(90, Math.max(-90, gps.latitude));
  const packedLat = Math.round(clampedLat * 10_000_000);
  view.setInt32(7, packedLat, false);

  // Byte 11-14: Longitude scaled by 10^7 (-180 to +180 degrees, cm accuracy)
  const clampedLng = Math.min(180, Math.max(-180, gps.longitude));
  const packedLng = Math.round(clampedLng * 10_000_000);
  view.setInt32(11, packedLng, false);

  // Byte 15-16: CRC16-CCITT
  const crc = computeCRC16(buffer, 15);
  view.setUint16(15, crc, false);

  return buffer;
}

/**
 * Decodes and validates a 17-byte raw binary frame into a DecodedBeacon.
 * Supports both standard EMERGENCY_CHIRP and GPS_COORDINATES_CHIRP.
 */
export function decodeLifeBeacon(
  rawBuffer: Uint8Array,
  rawRssi?: number,
  timestampMs: number = Date.now()
): DecodedBeacon | null {
  if (!rawBuffer || rawBuffer.length < LCP_PACKET_LENGTH) {
    return null;
  }

  // Verify Magic Bytes
  if (rawBuffer[0] !== LCP_MAGIC_BYTE_0 || rawBuffer[1] !== LCP_MAGIC_BYTE_1) {
    return null;
  }

  const view = new DataView(rawBuffer.buffer, rawBuffer.byteOffset, rawBuffer.byteLength);

  // Verify CRC16
  const expectedCrc = view.getUint16(15, false);
  if (!verifyCRC16(rawBuffer, expectedCrc, 15)) {
    return null;
  }

  // Byte 2: Version & Packet Type
  const byte2 = rawBuffer[2];
  const version = (byte2 >> 4) & 0x0f;
  const packetType = (byte2 & 0x0f) as PacketType;

  if (version !== LCP_CURRENT_VERSION) {
    return null;
  }

  // Byte 3-6: UID
  const uid = view.getUint32(3, false);

  // Handle GPS Coordinates Frame
  if (packetType === PacketType.GPS_COORDINATES_CHIRP) {
    const rawLat = view.getInt32(7, false);
    const rawLng = view.getInt32(11, false);
    const latitude = rawLat / 10_000_000;
    const longitude = rawLng / 10_000_000;

    const gpsLocation: GpsLocation = {
      latitude,
      longitude,
      altitudeMeters: null,
      timestampMs,
    };

    const emptyPayload: LifeBeaconPayload = {
      version,
      packetType,
      uid,
      isConscious: true,
      isTrapped: true,
      hasSevereBleeding: false,
      audioDistressDetected: false,
      companionCount: 0,
      bloodGroup: BloodGroup.UNKNOWN,
      ageGroup: AgeGroup.ADULT,
      hasChronicCondition: false,
      batteryPercent: 50,
      isExternalPower: false,
      estimatedBatteryHours: 48,
      barometricDeltaMeters: null,
      sequenceNumber: 0,
      gpsLocation,
    };

    return {
      ...emptyPayload,
      rawRssi,
      triage: assessTriage(emptyPayload),
      timestampMs,
    };
  }

  // Standard Emergency Chirp Frame (Byte 7-14)
  const byte7 = rawBuffer[7];
  const isConscious = (byte7 & (1 << 0)) !== 0;
  const isTrapped = (byte7 & (1 << 1)) !== 0;
  const hasSevereBleeding = (byte7 & (1 << 2)) !== 0;
  const audioDistressDetected = (byte7 & (1 << 3)) !== 0;
  const companionCount = (byte7 >> 4) & 0x07;

  const byte8 = rawBuffer[8];
  const bloodGroup = (byte8 & 0x0f) as BloodGroup;
  const ageGroup = ((byte8 >> 4) & 0x03) as AgeGroup;
  const hasChronicCondition = (byte8 & (1 << 6)) !== 0;

  const byte9 = rawBuffer[9];
  const batteryPercent = byte9 & 0x7f;
  const isExternalPower = (byte9 & (1 << 7)) !== 0;

  const estimatedBatteryHours = rawBuffer[10];

  const rawBaro = view.getInt16(11, false);
  const barometricDeltaMeters = rawBaro === 0x7fff ? null : rawBaro / 10.0;

  const sequenceNumber = view.getUint16(13, false);

  const payload: LifeBeaconPayload = {
    version,
    packetType,
    uid,
    isConscious,
    isTrapped,
    hasSevereBleeding,
    audioDistressDetected,
    companionCount,
    bloodGroup,
    ageGroup,
    hasChronicCondition,
    batteryPercent,
    isExternalPower,
    estimatedBatteryHours,
    barometricDeltaMeters,
    sequenceNumber,
  };

  const triage = assessTriage(payload);

  return {
    ...payload,
    rawRssi,
    triage,
    timestampMs,
  };
}
