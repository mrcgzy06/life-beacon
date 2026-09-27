import { DisasterSimulation, SurvivorEntity, RescuerProbe } from './simulation.js';
import { RadarRenderer } from './renderer.js';
import { audioEngine } from './audio.js';
import {
  DecodedBeacon,
  BloodGroupLabels,
  AgeGroupLabels,
  encodeLifeBeacon,
  PacketType,
} from '@lifebeacon/core';

// Initialize Simulation & Renderer
const canvas = document.getElementById('radarCanvas') as HTMLCanvasElement;
const graphCanvas = document.getElementById('graphCanvas') as HTMLCanvasElement;
const renderer = new RadarRenderer(canvas);
const sim = new DisasterSimulation();

let selectedSurvivorId: string | null = null;
let draggedProbe: RescuerProbe | null = null;

// Audio toggle state
let isAudioEnabled = true;
audioEngine.setMuted(!isAudioEnabled);

// Handle Window & Canvas Resizing
function resize() {
  const container = canvas.parentElement;
  if (!container) return;
  canvas.width = container.clientWidth;
  canvas.height = container.clientHeight;

  graphCanvas.width = graphCanvas.parentElement?.clientWidth || 340;
  graphCanvas.height = 50;
}

window.addEventListener('resize', resize);
resize();

// Probe Drag Interaction (Alpha, Beta, Gamma)
canvas.addEventListener('mousedown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const mouseX = e.clientX - rect.left;
  const mouseY = e.clientY - rect.top;

  const activeProbes = sim.multiProbeMode ? sim.probes : [sim.probes[0]];
  for (const probe of activeProbes) {
    if (Math.hypot(mouseX - probe.x, mouseY - probe.y) < 30) {
      draggedProbe = probe;
      break;
    }
  }
});

canvas.addEventListener('mousemove', (e) => {
  if (!draggedProbe) return;
  const rect = canvas.getBoundingClientRect();
  draggedProbe.x = Math.max(20, Math.min(canvas.width - 20, e.clientX - rect.left));
  draggedProbe.y = Math.max(20, Math.min(canvas.height - 20, e.clientY - rect.top));
});

window.addEventListener('mouseup', () => {
  draggedProbe = null;
});

// Touch support for tablets
canvas.addEventListener('touchstart', (e) => {
  if (e.touches.length === 0) return;
  const rect = canvas.getBoundingClientRect();
  const touchX = e.touches[0].clientX - rect.left;
  const touchY = e.touches[0].clientY - rect.top;

  const activeProbes = sim.multiProbeMode ? sim.probes : [sim.probes[0]];
  for (const probe of activeProbes) {
    if (Math.hypot(touchX - probe.x, touchY - probe.y) < 40) {
      draggedProbe = probe;
      e.preventDefault();
      break;
    }
  }
});

canvas.addEventListener('touchmove', (e) => {
  if (!draggedProbe || e.touches.length === 0) return;
  const rect = canvas.getBoundingClientRect();
  draggedProbe.x = Math.max(20, Math.min(canvas.width - 20, e.touches[0].clientX - rect.left));
  draggedProbe.y = Math.max(20, Math.min(canvas.height - 20, e.touches[0].clientY - rect.top));
  e.preventDefault();
});

window.addEventListener('touchend', () => {
  draggedProbe = null;
});

// UI Elements
const btnTriangulation = document.getElementById('btnTriangulation') as HTMLButtonElement;
const btnSimShock = document.getElementById('btnSimShock') as HTMLButtonElement;
const btnSimAcoustic = document.getElementById('btnSimAcoustic') as HTMLButtonElement;
const btnAudio = document.getElementById('btnAudioToggle') as HTMLButtonElement;
const btnResetScenario = document.getElementById('btnResetScenario') as HTMLButtonElement;
const btnSurvivorModal = document.getElementById('btnSurvivorModal') as HTMLButtonElement;
const btnCloseModal = document.getElementById('btnCloseModal') as HTMLButtonElement;
const phoneModal = document.getElementById('phoneModal') as HTMLElement;
const mockupHexDump = document.getElementById('mockupHexDump') as HTMLElement;
const survivorsList = document.getElementById('survivorsList') as HTMLElement;
const detectedCountBadge = document.getElementById('detectedCountBadge') as HTMLElement;
const labelRawRssi = document.getElementById('labelRawRssi') as HTMLElement;
const labelFilteredRssi = document.getElementById('labelFilteredRssi') as HTMLElement;
const triBanner = document.getElementById('triBanner') as HTMLElement;
const triCoords = document.getElementById('triCoords') as HTMLElement;
const triDepth = document.getElementById('triDepth') as HTMLElement;
const triError = document.getElementById('triError') as HTMLElement;
const hintTriangulation = document.getElementById('hintTriangulation') as HTMLElement;

