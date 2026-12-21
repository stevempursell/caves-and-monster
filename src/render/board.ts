import type { JobState } from '../core/types';
import type { Palette } from '../core/content/strata';
import { STRATA } from '../core/content/strata';
import { SUBS } from '../core/content/subscribers';
import { PARTS } from '../core/content/parts';
import { computeSignal, neighbors8, type Ctx, type SignalResult } from '../core/signal';
import { subBars } from '../core/scoring';
import { drawPart, drawSub, drawUplink } from './icons';

interface FloatText { x: number; y: number; text: string; color: string; t0: number; dur: number; size: number; }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; }
interface Ring { x: number; y: number; r0: number; r1: number; t0: number; dur: number; color: string; w: number; }

export interface PreviewState {
  cell: number;
  part: string;
  up?: boolean;
  sig: SignalResult | null;
  gain: number;
  valid: boolean;
}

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
  job: JobState | null = null;
  rules: Ctx | null = null;
  sig: SignalResult | null = null;
  pal: Palette = STRATA[0].pal;
  valid = new Set<number>();
  preview: PreviewState | null = null;
  inspect = -1;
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
    if (!this.job) return;
    const pad = 6;
    this.cs = Math.floor(Math.min((this.cssW - pad * 2) / this.job.w, (this.cssH - pad * 2) / this.job.h));
    this.ox = Math.round((this.cssW - this.cs * this.job.w) / 2);
    this.oy = Math.round((this.cssH - this.cs * this.job.h) / 2);
  }

  setJob(job: JobState, rules: Ctx) {
    const sizeChanged = !this.job || this.job.w !== job.w || this.job.h !== job.h;
    this.job = job;
    this.rules = rules;
    this.pal = STRATA[Math.min(job.stratum, STRATA.length - 1)].pal;
    this.sig = computeSignal(job, rules);
    if (sizeChanged) this.layout();
  }

  refresh() {
    if (this.job && this.rules) this.sig = computeSignal(this.job, this.rules);
  }

  cellAt(clientX: number, clientY: number): number {
    if (!this.job) return -1;
    const r = this.canvas.getBoundingClientRect();
    const x = Math.floor((clientX - r.left - this.ox) / this.cs);
    const y = Math.floor((clientY - r.top - this.oy) / this.cs);
    if (x < 0 || y < 0 || x >= this.job.w || y >= this.job.h) return -1;
    return y * this.job.w + x;
  }

  center(cell: number): [number, number] {
    const w = this.job!.w;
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

  // ---------------- drawing ----------------
  private terrainKey(job: JobState) {
    let k = `${this.cs}|${this.dpr}|${job.stratum}|`;
    for (const c of job.cells) k += c.t[0] + (c.ex ? 1 : 0) + (c.capped ? 'c' : '') + (c.item ? c.item[0] : '');
    return k;
  }

  private buildStatic(job: JobState) {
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
        if (cell.ex && cell.item === 'geode') {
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
        if (cell.ex && cell.item === 'junk') {
          for (let k = 0; k < 5; k++) {
            c.fillStyle = ['#8a92a6', '#ff8a3d', '#d9d2c3', '#5a6070', '#3df5ff'][k];
            c.save();
            c.translate(x + cs * (0.25 + hash(i, k + 40) * 0.5), y + cs * (0.3 + hash(i, k + 50) * 0.4));
            c.rotate(hash(i, k) * 6);
            c.fillRect(-cs * 0.12, -cs * 0.05, cs * 0.24, cs * 0.1);
            c.restore();
          }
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
        if (cell.capped) {
          c.fillStyle = '#5a6070';
          c.beginPath(); c.arc(cx, cy, cs * 0.32, 0, Math.PI * 2); c.fill();
        } else {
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

  private buildFog(job: JobState) {
    const L = this.fogLayer;
    L.width = this.canvas.width;
    L.height = this.canvas.height;
    const c = L.getContext('2d')!;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const cs = this.cs, W = job.w;
    c.fillStyle = '#020104';
    c.fillRect(0, 0, this.cssW, this.cssH);
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < job.cells.length; i++) {
      if (!job.cells[i].ex) continue;
      const x = this.ox + (i % W) * cs + cs / 2, y = this.oy + Math.floor(i / W) * cs + cs / 2;
      const g = c.createRadialGradient(x, y, cs * 0.3, x, y, cs * 1.05);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(x - cs * 1.1, y - cs * 1.1, cs * 2.2, cs * 2.2);
    }
    c.globalCompositeOperation = 'source-over';
    // fringe hints: faint "?" where something sits just beyond the light
    for (let i = 0; i < job.cells.length; i++) {
      if (job.cells[i].ex) continue;
      const near = neighbors8(job, i).some((n) => job.cells[n].ex);
      if (!near) continue;
      const has = job.subs.some((s) => s.cell === i) || job.cells[i].item === 'cache';
      if (!has) continue;
      const x = this.ox + (i % W) * cs + cs / 2, y = this.oy + Math.floor(i / W) * cs + cs / 2;
      c.fillStyle = 'rgba(255,255,255,0.22)';
      c.font = `600 ${Math.round(cs * 0.42)}px Rubik, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('?', x, y);
    }
  }

  draw() {
    const job = this.job;
    const c = this.c;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (!job || !this.sig || this.cs < 8) return;
    const t = this.time;
    const key = this.terrainKey(job);
    if (key !== this.staticKey) {
      this.buildStatic(job);
      this.buildFog(job);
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
    const cs = this.cs, W = job.w;
    const sig = this.preview?.sig ?? this.sig;
    const pos = (i: number): [number, number] => [this.ox + (i % W) * cs, this.oy + Math.floor(i / W) * cs];

    // signal field
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < job.cells.length; i++) {
      const b = sig.bars[i];
      if (b < 1 || job.cells[i].t === 'rock') continue;
      const [x, y] = pos(i);
      const shimmer = this.reduceMotion ? 0 : Math.sin(t * 2 + i * 0.7) * 0.02;
      const a = 0.07 + b * 0.06 + shimmer;
      const g = c.createRadialGradient(x + cs / 2, y + cs / 2, 0, x + cs / 2, y + cs / 2, cs * 0.75);
      g.addColorStop(0, hexA(this.pal.signal, a * 1.6));
      g.addColorStop(1, hexA(this.pal.signal, 0));
      c.fillStyle = g;
      c.fillRect(x - cs * 0.25, y - cs * 0.25, cs * 1.5, cs * 1.5);
    }
    c.globalCompositeOperation = 'source-over';

    // preview: newly covered cells outline
    if (this.preview?.sig) {
      for (let i = 0; i < job.cells.length; i++) {
        if (this.preview.sig.bars[i] >= 1 && this.sig.bars[i] < 1 && job.cells[i].t !== 'rock') {
          const [x, y] = pos(i);
          c.strokeStyle = hexA(this.pal.signal, 0.6);
          c.setLineDash([3, 3]);
          c.lineWidth = 1.5;
          c.strokeRect(x + 3, y + 3, cs - 6, cs - 6);
          c.setLineDash([]);
        }
      }
    }

    // moss
    for (let i = 0; i < job.cells.length; i++) {
      if (!job.cells[i].moss) continue;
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

    // dead zones
    for (const d of job.dead) {
      const [x, y] = pos(d);
      const cx = x + cs / 2, cy = y + cs / 2;
      const g = c.createRadialGradient(cx, cy, 0, cx, cy, cs * 0.7);
      g.addColorStop(0, 'rgba(0,0,0,0.95)');
      g.addColorStop(0.7, 'rgba(10,5,20,0.7)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(cx, cy, cs * 0.7, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(200,180,255,0.25)';
      c.lineWidth = 1;
      for (let k = 0; k < 3; k++) {
        c.beginPath();
        c.arc(cx, cy, cs * (0.2 + k * 0.13), t * (k % 2 ? 1 : -1.3) + k, t * (k % 2 ? 1 : -1.3) + k + 2.5);
        c.stroke();
      }
    }

    // valid-target hints
    if (this.valid.size) {
      const pulse = 0.35 + Math.sin(t * 5) * 0.15;
      for (const i of this.valid) {
        const [x, y] = pos(i);
        c.strokeStyle = hexA('#ffffff', pulse);
        c.lineWidth = 1.5;
        c.beginPath(); c.roundRect(x + 4, y + 4, cs - 8, cs - 8, 6); c.stroke();
      }
    }

    // transmitter rings
    const now = t;
    if (this.sig) {
      for (const tx of this.sig.txs) {
        if (!tx.online) continue;
        const period = 2.4;
        const last = this.lastRing.get(tx.uid) ?? -99;
        if (!this.reduceMotion && now - last > period) {
          this.lastRing.set(tx.uid, now + Math.random() * 0.6);
          const [cx, cy] = this.center(tx.cell);
          this.rings.push({ x: cx, y: cy, r0: cs * 0.25, r1: Math.max(cs, tx.power * cs * 0.95), t0: now, dur: 1.8, color: this.pal.signal, w: 1.5 });
        }
      }
    }

    // items: caches
    for (let i = 0; i < job.cells.length; i++) {
      const cell = job.cells[i];
      if (cell.item !== 'cache' || !cell.ex) continue;
      const [x, y] = pos(i);
      const bob = Math.sin(t * 3 + i) * 2;
      c.save();
      c.shadowColor = '#ffe27a';
      c.shadowBlur = 12;
      c.fillStyle = '#2c2f45';
      c.beginPath(); c.roundRect(x + cs * 0.34, y + cs * 0.24 + bob, cs * 0.32, cs * 0.52, 4); c.fill();
      c.fillStyle = '#ffe27a';
      c.fillRect(x + cs * 0.39, y + cs * 0.3 + bob, cs * 0.22, cs * 0.3);
      c.restore();
    }

    // uplink
    {
      const [x, y] = pos(job.uplink);
      drawUplink(c, x + cs / 2, y + cs / 2, cs * 0.92, t, this.pal.signal);
    }

    // subscribers
    for (const s of job.subs) {
      if (!job.cells[s.cell].ex) continue;
      const [x, y] = pos(s.cell);
      const bars = this.rules ? subBars(job, this.rules, sig, s.cell) : sig.bars[s.cell];
      const def = SUBS[s.id];
      const ok = bars >= 1 && (!def.minBars || bars >= def.minBars);
      const lit = ok;
      if (lit) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        const g = c.createRadialGradient(x + cs / 2, y + cs * 0.6, 0, x + cs / 2, y + cs * 0.6, cs * 0.6);
        g.addColorStop(0, hexA(this.pal.warm, 0.35));
        g.addColorStop(1, hexA(this.pal.warm, 0));
        c.fillStyle = g;
        c.fillRect(x - cs * 0.2, y - cs * 0.1, cs * 1.4, cs * 1.4);
        c.restore();
      }
      drawSub(c, s.id, x + cs / 2, y + cs * 0.58, cs * 0.84, { lit, dim: bars < 1 });
      // bar meter
      const mx = x + cs * 0.1, my = y + cs * 0.06, bw = cs * 0.09, gap = cs * 0.03;
      for (let k = 0; k < 5; k++) {
        const bh = cs * (0.06 + k * 0.035);
        const on = k < bars;
        const need = def.minBars && k < def.minBars;
        c.fillStyle = on ? (ok ? this.pal.signal : '#ff5a5a') : need ? 'rgba(255,90,90,0.35)' : 'rgba(255,255,255,0.18)';
        c.fillRect(mx + k * (bw + gap), my + cs * 0.2 - bh, bw, bh);
      }
      if (bars >= 5) {
        c.fillStyle = hexA('#ffffff', 0.6 + Math.sin(t * 6) * 0.3);
        c.beginPath(); c.arc(x + cs * 0.82, y + cs * 0.14, 2.5, 0, Math.PI * 2); c.fill();
      }
    }

    // placed parts
    for (const p of job.placed) {
      const [x, y] = pos(p.cell);
      const tx = this.sig.txs.find((q) => q.uid === p.uid);
      const offline = tx && !tx.online;
      if (PARTS[p.part].kind === 'tx' && !offline) {
        c.save();
        c.shadowColor = this.pal.signal;
        c.shadowBlur = 14;
        drawPart(c, p.part, x + cs / 2, y + cs / 2, cs * 0.82);
        c.restore();
      } else drawPart(c, p.part, x + cs / 2, y + cs / 2, cs * 0.82, { dim: !!offline });
      if (p.up) {
        c.fillStyle = '#7dff7a';
        c.font = `800 ${Math.round(cs * 0.3)}px Rubik, sans-serif`;
        c.textAlign = 'center';
        c.fillText('+', x + cs * 0.84, y + cs * 0.3);
      }
      if (tx && tx.online && PARTS[p.part].kind === 'tx') {
        c.fillStyle = '#000000aa';
        c.beginPath(); c.roundRect(x + cs * 0.02, y + cs * 0.68, cs * 0.34, cs * 0.3, 4); c.fill();
        c.fillStyle = this.pal.signal;
        c.font = `700 ${Math.round(cs * 0.24)}px "Space Mono", monospace`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(String(tx.power), x + cs * 0.19, y + cs * 0.84);
      }
      if (offline) {
        c.strokeStyle = '#ff5a5a';
        c.lineWidth = 3;
        c.beginPath(); c.moveTo(x + cs * 0.3, y + cs * 0.3); c.lineTo(x + cs * 0.7, y + cs * 0.7); c.moveTo(x + cs * 0.7, y + cs * 0.3); c.lineTo(x + cs * 0.3, y + cs * 0.7); c.stroke();
      }
      const life = PARTS[p.part].life;
      if (life && !(this.rules?.fw.has('hotspothero') && p.part === 'hotspot')) {
        c.fillStyle = '#ff8a3d';
        c.font = `700 ${Math.round(cs * 0.22)}px "Space Mono", monospace`;
        c.textAlign = 'right';
        c.textBaseline = 'top';
        c.fillText(`${life - p.age}`, x + cs - 3, y + 3);
      }
    }

    // preview ghost
    if (this.preview) {
      const [x, y] = pos(this.preview.cell);
      c.save();
      c.globalAlpha = 0.55 + Math.sin(t * 6) * 0.15;
      if (PARTS[this.preview.part].kind !== 'instant') drawPart(c, this.preview.part, x + cs / 2, y + cs / 2, cs * 0.82);
      c.restore();
      c.strokeStyle = this.preview.valid ? '#ffffff' : '#ff5a5a';
      c.lineWidth = 2.5;
      c.beginPath(); c.roundRect(x + 2, y + 2, cs - 4, cs - 4, 8); c.stroke();
    }

    // inspect / tutorial highlight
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

    // fog on top of the world
    c.setTransform(1, 0, 0, 1, sx * this.dpr, sy * this.dpr);
    c.drawImage(this.fogLayer, 0, 0);
    c.setTransform(this.dpr, 0, 0, this.dpr, sx * this.dpr, sy * this.dpr);

    // fx above fog
    this.drawFx(c);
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
