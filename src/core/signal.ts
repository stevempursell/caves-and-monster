import type { JobState, Placed } from './types';
import { PARTS, partPower } from './content/parts';

/** Per-run context that modifies rules (firmware, technician). */
export interface Ctx {
  fw: Set<string>;
  tech: string;
  runPings: number;
  kitSize: number;
}

export const NB8 = [
  [-1, -1], [0, -1], [1, -1],
  [-1, 0], [1, 0],
  [-1, 1], [0, 1], [1, 1],
] as const;

export function xy(job: { w: number }, i: number): [number, number] {
  return [i % job.w, Math.floor(i / job.w)];
}

export function neighbors8(job: { w: number; h: number }, i: number): number[] {
  const x = i % job.w, y = Math.floor(i / job.w);
  const out: number[] = [];
  for (const [dx, dy] of NB8) {
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < job.w && ny < job.h) out.push(ny * job.w + nx);
  }
  return out;
}

export function cheb(job: { w: number }, a: number, b: number): number {
  const [ax, ay] = xy(job, a), [bx, by] = xy(job, b);
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

export function isTx(p: Placed): boolean {
  return PARTS[p.part].kind === 'tx';
}

export interface TxInfo {
  uid: number; // -1 = uplink
  cell: number;
  power: number;
  online: boolean;
  hop: number;
  passRock: boolean;
  field: Float32Array;
}

export interface SignalResult {
  bars: number[];
  strength: Float32Array;
  cover: number[];
  best: number[]; // tx index into txs, -1 none
  txs: TxInfo[];
}

export function sporeGrowth(ctx: Ctx): number {
  return (ctx.fw.has('culture') ? 2 : 1) + (ctx.tech === 'myco' ? 1 : 0);
}

/** Effective power of a placed transmitter in the current job state. */
export function txPower(job: JobState, ctx: Ctx, p: Placed): number {
  let pw = partPower(p.part, p.up);
  if (p.part === 'spore') pw = Math.min(p.up ? 7 : 6, pw + p.age * sporeGrowth(ctx));
  if (p.part === 'mesh') {
    const others = job.placed.filter((q) => q.part === 'mesh' && q.uid !== p.uid).length;
    pw += Math.min(3, others);
  }
  const nb = neighbors8(job, p.cell);
  for (const q of job.placed) {
    if (q.part === 'booster' && nb.includes(q.cell)) pw += q.up ? 2 : 1;
  }
  for (const n of nb) {
    const c = job.cells[n];
    if (c.t === 'vent' && !c.capped) pw += ctx.fw.has('heatsink') ? 1 : p.part === 'spore' && ctx.tech === 'myco' ? 0 : -1;
  }
  if (ctx.fw.has('redundant')) {
    const adjTx = n8has(nb, job.uplink) || job.placed.some((q) => q.uid !== p.uid && isTx(q) && nb.includes(q.cell));
    if (adjTx) pw += 1;
  }
  pw += job.overclock;
  return Math.max(0, pw);
}

function n8has(nb: number[], c: number) {
  return nb.includes(c);
}

export function uplinkPower(job: JobState, ctx: Ctx): number {
  return Math.max(1, job.uplinkPower + (ctx.fw.has('fiber') ? 2 : 0) + job.overclock);
}

const SQ = 1.5;

/** Dijkstra flood from a source. Returns strength per cell (0 where < 1). */
export function flood(job: JobState, ctx: Ctx, src: number, power: number, passRock: boolean): Float32Array {
  const n = job.w * job.h;
  const best = new Float32Array(n).fill(-1);
  const dead = new Set(job.dead);
  // tiny binary-heap-free Dijkstra: board is ≤ 81 cells, an O(n^2) scan is fine and allocation-light
  const done = new Uint8Array(n);
  best[src] = power;
  for (;;) {
    let u = -1, bu = 0;
    for (let i = 0; i < n; i++) if (!done[i] && best[i] >= 1 && best[i] > bu) { bu = best[i]; u = i; }
    if (u < 0) break;
    done[u] = 1;
    const ux = u % job.w, uy = (u / job.w) | 0;
    for (const [dx, dy] of NB8) {
      const nx = ux + dx, ny = uy + dy;
      if (nx < 0 || ny < 0 || nx >= job.w || ny >= job.h) continue;
      const v = ny * job.w + nx;
      if (done[v]) continue;
      const cv = job.cells[v];
      const diag = dx !== 0 && dy !== 0;
      if (diag && !passRock) {
        // no corner cutting between two rocks
        const a = job.cells[uy * job.w + nx].t === 'rock';
        const b = job.cells[ny * job.w + ux].t === 'rock';
        if (a && b) continue;
      }
      let cost = diag ? SQ : 1;
      if (cv.t === 'rock') {
        if (!passRock) continue;
        cost += 1;
      } else if (cv.t === 'crystal') {
        cost = ctx.fw.has('lattice') ? 0.01 : cost * 0.5;
      }
      if (cv.moss) cost += 1;
      if (dead.has(v)) cost += 1.5;
      const s = bu - cost;
      if (s > best[v]) best[v] = s;
    }
  }
  for (let i = 0; i < n; i++) if (best[i] < 1) best[i] = 0;
  // rock cells never hold usable signal themselves
  for (let i = 0; i < n; i++) if (job.cells[i].t === 'rock') best[i] = 0;
  for (const d of dead) best[d] = 0;
  return best;
}

export function computeSignal(job: JobState, ctx: Ctx): SignalResult {
  const n = job.w * job.h;
  const tunneling = ctx.fw.has('tunneling');
  const txs: TxInfo[] = [];
  const up: TxInfo = { uid: -1, cell: job.uplink, power: uplinkPower(job, ctx), online: true, hop: 0, passRock: tunneling, field: new Float32Array(n) };
  up.field = flood(job, ctx, up.cell, up.power, up.passRock);
  txs.push(up);
  const pending: TxInfo[] = [];
  for (const p of job.placed) {
    if (!isTx(p)) continue;
    const pw = txPower(job, ctx, p);
    pending.push({ uid: p.uid, cell: p.cell, power: pw, online: false, hop: 0, passRock: tunneling || p.part === 'dish', field: new Float32Array(n) });
  }
  const strength = new Float32Array(up.field);
  const best = new Array<number>(n).fill(-1);
  for (let i = 0; i < n; i++) if (up.field[i] >= 1) best[i] = 0;
  let changed = true;
  while (changed) {
    changed = false;
    for (const t of pending) {
      if (t.online) continue;
      if (strength[t.cell] >= 1) {
        t.online = true;
        const via = best[t.cell];
        t.hop = (via >= 0 ? txs[via].hop : 0) + 1;
        t.field = flood(job, ctx, t.cell, t.power, t.passRock);
        txs.push(t);
        const ti = txs.length - 1;
        for (let i = 0; i < n; i++) {
          if (t.field[i] > strength[i]) {
            strength[i] = t.field[i];
            best[i] = ti;
          }
        }
        changed = true;
      }
    }
  }
  for (const t of pending) if (!t.online) txs.push(t);
  const bars = new Array<number>(n);
  const cover = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    bars[i] = Math.min(5, Math.floor(strength[i] + 1e-6));
    for (const t of txs) if (t.online && t.field[i] >= 1) cover[i]++;
  }
  return { bars, strength, cover, best, txs };
}
