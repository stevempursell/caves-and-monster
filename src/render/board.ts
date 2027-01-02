import type { CaveState } from '../core/types';
import type { Palette } from '../core/content/strata';
import { STRATA } from '../core/content/strata';
import { CREATURES } from '../core/content/creatures';
import { computeSignal, deadCells, type Ctx, type SignalResult } from '../core/signal';
import { exitOpen, type Forecast, type TapAction, inDark, sheltered } from '../core/cave';
import { drawMob, drawThing } from './icons';

interface FloatText { x: number; y: number; text: string; color: string; t0: number; dur: number; size: number; }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; }
interface Ring { x: number; y: number; r0: number; r1: number; t0: number; dur: number; color: string; w: number; }
interface Flash { cells: number[]; color: string; t0: number; dur: number; }

function hash(i: number, k = 0) {
  let h = (i * 374761393 + k * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class BoardView {
  canvas: HTMLCanvasElement;
  c: CanvasRenderingContext2D;
  dpr = 1;
  cs = 40;
  ox = 0;
  oy = 0;
  cssW = 0;
  cssH = 0;
  cave: CaveState | null = null;
  rules: Ctx | null = null;
  sig: SignalResult | null = null;
  pal: Palette = STRATA[0].pal;
  /** cells the selected card can target */
  valid = new Set<number>();
  /** what a tap would do with no card selected */
  moves = new Map<number, TapAction>();
  /** cells you could keep walking to over several quiet turns, with the turns it takes */
  travel = new Map<number, number>();
  /** HP it would cost to walk to each reachable cell and end the turn there, and how much of that is the dark's doing */
  danger = new Map<number, { n: number; dark: number }>();
  /** when each cell went dark, so that it fades in */
  private darkAt = new Map<number, number>();
  forecast: Forecast | null = null;
  /** cells a warden is about to strike */
  aimed: number[] = [];
  target = -1;
  inspect = -1;
  explorerColor = '#ffc35a';
  flashes: Flash[] = [];
  private disp = new Map<number, [number, number]>();
  highlight: number[] = []; // tutorial highlight cells
  floats: FloatText[] = [];
  parts: Particle[] = [];
  rings: Ring[] = [];
  shake = 0;
  reduceMotion = false;
  private staticKey = '';
  private staticLayer: HTMLCanvasElement = document.createElement('canvas');
  private fogLayer: HTMLCanvasElement = document.createElement('canvas');
  private raf = 0;
  private running = false;
  private t0 = performance.now();
  private lastRing = new Map<number, number>();
  private lunge = new Map<number, { to: number; t0: number }>();
  onTap: (cell: number) => void = () => {};

  constructor(parent: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'board-canvas';
    parent.appendChild(this.canvas);
    this.c = this.canvas.getContext('2d')!;
    this.canvas.addEventListener('pointerup', (e) => {
      const cell = this.cellAt(e.clientX, e.clientY);
      if (cell >= 0) this.onTap(cell);
    });
  }

  get time() {
    return (performance.now() - this.t0) / 1000;
  }

  start() {
    if (this.running) return;
    this.running = true;
    const loop = () => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      try {
        this.draw();
      } catch (e) {
        console.warn('board draw failed', e);
      }
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  resize(w: number, h: number) {
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.cssW = w;
    this.cssH = h;
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.layout();
    this.staticKey = '';
  }

  private layout() {
    if (!this.cave) return;
    const pad = 6;
    this.cs = Math.floor(Math.min((this.cssW - pad * 2) / this.cave.w, (this.cssH - pad * 2) / this.cave.h));
    this.ox = Math.round((this.cssW - this.cs * this.cave.w) / 2);
    this.oy = Math.round((this.cssH - this.cs * this.cave.h) / 2);
  }

  setCave(cave: CaveState, rules: Ctx) {
    const sizeChanged = !this.cave || this.cave.w !== cave.w || this.cave.h !== cave.h;
    this.cave = cave;
    this.rules = rules;
    this.pal = STRATA[Math.min(cave.stratum, STRATA.length - 1)].pal;
    this.sig = computeSignal(cave, rules);
    if (sizeChanged) this.layout();
  }

  refresh(rules?: Ctx) {
    if (rules) this.rules = rules;
    if (this.cave && this.rules) this.sig = computeSignal(this.cave, this.rules);
  }

  cellAt(clientX: number, clientY: number): number {
    if (!this.cave) return -1;
    const r = this.canvas.getBoundingClientRect();
    const x = Math.floor((clientX - r.left - this.ox) / this.cs);
    const y = Math.floor((clientY - r.top - this.oy) / this.cs);
    if (x < 0 || y < 0 || x >= this.cave.w || y >= this.cave.h) return -1;
    return y * this.cave.w + x;
  }

  center(cell: number): [number, number] {
    const w = this.cave!.w;
    return [this.ox + (cell % w) * this.cs + this.cs / 2, this.oy + Math.floor(cell / w) * this.cs + this.cs / 2];
  }

  /** client (page) coordinates of a cell centre */
  clientCenter(cell: number): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    const [x, y] = this.center(cell);
    return [r.left + x, r.top + y];
  }

  // ---------------- fx ----------------
  float(cell: number, text: string, color = '#ffffff', size = 15, dur = 1.1) {
    const [x, y] = this.center(cell);
    this.floats.push({ x, y: y - this.cs * 0.2, text, color, t0: this.time, dur, size });
  }
  burst(cell: number, color: string, n = 10, speed = 60) {
    if (this.reduceMotion) n = Math.ceil(n / 3);
    const [x, y] = this.center(cell);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random());
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, life: 0, max: 0.5 + Math.random() * 0.5, color, size: 1.5 + Math.random() * 2.5 });
    }
  }
  ring(cell: number, color: string, r1: number, dur = 0.8, w = 3) {
    const [x, y] = this.center(cell);
    this.rings.push({ x, y, r0: this.cs * 0.2, r1, t0: this.time, dur, color, w });
  }
  doShake(a: number) {
    if (!this.reduceMotion) this.shake = Math.max(this.shake, a);
  }
  flash(cells: number[], color: string, dur = 0.5) {
    this.flashes.push({ cells, color, t0: this.time, dur });
  }
  /** a creature lunges at a cell and snaps back */
  doLunge(uid: number, to: number) {
    this.lunge.set(uid, { to, t0: this.time });
  }
  /** make a token appear at its cell instead of gliding from where it last was */
  snap(id: number) {
    this.disp.delete(id);
  }

  // ---------------- drawing ----------------
  private terrainKey(job: CaveState) {
    let k = `${this.cs}|${this.dpr}|${job.stratum}|`;
    for (const c of job.cells) k += c.t[0] + (c.seen ? 1 : 0) + (c.poi === 'geode' ? 'g' : '');
    return k;
  }

  private buildStatic(job: CaveState) {
    const L = this.staticLayer;
    L.width = this.canvas.width;
    L.height = this.canvas.height;
    const c = L.getContext('2d')!;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const cs = this.cs, pal = this.pal;
    const W = job.w, H = job.h;
    const bx = this.ox, by = this.oy;
    // floor
    c.fillStyle = pal.floor;
    c.beginPath();
    c.roundRect(bx - 4, by - 4, W * cs + 8, H * cs + 8, 14);
    c.fill();
    for (let i = 0; i < job.cells.length; i++) {
      const x = bx + (i % W) * cs, y = by + Math.floor(i / W) * cs;
      if (job.cells[i].t !== 'rock') {
        c.fillStyle = (i + Math.floor(i / W)) % 2 ? pal.floor : pal.floorHi;
        c.globalAlpha = 0.8;
        c.fillRect(x + 1, y + 1, cs - 2, cs - 2);
        c.globalAlpha = 1;
        // pebbles
        for (let k = 0; k < 3; k++) {
          const px = x + hash(i, k) * cs, py = y + hash(i, k + 9) * cs;
          c.fillStyle = pal.rock;
          c.beginPath();
          c.arc(px, py, 1 + hash(i, k + 3) * 2, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
    // rock masses: blobs merged with neighbours
    const isRock = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || job.cells[y * W + x].t === 'rock';
    const drawRock = (fill: string, inset: number, dy: number) => {
      c.fillStyle = fill;
      for (let i = 0; i < job.cells.length; i++) {
        if (job.cells[i].t !== 'rock') continue;
        const gx = i % W, gy = Math.floor(i / W);
        const x = bx + gx * cs, y = by + gy * cs + dy;
        const r = cs * (0.5 - inset) + hash(i) * cs * 0.06;
        c.beginPath();
        c.arc(x + cs / 2, y + cs / 2, r, 0, Math.PI * 2);
        c.fill();
        const m = cs * inset;
        if (isRock(gx + 1, gy)) c.fillRect(x + cs / 2, y + m, cs / 2 + 1, cs - 2 * m);
        if (isRock(gx - 1, gy)) c.fillRect(x - 1, y + m, cs / 2 + 1, cs - 2 * m);
        if (isRock(gx, gy + 1)) c.fillRect(x + m, y + cs / 2, cs - 2 * m, cs / 2 + 1);
        if (isRock(gx, gy - 1)) c.fillRect(x + m, y - 1, cs - 2 * m, cs / 2 + 1);
      }
    };
    c.save();
    c.beginPath();
    c.roundRect(bx - 4, by - 4, W * cs + 8, H * cs + 8, 14);
    c.clip();
    drawRock('#00000066', 0.02, 3);
    drawRock(pal.rockHi, 0.04, 0);
    drawRock(pal.rock, 0.08, 2);
    // speckles and items in rock
    for (let i = 0; i < job.cells.length; i++) {
      const cell = job.cells[i];
      const x = bx + (i % W) * cs, y = by + Math.floor(i / W) * cs;
      if (cell.t === 'rock') {
        for (let k = 0; k < 4; k++) {
          c.fillStyle = k % 2 ? pal.rockHi : '#00000044';
          c.fillRect(x + hash(i, k + 20) * cs * 0.8 + cs * 0.1, y + hash(i, k + 30) * cs * 0.8 + cs * 0.1, 2, 2);
        }
        if (cell.seen && cell.poi === 'geode') {
          c.fillStyle = '#c88aff';
          c.shadowColor = '#c88aff';
          c.shadowBlur = 8;
          for (const [dx, dy, s] of [[0.42, 0.45, 0.16], [0.58, 0.55, 0.12], [0.5, 0.36, 0.1]]) {
            c.beginPath();
            const cx = x + dx * cs, cy = y + dy * cs, r = s * cs;
            c.moveTo(cx, cy - r); c.lineTo(cx + r * 0.7, cy); c.lineTo(cx, cy + r); c.lineTo(cx - r * 0.7, cy); c.closePath();
            c.fill();
          }
          c.shadowBlur = 0;
        }
      }
      if (cell.t === 'crystal') {
        const cx = x + cs / 2, cy = y + cs / 2;
        c.fillStyle = pal.bg2;
        c.beginPath(); c.arc(cx, cy, cs * 0.42, 0, Math.PI * 2); c.fill();
        c.shadowColor = '#c88aff';
        c.shadowBlur = 10;
        for (let k = 0; k < 4; k++) {
          const a = -Math.PI / 2 + (hash(i, k) - 0.5) * 1.6;
          const len = cs * (0.25 + hash(i, k + 5) * 0.2);
          c.fillStyle = k % 2 ? '#c88aff' : '#8ab4ff';
          c.beginPath();
          c.moveTo(cx + Math.cos(a + 1.57) * cs * 0.07, cy + Math.sin(a + 1.57) * cs * 0.07);
          c.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
          c.lineTo(cx + Math.cos(a - 1.57) * cs * 0.07, cy + Math.sin(a - 1.57) * cs * 0.07);
          c.fill();
        }
        c.shadowBlur = 0;
      }
      if (cell.t === 'vent') {
        const cx = x + cs / 2, cy = y + cs / 2;
        {
          const g = c.createRadialGradient(cx, cy, 1, cx, cy, cs * 0.45);
          g.addColorStop(0, '#ffd84a'); g.addColorStop(0.35, '#ff5a3d'); g.addColorStop(1, 'rgba(255,90,61,0)');
          c.fillStyle = g;
          c.beginPath(); c.arc(cx, cy, cs * 0.45, 0, Math.PI * 2); c.fill();
          c.strokeStyle = '#1b0a08';
          c.lineWidth = 2;
          c.beginPath(); c.moveTo(cx - cs * 0.2, cy - cs * 0.1); c.lineTo(cx, cy + cs * 0.05); c.lineTo(cx + cs * 0.18, cy - cs * 0.12); c.stroke();
        }
      }
    }
    c.restore();
  }

  private buildFog(cave: CaveState) {
    const L = this.fogLayer;
    L.width = this.canvas.width;
    L.height = this.canvas.height;
    const c = L.getContext('2d')!;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const cs = this.cs, W = cave.w;
    c.fillStyle = '#020104';
    c.fillRect(0, 0, this.cssW, this.cssH);
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < cave.cells.length; i++) {
      if (!cave.cells[i].seen) continue;
      const x = this.ox + (i % W) * cs + cs / 2, y = this.oy + Math.floor(i / W) * cs + cs / 2;
      const g = c.createRadialGradient(x, y, cs * 0.35, x, y, cs * 0.95);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(x - cs, y - cs, cs * 2, cs * 2);
    }
    c.globalCompositeOperation = 'source-over';
  }

  draw() {
    const cave = this.cave;
    const c = this.c;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!cave || !this.sig || this.cs < 8) return;
    const t = this.time;
    const key = this.terrainKey(cave);
    if (key !== this.staticKey) {
      this.buildStatic(cave);
      this.buildFog(cave);
      this.staticKey = key;
    }
    let sx = 0, sy = 0;
    if (this.shake > 0.1) {
      sx = (Math.random() - 0.5) * this.shake;
      sy = (Math.random() - 0.5) * this.shake;
      this.shake *= 0.86;
    }
    c.setTransform(1, 0, 0, 1, sx * this.dpr, sy * this.dpr);
    c.drawImage(this.staticLayer, 0, 0);
    c.setTransform(this.dpr, 0, 0, this.dpr, sx * this.dpr, sy * this.dpr);
    const cs = this.cs, W = cave.w;
    const sig = this.sig;
    const pos = (i: number): [number, number] => [this.ox + (i % W) * cs, this.oy + Math.floor(i / W) * cs];
    const seen = (i: number) => cave.cells[i].seen;
    const text = (s: string, x: number, y: number, size: number, color: string, stroke = true) => {
      c.font = `700 ${Math.round(size)}px "Space Mono", monospace`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      if (stroke) { c.lineWidth = 3; c.strokeStyle = '#05030a'; c.strokeText(s, x, y); }
      c.fillStyle = color;
      c.fillText(s, x, y);
    };

    // the Hum: signal field
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < cave.cells.length; i++) {
      const b = sig.bars[i];
      if (b < 1 || cave.cells[i].t === 'rock') continue;
      const [x, y] = pos(i);
      const shimmer = this.reduceMotion ? 0 : Math.sin(t * 2 + i * 0.7) * 0.02;
      const a = 0.06 + b * 0.055 + shimmer;
      const g = c.createRadialGradient(x + cs / 2, y + cs / 2, 0, x + cs / 2, y + cs / 2, cs * 0.75);
      g.addColorStop(0, hexA(this.pal.signal, a * 1.6));
      g.addColorStop(1, hexA(this.pal.signal, 0));
      c.fillStyle = g;
      c.fillRect(x - cs * 0.25, y - cs * 0.25, cs * 1.5, cs * 1.5);
    }
    c.globalCompositeOperation = 'source-over';

    // moss
    for (let i = 0; i < cave.cells.length; i++) {
      if (!cave.cells[i].moss) continue;
      const [x, y] = pos(i);
      for (let k = 0; k < 9; k++) {
        const px = x + cs * (0.12 + hash(i, k) * 0.76), py = y + cs * (0.12 + hash(i, k + 7) * 0.76);
        const r = cs * (0.06 + hash(i, k + 3) * 0.08) * (1 + Math.sin(t * 3 + k) * 0.1);
        c.fillStyle = k % 3 === 0 ? '#c3ff6e' : k % 3 === 1 ? '#6be36b' : '#9b5cff';
        c.globalAlpha = 0.75;
        c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill();
      }
      c.globalAlpha = 1;
    }

    // dead air (fixed pockets, and the Silence's aura)
    const dead = deadCells(cave);
    for (const d of dead) {
      if (cave.cells[d].t === 'rock') continue;
      const [x, y] = pos(d);
      const cx = x + cs / 2, cy = y + cs / 2;
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, cs * 0.72);
      g.addColorStop(0, 'rgba(0,0,0,0.8)');
      g.addColorStop(0.7, 'rgba(10,5,20,0.55)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(cx, cy, cs * 0.72, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(200,180,255,0.22)';
      c.lineWidth = 1;
      c.beginPath();
      c.arc(cx, cy, cs * 0.3, t * 0.8 + d, t * 0.8 + d + 2.5);
      c.stroke();
    }

    // where a step would hurt
    for (const [i, d] of this.danger) {
      const dmg = d.n - d.dark;
      if (dmg <= 0) continue;
      const [x, y] = pos(i);
      c.fillStyle = `rgba(255,80,80,${0.14 + Math.min(0.2, dmg * 0.02)})`;
      c.beginPath(); c.roundRect(x + 2, y + 2, cs - 4, cs - 4, 6); c.fill();
    }
    // the strike a warden has lined up
    if (this.aimed.length) {
      const p = 0.25 + Math.sin(t * 7) * 0.12;
      for (const i of this.aimed) {
        const [x, y] = pos(i);
        c.fillStyle = `rgba(255,90,61,${p})`;
        c.fillRect(x + 1, y + 1, cs - 2, cs - 2);
      }
    }

    // things worth walking to
    for (let i = 0; i < cave.cells.length; i++) {
      const p = cave.cells[i].poi;
      if (!p || p === 'geode' || !seen(i)) continue;
      const [x, y] = pos(i);
      const bob = this.reduceMotion ? 0 : Math.sin(t * 2.5 + i) * cs * 0.03;
      drawThing(c, p, x + cs / 2, y + cs / 2 + bob, cs * 0.72);
    }
    // the way down
    if (cave.exit >= 0 && seen(cave.exit)) {
      const [x, y] = pos(cave.exit);
      drawThing(c, 'exit', x + cs / 2, y + cs / 2, cs * 0.92, { on: exitOpen(cave) });
    }
    if (cave.hole !== undefined) {
      const [cx, cy] = this.center(cave.hole);
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, cs * 1.6);
      g.addColorStop(0, `rgba(255,225,150,${0.42 + (this.reduceMotion ? 0 : Math.sin(t * 2.4) * 0.06)})`);
      g.addColorStop(1, 'rgba(255,225,150,0)');
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = g;
      c.fillRect(cx - cs * 1.6, cy - cs * 1.6, cs * 3.2, cs * 3.2);
      c.globalCompositeOperation = 'source-over';
      if (cave.hole !== cave.exit) drawThing(c, 'hole', cx, cy, cs * 0.92);
    }
    // relays
    for (const r of cave.relays) {
      if (!seen(r.cell)) continue;
      const [x, y] = pos(r.cell);
      drawThing(c, 'relay', x + cs / 2, y + cs / 2, cs * 0.92, { on: r.on, color: this.pal.signal });
      if (r.on && !this.reduceMotion) {
        const last = this.lastRing.get(r.cell) ?? -99;
        if (t - last > 2.6) {
          this.lastRing.set(r.cell, t + Math.random() * 0.6);
          this.rings.push({ x: x + cs / 2, y: y + cs * 0.3, r0: cs * 0.2, r1: cs * 3, t0: t, dur: 2, color: this.pal.signal, w: 1.5 });
        }
      }
    }
    // things you set down
    for (const d of cave.deploys) {
      const [x, y] = pos(d.cell);
      drawThing(c, d.kind, x + cs / 2, y + cs / 2, cs * 0.7);
      if (d.kind !== 'snare') text(String(d.life), x + cs * 0.8, y + cs * 0.82, cs * 0.24, '#ffffff');
    }

    // the dark closing in
    this.drawDark(cave, t);

    // something is drawn there already, so no dot on top of it
    const covered = (i: number) => (!!cave.cells[i].poi && cave.cells[i].poi !== 'geode') || i === cave.exit || i === cave.hole;
    // where you can walk / what you can use
    if (!this.valid.size) {
      for (const [i, turns] of this.travel) {
        if (this.moves.has(i)) continue;
        const [x, y] = pos(i);
        const cx = x + cs / 2, cy = y + cs / 2;
        if (!covered(i)) {
          c.strokeStyle = hexA(this.pal.warm, 0.45);
          c.lineWidth = 1.5;
          c.beginPath(); c.arc(cx, cy, cs * 0.07, 0, Math.PI * 2); c.stroke();
        }
        text(`${turns}`, x + cs * 0.82, y + cs * 0.2, cs * 0.2, this.pal.warm);
      }
      for (const [i, a] of this.moves) {
        const [x, y] = pos(i);
        const cx = x + cs / 2, cy = y + cs / 2;
        if (a.kind === 'move') {
          const d = this.danger.get(i);
          const onlyDark = !!d && d.n === d.dark;
          if (!covered(i)) {
            c.fillStyle = !d ? 'rgba(255,255,255,0.5)' : onlyDark ? 'rgba(200,170,255,0.8)' : 'rgba(255,150,150,0.75)';
            c.beginPath(); c.arc(cx, cy, cs * 0.07, 0, Math.PI * 2); c.fill();
          }
          if (d) text(`−${d.n}`, x + cs * 0.76, y + cs * 0.2, cs * 0.24, onlyDark ? '#cdb2ff' : '#ff9a9a');
        } else {
          const p = 0.5 + Math.sin(t * 5) * 0.3;
          c.strokeStyle = hexA(a.kind === 'relay' ? this.pal.signal : '#c88aff', p);
          c.lineWidth = 2.5;
          c.beginPath(); c.roundRect(x + 3, y + 3, cs - 6, cs - 6, 8); c.stroke();
        }
      }
    }
    if (this.valid.size) {
      const pulse = 0.45 + Math.sin(t * 5) * 0.2;
      for (const i of this.valid) {
        const [x, y] = pos(i);
        c.fillStyle = hexA('#ffe27a', 0.08);
        c.strokeStyle = hexA('#ffe27a', pulse);
        c.lineWidth = 2;
        c.beginPath(); c.roundRect(x + 3, y + 3, cs - 6, cs - 6, 7); c.fill(); c.stroke();
      }
    }

    // smooth token positions
    const glide = (id: number, cell: number): [number, number] => {
      const [tx, ty] = this.center(cell);
      const d = this.disp.get(id);
      if (!d || this.reduceMotion) { this.disp.set(id, [tx, ty]); return [tx, ty]; }
      d[0] += (tx - d[0]) * 0.3;
      d[1] += (ty - d[1]) * 0.3;
      return d;
    };

    // creatures
    for (const m of cave.mobs) {
      if (!seen(m.cell)) continue;
      let [mx, my] = glide(m.uid, m.cell);
      const lg = this.lunge.get(m.uid);
      if (lg) {
        const k = (t - lg.t0) / 0.28;
        if (k >= 1) this.lunge.delete(m.uid);
        else {
          const [lx, ly] = this.center(lg.to);
          const a = Math.sin(k * Math.PI) * 0.55;
          mx += (lx - mx) * a; my += (ly - my) * a;
        }
      }
      const def = CREATURES[m.id];
      const size = cs * (def.boss ? 1.1 : 0.86);
      const breathe = this.reduceMotion || !m.awake ? 0 : Math.sin(t * 3 + m.uid) * cs * 0.015;
      if (def.boss) {
        c.fillStyle = 'rgba(255,60,60,0.12)';
        c.beginPath(); c.arc(mx, my, cs * 0.6, 0, Math.PI * 2); c.fill();
      }
      drawMob(c, m.id, mx, my + breathe, size, { dim: !m.awake });
      if (m.awake && sheltered(cave, m)) {
        c.beginPath(); c.arc(mx, my - cs * 0.02, cs * 0.46, Math.PI * 1.12, Math.PI * 1.88);
        c.lineWidth = cs * 0.07; c.lineCap = 'round'; c.strokeStyle = '#ffb3d1'; c.stroke();
      }
      if (m.bag) text(`◆${m.bag}`, mx - cs * 0.26, my - cs * 0.32, cs * 0.2, '#d59bff');
      // HP pill
      const hw = cs * 0.52, hy = my + cs * 0.36;
      c.fillStyle = '#05030a';
      c.beginPath(); c.roundRect(mx - hw / 2 - 1, hy - 1, hw + 2, cs * 0.2 + 2, 4); c.fill();
      c.fillStyle = m.poison > 0 ? '#6be36b' : '#ff5a5a';
      c.beginPath(); c.roundRect(mx - hw / 2, hy, hw * Math.max(0.06, m.hp / m.maxHp), cs * 0.2, 3); c.fill();
      text(String(m.hp), mx, hy + cs * 0.11, cs * 0.21, '#ffffff');
      // what it is about to do
      const f = this.forecast?.mobs.get(m.uid);
      let badge = '', bcol = '#ffffff', bbg = '#05030a';
      if (!m.awake) { badge = 'z'; bcol = '#9a93b3'; }
      else if (m.stun > 0) { badge = '✱'; bcol = '#ffe27a'; }
      else if (m.docile > 0) { badge = '♪'; bcol = '#7dff7a'; }
      else if (f?.note === 'aim') { badge = '◎'; bcol = '#ff9a4a'; }
      else if (f && f.dmg > 0) { badge = String(f.dmg); bbg = '#c42b2b'; }
      else if (f?.note === 'beam') { badge = '!'; bbg = '#c42b2b'; }
      else if (f?.note === 'steal') { badge = '◆'; bcol = '#d59bff'; }
      else if (f?.note === 'snuff') { badge = `−${f.n}`; bcol = '#ffc35a'; }
      else if (f?.note === 'ring') { badge = '!'; bbg = '#b8641c'; }
      else if (f?.note === 'drain') { badge = '⌁'; bcol = '#3df5ff'; }
      else if (f?.moves) { badge = '›'; bcol = '#ffc35a'; }
      if (badge) {
        const bx = mx + cs * 0.3, by = my - cs * 0.32;
        c.fillStyle = bbg;
        c.beginPath(); c.arc(bx, by, cs * 0.17, 0, Math.PI * 2); c.fill();
        c.lineWidth = 1.5; c.strokeStyle = '#05030a'; c.stroke();
        text(badge, bx, by + 0.5, cs * 0.23, bcol, false);
      }
      if (m.poison > 0) text(`☣${m.poison}`, mx - cs * 0.28, my - cs * 0.32, cs * 0.2, '#6be36b');
    }

    // you
    {
      const [px, py] = glide(-1, cave.pos);
      const lit = cave.light > 0;
      const g = c.createRadialGradient(px, py, 0, px, py, cs * (lit ? 1.5 : 0.8));
      g.addColorStop(0, `rgba(255,220,150,${lit ? 0.2 : 0.08})`);
      g.addColorStop(1, 'rgba(255,220,150,0)');
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = g;
      c.beginPath(); c.arc(px, py, cs * 1.5, 0, Math.PI * 2); c.fill();
      c.globalCompositeOperation = 'source-over';
      const bob = this.reduceMotion ? 0 : Math.sin(t * 2.2) * cs * 0.02;
      drawThing(c, 'explorer', px, py + bob, cs * 0.92, { color: this.explorerColor, on: cave.hat !== false });
      if (cave.block > 0) {
        const bx = px - cs * 0.32, by = py - cs * 0.3;
        c.fillStyle = '#8ab4ff';
        c.beginPath(); c.moveTo(bx, by - cs * 0.17); c.lineTo(bx + cs * 0.16, by - cs * 0.1); c.lineTo(bx + cs * 0.13, by + cs * 0.1); c.lineTo(bx, by + cs * 0.19); c.lineTo(bx - cs * 0.13, by + cs * 0.1); c.lineTo(bx - cs * 0.16, by - cs * 0.1); c.closePath();
        c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#05030a'; c.stroke();
        text(String(cave.block), bx, by + 1, cs * 0.2, '#05030a', false);
      }
    }

    // chosen target / inspected cell / tutorial pointer
    if (this.target >= 0) {
      const [x, y] = pos(this.target);
      c.strokeStyle = '#ffffff';
      c.lineWidth = 2.5;
      c.beginPath(); c.roundRect(x + 1, y + 1, cs - 2, cs - 2, 8); c.stroke();
    }
    if (this.inspect >= 0) {
      const [x, y] = pos(this.inspect);
      c.strokeStyle = '#ffe27a';
      c.lineWidth = 2;
      c.beginPath(); c.roundRect(x + 2, y + 2, cs - 4, cs - 4, 8); c.stroke();
    }
    for (const h of this.highlight) {
      const [x, y] = pos(h);
      const p = 0.5 + Math.sin(t * 6) * 0.5;
      c.strokeStyle = hexA('#ffe27a', 0.5 + p * 0.5);
      c.lineWidth = 3;
      c.beginPath(); c.roundRect(x - 2 * p, y - 2 * p, cs + 4 * p, cs + 4 * p, 10); c.stroke();
    }

    // brief area flashes (blasts, beams)
    this.flashes = this.flashes.filter((f) => {
      const k = (t - f.t0) / f.dur;
      if (k >= 1) return false;
      for (const i of f.cells) {
        const [x, y] = pos(i);
        c.fillStyle = hexA(f.color, (1 - k) * 0.7);
        c.fillRect(x, y, cs, cs);
      }
      return true;
    });

    // the dark on top of the world
    c.setTransform(1, 0, 0, 1, sx * this.dpr, sy * this.dpr);
    c.drawImage(this.fogLayer, 0, 0);
    c.setTransform(this.dpr, 0, 0, this.dpr, sx * this.dpr, sy * this.dpr);

    this.drawFx(c);
  }

  /** The dark, one ring further in for every turn the lamp has been out, and a warning on the ring that goes next. */
  private drawDark(cave: CaveState, t: number) {
    const c = this.c, cs = this.cs;
    const fresh = !this.darkAt.size;
    const next = cave.light <= 1 ? cave.darkTurns + 1 : 0;
    for (let i = 0; i < cave.cells.length; i++) {
      const [cx, cy] = this.center(i);
      if (!inDark(cave, i)) {
        this.darkAt.delete(i);
        if (next && inDark(cave, i, next) && cave.cells[i].seen && cave.cells[i].t !== 'rock') {
          c.fillStyle = `rgba(120,70,200,${this.reduceMotion ? 0.2 : 0.17 + Math.sin(t * 3.4) * 0.09})`;
          c.fillRect(cx - cs / 2 + 1, cy - cs / 2 + 1, cs - 2, cs - 2);
        }
        continue;
      }
      // already dark when the screen opened: no fade
      if (!this.darkAt.has(i)) this.darkAt.set(i, fresh && cave.darkTurns > 1 ? -9 : t);
      const k = Math.min(1, (t - this.darkAt.get(i)!) / 0.7);
      const sway = this.reduceMotion ? 0 : Math.sin(t * 1.7 + hash(i) * 9) * cs * 0.06;
      const r = cs * 1.02 + sway;
      const g = c.createRadialGradient(cx, cy, cs * 0.3, cx, cy, r);
      g.addColorStop(0, `rgba(7,2,16,${0.66 * k})`);
      g.addColorStop(0.45, `rgba(9,3,20,${0.42 * k})`);
      g.addColorStop(1, 'rgba(9,3,20,0)');
      c.fillStyle = g;
      c.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
  }

  private drawFx(c: CanvasRenderingContext2D) {
    const t = this.time;
    const dt = 1 / 60;
    this.rings = this.rings.filter((r) => {
      const k = (t - r.t0) / r.dur;
      if (k >= 1) return false;
      if (k < 0) return true;
      c.strokeStyle = hexA(r.color, (1 - k) * 0.6);
      c.lineWidth = r.w;
      c.beginPath();
      c.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * easeOut(k), 0, Math.PI * 2);
      c.stroke();
      return true;
    });
    this.parts = this.parts.filter((p) => {
      p.life += dt;
      if (p.life >= p.max) return false;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
      c.fillStyle = hexA(p.color, 1 - p.life / p.max);
      c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      return true;
    });
    this.floats = this.floats.filter((f) => {
      const k = (t - f.t0) / f.dur;
      if (k >= 1) return false;
      const y = f.y - easeOut(Math.min(1, k * 1.4)) * this.cs * 0.6;
      const s = k < 0.15 ? 0.6 + (k / 0.15) * 0.5 : 1.1 - Math.min(0.1, (k - 0.15));
      c.save();
      c.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      c.font = `800 ${Math.round(f.size * s)}px "Space Mono", monospace`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineWidth = 4;
      c.strokeStyle = '#000000';
      c.strokeText(f.text, f.x, y);
      c.fillStyle = f.color;
      c.fillText(f.text, f.x, y);
      c.restore();
      return true;
    });
  }
}

function easeOut(k: number) {
  return 1 - Math.pow(1 - k, 3);
}

export function hexA(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}
