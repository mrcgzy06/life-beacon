import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LCP_PACKET_LENGTH,
  LCP_MAGIC_BYTE_0,
  LCP_MAGIC_BYTE_1,
  PacketType,
  BloodGroup,
  AgeGroup,
  TriagePriority,
  computeCRC16,
  verifyCRC16,
  encodeLifeBeacon,
  decodeLifeBeacon,
  encodeIBeaconFallback,
  decodeIBeaconFallback,
  RSSIKalmanFilter,
  estimateDistanceMeters,
  simulateRSSI,
  assessTriage,
} from '../dist/index.js';

test('CRC16-CCITT Verification', () => {
  // Standard test vector: "123456789" -> 0x29B1
  const testVector = new TextEncoder().encode('123456789');
  const crc = computeCRC16(testVector);
  assert.equal(crc, 0x29b1, 'CRC16-CCITT for "123456789" must be 0x29B1');
  assert.ok(verifyCRC16(testVector, 0x29b1), 'verifyCRC16 should return true for valid checksum');
  assert.ok(!verifyCRC16(testVector, 0x1234), 'verifyCRC16 should return false for invalid checksum');
});

test('LifeBeacon LCP-v1 Packet Encoding & Decoding Round-Trip', () => {
  const originalPayload = {
    version: 1,
    packetType: PacketType.EMERGENCY_CHIRP,
    uid: 0xDEADBEEF,
    isConscious: true,
    isTrapped: true,
    hasSevereBleeding: false,
    audioDistressDetected: true,
    companionCount: 2,
    bloodGroup: BloodGroup.A_POS,
    ageGroup: AgeGroup.CHILD,
    hasChronicCondition: true,
    batteryPercent: 85,
    isExternalPower: false,
    estimatedBatteryHours: 64,
    barometricDeltaMeters: -3.5, // 3.5 meters below surface
    sequenceNumber: 1042,
  };

  const encoded = encodeLifeBeacon(originalPayload);

  // Assertions on the wire format
  assert.equal(encoded.length, LCP_PACKET_LENGTH, 'Packet must be exactly 17 bytes');
  assert.equal(encoded[0], LCP_MAGIC_BYTE_0, 'Byte 0 must be 0x52 (R)');
  assert.equal(encoded[1], LCP_MAGIC_BYTE_1, 'Byte 1 must be 0x51 (Q)');

  const decoded = decodeLifeBeacon(encoded, -68, 1726500000000);
  assert.ok(decoded !== null, 'Decoded packet must not be null');

  assert.equal(decoded.version, 1);
  assert.equal(decoded.packetType, PacketType.EMERGENCY_CHIRP);
  assert.equal(decoded.uid, 0xDEADBEEF);
  assert.equal(decoded.isConscious, true);
  assert.equal(decoded.isTrapped, true);
  assert.equal(decoded.hasSevereBleeding, false);
  assert.equal(decoded.audioDistressDetected, true);
  assert.equal(decoded.companionCount, 2);
  assert.equal(decoded.bloodGroup, BloodGroup.A_POS);
  assert.equal(decoded.ageGroup, AgeGroup.CHILD);
  assert.equal(decoded.hasChronicCondition, true);
  assert.equal(decoded.batteryPercent, 85);
  assert.equal(decoded.isExternalPower, false);
  assert.equal(decoded.estimatedBatteryHours, 64);
  assert.equal(decoded.barometricDeltaMeters, -3.5);
  assert.equal(decoded.sequenceNumber, 1042);
  assert.equal(decoded.rawRssi, -68);

  // Triage verification: child + trapped + chronic condition + companions = RED
  assert.ok(decoded.triage, 'Decoded beacon must include triage assessment');
  assert.equal(decoded.triage.priority, TriagePriority.IMMEDIATE_RED);
  assert.ok(decoded.triage.flagsSummary.length > 0);
});

