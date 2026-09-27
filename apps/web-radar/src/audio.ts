/**
 * Web Audio API Synthesizer for Disaster Radar Geiger-Counter Feedback
 * Emits sharp, acoustic clicks whose frequency and pitch scale with proximity.
 */

class RadarAudioEngine {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;
  private nextClickTime: number = 0;
  private currentIntervalMs: number = 1000;
  private timerId: number | null = null;

  constructor() {
    // Lazy initialize on first user gesture
  }

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  /**
   * Generates a single acoustic Geiger click / pulse
   */
  public playClick(pitchHz: number = 1800, intensity: number = 0.8) {
    if (this.isMuted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitchHz, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(120, this.ctx.currentTime + 0.025);

    gain.gain.setValueAtTime(intensity * 0.4, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.025);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.03);
  }

  /**
   * Updates proximity click rate based on filtered RSSI (-95 dBm to -45 dBm)
   */
  public updateProximitySignal(strongestFilteredRssi: number | null) {
    if (strongestFilteredRssi === null || strongestFilteredRssi < -95) {
      // Out of range or no signal
      if (this.timerId !== null) {
        clearInterval(this.timerId);
        this.timerId = null;
      }
      return;
    }

    // Map -95 dBm (far) -> 1200ms, -45 dBm (contact) -> 40ms
    const clampedRssi = Math.min(-45, Math.max(-95, strongestFilteredRssi));
    const normalized = (clampedRssi - (-95)) / 50.0; // 0.0 to 1.0
    const intervalMs = Math.round(1200 - normalized * 1150); // 1200ms down to 50ms
    const pitch = 1400 + normalized * 1200; // 1400Hz to 2600Hz

    this.currentIntervalMs = intervalMs;

    if (this.timerId === null) {
      this.playClick(pitch, 0.7);
      this.timerId = window.setInterval(() => {
        this.playClick(pitch, 0.7);
      }, this.currentIntervalMs);
    } else {
      // Re-adjust interval dynamically
      clearInterval(this.timerId);
      this.timerId = window.setInterval(() => {
        this.playClick(pitch, 0.7);
      }, this.currentIntervalMs);
    }
  }

  public stop() {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}

export const audioEngine = new RadarAudioEngine();
