// Procedural vector icons in one consistent style: chunky dark outline, two-tone fills, glowing accents.
// Everything is drawn in a 100×100 box centred on (0,0) → (-50..50).

type C = CanvasRenderingContext2D;

const INK = '#0a0710';
const SIG = '#3df5ff';
const WARM = '#ffc35a';
const BONE = '#d9d2c3';
const STEEL = '#8a92a6';
const RED = '#ff6a6a';
const GREEN = '#7dff7a';
const MOSS = '#b6ff5c';
const VIOLET = '#c88aff';

function rr(c: C, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
function fillStroke(c: C, fill: string, lw = 6) {
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = lw;
  c.strokeStyle = INK;
  c.lineJoin = 'round';
  c.stroke();
}
function circle(c: C, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
}
function dot(c: C, x: number, y: number, r: number, color: string) {
  circle(c, x, y, r);
  c.fillStyle = color;
  c.fill();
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
/** outlined stroke: ink underlay + colour on top */
function bar(c: C, pts: number[], lw: number, color: string) {
  line(c, pts, lw + 7, INK);
  line(c, pts, lw, color);
}
function poly(c: C, pts: number[]) {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
}
function arcs(c: C, x: number, y: number, n: number, r0: number, gap: number, color = SIG, lw = 6, spread = 0.75, dir = -Math.PI / 2) {
  for (let i = 0; i < n; i++) {
    c.beginPath();
    c.arc(x, y, r0 + i * gap, dir - spread, dir + spread);
    c.lineWidth = lw;
    c.strokeStyle = color;
    c.lineCap = 'round';
    c.stroke();
  }
}
function bolt(c: C, x: number, y: number, s: number, color = WARM) {
  poly(c, [x + 4 * s, y - 20 * s, x - 10 * s, y + 3 * s, x - 1 * s, y + 3 * s, x - 5 * s, y + 20 * s, x + 11 * s, y - 5 * s, x + 2 * s, y - 5 * s]);
  fillStroke(c, color, 4);
}
function eyes(c: C, x: number, y: number, gap: number, r: number, color = '#fff', pupil = true) {
  for (const s of [-1, 1]) {
    dot(c, x + s * gap, y, r, color);
    if (pupil) dot(c, x + s * gap + r * 0.2, y + r * 0.1, r * 0.45, INK);
  }
}
function glow(c: C, color: string, blur: number, f: () => void) {
  c.save();
  c.shadowColor = color;
  c.shadowBlur = blur;
  f();
  c.restore();
}

export interface IconOpts {
  dim?: boolean;
  on?: boolean;
  color?: string;
}

// ---------------------------------------------------------------- cards

const CARD_DRAW: Record<string, (c: C) => void> = {
  pickaxe: (c) => {
    bar(c, [-26, 32, 16, -18], 8, '#a9774a');
    c.beginPath(); c.moveTo(-18, -30); c.quadraticCurveTo(22, -38, 36, 6); c.quadraticCurveTo(18, -16, -14, -16); c.closePath(); fillStroke(c, STEEL);
  },
  sling: (c) => {
    bar(c, [0, 38, 0, 4], 8, '#a9774a'); bar(c, [0, 6, -22, -26], 7, '#a9774a'); bar(c, [0, 6, 22, -26], 7, '#a9774a');
    line(c, [-22, -26, 0, -8, 22, -26], 4, RED);
    circle(c, 0, -10, 8); fillStroke(c, STEEL, 4);
  },
  brace: (c) => {
    c.beginPath(); c.arc(0, 4, 34, Math.PI, 0); c.lineTo(40, 16); c.lineTo(-40, 16); c.closePath(); fillStroke(c, WARM);
    rr(c, -44, 10, 88, 12, 5); fillStroke(c, '#e0a03a');
    glow(c, '#fff', 14, () => { circle(c, 0, -14, 9); fillStroke(c, '#fffbe0', 4); });
  },
  flare: (c) => {
    bar(c, [-20, 36, 6, -4], 9, RED);
    glow(c, WARM, 20, () => {
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; line(c, [12 + Math.cos(a) * 8, -14 + Math.sin(a) * 8, 12 + Math.cos(a) * 22, -14 + Math.sin(a) * 22], 5, WARM); }
      dot(c, 12, -14, 9, '#fff');
    });
  },
  zap: (c) => {
    rr(c, -20, -36, 40, 72, 8); fillStroke(c, '#22243a');
    rr(c, -14, -28, 28, 50, 3); c.fillStyle = '#0d2b33'; c.fill();
    glow(c, SIG, 14, () => bolt(c, 0, -3, 1.05, SIG));
  },
  hustle: (c) => {
    poly(c, [-10, -30, 10, -30, 10, 6, 36, 14, 36, 30, -14, 30]); fillStroke(c, '#a9774a');
    line(c, [-14, 30, 36, 30], 7, INK);
    line(c, [-40, -12, -22, -12], 5, SIG); line(c, [-44, 4, -24, 4], 5, SIG); line(c, [-38, 20, -24, 20], 5, SIG);
  },
  thermos: (c) => {
    rr(c, -16, -18, 32, 56, 7); fillStroke(c, '#3d7a8a');
    rr(c, -12, -36, 24, 20, 5); fillStroke(c, BONE);
    line(c, [-16, 6, 16, 6], 4, INK);
    line(c, [-4, -46, -8, -54], 4, '#fff'); line(c, [8, -46, 4, -56], 4, '#fff');
  },
  shove: (c) => {
    poly(c, [-36, -12, 4, -12, 4, -28, 34, 0, 4, 28, 4, 12, -36, 12]); fillStroke(c, WARM);
    line(c, [40, -22, 44, -30], 5, '#fff'); line(c, [42, 22, 46, 30], 5, '#fff');
  },
  rope: (c) => {
    for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(-8, 10 + i * 0, 26 - i * 7, 20 - i * 6, 0, 0, Math.PI * 2); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); c.lineWidth = 4; c.strokeStyle = '#d6a45a'; c.stroke(); }
    bar(c, [10, -4, 30, -30], 5, '#d6a45a');
    c.beginPath(); c.arc(30, -22, 10, -Math.PI * 0.9, Math.PI * 0.5); c.lineWidth = 9; c.strokeStyle = INK; c.stroke(); c.lineWidth = 5; c.strokeStyle = STEEL; c.stroke();
  },
  firstaid: (c) => {
    rr(c, -34, -22, 68, 52, 8); fillStroke(c, '#f2eefa');
    rr(c, -12, -34, 24, 14, 4); c.lineWidth = 6; c.strokeStyle = INK; c.stroke();
    rr(c, -7, -12, 14, 34, 2); c.fillStyle = RED; c.fill(); rr(c, -17, -2, 34, 14, 2); c.fill();
  },
  lantern: (c) => {
    c.beginPath(); c.arc(0, -26, 12, Math.PI, 0); c.lineWidth = 5; c.strokeStyle = INK; c.stroke();
    rr(c, -16, -26, 32, 10, 3); fillStroke(c, STEEL);
    glow(c, WARM, 22, () => { rr(c, -18, -16, 36, 42, 8); fillStroke(c, '#ffe9a8'); });
    dot(c, 0, 8, 8, '#ff9a4a');
    rr(c, -20, 26, 40, 10, 3); fillStroke(c, STEEL);
  },
  snapshot: (c) => {
    rr(c, -36, -18, 72, 48, 8); fillStroke(c, '#3a3f58');
    rr(c, -14, -28, 28, 12, 3); fillStroke(c, '#3a3f58');
    circle(c, 0, 6, 16); fillStroke(c, '#8ab4ff'); dot(c, -5, 1, 5, '#fff');
    glow(c, '#fff', 12, () => dot(c, 26, -8, 4, '#fff'));
  },
  hotspot: (c) => {
    c.beginPath(); c.ellipse(0, 22, 30, 14, 0, 0, Math.PI * 2); fillStroke(c, BONE);
    dot(c, 0, 20, 5, GREEN);
    glow(c, SIG, 10, () => arcs(c, 0, 8, 3, 12, 11, SIG, 5));
  },
  firewall: (c) => {
    rr(c, -36, -4, 72, 38, 4); fillStroke(c, '#b4533c');
    line(c, [-36, 14, 36, 14], 4); line(c, [-10, -4, -10, 14], 4); line(c, [14, 14, 14, 34], 4); line(c, [-22, 14, -22, 34], 4); line(c, [20, -4, 20, 14], 4);
    glow(c, SIG, 14, () => { c.beginPath(); c.moveTo(-20, -6); c.quadraticCurveTo(-24, -30, -6, -40); c.quadraticCurveTo(-8, -24, 4, -26); c.quadraticCurveTo(6, -40, 16, -44); c.quadraticCurveTo(28, -24, 20, -6); c.closePath(); fillStroke(c, SIG, 4); });
  },
  ping: (c) => {
    glow(c, SIG, 10, () => { for (const r of [14, 26, 38]) { circle(c, 0, 0, r); c.lineWidth = 4; c.strokeStyle = SIG; c.globalAlpha = 1.1 - r / 45; c.stroke(); } });
    c.globalAlpha = 1;
    dot(c, 0, 0, 7, '#fff');
    line(c, [0, 0, 28, -28], 4, GREEN);
  },
  ration: (c) => {
    rr(c, -9, -4, 18, 34, 7); fillStroke(c, BONE);
    c.beginPath(); c.arc(0, -4, 32, Math.PI, 0); c.closePath(); fillStroke(c, '#c95a4a');
    dot(c, -12, -18, 5, '#fff'); dot(c, 10, -22, 4, '#fff'); dot(c, 16, -10, 3, '#fff');
  },
  snare: (c) => {
    c.beginPath(); c.arc(0, 12, 34, Math.PI, 0); c.lineWidth = 9; c.strokeStyle = INK; c.stroke(); c.lineWidth = 5; c.strokeStyle = STEEL; c.stroke();
    for (let i = -3; i <= 3; i++) { poly(c, [i * 10 - 5, 12, i * 10, -4 - (3 - Math.abs(i)) * 5, i * 10 + 5, 12]); fillStroke(c, BONE, 3); }
    rr(c, -38, 12, 76, 10, 4); fillStroke(c, STEEL);
  },
  decoy: (c) => {
    rr(c, -26, -6, 44, 38, 6); fillStroke(c, '#d6a45a');
    circle(c, -4, 13, 11); fillStroke(c, '#3a3f58', 4);
    bar(c, [-4, -6, -4, -22], 4, STEEL); dot(c, -4, -24, 5, RED);
    line(c, [28, -14, 28, -34, 40, -30], 4, '#fff'); dot(c, 24, -12, 5, '#fff');
  },
  dynamite: (c) => {
    for (const x of [-18, 0, 18]) { rr(c, x - 8, -14, 16, 46, 4); fillStroke(c, RED); }
    rr(c, -30, 2, 60, 10, 2); fillStroke(c, '#3a3f58', 4);
    line(c, [0, -14, 6, -30, 18, -34], 4, BONE);
    glow(c, WARM, 16, () => dot(c, 20, -36, 6, WARM));
  },
  rebar: (c) => {
    bar(c, [-30, 30, 30, -30], 11, '#b06a4a');
    for (let i = -3; i <= 3; i++) line(c, [i * 9 - 5, -i * 9 - 5, i * 9 + 5, -i * 9 + 5], 3, INK);
  },
  adrenaline: (c) => {
    c.beginPath(); c.moveTo(0, 34); c.bezierCurveTo(-52, 0, -30, -40, 0, -16); c.bezierCurveTo(30, -40, 52, 0, 0, 34); fillStroke(c, RED);
    bolt(c, 0, 2, 0.9, '#fff');
  },
  dash: (c) => {
    poly(c, [-4, -24, 34, 0, -4, 24, 4, 6, -30, 6, -30, -6, 4, -6]); fillStroke(c, '#ff9a4a');
    line(c, [-44, -18, -22, -18], 5, '#fff'); line(c, [-46, 18, -24, 18], 5, '#fff');
  },
  battery: (c) => {
    rr(c, -22, -26, 44, 60, 7); fillStroke(c, '#3a3f58');
    rr(c, -9, -36, 18, 10, 3); fillStroke(c, STEEL);
    bolt(c, 0, 4, 0.95, GREEN);
  },
  sporebomb: (c) => {
    glow(c, MOSS, 12, () => { circle(c, 0, 4, 28); fillStroke(c, '#7fbf4a'); });
    for (const [x, y, r] of [[-10, -6, 6], [10, 0, 5], [-2, 14, 5], [12, 16, 3]]) dot(c, x, y, r, '#e6ffb8');
    for (const [x, y] of [[-34, -26], [30, -30], [38, 6], [-38, 10]]) dot(c, x, y, 4, MOSS);
  },
  mycelium: (c) => {
    line(c, [0, 36, 0, 8, -22, -8], 5, BONE); line(c, [0, 8, 20, -6], 5, BONE); line(c, [0, 20, 18, 30], 4, BONE); line(c, [0, 24, -20, 32], 4, BONE);
    for (const [x, y, r] of [[-24, -14, 12], [22, -12, 10], [0, -26, 9]]) { c.beginPath(); c.arc(x, y, r, Math.PI, 0); c.closePath(); fillStroke(c, VIOLET, 4); }
    line(c, [0, 8, 0, -22], 4, BONE);
  },
  translate: (c) => {
    rr(c, -40, -32, 50, 36, 9); fillStroke(c, '#f2eefa'); poly(c, [-28, 2, -24, 16, -12, 2]); c.fillStyle = '#f2eefa'; c.fill();
    rr(c, -8, -4, 48, 34, 9); fillStroke(c, SIG); poly(c, [22, 28, 28, 40, 34, 28]); c.fillStyle = SIG; c.fill();
    line(c, [-30, -20, -2, -20], 4); line(c, [-30, -8, -12, -8], 4);
    for (const x of [6, 16, 26]) dot(c, x, 13, 3.5, INK);
  },
  hailcart: (c) => {
    poly(c, [-36, -14, 36, -14, 28, 18, -28, 18]); fillStroke(c, '#b06a4a');
    for (const x of [-18, 18]) { circle(c, x, 26, 10); fillStroke(c, STEEL, 5); }
    glow(c, SIG, 10, () => arcs(c, 0, -22, 2, 8, 9, SIG, 4));
  },
  lens: (c) => {
    glow(c, VIOLET, 16, () => { poly(c, [0, -38, 26, -8, 0, 38, -26, -8]); fillStroke(c, VIOLET); });
    poly(c, [0, -38, 26, -8, 0, -2, -26, -8]); c.fillStyle = '#e6ccff'; c.fill();
    line(c, [-26, -8, 26, -8], 3); line(c, [0, -38, 0, 38], 3);
    line(c, [-10, -22, -4, -28], 4, '#fff');
  },
  tuningfork: (c) => {
    bar(c, [0, 38, 0, 6], 7, STEEL); bar(c, [-12, 6, -12, -30], 7, STEEL); bar(c, [12, 6, 12, -30], 7, STEEL); bar(c, [-12, 6, 12, 6], 7, STEEL);
    glow(c, VIOLET, 10, () => { arcs(c, -12, -12, 2, 14, 9, VIOLET, 4, 0.6, Math.PI); arcs(c, 12, -12, 2, 14, 9, VIOLET, 4, 0.6, 0); });
  },
  remote: (c) => {
    circle(c, 0, 2, 32); fillStroke(c, '#22243a');
    glow(c, GREEN, 12, () => { c.beginPath(); c.arc(0, 4, 16, -Math.PI * 0.3, Math.PI * 1.3); c.lineWidth = 6; c.strokeStyle = GREEN; c.lineCap = 'round'; c.stroke(); line(c, [0, -18, 0, 2], 6, GREEN); });
  },
  feedback: (c) => {
    glow(c, SIG, 12, () => { c.beginPath(); c.arc(0, 0, 30, 0.3, Math.PI * 1.7); c.lineWidth = 7; c.strokeStyle = SIG; c.lineCap = 'round'; c.stroke(); poly(c, [22, -30, 36, -14, 14, -12]); c.fillStyle = SIG; c.fill(); });
    bolt(c, 0, 0, 0.8, WARM);
  },
  meshnet: (c) => {
    const pts = [[-28, -24], [26, -28], [0, 0], [-30, 26], [30, 24]];
    glow(c, SIG, 8, () => { for (const [a, b] of [[0, 1], [0, 2], [1, 2], [2, 3], [2, 4], [3, 4], [0, 3], [1, 4]]) line(c, [pts[a][0], pts[a][1], pts[b][0], pts[b][1]], 3, SIG); });
    for (const [x, y] of pts) { circle(c, x, y, 8); fillStroke(c, '#fff', 4); }
  },
  surge: (c) => {
    glow(c, WARM, 14, () => { bolt(c, -22, 4, 0.8, SIG); bolt(c, 0, -4, 1.1, WARM); bolt(c, 24, 6, 0.8, SIG); });
  },
  overgrowth: (c) => {
    for (const [x, y, r, col] of [[-20, 8, 16, '#7fbf4a'], [18, 12, 14, VIOLET], [0, -10, 22, MOSS]] as [number, number, number, string][]) {
      rr(c, x - 4, y, 8, 26, 3); fillStroke(c, BONE, 4);
      c.beginPath(); c.arc(x, y, r, Math.PI, 0); c.closePath(); fillStroke(c, col, 5);
    }
  },
};

