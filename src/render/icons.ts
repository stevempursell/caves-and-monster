// Procedural vector icons in one consistent style: chunky dark outline, two-tone fills, glowing accents.
// Drawn in a 100×100 box centred on (0,0) → (-50..50).

type C = CanvasRenderingContext2D;

const INK = '#0a0710';
const SIG = '#3df5ff';
const WARM = '#ffc35a';

function rr(c: C, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
function fillStroke(c: C, fill: string, lw = 6) {
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = lw;
  c.strokeStyle = INK;
  c.stroke();
}
function circle(c: C, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
}
function line(c: C, pts: number[], lw: number, color = INK) {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.lineWidth = lw;
  c.strokeStyle = color;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.stroke();
}
function arcs(c: C, x: number, y: number, n: number, r0: number, gap: number, color = SIG, lw = 6, spread = 0.75) {
  for (let i = 0; i < n; i++) {
    c.beginPath();
    c.arc(x, y, r0 + i * gap, -Math.PI / 2 - spread, -Math.PI / 2 + spread);
    c.lineWidth = lw;
    c.strokeStyle = color;
    c.lineCap = 'round';
    c.stroke();
  }
}

export interface IconOpts {
  lit?: boolean; // subscriber windows lit
  dim?: boolean;
  accent?: string;
}

const PART_DRAW: Record<string, (c: C, o: IconOpts) => void> = {
  router: (c) => {
    line(c, [-22, -6, -30, -38], 7);
    line(c, [22, -6, 30, -38], 7);
    rr(c, -38, -8, 76, 34, 9); fillStroke(c, '#d9d2c3');
    for (const x of [-20, -6, 8]) { circle(c, x, 9, 4.5); c.fillStyle = SIG; c.fill(); }
    circle(c, 24, 9, 4.5); c.fillStyle = '#7dff7a'; c.fill();
    arcs(c, 0, -14, 2, 14, 11, SIG, 5);
  },
  antenna: (c) => {
    line(c, [0, 40, 0, -40], 8);
    line(c, [-18, -16, 18, -16], 7);
    line(c, [-12, 6, 12, 6], 7);
    line(c, [-24, 40, 0, 10, 24, 40], 7);
    circle(c, 0, -42, 7); fillStroke(c, '#ff5a5a', 4);
    arcs(c, 0, -42, 2, 14, 11, SIG, 5);
  },
  hotspot: (c) => {
    rr(c, -20, -34, 40, 70, 9); fillStroke(c, '#2c2f45');
    rr(c, -13, -24, 26, 44, 4); c.fillStyle = '#1c5f73'; c.fill();
    arcs(c, 0, 8, 3, 6, 7, SIG, 4, 0.8);
    rr(c, -12, 26, 9, 5, 2); c.fillStyle = '#ff5a5a'; c.fill();
  },
  drill: (c) => {
    c.beginPath(); c.moveTo(-10, -40); c.lineTo(10, -40); c.lineTo(10, 6); c.lineTo(0, 42); c.lineTo(-10, 6); c.closePath(); fillStroke(c, '#c9cfd8');
    for (const y of [-28, -14, 0]) line(c, [-10, y + 8, 10, y], 4);
    rr(c, -22, -48, 44, 14, 5); fillStroke(c, '#ffb03d');
  },
  booster: (c) => {
    circle(c, 0, 0, 36); fillStroke(c, '#3a3550');
    c.save();
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2);
      c.beginPath(); c.ellipse(0, -16, 9, 18, 0.5, 0, Math.PI * 2); c.fillStyle = SIG; c.fill();
    }
    c.restore();
    circle(c, 0, 0, 7); fillStroke(c, '#ffffff', 4);
  },
  spore: (c) => {
    rr(c, -9, -4, 18, 40, 7); fillStroke(c, '#f2e6cf');
    c.beginPath(); c.ellipse(0, -8, 36, 22, 0, Math.PI, 0); c.closePath(); fillStroke(c, '#b6ff5c');
    for (const [x, y] of [[-16, -16], [6, -20], [18, -12]]) { circle(c, x, y, 4); c.fillStyle = '#f7ffe6'; c.fill(); }
    arcs(c, 0, -30, 2, 10, 9, '#5cffc8', 5);
  },
  mesh: (c) => {
    const pts = [[0, -30], [-30, 22], [30, 22]];
    line(c, [0, -30, -30, 22, 30, 22, 0, -30], 6, SIG);
    for (const [x, y] of pts) { circle(c, x, y, 12); fillStroke(c, '#d9d2c3', 5); circle(c, x, y, 4); c.fillStyle = SIG; c.fill(); }
  },
  tuner: (c) => {
    c.beginPath(); c.moveTo(0, -44); c.lineTo(18, -10); c.lineTo(10, 30); c.lineTo(-10, 30); c.lineTo(-18, -10); c.closePath(); fillStroke(c, '#c88aff');
    c.beginPath(); c.moveTo(0, -44); c.lineTo(4, -8); c.lineTo(0, 30); c.lineWidth = 3; c.strokeStyle = '#f3e1ff'; c.stroke();
    rr(c, -22, 28, 44, 14, 4); fillStroke(c, '#3d3149');
  },
  kiosk: (c) => {
    rr(c, -28, -40, 56, 82, 8); fillStroke(c, '#ff8a3d');
    rr(c, -20, -32, 40, 32, 4); c.fillStyle = '#1b1020'; c.fill();
    c.fillStyle = '#ffe27a'; c.font = 'bold 20px Rubik, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('AD', 0, -15);
    rr(c, -16, 10, 32, 6, 3); c.fillStyle = '#1b1020'; c.fill();
  },
  billboard: (c) => {
    line(c, [-18, 10, -18, 44], 7); line(c, [18, 10, 18, 44], 7);
    rr(c, -42, -36, 84, 50, 6); fillStroke(c, '#ffe27a');
    line(c, [-30, -20, 30, -20], 5, '#d2463c'); line(c, [-30, -6, 14, -6], 5, '#1b1020');
  },
  dish: (c) => {
    line(c, [0, 10, -18, 44], 7); line(c, [0, 10, 18, 44], 7);
    c.beginPath(); c.ellipse(-4, -8, 36, 26, -0.6, 0.3, Math.PI + 0.3); c.closePath(); fillStroke(c, '#d9d2c3');
    line(c, [-4, -8, 22, -32], 5); circle(c, 24, -34, 6); fillStroke(c, '#ff5a5a', 4);
    arcs(c, 24, -34, 1, 14, 10, SIG, 5);
  },
  tower: (c) => {
    line(c, [-26, 44, 0, -40, 26, 44], 8);
    line(c, [-17, 16, 17, 16], 5); line(c, [-10, -6, 10, -6], 5); line(c, [-21, 30, 10, -6], 4); line(c, [21, 30, -10, -6], 4);
    circle(c, 0, -42, 7); fillStroke(c, '#ff5a5a', 4);
    arcs(c, 0, -42, 3, 12, 9, SIG, 5);
  },
  firewall: (c) => {
    rr(c, -38, -6, 76, 46, 4); fillStroke(c, '#c2553a');
    line(c, [-38, 10, 38, 10], 4); line(c, [-38, 25, 38, 25], 4); line(c, [-12, -6, -12, 10], 4); line(c, [14, 10, 14, 25], 4); line(c, [-24, 25, -24, 40], 4);
    c.beginPath(); c.moveTo(-14, -6); c.quadraticCurveTo(-22, -26, -6, -40); c.quadraticCurveTo(-4, -26, 4, -30); c.quadraticCurveTo(18, -18, 12, -6); c.closePath(); fillStroke(c, '#ffb03d', 4);
  },
  tap: (c) => {
    rr(c, -10, -10, 20, 52, 4); fillStroke(c, '#8a92a6');
    line(c, [-26, -24, 26, -24], 9); circle(c, 0, -24, 9); fillStroke(c, '#ff5a3d', 4);
    c.beginPath(); c.moveTo(-6, 46); c.quadraticCurveTo(0, 30, 6, 46); c.fillStyle = '#ff9a4a'; c.fill();
  },
  coffee: (c) => {
    rr(c, -26, -8, 44, 46, 8); fillStroke(c, '#f2e6cf');
    c.beginPath(); c.arc(22, 12, 12, -Math.PI / 2, Math.PI / 2); c.lineWidth = 7; c.strokeStyle = INK; c.stroke();
    rr(c, -20, -2, 32, 10, 3); c.fillStyle = '#6b3b22'; c.fill();
    for (const x of [-14, -2, 10]) line(c, [x, -16, x + 4, -26, x, -36], 4, '#d9d2c3');
  },
  overclock: (c) => {
    circle(c, 0, 0, 34); fillStroke(c, '#3a3550');
    c.beginPath(); c.moveTo(6, -30); c.lineTo(-16, 4); c.lineTo(0, 4); c.lineTo(-6, 30); c.lineTo(16, -6); c.lineTo(0, -6); c.closePath(); fillStroke(c, '#ffe27a', 4);
  },
  powerbank: (c) => {
    rr(c, -24, -32, 48, 70, 8); fillStroke(c, '#2c2f45');
    rr(c, -10, -42, 20, 10, 3); fillStroke(c, '#2c2f45', 4);
    for (let i = 0; i < 3; i++) { rr(c, -15, 18 - i * 17, 30, 12, 3); c.fillStyle = '#7dff7a'; c.fill(); }
  },
  drone: (c) => {
    line(c, [-30, -18, 30, 18], 6); line(c, [30, -18, -30, 18], 6);
    for (const [x, y] of [[-30, -18], [30, -18], [-30, 18], [30, 18]]) { c.beginPath(); c.ellipse(x, y, 16, 5, 0, 0, Math.PI * 2); fillStroke(c, '#d9d2c3', 4); }
    rr(c, -14, -10, 28, 20, 6); fillStroke(c, '#ff8a3d');
    circle(c, 0, 0, 4); c.fillStyle = SIG; c.fill();
  },
  sniffer: (c) => {
    circle(c, -6, -6, 24); fillStroke(c, '#1c5f73');
    line(c, [12, 12, 34, 34], 10);
    for (const [x, y] of [[-14, -10], [-2, -14], [-6, 2]]) { rr(c, x - 4, y - 4, 8, 8, 2); c.fillStyle = SIG; c.fill(); }
  },
  amp: (c) => {
    rr(c, -32, -36, 64, 76, 8); fillStroke(c, '#3d3149');
    circle(c, 0, 6, 20); fillStroke(c, '#c88aff', 5);
    circle(c, 0, 6, 7); c.fillStyle = '#f3e1ff'; c.fill();
    circle(c, 0, -24, 5); c.fillStyle = '#c88aff'; c.fill();
  },
  cache: (c) => {
    for (const y of [18, 0, -18]) { c.beginPath(); c.ellipse(0, y, 30, 10, 0, 0, Math.PI * 2); fillStroke(c, y === -18 ? '#8ab4ff' : '#4a5a9a', 5); }
    line(c, [-30, -18, -30, 18], 5); line(c, [30, -18, 30, 18], 5);
  },
};

