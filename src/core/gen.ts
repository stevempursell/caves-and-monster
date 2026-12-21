import { Rng } from './rng';
import type { Cell, Sub } from './types';
import { STRATA } from './content/strata';
import { SUBS, SUB_IDS } from './content/subscribers';

export interface BoardGen {
  w: number;
  h: number;
  cells: Cell[];
  uplink: number;
  subs: Sub[];
  dead: number[];
}

export interface GenOpts {
  stratum: number;
  seed: number;
  quirk?: string;
  boss?: string;
  jobIndex: number;
  tutorial?: boolean;
}

export const W = 7;
export const H = 9;

export function generateBoard(o: GenOpts): BoardGen {
  const rng = new Rng(o.seed);
  const st = STRATA[o.stratum];
  const w = W, h = H, n = w * h;
  const idx = (x: number, y: number) => y * w + x;
  const inb = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h;
  let rock = new Array<boolean>(n);
  const rate = st.rockRate + (o.quirk === 'cramped' ? 0.08 : 0);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const border = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      rock[idx(x, y)] = rng.chance(border ? Math.min(0.85, rate + 0.2) : rate);
    }
  for (let it = 0; it < 2; it++) {
    const nr = rock.slice();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let c = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = x + dx, ny = y + dy;
            if (!inb(nx, ny) || rock[idx(nx, ny)]) c++;
          }
        if (c >= 5) nr[idx(x, y)] = true;
        else if (c <= 2) nr[idx(x, y)] = false;
      }
    rock = nr;
  }
  // uplink
  const ux = o.boss === 'root' ? 3 : o.tutorial ? 3 : rng.int(1, w - 2);
  const uy = o.boss === 'root' ? 4 : h - 2;
  const uplink = idx(ux, uy);
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) if (inb(ux + dx, uy + dy)) rock[idx(ux + dx, uy + dy)] = false;

  // connectivity (4-neighbour) from uplink; join or fill isolated pockets
  const reach = (): Uint8Array => {
    const r = new Uint8Array(n);
    const q = [uplink];
    r[uplink] = 1;
    while (q.length) {
      const u = q.pop()!;
      const x = u % w, y = (u / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (!inb(nx, ny)) continue;
        const v = idx(nx, ny);
        if (!r[v] && !rock[v]) { r[v] = 1; q.push(v); }
      }
    }
    return r;
  };
  for (let guard = 0; guard < 20; guard++) {
    const r = reach();
    let target = -1;
    for (let i = 0; i < n; i++) if (!rock[i] && !r[i]) { target = i; break; }
    if (target < 0) break;
    // carve an L path from target to the nearest reached cell
    let bestD = 1e9, bx = 0, by = 0;
    const tx = target % w, ty = (target / w) | 0;
    for (let i = 0; i < n; i++)
      if (r[i]) {
        const x = i % w, y = (i / w) | 0;
        const d = Math.abs(x - tx) + Math.abs(y - ty);
        if (d < bestD) { bestD = d; bx = x; by = y; }
      }
    if (bestD > 4) {
      // too far: fill pocket
      const pocket = [target];
      const seen = new Set(pocket);
      while (pocket.length) {
        const u = pocket.pop()!;
        rock[u] = true;
        const x = u % w, y = (u / w) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const v = idx(x + dx, y + dy);
          if (inb(x + dx, y + dy) && !rock[v] && !r[v] && !seen.has(v)) { seen.add(v); pocket.push(v); }
        }
      }
      continue;
    }
    let x = tx, y = ty;
    while (x !== bx) { rock[idx(x, y)] = false; x += Math.sign(bx - x); }
    while (y !== by) { rock[idx(x, y)] = false; y += Math.sign(by - y); }
  }
  // ensure enough room
  const minFloor = Math.floor(n * (o.quirk === 'cramped' ? 0.46 : 0.55));
  for (let guard = 0; guard < 200; guard++) {
    const fl = rock.filter((r) => !r).length;
    if (fl >= minFloor) break;
    const r = reach();
    const cands: number[] = [];
    for (let i = 0; i < n; i++) {
      if (!rock[i]) continue;
      const x = i % w, y = (i / w) | 0;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inb(x + dx, y + dy) && r[idx(x + dx, y + dy)])) cands.push(i);
    }
    if (!cands.length) break;
    rock[rng.pick(cands)] = false;
  }

  const cells: Cell[] = rock.map((r) => ({ t: r ? 'rock' : 'floor', ex: false }));
  const dist = (a: number, b: number) => Math.max(Math.abs((a % w) - (b % w)), Math.abs(((a / w) | 0) - ((b / w) | 0)));
  const used = new Set<number>([uplink]);
  const floorCells = () => cells.map((c, i) => i).filter((i) => cells[i].t === 'floor' && !used.has(i));

  // crystals
  const crystalRate = st.hazard === 'dead' ? 0.4 : st.hazard === 'mix' ? 0.18 : 0.05;
  for (let i = 0; i < n; i++) {
    if (cells[i].t !== 'rock') continue;
    const x = i % w, y = (i / w) | 0;
    const touches = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inb(x + dx, y + dy) && !rock[idx(x + dx, y + dy)]);
    if (touches && rng.chance(crystalRate)) cells[i].t = 'crystal';
  }

  // subscribers
  const subs: Sub[] = [];
  let count = st.subs + (o.quirk === 'packed' ? 3 : 0) + (o.boss ? 1 : 0);
  if (o.tutorial) count = 6;
  const weights = (id: string) => {
    let wt = SUBS[id].w[o.stratum];
    if (o.quirk === 'vip' && (id === 'streamer' || id === 'server' || id === 'cafe')) wt *= 3;
    if (o.tutorial && id !== 'burrow' && id !== 'farm' && id !== 'cafe') wt = 0;
    return wt;
  };
  const placeSub = (id: string, minD: number, maxD: number) => {
    const opts = floorCells().filter((i) => {
      const d = dist(i, uplink);
      if (d < minD || d > maxD) return false;
      return !subs.some((s) => dist(s.cell, i) <= 1) || rng.chance(0.15);
    });
    if (!opts.length) return false;
    const c = rng.pick(opts);
    used.add(c);
    subs.push({ id, cell: c, streak: 0, paid: 0 });
    return true;
  };
  // two easy customers near the uplink so every district starts with a decision, not a wall
  placeSub('burrow', 2, 3);
  placeSub(rng.chance(0.5) ? 'farm' : 'burrow', 2, 4);
  let guard = 0;
  while (subs.length < count && guard++ < 60) {
    const id = rng.weighted(SUB_IDS, weights);
    placeSub(id, 2, 99);
  }

  // items
  const caches = (o.quirk === 'archive' ? 3 : 1) + (o.boss ? 1 : 0);
  for (let k = 0; k < caches; k++) {
    const opts = floorCells().filter((i) => dist(i, uplink) >= 4);
    if (!opts.length) break;
    const c = rng.pick(opts);
    cells[c].item = 'cache';
    used.add(c);
  }
  const geodes = o.quirk === 'geodes' ? 5 : rng.int(1, 2);
  const rockEdge = cells.map((c, i) => i).filter((i) => cells[i].t === 'rock' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
    const x = (i % w) + dx, y = ((i / w) | 0) + dy;
    return inb(x, y) && cells[idx(x, y)].t === 'floor';
  }));
  rng.shuffle(rockEdge);
  for (let k = 0; k < geodes && k < rockEdge.length; k++) cells[rockEdge[k]].item = 'geode';
  if (st.hazard === 'junk') {
    for (let k = geodes; k < geodes + 2 && k < rockEdge.length; k++) cells[rockEdge[k]].item = 'junk';
  }

  // hazards
  const dead: number[] = [];
  const quiet = o.quirk === 'quiet' || o.tutorial;
  if (!quiet) {
    const hz = st.hazard;
    const far = (d: number) => floorCells().filter((i) => dist(i, uplink) >= d && !cells[i].item);
    const mossN = o.boss === 'bloom' ? 7 : hz === 'moss' ? 2 : hz === 'mix' ? 2 : 0;
    for (let k = 0; k < mossN; k++) {
      const opts = far(o.boss === 'bloom' ? 2 : 3);
      if (!opts.length) break;
      cells[rng.pick(opts)].moss = true;
    }
    // moss may also sit under subscribers: let one seed spread once
    const ventN = o.boss === 'audit' ? 6 : hz === 'vent' ? 3 : hz === 'mix' ? 2 : 0;
    for (let k = 0; k < ventN; k++) {
      const opts = far(2).filter((i) => !cells[i].moss);
      if (!opts.length) break;
      const c = rng.pick(opts);
      cells[c].t = 'vent';
      used.add(c);
    }
    const deadN = o.boss === 'silence' ? 3 : hz === 'dead' ? 2 : hz === 'mix' ? 1 : 0;
    for (let k = 0; k < deadN; k++) {
      const opts = far(3).filter((i) => !dead.includes(i));
      if (!opts.length) break;
      dead.push(rng.pick(opts));
    }
  }
  return { w, h, cells, uplink, subs, dead };
}

export function districtName(stratum: number, rng: Rng): string {
  const st = STRATA[stratum];
  return `${rng.pick(st.adj)} ${rng.pick(st.noun)}`;
}
