// Balance simulator: a heuristic bot plays whole descents headlessly.
//   npx tsx tools/sim.ts [runs=40] [explorer=surveyor] [patch=0] [seed=1]
import { defaultProfile } from '../src/core/meta';
import { newRun, chooseOption, runTap, runPlay, runEndTurn, runDescend, finishCave, takeRewardCard, takeRewardApp, advance, shopBuy, shopMeal, leaveNode, springRest, springUpgrade, resolveEvent, eventChoiceAvailable, ctxOf, CORE } from '../src/core/run';
import type { CaveState, RunState } from '../src/core/types';
import { CARDS, cardCost } from '../src/core/content/cards';
import { CREATURES } from '../src/core/content/creatures';
import { EVENT_BY_ID } from '../src/core/content/events';
import { cardBlocked, exitOpen, forecast, free, needsTarget, playerBars, previewPlay, reachable, tapActions, validTargets, relayAt } from '../src/core/cave';
import { computeSignal, manhattan, neighbors4 } from '../src/core/signal';
import { Rng } from '../src/core/rng';

const ATTACKS = new Set(['pickaxe', 'sling', 'zap', 'rebar', 'feedback', 'dash', 'shove', 'dynamite', 'sporebomb', 'tuningfork', 'surge', 'snapshot', 'overgrowth', 'translate', 'meshnet']);

function threat(cave: CaveState) {
  return cave.mobs.filter((m) => m.awake && cave.cells[m.cell].seen);
}

/** Value of a card play: damage dealt and creatures removed, judged on a copy. */
function attackValue(run: RunState, i: number, target: number): number {
  const cave = run.cave!;
  const ctx = ctxOf(run);
  const { res, after } = previewPlay(cave, ctx, new Rng(run.rng), i, target);
  if (!res.ok) return -1;
  let v = 0;
  for (const m of cave.mobs) {
    const a = after.mobs.find((x) => x.uid === m.uid);
    const w = m.awake ? 1 : 0.5;
    if (!a) v += (m.hp + 6 + m.atk * 2) * w;
    else v += ((m.hp - a.hp) + (a.stun > m.stun ? m.atk * 1.5 : 0) + (a.docile > m.docile ? m.atk * 2.5 : 0) + (a.poison - m.poison) * 1.6) * w;
  }
  v -= (cave.hp - after.hp) * 2.5;
  if (after.phase === 'dead') v -= 100;
  if (after.phase === 'won') v += 50;
  v += (after.found - cave.found) * 0.6;
  return v - cardCost(cave.hand[i].id, cave.hand[i].up) * 0.4;
}

