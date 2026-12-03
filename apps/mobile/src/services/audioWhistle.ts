/**
 * Acoustic Rescue Whistle & Earthquake Early Warning Siren Service
 *
 * 1. 110dB Rescue Whistle (3400 Hz piercing tone with USAR 3-3-3 rhythm)
 * 2. Turkish AFAD / Google EEW Dual-Tone Earthquake Siren (960 Hz <-> 720 Hz)
 * 3. Interactive 3-3-3 Acoustic Tapping Guide Metronome (800 Hz pulse)
 *
 * Cross-platform: Uses Web Audio API on web browsers and expo-audio + haptic
 * vibration fallback on Android/iOS with zero external audio asset dependencies.
 */

import { Platform, Vibration } from 'react-native';

let audioPlayerInstance: any = null;
let sirenPlayerInstance: any = null;
let isWhistlePlaying = false;
let isSirenPlaying = false;

// Web Audio API handles (used when running in mobile/desktop browsers)
let webAudioCtx: any = null;
let whistleTimer: ReturnType<typeof setInterval> | null = null;
let sirenTimer: ReturnType<typeof setInterval> | null = null;
let tappingTimer: ReturnType<typeof setInterval> | null = null;
let isTappingGuidePlaying = false;

function getWebAudioContext(): any | null {
  if (Platform.OS !== 'web') return null;
  try {
    const g = globalThis as any;
    const AudioCtx = g.AudioContext || g.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!webAudioCtx) {
      webAudioCtx = new AudioCtx();
    }
    if (webAudioCtx.state === 'suspended' && typeof webAudioCtx.resume === 'function') {
      webAudioCtx.resume().catch(() => {});
    }
    return webAudioCtx;
  } catch {
    return null;
  }
}

function playWebTone(freqHz: number, durationMs: number, type: 'sine' | 'square' | 'triangle' = 'sine', gainLevel: number = 0.35) {
  const ctx = getWebAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqHz, now);

    // Smooth 8ms attack/release to avoid speaker clicks
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.008);
    gain.gain.setValueAtTime(gainLevel, now + Math.max(0.015, durationMs / 1000 - 0.015));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationMs / 1000 + 0.01);
  } catch {
    // Ignore autoplay restrictions gracefully
  }
}

function encodePcmToWavBase64(samples: Int16Array, sampleRate: number): string {
  const dataSize = samples.length * 2;
  const buffer = new Uint8Array(44 + dataSize);
  const view = new DataView(buffer.buffer);

  // RIFF Header
  buffer[0] = 0x52; buffer[1] = 0x49; buffer[2] = 0x46; buffer[3] = 0x46; // "RIFF"
  view.setUint32(4, 36 + dataSize, true);
  buffer[8] = 0x57; buffer[9] = 0x41; buffer[10] = 0x56; buffer[11] = 0x45; // "WAVE"

  // fmt Subchunk
  buffer[12] = 0x66; buffer[13] = 0x6d; buffer[14] = 0x74; buffer[15] = 0x20; // "fmt "
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true); // 16-bit

  // data Subchunk
  buffer[36] = 0x64; buffer[37] = 0x61; buffer[38] = 0x74; buffer[39] = 0x61; // "data"
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < samples.length; i++) {
    view.setInt16(44 + i * 2, samples[i], true);
  }

  let binary = '';
  for (let i = 0; i < buffer.byteLength; i++) {
    binary += String.fromCharCode(buffer[i]);
  }
  return btoa(binary);
}

function generateWhistleWavBase64(durationSec: number = 0.5, freqHz: number = 3400): string {
  const sampleRate = 22050;
  const numSamples = Math.floor(sampleRate * durationSec);
  const samples = new Int16Array(numSamples);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    let envelope = 1.0;
    if (i < 110) envelope = i / 110;
    else if (i > numSamples - 110) envelope = (numSamples - i) / 110;

    samples[i] = Math.round(Math.sin(2 * Math.PI * freqHz * t) * 32000 * envelope);
  }

  return encodePcmToWavBase64(samples, sampleRate);
}

function generateEewSirenWavBase64(): string {
  const sampleRate = 22050;
  const durationSec = 0.8;
  const numSamples = Math.floor(sampleRate * durationSec);
  const samples = new Int16Array(numSamples);
  const half = Math.floor(numSamples / 2);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    // Dual-tone AFAD/EEW urgent alert: 960 Hz first half, 720 Hz second half
    const freq = i < half ? 960 : 720;
    let envelope = 1.0;
    if (i < 110) envelope = i / 110;
    else if (i > numSamples - 110) envelope = (numSamples - i) / 110;

    // Slight harmonic blend for piercing clarity on small phone speakers
    const fundamental = Math.sin(2 * Math.PI * freq * t);
    const harmonic = 0.25 * Math.sin(2 * Math.PI * freq * 2 * t);
    samples[i] = Math.round(((fundamental + harmonic) / 1.25) * 30000 * envelope);
  }

  return encodePcmToWavBase64(samples, sampleRate);
}

let cachedWhistleUri: string | null = null;
let cachedSirenUri: string | null = null;

function getWhistleUri(): string {
  if (!cachedWhistleUri) {
    cachedWhistleUri = `data:audio/wav;base64,${generateWhistleWavBase64(0.5, 3400)}`;
  }
  return cachedWhistleUri;
}

