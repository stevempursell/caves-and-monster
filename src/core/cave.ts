// One cave of the expedition: movement, cards, creatures, light. Pure state transitions on CaveState.
// Nothing in the creature phase uses randomness, so the end of a turn can be forecast exactly.
import type { CardInst, CaveState, Deploy, DeployKind, Mob, Relay } from './types';
import { Rng } from './rng';
import type { CaveGen } from './gen';
import { CARDS, FAMILIES, cardCost, cardRange, cardV } from './content/cards';
import { CREATURES } from './content/creatures';
import { at, computeSignal, lvl, manhattan, neighbors4, type Ctx, type SignalResult } from './signal';

/** Loose event record for the UI to animate. */
export interface CaveEvent {
  t:
    | 'move' | 'reveal' | 'wake' | 'pickup' | 'relay' | 'hit' | 'kill' | 'hurt' | 'block' | 'heal' | 'draw'
    | 'stun' | 'push' | 'poison' | 'docile' | 'deploy' | 'expire' | 'mobmove' | 'mobattack' | 'spawn' | 'dig'
    | 'beam' | 'aim' | 'photo' | 'backup' | 'light' | 'gain' | 'drain' | 'won' | 'dead' | 'lore' | 'text' | 'dark' | 'cleared' | 'hat' | 'steal' | 'snuff' | 'ring';
  cell?: number;
  to?: number;
  n?: number;
  uid?: number;
  id?: string;
  cells?: number[];
  text?: string;
  on?: boolean;
}

export const MAX_BARS = 8;
const DARK_VISION = 1;

// ---------------------------------------------------------------- queries

export function mobAt(cave: CaveState, cell: number): Mob | undefined {
  return cave.mobs.find((m) => m.cell === cell);
}
export function relayAt(cave: CaveState, cell: number): Relay | undefined {
  return cave.relays.find((r) => r.cell === cell);
}
export function deployAt(cave: CaveState, cell: number): Deploy | undefined {
  return cave.deploys.find((d) => d.cell === cell);
}
const blocksWay = (d: Deploy) => d.kind === 'hotspot' || d.kind === 'decoy';

/** Ground something could stand on (ignores who is standing there). */
export function walkable(cave: CaveState, cell: number): boolean {
  const c = cave.cells[cell];
  return (c.t === 'floor' || c.t === 'vent') && !relayAt(cave, cell);
}
/** Walkable and nobody / nothing solid there. */
export function free(cave: CaveState, cell: number): boolean {
  if (!walkable(cave, cell) || cell === cave.pos || mobAt(cave, cell)) return false;
  const d = deployAt(cave, cell);
  return !d || !blocksWay(d);
}

export function exitOpen(cave: CaveState): boolean {
  if (cave.exit < 0) return false;
  return cave.quirk !== 'gate' || !!cave.unsealed || cave.relays.every((r) => r.on);
}
/** Somewhere you could leave from: the way down once it is open, or the hole the last creature left. */
export function wayDown(cave: CaveState, cell = cave.pos): boolean {
  return cell === cave.hole || (cell === cave.exit && exitOpen(cave));
}

/** How many squares in from the edge of the map a cell is. */
const ringOf = (cave: CaveState, cell: number) => {
  const x = cell % cave.w, y = Math.floor(cell / cave.w);
  return Math.min(x, y, cave.w - 1 - x, cave.h - 1 - y);
};
/** Turns the dark takes to swallow the whole map. */
export const darkRings = (cave: CaveState) => Math.ceil(Math.min(cave.w, cave.h) / 2);

/** Swallowed by the dark, which closes in by one ring for every turn the lamp has been out. */
export function inDark(cave: CaveState, cell: number, turns = cave.darkTurns): boolean {
  if (turns <= 0 || ringOf(cave, cell) >= turns) return false;
  // daylight of a sort comes up through the hole
  return cave.hole === undefined || manhattan(cave, cell, cave.hole) > 1;
}
/** HP a dark square costs to walk into. */
const darkStep = (cave: CaveState, ctx: Ctx, cell: number) => (inDark(cave, cell) && !ctx.apps.has('darkmode') ? 1 : 0);
/** HP a dark square costs to end a turn in: 1, then more each turn once there is no light left anywhere. */
export function darkBite(cave: CaveState, ctx: Ctx, cell = cave.pos): number {
  if (!inDark(cave, cell)) return 0;
  return lvl(ctx, 'darkmode') >= 2 ? 1 : Math.max(1, cave.darkTurns - darkRings(cave) + 1);
}
/** More lamp oil. If the dark is already closing in, it is also pushed back a ring. */
function addLight(cave: CaveState, n: number, ev: CaveEvent[]) {
  cave.light += n;
  if (cave.darkTurns > 0) cave.darkTurns--;
  ev.push({ t: 'light', n });
}

export function lineOfSight(cave: CaveState, a: number, b: number): boolean {
  let x0 = a % cave.w, y0 = Math.floor(a / cave.w);
  const x1 = b % cave.w, y1 = Math.floor(b / cave.w);
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    if (x0 === x1 && y0 === y1) return true;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x0 += sx; }
    if (e2 < dx) { err += dx; y0 += sy; }
    if (x0 === x1 && y0 === y1) return true;
    const t = cave.cells[y0 * cave.w + x0].t;
    if (t === 'rock' || t === 'crystal') return false;
  }
}

/** Bars where you stand, with everything that modifies them. Tech needs at least 1. */
export function playerBars(cave: CaveState, ctx: Ctx, sig?: SignalResult): number {
  let b = (sig ?? computeSignal(cave, ctx)).bars[cave.pos];
  const plan = lvl(ctx, 'unlimited');
  if (plan && b >= (plan === 1 ? 2 : 1)) b += plan === 3 ? 2 : 1;
  if (b === 0) b = lvl(ctx, 'roaming');
  if (ctx.explorer === 'cantor') b += 1;
  return Math.min(MAX_BARS, b + cave.boost);
}

export function visionRadius(cave: CaveState, ctx: Ctx): number {
  if (cave.light <= 0) return DARK_VISION;
  return 2 + lvl(ctx, 'torch');
}

function enterCost(cave: CaveState, cell: number): number {
  return cave.cells[cell].moss ? 2 : 1;
}

export interface Reach {
  /** Steps to get there */
  cost: Map<number, number>;
  /** the cells walked, in order */
  path: Map<number, number[]>;
  /** HP the dark takes on the way */
  hurt: Map<number, number>;
}

/** Cells you can walk to with the Steps you have left, by the way that costs the least HP, then the fewest Steps. */
export function reachable(cave: CaveState, ctx: Ctx, budget = cave.steps): Reach {
  interface Way { cell: number; steps: number; hurt: number; from?: Way }
  const best = new Map<number, Way>();
  // the ways that take exactly `k` Steps, for every k; a longer way is kept only if it hurts less
  const at: Map<number, Way>[] = Array.from({ length: budget + 1 }, () => new Map());
  at[0].set(cave.pos, { cell: cave.pos, steps: 0, hurt: 0 });
  for (let k = 0; k <= budget; k++) {
    for (const w of at[k].values()) {
      const b = best.get(w.cell);
      if (b && b.hurt <= w.hurt) continue;
      best.set(w.cell, w);
      for (const v of neighbors4(cave, w.cell)) {
        if (!free(cave, v) || !cave.cells[v].seen) continue;
        const steps = k + enterCost(cave, v);
        if (steps > budget) continue;
        const n: Way = { cell: v, steps, hurt: w.hurt + darkStep(cave, ctx, v), from: w };
        const o = at[steps].get(v);
        if (!o || n.hurt < o.hurt) at[steps].set(v, n);
      }
    }
  }
  const out: Reach = { cost: new Map(), path: new Map(), hurt: new Map() };
  for (const [cell, w] of best) {
    const path: number[] = [];
    for (let x: Way = w; x.from; x = x.from) path.unshift(x.cell);
    out.cost.set(cell, w.steps);
    out.path.set(cell, path);
    out.hurt.set(cell, w.hurt);
  }
  return out;
}

export type TapAction = { kind: 'move'; cost: number; hurt: number } | { kind: 'relay'; cost: number } | { kind: 'geode'; cost: number };

/** What tapping each cell would do right now (no card selected). */
export function tapActions(cave: CaveState, ctx: Ctx): Map<number, TapAction> {
  const out = new Map<number, TapAction>();
  if (cave.phase !== 'play') return out;
  const r = reachable(cave, ctx);
  for (const [cell, cost] of r.cost) if (cell !== cave.pos) out.set(cell, { kind: 'move', cost, hurt: r.hurt.get(cell)! });
  for (const v of neighbors4(cave, cave.pos)) {
    const rl = relayAt(cave, v);
    if (rl && !rl.on && cave.steps >= 1) out.set(v, { kind: 'relay', cost: 1 });
    if (cave.cells[v].poi === 'geode' && cave.steps >= 2) out.set(v, { kind: 'geode', cost: 2 });
  }
  return out;
}

// ---------------------------------------------------------------- light and discovery

function wake(cave: CaveState, ev: CaveEvent[]): boolean {
  let any = false;
  for (const m of cave.mobs) {
    if (!m.awake && cave.cells[m.cell].seen) {
      m.awake = true;
      any = true;
      ev.push({ t: 'wake', uid: m.uid, cell: m.cell, id: m.id });
    }
  }
  return any;
}

