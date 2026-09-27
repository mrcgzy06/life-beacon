/**
 * LifeBeacon Types and Protocol Constants
 * Conforming to LCP-v1 (LifeBeacon Chirp Protocol v1.0.0)
 * Extended with GPS Satellite Coordinates & 72h/96h Power Management
 */

export const LCP_MAGIC_BYTE_0 = 0x52; // 'R'
export const LCP_MAGIC_BYTE_1 = 0x51; // 'Q'
export const LCP_CURRENT_VERSION = 1;
export const LCP_PACKET_LENGTH = 17;
export const IBEACON_PROXIMITY_UUID = '4c494645-4243-4e30-5245-535155453031'; // LIFEBCN0RESQUE01

export enum PacketType {
  EMERGENCY_CHIRP = 0,
  RESCUER_ACK = 1,
  GPS_COORDINATES_CHIRP = 2,
}

export enum BloodGroup {
  UNKNOWN = 0,
  A_POS = 1,
  A_NEG = 2,
  B_POS = 3,
  B_NEG = 4,
  AB_POS = 5,
  AB_NEG = 6,
  O_POS = 7,
  O_NEG = 8,
}

export const BloodGroupLabels: Record<BloodGroup, string> = {
  [BloodGroup.UNKNOWN]: 'Bilinmiyor',
  [BloodGroup.A_POS]: 'A+',
  [BloodGroup.A_NEG]: 'A-',
  [BloodGroup.B_POS]: 'B+',
  [BloodGroup.B_NEG]: 'B-',
  [BloodGroup.AB_POS]: 'AB+',
  [BloodGroup.AB_NEG]: 'AB-',
  [BloodGroup.O_POS]: '0+',
  [BloodGroup.O_NEG]: '0-',
};

export enum AgeGroup {
  ADULT = 0,
  CHILD = 1,
  INFANT = 2,
  ELDERLY = 3,
}

export const AgeGroupLabels: Record<AgeGroup, string> = {
  [AgeGroup.ADULT]: 'Yetişkin',
  [AgeGroup.CHILD]: 'Çocuk (2-12)',
  [AgeGroup.INFANT]: 'Bebek (0-2)',
  [AgeGroup.ELDERLY]: 'Yaşlı (65+)',
};

export enum TriagePriority {
  IMMEDIATE_RED = 'RED',     // Hayati tehlike, derhal müdahale
  DELAYED_YELLOW = 'YELLOW', // Ağır yaralı/sıkışmış ama acil arrest riski düşük
  MINOR_GREEN = 'GREEN',     // Ayakta / hafif yaralı / iyi durumda
  EXPECTANT_BLACK = 'BLACK', // Yanıtsız / umutsuz durum
}

export enum PowerSaveMode {
  NORMAL = 'NORMAL',           // 1.5s aralık, dengeli
  SURVIVAL_72H = 'SURVIVAL_72H', // 4s aralık, mikro darbe, 72 saat altın saat
  CRITICAL_96H = 'CRITICAL_96H', // 10s aralık, derin uyku, maksimum hayatta kalma
}

export interface GpsLocation {
  latitude: number;   // -90 to +90 degrees
  longitude: number;  // -180 to +180 degrees
  altitudeMeters: number | null; // e.g. 115m
  accuracyMeters?: number; // e.g. 3.5m
  timestampMs: number;
}

export interface LifeBeaconPayload {
  version: number;
  packetType: PacketType;
  uid: number; // 32-bit unsigned integer (ephemeral ID)
  isConscious: boolean;
  isTrapped: boolean;
  hasSevereBleeding: boolean;
  audioDistressDetected: boolean;
  companionCount: number; // 0 to 7
  bloodGroup: BloodGroup;
  ageGroup: AgeGroup;
  hasChronicCondition: boolean;
  batteryPercent: number; // 0 - 100
  isExternalPower: boolean;
  estimatedBatteryHours: number; // 0 - 255
  barometricDeltaMeters: number | null; // null if sensor unavailable
  sequenceNumber: number; // 0 - 65535
  gpsLocation?: GpsLocation | null;
}

export interface TriageAssessment {
  priority: TriagePriority;
  urgencyScore: number; // 0 (en düşük) - 100 (en kritik)
  flagsSummary: string[];
  recommendedAction: string;
}

export interface DecodedBeacon extends LifeBeaconPayload {
  rawRssi?: number;
  filteredRssi?: number;
  estimatedDistanceMeters?: number;
  triage: TriageAssessment;
  timestampMs: number;
}
