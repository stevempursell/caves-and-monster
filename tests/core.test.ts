import { describe, it, expect } from 'vitest';
import { Rng } from '../src/core/rng';
import { fmtData } from '../src/core/format';
import { generateBoard } from '../src/core/gen';
import { computeSignal, type Ctx } from '../src/core/signal';
import { computePing } from '../src/core/scoring';
import { createJob, playCard, doPing, targetError, previewPlay } from '../src/core/job';
import { newRun, runPlay, runPing, finishJob, chooseOption, advance, takeRewardPart, takeRewardFirmware, shopBuy, installFirmware, ctxOf } from '../src/core/run';
import { defaultProfile, reportRun, migrateProfile } from '../src/core/meta';
import type { JobState } from '../src/core/types';

const ctx = (fw: string[] = [], tech = 'intern'): Ctx => ({ fw: new Set(fw), tech, runPings: 0, kitSize: 10 });

function emptyJob(w = 7, h = 9): JobState {
  const board = { w, h, cells: Array.from({ length: w * h }, () => ({ t: 'floor' as const, ex: false })), uplink: (h - 2) * w + 3, subs: [], dead: [] };
  return createJob({ name: 't', stratum: 0, board, demand: 100, pings: 4, uplinkPower: 4, maxPower: 3, handSize: 5, reboots: 2, kit: [{ uid: 1, part: 'router' }, { uid: 2, part: 'router' }, { uid: 3, part: 'antenna' }, { uid: 4, part: 'booster' }, { uid: 5, part: 'drill' }], runPingsBefore: 0, noShuffle: true }, new Rng(1), ctx());
}

describe('format', () => {
  it('formats data units', () => {
    expect(fmtData(512)).toBe('512 KB');
    expect(fmtData(1024)).toBe('1.00 MB');
    expect(fmtData(1024 * 1024 * 3.5)).toBe('3.50 GB');
  });
});

describe('rng', () => {
  it('is deterministic and serializable', () => {
    const a = new Rng(42), b = new Rng(42);
    for (let i = 0; i < 10; i++) expect(a.next()).toBe(b.next());
    const c = new Rng(a.state);
    expect(c.next()).toBe(a.next());
  });
});

describe('signal', () => {
  it('decays with distance from the uplink', () => {
    const job = emptyJob();
    const sig = computeSignal(job, ctx());
    expect(sig.bars[job.uplink]).toBe(4);
    expect(sig.bars[job.uplink - 1]).toBe(3);
    expect(sig.bars[job.uplink - 3]).toBe(1);
    expect(sig.bars[job.uplink - 4]).toBe(0);
  });
  it('rock blocks signal unless tunneling', () => {
    const job = emptyJob();
    const u = job.uplink;
    for (let y = 0; y < job.h; y++) job.cells[y * job.w + 2].t = 'rock';
    expect(computeSignal(job, ctx()).bars[u - 1]).toBe(0);
    expect(computeSignal(job, ctx()).bars[u - 2 - 2 * job.w]).toBe(0);
    expect(computeSignal(job, ctx(['tunneling'])).bars[u - 2]).toBeGreaterThan(0);
  });
  it('transmitters only come online inside coverage', () => {
    const job = emptyJob();
    job.placed.push({ uid: 99, part: 'router', cell: 0, age: 0, bornPing: 0 });
    const sig = computeSignal(job, ctx());
    expect(sig.txs.find((t) => t.uid === 99)!.online).toBe(false);
  });
});

describe('placement', () => {
  it('requires signal and power', () => {
    const job = emptyJob();
    const card = job.hand.findIndex((c) => c.part === 'router');
    expect(targetError(job, ctx(), job.hand[card], 0)).toBe('No signal here');
    const res = playCard(job, ctx(), new Rng(1), card, job.uplink - 3 * job.w);
    expect(res.ok).toBe(true);
    expect(job.power).toBe(2);
    expect(job.cells[job.uplink - 5 * job.w].ex).toBe(true);
  });
  it('preview is pure', () => {
    const job = emptyJob();
    const snap = JSON.stringify(job);
    const p = previewPlay(job, ctx(), job.hand.findIndex((c) => c.part === 'router'), job.uplink - 2);
    expect(p).not.toBeNull();
    expect(JSON.stringify(job)).toBe(snap);
  });
});