/** Lamp light: spreads along open ground, shows the walls beside it. */
export function lookAround(cave: CaveState, from: number, radius: number, ev: CaveEvent[]): boolean {
  const seen: number[] = [];
  const mark = (i: number) => { if (!cave.cells[i].seen) { cave.cells[i].seen = true; seen.push(i); } };
  const dist = new Map<number, number>([[from, 0]]);
  const q = [from];
  mark(from);
  for (let qi = 0; qi < q.length; qi++) {
    const u = q[qi];
    const d = dist.get(u)!;
    for (const v of neighbors4(cave, u)) {
      mark(v);
      const t = cave.cells[v].t;
      if (t === 'rock' || t === 'crystal' || dist.has(v) || d + 1 > radius) continue;
      dist.set(v, d + 1);
      q.push(v);
    }
  }
  if (seen.length) ev.push({ t: 'reveal', cells: seen });
  return wake(cave, ev);
}

/** Bright light from above (flares, relays coming on): everything within a radius. */
export function illuminate(cave: CaveState, center: number, radius: number, ev: CaveEvent[]) {
  const seen: number[] = [];
  for (let i = 0; i < cave.cells.length; i++) {
    if (!cave.cells[i].seen && manhattan(cave, i, center) <= radius) { cave.cells[i].seen = true; seen.push(i); }
  }
  if (seen.length) ev.push({ t: 'reveal', cells: seen });
  wake(cave, ev);
}

// ---------------------------------------------------------------- piles

export function drawCards(cave: CaveState, rng: Rng, n: number, ev?: CaveEvent[]) {
  let drawn = 0;
  for (let k = 0; k < n; k++) {
    if (!cave.draw.length) {
      if (!cave.discard.length) break;
      cave.draw = rng.shuffle(cave.discard);
      cave.discard = [];
    }
    if (cave.hand.length >= 10) break;
    cave.hand.push(cave.draw.pop()!);
    drawn++;
  }
  if (drawn && ev) ev.push({ t: 'draw', n: drawn });
}

// ---------------------------------------------------------------- damage

/** Standing close enough to a Parasol to be under it. */
export const sheltered = (cave: CaveState, m: Mob) => cave.mobs.some((x) => x !== m && x.id === 'parasol' && x.awake && manhattan(cave, x.cell, m.cell) <= 2);

function armorOf(cave: CaveState, m: Mob): number {
  return ownArmor(cave, m) + (sheltered(cave, m) ? 3 : 0);
}
function ownArmor(cave: CaveState, m: Mob): number {
  if (m.id === 'sergeant' && m.stun > 0) return 0;
  if (m.id === 'root') return 3 * cave.relays.filter((r) => !r.on).length;
  return CREATURES[m.id].armor ?? 0;
}

function killMob(cave: CaveState, ctx: Ctx, m: Mob, ev: CaveEvent[]) {
  cave.mobs = cave.mobs.filter((x) => x !== m);
  const def = CREATURES[m.id];
  const loot = def.loot + (def.loot > 0 ? lvl(ctx, 'filter') : 0) + (m.bag ?? 0);
  cave.found += loot;
  cave.kills++;
  ev.push({ t: 'kill', uid: m.uid, id: m.id, cell: m.cell, n: loot });
  if (def.boss && !cave.mobs.some((x) => CREATURES[x.id].boss)) {
    cave.phase = 'won';
    ev.push({ t: 'won' });
  } else if (!cave.boss && !cave.mobs.length && cave.phase === 'play') {
    // the floor gives way under the last of them
    cave.hole = m.cell;
    ev.push({ t: 'cleared', cell: m.cell });
  }
  if (m.id === 'gasbag' && cave.phase === 'play') {
    const cells = [m.cell, ...neighbors4(cave, m.cell).filter((c) => walkable(cave, c))];
    ev.push({ t: 'beam', uid: m.uid, cells, id: 'blast' });
    for (const x of [...cave.mobs]) if (cells.includes(x.cell)) hitMob(cave, ctx, x, BURST, ev, false);
    if (cells.includes(cave.pos)) hurt(cave, ctx, BURST, ev, { cause: 'a Gasbag' });
  }
}

const BURST = 5, SPLIT = 8;

/** Damage to a creature. `attack` = a card of yours (gets attack bonuses, soaked by armour). */
export function hitMob(cave: CaveState, ctx: Ctx, m: Mob, dmg: number, ev: CaveEvent[], attack = true, sig?: SignalResult): number {
  if (!cave.mobs.includes(m)) return 0;
  if (attack) {
    dmg += cave.might ?? 0;
    dmg += Math.min(at(ctx, 'streak', [2, 4, 6]), cave.kills);
    if (cave.light <= 0) dmg += at(ctx, 'darkmode', [2, 3]);
    if (ctx.apps.has('fivebars') && playerBars(cave, ctx, sig) >= 5) dmg *= at(ctx, 'fivebars', [1.5, 2]);
    dmg = Math.max(1, dmg - armorOf(cave, m));
  }
  dmg = Math.max(0, Math.round(dmg));
  if (!m.awake) m.awake = true;
  m.hp -= dmg;
  ev.push({ t: 'hit', uid: m.uid, cell: m.cell, n: dmg });
  if (m.hp <= 0) killMob(cave, ctx, m, ev);
  else if (m.id === 'custard' && dmg >= SPLIT && m.hp > 1) {
    const c = freeBeside(cave, m.cell);
    if (c >= 0) {
      const half = Math.floor(m.hp / 2);
      Object.assign(m, { id: 'dollop', hp: m.hp - half, maxHp: m.hp - half, atk: Math.ceil(m.atk * 0.6) });
      const n: Mob = { ...m, uid: cave.nextUid++, cell: c, hp: half, maxHp: half };
      cave.mobs.push(n);
      ev.push({ t: 'spawn', uid: n.uid, id: n.id, cell: c });
    }
  }
  return dmg;
}

function poisonMob(cave: CaveState, ctx: Ctx, m: Mob, n: number, ev: CaveEvent[]) {
  if (n <= 0 || !cave.mobs.includes(m)) return;
  n += lvl(ctx, 'culture') + (ctx.explorer === 'forager' ? 1 : 0);
  m.poison += n;
  m.awake = true;
  ev.push({ t: 'poison', uid: m.uid, cell: m.cell, n });
}

/** Wardens cannot be shoved about or stunned, except those that come in numbers. */
const steady = (m: Mob) => !!CREATURES[m.id].boss && !CREATURES[m.id].pack;

function stunMob(cave: CaveState, ctx: Ctx, m: Mob, turns: number, ev: CaveEvent[]) {
  if (steady(m) || !cave.mobs.includes(m)) return;
  m.stun = Math.max(m.stun, turns);
  ev.push({ t: 'stun', uid: m.uid, cell: m.cell });
  if (ctx.apps.has('strobe')) hitMob(cave, ctx, m, at(ctx, 'strobe', [2, 3, 5]), ev, false);
}

function springSnare(cave: CaveState, ctx: Ctx, m: Mob, ev: CaveEvent[]): boolean {
  const d = cave.deploys.find((x) => x.kind === 'snare' && x.cell === m.cell);
  if (!d) return false;
  cave.deploys = cave.deploys.filter((x) => x !== d);
  ev.push({ t: 'expire', id: 'snare', cell: d.cell });
  hitMob(cave, ctx, m, d.v, ev, false);
  if (cave.mobs.includes(m)) { m.stun = Math.max(m.stun, 1); ev.push({ t: 'stun', uid: m.uid, cell: m.cell }); }
  return true;
}

/** Push a creature directly away from `from`. Returns true if it slammed into something. */
function pushMob(cave: CaveState, ctx: Ctx, m: Mob, from: number, dist: number, slam: number, ev: CaveEvent[]): boolean {
  if (steady(m)) return false;
  const dx = (m.cell % cave.w) - (from % cave.w), dy = Math.floor(m.cell / cave.w) - Math.floor(from / cave.w);
  const sx = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0, sy = sx === 0 ? Math.sign(dy) : 0;
  const start = m.cell;
  let hit = false;
  for (let k = 0; k < dist; k++) {
    const nx = (m.cell % cave.w) + sx, ny = Math.floor(m.cell / cave.w) + sy;
    const v = ny * cave.w + nx;
    if (nx < 0 || ny < 0 || nx >= cave.w || ny >= cave.h || !free(cave, v)) { hit = true; break; }
    m.cell = v;
    if (springSnare(cave, ctx, m, ev)) break;
  }
  if (m.cell !== start) ev.push({ t: 'push', uid: m.uid, cell: start, to: m.cell });
  if (hit && slam > 0 && cave.mobs.includes(m)) {
    hitMob(cave, ctx, m, slam, ev, false);
    stunMob(cave, ctx, m, 1, ev);
  }
  return hit;
}

