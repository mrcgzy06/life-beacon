/**
 * RF Signal Propagation & Distance Modeling for Collapsed Structures
 * Based on Log-Distance Path Loss with Debris Attenuation Coefficients
 */

export interface PropagationConfig {
  txPower1m: number;          // Calibrated RSSI at 1 meter in free space (default -59 dBm)
  pathLossExponent: number;   // 2.0 = Free space, 3.2 = Light rubble, 4.2 = Dense concrete
  rubbleLossPerObstacle: number; // dB loss per reinforced concrete slab or dense debris wall (default 12 dB)
}

export const DEFAULT_DISASTER_PROPAGATION: PropagationConfig = {
  txPower1m: -59.0,
  pathLossExponent: 3.5,
  rubbleLossPerObstacle: 12.0,
};

/**
 * Estimates distance in meters from filtered RSSI reading and estimated obstacle count.
 */
export function estimateDistanceMeters(
  filteredRssi: number,
  rubbleObstacleCount: number = 0,
  config: PropagationConfig = DEFAULT_DISASTER_PROPAGATION
): number {
  if (filteredRssi >= config.txPower1m) {
    return 0.5; // Very close (< 1 meter)
  }

  // RSSI = txPower1m - 10 * n * log10(d) - (rubbleLossPerObstacle * count)
  // 10 * n * log10(d) = txPower1m - RSSI - (rubbleLossPerObstacle * count)
  // log10(d) = (txPower1m - RSSI - obstacles) / (10 * n)
  // d = 10 ^ ( ... )
  const obstacleAttenuation = rubbleObstacleCount * config.rubbleLossPerObstacle;
  const exponent = (config.txPower1m - filteredRssi - obstacleAttenuation) / (10.0 * config.pathLossExponent);
  const distance = Math.pow(10.0, exponent);

  // Clamp to realistic bounds (0.2m to 50.0m)
  return Math.min(50.0, Math.max(0.2, Math.round(distance * 10) / 10));
}

/**
 * Simulates RSSI for a survivor at distance d with n obstacles and Gaussian noise.
 */
export function simulateRSSI(
  distanceMeters: number,
  rubbleObstacleCount: number = 0,
  gaussianNoiseSigma: number = 2.5,
  config: PropagationConfig = DEFAULT_DISASTER_PROPAGATION
): number {
  const safeDistance = Math.max(0.1, distanceMeters);
  const pathLoss = 10.0 * config.pathLossExponent * Math.log10(safeDistance);
  const obstacleLoss = rubbleObstacleCount * config.rubbleLossPerObstacle;
  
  // Box-Muller transform for realistic Gaussian noise
  const u1 = Math.max(1e-10, Math.random());
  const u2 = Math.random();
  const normalNoise = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2) * gaussianNoiseSigma;

  const simulatedRssi = config.txPower1m - pathLoss - obstacleLoss + normalNoise;
  return Math.round(simulatedRssi * 10) / 10;
}
