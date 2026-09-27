import {
  LifeBeaconPayload,
  PacketType,
  BloodGroup,
  AgeGroup,
  encodeLifeBeacon,
  decodeLifeBeacon,
  RSSIKalmanFilter,
  estimateDistanceMeters,
  simulateRSSI,
  DecodedBeacon,
  DEFAULT_DISASTER_PROPAGATION,
  solve3DTrilateration,
  TrilaterationResult,
  ProbeMeasurement,
  ShockDetector,
  AcousticDistressDetector,
  Position3DKalmanFilter,
} from '@lifebeacon/core';

export interface DebrisObstacle {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  material: 'concrete' | 'rebar' | 'brick';
  dbLoss: number;
}

export interface SurvivorEntity {
  id: string;
  x: number;
  y: number;
  depthZ: number;
  payload: LifeBeaconPayload;
  rawPacket: Uint8Array;
  kalmanFilters: Map<string, RSSIKalmanFilter>;
  shockDetector: ShockDetector;
  acousticDetector: AcousticDistressDetector;
  lastChirpTime: number;
  chirpIntervalMs: number;
  pulsePhase: number;
  historyRawRssi: number[];
  historyFilteredRssi: number[];
}

export interface RescuerProbe {
  id: string;
  label: string;
  color: string;
  x: number;
  y: number;
  scanRadiusMeters: number;
}

export class DisasterSimulation {
  public survivors: SurvivorEntity[] = [];
  public obstacles: DebrisObstacle[] = [];
  public probes: RescuerProbe[] = [];
  public pixelsPerMeter: number = 18;
  public multiProbeMode: boolean = false;
  public lastTrilaterationResult: TrilaterationResult | null = null;
  public positionKalman: Position3DKalmanFilter = new Position3DKalmanFilter();
  private lockedSurvivorUid: number | null = null;

  constructor() {
    this.initProbes();
    this.createDefaultScenario();
  }

  private initProbes() {
    this.probes = [
      { id: 'probe-alpha', label: 'Prob α (Alfa)', color: '#0EA5E9', x: 120, y: 120, scanRadiusMeters: 45 },
      { id: 'probe-beta', label: 'Prob β (Beta)', color: '#A855F7', x: 260, y: 380, scanRadiusMeters: 45 },
      { id: 'probe-gamma', label: 'Prob γ (Gama)', color: '#10B981', x: 520, y: 200, scanRadiusMeters: 45 },
    ];
  }

  public get rescuer(): RescuerProbe {
    return this.probes[0];
  }

  public createDefaultScenario() {
    this.survivors = [];
    this.obstacles = [];
    this.positionKalman.reset();
    this.lockedSurvivorUid = null;

    // Enkaz Plakaları
    this.obstacles.push(
      { id: 'slab-1', x: 220, y: 60, width: 28, height: 420, material: 'concrete', dbLoss: 12 },
      { id: 'slab-2', x: 380, y: 120, width: 32, height: 380, material: 'concrete', dbLoss: 14 },
      { id: 'slab-3', x: 520, y: 40, width: 24, height: 460, material: 'brick', dbLoss: 8 },
      { id: 'rebar-1', x: 240, y: 240, width: 140, height: 26, material: 'rebar', dbLoss: 10 }
    );

    // Kazazede 1: Enkaz altında derin (-3.8m)
    this.addSurvivor({
      x: 320,
      y: 180,
      depthZ: -3.8,
      payload: {
        version: 1,
        packetType: PacketType.EMERGENCY_CHIRP,
        uid: 0x98A1B2C3,
        isConscious: false,
        isTrapped: true,
        hasSevereBleeding: true,
        audioDistressDetected: false,
        companionCount: 1,
        bloodGroup: BloodGroup.A_POS,
        ageGroup: AgeGroup.ADULT,
        hasChronicCondition: false,
        batteryPercent: 34,
        isExternalPower: false,
        estimatedBatteryHours: 24,
        barometricDeltaMeters: -3.8,
        sequenceNumber: 1,
      },
      chirpIntervalMs: 2000,
    });

    // Kazazede 2: Sıkışmış çocuk (-2.2m)
    this.addSurvivor({
      x: 450,
      y: 320,
      depthZ: -2.2,
      payload: {
        version: 1,
        packetType: PacketType.EMERGENCY_CHIRP,
        uid: 0x4F1289DE,
        isConscious: true,
        isTrapped: true,
        hasSevereBleeding: false,
        audioDistressDetected: true,
        companionCount: 0,
        bloodGroup: BloodGroup.O_POS,
        ageGroup: AgeGroup.CHILD,
        hasChronicCondition: true,
        batteryPercent: 68,
        isExternalPower: false,
        estimatedBatteryHours: 52,
        barometricDeltaMeters: -2.2,
        sequenceNumber: 1,
      },
      chirpIntervalMs: 2500,
    });

    // Kazazede 3: Hafif moloz altında (-1.0m)
    this.addSurvivor({
      x: 600,
      y: 150,
      depthZ: -1.0,
      payload: {
        version: 1,
        packetType: PacketType.EMERGENCY_CHIRP,
        uid: 0x77EEDD01,
        isConscious: true,
        isTrapped: false,
        hasSevereBleeding: false,
        audioDistressDetected: false,
        companionCount: 0,
        bloodGroup: BloodGroup.B_POS,
        ageGroup: AgeGroup.ADULT,
        hasChronicCondition: false,
        batteryPercent: 91,
        isExternalPower: false,
        estimatedBatteryHours: 72,
        barometricDeltaMeters: -1.0,
        sequenceNumber: 1,
      },
      chirpIntervalMs: 3000,
    });
  }