// ---------------------------------------------------------------- creatures

const MOB_DRAW: Record<string, (c: C) => void> = {
  grub: (c) => {
    for (const [x, r] of [[24, 13], [8, 17], [-12, 19]]) { circle(c, x, 10, r); fillStroke(c, '#c9b48a'); }
    circle(c, -28, 4, 16); fillStroke(c, '#e0cfa6');
    eyes(c, -31, 0, 6, 4);
    line(c, [-40, 12, -46, 20], 4); line(c, [-28, 16, -28, 26], 4);
  },
  skitter: (c) => {
    for (const s of [-1, 1]) for (const [dx, dy] of [[14, -22], [26, -6], [22, 14], [8, 24]]) line(c, [s * 8, 2, s * dx, dy, s * (dx + 8), dy + 8], 4);
    c.beginPath(); c.ellipse(0, 2, 15, 19, 0, 0, Math.PI * 2); fillStroke(c, '#7a5cff');
    eyes(c, 0, -6, 6, 4.5, WARM);
  },
  lurker: (c) => {
    c.beginPath(); c.moveTo(-34, -30); c.lineTo(34, -30); c.quadraticCurveTo(40, 14, 14, 26); c.lineTo(8, 14); c.lineTo(0, 30); c.lineTo(-8, 14); c.lineTo(-14, 26); c.quadraticCurveTo(-40, 14, -34, -30); c.closePath(); fillStroke(c, '#2b2340');
    line(c, [-40, -34, 40, -34], 8, '#3d3149');
    glow(c, RED, 10, () => eyes(c, 0, -8, 13, 6, RED, false));
    for (const x of [-14, -5, 5, 14]) { poly(c, [x - 4, 4, x, 13, x + 4, 4]); c.fillStyle = '#fff'; c.fill(); }
  },
  spitter: (c) => {
    c.beginPath(); c.ellipse(-2, 12, 32, 22, 0, 0, Math.PI * 2); fillStroke(c, '#4aa58a');
    circle(c, -16, -12, 11); fillStroke(c, '#4aa58a', 5); circle(c, 10, -12, 11); fillStroke(c, '#4aa58a', 5);
    dot(c, -16, -12, 5, WARM); dot(c, 10, -12, 5, WARM); dot(c, -15, -12, 2, INK); dot(c, 11, -12, 2, INK);
    c.beginPath(); c.ellipse(-2, 16, 12, 8, 0, 0, Math.PI * 2); fillStroke(c, '#1b3b33', 4);
    glow(c, MOSS, 8, () => { dot(c, 34, -22, 6, MOSS); dot(c, 42, -34, 3, MOSS); });
  },
  shell: (c) => {
    eyes(c, -30, 20, 5, 4);
    rr(c, -40, 12, 20, 16, 6); fillStroke(c, '#7a6a5a', 5);
    c.beginPath(); c.arc(4, 20, 36, Math.PI, 0); c.closePath(); fillStroke(c, '#5a5f70');
    line(c, [4, -16, 4, 20], 4); line(c, [-16, -8, -22, 20], 4); line(c, [24, -8, 30, 20], 4);
    line(c, [-14, -6, -4, -12], 4, '#aab0c2');
    eyes(c, -30, 18, 4, 3.5);
  },
  moth: (c) => {
    glow(c, SIG, 10, () => {
      for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(s * 44, -44, s * 38, -4); c.quadraticCurveTo(s * 40, 30, 0, 12); c.closePath(); fillStroke(c, '#bfe9ff', 5); }
    });
    for (const s of [-1, 1]) { dot(c, s * 24, -12, 6, SIG); line(c, [s * 3, -18, s * 12, -34], 3); }
    c.beginPath(); c.ellipse(0, 2, 7, 20, 0, 0, Math.PI * 2); fillStroke(c, '#3a3f58', 5);
    eyes(c, 0, -10, 4, 3, WARM, false);
  },
  drone: (c) => {
    for (const s of [-1, 1]) { line(c, [s * 30, 20, s * 42, 32], 5); line(c, [s * 38, 26, s * 46, 22], 4, STEEL); }
    c.beginPath(); c.ellipse(0, 10, 36, 24, 0, 0, Math.PI * 2); fillStroke(c, BONE);
    c.beginPath(); c.ellipse(0, 4, 24, 14, 0, 0, Math.PI * 2); fillStroke(c, '#22243a', 4);
    glow(c, RED, 12, () => dot(c, 0, 4, 7, RED));
    line(c, [0, -14, 0, -30], 4); dot(c, 0, -32, 4, SIG);
  },
  sporeling: (c) => {
    line(c, [-8, 22, -12, 34], 4); line(c, [8, 22, 12, 34], 4);
    rr(c, -12, 0, 24, 26, 9); fillStroke(c, BONE, 5);
    c.beginPath(); c.arc(0, 2, 26, Math.PI, 0); c.closePath(); fillStroke(c, '#9b5cff', 5);
    dot(c, -10, -10, 4, '#e6ccff'); dot(c, 8, -14, 3, '#e6ccff');
    eyes(c, 0, 12, 5, 3.5);
  },
  hoarder: (c) => {
    c.beginPath(); c.ellipse(0, 14, 40, 30, 0, 0, Math.PI * 2); fillStroke(c, '#6a5a70');
    circle(c, 0, -12, 24); fillStroke(c, '#7d6c84');
    poly(c, [-6, -4, 6, -4, 0, 8]); fillStroke(c, '#ffb0c0', 4);
    eyes(c, 0, -16, 10, 4, INK, false);
    poly(c, [-20, -32, -14, -48, -6, -36, 0, -50, 6, -36, 14, -48, 20, -32]); fillStroke(c, WARM, 4);
    dot(c, 0, -38, 3, RED);
    for (const s of [-1, 1]) { rr(c, s * 34 - 8, 8, 16, 10, 4); fillStroke(c, '#ffb0c0', 4); }
  },
  bloom: (c) => {
    glow(c, MOSS, 14, () => { for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; c.beginPath(); c.ellipse(Math.cos(a) * 24, Math.sin(a) * 24, 18, 12, a, 0, Math.PI * 2); fillStroke(c, i % 2 ? '#9b5cff' : '#7fbf4a', 5); } });
    circle(c, 0, 0, 20); fillStroke(c, '#e6ffb8');
    dot(c, 0, 0, 10, '#c95a4a'); dot(c, 2, 1, 5, INK); dot(c, -3, -4, 3, '#fff');
  },
  auditor: (c) => {
    rr(c, -30, -8, 60, 44, 6); fillStroke(c, '#5a3a34');
    rr(c, -24, -40, 48, 34, 6); fillStroke(c, BONE);
    glow(c, RED, 12, () => { circle(c, -9, -24, 8); fillStroke(c, RED, 4); });
    circle(c, 11, -24, 8); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); line(c, [19, -20, 26, -6], 3);
    line(c, [-12, -12, 12, -12], 4);
    rr(c, -16, 4, 32, 18, 3); fillStroke(c, '#f2eefa', 4); line(c, [-10, 10, 10, 10], 3); line(c, [-10, 16, 4, 16], 3);
    for (const s of [-1, 1]) line(c, [s * 30, 6, s * 42, 20], 6);
  },
  silence: (c) => {
    glow(c, '#000', 22, () => { circle(c, 0, 0, 30); c.fillStyle = '#05030a'; c.fill(); });
    for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(0, 0, 34 + k * 5, k * 2.1, k * 2.1 + 2.2); c.lineWidth = 3; c.strokeStyle = `rgba(200,180,255,${0.7 - k * 0.2})`; c.stroke(); }
    dot(c, -9, -4, 3, '#c8b4ff'); dot(c, 9, -4, 3, '#c8b4ff');
  },
  root: (c) => {
    for (const s of [-1, 1]) { line(c, [s * 14, 30, s * 34, 40, s * 44, 34], 6, INK); line(c, [s * 10, 10, s * 36, 14], 5, INK); }
    poly(c, [-20, 38, -14, -34, 0, -46, 14, -34, 20, 38]); fillStroke(c, '#3a2a34');
    glow(c, '#ff6ad5', 18, () => { poly(c, [0, -24, 10, -6, 0, 12, -10, -6]); fillStroke(c, '#ff6ad5', 4); });
    line(c, [-10, 22, 10, 22], 4, '#ff6ad5'); line(c, [-8, 30, 8, 30], 4, '#ff6ad5');
  },
};

