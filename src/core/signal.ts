// The Hum: signal spreads from live relays through open cave, fades with distance, and is blocked by rock.
// It is a terrain layer: the Bars where you stand power your Tech cards and several Apps.
import type { CaveState } from './types';

/** Per-run context that modifies rules (installed apps, explorer, difficulty patch). */
export interface Ctx {
  apps: Set<string>;
  /** level of each installed app; 1 if missing */
  lv?: Record<string, number>;
  explorer: string;
  patch: number;
}

/** Level of an app: 0 if it is not installed. */
export const lvl = (ctx: Ctx, id: string) => (ctx.apps.has(id) ? ctx.lv?.[id] ?? 1 : 0);
/** The value an app has at its level, 0 if it is not installed. */
export const at = (ctx: Ctx, id: string, values: number[]) => (ctx.apps.has(id) ? values[Math.min(values.length, lvl(ctx, id)) - 1] : 0);

export const NB8 = [
  [-1, -1], [0, -1], [1, -1],
  [-1, 0], [1, 0],
  [-1, 1], [0, 1], [1, 1],
] as const;
export const NB4 = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

type Grid = { w: number; h: number };

export function xy(g: Grid, i: number): [number, number] {
  return [i % g.w, Math.floor(i / g.w)];
}
export function manhattan(g: Grid, a: number, b: number): number {
  return Math.abs((a % g.w) - (b % g.w)) + Math.abs(Math.floor(a / g.w) - Math.floor(b / g.w));
}
export function neighbors4(g: Grid, i: number): number[] {
  const x = i % g.w, y = Math.floor(i / g.w);
  const out: number[] = [];
  for (const [dx, dy] of NB4) {
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < g.w && ny < g.h) out.push(ny * g.w + nx);
  }
  return out;
}

export interface Source {
  cell: number;
  power: number;
  kind: 'relay' | 'hotspot';
}

export interface SignalResult {
  bars: number[];
  strength: Float32Array;
  sources: Source[];
}

const SQ = 1.5;
export const RELAY_POWER = 4;

/** Flood from a source. Returns strength per cell (0 where < 1). */
export function flood(cave: CaveState, src: number, power: number, dead: Set<number>): Float32Array {
  const n = cave.w * cave.h;
  const best = new Float32Array(n).fill(-1);
  // board is 63 cells: an O(n²) scan is fine and allocation-light
  const done = new Uint8Array(n);
  best[src] = power;
  for (;;) {
    let u = -1, bu = 0;
    for (let i = 0; i < n; i++) if (!done[i] && best[i] >= 1 && best[i] > bu) { bu = best[i]; u = i; }
    if (u < 0) break;
    done[u] = 1;
    const ux = u % cave.w, uy = (u / cave.w) | 0;
    for (const [dx, dy] of NB8) {
      const nx = ux + dx, ny = uy + dy;
      if (nx < 0 || ny < 0 || nx >= cave.w || ny >= cave.h) continue;
      const v = ny * cave.w + nx;
      if (done[v]) continue;
      const cv = cave.cells[v];
      if (cv.t === 'rock') continue;
      const diag = dx !== 0 && dy !== 0;
      if (diag) {
        // no corner cutting between two rocks
        const a = cave.cells[uy * cave.w + nx].t === 'rock';
        const b = cave.cells[ny * cave.w + ux].t === 'rock';
        if (a && b) continue;
      }
      let cost = diag ? SQ : 1;
      if (cv.t === 'crystal') cost *= 0.5; // crystal carries the Hum
      if (cv.moss) cost += 1;
      if (dead.has(v)) cost += 1.5;
      const s = bu - cost;
      if (s > best[v]) best[v] = s;
    }
  }
  for (let i = 0; i < n; i++) if (best[i] < 1 || dead.has(i)) best[i] = 0;
  return best;
}

/** Cells where nothing carries: fixed dead air plus the Silence's aura. */
export function deadCells(cave: CaveState): Set<number> {
  const dead = new Set(cave.dead);
  for (const m of cave.mobs) {
    if (m.id !== 'silence') continue;
    for (let i = 0; i < cave.w * cave.h; i++) if (manhattan(cave, i, m.cell) <= 2) dead.add(i);
  }
  return dead;
}

export function sourcesOf(cave: CaveState, ctx: Ctx): Source[] {
  const out: Source[] = [];
  const bonus = lvl(ctx, 'meshproto');
  for (const r of cave.relays) if (r.on) out.push({ cell: r.cell, power: RELAY_POWER + bonus, kind: 'relay' });
  for (const d of cave.deploys) if (d.kind === 'hotspot') out.push({ cell: d.cell, power: d.v, kind: 'hotspot' });
  return out;
}

export function computeSignal(cave: CaveState, ctx: Ctx): SignalResult {
  const n = cave.w * cave.h;
  const dead = deadCells(cave);
  const sources = sourcesOf(cave, ctx);
  const strength = new Float32Array(n);
  for (const s of sources) {
    const f = flood(cave, s.cell, s.power, dead);
    for (let i = 0; i < n; i++) if (f[i] > strength[i]) strength[i] = f[i];
  }
  const bars = new Array<number>(n);
  for (let i = 0; i < n; i++) bars[i] = Math.min(5, Math.floor(strength[i] + 1e-6));
  return { bars, strength, sources };
}