const SUB_DRAW: Record<string, (c: C, o: IconOpts) => void> = {
  burrow: (c, o) => {
    c.beginPath(); c.arc(0, 18, 38, Math.PI, 0); c.closePath(); fillStroke(c, '#7a5a48');
    c.beginPath(); c.arc(0, 18, 14, Math.PI, 0); c.closePath(); fillStroke(c, '#3b2a22', 4);
    circle(c, -22, 2, 7); fillStroke(c, o.lit ? WARM : '#2a2233', 4);
    circle(c, 22, 2, 7); fillStroke(c, o.lit ? WARM : '#2a2233', 4);
  },
  farm: (c, o) => {
    for (const [x, s] of [[-22, 0.8], [0, 1.1], [22, 0.85]] as [number, number][]) {
      rr(c, x - 5 * s, 0, 10 * s, 30 * s, 4); fillStroke(c, '#f2e6cf', 4);
      c.beginPath(); c.ellipse(x, 2, 18 * s, 14 * s, 0, Math.PI, 0); c.closePath(); fillStroke(c, o.lit ? '#ff7ad9' : '#7a4a6a', 4);
    }
    line(c, [-40, 34, 40, 34], 5);
  },
  cafe: (c, o) => {
    rr(c, -34, -6, 68, 44, 6); fillStroke(c, '#5a3a2a');
    c.beginPath(); c.moveTo(-40, -4); c.lineTo(-30, -24); c.lineTo(30, -24); c.lineTo(40, -4); c.closePath(); fillStroke(c, '#ff5a3d');
    rr(c, -24, 6, 22, 18, 3); fillStroke(c, o.lit ? WARM : '#2a2233', 4);
    rr(c, 6, 6, 18, 32, 3); fillStroke(c, '#3b2a22', 4);
    for (const x of [-8, 0, 8]) line(c, [x, -30, x + 3, -38], 3, '#d9d2c3');
  },
  streamer: (c, o) => {
    c.beginPath(); c.arc(0, 20, 36, Math.PI, 0); c.closePath(); fillStroke(c, '#3a3550');
    circle(c, 0, 2, 13); fillStroke(c, o.lit ? '#b66bff' : '#2a2233', 4);
    c.beginPath(); c.arc(0, 2, 20, 0, Math.PI * 2); c.lineWidth = 4; c.strokeStyle = o.lit ? '#f3e1ff' : '#555'; c.stroke();
    circle(c, 24, -16, 6); c.fillStyle = o.lit ? '#ff3b5c' : '#552'; c.fill();
  },
  gossip: (c, o) => {
    rr(c, -40, -26, 50, 32, 12); fillStroke(c, o.lit ? '#ffe27a' : '#5a5560');
    rr(c, -6, -4, 46, 30, 12); fillStroke(c, o.lit ? '#ff8ad9' : '#4a4550');
    for (const x of [6, 17, 28]) { circle(c, x, 11, 3.5); c.fillStyle = INK; c.fill(); }
  },
  elder: (c, o) => {
    rr(c, -30, -4, 60, 42, 4); fillStroke(c, '#8a6a50');
    c.beginPath(); c.moveTo(-38, -2); c.lineTo(0, -34); c.lineTo(38, -2); c.closePath(); fillStroke(c, '#5a3a3a');
    rr(c, 14, -34, 10, 18, 2); fillStroke(c, '#5a3a3a', 4);
    rr(c, -20, 6, 16, 14, 3); fillStroke(c, o.lit ? WARM : '#2a2233', 4);
    rr(c, 6, 10, 14, 28, 3); fillStroke(c, '#3b2a22', 4);
  },
  shrine: (c, o) => {
    c.beginPath(); c.moveTo(0, -44); c.lineTo(16, -8); c.lineTo(10, 30); c.lineTo(-10, 30); c.lineTo(-16, -8); c.closePath(); fillStroke(c, o.lit ? '#c88aff' : '#4a3a5a');
    rr(c, -26, 28, 52, 12, 4); fillStroke(c, '#3d3149');
    if (o.lit) { circle(c, 0, -6, 6); c.fillStyle = '#ffffff'; c.fill(); }
  },
  market: (c, o) => {
    c.beginPath(); c.moveTo(-40, -8); c.lineTo(0, -38); c.lineTo(40, -8); c.closePath(); fillStroke(c, '#d2463c');
    line(c, [-20, -23, -16, -8], 5, '#ffe27a'); line(c, [0, -38, 0, -8], 5, '#ffe27a'); line(c, [20, -23, 16, -8], 5, '#ffe27a');
    rr(c, -32, -8, 64, 40, 3); fillStroke(c, '#5a3a2a');
    for (const x of [-18, 0, 18]) { circle(c, x, 10, 6); c.fillStyle = o.lit ? WARM : '#2a2233'; c.fill(); }
  },
  server: (c, o) => {
    rr(c, -28, -40, 56, 80, 6); fillStroke(c, '#2c2f45');
    for (let i = 0; i < 4; i++) {
      rr(c, -20, -32 + i * 18, 40, 12, 2); c.fillStyle = '#1b1d2a'; c.fill();
      circle(c, 12, -26 + i * 18, 3); c.fillStyle = o.lit ? (i % 2 ? '#7dff7a' : SIG) : '#333'; c.fill();
    }
  },
  ministry: (c, o) => {
    c.beginPath(); c.moveTo(-40, -14); c.lineTo(0, -38); c.lineTo(40, -14); c.closePath(); fillStroke(c, '#8a8aa0');
    rr(c, -36, -14, 72, 8, 2); fillStroke(c, '#a0a0b8', 4);
    for (const x of [-26, -9, 9, 26]) { rr(c, x - 5, -6, 10, 36, 2); fillStroke(c, '#c8c8d8', 4); }
    rr(c, -40, 30, 80, 10, 2); fillStroke(c, '#8a8aa0', 4);
    if (o.lit) { circle(c, 0, -24, 5); c.fillStyle = WARM; c.fill(); }
  },
};