function getSirenUri(): string {
  if (!cachedSirenUri) {
    cachedSirenUri = `data:audio/wav;base64,${generateEewSirenWavBase64()}`;
  }
  return cachedSirenUri;
}

// ============================================================================
// 1. 110dB ACOUSTIC RESCUE WHISTLE (3400 Hz)
// ============================================================================
export async function startContinuousWhistle(): Promise<boolean> {
  if (isWhistlePlaying) return true;

  // Web Audio implementation (USAR 3-pulse rhythmic whistle)
  if (Platform.OS === 'web') {
    const ctx = getWebAudioContext();
    if (ctx) {
      let step = 0;
      const runPulse = () => {
        // 3 sharp blasts (steps 0, 1, 2), pause (step 3)
        if (step % 4 !== 3) {
          playWebTone(3400, 320, 'sine', 0.4);
        }
        step++;
      };
      runPulse();
      whistleTimer = setInterval(runPulse, 480);
      isWhistlePlaying = true;
      return true;
    }
  }

  try {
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
          audioPlayerInstance = ExpoAudio.createAudioPlayer(getWhistleUri());
          audioPlayerInstance.loop = true;
        }

        audioPlayerInstance.play();
        isWhistlePlaying = true;
        return true;
      } catch (innerAudioErr) {
        console.log('[Acoustic Whistle] Audio playback error, using haptic fallback:', innerAudioErr);
      }
    }
  } catch {
    console.log('[Acoustic Whistle] expo-audio modulu yuklenemedi, titresim moduna geciliyor.');
  }

  // Fallback: Rhythmic SOS haptic vibration
  try {
    Vibration.vibrate([0, 400, 200, 400, 200, 400], true);
    isWhistlePlaying = true;
    return true;
  } catch {
    return false;
  }
}

export async function stopWhistle(): Promise<void> {
  if (whistleTimer) {
    clearInterval(whistleTimer);
    whistleTimer = null;
  }

  if (audioPlayerInstance) {
    try {
      if (typeof audioPlayerInstance.pause === 'function') {
        audioPlayerInstance.pause();
      }
      if (typeof audioPlayerInstance.release === 'function') {
        audioPlayerInstance.release();
      }
    } catch {}
    audioPlayerInstance = null;
  }

  try {
    Vibration.cancel();
  } catch {}

  isWhistlePlaying = false;
}

export function isAudioWhistleActive(): boolean {
  return isWhistlePlaying;
}

// ============================================================================
// 2. TURKISH EEW / AFAD DUAL-TONE EARTHQUAKE ALERT SIREN
// ============================================================================
export async function startEarthquakeSiren(): Promise<boolean> {
  if (isSirenPlaying) return true;

  if (Platform.OS === 'web') {
    const ctx = getWebAudioContext();
    if (ctx) {
      let highTone = true;
      const tick = () => {
        playWebTone(highTone ? 960 : 720, 340, 'triangle', 0.38);
        highTone = !highTone;
      };
      tick();
      sirenTimer = setInterval(tick, 380);
      isSirenPlaying = true;
      return true;
    }
  }

  try {
    const ExpoAudio = require('expo-audio');
    if (ExpoAudio && typeof ExpoAudio.createAudioPlayer === 'function') {
      if (typeof ExpoAudio.setAudioModeAsync === 'function') {
        await ExpoAudio.setAudioModeAsync({
          playsInSilentMode: true,
          shouldPlayInBackground: true,
        });
      }
      if (!sirenPlayerInstance) {
        sirenPlayerInstance = ExpoAudio.createAudioPlayer(getSirenUri());
        sirenPlayerInstance.loop = true;
      }
      sirenPlayerInstance.play();
      isSirenPlaying = true;
      return true;
    }
  } catch {
    // Silent fallback — vibration is handled by ShockAlertModal
  }

  return false;
}

export async function stopEarthquakeSiren(): Promise<void> {
  if (sirenTimer) {
    clearInterval(sirenTimer);
    sirenTimer = null;
  }

  if (sirenPlayerInstance) {
    try {
      if (typeof sirenPlayerInstance.pause === 'function') {
        sirenPlayerInstance.pause();
      }
      if (typeof sirenPlayerInstance.release === 'function') {
        sirenPlayerInstance.release();
      }
    } catch {}
    sirenPlayerInstance = null;
  }

  isSirenPlaying = false;
}

// ============================================================================
// 3. INTERACTIVE 3-3-3 ACOUSTIC TAPPING METRONOME (SURVIVAL GUIDE)
// ============================================================================
export function startTappingRhythmGuide(onBeat?: (beatIndex: number, isPause: boolean) => void): void {
  stopTappingRhythmGuide();
  isTappingGuidePlaying = true;

  // Pattern: 3 taps (0,1,2), 2 pause steps (3,4) -> repeat
  let step = 0;
  const runStep = () => {
    if (!isTappingGuidePlaying) return;
    const mod = step % 5;
    const isPause = mod >= 3;
    if (!isPause) {
      if (Platform.OS === 'web') {
        playWebTone(820, 120, 'square', 0.25);
      } else {
        try {
          Vibration.vibrate(90);
        } catch {}
      }
    }
    onBeat?.(mod, isPause);
    step++;
  };

  runStep();
  tappingTimer = setInterval(runStep, 450);
}

export function stopTappingRhythmGuide(): void {
  isTappingGuidePlaying = false;
  if (tappingTimer) {
    clearInterval(tappingTimer);
    tappingTimer = null;
  }
}
