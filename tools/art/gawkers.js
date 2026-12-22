// Marketing key art: the four explorers flat on their bellies around the shaft, seen from straight above.
// Plain script (defines globals); needs shaft.js. Same ink outline and palette as src/render/icons.ts.
const G_INK = '#0a0710';

/** One explorer. Local space: the rim is at y = 0, the pit is toward +y, and the body lies away from it. */
function gawker(c, id, x, y, ang, k, phone = true) {
  const L = {
    surveyor: { skin: '#f0c9a0', top: '#3d7a8a', dark: '#2c5c69', legs: '#4a4668', boot: '#a9774a' },
    forager: { skin: '#cdb9d6', top: '#4f7a3a', dark: '#3b5e2b', legs: '#5a4a3a', boot: '#7a5a3c' },
    courier: { skin: '#cdb9d6', top: '#c8602c', dark: '#97451d', legs: '#3a3550', boot: '#5a5f70' },
    cantor: { skin: '#cdb9d6', top: '#6a4a9a', dark: '#4f3677', legs: '#6a4a9a', boot: '#3a2a5a' },
  }[id];
  const ink = (fill, lw = 8) => { c.fillStyle = fill; c.fill(); c.lineWidth = lw; c.strokeStyle = G_INK; c.lineJoin = 'round'; c.stroke(); };
  const circ = (a, b, r) => { c.beginPath(); c.arc(a, b, r, 0, Math.PI * 2); };
  const oval = (a, b, rx, ry, rot = 0) => { c.beginPath(); c.ellipse(a, b, rx, ry, rot, 0, Math.PI * 2); };
  const rr = (a, b, w, h, r) => { c.beginPath(); c.roundRect(a, b, w, h, r); };
  const poly = (p) => { c.beginPath(); p.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath(); };
  const limb = (p, w, col) => {
    for (const [lw, s] of [[w + 15, G_INK], [w, col]]) {
      c.beginPath(); c.moveTo(p[0], p[1]);
      if (p.length === 6) c.quadraticCurveTo(p[2], p[3], p[4], p[5]); else c.lineTo(p[2], p[3]);
      c.lineWidth = lw; c.strokeStyle = s; c.lineCap = 'round'; c.stroke();
    }
  };
  const glow = (col, b, f) => { c.save(); c.shadowColor = col; c.shadowBlur = b * k; f(); c.restore(); };
  c.save();
  c.translate(x, y); c.rotate(ang); c.scale(k, k);
  // contact shadow
  c.save(); c.filter = `blur(${10 * k}px)`; c.fillStyle = 'rgba(0,0,0,0.55)'; oval(10, -130, 135, 150); c.fill(); c.restore();
  // legs and boots
  if (id === 'cantor') { poly([[-92, -150], [92, -150], [112, -380], [-112, -380]]); ink(L.top); for (const s of [-36, 0, 36]) { c.beginPath(); c.moveTo(s, -230); c.lineTo(s * 1.4, -374); c.lineWidth = 6; c.strokeStyle = L.dark; c.stroke(); } }
  else for (const s of [-1, 1]) { limb([s * 42, -205, s * 60, -340], 50, L.legs); oval(s * 64, -372, 31, 40, s * 0.12); ink(L.boot); }
  // arms go under the torso so the shoulders join; the hands hook over the edge
  for (const s of [-1, 1]) {
    limb([s * 74, -112, s * 158, -62, s * 104, 6], 46, L.top);
    limb([s * 113, -8, s * 104, 6], 50, L.dark);
    oval(s * 100, 26, 27, 25); ink(L.skin);
    c.lineWidth = 5; c.strokeStyle = G_INK; c.lineCap = 'round';
    for (const f of [-10, 1, 12]) { c.beginPath(); c.moveTo(s * 100 + f, 34); c.lineTo(s * 100 + f, 47); c.stroke(); }
  }
  // torso
  c.beginPath(); c.moveTo(-104, -92); c.bezierCurveTo(-116, -40, 116, -40, 104, -92); c.bezierCurveTo(100, -170, 82, -240, 68, -250); c.lineTo(-68, -250); c.bezierCurveTo(-82, -240, -100, -170, -104, -92); c.closePath(); ink(L.top);
  if (id === 'surveyor') { // backpack with a rope coil
    for (const s of [-1, 1]) { rr(s * 52 - 9, -130, 18, 70, 8); ink('#8a5c36', 6); }
    rr(-58, -222, 116, 112, 22); ink('#a9774a'); rr(-40, -206, 80, 40, 12); ink('#8a5c36', 6);
    oval(0, -138, 34, 17); c.lineWidth = 17; c.strokeStyle = G_INK; c.stroke(); c.lineWidth = 8; c.strokeStyle = '#d6a45a'; c.stroke();
  } else if (id === 'forager') { // leaf cape and a few passengers
    for (const [a, b, r] of [[-46, -190, 26], [40, -170, 21], [6, -218, 16]]) { circ(a, b, r); ink('#ff8f7a', 6); for (const [p, q] of [[-0.35, -0.2], [0.3, 0.25], [0.2, -0.45]]) { circ(a + p * r, b + q * r, r * 0.16); c.fillStyle = '#fff3d8'; c.fill(); } }
  } else if (id === 'courier') { // sash and parcel
    c.save(); c.beginPath(); c.moveTo(-86, -80); c.lineTo(-58, -66); c.lineTo(76, -226); c.lineTo(52, -244); c.closePath(); ink('#5a3a22', 6); c.restore();
    c.save(); c.translate(6, -172); c.rotate(-0.16); rr(-54, -44, 108, 88, 8); ink('#d9a566'); c.fillStyle = '#f2e2b8'; c.fillRect(-9, -40, 18, 80); c.fillRect(-50, -7, 100, 14); c.restore();
  } else { // stole with resonant crystals
    for (const s of [-1, 1]) { rr(s * 44 - 13, -240, 26, 170, 8); ink('#ffd98a', 6); for (const b of [-206, -160, -114]) glow('#c88aff', 14, () => { poly([[s * 44, b - 13], [s * 44 + 8, b], [s * 44, b + 13], [s * 44 - 8, b]]); c.fillStyle = '#c88aff'; c.fill(); }); }
  }
  if (id === 'surveyor' && phone) { // the phone, with suspiciously good reception
    c.save(); c.translate(-102, 44); c.rotate(0.22);
    glow('#3df5ff', 34, () => { rr(-25, -42, 50, 84, 9); ink('#22243a'); });
    rr(-18, -34, 36, 68, 4); c.fillStyle = '#0f3a4a'; c.fill();
    [9, 16, 23, 30].forEach((h, i) => { c.fillStyle = '#3df5ff'; c.fillRect(-14 + i * 7.4, 14 - h, 5.4, h); });
    c.restore(); oval(-120, 20, 13, 19, 0.3); ink(L.skin, 6);
  }
  // ears, nose, then the hat that hides everything else
  for (const s of [-1, 1]) { oval(s * 61, -8, 13, 17); ink(L.skin, 7); }
  circ(0, -10, 62); ink(L.skin);
  if (id === 'surveyor') {
    oval(0, 6, 72, 66); ink('#d99a35');
    circ(0, -14, 64); ink('#ffc35a');
    c.lineWidth = 7; c.strokeStyle = '#d99a35'; for (const s of [-24, 0, 24]) { c.beginPath(); c.moveTo(s, -66); c.quadraticCurveTo(s * 1.35, -14, s, 26); c.stroke(); }
    oval(-28, -40, 12, 20, 0.6); c.fillStyle = 'rgba(255,255,255,0.45)'; c.fill();
    rr(-20, 30, 40, 26, 9); ink('#5a5f70', 7); glow('#ffe9a8', 26, () => { oval(0, 56, 17, 10); ink('#fffbe0', 5); });
  } else if (id === 'forager') {
    c.beginPath(); for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2, r = 82 + 4 * Math.sin(a * 5 + 1); c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, -12 + Math.sin(a) * r); } c.closePath(); ink('#8fd63f');
    circ(-6, -20, 58); c.fillStyle = '#b6ff5c'; c.fill();
    for (const [a, b, r] of [[-30, -44, 15], [26, -34, 19], [-4, 6, 13], [44, 16, 11], [-50, 6, 10], [8, -72, 8]]) { circ(a, b, r); c.fillStyle = '#f7ffe0'; c.fill(); c.lineWidth = 4; c.strokeStyle = 'rgba(60,100,20,0.55)'; c.stroke(); }
  } else if (id === 'courier') {
    c.beginPath(); c.moveTo(-54, 18); c.bezierCurveTo(-60, 88, 60, 88, 54, 18); c.closePath(); ink('#3a2433');
    c.beginPath(); c.moveTo(-34, 58); c.quadraticCurveTo(0, 76, 34, 58); c.lineWidth = 5; c.strokeStyle = 'rgba(255,255,255,0.35)'; c.stroke();
    circ(0, -14, 65); ink('#ff9a4a');
    c.lineWidth = 5; c.strokeStyle = '#c8602c'; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; c.beginPath(); c.moveTo(0, -18); c.lineTo(Math.cos(a) * 59, -14 + Math.sin(a) * 59); c.stroke(); }
    circ(0, -18, 9); ink('#c8602c', 5);
    circ(0, 32, 16); ink('#ffe27a', 6); c.fillStyle = G_INK; c.font = '700 22px "Space Mono"'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('7', 0, 33);
  } else {
    c.beginPath(); c.moveTo(0, 56); c.bezierCurveTo(78, 50, 84, -40, 46, -82); c.quadraticCurveTo(20, -112, 0, -128); c.quadraticCurveTo(-20, -112, -46, -82); c.bezierCurveTo(-84, -40, -78, 50, 0, 56); c.closePath(); ink('#8a63c4');
    c.beginPath(); c.moveTo(0, 48); c.quadraticCurveTo(9, -40, 0, -120); c.lineWidth = 6; c.strokeStyle = L.dark; c.stroke();
    c.beginPath(); c.arc(0, -14, 62, 0.45, Math.PI - 0.45); c.lineWidth = 11; c.strokeStyle = '#ffd98a'; c.stroke();
    glow('#c88aff', 30, () => { poly([[0, 28], [13, 48], [0, 70], [-13, 48]]); ink('#e3c2ff', 6); });
  }
  c.restore();
}

