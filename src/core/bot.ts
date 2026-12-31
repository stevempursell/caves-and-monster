// A heuristic player. Used by the balance simulator (tools/sim.ts) and by the end-to-end test,
// which asks it for one action at a time and performs that action through the real UI.
import { runTap, runPlay, runEndTurn, runDescend, ctxOf } from './run';
import type { CaveState, RunState } from './types';
import { CARDS, cardCost } from './content/cards';
import { cardBlocked, exitOpen, forecast, free, inDark, needsTarget, playerBars, previewPlay, reachable, tapActions, validTargets, wayDown } from './cave';
import { computeSignal, manhattan, neighbors4 } from './signal';
import { Rng } from './rng';

export interface Actor {
  tap(cell: number): boolean;
  play(handIdx: number, target?: number): boolean;
  endTurn(): boolean;
  descend(): boolean;
}

export const direct = (run: RunState): Actor => ({
  tap: (cell) => runTap(run, cell).ok,
  play: (i, target = -1) => runPlay(run, i, target).ok,
  endTurn: () => runEndTurn(run).ok,
  descend: () => runDescend(run).ok,
});

export type BotAction = { kind: 'tap'; cell: number } | { kind: 'play'; i: number; target: number } | { kind: 'end' } | { kind: 'descend' };

const STOP = Symbol('stop');

/** The single next thing the bot would do, without doing it. */
export function nextAction(run: RunState): BotAction | null {
  let found: BotAction | null = null;
  const stop = (a: BotAction): never => { found = a; throw STOP; };
  const pos = run.cave!.pos;
  try {
    botTurn(run, {
      tap: (cell) => stop({ kind: 'tap', cell }),
      play: (i, target = -1) => stop({ kind: 'play', i, target }),
      endTurn: () => stop({ kind: 'end' }),
      descend: () => stop({ kind: 'descend' }),
    });
  } catch (e) {
    if (e !== STOP) throw e;
  } finally {
    run.cave!.pos = pos;
  }
  return found;
}

let A: Actor;

const ATTACKS = new Set(['pickaxe', 'sling', 'zap', 'rebar', 'feedback', 'dash', 'shove', 'dynamite', 'sporebomb', 'tuningfork', 'surge', 'snapshot', 'overgrowth', 'translate', 'meshnet',
  'boulder', 'highbeam', 'oil', 'dart', 'puffball', 'harvest', 'broadcast', 'laser', 'wallofsound', 'jackhammer', 'bombsling', 'batteringrun', 'grapple',
  'burningglass', 'selfiestand', 'mushroomcloud', 'quillburst', 'reaper', 'holdmusic', 'blindguard', 'flare']);
const BLOCKS = ['wallofsound', 'livingcoat', 'firewall', 'mirror', 'mosscloak', 'blindguard', 'brace'];

/** Damage a stack of Poison will do before it fades or the creature dies. */
const poisonWorth = (p: number, hp: number) => Math.min(hp, (p * (p + 1)) / 2) * 0.75;

function threat(cave: CaveState) {
  return cave.mobs.filter((m) => m.awake && cave.cells[m.cell].seen);
}

/** Value of a card play: damage dealt and creatures removed, judged on a copy. */
function attackValue(run: RunState, i: number, target: number, danger: number): number {
  const cave = run.cave!;
  const ctx = ctxOf(run);
  const { res, after } = previewPlay(cave, ctx, new Rng(run.rng), i, target);
  if (!res.ok) return -1;
  let v = 0;
  for (const m of cave.mobs) {
    const a = after.mobs.find((x) => x.uid === m.uid);
    const w = m.awake ? 1 : 0.5;
    if (!a) v += (m.hp + 6 + m.atk * 2) * w;
    else v += ((m.hp - a.hp) + (a.stun > m.stun ? m.atk * 1.5 : 0) + (a.docile > m.docile ? m.atk * 2.5 : 0) + poisonWorth(a.poison, a.hp) - poisonWorth(m.poison, m.hp)) * w;
  }
  v += Math.min(Math.max(0, danger - cave.block), after.block - cave.block);
  v -= (cave.hp - after.hp) * 2.5;
  if (after.phase === 'dead') v -= 100;
  if (after.phase === 'won') v += 50;
  v += (after.found - cave.found) * 0.6;
  // the Echo makes every card cost something
  const echo = after.mobs.find((m) => m.id === 'echo');
  if (echo && cave.played && manhattan(cave, echo.cell, cave.pos) <= 4) v -= echo.atk * 0.8;
  return v - cardCost(cave.hand[i].id, cave.hand[i].up) * 0.4;
}

