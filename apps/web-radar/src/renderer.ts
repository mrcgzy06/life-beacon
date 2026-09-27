import { DisasterSimulation, SurvivorEntity, DebrisObstacle, RescuerProbe } from './simulation.js';
import { BloodGroupLabels } from '@lifebeacon/core';

export class RadarRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private animFrame: number = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D context not available');
    this.ctx = context;
  }

  public resize(width: number, height: number) {
    this.canvas.width = width;
    this.canvas.height = height;
  }

  public render(sim: DisasterSimulation, selectedSurvivorId: string | null = null) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.animFrame++;

    // 1. Background
    ctx.fillStyle = '#090D16';
    ctx.fillRect(0, 0, w, h);

    // 2. Coordinate Grid
    ctx.strokeStyle = '#151F32';
    ctx.lineWidth = 1;
    const gridSize = sim.pixelsPerMeter * 5; // 5m grid
    for (let x = 0; x < w; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // 3. Debris & Concrete Obstacles
    for (const obs of sim.obstacles) {
      this.drawObstacle(obs);
    }

    // 4. Draw Rescuer Probes
    const activeProbes = sim.multiProbeMode ? sim.probes : [sim.probes[0]];
    for (const probe of activeProbes) {
      this.drawProbe(probe, sim);
    }

    // 5. Draw 3D Trilateration Intersecting Spheres & Solution
    if (sim.multiProbeMode && sim.lastTrilaterationResult) {
      this.drawTrilaterationSolution(sim);
    }

    // 6. Draw Survivors
    for (const survivor of sim.survivors) {
      this.drawSurvivor(survivor, sim, survivor.id === selectedSurvivorId);
    }
  }

  private drawObstacle(obs: DebrisObstacle) {
    const ctx = this.ctx;
    if (obs.material === 'concrete') {
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#475569';
    } else if (obs.material === 'brick') {
      ctx.fillStyle = '#431407';
      ctx.strokeStyle = '#78350F';
    } else {
      ctx.fillStyle = '#292524';
      ctx.strokeStyle = '#57534E';
    }

    ctx.lineWidth = 2;
    ctx.fillRect(obs.x, obs.y, obs.width, obs.height);
    ctx.strokeRect(obs.x, obs.y, obs.width, obs.height);

    // Concrete hatch
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let d = -obs.height; d < obs.width; d += 16) {
      ctx.beginPath();
      ctx.moveTo(Math.max(obs.x, obs.x + d), obs.y);
      ctx.lineTo(Math.min(obs.x + obs.width, obs.x + d + obs.height), obs.y + obs.height);
      ctx.stroke();
    }

    ctx.fillStyle = '#94A3B8';
    ctx.font = '9px monospace';
    ctx.fillText(`${obs.material.toUpperCase()} (-${obs.dbLoss}dB)`, obs.x + 4, obs.y + 12);
  }

  private drawProbe(probe: RescuerProbe, sim: DisasterSimulation) {
    const ctx = this.ctx;
    const px = probe.x;
    const py = probe.y;
    const scanRadiusPx = probe.scanRadiusMeters * sim.pixelsPerMeter;

    // Scan boundary
    ctx.beginPath();
    ctx.arc(px, py, scanRadiusPx, 0, Math.PI * 2);
    ctx.strokeStyle = probe.color + '40';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Range rings
    const rings = [3, 8];
    ctx.strokeStyle = probe.color + '20';
    for (const r of rings) {
      ctx.beginPath();
      ctx.arc(px, py, r * sim.pixelsPerMeter, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Probe icon
    ctx.beginPath();
    ctx.arc(px, py, 12, 0, Math.PI * 2);
    ctx.fillStyle = probe.color;
    ctx.shadowColor = probe.color;
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Crosshairs
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px - 14, py);
    ctx.lineTo(px + 14, py);
    ctx.moveTo(px, py - 14);
    ctx.lineTo(px, py + 14);
    ctx.stroke();

    // Label
    ctx.fillStyle = probe.color;
    ctx.font = 'bold 11px Inter, sans-serif';
    ctx.fillText(probe.label, px - 35, py - 18);
  }

  private drawTrilaterationSolution(sim: DisasterSimulation) {
    const ctx = this.ctx;
    const res = sim.lastTrilaterationResult;
    if (!res) return;

    const targetPxX = res.x * sim.pixelsPerMeter;
    const targetPxY = res.y * sim.pixelsPerMeter;

    // Intersecting Ray lines from all 3 probes to computed solution
    for (const p of sim.probes) {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(targetPxX, targetPxY);
      ctx.strokeStyle = p.color + '80';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([2, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 3D Depth Isometric projection shadow
    const depthOffsetPx = res.depthMeters * sim.pixelsPerMeter * 0.75;
    ctx.beginPath();
    ctx.moveTo(targetPxX, targetPxY);
    ctx.lineTo(targetPxX, targetPxY + depthOffsetPx);
    ctx.strokeStyle = '#22C55E';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Vertical Depth ruler markings
    ctx.fillStyle = '#22C55E';
    ctx.beginPath();
    ctx.arc(targetPxX, targetPxY + depthOffsetPx, 4, 0, Math.PI * 2);
    ctx.fill();

    // High-Tech Reticle on computed survivor target
    const reticleRadius = 22 + Math.sin(this.animFrame * 0.1) * 3;
    ctx.beginPath();
    ctx.arc(targetPxX, targetPxY, reticleRadius, 0, Math.PI * 2);
    ctx.strokeStyle = '#22C55E';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#22C55E';
    ctx.shadowBlur = 15;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Coordinates HUD tag
    ctx.fillStyle = '#064E3B';
    ctx.strokeStyle = '#22C55E';
    ctx.lineWidth = 1;
    ctx.fillRect(targetPxX + 28, targetPxY - 24, 180, 48);
    ctx.strokeRect(targetPxX + 28, targetPxY - 24, 180, 48);

    ctx.fillStyle = '#A7F3D0';
    ctx.font = 'bold 10px JetBrains Mono, monospace';
    ctx.fillText(`🎯 3D TRİANGÜLASYON KİLİDİ`, targetPxX + 34, targetPxY - 10);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`X: ${res.x.toFixed(1)}m  Y: ${res.y.toFixed(1)}m`, targetPxX + 34, targetPxY + 4);
    ctx.fillText(`DERİNLİK (Z): -${res.depthMeters.toFixed(1)}m (±${res.residualErrorMeters}m)`, targetPxX + 34, targetPxY + 18);
  }

  private drawSurvivor(s: SurvivorEntity, sim: DisasterSimulation, isSelected: boolean) {
    const ctx = this.ctx;
    const now = Date.now();
    const timeSinceChirp = (now - s.lastChirpTime) % s.chirpIntervalMs;
    const chirpProgress = timeSinceChirp / s.chirpIntervalMs;

    let color = '#22C55E';
    if (!s.payload.isConscious || s.payload.hasSevereBleeding) {
      color = '#EF4444';
    } else if (s.payload.isTrapped) {
      color = '#F59E0B';
    }

    // BLE chirp waves
    const maxWaveRadius = 45;
    const waveRadius = 10 + chirpProgress * maxWaveRadius;
    const waveAlpha = Math.max(0, 1 - chirpProgress);

    ctx.beginPath();
    ctx.arc(s.x, s.y, waveRadius, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.globalAlpha = waveAlpha * 0.7;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = 1.0;

    // Survivor core node
    ctx.beginPath();
    ctx.arc(s.x, s.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = isSelected ? '#FFFFFF' : '#0F172A';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Text Badge
    const label = `${BloodGroupLabels[s.payload.bloodGroup]} | %${s.payload.batteryPercent}`;
    ctx.font = 'bold 11px Inter, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(label, s.x + 14, s.y - 4);

    // Acoustic distress indicator if active
    if (s.payload.audioDistressDetected) {
      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 10px JetBrains Mono, monospace';
      ctx.fillText('🔊 TAŞA VURMA SESİ AKTİF!', s.x + 14, s.y + 10);
    } else {
      ctx.font = '10px Inter, sans-serif';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(`${s.depthZ.toFixed(1)}m Derinlik`, s.x + 14, s.y + 10);
    }
  }
}