/** Damage to you. Block absorbs it unless `pierce`. */
export function hurt(cave: CaveState, ctx: Ctx, dmg: number, ev: CaveEvent[], o: { by?: Mob; melee?: boolean; pierce?: boolean; cause: string }) {
  if (cave.phase !== 'play' || dmg <= 0) return;
  if (!o.pierce) {
    if (!cave.hitThisTurn) dmg = Math.max(0, dmg - lvl(ctx, 'twofactor'));
    cave.hitThisTurn = true;
    const b = Math.min(cave.block, dmg);
    cave.block -= b;
    dmg -= b;
    if (b) ev.push({ t: 'block', n: b });
    // whatever Block did not stop
    if (dmg > 0 && cave.hat) {
      cave.hat = false;
      ev.push({ t: 'hat', n: dmg });
      dmg = 0;
    }
  }
  if (dmg > 0) {
    cave.hp -= dmg;
    ev.push({ t: 'hurt', n: dmg, cell: o.by?.cell, text: o.cause });
  }
  if (o.by && o.melee) {
    if (cave.spines) poisonMob(cave, ctx, o.by, cave.spines, ev);
    if (cave.thorns) hitMob(cave, ctx, o.by, cave.thorns, ev, false);
    if (ctx.apps.has('autoreply') && cave.mobs.includes(o.by)) hitMob(cave, ctx, o.by, at(ctx, 'autoreply', [2, 3, 5]), ev, false);
  }
  if (cave.hp <= 0) {
    if (ctx.apps.has('backup') && !cave.backupUsed) {
      cave.backupUsed = true;
      cave.hp = Math.min(cave.maxHp, 6);
      ev.push({ t: 'backup' });
    } else {
      cave.hp = 0;
      cave.phase = 'dead';
      ev.push({ t: 'dead', text: o.cause });
    }
  }
}

function heal(cave: CaveState, n: number, ev: CaveEvent[]) {
  const h = Math.min(n, cave.maxHp - cave.hp);
  cave.hp += h;
  ev.push({ t: 'heal', n: h });
}

// ---------------------------------------------------------------- relays, pickups, movement

export function switchRelay(cave: CaveState, ctx: Ctx, rng: Rng, r: Relay, ev: CaveEvent[]) {
  if (r.on) return;
  r.on = true;
  // once open, a sealed shaft stays open, whatever the dark does to the relays
  if (cave.relays.every((x) => x.on)) cave.unsealed = true;
  ev.push({ t: 'relay', cell: r.cell, on: true });
  illuminate(cave, r.cell, 2, ev);
  if (ctx.apps.has('admin')) {
    const n = at(ctx, 'admin', [3, 5, 5]);
    cave.block += n;
    ev.push({ t: 'gain', text: `+${n} Block` });
    if (lvl(ctx, 'admin') >= 3) drawCards(cave, rng, 1, ev);
  }
  if (ctx.apps.has('push')) {
    for (const m of [...cave.mobs]) if (manhattan(cave, m.cell, r.cell) <= 3) hitMob(cave, ctx, m, at(ctx, 'push', [3, 5, 8]), ev, false);
  }
}

function crackGeode(cave: CaveState, cell: number, ev: CaveEvent[]) {
  const q = 6 + cave.stratum;
  cave.cells[cell].poi = undefined;
  cave.found += q;
  ev.push({ t: 'pickup', id: 'geode', cell, n: q });
}

function digOut(cave: CaveState, cell: number, ev: CaveEvent[]) {
  const c = cave.cells[cell];
  if (c.t !== 'rock' && c.t !== 'crystal') return;
  if (c.poi === 'geode') crackGeode(cave, cell, ev);
  c.t = 'floor';
  c.seen = true;
  ev.push({ t: 'dig', cell });
}

function arrive(cave: CaveState, ctx: Ctx, rng: Rng, ev: CaveEvent[]): boolean {
  hurt(cave, ctx, darkStep(cave, ctx, cave.pos), ev, { pierce: true, cause: 'the dark' });
  if (cave.phase !== 'play') return true;
  const c = cave.cells[cave.pos];
  if (c.poi === 'cache') {
    const q = 5 + rng.int(0, 3) + cave.stratum;
    c.poi = undefined;
    cave.found += q;
    ev.push({ t: 'pickup', id: 'cache', cell: cave.pos, n: q });
  } else if (c.poi === 'packet') {
    c.poi = undefined;
    const notes = at(ctx, 'journal', [2, 3, 5]);
    const q = 2 + notes;
    cave.found += q;
    ev.push({ t: 'pickup', id: 'packet', cell: cave.pos, n: q });
    ev.push({ t: 'lore', cell: cave.pos });
    if (notes) heal(cave, notes, ev);
  } else if (c.poi === 'spring') {
    c.poi = undefined;
    ev.push({ t: 'pickup', id: 'spring', cell: cave.pos });
    heal(cave, 5, ev);
  } else if (c.poi === 'local') {
    c.poi = undefined;
    const roll = rng.int(0, 3);
    if (roll === 0 && cave.hp < cave.maxHp) {
      ev.push({ t: 'pickup', id: 'local', cell: cave.pos, text: 'A local presses a hot dumpling into your hands.' });
      heal(cave, 4, ev);
    } else if (roll === 1) {
      addLight(cave, 3, ev);
      ev.push({ t: 'pickup', id: 'local', cell: cave.pos, text: 'A local tops up your lamp. “You people and your eyes.” +3 Light' });
    } else if (roll === 2) {
      ev.push({ t: 'pickup', id: 'local', cell: cave.pos, text: 'A local draws you a map in the dust and charges nothing.' });
      for (const r of cave.relays) cave.cells[r.cell].seen = true;
      if (cave.exit >= 0) illuminate(cave, cave.exit, 1, ev);
    } else {
      cave.found += 7;
      ev.push({ t: 'pickup', id: 'local', cell: cave.pos, n: 7, text: 'A local buys your left sock as a “surface artefact.”' });
    }
  }
  return lookAround(cave, cave.pos, visionRadius(cave, ctx), ev);
}

export interface ActResult {
  ok: boolean;
  reason?: string;
  events: CaveEvent[];
}
const no = (reason: string): ActResult => ({ ok: false, reason, events: [] });

/** Walk to a cell, or use the thing in an adjacent cell. */
export function tapCell(cave: CaveState, ctx: Ctx, rng: Rng, cell: number): ActResult {
  if (cave.phase !== 'play') return no('The cave is done.');
  const act = tapActions(cave, ctx).get(cell);
  if (!act) return no('Out of reach.');
  const ev: CaveEvent[] = [];
  if (act.kind === 'relay') {
    cave.steps -= act.cost;
    switchRelay(cave, ctx, rng, relayAt(cave, cell)!, ev);
  } else if (act.kind === 'geode') {
    cave.steps -= act.cost;
    crackGeode(cave, cell, ev);
    digOut(cave, cell, ev);
    lookAround(cave, cave.pos, visionRadius(cave, ctx), ev);
  } else {
    const path = reachable(cave, ctx).path.get(cell)!;
    const walked: number[] = [];
    for (const c of path) {
      cave.steps -= enterCost(cave, c);
      cave.pos = c;
      cave.stepsTaken++;
      walked.push(c);
      // stop short when something new comes into the light
      if (arrive(cave, ctx, rng, ev)) break;
    }
    ev.unshift({ t: 'move', cells: walked });
  }
  return { ok: true, events: ev };
}

// ---------------------------------------------------------------- cards

export function needsTarget(id: string): boolean {
  return CARDS[id].target !== 'none';
}

export function validTargets(cave: CaveState, ctx: Ctx, card: CardInst, sig?: SignalResult): number[] {
  const def = CARDS[card.id];
  const n = cave.cells.length;
  const range = card.id === 'translate' ? playerBars(cave, ctx, sig) : cardRange(card.id, card.up);
  const out: number[] = [];
  const d = (i: number) => manhattan(cave, i, cave.pos);
  switch (def.target) {
    case 'none': break;
    case 'mob':
      for (const m of cave.mobs) {
        if (!cave.cells[m.cell].seen || d(m.cell) > range) continue;
        if (def.los && !lineOfSight(cave, cave.pos, m.cell)) continue;
        if (card.id === 'translate' && CREATURES[m.id].boss) continue;
        out.push(m.cell);
      }
      break;
    case 'adjmob':
      for (const m of cave.mobs) if (d(m.cell) === 1) out.push(m.cell);
      break;
    case 'strike':
      for (const v of neighbors4(cave, cave.pos)) {
        const t = cave.cells[v].t;
        if (mobAt(cave, v) || t === 'rock' || t === 'crystal') out.push(v);
      }
      break;
    case 'cell':
      for (let i = 0; i < n; i++) if (d(i) <= range && d(i) > 0) out.push(i);
      break;
    case 'open':
      for (let i = 0; i < n; i++) if (d(i) <= range && cave.cells[i].seen && free(cave, i)) out.push(i);
      break;
    case 'signal': {
      const s = sig ?? computeSignal(cave, ctx);
      for (let i = 0; i < n; i++) if (s.bars[i] >= 1 && cave.cells[i].seen && free(cave, i)) out.push(i);
      break;
    }
    case 'relay':
      for (const r of cave.relays) if (!r.on && cave.cells[r.cell].seen) out.push(r.cell);
      break;
    case 'linemob':
    case 'line':
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let x = cave.pos % cave.w, y = Math.floor(cave.pos / cave.w);
        for (let k = 0; k < range; k++) {
          x += dx; y += dy;
          if (x < 0 || y < 0 || x >= cave.w || y >= cave.h) break;
          const v = y * cave.w + x;
          if (mobAt(cave, v)) { out.push(v); break; }
          if (!free(cave, v) || !cave.cells[v].seen) break;
          if (def.target === 'line') out.push(v);
        }
      }
      break;
  }
  return out;
}

export function cardBlocked(cave: CaveState, ctx: Ctx, card: CardInst, sig?: SignalResult): string | null {
  if (cave.phase !== 'play') return 'The cave is done.';
  if (cardCost(card.id, card.up) > cave.energy) return 'Not enough Energy.';
  if (CARDS[card.id].type === 'tech' && playerBars(cave, ctx, sig) < 1) return 'No signal here. Tech needs at least 1 Bar.';
  if (card.id === 'oil' && cave.light < 1) return 'No Light left to burn.';
  if (needsTarget(card.id) && !validTargets(cave, ctx, card, sig).length) return 'Nothing in reach to use it on.';
  return null;
}