// ---------------------------------------------------------------- things in caves

const THING_DRAW: Record<string, (c: C, o: IconOpts) => void> = {
  explorer: (c, o) => {
    const col = o.color ?? WARM;
    rr(c, -16, 4, 32, 30, 9); fillStroke(c, '#3d7a8a');
    rr(c, -22, 12, 12, 18, 5); fillStroke(c, '#a9774a', 4);
    circle(c, 0, -8, 17); fillStroke(c, '#f0c9a0');
    c.beginPath(); c.arc(0, -12, 19, Math.PI, 0); c.lineTo(22, -8); c.lineTo(-22, -8); c.closePath(); fillStroke(c, col);
    glow(c, '#fff', 14, () => dot(c, 0, -22, 6, '#fffbe0'));
    dot(c, -6, -4, 2.5, INK); dot(c, 6, -4, 2.5, INK);
  },
  relay: (c, o) => {
    poly(c, [-18, 40, -12, -14, 12, -14, 18, 40]); fillStroke(c, '#5a5f70');
    line(c, [-10, 10, 10, 10], 4); line(c, [-12, 24, 12, 24], 4);
    const col = o.on ? (o.color ?? SIG) : '#3a3f58';
    glow(c, o.on ? col : 'transparent', o.on ? 18 : 0, () => { poly(c, [0, -44, 13, -26, 0, -8, -13, -26]); fillStroke(c, col, 5); });
    if (o.on) line(c, [-5, -32, -1, -38], 3, '#fff');
  },
  exit: (c, o) => {
    c.beginPath(); c.ellipse(0, 6, 38, 28, 0, 0, Math.PI * 2); fillStroke(c, '#05030a');
    c.beginPath(); c.ellipse(0, 6, 38, 28, 0, 0, Math.PI * 2); c.lineWidth = 3; c.strokeStyle = o.on === false ? RED : WARM; c.stroke();
    if (o.on === false) { line(c, [-22, -10, 22, 22], 6, RED); line(c, [22, -10, -22, 22], 6, RED); return; }
    bar(c, [-10, -34, -10, 14], 4, '#d6a45a'); bar(c, [10, -34, 10, 14], 4, '#d6a45a');
    for (const y of [-24, -10, 4]) line(c, [-10, y, 10, y], 4, '#d6a45a');
    glow(c, WARM, 10, () => { poly(c, [-10, 18, 10, 18, 0, 32]); c.fillStyle = WARM; c.fill(); });
  },
  cache: (c) => {
    glow(c, WARM, 12, () => { rr(c, -28, -12, 56, 40, 6); fillStroke(c, '#a9774a'); });
    rr(c, -32, -22, 64, 16, 5); fillStroke(c, '#c08a55');
    line(c, [-28, 8, 28, 8], 4); rr(c, -6, -10, 12, 14, 3); fillStroke(c, WARM, 4);
  },
  packet: (c) => {
    glow(c, SIG, 16, () => { rr(c, -20, -30, 40, 60, 6); fillStroke(c, '#22243a'); });
    for (const y of [-18, -6, 6, 18]) line(c, [-11, y, y === 18 ? 2 : 11, y], 4, SIG);
  },
  spring: (c) => {
    c.beginPath(); c.ellipse(0, 16, 38, 18, 0, 0, Math.PI * 2); fillStroke(c, '#5a5f70');
    c.beginPath(); c.ellipse(0, 14, 28, 11, 0, 0, Math.PI * 2); c.fillStyle = '#6ad5ff'; c.fill();
    for (const x of [-14, 0, 14]) { c.beginPath(); c.moveTo(x, -4); c.bezierCurveTo(x - 10, -16, x + 10, -24, x, -38); c.lineWidth = 4; c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineCap = 'round'; c.stroke(); }
  },
  local: (c) => {
    rr(c, -18, 2, 36, 34, 12); fillStroke(c, '#7a5a8a');
    circle(c, 0, -12, 20); fillStroke(c, '#cdb9d6');
    glow(c, '#fff', 8, () => eyes(c, 0, -14, 9, 6.5, '#fffbe0'));
    poly(c, [-4, -4, 4, -4, 0, 3]); c.fillStyle = '#ffb0c0'; c.fill();
    bar(c, [18, 8, 32, -8], 6, '#cdb9d6');
  },
  hotspot: (c) => CARD_DRAW.hotspot(c),
  decoy: (c) => CARD_DRAW.decoy(c),
  snare: (c) => CARD_DRAW.snare(c),
  spore: (c) => CARD_DRAW.mycelium(c),
};

