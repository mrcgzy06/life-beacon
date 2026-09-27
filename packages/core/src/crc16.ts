/**
 * CRC16-CCITT Checksum Calculation and Verification
 * Polynomial: 0x1021 (X^16 + X^12 + X^5 + 1)
 * Initial Value: 0xFFFF
 */

export function computeCRC16(data: Uint8Array, length: number = data.length): number {
  let crc = 0xFFFF;
  for (let i = 0; i < length; i++) {
    crc ^= (data[i] << 8);
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
      } else {
        crc = (crc << 1) & 0xFFFF;
      }
    }
  }
  return crc;
}

export function verifyCRC16(data: Uint8Array, expectedCrc: number, length: number = data.length): boolean {
  return computeCRC16(data, length) === expectedCrc;
}
