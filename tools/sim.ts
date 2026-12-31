// Balance simulator: a heuristic bot (src/core/bot.ts) plays whole descents headlessly.
//   npx tsx tools/sim.ts [runs=40] [explorer=surveyor] [patch=0] [seed=1] [mode=normal|nocards|noapps|nofuse]
// The modes leave part of the game out, to see what it is worth.
import { defaultProfile } from '../src/core/meta';
import { newRun, chooseOption, finishCave, takeRewardCard, takeRewardApp, advance, shopBuy, shopMeal, leaveNode, springRest, springUpgrade, springFuse, shopFuse, fusionsIn, resolveEvent, eventChoiceAvailable } from '../src/core/run';
import { CARDS, partnerHeld } from '../src/core/content/cards';
import { EVENT_BY_ID } from '../src/core/content/events';
import { botTurn } from '../src/core/bot';

const PICK: Record<string, number> = {
  rebar: 9, zap: 7, feedback: 9, sling: 6, dynamite: 6, dash: 7, sporebomb: 7, tuningfork: 7, surge: 6, firewall: 6, brace: 5, firstaid: 6,
  thermos: 6, adrenaline: 7, hustle: 5, lens: 5, snapshot: 5, shove: 5, ration: 5, lantern: 4, ping: 5, translate: 5, battery: 5, overgrowth: 4,
  pickaxe: 5, snare: 2, decoy: 2, hotspot: 3, mycelium: 2, rope: 2, hailcart: 1, remote: 3, flare: 2, meshnet: 3,
  voicemail: 6, boulder: 7, windup: 5, glowstick: 5, highbeam: 6, mirror: 6, stove: 6, oil: 8, dart: 7, puffball: 6, mosscloak: 6, compost: 4, leech: 5, harvest: 5,
};

/** How much this kit wants a card: what it does, how much of its colour is here already, and whether it completes a fusion. */
function want(id: string, kit: { id: string }[]): number {
  const kin = kit.filter((c) => CARDS[c.id].fam === CARDS[id].fam).length / kit.length;
  return (PICK[id] ?? 4) + kin * 5 + (partnerHeld(id, kit) ? 4 : 0) - kit.filter((c) => c.id === id).length;
}
/** A fuller kit is pickier: every card added makes the others rarer. */
const bar = (kit: { id: string }[]) => 6 + Math.max(0, kit.length - 11) * 0.5;

export type Mode = 'normal' | 'nocards' | 'noapps' | 'nofuse';

export interface RunResult {
  won: boolean;
  stratum: number;
  step: number;
  caves: number;
  hpLeft: number;
  cause?: string;
  kit: string[];
  fused: string[];
  log: { index: number; boss?: string; hpIn: number; hpOut: number; turns: number; dead: boolean; light: number }[];
}

export function playRun(explorer: string, patch: number, seed: number, mode: Mode = 'normal'): RunResult {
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
      if (rw.apps.length) { if (mode !== 'noapps') {
          const grow = rw.apps.find((id) => run.apps.includes(id));
          takeRewardApp(run, grow ?? (run.apps.length < run.appSlots ? rw.apps[0] : null));
        } }
      else {
        const best = [...rw.cards].sort((a, b) => want(b, run.kit) - want(a, run.kit))[0];
        takeRewardCard(run, mode !== 'nocards' && want(best, run.kit) >= bar(run.kit) ? best : null);
      }
      advance(run);
    } else if (run.phase === 'shop') {
      const fuseAll = () => { if (mode !== 'nofuse') for (const f of fusionsIn(run)) shopFuse(run, f.into); };
      if (run.hp < run.maxHp * 0.7) shopMeal(run);
      fuseAll();
      run.shop!.items.forEach((it, i) => { if (mode !== 'noapps' && it.kind === 'app' && run.apps.length < run.appSlots) shopBuy(run, i); });
      run.shop!.items.forEach((it, i) => { if (mode !== 'nocards' && it.kind === 'card' && want(it.id, run.kit) >= bar(run.kit) + 2) shopBuy(run, i); });
      fuseAll();
      leaveNode(run);
    } else if (run.phase === 'event') {
      const def = EVENT_BY_ID[run.event!.id];
      const i = def.choices.findIndex((_, k) => eventChoiceAvailable(run, k));
      resolveEvent(run, Math.max(0, i));
      if ((run.phase as string) !== 'over') leaveNode(run);
    } else if (run.phase === 'spring') {
      const f = mode === 'nofuse' ? undefined : fusionsIn(run)[0];
      if (f && run.hp > run.maxHp * 0.6) springFuse(run, f.into);
      else if (run.hp <= run.maxHp - 6) springRest(run);
      else { const c = run.kit.find((k) => !k.up); if (c) springUpgrade(run, c.uid); else springRest(run); }
      leaveNode(run);
    } else break;
  }
  return { won: run.phase === 'victory', stratum: run.stratum, step: run.step, caves: run.stats.caves, hpLeft: run.hp, cause: run.cause, log, kit: run.kit.map((c) => c.id), fused: run.fused ?? [] };
}