function drawFrom(table: Record<string, (c: C, o: IconOpts) => void>, c: C, id: string, x: number, y: number, size: number, o: IconOpts) {
  const f = table[id];
  if (!f) return;
  c.save();
  c.translate(x, y);
  c.scale(size / 100, size / 100);
  if (o.dim) c.globalAlpha *= 0.45;
  f(c, o);
  c.restore();
}

export const drawCard = (c: C, id: string, x: number, y: number, size: number, o: IconOpts = {}) => drawFrom(CARD_DRAW, c, id, x, y, size, o);
export const drawMob = (c: C, id: string, x: number, y: number, size: number, o: IconOpts = {}) => drawFrom(MOB_DRAW, c, id, x, y, size, o);
export const drawThing = (c: C, id: string, x: number, y: number, size: number, o: IconOpts = {}) => drawFrom(THING_DRAW, c, id, x, y, size, o);

const GLYPH: Record<string, string> = {
  torch: '✦', pedometer: '»', autobright: '☀', vitals: '♥', twofactor: '2F', autoreply: '↩', interest: '%', loyalty: '−%', admin: '#',
  hotspothero: '∞', journal: '✎', filter: '◎', delivery: '➤', unlimited: '+1', roaming: 'R', pockets: '+H', strobe: '✺', push: '!',
  streak: '↑', meshproto: '⋈', mohomaps: '⌖', darkmode: '◐', airplane: '✈', fivebars: '5', duplicate: '×2', backup: '☁',
};