test('Null Barometer Sensor Handling', () => {
  const payload = {
    version: 1,
    packetType: PacketType.EMERGENCY_CHIRP,
    uid: 0x12345678,
    isConscious: true,
    isTrapped: false,
    hasSevereBleeding: false,
    audioDistressDetected: false,
    companionCount: 0,
    bloodGroup: BloodGroup.O_POS,
    ageGroup: AgeGroup.ADULT,
    hasChronicCondition: false,
    batteryPercent: 99,
    isExternalPower: true,
    estimatedBatteryHours: 72,
    barometricDeltaMeters: null, // No barometer on device
    sequenceNumber: 5,
  };

  const encoded = encodeLifeBeacon(payload);
  const decoded = decodeLifeBeacon(encoded);
  assert.ok(decoded !== null);
  assert.equal(decoded.barometricDeltaMeters, null, 'Null barometer should be decoded as null');
});

test('Corrupted Debris Packet Rejection (Noise & Bit Flips)', () => {
  const valid = encodeLifeBeacon({
    version: 1,
    packetType: PacketType.EMERGENCY_CHIRP,
    uid: 0xCAFEBABE,
    isConscious: true,
    isTrapped: true,
    hasSevereBleeding: true,
    audioDistressDetected: false,
    companionCount: 1,
    bloodGroup: BloodGroup.AB_NEG,
    ageGroup: AgeGroup.ELDERLY,
    hasChronicCondition: false,
    batteryPercent: 40,
    isExternalPower: false,
    estimatedBatteryHours: 20,
    barometricDeltaMeters: 0,
    sequenceNumber: 10,
  });

  // 1. Bit flip in payload
  const corrupted = new Uint8Array(valid);
  corrupted[7] ^= 0x01; // Corrupt vital flags byte
  assert.equal(decodeLifeBeacon(corrupted), null, 'Corrupted CRC must return null');

  // 2. Corrupt Magic Byte
  const badMagic = new Uint8Array(valid);
  badMagic[0] = 0x00;
  assert.equal(decodeLifeBeacon(badMagic), null, 'Bad magic bytes must return null');

  // 3. Short packet (< 17 bytes)
  const shortPacket = valid.slice(0, 10);
  assert.equal(decodeLifeBeacon(shortPacket), null, 'Truncated packet must return null');
});

test('iOS iBeacon Fallback Mode Encoding & Decoding', () => {
  const payload = {
    version: 1,
    packetType: PacketType.EMERGENCY_CHIRP,
    uid: 0x98765432,
    isConscious: false, // Unconscious
    isTrapped: true,
    hasSevereBleeding: true,
    audioDistressDetected: false,
    companionCount: 0,
    bloodGroup: BloodGroup.O_NEG,
    ageGroup: AgeGroup.INFANT,
    hasChronicCondition: true,
    batteryPercent: 42,
    isExternalPower: false,
    estimatedBatteryHours: 30,
    barometricDeltaMeters: null,
    sequenceNumber: 0,
  };

  const ibeacon = encodeIBeaconFallback(payload);
  assert.equal(ibeacon.uuid, '4c494645-4243-4e30-5245-535155453031');
  assert.ok(ibeacon.major >= 0 && ibeacon.major <= 65535, 'Major must be 16-bit uint');
  assert.ok(ibeacon.minor >= 0 && ibeacon.minor <= 65535, 'Minor must be 16-bit uint');

  const decodedFallback = decodeIBeaconFallback(ibeacon.major, ibeacon.minor, -72);
  assert.equal(decodedFallback.version, 1);
  assert.equal(decodedFallback.isConscious, false);
  assert.equal(decodedFallback.isTrapped, true);
  assert.equal(decodedFallback.hasSevereBleeding, true);
  assert.equal(decodedFallback.bloodGroup, BloodGroup.O_NEG);
  assert.equal(decodedFallback.ageGroup, AgeGroup.INFANT);
  assert.equal(decodedFallback.hasChronicCondition, true);
  assert.equal(decodedFallback.batteryPercent, 42);
  assert.equal(decodedFallback.triage.priority, TriagePriority.IMMEDIATE_RED);
});

