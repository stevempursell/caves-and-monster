// Shared procedural key art (icon, launch screen, marketing images). Plain script: defines globals.
// Procedural key art for the app icon and launch screen. Same visual language as the in-game renderer:
// chunky ink outlines, one ring of rock per stratum, a warm light at the bottom.
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function rim(c, S) {
  c.save(); c.strokeStyle = 'rgba(200,138,255,0.18)'; c.lineWidth = S * 0.004; c.lineJoin = 'round'; c.stroke(); c.restore();
}
function cave(c, S, seed) {
  const R = rng(seed);
  // deep background
  const g = c.createRadialGradient(S * 0.5, S * 0.62, S * 0.05, S * 0.5, S * 0.6, S * 0.75);
  g.addColorStop(0, '#2a1f4a'); g.addColorStop(0.55, '#140f26'); g.addColorStop(1, '#07060c');
  c.fillStyle = g; c.fillRect(0, 0, S, S);
  // strata bands (back to front)
  const bands = [['#1b1533', 0.18], ['#221a3d', 0.30], ['#2b1f45', 0.80], ['#1a1430', 0.90]];
  // ceiling with stalactites
  c.fillStyle = '#100c1d';
  c.beginPath(); c.moveTo(0, 0); c.lineTo(S, 0);
  let x = S;
  c.lineTo(S, S * 0.14);
  while (x > 0) {
    const w = S * (0.04 + R() * 0.06);
    const d = S * (0.10 + R() * 0.16);
    c.lineTo(x - w * 0.5, S * 0.10 + d * (0.5 + R() * 0.5));
    c.lineTo(x - w, S * (0.09 + R() * 0.05));
    x -= w;
  }
  c.lineTo(0, S * 0.12); c.closePath(); c.fill(); rim(c, S);
  // floor with stalagmites / ledges
  c.fillStyle = '#100c1d';
  c.beginPath(); c.moveTo(0, S); c.lineTo(0, S * 0.86);
  x = 0;
  while (x < S) {
    const w = S * (0.05 + R() * 0.07);
    const h = S * (0.04 + R() * 0.12) * (Math.abs(x - S / 2) > S * 0.2 ? 1 : 0.35);
    c.lineTo(x + w * 0.5, S * 0.88 - h);
    c.lineTo(x + w, S * (0.87 + R() * 0.03));
    x += w;
  }
  c.lineTo(S, S); c.closePath(); c.fill(); rim(c, S);
  // crystals glinting in the walls
  for (let i = 0; i < 14; i++) {
    const cx = R() * S, cy = R() < 0.5 ? S * (0.08 + R() * 0.12) : S * (0.84 + R() * 0.1);
    const r = S * (0.006 + R() * 0.012);
    c.fillStyle = R() < 0.6 ? 'rgba(61,245,255,0.55)' : 'rgba(200,138,255,0.5)';
    c.beginPath(); c.moveTo(cx, cy - r * 2); c.lineTo(cx + r, cy); c.lineTo(cx, cy + r * 2); c.lineTo(cx - r, cy); c.closePath(); c.fill();
  }
}

// Looking straight down the borehole: one ring of rock per stratum, and something lit at the bottom.
// `bottom`: 'crystal' (icon, launch screen) or 'abyss' (nothing but dark, for the marketing art).
function shaft(c, S, cx, cy, scale, seed, bottom = 'crystal') {
  const R = rng(seed);
  const rings = [
    ['#3a2a1c', '#ff8a3d'], // the Burrows
    ['#1f3a22', '#8dff6a'], // the Commons
    ['#3d1a14', '#ff5a3d'], // the Ministry
    ['#241f4a', '#c88aff'], // the Choir
    ['#2a1220', '#ff6ad5'], // the Core
  ];
  const N = rings.length;
  for (let k = 0; k < N; k++) {
    const r = S * (0.47 - k * 0.078) * scale;
    const pts = [];
    const M = 22;
    const ph = R() * 6.28;
    for (let i = 0; i < M; i++) {
      const a = (i / M) * Math.PI * 2;
      const wob = 1 + 0.06 * Math.sin(a * 3 + ph) + 0.045 * Math.sin(a * 7 - ph * 2) + (R() - 0.5) * 0.05;
      pts.push([cx + Math.cos(a) * r * wob, cy + Math.sin(a) * r * wob]);
    }
    const path = () => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
    path();
    const g = c.createRadialGradient(cx, cy, r * 0.55, cx, cy, r * 1.05);
    g.addColorStop(0, '#07060c'); g.addColorStop(1, rings[k][0]);
    c.fillStyle = g; c.fill();
    c.lineJoin = 'round';
    c.lineWidth = S * 0.02 * scale; c.strokeStyle = '#0a0710'; c.stroke();
    // lit lip of the ledge, brighter toward the lamp side
    c.save(); path(); c.clip();
    c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y + S * 0.012 * scale) : c.moveTo(x, y + S * 0.012 * scale))); c.closePath();
    c.lineWidth = S * 0.012 * scale; c.strokeStyle = rings[k][1]; c.globalAlpha = 0.55 + k * 0.08; c.stroke();
    c.restore();
  }
  if (bottom === 'abyss') {
    const r = S * 0.158 * scale;
    const g = c.createRadialGradient(cx, cy, r * 0.45, cx, cy, r * 1.9);
    g.addColorStop(0, 'rgba(3,2,7,1)'); g.addColorStop(0.45, 'rgba(3,2,7,0.8)'); g.addColorStop(1, 'rgba(3,2,7,0)');
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r * 1.9, 0, Math.PI * 2); c.fill();
    return;
  }
  // the bottom: warm light, and one cyan crystal that should not be there
  const br = S * 0.11 * scale;
  const wg = c.createRadialGradient(cx, cy, 0, cx, cy, br * 2.6);
  wg.addColorStop(0, 'rgba(255,225,150,0.95)'); wg.addColorStop(0.35, 'rgba(255,170,70,0.55)'); wg.addColorStop(1, 'rgba(255,138,61,0)');
  c.fillStyle = wg; c.beginPath(); c.arc(cx, cy, br * 2.6, 0, Math.PI * 2); c.fill();
  const r = S * 0.058 * scale;
  c.beginPath();
  c.moveTo(cx, cy - r * 1.5); c.lineTo(cx + r, cy); c.lineTo(cx, cy + r * 1.5); c.lineTo(cx - r, cy); c.closePath();
  c.fillStyle = '#3df5ff'; c.fill();
  c.lineWidth = S * 0.02 * scale; c.strokeStyle = '#0a0710'; c.lineJoin = 'round'; c.stroke();
  c.beginPath(); c.moveTo(cx, cy - r * 1.5); c.lineTo(cx, cy + r * 1.5); c.moveTo(cx - r, cy); c.lineTo(cx + r, cy);
  c.lineWidth = S * 0.007 * scale; c.strokeStyle = 'rgba(10,7,16,0.45)'; c.stroke();
  c.beginPath(); c.moveTo(cx - r * 0.5, cy - r * 0.3); c.lineTo(cx - r * 0.12, cy - r * 0.95);
  c.lineWidth = S * 0.012 * scale; c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineCap = 'round'; c.stroke();
}

function backdrop(c, S) {
  const g = c.createRadialGradient(S * 0.5, S * 0.5, S * 0.05, S * 0.5, S * 0.5, S * 0.75);
  g.addColorStop(0, '#1c1430'); g.addColorStop(0.6, '#0f0b1c'); g.addColorStop(1, '#07060c');
  c.fillStyle = g; c.fillRect(0, 0, S, S);
}