function bestAttack(run: RunState): { i: number; target: number; v: number } | null {
  const cave = run.cave!;
  const ctx = ctxOf(run);
  let best: { i: number; target: number; v: number } | null = null;
  const danger = threat(cave).length ? forecast(cave, ctx).damage : 0;
  cave.hand.forEach((c, i) => {
    if (!ATTACKS.has(c.id) || cardBlocked(cave, ctx, c)) return;
    const targets = needsTarget(c.id) ? validTargets(cave, ctx, c) : [-1];
    for (const t of targets) {
      if (CARDS[c.id].target === 'strike' && t >= 0 && !cave.mobs.some((m) => m.cell === t)) continue; // no idle digging
      const v = attackValue(run, i, t, danger);
      if (v > 1.2 && (!best || v > best.v)) best = { i, target: t, v };
    }
  });
  return best;
}

/** Walking distances over what has been seen (ignores the Step budget). */
function distances(cave: CaveState, from: number): Map<number, number> {
  const d = new Map<number, number>([[from, 0]]);
  const q = [from];
  for (let qi = 0; qi < q.length; qi++) {
    const u = q[qi];
    for (const v of neighbors4(cave, u)) {
      if (d.has(v) || !cave.cells[v].seen || (!free(cave, v) && v !== cave.pos)) continue;
      d.set(v, d.get(u)! + 1);
      q.push(v);
    }
  }
  return d;
}

/** Where the bot wants to walk when nothing is hunting it. */
function goal(run: RunState): number {
  const cave = run.cave!;
  const d = distances(cave, cave.pos);
  const hurt = cave.hp < cave.maxHp - 4;
  const hasTech = run.kit.some((c) => CARDS[c.id].type === 'tech');
  let best = -1, bs = Infinity;
  const consider = (cell: number, bias: number) => {
    const dd = d.get(cell);
    if (dd === undefined || dd === 0) return;
    if (dd + bias < bs) { bs = dd + bias; best = cell; }
  };
  const budget = cave.light * cave.maxSteps;
  for (const [cell] of d) {
    const p = cave.cells[cell].poi;
    if (p === 'cache' || p === 'packet' || p === 'local') consider(cell, 0);
    if (p === 'spring' && hurt) consider(cell, -2);
  }
  // a sealed shaft only opens once every relay is on: those come first, lamp or no lamp
  const sealed = cave.quirk === 'gate' && !exitOpen(cave) && cave.hole === undefined;
  for (const r of cave.relays) {
    if (r.on || !cave.cells[r.cell].seen) continue;
    if (!hasTech && cave.quirk !== 'gate' && cave.boss !== 'root') continue;
    for (const v of neighbors4(cave, r.cell)) {
      if (v === cave.pos) return v;
      consider(v, sealed ? -3 : 1);
    }
  }
  if (best >= 0 && (sealed || bs * 1.6 < budget)) return best;
  const outs = [cave.exit, cave.hole ?? -1].filter((c) => c >= 0 && cave.cells[c].seen && wayDown(cave, c) && d.has(c));
  if (outs.length) return outs.sort((a, b) => d.get(a)! - d.get(b)!)[0];
  // frontier: a seen open cell next to something unseen
  best = -1; bs = Infinity;
  for (const [cell, dd] of d) {
    if (dd === 0) continue;
    if (neighbors4(cave, cell).some((v) => !cave.cells[v].seen)) {
      const pull = cave.exit >= 0 ? manhattan(cave, cell, cave.exit) * 0.15 : 0;
      if (dd + pull < bs) { bs = dd + pull; best = cell; }
    }
  }
  return best;
}

function stepToward(run: RunState, target: number): boolean {
  const cave = run.cave!;
  const ctx = ctxOf(run);
  const r = reachable(cave, ctx);
  if (r.cost.has(target) && target !== cave.pos) return A.tap(target);
  const d = distances(cave, target);
  let best = -1, bd = d.get(cave.pos) ?? Infinity;
  for (const [cell] of r.cost) {
    const dd = d.get(cell);
    if (dd !== undefined && dd < bd) { bd = dd; best = cell; }
  }
  return best >= 0 && A.tap(best);
}