function deploy(cave: CaveState, ctx: Ctx, kind: DeployKind, cell: number, life: number, v: number, ev: CaveEvent[]) {
  const bonus = kind !== 'snare' ? lvl(ctx, 'hotspothero') : 0;
  cave.deploys.push({ uid: cave.nextUid++, kind, cell, life: life + bonus, v });
  ev.push({ t: 'deploy', id: kind, cell });
}

/** Is `c` on the same side of `from` as `target`, along a row or column? */
function sameWay(cave: CaveState, from: number, target: number, c: number): boolean {
  const s = (i: number) => [Math.sign((i % cave.w) - (from % cave.w)), Math.sign(Math.floor(i / cave.w) - Math.floor(from / cave.w))];
  const [a, b] = s(target), [x, y] = s(c);
  return a === x && b === y;
}

/** Where a sprint to `target` ends: on it, or on the cell before it if something is standing there. */
function runUpTo(cave: CaveState, target: number, taken: boolean): number {
  const dx = Math.sign((target % cave.w) - (cave.pos % cave.w)), dy = Math.sign(Math.floor(target / cave.w) - Math.floor(cave.pos / cave.w));
  return taken ? target - dx - dy * cave.w : target;
}

/** Would playing this card now be the second of its family this turn? */
export function chainReady(cave: CaveState, id: string): boolean {
  return (cave.chain?.[CARDS[id].fam] ?? 0) === 1;
}

/** The second card of a family each turn sets off that family's bonus, just before the card itself. */
function chain(cave: CaveState, ctx: Ctx, rng: Rng, id: string, ev: CaveEvent[]) {
  const fam = CARDS[id].fam;
  const go = chainReady(cave, id);
  (cave.chain ??= {})[fam] = (cave.chain[fam] ?? 0) + 1;
  if (!go) return;
  ev.push({ t: 'text', id: 'chain', text: `${FAMILIES[fam].name} chain` });
  if (fam === 'signal') cave.boost += 1;
  else if (fam === 'force') cave.might = (cave.might ?? 0) + 2;
  else if (fam === 'lamp') drawCards(cave, rng, 1, ev);
  else for (const m of cave.mobs) if (m.poison > 0) poisonMob(cave, ctx, m, 1, ev);
}

function applyCard(cave: CaveState, ctx: Ctx, rng: Rng, card: CardInst, target: number, ev: CaveEvent[]) {
  const v = cardV(card.id, card.up);
  const sig = computeSignal(cave, ctx);
  const bars = playerBars(cave, ctx, sig);
  const m = target >= 0 ? mobAt(cave, target) : undefined;
  const near = (c: number, r: number) => [...cave.mobs].filter((x) => manhattan(cave, x.cell, c) <= r);
  switch (card.id) {
    case 'pickaxe':
      if (m) hitMob(cave, ctx, m, v, ev, true, sig);
      else { digOut(cave, target, ev); lookAround(cave, cave.pos, visionRadius(cave, ctx), ev); }
      break;
    case 'sling': case 'rebar': if (m) hitMob(cave, ctx, m, v, ev, true, sig); break;
    case 'zap': if (m) hitMob(cave, ctx, m, v * bars, ev, true, sig); break;
    case 'feedback': if (m) hitMob(cave, ctx, m, bars * bars, ev, true, sig); break;
    case 'brace': cave.block += v; ev.push({ t: 'gain', text: `+${v} Block` }); break;
    case 'firewall': cave.block += v * bars; ev.push({ t: 'gain', text: `+${v * bars} Block` }); break;
    case 'flare':
      illuminate(cave, target, 2, ev);
      for (const x of near(target, v)) stunMob(cave, ctx, x, 1, ev);
      break;
    case 'hustle': cave.steps += v; ev.push({ t: 'gain', text: `+${v} Steps` }); break;
    case 'thermos': drawCards(cave, rng, v, ev); break;
    case 'shove': if (m) pushMob(cave, ctx, m, cave.pos, 2, v, ev); break;
    case 'rope': case 'hailcart':
      ev.push({ t: 'move', cells: [target], id: card.id });
      cave.pos = target;
      arrive(cave, ctx, rng, ev);
      break;
    case 'firstaid': heal(cave, v, ev); break;
    case 'ration': heal(cave, v, ev); cave.steps += 1; break;
    case 'lantern':
      addLight(cave, v, ev);
      illuminate(cave, cave.pos, 3, ev);
      break;
    case 'snapshot':
      if (m) {
        if (!m.snapped) {
          m.snapped = true;
          cave.found += v;
          ev.push({ t: 'photo', id: m.id, cell: m.cell, n: v });
        }
        stunMob(cave, ctx, m, 1, ev);
      }
      break;
    case 'hotspot': deploy(cave, ctx, 'hotspot', target, v, v, ev); break;
    case 'snare': deploy(cave, ctx, 'snare', target, 99, v, ev); break;
    case 'decoy': deploy(cave, ctx, 'decoy', target, v, 0, ev); break;
    case 'mycelium': deploy(cave, ctx, 'spore', target, 3, v, ev); break;
    case 'ping':
      illuminate(cave, cave.pos, bars + 1, ev);
      drawCards(cave, rng, v, ev);
      break;
    case 'dynamite':
      ev.push({ t: 'beam', cells: cave.cells.map((_, i) => i).filter((i) => manhattan(cave, i, target) <= 1), id: 'blast' });
      for (let i = 0; i < cave.cells.length; i++) if (manhattan(cave, i, target) <= 1 && !relayAt(cave, i)) digOut(cave, i, ev);
      for (const x of near(target, 1)) hitMob(cave, ctx, x, v, ev, true, sig);
      if (manhattan(cave, cave.pos, target) <= 1) hurt(cave, ctx, v, ev, { cause: 'your own blasting charge' });
      lookAround(cave, cave.pos, visionRadius(cave, ctx), ev);
      break;
    case 'adrenaline': cave.energy += v; ev.push({ t: 'gain', text: `+${v} Energy` }); break;
    case 'battery': cave.nextEnergy += v; cave.nextDraw += 1; ev.push({ t: 'gain', text: 'Charged for next turn' }); break;
    case 'dash': {
      const stop = runUpTo(cave, target, !!m);
      if (stop !== cave.pos) {
        ev.push({ t: 'move', cells: [stop], id: 'dash' });
        cave.pos = stop;
        arrive(cave, ctx, rng, ev);
      }
      if (m) hitMob(cave, ctx, m, v, ev, true, sig);
      break;
    }
    case 'sporebomb':
      for (const x of near(target, 1)) poisonMob(cave, ctx, x, v, ev);
      break;
    case 'overgrowth':
      for (const x of cave.mobs) if (x.awake) poisonMob(cave, ctx, x, x.poison + v, ev);
      break;
    case 'translate': if (m) { m.docile = v; ev.push({ t: 'docile', uid: m.uid, cell: m.cell }); } break;
    case 'lens': cave.boost += v; ev.push({ t: 'gain', text: `+${v} Bars` }); break;
    case 'tuningfork':
      for (const x of near(cave.pos, 2)) {
        hitMob(cave, ctx, x, bars + v, ev, true, sig);
        if (cave.mobs.includes(x)) pushMob(cave, ctx, x, cave.pos, 1, 0, ev);
      }
      break;
    case 'remote': {
      const r = relayAt(cave, target);
      if (r) switchRelay(cave, ctx, rng, r, ev);
      drawCards(cave, rng, 1, ev);
      break;
    }
    case 'meshnet':
      for (const x of [...cave.mobs]) if (sig.bars[x.cell] >= 1) stunMob(cave, ctx, x, 1, ev);
      break;
    case 'surge': {
      const on = cave.relays.filter((r) => r.on).length;
      if (on) for (const x of [...cave.mobs]) if (x.awake) hitMob(cave, ctx, x, v * on, ev, true, sig);
      break;
    }
    // ---- signal
    case 'voicemail':
      drawCards(cave, rng, v, ev);
      if (bars >= 3) { cave.energy += 1; ev.push({ t: 'gain', text: '+1 Energy' }); }
      break;
    case 'broadcast':
      illuminate(cave, cave.pos, bars + 1, ev);
      for (const x of near(cave.pos, bars + 1)) hitMob(cave, ctx, x, v * bars, ev, true, sig);
      break;
    case 'laser': {
      const cells = beamCells(cave, cave.pos).filter((c) => sameWay(cave, cave.pos, target, c) && manhattan(cave, c, cave.pos) <= cardRange(card.id, card.up));
      ev.push({ t: 'beam', cells, id: 'laser' });
      for (const x of [...cave.mobs]) if (cells.includes(x.cell)) hitMob(cave, ctx, x, v * bars, ev, true, sig);
      break;
    }
    case 'wallofsound':
      cave.block += v * bars;
      ev.push({ t: 'gain', text: `+${v * bars} Block` });
      for (const x of near(cave.pos, 2)) {
        hitMob(cave, ctx, x, v * bars, ev, true, sig);
        if (cave.mobs.includes(x)) pushMob(cave, ctx, x, cave.pos, 2, 0, ev);
      }
      break;
    case 'celltower': deploy(cave, ctx, 'hotspot', target, 9, v, ev); drawCards(cave, rng, 1, ev); break;
    case 'holdmusic':
      for (const x of cave.mobs) if (sig.bars[x.cell] >= 1 && !CREATURES[x.id].boss) { x.docile = v; ev.push({ t: 'docile', uid: x.uid, cell: x.cell }); }
      break;
    // ---- force
    case 'boulder': if (m) { hitMob(cave, ctx, m, v, ev, true, sig); if (cave.mobs.includes(m)) pushMob(cave, ctx, m, cave.pos, 2, 0, ev); } break;
    case 'windup': cave.might = (cave.might ?? 0) + v; ev.push({ t: 'gain', text: `Attacks +${v}` }); break;
    case 'fulltilt': cave.steps += v; cave.might = (cave.might ?? 0) + v; ev.push({ t: 'gain', text: `+${v} Steps, attacks +${v}` }); break;
    case 'jackhammer':
      if (m) hitMob(cave, ctx, m, v, ev, true, sig);
      else {
        const dx = (target % cave.w) - (cave.pos % cave.w), dy = Math.floor(target / cave.w) - Math.floor(cave.pos / cave.w);
        for (let k = 1; k <= 3; k++) {
          const x = (cave.pos % cave.w) + dx * k, y = Math.floor(cave.pos / cave.w) + dy * k;
          if (x < 0 || y < 0 || x >= cave.w || y >= cave.h || relayAt(cave, y * cave.w + x)) break;
          digOut(cave, y * cave.w + x, ev);
        }
        lookAround(cave, cave.pos, visionRadius(cave, ctx), ev);
      }
      break;
    case 'bombsling':
      ev.push({ t: 'beam', cells: cave.cells.map((_, i) => i).filter((i) => manhattan(cave, i, target) <= 1), id: 'blast' });
      for (const x of near(target, 1)) hitMob(cave, ctx, x, v, ev, true, sig);
      break;
    case 'batteringrun': {
      const stop = runUpTo(cave, target, !!m);
      if (stop !== cave.pos) {
        ev.push({ t: 'move', cells: [stop], id: 'dash' });
        cave.pos = stop;
        arrive(cave, ctx, rng, ev);
      }
      if (m) { hitMob(cave, ctx, m, v, ev, true, sig); if (cave.mobs.includes(m)) pushMob(cave, ctx, m, cave.pos, 3, 4, ev); }
      break;
    }
    case 'grapple':
      if (m) {
        const spots = neighbors4(cave, cave.pos).filter((c) => free(cave, c));
        if (!steady(m) && manhattan(cave, m.cell, cave.pos) > 1 && spots.length) {
          const to = spots.reduce((a, b) => (manhattan(cave, b, m.cell) < manhattan(cave, a, m.cell) ? b : a));
          ev.push({ t: 'push', uid: m.uid, cell: m.cell, to });
          m.cell = to;
        }
        hitMob(cave, ctx, m, v, ev, true, sig);
        stunMob(cave, ctx, m, 1, ev);
      }
      break;
    // ---- lamp
    case 'glowstick': illuminate(cave, target, 1, ev); drawCards(cave, rng, v, ev); break;
    case 'highbeam': case 'burningglass': if (m) hitMob(cave, ctx, m, m.stun > 0 ? v * 2 : v, ev, true, sig); break;
    case 'mirror': cave.block += v; cave.thorns = (cave.thorns ?? 0) + v; ev.push({ t: 'gain', text: `+${v} Block` }); break;
    case 'stove': addLight(cave, v, ev); heal(cave, v, ev); break;
    case 'hearth': addLight(cave, v, ev); heal(cave, v, ev); illuminate(cave, cave.pos, 3, ev); break;
    case 'oil': cave.light -= 1; ev.push({ t: 'light', n: -1 }); if (m) hitMob(cave, ctx, m, v, ev, true, sig); break;
    case 'blindguard':
      cave.block += v;
      ev.push({ t: 'gain', text: `+${v} Block` });
      for (const x of near(cave.pos, 2)) stunMob(cave, ctx, x, 1, ev);
      break;
    case 'dynamo': drawCards(cave, rng, v, ev); cave.nextEnergy += 2; ev.push({ t: 'gain', text: 'Charged for next turn' }); break;
    case 'selfiestand':
      deploy(cave, ctx, 'decoy', target, v, 0, ev);
      for (const x of near(target, 2)) stunMob(cave, ctx, x, 1, ev);
      break;
    // ---- spore
    case 'dart': if (m) poisonMob(cave, ctx, m, v, ev); break;
    case 'puffball': for (const x of near(cave.pos, 2)) poisonMob(cave, ctx, x, v, ev); break;
    case 'mushroomcloud': for (const x of near(target, 2)) poisonMob(cave, ctx, x, v, ev); break;
    case 'quillburst':
      for (const x of near(cave.pos, 2)) { hitMob(cave, ctx, x, v, ev, true, sig); poisonMob(cave, ctx, x, v, ev); }
      break;
    case 'mosscloak': {
      const n = v + 2 * cave.mobs.filter((x) => x.poison > 0).length;
      cave.block += n;
      ev.push({ t: 'gain', text: `+${n} Block` });
      break;
    }
    case 'livingcoat': cave.block += v; cave.spines = (cave.spines ?? 0) + 4; ev.push({ t: 'gain', text: `+${v} Block` }); break;
    case 'compost': {
      const n = cave.hand.length + v;
      cave.discard.push(...cave.hand);
      cave.hand = [];
      drawCards(cave, rng, n, ev);
      break;
    }
    case 'properlunch': heal(cave, v, ev); cave.steps += 2; cave.energy += 1; break;
    case 'leech': if (m) heal(cave, Math.min(v, m.poison), ev); break;
    case 'harvest': case 'reaper':
      if (m) {
        const p = m.poison;
        if (card.id === 'harvest') m.poison = 0;
        hitMob(cave, ctx, m, p * v, ev, true, sig);
        if (card.id === 'reaper' && !cave.mobs.includes(m)) heal(cave, 3, ev);
      }
      break;
  }
}

