import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeLifeBeaconGps,
  decodeLifeBeacon,
  calculatePowerBudget,
  PowerSaveMode,
  PacketType,
} from '../dist/index.js';

test('GPS Satellite Coordinates: Encoding, Centimeter Precision & Decoding Round-Trip', () => {
  const uid = 0xABCD1234;
  const testGps = {
    latitude: 41.0082376, // Istanbul coordinates
    longitude: 28.9783589,
    altitudeMeters: 45,
    timestampMs: Date.now(),
  };

  const rawPacket = encodeLifeBeaconGps(uid, testGps);
  assert.equal(rawPacket.length, 17, 'GPS LCP frame must be exactly 17 bytes');

  const decoded = decodeLifeBeacon(rawPacket, -58);
  assert.ok(decoded, 'Decoded beacon must not be null');
  assert.equal(decoded.uid, uid, 'UID must match');
  assert.equal(decoded.packetType, PacketType.GPS_COORDINATES_CHIRP);

  assert.ok(decoded.gpsLocation, 'gpsLocation must be present');
  const latDiff = Math.abs(decoded.gpsLocation.latitude - testGps.latitude);
  const lngDiff = Math.abs(decoded.gpsLocation.longitude - testGps.longitude);

  assert.ok(latDiff < 0.000001, `Latitude precision loss (${latDiff}) must be under 1e-6 degrees (~10cm)`);
  assert.ok(lngDiff < 0.000001, `Longitude precision loss (${lngDiff}) must be under 1e-6 degrees (~10cm)`);
});

test('Power Budget Engine: 72h and 96h Survival Window Verification', () => {
  // Case A: 50% battery in deep survival mode (screen off, eco-flash or flash off, 4s interval)
  const report72 = calculatePowerBudget({
    batteryPercent: 50,
    batteryCapacityMah: 4000,
    isTorchActive: true,
    isEcoFlash: true,
    isScreenOn: false,
    userSelectedMode: PowerSaveMode.SURVIVAL_72H,
  });

  assert.ok(report72.estimatedSurvivalHours >= 72, `Survival hours (${report72.estimatedSurvivalHours}) should exceed 72h`);
  assert.equal(report72.chirpIntervalMs, 4000);

  // Case B: Critical preservation mode (<15% battery, screen off, torch off, 10s interval)
  const report96 = calculatePowerBudget({
    batteryPercent: 15,
    batteryCapacityMah: 4000,
    isTorchActive: false,
    isEcoFlash: false,
    isScreenOn: false,
    userSelectedMode: PowerSaveMode.CRITICAL_96H,
  });

  assert.equal(report96.chirpIntervalMs, 10000);
  assert.ok(report96.estimatedCurrentMa < 20, 'Current in 96h critical mode must be under 20mA');

  // Case C: Dangerous continuous torch warning
  const reportDanger = calculatePowerBudget({
    batteryPercent: 100,
    batteryCapacityMah: 4000,
    isTorchActive: true,
    isEcoFlash: false,
    isScreenOn: true,
  });

  assert.ok(reportDanger.estimatedSurvivalHours < 15, 'Continuous screen + torch burns battery in hours');
  assert.ok(reportDanger.isEcoFlashRecommended, 'Must recommend eco flash');
});