function bestAttack(run: RunState): { i: number; target: number; v: number } | null {
  const cave = run.cave!;
  const ctx = ctxOf(run);
  let best: { i: number; target: number; v: number } | null = null;
  cave.hand.forEach((c, i) => {
    if (!ATTACKS.has(c.id) || cardBlocked(cave, ctx, c)) return;
    const targets = needsTarget(c.id) ? validTargets(cave, ctx, c) : [-1];
    for (const t of targets) {
      if (c.id === 'pickaxe' && t >= 0 && !cave.mobs.some((m) => m.cell === t)) continue; // no idle digging
      const v = attackValue(run, i, t);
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
  for (const r of cave.relays) {
    if (r.on || !cave.cells[r.cell].seen) continue;
    if (!hasTech && cave.quirk !== 'gate' && cave.boss !== 'root') continue;
    for (const v of neighbors4(cave, r.cell)) consider(v, 1);
  }
  if (best >= 0 && bs * 1.6 < budget) return best;
  if (cave.exit >= 0 && cave.cells[cave.exit].seen && exitOpen(cave) && d.has(cave.exit)) return cave.exit;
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
  if (r.cost.has(target) && target !== cave.pos) return runTap(run, target).ok;
  const d = distances(cave, target);
  let best = -1, bd = d.get(cave.pos) ?? Infinity;
  for (const [cell] of r.cost) {
    const dd = d.get(cell);
    if (dd !== undefined && dd < bd) { bd = dd; best = cell; }
  }
  return best >= 0 && runTap(run, best).ok;
}

function playIf(run: RunState, id: string, target = -1): boolean {
  const cave = run.cave!;
  const i = cave.hand.findIndex((c) => c.id === id);
  if (i < 0 || cardBlocked(cave, ctxOf(run), cave.hand[i])) return false;
  return runPlay(run, i, target).ok;
}

export function botTurn(run: RunState) {
  for (let guard = 0; guard < 60; guard++) {
    const cave = run.cave!;
    if (cave.phase !== 'play') return;
    const ctx = ctxOf(run);
    const foes = threat(cave);
    // leave when the lamp is low or there is nothing left worth the oil
    if (cave.pos === cave.exit && exitOpen(cave)) {
      const g = goal(run);
      if (g < 0 || g === cave.exit || cave.light <= 2 || cave.hp <= cave.maxHp * 0.3) { runDescend(run); return; }
    }
    // the Root is armoured by every dark relay: light them before anything else
    if (cave.boss === 'root' && cave.steps > 0) {
      const off = cave.relays.filter((r) => !r.on);
      if (off.length) {
        const adj = off.find((r) => manhattan(cave, r.cell, cave.pos) === 1);
        if (adj) { if (runTap(run, adj.cell).ok) continue; }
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
    if (atk) { runPlay(run, atk.i, atk.target); continue; }
    if (cave.hp <= cave.maxHp - 5 && (playIf(run, 'firstaid') || playIf(run, 'ration'))) continue;
    if (cave.light <= 3 && playIf(run, 'lantern')) continue;
    if (cave.energy >= 2 && (playIf(run, 'thermos') || playIf(run, 'ping'))) continue;
    if (foes.length && playIf(run, 'adrenaline')) continue;
    // switch on a relay we are standing beside
    const taps = tapActions(cave, ctx);
    let tapped = false;
    for (const [cell, a] of taps) {
      if (a.kind === 'relay' && (run.kit.some((c) => CARDS[c.id].type === 'tech') || cave.quirk === 'gate' || cave.boss === 'root')) { tapped = runTap(run, cell).ok; break; }
      if (a.kind === 'geode' && !foes.length && cave.steps >= 2) { tapped = runTap(run, cell).ok; break; }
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
          const s = forecast(cave, ctx, cell).damage + cost * 0.1;
          if (s < bs) { bs = s; best = cell; }
        }
        if (best >= 0 && runTap(run, best).ok) continue;
      }
      if (cave.steps === 0 && attackers.length && playIf(run, 'hustle')) continue;
      // nothing in reach: close the distance (through unexplored ground if need be)
      if (cave.steps > 0 && attackers.length && forecast(cave, ctx).damage === 0) {
        const d = distances(cave, cave.pos);
        let best = -1, bd = Infinity;
        const here = Math.min(...foes.map((m) => manhattan(cave, m.cell, cave.pos)));
        for (const [cell, dd] of d) {
          const md = Math.min(...foes.map((m) => manhattan(cave, m.cell, cell)));
          if (md < here && md + dd * 0.2 < bd) { bd = md + dd * 0.2; best = cell; }
        }
        if (best >= 0 && stepToward(run, best)) continue;
      }
      break;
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
  if (threat(cave).length && cave.steps > 0) {
    const r = reachable(cave, ctx);
    let best = cave.pos, bs = forecast(cave, ctx).damage;
    for (const [cell] of r.cost) {
      const d = forecast(cave, ctx, cell).damage;
      if (d < bs) { bs = d; best = cell; }
    }
    if (best !== cave.pos) runTap(run, best);
  }
  for (let k = 0; k < 4; k++) {
    const c = run.cave!;
    if (c.phase !== 'play') return;
    const f = forecast(c, ctx).damage;
    if (f <= 0) break;
    if (!(playIf(run, 'firewall') || playIf(run, 'brace'))) break;
  }
  if (run.cave!.phase === 'play') runEndTurn(run);
}

const PICK: Record<string, number> = {
  rebar: 9, zap: 7, feedback: 9, sling: 6, dynamite: 6, dash: 7, sporebomb: 7, tuningfork: 7, surge: 6, firewall: 6, brace: 5, firstaid: 6,
  thermos: 6, adrenaline: 7, hustle: 5, lens: 5, snapshot: 5, shove: 5, ration: 5, lantern: 4, ping: 5, translate: 5, battery: 5, overgrowth: 4,
  pickaxe: 5, snare: 2, decoy: 2, hotspot: 3, mycelium: 2, rope: 2, hailcart: 1, remote: 3, flare: 2, meshnet: 3,
};

export interface RunResult {
  won: boolean;
  stratum: number;
  step: number;
  caves: number;
  hpLeft: number;
  cause?: string;
  log: { index: number; boss?: string; hpIn: number; hpOut: number; turns: number; dead: boolean; light: number }[];
}

export function playRun(explorer: string, patch: number, seed: number): RunResult {
  const profile = defaultProfile();
  profile.tutorialDone = true;
  profile.cards = Object.keys(CARDS);
  const run = newRun(profile, { explorer, patch, seed });
  const log: RunResult['log'] = [];
  for (let guard = 0; guard < 400; guard++) {
    if (run.phase === 'route') chooseOption(run, 0);
    else if (run.phase === 'cave') {
      const hpIn = run.hp;
      const index = run.caveIndex;
      let turns = 0;
      while (run.cave!.phase === 'play' && turns++ < 60) botTurn(run);
      const cave = run.cave!;
      if (cave.phase === 'play') { cave.phase = 'dead'; run.cause = 'stalled'; }
      log.push({ index, boss: cave.boss, hpIn, hpOut: cave.hp, turns: cave.turn, dead: cave.phase === 'dead', light: cave.light });
      finishCave(run);
    } else if (run.phase === 'reward') {
      const rw = run.reward!;
      if (rw.apps.length) takeRewardApp(run, rw.apps[0], run.apps.length >= run.appSlots ? 0 : undefined);
      else {
        const best = [...rw.cards].sort((a, b) => (PICK[b] ?? 4) - (PICK[a] ?? 4))[0];
        takeRewardCard(run, run.kit.length < 18 && (PICK[best] ?? 4) >= 5 ? best : null);
      }
      advance(run);
    } else if (run.phase === 'shop') {
      if (run.hp < run.maxHp * 0.7) shopMeal(run);
      run.shop!.items.forEach((it, i) => { if (it.kind === 'app' && run.apps.length < run.appSlots) shopBuy(run, i); });
      run.shop!.items.forEach((it, i) => { if (it.kind === 'card' && (PICK[it.id] ?? 4) >= 7 && run.kit.length < 18) shopBuy(run, i); });
      leaveNode(run);
    } else if (run.phase === 'event') {
      const def = EVENT_BY_ID[run.event!.id];
      const i = def.choices.findIndex((_, k) => eventChoiceAvailable(run, k));
      resolveEvent(run, Math.max(0, i));
      if ((run.phase as string) !== 'over') leaveNode(run);
    } else if (run.phase === 'spring') {
      if (run.hp <= run.maxHp - 6) springRest(run);
      else { const c = run.kit.find((k) => !k.up); if (c) springUpgrade(run, c.uid); else springRest(run); }
      leaveNode(run);
    } else break;
  }
  return { won: run.phase === 'victory', stratum: run.stratum, step: run.step, caves: run.stats.caves, hpLeft: run.hp, cause: run.cause, log };
}

if (process.argv[1]?.endsWith('sim.ts')) {
  const runs = Number(process.argv[2] ?? 40);
  const explorer = process.argv[3] ?? 'surveyor';
  const patch = Number(process.argv[4] ?? 0);
  const seed0 = Number(process.argv[5] ?? 1);
  let wins = 0;
  const died: Record<string, number> = {};
  const per: Record<number, { n: number; dead: number; loss: number; turns: number }> = {};
  const t0 = Date.now();
  for (let i = 0; i < runs; i++) {
    const res = playRun(explorer, patch, seed0 + i * 7919);
    if (res.won) wins++;
    else { const k = `${res.cause ?? '?'}@${res.log[res.log.length - 1]?.index}`; died[k] = (died[k] ?? 0) + 1; }
    for (const l of res.log) {
      const p = (per[l.index] ??= { n: 0, dead: 0, loss: 0, turns: 0 });
      p.n++; p.dead += l.dead ? 1 : 0; p.loss += l.hpIn - l.hpOut; p.turns += l.turns;
    }
  }
  console.log(`${explorer} patch ${patch}: ${wins}/${runs} wins (${Math.round((wins / runs) * 100)}%) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log('cave  n   died  avgHPlost  avgTurns');
  for (const k of Object.keys(per).map(Number).sort((a, b) => a - b)) {
    const p = per[k];
    console.log(String(k).padEnd(5), String(p.n).padEnd(4), String(p.dead).padEnd(5), (p.loss / p.n).toFixed(1).padEnd(10), (p.turns / p.n).toFixed(1));
  }
  console.log('causes:', Object.entries(died).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
  void CORE; void CREATURES; void relayAt;
}
