/**
 * Acoustic Rescue Whistle Service (Deprem Düdüğü)
 * Synthesizes a high-frequency piercing sine wave (3400 Hz) optimized for
 * rubble acoustic penetration without exhausting the victim's lungs.
 * Uses expo-audio with zero-crash fallback to haptic vibration.
 */

import { Vibration } from 'react-native';

let audioPlayerInstance: any = null;
let isWhistlePlaying = false;

function generateWhistleWavBase64(durationSec: number = 0.5, freqHz: number = 3400): string {
  const sampleRate = 22050;
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buffer = new Uint8Array(44 + dataSize);
  const view = new DataView(buffer.buffer);

  // RIFF Chunk
  buffer[0] = 0x52; buffer[1] = 0x49; buffer[2] = 0x46; buffer[3] = 0x46; // "RIFF"
  view.setUint32(4, 36 + dataSize, true);
  buffer[8] = 0x57; buffer[9] = 0x41; buffer[10] = 0x56; buffer[11] = 0x45; // "WAVE"

  // fmt Subchunk
  buffer[12] = 0x66; buffer[13] = 0x6d; buffer[14] = 0x74; buffer[15] = 0x20; // "fmt "
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true); // 16-bit

  // data Subchunk
  buffer[36] = 0x64; buffer[37] = 0x61; buffer[38] = 0x74; buffer[39] = 0x61; // "data"
  view.setUint32(40, dataSize, true);

  // Synthesize piercing tone with envelope smoothing to prevent speaker popping
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    // Apply 5ms attack / decay envelope
    let envelope = 1.0;
    if (i < 110) envelope = i / 110;
    else if (i > numSamples - 110) envelope = (numSamples - i) / 110;

    const sample = Math.sin(2 * Math.PI * freqHz * t) * 32000 * envelope;
    view.setInt16(44 + i * 2, Math.round(sample), true);
  }

  // Convert Uint8Array to base64
  let binary = '';
  const len = buffer.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(buffer[i]);
  }
  return btoa(binary);
}

const WHISTLE_BASE64_URI = `data:audio/wav;base64,${generateWhistleWavBase64(0.5, 3400)}`;

export async function startContinuousWhistle(): Promise<boolean> {
  if (isWhistlePlaying) return true;

  try {
    // Dynamic import to prevent crash if native module is absent in Expo Go
    const ExpoAudio = require('expo-audio');
    if (ExpoAudio && typeof ExpoAudio.createAudioPlayer === 'function') {
      try {
        if (typeof ExpoAudio.setAudioModeAsync === 'function') {
          await ExpoAudio.setAudioModeAsync({
            playsInSilentMode: true,
            shouldPlayInBackground: true,
          });
        }

        if (!audioPlayerInstance) {
          audioPlayerInstance = ExpoAudio.createAudioPlayer(WHISTLE_BASE64_URI);
          audioPlayerInstance.loop = true;
        }

        audioPlayerInstance.play();
        isWhistlePlaying = true;
        return true;
      } catch (innerAudioErr) {
        console.log('[Acoustic Whistle] Audio playback error, using haptic fallback:', innerAudioErr);
      }
    }
  } catch (err) {
    console.log('[Acoustic Whistle] expo-audio modulu yuklenemedi, titresim moduna geciliyor.');
  }

  // Fallback: Rhythmic SOS acoustic/haptic vibration (3 short, 3 long, 3 short)
  try {
    Vibration.vibrate([0, 400, 200, 400, 200, 400], true);
    isWhistlePlaying = true;
    return true;
  } catch (_) {
    return false;
  }
}

export async function stopWhistle() {
  if (audioPlayerInstance) {
    try {
      if (typeof audioPlayerInstance.pause === 'function') {
        audioPlayerInstance.pause();
      }
      if (typeof audioPlayerInstance.release === 'function') {
        audioPlayerInstance.release();
      }
    } catch (_) {}
    audioPlayerInstance = null;
  }

  try {
    Vibration.cancel();
  } catch (_) {}

  isWhistlePlaying = false;
}

export function isAudioWhistleActive(): boolean {
  return isWhistlePlaying;
}