test('1D Adaptive Kalman Filter RSSI Noise Reduction', () => {
  const filter = new RSSIKalmanFilter(0.1, 4.0);
  const trueRSSI = -70.0;
  const rawMeasurements = [];
  const filteredOutputs = [];

  // Generate 50 noisy readings around trueRSSI (-70 dBm) with +/- 8 dBm noise
  for (let i = 0; i < 50; i++) {
    const noise = (Math.sin(i * 1.7) * 6.0) + ((i % 3 === 0 ? 1 : -1) * 3.0);
    const noisyRssi = trueRSSI + noise;
    rawMeasurements.push(noisyRssi);
    const smoothed = filter.update(noisyRssi);
    filteredOutputs.push(smoothed);
  }

  // Calculate variances
  const meanRaw = rawMeasurements.reduce((a, b) => a + b, 0) / rawMeasurements.length;
  const varianceRaw = rawMeasurements.reduce((acc, val) => acc + Math.pow(val - meanRaw, 2), 0) / rawMeasurements.length;

  const meanFiltered = filteredOutputs.slice(10).reduce((a, b) => a + b, 0) / (filteredOutputs.length - 10);
  const varianceFiltered = filteredOutputs.slice(10).reduce((acc, val) => acc + Math.pow(val - meanFiltered, 2), 0) / (filteredOutputs.length - 10);

  assert.ok(varianceFiltered < varianceRaw * 0.4, 'Kalman filter must reduce RSSI variance by at least 60%');
  assert.ok(Math.abs(meanFiltered - trueRSSI) < 2.0, 'Filtered mean must converge near true RSSI');
});

test('Debris RF Propagation & Distance Model', () => {
  // Distance in clear space vs concrete rubble
  const closeReading = estimateDistanceMeters(-59, 0); // At 1m txPower
  assert.ok(closeReading <= 1.0, 'At txPower1m distance must be <= 1.0m');

  const weakReadingWithoutObstacles = estimateDistanceMeters(-80, 0);
  const weakReadingWith2Slabs = estimateDistanceMeters(-80, 2); // 2 concrete slabs

  // With obstacles accounted for, estimated physical distance is closer than raw reading suggests
  assert.ok(weakReadingWith2Slabs < weakReadingWithoutObstacles,
    'Accounting for concrete slabs should decrease estimated physical distance');

  // Simulation test
  const simulated = simulateRSSI(3.0, 1, 0.0); // 3m through 1 concrete obstacle
  assert.ok(simulated < -65, 'Simulated RSSI through concrete at 3m must be attenuated');
});

test('Triage Criticality START Evaluation', () => {
  // Critical red: Unconscious victim
  const redAssessment = assessTriage({
    version: 1,
    packetType: PacketType.EMERGENCY_CHIRP,
    uid: 1,
    isConscious: false,
    isTrapped: true,
    hasSevereBleeding: false,
    audioDistressDetected: false,
    companionCount: 0,
    bloodGroup: BloodGroup.A_POS,
    ageGroup: AgeGroup.ADULT,
    hasChronicCondition: false,
    batteryPercent: 50,
    isExternalPower: false,
    estimatedBatteryHours: 40,
    barometricDeltaMeters: null,
    sequenceNumber: 1,
  });
  assert.equal(redAssessment.priority, TriagePriority.IMMEDIATE_RED);
  assert.ok(redAssessment.urgencyScore >= 80);

  // Minor green: Conscious, mobile, no bleeding
  const greenAssessment = assessTriage({
    version: 1,
    packetType: PacketType.EMERGENCY_CHIRP,
    uid: 2,
    isConscious: true,
    isTrapped: false,
    hasSevereBleeding: false,
    audioDistressDetected: false,
    companionCount: 0,
    bloodGroup: BloodGroup.O_POS,
    ageGroup: AgeGroup.ADULT,
    hasChronicCondition: false,
    batteryPercent: 90,
    isExternalPower: false,
    estimatedBatteryHours: 60,
    barometricDeltaMeters: null,
    sequenceNumber: 1,
  });
  assert.equal(greenAssessment.priority, TriagePriority.MINOR_GREEN);
  assert.ok(greenAssessment.urgencyScore < 50);
});
