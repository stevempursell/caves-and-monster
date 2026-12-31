import { Rng } from './rng';
import type { Cell, Relay } from './types';
import { STRATA } from './content/strata';
import { CREATURES, SPAWNABLE } from './content/creatures';

export interface CaveGen {
  w: number;
  h: number;
  cells: Cell[];
  start: number;
  /** -1 in warden caves: the way down opens when the warden falls */
  exit: number;
  relays: Relay[];
  dead: number[];
  mobs: { id: string; cell: number }[];
}

export interface GenOpts {
  stratum: number;
  seed: number;
  quirk?: string;
  boss?: string;
  /** extra creatures (difficulty patch) */
  extraMobs?: number;
  tutorial?: boolean;
}

export const W = 7;
export const H = 9;
const O4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function generateCave(o: GenOpts): CaveGen {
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
  // where you climb in: near the bottom
  const ux = o.boss || o.tutorial ? 3 : rng.int(1, w - 2);
  const uy = h - 2;
  const start = idx(ux, uy);
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) if (inb(ux + dx, uy + dy)) rock[idx(ux + dx, uy + dy)] = false;

  // connectivity (4-neighbour) from start; join or fill isolated pockets
  const reach = (): Uint8Array => {
    const r = new Uint8Array(n);
    const q = [start];
    r[start] = 1;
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

  // the Bloom cannot move, so it must never sit in a pocket that its Sporelings can plug
  const lair = o.boss === 'bloom' ? clearing(rock, w, h, start) : -1;

  const cells: Cell[] = rock.map((r) => ({ t: r ? 'rock' : 'floor', seen: false }));
  const used = new Set<number>([start]);
  if (lair >= 0) used.add(lair);
  const open = (i: number) => cells[i].t !== 'rock' && cells[i].t !== 'crystal';
  // walking distance from the entrance
  const dist = new Array<number>(n).fill(-1);
  {
    const q = [start];
    dist[start] = 0;
    for (let qi = 0; qi < q.length; qi++) {
      const u = q[qi];
      for (const [dx, dy] of O4) {
        const nx = (u % w) + dx, ny = ((u / w) | 0) + dy;
        if (!inb(nx, ny)) continue;
        const v = idx(nx, ny);
        if (dist[v] < 0 && open(v)) { dist[v] = dist[u] + 1; q.push(v); }
      }
    }
  }
  const free = (minD = 0) => cells.map((_, i) => i).filter((i) => cells[i].t === 'floor' && !used.has(i) && !cells[i].poi && dist[i] >= minD);
  const touchesFloor = (i: number) => O4.filter(([dx, dy]) => inb((i % w) + dx, ((i / w) | 0) + dy) && dist[idx((i % w) + dx, ((i / w) | 0) + dy)] >= 0);
  const edgeDist = (i: number) => Math.min(...touchesFloor(i).map(([dx, dy]) => dist[idx((i % w) + dx, ((i / w) | 0) + dy)]));
  const man = (a: number, b: number) => Math.abs((a % w) - (b % w)) + Math.abs(((a / w) | 0) - ((b / w) | 0));

  // the way down: as far from the entrance as the cave allows, preferring the top
  let exit = -1;
  if (!o.boss) {
    let best = -1;
    for (let i = 0; i < n; i++) {
      if (dist[i] < 0 || i === start) continue;
      const score = dist[i] + (((i / w) | 0) <= 2 ? 3 : 0);
      if (score > best) { best = score; exit = i; }
    }
    used.add(exit);
  }

  // crystals in the walls
  const crystalRate = st.hazard === 'dead' ? 0.4 : st.hazard === 'mix' ? 0.2 : 0.06;
  for (let i = 0; i < n; i++) {
    if (cells[i].t === 'rock' && touchesFloor(i).length && rng.chance(crystalRate)) cells[i].t = 'crystal';
  }

  // relays stand in wall niches so they never block a passage
  const relays: Relay[] = [];
  const niches = () => cells.map((_, i) => i).filter((i) => cells[i].t === 'rock' && !cells[i].poi && touchesFloor(i).length > 0 && !relays.some((r) => man(r.cell, i) < 3));
  const addRelay = (pick: (c: number[]) => number | undefined, on: boolean) => {
    const c = pick(niches());
    if (c === undefined) return;
    cells[c].t = 'floor';
    relays.push({ cell: c, on });
  };
  const allOn = o.quirk === 'wired';
  const noneOn = o.quirk === 'unlit' || o.tutorial || o.boss === 'root';
  // one close to where you come in…
  addRelay((c) => rng.pick(c.filter((i) => edgeDist(i) >= 1 && edgeDist(i) <= 3)) ?? c[0], !noneOn);
  // …the rest deeper in
  const relayN = o.boss === 'root' ? 3 : o.tutorial ? 1 : 2 + (rng.chance(0.35) ? 1 : 0);
  for (let k = 1; k < relayN; k++) addRelay((c) => { const far = c.filter((i) => edgeDist(i) >= 4); return far.length ? rng.pick(far) : c.length ? rng.pick(c) : undefined; }, allOn);

  // things worth the detour
  const put = (poi: NonNullable<Cell['poi']>, minD: number) => {
    const opts = free(minD);
    if (!opts.length) return;
    cells[rng.pick(opts)].poi = poi;
  };
  const caches = o.tutorial ? 1 : 2 + (o.quirk === 'packed' ? 1 : 0) - (o.quirk === 'quiet' ? 1 : 0) + (o.boss ? -1 : 0);
  for (let k = 0; k < caches; k++) put('cache', 3);
  const packets = (o.quirk === 'archive' ? 2 : 0) + (o.tutorial || rng.chance(0.6) ? 1 : 0);
  for (let k = 0; k < packets; k++) put('packet', 4);
  if (!o.boss && !o.tutorial && rng.chance(0.18)) put('spring', 4);
  if (!o.boss && !o.tutorial && (o.quirk === 'locals' || rng.chance(0.3))) put('local', 3);
  const geodes = o.quirk === 'geodes' ? 5 : o.tutorial ? 1 : rng.int(1, 2);
  const walls = rng.shuffle(cells.map((_, i) => i).filter((i) => cells[i].t === 'rock' && touchesFloor(i).length > 0));
  for (let k = 0; k < geodes && k < walls.length; k++) cells[walls[k]].poi = 'geode';

  // hazards
  const dead: number[] = [];
  if (!o.tutorial) {
    const hz = st.hazard;
    const mossN = o.boss === 'bloom' ? 8 : hz === 'moss' ? 5 : hz === 'mix' ? 2 : 0;
    for (let k = 0; k < mossN; k++) {
      const opts = free(2).filter((i) => !cells[i].moss);
      if (!opts.length) break;
      cells[rng.pick(opts)].moss = true;
    }
    const ventN = o.boss === 'auditor' ? 4 : hz === 'vent' ? 3 : hz === 'mix' ? 2 : 0;
    for (let k = 0; k < ventN; k++) {
      const opts = free(2).filter((i) => !cells[i].moss);
      if (!opts.length) break;
      cells[rng.pick(opts)].t = 'vent';
    }
    const deadN = o.boss === 'silence' ? 0 : hz === 'dead' ? 2 : hz === 'mix' ? 1 : 0;
    for (let k = 0; k < deadN; k++) {
      const opts = free(3);
      if (!opts.length) break;
      const c = rng.pick(opts);
      for (let i = 0; i < n; i++) if (man(i, c) <= 1 && !dead.includes(i)) dead.push(i);
    }
  }

  // inhabitants
  const mobs: { id: string; cell: number }[] = [];
  const spawn = (id: string, minD: number, pick?: (c: number[]) => number) => {
    let opts = free(minD).filter((i) => cells[i].t === 'floor' && !mobs.some((m) => m.cell === i));
    if (!opts.length) opts = free(2).filter((i) => !mobs.some((m) => m.cell === i));
    if (!opts.length) return;
    const c = pick ? pick(opts) : rng.pick(opts);
    mobs.push({ id, cell: c });
  };
  const farthest = (c: number[]) => c.reduce((a, b) => (dist[b] > dist[a] ? b : a), c[0]);
  if (o.tutorial) {
    spawn('grub', 5, farthest);
  } else if (o.boss) {
    if (lair >= 0) mobs.push({ id: o.boss, cell: lair });
    else spawn(o.boss, 5, o.boss === 'root' ? (c) => c.reduce((a, b) => (man(b, idx(3, 3)) < man(a, idx(3, 3)) ? b : a), c[0]) : farthest);
    if (o.boss === 'quorum') {
      // the other members sit as near the first as they can
      const chair = mobs[0].cell;
      for (let k = 1; k < CREATURES.quorum.pack!; k++) spawn('quorum', 4, (c) => c.reduce((a, b) => (man(b, chair) < man(a, chair) ? b : a), c[0]));
    }
    const adds = { hoarder: 1, sergeant: 1, root: 0, quorum: 0 }[o.boss] ?? 2;
    for (let k = 0; k < adds; k++) spawn(rng.weighted(SPAWNABLE, (id) => CREATURES[id].w[o.stratum]), 4);
  } else {
    const count = Math.max(1, st.mobs + (o.quirk === 'packed' ? 2 : 0) - (o.quirk === 'quiet' ? 1 : 0) + (o.extraMobs ?? 0) + (rng.chance(0.4) ? 1 : 0));
    for (let k = 0; k < count; k++) spawn(rng.weighted(SPAWNABLE, (id) => CREATURES[id].w[o.stratum]), 4);
  }
  return { w, h, cells, start, exit, relays, dead, mobs };
}

