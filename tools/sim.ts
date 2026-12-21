// Balance simulator: a heuristic bot (src/core/bot.ts) plays whole descents headlessly.
//   npx tsx tools/sim.ts [runs=40] [explorer=surveyor] [patch=0] [seed=1]
import { defaultProfile } from '../src/core/meta';
import { newRun, chooseOption, finishCave, takeRewardCard, takeRewardApp, advance, shopBuy, shopMeal, leaveNode, springRest, springUpgrade, resolveEvent, eventChoiceAvailable } from '../src/core/run';
import { CARDS } from '../src/core/content/cards';
import { EVENT_BY_ID } from '../src/core/content/events';
import { botTurn } from '../src/core/bot';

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
}