export function drawPart(c: C, id: string, x: number, y: number, size: number, o: IconOpts = {}) {
  const f = PART_DRAW[id];
  if (!f) return;
  c.save();
  c.translate(x, y);
  c.scale(size / 100, size / 100);
  if (o.dim) c.globalAlpha *= 0.45;
  f(c, o);
  c.restore();
}

export function drawSub(c: C, id: string, x: number, y: number, size: number, o: IconOpts = {}) {
  const f = SUB_DRAW[id];
  if (!f) return;
  c.save();
  c.translate(x, y);
  c.scale(size / 100, size / 100);
  if (o.dim) c.globalAlpha *= 0.5;
  f(c, o);
  c.restore();
}

export function drawUplink(c: C, x: number, y: number, size: number, t: number, color = SIG) {
  c.save();
  c.translate(x, y);
  c.scale(size / 100, size / 100);
  c.beginPath(); c.moveTo(-30, 44); c.lineTo(-10, -30); c.lineTo(10, -30); c.lineTo(30, 44); c.closePath(); fillStroke(c, '#d9d2c3');
  line(c, [-20, 20, 20, 20], 5); line(c, [-14, -4, 14, -4], 5);
  circle(c, 0, -36, 12); c.fillStyle = color; c.shadowColor = color; c.shadowBlur = 20; c.fill();
  c.shadowBlur = 0;
  const pulse = (t * 0.8) % 1;
  c.globalAlpha = 1 - pulse;
  arcs(c, 0, -36, 1, 16 + pulse * 30, 0, color, 5, 1.1);
  c.restore();
}