export function playCard(cave: CaveState, ctx: Ctx, rng: Rng, handIdx: number, target = -1): ActResult {
  const card = cave.hand[handIdx];
  if (!card) return no('No such card.');
  const blocked = cardBlocked(cave, ctx, card);
  if (blocked) return no(blocked);
  if (needsTarget(card.id) && !validTargets(cave, ctx, card).includes(target)) return no('Not a valid target.');
  const def = CARDS[card.id];
  const ev: CaveEvent[] = [];
  cave.energy -= cardCost(card.id, card.up);
  cave.hand.splice(handIdx, 1);
  cave.played = (cave.played ?? 0) + 1;
  chain(cave, ctx, rng, card.id, ev);
  applyCard(cave, ctx, rng, card, target, ev);
  if (def.type === 'tech') {
    cave.techThisTurn++;
    if (cave.techThisTurn === 1 && ctx.apps.has('duplicate') && cave.phase === 'play') {
      if (!needsTarget(card.id) || validTargets(cave, ctx, card).includes(target)) {
        ev.push({ t: 'text', text: 'Send Twice' });
        applyCard(cave, ctx, rng, card, target, ev);
      }
    }
  }
  (def.exhaust ? cave.exhausted : (cave.spent ??= [])).push(card);
  return { ok: true, events: ev };
}

// ---------------------------------------------------------------- creatures

/** Walking distance to `target` for every cell, around current obstacles. */
function fieldTo(cave: CaveState, target: number, self: Mob): Map<number, number> {
  const dist = new Map<number, number>([[target, 0]]);
  const open = [target];
  while (open.length) {
    open.sort((a, b) => dist.get(a)! - dist.get(b)!);
    const u = open.shift()!;
    for (const v of neighbors4(cave, u)) {
      if (!walkable(cave, v)) continue;
      if (v !== self.cell && !free(cave, v)) continue;
      const c = dist.get(u)! + (cave.cells[u].moss && u !== target ? 2 : 1);
      if (dist.has(v) && dist.get(v)! <= c) continue;
      dist.set(v, c);
      open.push(v);
    }
  }
  return dist;
}

/** Step towards a target cell; stops when beside it. Returns false if a snare caught it. */
function approach(cave: CaveState, ctx: Ctx, m: Mob, target: number, budget: number, ev: CaveEvent[]): boolean {
  const field = fieldTo(cave, target, m);
  const from = m.cell;
  let caught = false;
  let first = true;
  while (budget > 0 && manhattan(cave, m.cell, target) > 1) {
    const here = field.get(m.cell) ?? Infinity;
    let best = -1, bd = here;
    for (const v of neighbors4(cave, m.cell)) {
      const fd = field.get(v);
      if (fd === undefined || fd >= bd || !free(cave, v)) continue;
      bd = fd;
      best = v;
    }
    if (best < 0) break;
    const cost = cave.cells[best].moss ? 2 : 1;
    if (cost > budget && !first) break;
    budget -= cost;
    first = false;
    m.cell = best;
    if (springSnare(cave, ctx, m, ev)) { caught = true; break; }
  }
  if (m.cell !== from && cave.mobs.includes(m)) ev.push({ t: 'mobmove', uid: m.uid, cell: from, to: m.cell });
  return !caught && cave.mobs.includes(m);
}

function freeBeside(cave: CaveState, cell: number): number {
  const opts = neighbors4(cave, cell).filter((v) => free(cave, v));
  if (!opts.length) return -1;
  return opts.reduce((a, b) => (manhattan(cave, b, cave.pos) < manhattan(cave, a, cave.pos) ? b : a));
}

