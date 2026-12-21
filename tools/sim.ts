// Headless balance simulator: a greedy bot plays full runs. Usage: npx tsx tools/sim.ts [runs] [tech] [patch]
import { newRun, chooseOption, runPlay, runPing, finishJob, takeRewardPart, takeRewardFirmware, advance, shopBuy, shopRemove, leaveNode, springRest, springUpgrade, resolveEvent, eventChoiceAvailable, ctxOf, currentStep, CORE } from '../src/core/run';
import { defaultProfile } from '../src/core/meta';
import { computeSignal } from '../src/core/signal';
import { computePing } from '../src/core/scoring';
import { playCard, targetError, effectiveCost, needsTarget } from '../src/core/job';
import { Rng } from '../src/core/rng';
import { PARTS } from '../src/core/content/parts';
import { EVENT_BY_ID } from '../src/core/content/events';
import type { RunState } from '../src/core/types';
import { fmtData } from '../src/core/format';

const PART_PRI = ['antenna', 'tower', 'mesh', 'spore', 'booster', 'tuner', 'billboard', 'kiosk', 'dish', 'amp', 'cache', 'sniffer', 'overclock', 'powerbank', 'coffee', 'router', 'drone', 'firewall', 'tap', 'hotspot', 'drill'];

function planTurn(run: RunState, verbose = false) {
  for (let guard = 0; guard < 12; guard++) {
    const job = run.job!;
    if (job.phase !== 'plan') return;
    const ctx = ctxOf(run);
    const sig = computeSignal(job, ctx);
    const before = computePing(job, ctx, sig).score;
    const remaining = job.pings - job.ping;
    const coveredNow = sig.bars.filter((b) => b >= 1).length;
    let best: { i: number; cell: number; v: number } | null = null;
    for (let i = 0; i < job.hand.length; i++) {
      const card = job.hand[i];
      const cost = effectiveCost(job, ctx, card);
      if (cost > job.power) continue;
      if (card.part === 'coffee' || card.part === 'powerbank') {
        const v = 1000;
        if (!best || v > best.v) best = { i, cell: -1, v };
        continue;
      }
      const cells = needsTarget(card) ? [...Array(job.cells.length).keys()] : [job.uplink];
      for (const cell of cells) {
        if (needsTarget(card) && targetError(job, ctx, card, cell, sig)) continue;
        const clone = structuredClone(job);
        const res = playCard(clone, ctx, new Rng(1), i, cell);
        if (!res.ok) continue;
        if (card.part === 'spore') clone.placed[clone.placed.length - 1].age = Math.floor((remaining - 1) / 2);
        const rep = computePing(clone, ctx);
        const covered = rep.signal.bars.filter((b) => b >= 1).length;
        const gain = (rep.score - before) * (card.part === 'overclock' ? 1 : remaining);
        const explore = (covered - coveredNow) * Math.max(1, before / 10) * (remaining > 1 ? 1 : 0.1);
        const v = (gain + explore + clone.found - job.found) / Math.max(0.6, cost);
        if (v > 0 && (!best || v > best.v)) best = { i, cell, v };
      }
    }
    if (!best) return;
    const r = runPlay(run, best.i, best.cell);
    if (verbose && !r.ok) console.log('play failed', r.error);
  }
}

