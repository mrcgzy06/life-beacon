/**
 * LifeBeacon Zero-Latency Local Mesh Relay Server
 * Facilitates real-time P2P beacon chirps between iOS, Android, and Web Radar.
 * Supports both WebSocket streaming and HTTP POST /chirp with buffer retention.
 */

const WebSocket = require('ws');
const http = require('http');

const PORT = 8082;
let wss = null;
const recentChirps = new Map(); // Keep latest chirp per UID (cleared after 10s)

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  // HTTP POST /chirp (Guaranteed delivery even if WebSocket is connecting)
  if (req.method === 'POST' && req.url === '/chirp') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const msg = JSON.parse(body);
        broadcastChirp(msg);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, receivers: wss ? wss.clients.size : 0 }));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // HTTP GET /recent (Instant fetch of all currently active survivor beacons)
  if (req.method === 'GET' && req.url === '/recent') {
    const list = Array.from(recentChirps.values());
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ chirps: list }));
    return;
  }

  // Health check
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', clients: wss ? wss.clients.size : 0, activeSurvivors: recentChirps.size }));
    return;
  }

  res.writeHead(404);
  res.end();
});

wss = new WebSocket.Server({ server });

function broadcastChirp(msg, senderWs = null) {
  if (!msg || msg.type !== 'CHIRP' || !Array.isArray(msg.packet)) return;

  // Cache in recent chirps
  if (msg.uid) {
    recentChirps.set(msg.uid, { ...msg, receivedAt: Date.now() });
  }

  let count = 0;
  for (const client of wss.clients) {
    if (client !== senderWs && client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(msg));
      count++;
    }
  }
  console.log(`[LifeBeacon Relay] 📡 Chirp iletildi -> ${count} Radar alıcısına ulaştı (UID: 0x${(msg.uid || 0).toString(16)})`);
}

// Clean up expired chirps from cache (> 10s without chirp)
setInterval(() => {
  const now = Date.now();
  for (const [uid, item] of recentChirps.entries()) {
    if (now - item.receivedAt > 10000) {
      recentChirps.delete(uid);
    }
  }
}, 3000);

wss.on('connection', (ws, req) => {
  const remoteIp = req.socket.remoteAddress;
  console.log(`[LifeBeacon Relay] Yeni Cihaz Baglandi: ${remoteIp} (Toplam Bagli: ${wss.clients.size})`);

  // Immediately send all currently active survivor beacons to the newly connected radar
  for (const item of recentChirps.values()) {
    ws.send(JSON.stringify(item));
  }

  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data.toString());
      broadcastChirp(msg, ws);
    } catch (err) {
      console.error('[LifeBeacon Relay] Paket cozumleme hatasi:', err.message);
    }
  });

  ws.on('close', () => {
    console.log(`[LifeBeacon Relay] Cihaz ayrildi. (Kalan: ${wss.clients.size})`);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`========================================================`);
  console.log(`  LifeBeacon Yerel Mesh Relay Sunucusu Hazir!`);
  console.log(`  Port: ${PORT} (ws://0.0.0.0:${PORT} & http://0.0.0.0:${PORT})`);
  console.log(`  iOS, Android ve Web Radar arasi canli iletisim aktif.`);
  console.log(`========================================================`);
});