/** The deeper the region, the more your deck is expected to have become. */
export function wardenHp(id: string, stratum: number, patch: number): number {
  return Math.round(CREATURES[id].hp * (1 + 0.08 * stratum) * (patch >= 5 ? 1.25 : 1));
}

export function makeMob(cave: CaveState, ctx: Ctx, id: string, cell: number, awake = false): Mob {
  const def = CREATURES[id];
  const hp = def.boss ? wardenHp(id, cave.stratum, ctx.patch) : Math.round(def.hp * (1 + 0.27 * cave.depth) * (ctx.patch >= 1 ? 1.15 : 1));
  const atk = def.atk + (def.boss ? 0 : Math.floor(cave.depth / 3)) + (ctx.patch >= 8 ? 1 : 0);
  return { uid: cave.nextUid++, id, cell, hp, maxHp: hp, atk, awake, stun: 0, poison: 0, docile: 0, cd: 0 };
}

function spawnBeside(cave: CaveState, ctx: Ctx, parent: Mob, id: string, ev: CaveEvent[]): Mob | undefined {
  if (cave.mobs.length >= 9) return undefined;
  const c = freeBeside(cave, parent.cell);
  if (c < 0) return undefined;
  const m = makeMob(cave, ctx, id, c, true);
  cave.mobs.push(m);
  ev.push({ t: 'spawn', uid: m.uid, id, cell: c });
  return m;
}

function bite(cave: CaveState, ctx: Ctx, m: Mob, dmg: number, ev: CaveEvent[], melee: boolean) {
  ev.push({ t: 'mobattack', uid: m.uid, cell: m.cell, to: cave.pos, n: dmg });
  hurt(cave, ctx, dmg, ev, { by: m, melee, cause: CREATURES[m.id].name });
}

function chase(cave: CaveState, ctx: Ctx, m: Mob, ev: CaveEvent[]) {
  const def = CREATURES[m.id];
  const decoy = cave.deploys.find((d) => d.kind === 'decoy' && manhattan(cave, d.cell, m.cell) <= 5);
  const target = decoy && !def.boss ? decoy.cell : cave.pos;
  if (!approach(cave, ctx, m, target, def.move, ev)) return;
  if (m.stun > 0) return;
  if (manhattan(cave, m.cell, target) === 1) {
    if (target === cave.pos) bite(cave, ctx, m, m.atk, ev, true);
    else ev.push({ t: 'mobattack', uid: m.uid, cell: m.cell, to: target, n: 0 });
  }
}

/** Go for you, or for a decoy. True if it ends up beside you and able to do what it came for. */
function reachYou(cave: CaveState, ctx: Ctx, m: Mob, ev: CaveEvent[]): boolean {
  const decoy = cave.deploys.find((d) => d.kind === 'decoy' && manhattan(cave, d.cell, m.cell) <= 5);
  const target = decoy ? decoy.cell : cave.pos;
  return approach(cave, ctx, m, target, CREATURES[m.id].move, ev) && m.stun === 0 && !decoy && manhattan(cave, m.cell, target) === 1;
}

/** Step by step to wherever is farthest from you on foot. */
function flee(cave: CaveState, ctx: Ctx, m: Mob, ev: CaveEvent[]) {
  const field = fieldTo(cave, cave.pos, m);
  const from = m.cell;
  for (let budget = CREATURES[m.id].move; budget > 0; budget--) {
    const best = neighbors4(cave, m.cell).filter((v) => free(cave, v)).reduce((a, v) => ((field.get(v) ?? 0) > (field.get(a) ?? 0) ? v : a), m.cell);
    if (best === m.cell) break;
    m.cell = best;
    if (springSnare(cave, ctx, m, ev)) break;
  }
  if (m.cell !== from && cave.mobs.includes(m)) ev.push({ t: 'mobmove', uid: m.uid, cell: from, to: m.cell });
}

/** Everything that lives here takes its turn. Deterministic. */
export function mobPhase(cave: CaveState, ctx: Ctx, ev: CaveEvent[]) {
  let rang = false;
  for (const m of [...cave.mobs]) {
    if (cave.phase !== 'play') return;
    if (!cave.mobs.includes(m)) continue;
    const def = CREATURES[m.id];
    if (m.poison > 0) {
      hitMob(cave, ctx, m, m.poison, ev, false);
      m.poison--;
      if (!cave.mobs.includes(m)) continue;
    }
    if (m.stun > 0) { m.stun--; continue; }
    if (m.docile > 0) { m.docile--; continue; }
    if (!m.awake) continue;
    switch (def.behave) {
      case 'chase': chase(cave, ctx, m, ev); break;
      case 'ambush': {
        const near = (fieldTo(cave, cave.pos, m).get(m.cell) ?? 99) <= 3;
        if (near || m.hp < m.maxHp) chase(cave, ctx, m, ev);
        break;
      }
      case 'ranged':
        if (manhattan(cave, m.cell, cave.pos) <= def.range && lineOfSight(cave, m.cell, cave.pos)) bite(cave, ctx, m, m.atk, ev, false);
        else approach(cave, ctx, m, cave.pos, def.move, ev);
        break;
      case 'moth': {
        const sig = computeSignal(cave, ctx);
        const src = sig.sources.reduce<number>((a, s) => (a < 0 || manhattan(cave, s.cell, m.cell) < manhattan(cave, a, m.cell) ? s.cell : a), -1);
        if (src < 0) { chase(cave, ctx, m, ev); break; }
        if (!approach(cave, ctx, m, src, def.move, ev) || m.stun > 0) break;
        if (manhattan(cave, m.cell, src) <= 1) {
          const r = relayAt(cave, src);
          if (r) r.on = false;
          else cave.deploys = cave.deploys.filter((d) => d.cell !== src);
          ev.push({ t: 'drain', uid: m.uid, cell: src });
        }
        break;
      }
      case 'drone':
        if (computeSignal(cave, ctx).bars[m.cell] >= 2) break;
        chase(cave, ctx, m, ev);
        break;
      case 'thief': {
        if (m.bag) { flee(cave, ctx, m, ev); break; }
        if (!reachYou(cave, ctx, m, ev)) break;
        const n = Math.min(6, (cave.purse ?? 0) + cave.found);
        if (n <= 0) { bite(cave, ctx, m, m.atk, ev, true); break; }
        cave.found -= n;
        m.bag = n;
        ev.push({ t: 'steal', uid: m.uid, cell: m.cell, to: cave.pos, n });
        break;
      }
      case 'parasol': {
        const near = cave.mobs.filter((x) => x !== m && x.id !== m.id).sort((a, b) => manhattan(cave, a.cell, m.cell) - manhattan(cave, b.cell, m.cell))[0];
        if (!near) { chase(cave, ctx, m, ev); break; }
        if (approach(cave, ctx, m, near.cell, def.move, ev) && m.stun === 0 && manhattan(cave, m.cell, cave.pos) === 1) bite(cave, ctx, m, m.atk, ev, true);
        break;
      }
      case 'bell':
        if (cave.mobs.some((x) => !x.awake)) {
          if (m.cd++ === 0) { ev.push({ t: 'aim', uid: m.uid, cell: m.cell, text: 'DEEP BREATH' }); break; }
          rang = true;
          ev.push({ t: 'ring', uid: m.uid, cell: m.cell });
        } else chase(cave, ctx, m, ev);
        break;
      case 'snuffer':
        if (!reachYou(cave, ctx, m, ev)) break;
        if (cave.light <= 0) { bite(cave, ctx, m, m.atk, ev, true); break; }
        ev.push({ t: 'snuff', uid: m.uid, cell: m.cell, to: cave.pos, n: Math.min(2, cave.light) });
        cave.light = Math.max(0, cave.light - 2);
        break;
      case 'hoarder':
        m.cd++;
        if (m.cd % 3 === 0) spawnBeside(cave, ctx, m, 'grub', ev);
        else chase(cave, ctx, m, ev);
        break;
      case 'bloom':
        m.cd++;
        if (manhattan(cave, m.cell, cave.pos) <= def.range && lineOfSight(cave, m.cell, cave.pos)) bite(cave, ctx, m, m.atk, ev, false);
        if (m.cd % 3 === 0) spawnBeside(cave, ctx, m, 'sporeling', ev);
        break;
      case 'auditor': {
        const phase = m.cd % 4;
        m.cd++;
        if (phase < 2) chase(cave, ctx, m, ev);
        else if (phase === 2) ev.push({ t: 'aim', uid: m.uid, cell: m.cell });
        else {
          const cells = beamCells(cave, m.cell);
          ev.push({ t: 'beam', uid: m.uid, cells, id: 'audit' });
          if (cells.includes(cave.pos)) bite(cave, ctx, m, 9, ev, false);
        }
        break;
      }
      case 'silence': chase(cave, ctx, m, ev); break;
      case 'sergeant': drill(cave, ctx, m, ev); break;
      case 'quorum': {
        const others = cave.mobs.filter((x) => x !== m && x.id === m.id);
        if (!others.length) {
          if (++m.cd % 2) break;
          const n = spawnBeside(cave, ctx, m, m.id, ev);
          if (n) n.hp = n.maxHp = Math.ceil(n.maxHp / 2);
        } else if (others.some((x) => manhattan(cave, x.cell, m.cell) <= 3)) chase(cave, ctx, m, ev);
        else approach(cave, ctx, m, others.reduce((a, b) => (manhattan(cave, b.cell, m.cell) < manhattan(cave, a.cell, m.cell) ? b : a)).cell, def.move, ev);
        break;
      }
      case 'boiler': {
        const phase = m.cd++ % 4;
        if (phase < 2) chase(cave, ctx, m, ev);
        else if (phase === 2) { m.mark = m.hp; ev.push({ t: 'aim', uid: m.uid, cell: m.cell, text: 'BUILDING STEAM' }); }
        else if ((m.mark ?? 0) - m.hp >= FIZZLE) ev.push({ t: 'aim', uid: m.uid, cell: m.cell, text: 'FIZZLED', id: 'fizzle' });
        else {
          const cells = steamCells(cave, m.cell);
          ev.push({ t: 'beam', uid: m.uid, cells, id: 'steam' });
          if (cells.includes(cave.pos)) bite(cave, ctx, m, 9, ev, false);
        }
        break;
      }
      case 'echo': {
        const near = () => manhattan(cave, m.cell, cave.pos) <= def.range && lineOfSight(cave, m.cell, cave.pos);
        if (!near() && !approach(cave, ctx, m, cave.pos, def.move, ev)) break;
        const heard = (cave.played ?? 0) - 1;
        if (near() && heard > 0) bite(cave, ctx, m, m.atk * heard, ev, false);
        break;
      }
      case 'root': {
        m.cd++;
        if (manhattan(cave, m.cell, cave.pos) <= def.range && lineOfSight(cave, m.cell, cave.pos)) bite(cave, ctx, m, m.atk + Math.floor(m.cd / 4), ev, false);
        if (m.cd % 4 === 2) spawnBeside(cave, ctx, m, 'drone', ev);
        if (m.cd % 4 === 0) {
          const on = cave.relays.filter((r) => r.on);
          if (on.length) {
            const r = on.reduce((a, b) => (manhattan(cave, b.cell, cave.pos) < manhattan(cave, a.cell, cave.pos) ? b : a));
            r.on = false;
            ev.push({ t: 'drain', uid: m.uid, cell: r.cell });
          }
        }
        break;
      }
    }
  }
  // woken last, so that none of them acts on the same turn
  if (rang) for (const m of cave.mobs) m.awake = true;
}