/**
 * Opens a clearing for something rooted, and returns its middle: floor on all eight sides, and no single cell on the
 * way there that has to be passed. Of the places in the far part of the cave, takes the one that needs the least digging.
 */
function clearing(rock: boolean[], w: number, h: number, start: number): number {
  const around = (i: number) => {
    const out: number[] = [];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = (i % w) + dx, y = ((i / w) | 0) + dy;
        if (x >= 0 && y >= 0 && x < w && y < h) out.push(y * w + x);
      }
    return out;
  };
  const reaches = (r: boolean[], to: number, without: number) => {
    const seen = new Set([start]);
    for (const u of seen)
      for (const v of [u % w ? u - 1 : -1, u % w < w - 1 ? u + 1 : -1, u - w, u + w])
        if (v >= 0 && v < r.length && !r[v] && v !== without) seen.add(v);
    return seen.has(to);
  };
  let best: boolean[] = rock, spot = -1, least = Infinity;
  for (let y = 1; y <= 3; y++)
    for (let x = 1; x < w - 1; x++) {
      const at = y * w + x, r = rock.slice();
      const dig = (i: number) => { for (const v of around(i)) r[v] = false; };
      dig(at);
      if (!reaches(r, at, -1)) continue; // a hole in solid rock
      // widen the cave around every cell that everything has to squeeze through
      for (let i = 0; i < r.length; i++) if (!r[i] && i !== at && i !== start && !reaches(r, at, i)) { dig(i); i = -1; }
      const dug = r.filter((q, i) => q !== rock[i]).length;
      if (dug < least) { least = dug; best = r; spot = at; }
    }
  best.forEach((q, i) => (rock[i] = q));
  return spot;
}

export function caveName(stratum: number, rng: Rng): string {
  const st = STRATA[stratum];
  return `${rng.pick(st.adj)} ${rng.pick(st.noun)}`;
}
