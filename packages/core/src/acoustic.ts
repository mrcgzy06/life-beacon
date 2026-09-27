/**
 * Acoustic Distress & Rubble Tapping Pattern Detector
 * 
 * Analyzes audio energy envelopes to identify human survival patterns:
 * 1. Rhythmic Tapping: Striking pipes or concrete slabs (3+ periodic impacts)
 * 2. High-energy Vocal Distress: Shouting / screaming for help
 */

export type AcousticPatternType = 'NONE' | 'RHYTHMIC_TAPPING' | 'VOCAL_DISTRESS';

export interface AcousticAssessment {
  isDistressDetected: boolean;
  pattern: AcousticPatternType;
  confidence: number; // 0.0 to 1.0
  tapCount: number;
}

export class AcousticDistressDetector {
  private recentTapTimestamps: number[] = [];
  private lastTapTime: number = 0;
  private vocalDistressDurationMs: number = 0;
  private isDetected: boolean = false;
  private detectedPattern: AcousticPatternType = 'NONE';

  // Configurable Thresholds
  private readonly TAP_ENERGY_THRESHOLD = 0.55; // Normalized RMS amplitude (0.0 to 1.0)
  private readonly MIN_TAP_INTERVAL_MS = 250;   // Debounce
  private readonly MAX_TAP_INTERVAL_MS = 1600;  // Max gap between periodic strikes
  private readonly REQUIRED_TAP_COUNT = 3;      // Minimum consecutive strikes (e.g. 3 taps)
  private readonly VOCAL_ENERGY_THRESHOLD = 0.75;
  private readonly REQUIRED_VOCAL_DURATION_MS = 350;

  /**
   * Processes a normalized audio RMS energy level (0.0 to 1.0).
   * @param rmsEnergy Normalized RMS audio level from microphone
   * @param dtMs Time slice in milliseconds (e.g. 20ms or 50ms)
   * @param timestampMs Current timestamp in milliseconds
   */
  public processAudioSlice(
    rmsEnergy: number,
    dtMs: number,
    timestampMs: number = Date.now()
  ): AcousticAssessment {
    // 1. Check Vocal Distress (Sustained loud crying/screaming)
    if (rmsEnergy >= this.VOCAL_ENERGY_THRESHOLD) {
      this.vocalDistressDurationMs += dtMs;
      if (this.vocalDistressDurationMs >= this.REQUIRED_VOCAL_DURATION_MS) {
        this.isDetected = true;
        this.detectedPattern = 'VOCAL_DISTRESS';
      }
    } else {
      this.vocalDistressDurationMs = Math.max(0, this.vocalDistressDurationMs - dtMs * 0.5);
    }

    // 2. Check Rhythmic Impulses / Tapping
    if (rmsEnergy >= this.TAP_ENERGY_THRESHOLD) {
      const timeSinceLastTap = timestampMs - this.lastTapTime;

      if (timeSinceLastTap >= this.MIN_TAP_INTERVAL_MS) {
        if (timeSinceLastTap <= this.MAX_TAP_INTERVAL_MS || this.recentTapTimestamps.length === 0) {
          this.recentTapTimestamps.push(timestampMs);
        } else {
          // Gap was too large, reset sequence
          this.recentTapTimestamps = [timestampMs];
        }

        this.lastTapTime = timestampMs;

        // Keep last 5 taps
        if (this.recentTapTimestamps.length > 5) {
          this.recentTapTimestamps.shift();
        }

        // Verify periodicity across consecutive taps
        if (this.recentTapTimestamps.length >= this.REQUIRED_TAP_COUNT) {
          if (this.verifyRhythm(this.recentTapTimestamps)) {
            this.isDetected = true;
            this.detectedPattern = 'RHYTHMIC_TAPPING';
          }
        }
      }
    }

    // Expire tap rhythm if no new tap heard in 2.5 seconds
    if (timestampMs - this.lastTapTime > 2500 && this.detectedPattern === 'RHYTHMIC_TAPPING') {
      this.isDetected = false;
      this.detectedPattern = 'NONE';
      this.recentTapTimestamps = [];
    }

    return {
      isDistressDetected: this.isDetected,
      pattern: this.detectedPattern,
      confidence: this.isDetected ? 0.92 : 0.0,
      tapCount: this.recentTapTimestamps.length,
    };
  }

  /**
   * Checks if consecutive tap intervals have low variance (consistent human rhythm)
   */
  private verifyRhythm(timestamps: number[]): boolean {
    if (timestamps.length < 3) return false;
    const intervals: number[] = [];
    for (let i = 1; i < timestamps.length; i++) {
      intervals.push(timestamps[i] - timestamps[i - 1]);
    }

    const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    let variance = 0;
    for (const val of intervals) {
      variance += Math.pow(val - mean, 2);
    }
    variance /= intervals.length;
    const stdDev = Math.sqrt(variance);

    // Human rhythmic tapping typically has coefficient of variation < 0.35
    return (stdDev / mean) < 0.35;
  }

  public reset(): void {
    this.isDetected = false;
    this.detectedPattern = 'NONE';
    this.recentTapTimestamps = [];
    this.lastTapTime = 0;
    this.vocalDistressDurationMs = 0;
  }
}
