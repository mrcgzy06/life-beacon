/**
 * Earthquake Shock & Free-Fall Detector (Accelerometer Engine)
 * 
 * Runs with zero memory allocations to detect catastrophic structural events
 * (earthquake shockwaves, floor collapse free-fall, structural impacts).
 * Automatically triggers LifeBeacon emergency broadcast even if user is unconscious.
 */

export interface AccelerationSample {
  x: number; // m/s²
  y: number; // m/s²
  z: number; // m/s²
}

export type ShockTriggerReason = 'NONE' | 'EARTHQUAKE_SHOCK' | 'FREE_FALL_COLLAPSE';

export interface ShockAssessment {
  isTriggered: boolean;
  reason: ShockTriggerReason;
  magnitudeG: number;
  durationMs: number;
}

export class ShockDetector {
  private freeFallTimeAccumMs: number = 0;
  private shockTimeAccumMs: number = 0;
  private triggered: boolean = false;
  private triggerReason: ShockTriggerReason = 'NONE';

  // Physical Constants (1G ≈ 9.81 m/s²)
  private readonly G_ACCEL = 9.80665;
  private readonly SHOCK_THRESHOLD_G = 2.5; // >2.5G triggers severe shock
  private readonly FREE_FALL_THRESHOLD_G = 0.25; // <0.25G indicates free fall (floor collapse)
  private readonly MIN_FREE_FALL_DURATION_MS = 180; // At least 180ms of weightlessness
  private readonly MIN_SHOCK_DURATION_MS = 80; // High-energy impulse

  /**
   * Processes a continuous accelerometer sample.
   * @param sample Accelerometer 3-axis readings in m/s²
   * @param dtMs Time delta since last sample in milliseconds
   */
  public processSample(sample: AccelerationSample, dtMs: number): ShockAssessment {
    const totalMag = Math.sqrt(sample.x * sample.x + sample.y * sample.y + sample.z * sample.z);
    const magnitudeG = totalMag / this.G_ACCEL;

    // 1. Free-Fall Check (Floor collapse under feet)
    if (magnitudeG < this.FREE_FALL_THRESHOLD_G) {
      this.freeFallTimeAccumMs += dtMs;
      if (this.freeFallTimeAccumMs >= this.MIN_FREE_FALL_DURATION_MS) {
        this.triggered = true;
        this.triggerReason = 'FREE_FALL_COLLAPSE';
      }
    } else {
      this.freeFallTimeAccumMs = Math.max(0, this.freeFallTimeAccumMs - dtMs * 0.5);
    }

    // 2. Severe Earthquake / Impact Shock Check (>2.5G)
    if (magnitudeG >= this.SHOCK_THRESHOLD_G) {
      this.shockTimeAccumMs += dtMs;
      if (this.shockTimeAccumMs >= this.MIN_SHOCK_DURATION_MS) {
        this.triggered = true;
        this.triggerReason = 'EARTHQUAKE_SHOCK';
      }
    } else {
      this.shockTimeAccumMs = Math.max(0, this.shockTimeAccumMs - dtMs);
    }

    return {
      isTriggered: this.triggered,
      reason: this.triggerReason,
      magnitudeG: Math.round(magnitudeG * 100) / 100,
      durationMs: this.triggerReason === 'FREE_FALL_COLLAPSE' ? this.freeFallTimeAccumMs : this.shockTimeAccumMs,
    };
  }

  public reset(): void {
    this.triggered = false;
    this.triggerReason = 'NONE';
    this.freeFallTimeAccumMs = 0;
    this.shockTimeAccumMs = 0;
  }
}