// Toggle 3D Trilateration
btnTriangulation.addEventListener('click', () => {
  sim.multiProbeMode = !sim.multiProbeMode;
  if (sim.multiProbeMode) {
    btnTriangulation.classList.add('purple-active');
    btnTriangulation.innerHTML = '<span>📐</span> 3D Triangülasyon: AÇIK';
    triBanner.classList.add('active');
    hintTriangulation.style.display = 'block';
  } else {
    btnTriangulation.classList.remove('purple-active');
    btnTriangulation.innerHTML = '<span>📐</span> 3D Triangülasyon: KAPALI';
    triBanner.classList.remove('active');
    hintTriangulation.style.display = 'none';
  }
});

// Trigger Simulated Earthquake Shock
btnSimShock.addEventListener('click', () => {
  sim.triggerEarthquakeShock();
  btnSimShock.style.backgroundColor = '#DC2626';
  setTimeout(() => {
    btnSimShock.style.backgroundColor = '#1E293B';
  }, 400);
});

// Trigger Simulated Acoustic Tapping
btnSimAcoustic.addEventListener('click', () => {
  sim.triggerAcousticTapping();
  btnSimAcoustic.style.backgroundColor = '#0284C7';
  setTimeout(() => {
    btnSimAcoustic.style.backgroundColor = '#1E293B';
  }, 400);
});

// Toggle Audio
btnAudio.addEventListener('click', () => {
  isAudioEnabled = !isAudioEnabled;
  audioEngine.setMuted(!isAudioEnabled);
  if (isAudioEnabled) {
    btnAudio.classList.add('active');
    btnAudio.innerHTML = '<span>🔊</span> Sesli Geiger: AÇIK';
  } else {
    btnAudio.classList.remove('active');
    btnAudio.innerHTML = '<span>🔇</span> Sesli Geiger: KAPALI';
  }
});

// Reset Scenario
btnResetScenario.addEventListener('click', () => {
  sim.createDefaultScenario();
  selectedSurvivorId = null;
});