/** App tile: a rounded phone-icon square with a glyph, tinted by rarity. */
export function drawApp(c: C, id: string, rarity: string, x: number, y: number, size: number) {
  const col = rarity === 'rare' ? '#ffb03d' : rarity === 'uncommon' ? '#c88aff' : '#3df5ff';
  c.save();
  c.translate(x, y);
  c.scale(size / 100, size / 100);
  const g = c.createLinearGradient(0, -40, 0, 40);
  g.addColorStop(0, '#2a2d45');
  g.addColorStop(1, '#14152a');
  rr(c, -38, -38, 76, 76, 20); c.fillStyle = g; c.fill(); c.lineWidth = 6; c.strokeStyle = INK; c.stroke();
  rr(c, -33, -33, 66, 66, 16); c.lineWidth = 3; c.strokeStyle = col; c.stroke();
  c.fillStyle = col;
  c.shadowColor = col;
  c.shadowBlur = 10;
  const gl = GLYPH[id] ?? id.slice(0, 2).toUpperCase();
  c.font = `bold ${gl.length > 1 ? 30 : 40}px "Space Mono", monospace`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(gl, 0, 3);
  c.restore();
}

const urlCache = new Map<string, string>();
/** Render an icon to a data URL for use in DOM (cached). */
export function iconURL(kind: 'card' | 'mob' | 'thing' | 'app', id: string, px = 96, extra = ''): string {
  const key = `${kind}:${id}:${px}:${extra}`;
  const hit = urlCache.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = cv.height = px;
  const c = cv.getContext('2d')!;
  if (kind === 'card') drawCard(c, id, px / 2, px / 2, px * 0.86);
  else if (kind === 'mob') drawMob(c, id, px / 2, px / 2, px * 0.86);
  else if (kind === 'thing') drawThing(c, id, px / 2, px / 2, px * 0.86, { on: true, color: extra || undefined });
  else drawApp(c, id, extra, px / 2, px / 2, px * 0.9);
  const url = cv.toDataURL();
  urlCache.set(key, url);
  return url;
}

export function clearIconCache() {
  urlCache.clear();
}
