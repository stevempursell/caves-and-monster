// One cave of the expedition: movement, cards, creatures, light. Pure state transitions on CaveState.
// Nothing in the creature phase uses randomness, so the end of a turn can be forecast exactly.
import type { CardInst, CaveState, Deploy, DeployKind, Mob, Relay } from './types';
import { Rng } from './rng';
import type { CaveGen } from './gen';
import { CARDS, cardCost, cardRange, cardV } from './content/cards';
import { CREATURES } from './content/creatures';
import { computeSignal, manhattan, neighbors4, type Ctx, type SignalResult } from './signal';

/** Loose event record for the UI to animate. */
export interface CaveEvent {
  t:
    | 'move' | 'reveal' | 'wake' | 'pickup' | 'relay' | 'hit' | 'kill' | 'hurt' | 'block' | 'heal' | 'draw'
    | 'stun' | 'push' | 'poison' | 'docile' | 'deploy' | 'expire' | 'mobmove' | 'mobattack' | 'spawn' | 'dig'
    | 'beam' | 'aim' | 'photo' | 'backup' | 'light' | 'gain' | 'drain' | 'won' | 'dead' | 'lore' | 'text';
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
  return cave.quirk !== 'gate' || cave.relays.every((r) => r.on);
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
  if (b > 0 && ctx.apps.has('unlimited')) b += 1;
  if (b === 0 && ctx.apps.has('roaming')) b = 1;
  if (ctx.explorer === 'cantor') b += 1;
  return Math.min(MAX_BARS, b + cave.boost);
}

export function visionRadius(cave: CaveState, ctx: Ctx): number {
  if (cave.light <= 0) return DARK_VISION;
  return 2 + (ctx.apps.has('torch') ? 1 : 0);
}

function enterCost(cave: CaveState, ctx: Ctx, cell: number): number {
  return cave.cells[cell].moss && ctx.explorer !== 'surveyor' ? 2 : 1;
}

export interface Reach {
  cost: Map<number, number>;
  prev: Map<number, number>;
}

/** Cells you can walk to with the Steps you have left. */
export function reachable(cave: CaveState, ctx: Ctx, budget = cave.steps): Reach {
  const cost = new Map<number, number>([[cave.pos, 0]]);
  const prev = new Map<number, number>();
  const open = [cave.pos];
  while (open.length) {
    open.sort((a, b) => cost.get(a)! - cost.get(b)!);
    const u = open.shift()!;
    for (const v of neighbors4(cave, u)) {
      if (!free(cave, v) || !cave.cells[v].seen) continue;
      const c = cost.get(u)! + enterCost(cave, ctx, v);
      if (c > budget || (cost.has(v) && cost.get(v)! <= c)) continue;
      cost.set(v, c);
      prev.set(v, u);
      open.push(v);
    }
  }
  return { cost, prev };
}

export type TapAction = { kind: 'move'; cost: number } | { kind: 'relay'; cost: number } | { kind: 'geode'; cost: number };