/** Light going down and not coming back: a headlamp at the rim point (x, y), kept inside the hole. */
function lampBeam(c, cx, cy, R0, x, y, ang, k) {
  c.save(); c.beginPath(); c.arc(cx, cy, R0 * 0.93, 0, Math.PI * 2); c.clip();
  c.translate(x, y); c.rotate(ang); c.globalCompositeOperation = 'screen';
  const g = c.createLinearGradient(0, 40 * k, 0, R0 * 1.02); g.addColorStop(0, 'rgba(255,233,168,0.62)'); g.addColorStop(1, 'rgba(255,233,168,0)');
  c.beginPath(); c.moveTo(-14 * k, 50 * k); c.lineTo(14 * k, 50 * k); c.lineTo(R0 * 0.36, R0 * 1.1); c.lineTo(-R0 * 0.36, R0 * 1.1); c.closePath(); c.fillStyle = g; c.fill(); c.restore();
}

/** Something down there is expecting you. `look` nudges the pupils, in units of the eye. */
function lurker(c, cx, cy, R0, look = [0, -0.2]) {
  c.save(); c.shadowColor = '#3df5ff'; c.shadowBlur = R0 * 0.1; c.fillStyle = '#3df5ff';
  for (const s of [-1, 1]) { c.beginPath(); c.ellipse(cx + s * R0 * 0.062, cy + R0 * 0.02, R0 * 0.034, R0 * 0.044, 0, 0, Math.PI * 2); c.fill(); }
  c.restore(); c.fillStyle = G_INK;
  for (const s of [-1, 1]) { c.beginPath(); c.arc(cx + s * R0 * 0.062 + look[0] * R0 * 0.04, cy + R0 * 0.02 + look[1] * R0 * 0.04, R0 * 0.017, 0, Math.PI * 2); c.fill(); }
}