/** The Drill Sergeant walks until you are in a clear line, revs, and goes down that line on its next turn, wherever you are by then. */
function drill(cave: CaveState, ctx: Ctx, m: Mob, ev: CaveEvent[]) {
  if (m.dir === undefined) {
    const lane = () => [1, -1, cave.w, -cave.w].find((d) => laneCells(cave, m.cell, d).includes(cave.pos));
    if (lane() === undefined && !approach(cave, ctx, m, cave.pos, CREATURES[m.id].move, ev)) return;
    if (manhattan(cave, m.cell, cave.pos) === 1) bite(cave, ctx, m, m.atk, ev, true);
    if (cave.phase !== 'play' || !cave.mobs.includes(m)) return;
    m.dir = lane();
    if (m.dir !== undefined) ev.push({ t: 'aim', uid: m.uid, cell: m.cell, text: 'REVVING' });
    return;
  }
  const d = m.dir, from = m.cell, lane = laneCells(cave, m.cell, d);
  m.dir = undefined;
  ev.push({ t: 'beam', uid: m.uid, cells: lane, id: 'charge' });
  let caught = false;
  for (const v of lane) {
    if (!free(cave, v)) break;
    m.cell = v;
    if (springSnare(cave, ctx, m, ev)) { caught = true; break; }
  }
  if (m.cell !== from) ev.push({ t: 'mobmove', uid: m.uid, cell: from, to: m.cell });
  if (caught || !cave.mobs.includes(m)) return;
  if (lane.includes(cave.pos)) return bite(cave, ctx, m, 8, ev, true);
  const wall = step(cave, m.cell, d);
  if (wall >= 0 && !relayAt(cave, wall)) digOut(cave, wall, ev);
  m.stun = 1;
  ev.push({ t: 'stun', uid: m.uid, cell: m.cell });
}

/** The next cell in a straight line, or -1 at the edge of the map. */
function step(cave: CaveState, from: number, d: number): number {
  const v = from + d;
  if (v < 0 || v >= cave.cells.length) return -1;
  return Math.abs(d) === 1 && Math.floor(v / cave.w) !== Math.floor(from / cave.w) ? -1 : v;
}

/** Where a charge would go: up to and including you, or up to whatever stops it. */
function laneCells(cave: CaveState, from: number, d: number): number[] {
  const out: number[] = [];
  for (let v = step(cave, from, d); v >= 0; v = step(cave, v, d)) {
    if (v !== cave.pos && !free(cave, v)) break;
    out.push(v);
    if (v === cave.pos) break;
  }
  return out;
}

/** Damage that stops the Boiler from bursting, and how many steps its steam carries. */
const FIZZLE = 10, STEAM = 2;
function steamCells(cave: CaveState, from: number): number[] {
  const seen = new Map([[from, 0]]);
  for (const [u, d] of seen) if (d < STEAM) for (const v of neighbors4(cave, u)) if (!seen.has(v) && walkable(cave, v)) seen.set(v, d + 1);
  seen.delete(from);
  return [...seen.keys()];
}

/** Row and column from a cell out to the first wall. */
export function beamCells(cave: CaveState, from: number): number[] {
  const out: number[] = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let x = from % cave.w, y = Math.floor(from / cave.w);
    for (;;) {
      x += dx; y += dy;
      if (x < 0 || y < 0 || x >= cave.w || y >= cave.h) break;
      const t = cave.cells[y * cave.w + x].t;
      if (t === 'rock' || t === 'crystal') break;
      out.push(y * cave.w + x);
    }
  }
  return out;
}

// ---------------------------------------------------------------- turn structure

function beginTurn(cave: CaveState, ctx: Ctx, rng: Rng, ev: CaveEvent[]) {
  cave.turn++;
  cave.block = 0;
  cave.boost = 0;
  cave.might = cave.thorns = cave.spines = 0;
  cave.chain = {};
  cave.hitThisTurn = false;
  cave.techThisTurn = 0;
  cave.played = 0;
  const raw = computeSignal(cave, ctx).bars[cave.pos];
  cave.energy = cave.maxEnergy + cave.nextEnergy;
  cave.steps = cave.maxSteps;
  if (ctx.apps.has('delivery') && playerBars(cave, ctx) >= at(ctx, 'delivery', [5, 4, 3])) cave.energy += 1;
  if (ctx.apps.has('airplane') && raw === 0) {
    const l = lvl(ctx, 'airplane');
    if (l !== 2) cave.steps += 1;
    if (l >= 2) cave.energy += 1;
  }
  // level 1: first turn only; level 2: every other turn; level 3 is built into the cave's own numbers
  const now = (id: string) => (lvl(ctx, id) === 1 && cave.turn === 1) || (lvl(ctx, id) === 2 && cave.turn % 2 === 1) ? 1 : 0;
  cave.steps += now('pedometer');
  drawCards(cave, rng, cave.handSize + cave.nextDraw + now('pockets') - cave.hand.length, ev);
  cave.nextEnergy = 0;
  cave.nextDraw = 0;
}

/** After your turn: creatures act, hazards bite, the lamp burns down, and a new hand is dealt. */
function closeTurn(cave: CaveState, ctx: Ctx, ev: CaveEvent[]) {
  for (const d of cave.deploys) {
    if (d.kind !== 'spore') continue;
    for (const m of cave.mobs) if (manhattan(cave, m.cell, d.cell) <= 1) poisonMob(cave, ctx, m, d.v, ev);
  }
  mobPhase(cave, ctx, ev);
  if (cave.phase !== 'play') return;
  if (cave.cells[cave.pos].t === 'vent') hurt(cave, ctx, 3, ev, { cause: 'a steam vent' });
  for (const m of [...cave.mobs]) if (cave.cells[m.cell].t === 'vent') hitMob(cave, ctx, m, 3, ev, false);
  if (cave.phase !== 'play') return;
  for (const d of cave.deploys) if (d.kind !== 'snare') d.life--;
  for (const d of cave.deploys) if (d.life <= 0) ev.push({ t: 'expire', id: d.kind, cell: d.cell });
  cave.deploys = cave.deploys.filter((d) => d.life > 0);
  // where you stood through the turn is what counts; what goes dark now can still be walked out of
  const bite = darkBite(cave, ctx);
  if (cave.light > 0) cave.light--;
  if (cave.light <= 0) {
    cave.darkTurns++;
    const gone: number[] = [];
    for (let i = 0; i < cave.cells.length; i++) if (inDark(cave, i) && !inDark(cave, i, cave.darkTurns - 1)) gone.push(i);
    if (gone.length) ev.push({ t: 'dark', cells: gone, n: cave.darkTurns });
    for (const r of cave.relays) {
      if (!r.on || !gone.includes(r.cell)) continue;
      r.on = false;
      ev.push({ t: 'relay', cell: r.cell, on: false });
    }
  }
  hurt(cave, ctx, bite, ev, { pierce: true, cause: 'the dark' });
}

export function endTurn(cave: CaveState, ctx: Ctx, rng: Rng): ActResult {
  if (cave.phase !== 'play') return no('The cave is done.');
  const ev: CaveEvent[] = [];
  cave.discard.push(...cave.hand, ...(cave.spent ?? []));
  cave.hand = [];
  cave.spent = [];
  closeTurn(cave, ctx, ev);
  if (cave.phase === 'play') beginTurn(cave, ctx, rng, ev);
  return { ok: true, events: ev };
}