  public addSurvivor(params: {
    x: number;
    y: number;
    depthZ?: number;
    payload: LifeBeaconPayload;
    chirpIntervalMs?: number;
  }) {
    const rawPacket = encodeLifeBeacon(params.payload);
    const kalmanMap = new Map<string, RSSIKalmanFilter>();
    for (const p of this.probes) {
      kalmanMap.set(p.id, new RSSIKalmanFilter(0.08, 2.5));
    }

    const survivor: SurvivorEntity = {
      id: 'srv-' + params.payload.uid.toString(16),
      x: params.x,
      y: params.y,
      depthZ: params.depthZ || -2.0,
      payload: params.payload,
      rawPacket,
      kalmanFilters: kalmanMap,
      shockDetector: new ShockDetector(),
      acousticDetector: new AcousticDistressDetector(),
      lastChirpTime: Date.now() - Math.random() * 2000,
      chirpIntervalMs: params.chirpIntervalMs || 2000,
      pulsePhase: Math.random() * Math.PI * 2,
      historyRawRssi: [],
      historyFilteredRssi: [],
    };
    this.survivors.push(survivor);
    return survivor;
  }

  public countIntersectingObstacles(x1: number, y1: number, x2: number, y2: number): number {
    let count = 0;
    for (const obs of this.obstacles) {
      if (this.lineIntersectsRect(x1, y1, x2, y2, obs.x, obs.y, obs.width, obs.height)) {
        count++;
      }
    }
    return count;
  }

  private lineIntersectsRect(
    x1: number, y1: number, x2: number, y2: number,
    rx: number, ry: number, rw: number, rh: number
  ): boolean {
    const left = rx;
    const right = rx + rw;
    const top = ry;
    const bottom = ry + rh;

    return (
      this.lineIntersectsSegment(x1, y1, x2, y2, left, top, right, top) ||
      this.lineIntersectsSegment(x1, y1, x2, y2, right, top, right, bottom) ||
      this.lineIntersectsSegment(x1, y1, x2, y2, right, bottom, left, bottom) ||
      this.lineIntersectsSegment(x1, y1, x2, y2, left, bottom, left, top)
    );
  }

  private lineIntersectsSegment(
    x1: number, y1: number, x2: number, y2: number,
    x3: number, y3: number, x4: number, y4: number
  ): boolean {
    const denom = (y4 - y3) * (x2 - x1) - (x4 - x3) * (y2 - y1);
    if (denom === 0) return false;
    const ua = ((x4 - x3) * (y1 - y3) - (y4 - y3) * (x1 - x3)) / denom;
    const ub = ((x2 - x1) * (y1 - y3) - (y2 - y1) * (x1 - x3)) / denom;
    return ua >= 0 && ua <= 1 && ub >= 0 && ub <= 1;
  }

  public triggerEarthquakeShock() {
    for (const s of this.survivors) {
      const shockRes = s.shockDetector.processSample({ x: 22.0, y: 18.0, z: 24.0 }, 100);
      if (shockRes.isTriggered) {
        s.payload.isTrapped = true;
        s.payload.sequenceNumber++;
        s.rawPacket = encodeLifeBeacon(s.payload);
      }
    }
  }

  public triggerAcousticTapping() {
    if (this.survivors.length === 0) return;
    const target = this.survivors.find(s => s.payload.isTrapped) || this.survivors[0];
    target.payload.audioDistressDetected = true;
    target.payload.isConscious = true;
    target.payload.sequenceNumber++;
    target.rawPacket = encodeLifeBeacon(target.payload);
  }