describe('scoring', () => {
  it('pays rate × bars and respects min bars', () => {
    const job = emptyJob();
    job.subs.push({ id: 'burrow', cell: job.uplink - 1, streak: 0, paid: 0 });
    job.subs.push({ id: 'streamer', cell: job.uplink - 2, streak: 0, paid: 0 });
    const r = computePing(job, ctx());
    expect(r.sum).toBe(3);
    expect(r.contribs.find((c) => c.subId === 'streamer')!.note).toContain('needs');
  });
  it('applies mult from shrines and premium tier', () => {
    const job = emptyJob();
    job.uplinkPower = 6;
    job.subs.push({ id: 'burrow', cell: job.uplink - 1, streak: 0, paid: 0 });
    job.subs.push({ id: 'shrine', cell: job.uplink + 1, streak: 0, paid: 0 });
    const r = computePing(job, ctx(['premium']));
    expect(r.sum).toBe(10); // 1 × 5 bars × 2
    expect(r.mult).toBe(2);
    expect(r.score).toBe(20);
  });
  it('clears a job when demand is met', () => {
    const job = emptyJob();
    job.demand = 1;
    job.subs.push({ id: 'burrow', cell: job.uplink - 1, streak: 0, paid: 0 });
    const out = doPing(job, ctx(), new Rng(1));
    expect(out.finished && out.cleared).toBe(true);
  });
});

describe('generation', () => {
  it('produces connected boards with subscribers for every stratum', () => {
    for (let s = 0; s < 5; s++) {
      for (let seed = 1; seed < 40; seed++) {
        const b = generateBoard({ stratum: s, seed, jobIndex: 0, boss: s === 4 ? 'root' : undefined });
        expect(b.subs.length).toBeGreaterThanOrEqual(6);
        expect(b.cells[b.uplink].t).toBe('floor');
        // every subscriber reachable through non-rock 8-neighbourhood
        const seen = new Set([b.uplink]);
        const q = [b.uplink];
        while (q.length) {
          const u = q.pop()!;
          const x = u % b.w, y = (u / b.w) | 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= b.w || ny >= b.h) continue;
            const v = ny * b.w + nx;
            if (!seen.has(v) && b.cells[v].t !== 'rock') { seen.add(v); q.push(v); }
          }
        }
        for (const sub of b.subs) expect(seen.has(sub.cell)).toBe(true);
      }
    }
  });
});

describe('run flow', () => {
  it('runs a job end to end and survives a JSON round-trip', () => {
    const prof = defaultProfile();
    prof.tutorialDone = true;
    let run = newRun(prof, { tech: 'intern', seed: 7 });
    expect(run.phase).toBe('route');
    chooseOption(run, 0);
    expect(run.phase).toBe('job');
    run = JSON.parse(JSON.stringify(run));
    for (let guard = 0; guard < 10 && run.job!.phase === 'plan'; guard++) {
      const i = run.job!.hand.findIndex((c) => c.part === 'router');
      if (i >= 0) {
        const sig = computeSignal(run.job!, ctxOf(run));
        const cell = sig.bars.findIndex((b, idx) => b === 1 && !targetError(run.job!, ctxOf(run), run.job!.hand[i], idx, sig));
        if (cell >= 0) runPlay(run, i, cell);
      }
      runPing(run);
    }
    finishJob(run);
    expect(['reward', 'over']).toContain(run.phase);
    if (run.phase === 'reward') {
      if (run.reward!.parts.length) takeRewardPart(run, run.reward!.parts[0]);
      else takeRewardFirmware(run, run.reward!.firmware[0] ?? null);
      advance(run);
      expect(run.phase).not.toBe('reward');
    }
    const u = reportRun(prof, run);
    expect(Array.isArray(u)).toBe(true);
    expect(prof.runs).toBe(1);
  });
  it('firmware slots are enforced', () => {
    const run = newRun(defaultProfile(), { tech: 'intern', seed: 3 });
    for (const id of ['fiber', 'socket', 'pockets', 'safemode', 'loyalty']) expect(installFirmware(run, id)).toBe(true);
    expect(installFirmware(run, 'premium')).toBe(false);
    expect(installFirmware(run, 'premium', 0)).toBe(true);
    expect(run.firmware).toContain('premium');
    expect(run.firmware).not.toContain('fiber');
  });
  it('shop purchases spend quartz', () => {
    const prof = defaultProfile();
    prof.tutorialDone = true;
    const run = newRun(prof, { tech: 'intern', seed: 11 });
    run.step = 3; // bazaar
    run.quartz = 500;
    advance({ ...run, step: 2 } as never);
    // open shop directly via step
    run.phase = 'route';
    run.step = 2;
    advance(run);
    expect(run.phase).toBe('shop');
    const before = run.kit.length;
    const i = run.shop!.items.findIndex((it) => it.kind === 'part');
    expect(shopBuy(run, i)).toBe(true);
    expect(run.kit.length).toBe(before + 1);
    expect(run.quartz).toBeLessThan(500);
  });
  it('profile migration fills new fields', () => {
    const p = migrateProfile({ runs: 4 } as never);
    expect(p.runs).toBe(4);
    expect(p.settings.music).toBeGreaterThan(0);
  });
});