/** Leave by the way down. */
export function descend(cave: CaveState): ActResult {
  if (cave.phase !== 'play') return no('The cave is done.');
  if (cave.pos !== cave.exit && cave.pos !== cave.hole) return no('Stand on the way down first.');
  if (!wayDown(cave)) return no('Sealed. Switch on every relay to open it.');
  cave.phase = 'won';
  return { ok: true, events: [{ t: 'won' }] };
}

export interface Forecast {
  /** HP you would lose by ending the turn standing where you are (or at `at`) */
  damage: number;
  /** how much of that the dark takes */
  dark: number;
  dead: boolean;
  /** per creature uid: damage it deals to you, whether it moves, special marker */
  mobs: Map<number, { dmg: number; moves: boolean; note?: 'aim' | 'beam' | 'spawn' | 'drain' | 'steal' | 'snuff' | 'ring'; n?: number }>;
  /** Light left after the turn */
  light: number;
  beam: number[];
}

/** Exactly what ending the turn would do, given what you can see. */
export function forecast(cave: CaveState, ctx: Ctx, at = cave.pos): Forecast {
  const c = structuredClone(cave);
  c.pos = at;
  const ev: CaveEvent[] = [];
  const hp = c.hp;
  // asleep creatures stay asleep in a forecast: you cannot know what the dark holds
  closeTurn(c, ctx, ev);
  const mobs: Forecast['mobs'] = new Map();
  const get = (uid: number) => {
    if (!mobs.has(uid)) mobs.set(uid, { dmg: 0, moves: false });
    return mobs.get(uid)!;
  };
  let beam: number[] = [];
  for (const e of ev) {
    if (e.uid === undefined) continue;
    if (e.t === 'mobattack') get(e.uid).dmg += e.n ?? 0;
    else if (e.t === 'mobmove') get(e.uid).moves = true;
    else if (e.t === 'aim') { if (e.id !== 'fizzle') get(e.uid).note = 'aim'; }
    else if (e.t === 'beam') { get(e.uid).note = 'beam'; beam = e.cells ?? []; }
    else if (e.t === 'drain' || e.t === 'ring') get(e.uid).note = e.t;
    else if (e.t === 'steal' || e.t === 'snuff') Object.assign(get(e.uid), { note: e.t, n: e.n });
  }
  for (const e of ev) if (e.t === 'spawn') for (const m of cave.mobs) if (CREATURES[m.id].boss) get(m.uid).note ??= 'spawn';
  let dark = 0;
  for (const e of ev) if (e.t === 'hurt' && e.text === 'the dark') dark += e.n ?? 0;
  return { damage: hp - c.hp, dark: Math.min(dark, Math.max(0, hp - c.hp)), dead: c.phase === 'dead', mobs, beam, light: c.light };
}

/** Cells a warden will strike when you end the turn, if it has lined something up. */
export function aimedCells(cave: CaveState): number[] {
  for (const m of cave.mobs) {
    if (m.stun > 0) continue;
    if (m.id === 'auditor' && m.cd % 4 === 3) return beamCells(cave, m.cell);
    if (m.id === 'boiler' && m.cd % 4 === 3 && m.mark! - m.hp < FIZZLE) return steamCells(cave, m.cell);
    if (m.id === 'sergeant' && m.dir !== undefined) return laneCells(cave, m.cell, m.dir);
  }
  return [];
}

/** Result of playing a card, without touching the real state. */
export function previewPlay(cave: CaveState, ctx: Ctx, rng: Rng, handIdx: number, target = -1): { res: ActResult; after: CaveState } {
  const after = structuredClone(cave);
  const r = new Rng(rng.state);
  return { res: playCard(after, ctx, r, handIdx, target), after };
}

// ---------------------------------------------------------------- setup

export interface CaveOpts {
  name: string;
  stratum: number;
  boss?: string;
  quirk?: string;
  depth: number;
  gen: CaveGen;
  kit: CardInst[];
  hp: number;
  maxHp: number;
  noShuffle?: boolean;
}

export function createCave(o: CaveOpts, rng: Rng, ctx: Ctx): CaveState {
  const g = o.gen;
  let light = o.boss === 'root' ? 18 : o.boss ? 14 : 8;
  light += at(ctx, 'autobright', [1, 2, 4]);
  if (o.quirk === 'dark') light -= 3;
  if (ctx.patch >= 4) light -= 1;
  const cave: CaveState = {
    name: o.name, stratum: o.stratum, boss: o.boss, quirk: o.quirk, depth: o.depth,
    w: g.w, h: g.h, cells: g.cells, start: g.start, exit: g.exit, relays: g.relays, dead: g.dead,
    mobs: [], deploys: [],
    pos: g.start, hp: o.hp, maxHp: o.maxHp, block: 0,
    energy: 0, maxEnergy: 3,
    steps: 0, maxSteps: 3 + (lvl(ctx, 'pedometer') === 3 ? 1 : 0) + (ctx.explorer === 'courier' ? 1 : 0),
    light, darkTurns: 0, turn: 0,
    handSize: 5 + (lvl(ctx, 'pockets') === 3 ? 1 : 0) - (ctx.patch >= 7 ? 1 : 0),
    hand: [], draw: o.noShuffle ? [...o.kit] : rng.shuffle(o.kit.map((c) => ({ ...c }))), discard: [], exhausted: [],
    boost: 0, nextEnergy: 0, nextDraw: 0, hitThisTurn: false, techThisTurn: 0, kills: 0, stepsTaken: 0,
    nextUid: 1000, phase: 'play', found: 0, lore: [],
    ...(ctx.explorer === 'surveyor' ? { hat: true } : {}),
  };
  for (const m of g.mobs) cave.mobs.push(makeMob(cave, ctx, m.id, m.cell));
  const ev: CaveEvent[] = [];
  if (ctx.apps.has('mohomaps') || o.boss === 'root') {
    if (o.boss === 'root' || lvl(ctx, 'mohomaps') >= 2) for (const r of cave.relays) cave.cells[r.cell].seen = true;
    if (cave.exit >= 0) cave.cells[cave.exit].seen = true;
  }
  for (const r of cave.relays) if (r.on) illuminate(cave, r.cell, 1, ev);
  lookAround(cave, cave.pos, visionRadius(cave, ctx), ev);
  // a warden always knows you are there
  for (const m of cave.mobs) if (CREATURES[m.id].boss) { m.awake = true; cave.cells[m.cell].seen = true; }
  beginTurn(cave, ctx, rng, ev);
  return cave;
}

// ---------------------------------------------------------------- walking on across quiet turns

/** A cell, and the Steps still in hand on arriving there. */
interface Stand { cell: number; left: number; turns: number; from?: Stand }

/**
 * The quickest way to every lit cell when walking on over several turns: fewest turns, then most Steps left over.
 * A turn is never ended on a vent, so it may pay to stop short of one.
 */
function routes(cave: CaveState): Map<number, Stand> {
  const best = new Map<number, Stand>();
  const done = new Set<number>();
  let now: Stand[] = [{ cell: cave.pos, left: cave.steps, turns: 0 }];
  while (now.length) {
    const next: Stand[] = [];
    // within a turn, look at the ways with the most Steps left first
    for (let left = Math.max(...now.map((s) => s.left)); left >= 0; left--) {
      for (let k = 0; k < now.length; k++) {
        const s = now[k];
        const key = s.cell * 64 + s.left;
        if (s.left !== left || done.has(key)) continue;
        done.add(key);
        if (!best.has(s.cell)) best.set(s.cell, s);
        for (const v of neighbors4(cave, s.cell)) {
          const c = enterCost(cave, v);
          if (c <= left && free(cave, v) && cave.cells[v].seen) now.push({ cell: v, left: left - c, turns: s.turns, from: s });
        }
        if (cave.cells[s.cell].t !== 'vent') next.push({ cell: s.cell, left: cave.maxSteps, turns: s.turns + 1, from: s });
      }
    }
    now = next.filter((s) => !done.has(s.cell * 64 + s.left));
  }
  return best;
}

/** Nothing is awake, and ending the turn right here would cost no HP. */
export function quietTurn(cave: CaveState, ctx: Ctx): boolean {
  return cave.phase === 'play' && !cave.mobs.some((m) => m.awake) && forecast(cave, ctx).damage === 0;
}

/**
 * Lit cells out of reach this turn that you could simply keep walking to, with the turns (and so the
 * Light) it takes. Empty as soon as anything is awake: from then on every turn is yours to end.
 */
export function travelMap(cave: CaveState, ctx: Ctx): Map<number, number> {
  const out = new Map<number, number>();
  if (cave.phase !== 'play' || cave.darkTurns > 0 || cave.mobs.some((m) => m.awake)) return out;
  if (cave.steps === 0 && !quietTurn(cave, ctx)) return out;
  for (const [cell, r] of routes(cave)) if (r.turns > 0 && r.turns < cave.light) out.set(cell, r.turns);
  return out;
}

/** Where to walk with the Steps left this turn on the way to `target`: the current cell if the turn must end first, -1 if there is no way. */
export function travelLeg(cave: CaveState, target: number): number {
  let s = routes(cave).get(target);
  while (s && s.turns > 0) s = s.from;
  return s ? s.cell : -1;
}

/** True when the only thing left to do is end the turn. */
export function nothingLeft(cave: CaveState, ctx: Ctx): boolean {
  if (cave.phase !== 'play' || wayDown(cave)) return false;
  if (tapActions(cave, ctx).size) return false;
  const sig = computeSignal(cave, ctx);
  return !cave.hand.some((c) => !cardBlocked(cave, ctx, c, sig));
}