  public scanCurrentEnvironment(selectedSurvivorId?: string | null): { detected: DecodedBeacon[]; trilateration: TrilaterationResult | null } {
    const now = Date.now();
    const primaryProbe = this.probes[0];
    const detected: DecodedBeacon[] = [];

    for (const s of this.survivors) {
      const dx = (s.x - primaryProbe.x) / this.pixelsPerMeter;
      const dy = (s.y - primaryProbe.y) / this.pixelsPerMeter;
      const true3DDist = Math.sqrt(dx * dx + dy * dy + s.depthZ * s.depthZ);

      if (true3DDist <= primaryProbe.scanRadiusMeters) {
        const obstacles = this.countIntersectingObstacles(primaryProbe.x, primaryProbe.y, s.x, s.y);
        const rawRssi = simulateRSSI(true3DDist, obstacles, 2.0, DEFAULT_DISASTER_PROPAGATION);
        
        let filter = s.kalmanFilters.get(primaryProbe.id);
        if (!filter) {
          filter = new RSSIKalmanFilter(0.08, 2.5);
          s.kalmanFilters.set(primaryProbe.id, filter);
        }
        const filteredRssi = filter.update(rawRssi);

        s.historyRawRssi.push(rawRssi);
        s.historyFilteredRssi.push(filteredRssi);
        if (s.historyRawRssi.length > 30) s.historyRawRssi.shift();
        if (s.historyFilteredRssi.length > 30) s.historyFilteredRssi.shift();

        const decoded = decodeLifeBeacon(s.rawPacket, rawRssi, now);
        if (decoded) {
          decoded.filteredRssi = Math.round(filteredRssi * 10) / 10;
          decoded.estimatedDistanceMeters = estimateDistanceMeters(
            filteredRssi,
            obstacles,
            DEFAULT_DISASTER_PROPAGATION
          );
          detected.push(decoded);
        }
      }
    }

    detected.sort((a, b) => b.triage.urgencyScore - a.triage.urgencyScore);

    // Determine target survivor for 3D Trilateration
    let targetSurvivor: SurvivorEntity | null = null;
    if (selectedSurvivorId) {
      targetSurvivor = this.survivors.find(s => s.id === selectedSurvivorId) || null;
    }
    if (!targetSurvivor && detected.length > 0) {
      // Retain lock on survivor to prevent flip-flopping
      if (!this.lockedSurvivorUid || !this.survivors.some(s => s.payload.uid === this.lockedSurvivorUid)) {
        this.lockedSurvivorUid = detected[0].uid;
      }
      targetSurvivor = this.survivors.find(s => s.payload.uid === this.lockedSurvivorUid) || null;
    }

    let trilaterationResult: TrilaterationResult | null = null;

    if (this.multiProbeMode && targetSurvivor) {
      const probeMeasurements: ProbeMeasurement[] = [];

      for (const p of this.probes) {
        const dx = (targetSurvivor.x - p.x) / this.pixelsPerMeter;
        const dy = (targetSurvivor.y - p.y) / this.pixelsPerMeter;
        const true3D = Math.sqrt(dx * dx + dy * dy + targetSurvivor.depthZ * targetSurvivor.depthZ);
        const obstacles = this.countIntersectingObstacles(p.x, p.y, targetSurvivor.x, targetSurvivor.y);

        // Simulated RSSI with gentle noise
        const rawRssi = simulateRSSI(true3D, obstacles, 1.2, DEFAULT_DISASTER_PROPAGATION);
        let pFilter = targetSurvivor.kalmanFilters.get(p.id);
        if (!pFilter) {
          pFilter = new RSSIKalmanFilter(0.08, 2.5);
          targetSurvivor.kalmanFilters.set(p.id, pFilter);
        }
        const smoothedRssi = pFilter.update(rawRssi);
        const estimatedD = estimateDistanceMeters(smoothedRssi, obstacles, DEFAULT_DISASTER_PROPAGATION);

        probeMeasurements.push({
          id: p.id,
          x: p.x / this.pixelsPerMeter,
          y: p.y / this.pixelsPerMeter,
          z: 0,
          measuredDistanceMeters: estimatedD,
        });
      }

      const rawSolve = solve3DTrilateration(probeMeasurements);
      if (rawSolve) {
        // Apply 3D Position Kalman Filter to eliminate all 60 FPS jitter
        const smoothPos = this.positionKalman.update(rawSolve.x, rawSolve.y, rawSolve.z);
        trilaterationResult = {
          x: Math.round(smoothPos.x * 100) / 100,
          y: Math.round(smoothPos.y * 100) / 100,
          z: Math.round(smoothPos.z * 100) / 100,
          depthMeters: Math.round(Math.abs(smoothPos.z) * 100) / 100,
          residualErrorMeters: rawSolve.residualErrorMeters,
          isFeasible: rawSolve.isFeasible,
        };
        this.lastTrilaterationResult = trilaterationResult;
      }
    }

    return { detected, trilateration: trilaterationResult };
  }
}