/** What tapping each cell would do right now (no card selected). */
export function tapActions(cave: CaveState, ctx: Ctx): Map<number, TapAction> {
  const out = new Map<number, TapAction>();
  if (cave.phase !== 'play') return out;
  const r = reachable(cave, ctx);
  for (const [cell, cost] of r.cost) if (cell !== cave.pos) out.set(cell, { kind: 'move', cost });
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

function armorOf(cave: CaveState, m: Mob): number {
  if (m.id === 'root') return 3 * cave.relays.filter((r) => !r.on).length;
  return CREATURES[m.id].armor ?? 0;
}

function killMob(cave: CaveState, ctx: Ctx, m: Mob, ev: CaveEvent[]) {
  cave.mobs = cave.mobs.filter((x) => x !== m);
  const def = CREATURES[m.id];
  const loot = def.loot + (ctx.apps.has('filter') && def.loot > 0 ? 1 : 0);
  cave.found += loot;
  cave.kills++;
  ev.push({ t: 'kill', uid: m.uid, id: m.id, cell: m.cell, n: loot });
  if (def.boss) {
    cave.phase = 'won';
    ev.push({ t: 'won' });
  }
}

/** Damage to a creature. `attack` = a card of yours (gets attack bonuses, soaked by armour). */
export function hitMob(cave: CaveState, ctx: Ctx, m: Mob, dmg: number, ev: CaveEvent[], attack = true, sig?: SignalResult): number {
  if (!cave.mobs.includes(m)) return 0;
  if (attack) {
    if (ctx.apps.has('streak')) dmg += Math.min(4, cave.kills);
    if (ctx.apps.has('darkmode') && cave.light <= 0) dmg += 3;
    if (ctx.apps.has('fivebars') && playerBars(cave, ctx, sig) >= 5) dmg *= 2;
    dmg = Math.max(1, dmg - armorOf(cave, m));
  }
  dmg = Math.max(0, Math.round(dmg));
  if (!m.awake) m.awake = true;
  m.hp -= dmg;
  ev.push({ t: 'hit', uid: m.uid, cell: m.cell, n: dmg });
  if (m.hp <= 0) killMob(cave, ctx, m, ev);
  return dmg;
}

function stunMob(cave: CaveState, ctx: Ctx, m: Mob, turns: number, ev: CaveEvent[]) {
  if (CREATURES[m.id].boss || !cave.mobs.includes(m)) return;
  m.stun = Math.max(m.stun, turns);
  ev.push({ t: 'stun', uid: m.uid, cell: m.cell });
  if (ctx.apps.has('strobe')) hitMob(cave, ctx, m, 3, ev, false);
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
  if (CREATURES[m.id].boss) return false;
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
    if (ctx.apps.has('twofactor') && !cave.hitThisTurn) dmg = Math.max(0, dmg - 2);
    cave.hitThisTurn = true;
    const b = Math.min(cave.block, dmg);
    cave.block -= b;
    dmg -= b;
    if (b) ev.push({ t: 'block', n: b });
  }
  if (dmg > 0) {
    cave.hp -= dmg;
    ev.push({ t: 'hurt', n: dmg, cell: o.by?.cell, text: o.cause });
  }
  if (o.by && o.melee && ctx.apps.has('autoreply') && cave.mobs.includes(o.by)) hitMob(cave, ctx, o.by, 3, ev, false);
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
  ev.push({ t: 'relay', cell: r.cell, on: true });
  illuminate(cave, r.cell, 2, ev);
  if (ctx.apps.has('admin')) {
    cave.block += 4;
    ev.push({ t: 'gain', text: '+4 Block' });
    drawCards(cave, rng, 1, ev);
  }
  if (ctx.apps.has('push')) {
    for (const m of [...cave.mobs]) if (manhattan(cave, m.cell, r.cell) <= 3) hitMob(cave, ctx, m, 5, ev, false);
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
  const c = cave.cells[cave.pos];
  if (c.poi === 'cache') {
    const q = 5 + rng.int(0, 3) + cave.stratum;
    c.poi = undefined;
    cave.found += q;
    ev.push({ t: 'pickup', id: 'cache', cell: cave.pos, n: q });
  } else if (c.poi === 'packet') {
    c.poi = undefined;
    const q = 2 + (ctx.apps.has('journal') ? 3 : 0);
    cave.found += q;
    ev.push({ t: 'pickup', id: 'packet', cell: cave.pos, n: q });
    ev.push({ t: 'lore', cell: cave.pos });
    if (ctx.apps.has('journal')) heal(cave, 3, ev);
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
      cave.light += 3;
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
    const r = reachable(cave, ctx);
    const path: number[] = [];
    for (let c = cell; c !== cave.pos; c = r.prev.get(c)!) path.unshift(c);
    const walked: number[] = [];
    for (const c of path) {
      cave.steps -= enterCost(cave, ctx, c);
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
    case 'line':
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        let x = cave.pos % cave.w, y = Math.floor(cave.pos / cave.w);
        for (let k = 0; k < range; k++) {
          x += dx; y += dy;
          if (x < 0 || y < 0 || x >= cave.w || y >= cave.h) break;
          const v = y * cave.w + x;
          if (mobAt(cave, v)) { out.push(v); break; }
          if (!free(cave, v) || !cave.cells[v].seen) break;
          out.push(v);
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
  if (needsTarget(card.id) && !validTargets(cave, ctx, card, sig).length) return 'Nothing in reach to use it on.';
  return null;
}

function deploy(cave: CaveState, ctx: Ctx, kind: DeployKind, cell: number, life: number, v: number, ev: CaveEvent[]) {
  const bonus = ctx.apps.has('hotspothero') && kind !== 'snare' ? 2 : 0;
  cave.deploys.push({ uid: cave.nextUid++, kind, cell, life: life + bonus, v });
  ev.push({ t: 'deploy', id: kind, cell });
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
      cave.light += v;
      ev.push({ t: 'light', n: v });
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
      const dx = Math.sign((target % cave.w) - (cave.pos % cave.w)), dy = Math.sign(Math.floor(target / cave.w) - Math.floor(cave.pos / cave.w));
      const stop = m ? target - dx - dy * cave.w : target;
      if (stop !== cave.pos) {
        ev.push({ t: 'move', cells: [stop], id: 'dash' });
        cave.pos = stop;
        arrive(cave, ctx, rng, ev);
      }
      if (m) hitMob(cave, ctx, m, v, ev, true, sig);
      break;
    }
    case 'sporebomb':
      for (const x of near(target, 1)) { x.poison += v; x.awake = true; ev.push({ t: 'poison', uid: x.uid, cell: x.cell, n: v }); }
      break;
    case 'overgrowth':
      for (const x of cave.mobs) if (x.awake) { x.poison = x.poison * 2 + v; ev.push({ t: 'poison', uid: x.uid, cell: x.cell, n: x.poison }); }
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
  (def.exhaust ? cave.exhausted : cave.discard).push(card);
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

export function makeMob(cave: CaveState, ctx: Ctx, id: string, cell: number, awake = false): Mob {
  const def = CREATURES[id];
  const scale = def.boss ? 1 : 1 + 0.15 * cave.depth;
  let hp = def.hp * scale;
  if (ctx.patch >= 1 && !def.boss) hp *= 1.15;
  if (ctx.patch >= 5 && def.boss) hp *= 1.25;
  const atk = def.atk + (def.boss ? 0 : Math.floor(cave.depth / 3)) + (ctx.patch >= 8 ? 1 : 0);
  return { uid: cave.nextUid++, id, cell, hp: Math.round(hp), maxHp: Math.round(hp), atk, awake, stun: 0, poison: 0, docile: 0, cd: 0 };
}

function spawnBeside(cave: CaveState, ctx: Ctx, parent: Mob, id: string, ev: CaveEvent[]) {
  if (cave.mobs.length >= 9) return;
  const c = freeBeside(cave, parent.cell);
  if (c < 0) return;
  const m = makeMob(cave, ctx, id, c, true);
  cave.mobs.push(m);
  ev.push({ t: 'spawn', uid: m.uid, id, cell: c });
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

/** Everything that lives here takes its turn. Deterministic. */
export function mobPhase(cave: CaveState, ctx: Ctx, ev: CaveEvent[]) {
  for (const m of [...cave.mobs]) {
    if (cave.phase !== 'play') return;
    if (!cave.mobs.includes(m)) continue;
    const def = CREATURES[m.id];
    if (m.poison > 0) {
      hitMob(cave, ctx, m, m.poison, ev, false);
      if (ctx.explorer !== 'forager' || cave.turn % 2 === 0) m.poison--;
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
      case 'hoarder':
        m.cd++;
        if (m.cd % 3 === 0) spawnBeside(cave, ctx, m, 'grub', ev);
        else chase(cave, ctx, m, ev);
        break;
      case 'bloom':
        m.cd++;
        if (manhattan(cave, m.cell, cave.pos) <= def.range) bite(cave, ctx, m, m.atk, ev, false);
        if (m.cd % 2 === 0) spawnBeside(cave, ctx, m, 'sporeling', ev);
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
  cave.hitThisTurn = false;
  cave.techThisTurn = 0;
  const raw = computeSignal(cave, ctx).bars[cave.pos];
  cave.energy = cave.maxEnergy + cave.nextEnergy;
  cave.steps = cave.maxSteps;
  if (ctx.apps.has('delivery') && playerBars(cave, ctx) >= 3) cave.energy += 1;
  if (ctx.apps.has('airplane') && raw === 0) { cave.energy += 1; cave.steps += 1; }
  drawCards(cave, rng, cave.handSize + cave.nextDraw - cave.hand.length, ev);
  cave.nextEnergy = 0;
  cave.nextDraw = 0;
}

/** After your turn: creatures act, hazards bite, the lamp burns down, and a new hand is dealt. */
function closeTurn(cave: CaveState, ctx: Ctx, ev: CaveEvent[]) {
  for (const d of cave.deploys) {
    if (d.kind !== 'spore') continue;
    for (const m of cave.mobs) if (manhattan(cave, m.cell, d.cell) <= 1) { m.poison += d.v; m.awake = true; ev.push({ t: 'poison', uid: m.uid, cell: m.cell, n: d.v }); }
  }
  mobPhase(cave, ctx, ev);
  if (cave.phase !== 'play') return;
  if (cave.cells[cave.pos].t === 'vent') hurt(cave, ctx, 3, ev, { cause: 'a steam vent' });
  for (const m of [...cave.mobs]) if (cave.cells[m.cell].t === 'vent') hitMob(cave, ctx, m, 3, ev, false);
  if (cave.phase !== 'play') return;
  for (const d of cave.deploys) if (d.kind !== 'snare') d.life--;
  for (const d of cave.deploys) if (d.life <= 0) ev.push({ t: 'expire', id: d.kind, cell: d.cell });
  cave.deploys = cave.deploys.filter((d) => d.life > 0);
  if (cave.light > 0) cave.light--;
  if (cave.light <= 0) {
    cave.darkTurns++;
    // Dark Mode flattens the clock but never removes it: a run that cannot end is not a build, it is a bug
    hurt(cave, ctx, ctx.apps.has('darkmode') ? 1 : cave.darkTurns, ev, { pierce: true, cause: 'the dark' });
  }
}

export function endTurn(cave: CaveState, ctx: Ctx, rng: Rng): ActResult {
  if (cave.phase !== 'play') return no('The cave is done.');
  const ev: CaveEvent[] = [];
  cave.discard.push(...cave.hand);
  cave.hand = [];
  closeTurn(cave, ctx, ev);
  if (cave.phase === 'play') beginTurn(cave, ctx, rng, ev);
  return { ok: true, events: ev };
}

/** Leave by the way down. */
export function descend(cave: CaveState): ActResult {
  if (cave.phase !== 'play') return no('The cave is done.');
  if (cave.pos !== cave.exit) return no('Stand on the way down first.');
  if (!exitOpen(cave)) return no('Sealed. Switch on every relay to open it.');
  cave.phase = 'won';
  return { ok: true, events: [{ t: 'won' }] };
}

export interface Forecast {
  /** HP you would lose by ending the turn standing where you are (or at `at`) */
  damage: number;
  dead: boolean;
  /** per creature uid: damage it deals to you, whether it moves, special marker */
  mobs: Map<number, { dmg: number; moves: boolean; note?: 'aim' | 'beam' | 'spawn' | 'drain' }>;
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
    else if (e.t === 'aim') get(e.uid).note = 'aim';
    else if (e.t === 'beam') { get(e.uid).note = 'beam'; beam = e.cells ?? []; }
    else if (e.t === 'drain') get(e.uid).note = 'drain';
  }
  for (const e of ev) if (e.t === 'spawn') for (const m of cave.mobs) if (CREATURES[m.id].boss) get(m.uid).note ??= 'spawn';
  return { damage: hp - c.hp, dead: c.phase === 'dead', mobs, beam };
}

/** Cells the Auditor will sweep next turn if it is taking aim now. */
export function aimedCells(cave: CaveState): number[] {
  const a = cave.mobs.find((m) => m.id === 'auditor' && m.cd % 4 === 3 && m.stun === 0);
  return a ? beamCells(cave, a.cell) : [];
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
  let light = o.boss === 'root' ? 18 : o.boss ? 14 : 10;
  if (ctx.apps.has('autobright')) light += 3;
  if (o.quirk === 'dark') light -= 3;
  if (ctx.patch >= 4) light -= 1;
  const cave: CaveState = {
    name: o.name, stratum: o.stratum, boss: o.boss, quirk: o.quirk, depth: o.depth,
    w: g.w, h: g.h, cells: g.cells, start: g.start, exit: g.exit, relays: g.relays, dead: g.dead,
    mobs: [], deploys: [],
    pos: g.start, hp: o.hp, maxHp: o.maxHp, block: 0,
    energy: 0, maxEnergy: 3,
    steps: 0, maxSteps: 3 + (ctx.apps.has('pedometer') ? 1 : 0) + (ctx.explorer === 'courier' ? 1 : 0),
    light, darkTurns: 0, turn: 0,
    handSize: 5 + (ctx.apps.has('pockets') ? 1 : 0) - (ctx.patch >= 7 ? 1 : 0),
    hand: [], draw: o.noShuffle ? [...o.kit] : rng.shuffle(o.kit.map((c) => ({ ...c }))), discard: [], exhausted: [],
    boost: 0, nextEnergy: 0, nextDraw: 0, hitThisTurn: false, techThisTurn: 0, kills: 0, stepsTaken: 0,
    nextUid: 1000, phase: 'play', found: 0, lore: [],
  };
  for (const m of g.mobs) cave.mobs.push(makeMob(cave, ctx, m.id, m.cell));
  const ev: CaveEvent[] = [];
  if (ctx.apps.has('mohomaps') || o.boss === 'root') {
    for (const r of cave.relays) cave.cells[r.cell].seen = true;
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

/** Shortest routes over lit ground, in whole turns: turns to end first, then Steps used in the last one. */
function routes(cave: CaveState, ctx: Ctx) {
  const best = new Map<number, { turns: number; left: number }>([[cave.pos, { turns: 0, left: cave.steps }]]);
  const prev = new Map<number, number>();
  const better = (a: { turns: number; left: number }, b: { turns: number; left: number }) => a.turns < b.turns || (a.turns === b.turns && a.left > b.left);
  const open = [cave.pos];
  while (open.length) {
    open.sort((a, b) => (better(best.get(a)!, best.get(b)!) ? -1 : 1));
    const u = open.shift()!;
    const at = best.get(u)!;
    for (const v of neighbors4(cave, u)) {
      if (!free(cave, v) || !cave.cells[v].seen) continue;
      const c = enterCost(cave, ctx, v);
      if (c > cave.maxSteps) continue;
      const n = c <= at.left ? { turns: at.turns, left: at.left - c } : { turns: at.turns + 1, left: cave.maxSteps - c };
      if (best.has(v) && !better(n, best.get(v)!)) continue;
      best.set(v, n);
      prev.set(v, u);
      open.push(v);
    }
  }
  return { best, prev };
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
  if (cave.phase !== 'play' || cave.mobs.some((m) => m.awake)) return out;
  if (cave.steps === 0 && !quietTurn(cave, ctx)) return out;
  for (const [cell, r] of routes(cave, ctx).best) if (r.turns > 0 && r.turns < cave.light) out.set(cell, r.turns);
  return out;
}

/** Where to walk with the Steps left this turn on the way to `target`: the current cell if the turn must end first, -1 if there is no way. */
export function travelLeg(cave: CaveState, ctx: Ctx, target: number): number {
  const { best, prev } = routes(cave, ctx);
  if (!best.has(target)) return -1;
  const path: number[] = [];
  for (let c = target; c !== cave.pos; c = prev.get(c)!) path.unshift(c);
  let leg = cave.pos;
  for (const c of path) {
    if (best.get(c)!.turns > 0) break;
    // never rest on a vent on the way past it
    if (c === target || cave.cells[c].t !== 'vent') leg = c;
  }
  return leg;
}

/** True when the only thing left to do is end the turn. */
export function nothingLeft(cave: CaveState, ctx: Ctx): boolean {
  if (cave.phase !== 'play' || (cave.pos === cave.exit && exitOpen(cave))) return false;
  if (tapActions(cave, ctx).size) return false;
  const sig = computeSignal(cave, ctx);
  return !cave.hand.some((c) => !cardBlocked(cave, ctx, c, sig));
}