if (process.argv[1]?.endsWith('sim.ts')) {
  const runs = Number(process.argv[2] ?? 40);
  const explorer = process.argv[3] ?? 'surveyor';
  const patch = Number(process.argv[4] ?? 0);
  const seed0 = Number(process.argv[5] ?? 1);
  const mode = (process.argv[6] ?? 'normal') as Mode;
  let wins = 0, kit = 0, caves = 0;
  const fused: Record<string, [number, number]> = {};
  const died: Record<string, number> = {};
  const per: Record<number, { n: number; dead: number; loss: number; turns: number }> = {};
  const bosses: Record<string, number[]> = {};
  const t0 = Date.now();
  for (let i = 0; i < runs; i++) {
    const res = playRun(explorer, patch, seed0 + i * 7919, mode);
    kit += res.kit.length;
    caves += res.caves;
    for (const f of res.fused) { const x = (fused[f] ??= [0, 0]); x[0]++; if (res.won) x[1]++; }
    if (res.won) wins++;
    else { const k = `${res.cause ?? '?'}@${res.log[res.log.length - 1]?.index}`; died[k] = (died[k] ?? 0) + 1; }
    for (const l of res.log) {
      const p = (per[l.index] ??= { n: 0, dead: 0, loss: 0, turns: 0 });
      p.n++; p.dead += l.dead ? 1 : 0; p.loss += l.hpIn - l.hpOut; p.turns += l.turns;
      if (l.boss) { const b = (bosses[l.boss] ??= [0, 0, 0, 0]); b[0]++; b[1] += l.dead ? 1 : 0; b[2] += l.hpIn - l.hpOut; b[3] += l.turns; }
    }
  }
  const fusions = Object.values(fused).reduce((a, x) => a + x[0], 0);
  console.log(`${explorer} patch ${patch} ${mode}: ${wins}/${runs} wins (${Math.round((wins / runs) * 100)}%), ${(caves / runs).toFixed(1)} caves, final kit ${(kit / runs).toFixed(1)}, ${(fusions / runs).toFixed(1)} fusions, in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log('cave  n   died  avgHPlost  avgTurns');
  for (const k of Object.keys(per).map(Number).sort((a, b) => a - b)) {
    const p = per[k];
    console.log(String(k).padEnd(5), String(p.n).padEnd(4), String(p.dead).padEnd(5), (p.loss / p.n).toFixed(1).padEnd(10), (p.turns / p.n).toFixed(1));
  }
  for (const [id, [n, dead, loss, turns]] of Object.entries(bosses)) console.log(id.padEnd(9), String(n).padEnd(4), `died ${dead}`.padEnd(8), `HP ${(loss / n).toFixed(1)}`.padEnd(8), `turns ${(turns / n).toFixed(1)}`);
  console.log('fused (made/won):', Object.entries(fused).sort((a, b) => b[1][0] - a[1][0]).map(([k, [n, w]]) => `${k} ${n}/${w}`).join(', '));
  console.log('causes:', Object.entries(died).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
}