// Phone Mockup Modal
btnSurvivorModal.addEventListener('click', () => {
  phoneModal.classList.add('open');
  const sample = encodeLifeBeacon({
    version: 1,
    packetType: PacketType.EMERGENCY_CHIRP,
    uid: 0xDEADBEEF,
    isConscious: true,
    isTrapped: true,
    hasSevereBleeding: false,
    audioDistressDetected: true,
    companionCount: 1,
    bloodGroup: 1,
    ageGroup: 0,
    hasChronicCondition: true,
    batteryPercent: 88,
    isExternalPower: false,
    estimatedBatteryHours: 62,
    barometricDeltaMeters: -3.2,
    sequenceNumber: 120,
  });
  const hex = Array.from(sample).map(b => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
  mockupHexDump.textContent = hex;
});

btnCloseModal.addEventListener('click', () => {
  phoneModal.classList.remove('open');
});

// Draw Signal Graph (Raw vs Kalman)
function drawGraph(activeSurvivor: SurvivorEntity | null) {
  const gctx = graphCanvas.getContext('2d');
  if (!gctx) return;
  const gw = graphCanvas.width;
  const gh = graphCanvas.height;

  gctx.fillStyle = '#070B12';
  gctx.fillRect(0, 0, gw, gh);

  if (!activeSurvivor || activeSurvivor.historyRawRssi.length < 2) {
    gctx.fillStyle = '#475569';
    gctx.font = '10px monospace';
    gctx.textAlign = 'center';
    gctx.fillText('Sinyal bekleniyor...', gw / 2, gh / 2 + 3);
    labelRawRssi.textContent = 'Ham: - dBm';
    labelFilteredRssi.textContent = 'Kalman: - dBm';
    return;
  }

  const rawHistory = activeSurvivor.historyRawRssi;
  const filteredHistory = activeSurvivor.historyFilteredRssi;
  const lastRaw = rawHistory[rawHistory.length - 1];
  const lastFiltered = filteredHistory[filteredHistory.length - 1];

  labelRawRssi.textContent = `Ham: ${lastRaw.toFixed(0)} dBm`;
  labelFilteredRssi.textContent = `Kalman: ${lastFiltered.toFixed(1)} dBm`;

  const mapY = (rssi: number) => {
    const clamped = Math.max(-100, Math.min(-40, rssi));
    return gh - ((clamped - (-100)) / 60) * gh;
  };

  const step = gw / (rawHistory.length - 1);

  // Raw line (Red dashed)
  gctx.beginPath();
  gctx.strokeStyle = '#F87171';
  gctx.lineWidth = 1;
  gctx.setLineDash([2, 2]);
  for (let i = 0; i < rawHistory.length; i++) {
    const x = i * step;
    const y = mapY(rawHistory[i]);
    if (i === 0) gctx.moveTo(x, y);
    else gctx.lineTo(x, y);
  }
  gctx.stroke();
  gctx.setLineDash([]);

  // Kalman line (Cyan solid)
  gctx.beginPath();
  gctx.strokeStyle = '#38BDF8';
  gctx.lineWidth = 2;
  for (let i = 0; i < filteredHistory.length; i++) {
    const x = i * step;
    const y = mapY(filteredHistory[i]);
    if (i === 0) gctx.moveTo(x, y);
    else gctx.lineTo(x, y);
  }
  gctx.stroke();
}

// Update Triage Cards in Sidebar
function updateSidebarUI(detected: DecodedBeacon[]) {
  detectedCountBadge.textContent = `${detected.length} Kazazede`;

  if (detected.length === 0) {
    survivorsList.innerHTML = `
      <div style="text-align: center; color: #64748B; padding: 30px 10px; font-size: 11px;">
        <div style="font-size: 28px; margin-bottom: 6px;">📡</div>
        Menzilde LifeBeacon sinyali bulunamadı.<br>
        Radar problarını enkaz üzerine yerleştirin.
      </div>
    `;
    return;
  }

  survivorsList.innerHTML = detected.map(s => {
    const priorityClass = s.triage.priority.toLowerCase();
    const isSelected = selectedSurvivorId === 'srv-' + s.uid.toString(16);
    const batClass = s.batteryPercent <= 20 ? 'low' : (s.batteryPercent <= 50 ? 'medium' : '');

    return `
      <div class="survivor-card ${priorityClass} ${isSelected ? 'selected' : ''}" data-id="srv-${s.uid.toString(16)}">
        <div class="card-header">
          <span class="priority-tag ${priorityClass}">${s.triage.priority} (${s.triage.urgencyScore} PUAN)</span>
          <span class="dist-badge">~${s.estimatedDistanceMeters?.toFixed(1)}m</span>
        </div>

        <div class="vitals-grid">
          <div class="vital-item">
            <span>Kan:</span>
            <span style="color: #F87171;">${BloodGroupLabels[s.bloodGroup]}</span>
          </div>
          <div class="vital-item">
            <span>Yaş:</span>
            <span>${AgeGroupLabels[s.ageGroup]}</span>
          </div>
          <div class="vital-item">
            <span>Sinyal:</span>
            <span>${s.filteredRssi} dBm</span>
          </div>
          <div class="vital-item">
            <span>Derinlik:</span>
            <span>${s.barometricDeltaMeters ? s.barometricDeltaMeters.toFixed(1) + 'm' : 'Bilinmiyor'}</span>
          </div>
        </div>

        <div class="flags-container">
          ${s.triage.flagsSummary.map(flag => `<span class="flag-chip">${flag}</span>`).join('')}
          ${s.audioDistressDetected ? '<span class="flag-chip blue">🔊 TAŞA VURMA AKTİF</span>' : ''}
        </div>

        <div style="display: flex; justify-content: space-between; font-size: 9px; color: #94A3B8; margin-bottom: 2px;">
          <span>Batarya: %${s.batteryPercent}</span>
          <span>Tahmini: ~${s.estimatedBatteryHours} saat</span>
        </div>
        <div class="battery-bar-container">
          <div class="battery-bar ${batClass}" style="width: ${s.batteryPercent}%;"></div>
        </div>

        <div style="font-size: 10px; color: #CBD5E1; line-height: 1.3; margin-top: 4px; background: rgba(0,0,0,0.3); padding: 4px 6px; border-radius: 4px;">
          👉 <b>Müdahale:</b> ${s.triage.recommendedAction}
        </div>

        <div class="card-footer">
          <span>UID: 0x${s.uid.toString(16).toUpperCase()}</span>
          <span>Seq: #${s.sequenceNumber}</span>
        </div>
      </div>
    `;
  }).join('');

  const cards = survivorsList.querySelectorAll('.survivor-card');
  cards.forEach(card => {
    card.addEventListener('click', () => {
      const id = card.getAttribute('data-id');
      selectedSurvivorId = selectedSurvivorId === id ? null : id;
    });
  });
}

// Main Animation & Simulation Loop
function loop() {
  const { detected, trilateration } = sim.scanCurrentEnvironment(selectedSurvivorId);

  // Find strongest signal for Geiger audio
  let strongestRssi: number | null = null;
  let activeSurvivorForGraph: SurvivorEntity | null = null;

  if (detected.length > 0) {
    strongestRssi = detected[0].filteredRssi || null;
    const targetUid = detected[0].uid;
    activeSurvivorForGraph = sim.survivors.find(s => s.payload.uid === targetUid) || null;
  }

  // Update audio clicks
  audioEngine.updateProximitySignal(strongestRssi);

  // Render canvas
  renderer.render(sim, selectedSurvivorId);

  // Render signal graph
  drawGraph(activeSurvivorForGraph);

  // Update 3D Trilateration Telemetry Banner
  if (sim.multiProbeMode && trilateration) {
    triCoords.textContent = `${trilateration.x.toFixed(1)}m, ${trilateration.y.toFixed(1)}m`;
    triDepth.textContent = `-${trilateration.depthMeters.toFixed(1)}m`;
    triError.textContent = `±${trilateration.residualErrorMeters.toFixed(2)}m`;
  }

  // Update sidebar list (throttled)
  if (Math.random() < 0.05) {
    updateSidebarUI(detected);
  }

  requestAnimationFrame(loop);
}

updateSidebarUI(sim.scanCurrentEnvironment().detected);
requestAnimationFrame(loop);