function playIf(run: RunState, id: string, target = -1): boolean {
  const cave = run.cave!;
  const i = cave.hand.findIndex((c) => c.id === id);
  if (i < 0 || cardBlocked(cave, ctxOf(run), cave.hand[i])) return false;
  return A.play(i, target);
}

/** Play one whole turn of the current cave. With no actor given, acts on the run directly. */
export function botTurn(run: RunState, actor: Actor = direct(run)) {
  A = actor;
  for (let guard = 0; guard < 60; guard++) {
    const cave = run.cave!;
    if (cave.phase !== 'play') return;
    const ctx = ctxOf(run);
    const foes = threat(cave);
    // leave when the lamp is low or there is nothing left worth the oil
    if (wayDown(cave)) {
      const g = goal(run);
      if (g < 0 || g === cave.exit || g === cave.hole || cave.light <= 2 || cave.hp <= cave.maxHp * 0.3) { A.descend(); return; }
    }
    // the Root is armoured by every dark relay: light them before anything else
    if (cave.boss === 'root' && cave.steps > 0) {
      const off = cave.relays.filter((r) => !r.on);
      if (off.length) {
        const adj = off.find((r) => manhattan(cave, r.cell, cave.pos) === 1);
        if (adj) { if (A.tap(adj.cell)) continue; }
        else {
          const d = distances(cave, cave.pos);
          let best = -1, bd = Infinity;
          for (const r of off) for (const v of neighbors4(cave, r.cell)) { const dd = d.get(v); if (dd !== undefined && dd < bd) { bd = dd; best = v; } }
          if (best >= 0 && stepToward(run, best)) continue;
        }
      }
    }
    // free value first
    if (foes.length && playerBars(cave, ctx) > 0 && cave.hand.some((c) => CARDS[c.id].type === 'tech' && ATTACKS.has(c.id)) && playIf(run, 'lens')) continue;
    const atk = bestAttack(run);
    // a bonus for the turn goes first, if there are attacks to follow it
    const swings = cave.hand.filter((c) => ATTACKS.has(c.id) && !cardBlocked(cave, ctx, c)).length;
    if (atk && swings && (playIf(run, 'fulltilt') || playIf(run, 'windup'))) continue;
    if (atk) { A.play(atk.i, atk.target); continue; }
    if (cave.hp <= cave.maxHp - 5 && (playIf(run, 'properlunch') || playIf(run, 'hearth') || playIf(run, 'firstaid') || playIf(run, 'ration') || playIf(run, 'stove'))) continue;
    if (cave.hp <= cave.maxHp - 3) {
      const i = cave.hand.findIndex((c) => c.id === 'leech');
      const m = i < 0 || cardBlocked(cave, ctx, cave.hand[i]) ? undefined : cave.mobs.filter((x) => x.poison >= 3 && validTargets(cave, ctx, cave.hand[i]).includes(x.cell)).sort((a, b) => b.poison - a.poison)[0];
      if (m && A.play(i, m.cell)) continue;
    }
    if (cave.light <= 3 && (playIf(run, 'hearth') || playIf(run, 'lantern') || playIf(run, 'stove'))) continue;
    if (cave.energy >= 2 && (playIf(run, 'dynamo') || playIf(run, 'voicemail') || playIf(run, 'thermos') || playIf(run, 'ping'))) continue;
    if (cave.energy >= 1 && cave.hand.some((c) => c.id === 'glowstick')) {
      const i = cave.hand.findIndex((c) => c.id === 'glowstick');
      const t = validTargets(cave, ctx, cave.hand[i]).sort((a, b) => Number(cave.cells[a].seen) - Number(cave.cells[b].seen))[0];
      if (t !== undefined && A.play(i, t)) continue;
    }
    if (foes.length && cave.energy >= 2 && cave.hand.length >= 3 && !swings && playIf(run, 'compost')) continue;
    if (foes.length && playIf(run, 'adrenaline')) continue;
    // switch on a relay we are standing beside
    const taps = tapActions(cave, ctx);
    let tapped = false;
    for (const [cell, a] of taps) {
      if (a.kind === 'relay' && (run.kit.some((c) => CARDS[c.id].type === 'tech') || cave.quirk === 'gate' || cave.boss === 'root')) { tapped = A.tap(cell); break; }
      if (a.kind === 'geode' && !foes.length && cave.steps >= 2) { tapped = A.tap(cell); break; }
    }
    if (tapped) continue;
    if (foes.length) {
      // get to where one of our cards can reach something, taking the least punishment
      const attackers = cave.hand.filter((c) => ATTACKS.has(c.id) && cardCost(c.id, c.up) <= cave.energy && needsTarget(c.id));
      if (attackers.length && cave.steps > 0) {
        const r = reachable(cave, ctx);
        let best = -1, bs = Infinity;
        const home = cave.pos;
        for (const [cell, cost] of r.cost) {
          if (cell === home) continue;
          cave.pos = cell;
          const sig = computeSignal(cave, ctx);
          const can = attackers.some((c) => !cardBlocked(cave, ctx, c, sig) && validTargets(cave, ctx, c, sig).some((t) => cave.mobs.some((m) => m.cell === t)));
          cave.pos = home;
          if (!can) continue;
          const s = forecast(cave, ctx, cell).damage + r.hurt.get(cell)! + cost * 0.1;
          if (s < bs) { bs = s; best = cell; }
        }
        if (best >= 0 && A.tap(best)) continue;
      }
      if (cave.steps === 0 && attackers.length && playIf(run, 'hustle')) continue;
      // nothing in reach: close the distance (through unexplored ground if need be)
      let cornered = false;
      // the dark hurts wherever we stand in it, so it is no reason to stay put
      const bitten = () => { const f = forecast(cave, ctx); return f.damage > f.dark; };
      if (cave.steps > 0 && attackers.length && !bitten()) {
        cornered = true; // set aside below if we do manage to close in
        const d = distances(cave, cave.pos);
        let best = -1, bd = Infinity;
        const here = Math.min(...foes.map((m) => manhattan(cave, m.cell, cave.pos)));
        for (const [cell, dd] of d) {
          const md = Math.min(...foes.map((m) => manhattan(cave, m.cell, cell)));
          if (md < here && md + dd * 0.2 < bd) { bd = md + dd * 0.2; best = cell; }
        }
        if (cave.darkTurns > 0) {
          // the lamp is out: no more sidling up to a wall with a creature behind it. Leave; or, since a warden
          // has to be beaten, go to it by a way that is known to be open, and look for one if there is none
          best = -1; bd = Infinity;
          if (cave.boss) for (const m of foes) for (const v of neighbors4(cave, m.cell)) { const dd = d.get(v); if (dd && dd < bd) { bd = dd; best = v; } }
        }
        if (best >= 0 && stepToward(run, best)) continue;
      }
      // a foe we cannot get at and that cannot hurt us is not worth dying in the dark for
      const d = distances(cave, cave.pos);
      const walledOff = foes.every((m) => !neighbors4(cave, m.cell).some((v) => d.has(v)));
      if (!(walledOff || cornered) || bitten() || cave.steps === 0) break;
    }
    // nobody about: explore
    const g = goal(run);
    if (g >= 0 && cave.steps > 0 && stepToward(run, g)) continue;
    if (g >= 0 && cave.steps === 0 && playIf(run, 'hustle')) continue;
    break;
  }
  const cave = run.cave!;
  if (cave.phase !== 'play') return;
  const ctx = ctxOf(run);
  // before ending: step out of harm's way if we can, then brace for what is left
  if ((threat(cave).length || inDark(cave, cave.pos)) && cave.steps > 0) {
    const r = reachable(cave, ctx);
    let best = cave.pos, bs = forecast(cave, ctx).damage;
    for (const [cell] of r.cost) {
      const d = forecast(cave, ctx, cell).damage + r.hurt.get(cell)!;
      if (d < bs) { bs = d; best = cell; }
    }
    if (best !== cave.pos) A.tap(best);
  }
  for (let k = 0; k < 4; k++) {
    const c = run.cave!;
    if (c.phase !== 'play') return;
    const f = forecast(c, ctx).damage;
    if (f <= 0) break;
    if (!BLOCKS.some((id) => playIf(run, id))) break;
  }
  if (run.cave!.phase === 'play') A.endTurn();
}