export function playRun(seed: number, tech = 'intern', patch = 0, verbose = false) {
  const prof = defaultProfile();
  prof.tutorialDone = true;
  const run = newRun(prof, { tech, seed, patch });
  const jobLog: { idx: number; stratum: number; demand: number; total: number; cleared: boolean; boss?: string }[] = [];
  for (let guard = 0; guard < 400; guard++) {
    if (run.phase === 'over' || run.phase === 'victory') break;
    if (run.phase === 'route') {
      // prefer districts; pick the one with higher bonus; nodes: bazaar if rich, spring if hurt
      let pick = 0;
      if (run.options[0].kind !== 'district') {
        const want = run.rep < run.maxRep ? 'spring' : run.quartz > 40 ? 'bazaar' : 'event';
        const j = run.options.findIndex((o) => o.kind === want);
        pick = j >= 0 ? j : 0;
      }
      chooseOption(run, pick);
    } else if (run.phase === 'job') {
      const job = run.job!;
      while (job.phase === 'plan') {
        planTurn(run, verbose);
        runPing(run);
      }
      jobLog.push({ idx: run.jobIndex, stratum: run.stratum, demand: job.demand, total: job.total, cleared: job.cleared, boss: job.boss });
      if (verbose) console.log(`  job ${run.jobIndex} s${run.stratum} ${job.boss ?? ''} ${job.name}: ${fmtData(job.total)} / ${fmtData(job.demand)} ${job.cleared ? 'OK' : 'FAIL'} hist=${job.history.map(fmtData).join(',')}`);
      finishJob(run);
    } else if (run.phase === 'reward') {
      const rw = run.reward!;
      if (rw.parts.length) {
        const best = [...rw.parts].sort((a, b) => PART_PRI.indexOf(a) - PART_PRI.indexOf(b))[0];
        takeRewardPart(run, run.kit.length < 16 ? best : null);
      } else if (rw.firmware.length) {
        if (!takeRewardFirmware(run, rw.firmware[0])) takeRewardFirmware(run, rw.firmware[0], 0);
      } else takeRewardPart(run, null);
      advance(run);
    } else if (run.phase === 'shop') {
      const s = run.shop!;
      s.items.forEach((it, i) => {
        if (it.kind === 'firmware' && run.firmware.length < run.fwSlots) shopBuy(run, i);
      });
      s.items.forEach((it, i) => {
        if (it.kind === 'part' && PART_PRI.indexOf(it.id) < 8 && run.quartz - it.price > 10) shopBuy(run, i);
      });
      const hot = run.kit.find((c) => c.part === 'hotspot') ?? run.kit.find((c) => c.part === 'drill');
      if (hot) shopRemove(run, hot.uid);
      leaveNode(run);
    } else if (run.phase === 'spring') {
      if (run.rep < run.maxRep) springRest(run);
      else {
        const c = run.kit.find((k) => !k.up && k.part === 'antenna') ?? run.kit.find((k) => !k.up);
        if (c) springUpgrade(run, c.uid);
      }
      leaveNode(run);
    } else if (run.phase === 'event') {
      const def = EVENT_BY_ID[run.event!.id];
      let ch = 0;
      while (ch < def.choices.length - 1 && !eventChoiceAvailable(run, ch)) ch++;
      resolveEvent(run, ch);
      if (run.phase === 'event') leaveNode(run);
    }
  }
  return { run, jobLog, won: run.phase === 'victory', depth: run.phase === 'victory' ? CORE + 1 : run.stratum };
}

const isMain = process.argv[1]?.endsWith('sim.ts');
if (isMain) {
  const N = Number(process.argv[2] ?? 40);
  const tech = process.argv[3] ?? 'intern';
  const patch = Number(process.argv[4] ?? 0);
  const depths = new Array(6).fill(0);
  let wins = 0;
  const fails: Record<number, number> = {};
  const ratio: Record<number, number[]> = {};
  const t0 = Date.now();
  for (let s = 1; s <= N; s++) {
    const { won, depth, jobLog } = playRun(s * 7919, tech, patch, N <= 2);
    if (won) wins++;
    depths[depth]++;
    for (const j of jobLog) {
      if (!j.cleared) fails[j.idx] = (fails[j.idx] ?? 0) + 1;
      (ratio[j.idx] ??= []).push(j.total / j.demand);
    }
  }
  console.log(`tech=${tech} patch=${patch} runs=${N} wins=${wins} (${((wins / N) * 100).toFixed(0)}%) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log('ended at stratum (0..4, 5=win):', depths.join(' '));
  console.log('job idx: fails / median total÷demand');
  for (const k of Object.keys(ratio).map(Number).sort((a, b) => a - b)) {
    const arr = ratio[k].sort((a, b) => a - b);
    console.log(`  ${String(k).padStart(2)}: fails ${String(fails[k] ?? 0).padStart(3)} / n ${String(arr.length).padStart(3)}  median ${arr[arr.length >> 1].toFixed(2)}`);
  }
}