/** Firmware chip: a little IC with a glyph. */
export function drawChip(c: C, id: string, rarity: string, x: number, y: number, size: number) {
  const col = rarity === 'rare' ? '#ffb03d' : rarity === 'uncommon' ? '#c88aff' : '#3df5ff';
  c.save();
  c.translate(x, y);
  c.scale(size / 100, size / 100);
  for (let i = -2; i <= 2; i++) {
    line(c, [i * 13, -40, i * 13, -30], 6, '#9aa0b0');
    line(c, [i * 13, 30, i * 13, 40], 6, '#9aa0b0');
  }
  rr(c, -36, -32, 72, 64, 8); fillStroke(c, '#1b1d2a');
  rr(c, -28, -24, 56, 48, 5); c.lineWidth = 3; c.strokeStyle = col; c.stroke();
  c.fillStyle = col;
  c.font = 'bold 30px "Space Mono", monospace';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(GLYPH[id] ?? id.slice(0, 2).toUpperCase(), 0, 2);
  c.restore();
}

const GLYPH: Record<string, string> = {
  fiber: 'FB', socket: '+⚡', pockets: '+H', safemode: 'SM', loyalty: 'LP', community: 'CB', early: '1st', lastmile: 'LM',
  interest: '%', coupon: '−%', viral: 'VA', adsupported: 'AD', premium: '5▮', meshproto: 'MP', exclusive: 'EX', overtime: '+1',
  cloud: 'CS', culture: 'SC', grandma: 'GM', mossfarm: 'MF', heatsink: 'HS', lattice: 'CL', fiveg: '5G', minimal: 'MN',
  spambot: 'SB', influencer: '×4', hog: 'BH', defaultpw: 'PW', tunneling: 'QT', datacap: 'DC', compression: 'ZIP', fivenines: '.99',
  redundant: 'RA', hotspothero: 'HH',
};

const urlCache = new Map<string, string>();
/** Render an icon to a data URL for use in DOM (cached). */
export function iconURL(kind: 'part' | 'sub' | 'chip', id: string, px = 96, extra = ''): string {
  const key = `${kind}:${id}:${px}:${extra}`;
  const hit = urlCache.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = cv.height = px;
  const c = cv.getContext('2d')!;
  if (kind === 'part') drawPart(c, id, px / 2, px / 2, px * 0.86);
  else if (kind === 'sub') drawSub(c, id, px / 2, px / 2, px * 0.86, { lit: true });
  else drawChip(c, id, extra, px / 2, px / 2, px * 0.9);
  const url = cv.toDataURL();
  urlCache.set(key, url);
  return url;
}

export function clearIconCache() {
  urlCache.clear();
}
