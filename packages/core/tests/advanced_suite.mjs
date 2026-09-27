import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ShockDetector,
  AcousticDistressDetector,
  solve3DTrilateration,
} from '../dist/index.js';

test('ShockDetector: Earthquake Shock and Free-Fall Collapse', () => {
  const detector = new ShockDetector();

  // 1. Normal motionless state (1G Earth gravity ≈ 9.81 m/s² on Z)
  for (let i = 0; i < 10; i++) {
    const res = detector.processSample({ x: 0, y: 0, z: 9.81 }, 20);
    assert.equal(res.isTriggered, false, 'Normal gravity must not trigger shock alarm');
  }

  // 2. Violent Earthquake Shock (>2.5G ≈ 25+ m/s²)
  const shockRes1 = detector.processSample({ x: 18.0, y: 15.0, z: 20.0 }, 50); // ~31 m/s² ≈ 3.16G
  const shockRes2 = detector.processSample({ x: 20.0, y: 18.0, z: 22.0 }, 50); // Sustained shock > 80ms
  assert.equal(shockRes2.isTriggered, true, 'Severe earthquake shock must trigger emergency state');
  assert.equal(shockRes2.reason, 'EARTHQUAKE_SHOCK');

  // 3. Reset and test Free-Fall (Building collapse under feet)
  detector.reset();
  let fallRes = detector.processSample({ x: 0.1, y: 0.1, z: 0.2 }, 50); // Near zero gravity
  assert.equal(fallRes.isTriggered, false, 'Single 50ms blip should not falsely trigger');

  // Free fall sustained for 200ms
  detector.processSample({ x: 0.1, y: 0.1, z: 0.2 }, 50);
  detector.processSample({ x: 0.1, y: 0.1, z: 0.2 }, 50);
  fallRes = detector.processSample({ x: 0.1, y: 0.1, z: 0.2 }, 50);
  assert.equal(fallRes.isTriggered, true, 'Sustained free-fall (>180ms) must trigger collapse mode');
  assert.equal(fallRes.reason, 'FREE_FALL_COLLAPSE');
});

test('AcousticDistressDetector: Rhythmic Tapping & Voice Screaming', () => {
  const detector = new AcousticDistressDetector();

  // 1. Ambient low noise
  const quiet = detector.processAudioSlice(0.15, 50, 1000);
  assert.equal(quiet.isDistressDetected, false);

  // 2. Rhythmic Tapping (Survivor hitting pipe/concrete 3 times with ~600ms interval)
  detector.processAudioSlice(0.80, 50, 2000); // Strike 1
  detector.processAudioSlice(0.10, 50, 2300); // Silence
  detector.processAudioSlice(0.78, 50, 2600); // Strike 2 (600ms gap)
  detector.processAudioSlice(0.10, 50, 2900); // Silence
  const tap3 = detector.processAudioSlice(0.82, 50, 3200); // Strike 3 (600ms gap)

  assert.equal(tap3.isDistressDetected, true, 'Three rhythmic strikes must trigger acoustic distress');
  assert.equal(tap3.pattern, 'RHYTHMIC_TAPPING');
  assert.equal(tap3.tapCount, 3);

  // 3. Vocal Distress (Sustained loud cry > 350ms)
  detector.reset();
  detector.processAudioSlice(0.85, 100, 5000);
  detector.processAudioSlice(0.90, 100, 5100);
  detector.processAudioSlice(0.88, 100, 5200);
  const vocalRes = detector.processAudioSlice(0.86, 100, 5300); // 400ms sustained
  assert.equal(vocalRes.isDistressDetected, true);
  assert.equal(vocalRes.pattern, 'VOCAL_DISTRESS');
});

test('3D Trilateration: Underground Depth and (X, Y) Resolution', () => {
  // Ground truth survivor position: X = 10.0m, Y = 15.0m, Depth Z = -3.5m
  const trueX = 10.0;
  const trueY = 15.0;
  const trueZ = -3.5;

  // 3 rescuer surface probes (Z = 0)
  const probe1 = { id: 'P1', x: 0, y: 0, z: 0 };
  const probe2 = { id: 'P2', x: 20, y: 0, z: 0 };
  const probe3 = { id: 'P3', x: 10, y: 25, z: 0 };

  const d1 = Math.sqrt(Math.pow(trueX - probe1.x, 2) + Math.pow(trueY - probe1.y, 2) + Math.pow(trueZ - probe1.z, 2));
  const d2 = Math.sqrt(Math.pow(trueX - probe2.x, 2) + Math.pow(trueY - probe2.y, 2) + Math.pow(trueZ - probe2.z, 2));
  const d3 = Math.sqrt(Math.pow(trueX - probe3.x, 2) + Math.pow(trueY - probe3.y, 2) + Math.pow(trueZ - probe3.z, 2));

  const result = solve3DTrilateration([
    { ...probe1, measuredDistanceMeters: d1 },
    { ...probe2, measuredDistanceMeters: d2 },
    { ...probe3, measuredDistanceMeters: d3 },
  ]);

  assert.ok(result !== null, 'Trilateration solution must exist');
  assert.ok(Math.abs(result.x - trueX) < 0.1, `X must resolve to ${trueX} (got ${result.x})`);
  assert.ok(Math.abs(result.y - trueY) < 0.1, `Y must resolve to ${trueY} (got ${result.y})`);
  assert.ok(Math.abs(result.z - trueZ) < 0.1, `Depth Z must resolve to ${trueZ} (got ${result.z})`);
  assert.ok(result.depthMeters >= 3.4 && result.depthMeters <= 3.6, 'Depth must be approx 3.5m');
  assert.ok(result.residualErrorMeters < 0.05, 'Residual error on ideal geometry must be near zero');
});