/** The whole scene. `who` is a list of [explorer, angle in degrees]; `shade` may darken the ground under them. */
function gawkers(c, W, H, cx, cy, R0, who, shade) {
  const R = rng(4471);
  // the ground they are lying on
  c.fillStyle = '#1d1828'; c.fillRect(0, 0, W, H);
  const lit = c.createRadialGradient(cx, cy, R0, cx, cy, R0 * 2.4); lit.addColorStop(0, '#4b3d50'); lit.addColorStop(1, 'rgba(29,24,40,0)');
  c.fillStyle = lit; c.fillRect(0, 0, W, H);
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (let i = 0; i < 15; i++) { // cracks running away from the hole
    let a = (i / 15) * Math.PI * 2 + R() * 0.3, r = R0 * 1.02;
    c.beginPath(); c.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    for (let j = 0; j < 4 + R() * 3; j++) { r += R0 * (0.1 + R() * 0.12); a += (R() - 0.5) * 0.17; c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    c.lineWidth = R0 * 0.014; c.strokeStyle = 'rgba(10,7,16,0.75)'; c.stroke();
  }
  for (let i = 0; i < 46; i++) { // pebbles
    const a = R() * Math.PI * 2, r = R0 * (1.12 + R() * 1.5), s = R0 * (0.012 + R() * 0.035), px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
    c.beginPath(); for (let j = 0; j < 6; j++) { const b = (j / 6) * Math.PI * 2, q = s * (0.75 + R() * 0.5); c[j ? 'lineTo' : 'moveTo'](px + Math.cos(b) * q, py + Math.sin(b) * q); } c.closePath();
    c.fillStyle = '#5a4d63'; c.fill(); c.lineWidth = R0 * 0.01; c.strokeStyle = G_INK; c.stroke();
  }
  if (shade) shade();
  shaft(c, R0 / 0.47, cx, cy, 1, 1747, 'abyss');
  const k = R0 / 285;
  for (const [id, deg] of who) {
    const a = (deg * Math.PI) / 180;
    if (id === 'surveyor') lampBeam(c, cx, cy, R0, cx + Math.cos(a) * R0, cy + Math.sin(a) * R0, a + Math.PI / 2, k);
  }
  lurker(c, cx, cy, R0);
  for (const [id, deg] of who) { const a = (deg * Math.PI) / 180; gawker(c, id, cx + Math.cos(a) * R0 * 1.0, cy + Math.sin(a) * R0 * 1.0, a + Math.PI / 2, k); }
}
