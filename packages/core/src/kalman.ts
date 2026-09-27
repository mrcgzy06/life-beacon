/**
 * 1D Adaptive Kalman Filter for RSSI Smoothing in Dense Debris Environments
 * 
 * Filters out multipath reflections, concrete dust scatter,
 * and high-frequency antenna noise to produce a stable distance metric.
 */
export class RSSIKalmanFilter {
  private processNoiseQ: number;
  private measurementNoiseR: number;
  private estimatedRSSI: number;
  private errorCovarianceP: number;
  private initialized: boolean = false;

  /**
   * @param processNoiseQ Process variance (default 0.125 - lower is smoother, higher is more responsive)
   * @param measurementNoiseR Measurement noise variance (default 3.0 for BLE indoors/rubble)
   */
  constructor(processNoiseQ: number = 0.125, measurementNoiseR: number = 3.0) {
    this.processNoiseQ = processNoiseQ;
    this.measurementNoiseR = measurementNoiseR;
    this.estimatedRSSI = -90.0;
    this.errorCovarianceP = 1.0;
  }

  /**
   * Updates the filter with a new raw RSSI observation and returns the smoothed RSSI.
   * @param rawRssi Measured RSSI value in dBm (e.g. -68)
   */
  public update(rawRssi: number): number {
    if (!this.initialized) {
      this.estimatedRSSI = rawRssi;
      this.errorCovarianceP = 1.0;
      this.initialized = true;
      return this.estimatedRSSI;
    }

    // 1. Predict
    const predictedRSSI = this.estimatedRSSI;
    const predictedP = this.errorCovarianceP + this.processNoiseQ;

    // 2. Kalman Gain
    const kalmanGain = predictedP / (predictedP + this.measurementNoiseR);

    // 3. Update estimate
    this.estimatedRSSI = predictedRSSI + kalmanGain * (rawRssi - predictedRSSI);

    // 4. Update error covariance
    this.errorCovarianceP = (1.0 - kalmanGain) * predictedP;

    return this.estimatedRSSI;
  }

  /**
   * Resets the filter state
   */
  public reset(initialRssi?: number): void {
    if (initialRssi !== undefined) {
      this.estimatedRSSI = initialRssi;
      this.initialized = true;
    } else {
      this.initialized = false;
      this.estimatedRSSI = -90.0;
    }
    this.errorCovarianceP = 1.0;
  }

  public getEstimate(): number {
    return this.estimatedRSSI;
  }
}
