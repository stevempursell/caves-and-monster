import type { CardInst, JobState, Placed } from './types';
import { Rng } from './rng';
import { PARTS, partCost } from './content/parts';
import { STRATA } from './content/strata';
import { computeSignal, neighbors8, cheb, type Ctx, type SignalResult } from './signal';
import { computePing, type PingReport } from './scoring';
import type { BoardGen } from './gen';

export type JobEvent =
  | { type: 'reveal'; cells: number[] }
  | { type: 'collect'; cell: number; item: 'cache' | 'geode' | 'junk'; quartz: number }
  | { type: 'draw'; n: number }
  | { type: 'power'; n: number }
  | { type: 'junk'; cell: number }
  | { type: 'moss'; cell: number }
  | { type: 'burnout'; cell: number; part: string }
  | { type: 'drift'; from: number; to: number };

export interface JobInit {
  name: string;
  stratum: number;
  boss?: string;
  quirk?: string;
  board: BoardGen;
  demand: number;
  pings: number;
  uplinkPower: number;
  maxPower: number;
  handSize: number;
  reboots: number;
  kit: CardInst[];
  runPingsBefore: number;
  /** keep kit order (tutorial) */
  noShuffle?: boolean;
}

export function createJob(init: JobInit, rng: Rng, ctx: Ctx): JobState {
  const b = init.board;
  const job: JobState = {
    name: init.name,
    stratum: init.stratum,
    boss: init.boss,
    quirk: init.quirk,
    w: b.w,
    h: b.h,
    cells: b.cells,
    uplink: b.uplink,
    uplinkPower: init.uplinkPower,
    subs: b.subs,
    placed: [],
    dead: b.dead,
    ping: 0,
    pings: init.pings,
    demand: init.demand,
    total: 0,
    power: init.maxPower,
    maxPower: init.maxPower,
    handSize: init.handSize,
    hand: [],
    draw: init.noShuffle ? init.kit.map((c) => ({ ...c })) : rng.shuffle(init.kit.map((c) => ({ ...c }))),
    discard: [],
    exhausted: [],
    reboots: init.reboots,
    overclock: 0,
    history: [],
    phase: 'plan',
    cleared: false,
    found: 0,
    lore: [],
    runPingsBefore: init.runPingsBefore,
    placedThisPing: 0,
    bankedPower: 0,
  };
  drawCards(job, rng, job.handSize);
  refreshCoverage(job, ctx, rng);
  return job;
}

export function drawCards(job: JobState, rng: Rng, n: number): number {
  let drawn = 0;
  for (let i = 0; i < n; i++) {
    if (!job.draw.length) {
      if (!job.discard.length) break;
      job.draw = rng.shuffle(job.discard);
      job.discard = [];
    }
    job.hand.push(job.draw.pop()!);
    drawn++;
  }
  return drawn;
}

/** Mark covered cells explored and auto-collect caches. Returns events. */
export function refreshCoverage(job: JobState, ctx: Ctx, rng: Rng, sig = computeSignal(job, ctx)): JobEvent[] {
  const ev: JobEvent[] = [];
  const revealed: number[] = [];
  const mark = (i: number) => {
    if (!job.cells[i].ex) {
      job.cells[i].ex = true;
      revealed.push(i);
    }
  };
  for (let i = 0; i < job.cells.length; i++) {
    if (sig.bars[i] >= 1) {
      mark(i);
      for (const nb of neighbors8(job, i)) if (job.cells[nb].t === 'rock' || job.cells[nb].t === 'crystal') mark(nb);
    }
  }
  mark(job.uplink);
  if (revealed.length) ev.push({ type: 'reveal', cells: revealed });
  for (let i = 0; i < job.cells.length; i++) {
    const c = job.cells[i];
    if (c.item === 'cache' && sig.bars[i] >= 1) {
      c.item = undefined;
      const q = rng.int(4, 8);
      job.found += q;
      ev.push({ type: 'collect', cell: i, item: 'cache', quartz: q });
    }
  }
  return ev;
}

export function effectiveCost(job: JobState, ctx: Ctx, card: CardInst): number {
  let c = partCost(card.part, card.up);
  if (ctx.fw.has('defaultpw') && job.ping === 0) c = Math.max(0, c - 1);
  return c;
}

export function needsTarget(card: CardInst): boolean {
  return (PARTS[card.part].target ?? 'floor') !== 'none';
}

/** Why a card can't be played on a cell (null = OK). */
export function targetError(job: JobState, ctx: Ctx, card: CardInst, cell: number, sig?: SignalResult): string | null {
  if (job.phase !== 'plan') return 'Job finished';
  if (effectiveCost(job, ctx, card) > job.power) return 'Not enough Power';
  const def = PARTS[card.part];
  if (job.boss === 'audit' && job.placedThisPing >= 2 && def.kind !== 'instant') return 'The Audit: max 2 parts per ping';
  const tgt = def.target ?? 'floor';
  if (tgt === 'none') return null;
  sig = sig ?? computeSignal(job, ctx);
  const c = job.cells[cell];
  if (tgt === 'rock') {
    if (c.t !== 'rock' && c.t !== 'crystal') return 'Drill needs rock';
    if (!neighbors8(job, cell).some((n) => sig!.bars[n] >= 1)) return 'Rock must be next to signal';
    return null;
  }
  if (sig.bars[cell] < 1) return 'No signal here';
  if (tgt === 'covered') return null;
  if (job.placed.some((p) => p.cell === cell) || cell === job.uplink) return 'Occupied';
  if (job.subs.some((s) => s.cell === cell)) return 'A subscriber lives here';
  if (tgt === 'vent') {
    if (c.t !== 'vent' || c.capped) return 'Needs an open heat vent';
    return null;
  }
  if (c.t !== 'floor') return c.t === 'vent' ? 'Too hot to build (use a Geothermal Tap)' : 'Can’t build here';
  return null;
}

export interface PlayResult {
  ok: boolean;
  error?: string;
  events: JobEvent[];
}

export function playCard(job: JobState, ctx: Ctx, rng: Rng, handIdx: number, cell = -1): PlayResult {
  const card = job.hand[handIdx];
  if (!card) return { ok: false, error: 'No card', events: [] };
  const def = PARTS[card.part];
  const err = needsTarget(card) ? targetError(job, ctx, card, cell) : targetError(job, ctx, card, job.uplink);
  if (err) return { ok: false, error: err, events: [] };
  const events: JobEvent[] = [];
  job.power -= effectiveCost(job, ctx, card);
  job.hand.splice(handIdx, 1);
  const toDiscard = () => (def.once ? job.exhausted : job.discard).push(card);
  switch (card.part) {
    case 'coffee': {
      const n = drawCards(job, rng, card.up ? 3 : 2);
      events.push({ type: 'draw', n });
      toDiscard();
      break;
    }
    case 'overclock':
      job.overclock += card.up ? 2 : 1;
      toDiscard();
      break;
    case 'powerbank': {
      const n = card.up ? 3 : 2;
      job.power += n;
      events.push({ type: 'power', n });
      toDiscard();
      break;
    }
    case 'drill': {
      const c = job.cells[cell];
      c.t = 'floor';
      c.ex = true;
      if (c.item === 'geode' || c.item === 'junk') {
        const q = c.item === 'geode' ? rng.int(8, 14) : rng.int(2, 4);
        job.found += q;
        events.push({ type: 'collect', cell, item: c.item, quartz: q });
        c.item = undefined;
      }
      toDiscard();
      break;
    }
    case 'drone': {
      const r = card.up ? 3 : 2;
      const cells: number[] = [];
      for (let i = 0; i < job.cells.length; i++) {
        if (cheb(job, i, cell) <= r && !job.cells[i].ex) {
          job.cells[i].ex = true;
          cells.push(i);
        }
      }
      if (cells.length) events.push({ type: 'reveal', cells });
      events.push({ type: 'draw', n: drawCards(job, rng, 1) });
      toDiscard();
      break;
    }
    default: {
      // a part that lives on the board
      const p: Placed = { uid: card.uid, part: card.part, up: card.up, cell, age: 0, bornPing: job.ping };
      job.placed.push(p);
      job.placedThisPing++;
      if (card.part === 'tap') {
        job.cells[cell].capped = true;
        const n = card.up ? 2 : 1;
        job.maxPower += n;
        job.power += n;
        events.push({ type: 'power', n });
      }
      if (card.part === 'firewall') {
        const r = card.up ? 2 : 1;
        for (let i = 0; i < job.cells.length; i++) if (cheb(job, i, cell) <= r) job.cells[i].moss = false;
      }
    }
  }
  events.push(...refreshCoverage(job, ctx, rng));
  return { ok: true, events };
}

export function reboot(job: JobState, rng: Rng): boolean {
  if (job.reboots <= 0 || job.phase !== 'plan') return false;
  job.reboots--;
  job.discard.push(...job.hand);
  job.hand = [];
  drawCards(job, rng, job.handSize);
  return true;
}

function firewallProtected(job: JobState, cell: number): boolean {
  return job.placed.some((p) => p.part === 'firewall' && cheb(job, p.cell, cell) <= (p.up ? 2 : 1));
}

export interface PingOutcome {
  report: PingReport;
  events: JobEvent[];
  finished: boolean;
  cleared: boolean;
}

export function doPing(job: JobState, ctx: Ctx, rng: Rng): PingOutcome {
  const report = computePing(job, ctx);
  job.total += report.score;
  job.history.push(report.score);
  job.found += report.quartz;
  // loyalty streaks & per-sub totals
  for (const s of job.subs) {
    const c = report.contribs.find((k) => k.kind === 'sub' && k.cell === s.cell);
    if (c && (c.pay > 0 || c.mult)) {
      s.streak++;
      s.paid += c.pay;
    } else s.streak = 0;
  }
  job.ping++;
  const events: JobEvent[] = [];
  const finished = job.total >= job.demand || job.ping >= job.pings;
  if (finished) {
    job.phase = 'done';
    job.cleared = job.total >= job.demand;
    return { report, events, finished, cleared: job.cleared };
  }
  advanceHazards(job, ctx, rng, events);
  // age parts, burn out hotspots
  for (const p of [...job.placed]) {
    p.age++;
    const life = PARTS[p.part].life;
    if (life && p.age >= life && !(p.part === 'hotspot' && ctx.fw.has('hotspothero'))) {
      job.placed.splice(job.placed.indexOf(p), 1);
      job.discard.push({ uid: p.uid, part: p.part, up: p.up });
      events.push({ type: 'burnout', cell: p.cell, part: p.part });
    }
  }
  job.overclock = 0;
  job.placedThisPing = 0;
  // next hand
  const leftover = ctx.fw.has('cloud') ? Math.min(3, job.power) : 0;
  job.discard.push(...job.hand);
  job.hand = [];
  drawCards(job, rng, job.handSize);
  job.power = job.maxPower + leftover;
  events.push(...refreshCoverage(job, ctx, rng));
  return { report, events, finished, cleared: false };
}

function advanceHazards(job: JobState, ctx: Ctx, rng: Rng, events: JobEvent[]) {
  const st = STRATA[job.stratum];
  if (job.quirk === 'quiet') return;
  const occupied = (i: number) => i === job.uplink || job.placed.some((p) => p.cell === i) || job.subs.some((s) => s.cell === i);
  // falling junk
  const junkN = job.boss === 'baron' ? 2 : st.hazard === 'junk' ? 1 : 0;
  for (let k = 0; k < junkN; k++) {
    const opts = job.cells.map((_, i) => i).filter((i) => job.cells[i].t === 'floor' && job.cells[i].ex && !occupied(i) && !job.cells[i].item && cheb(job, i, job.uplink) >= 2);
    if (!opts.length) break;
    const c = rng.pick(opts);
    job.cells[c].t = 'rock';
    job.cells[c].item = 'junk';
    job.cells[c].moss = false;
    events.push({ type: 'junk', cell: c });
  }
  // moss growth
  const mossN = job.boss === 'bloom' ? 3 : st.hazard === 'moss' || st.hazard === 'mix' ? 1 : 0;
  for (let k = 0; k < mossN; k++) {
    const opts: number[] = [];
    for (let i = 0; i < job.cells.length; i++) {
      if (!job.cells[i].moss) continue;
      for (const nb of neighbors8(job, i)) {
        const c = job.cells[nb];
        if (c.t === 'floor' && !c.moss && nb !== job.uplink && !firewallProtected(job, nb)) opts.push(nb);
      }
    }
    if (!opts.length) break;
    const c = rng.pick(opts);
    job.cells[c].moss = true;
    events.push({ type: 'moss', cell: c });
  }
  // dead-zone drift
  job.dead = job.dead.map((d) => {
    const opts = neighbors8(job, d).filter((nb) => job.cells[nb].t !== 'rock' && nb !== job.uplink && !job.dead.includes(nb));
    if (!opts.length || rng.chance(0.25)) return d;
    const to = rng.pick(opts);
    events.push({ type: 'drift', from: d, to });
    return to;
  });
}

export function signalOf(job: JobState, ctx: Ctx) {
  return computeSignal(job, ctx);
}

/** Simulate placing a card: returns next-ping score before/after and the resulting signal. Pure. */
export function previewPlay(job: JobState, ctx: Ctx, handIdx: number, cell: number): { before: number; after: number; sig: SignalResult } | null {
  const card = job.hand[handIdx];
  if (!card) return null;
  if (needsTarget(card) && targetError(job, ctx, card, cell)) return null;
  const before = computePing(job, ctx).score;
  const clone: JobState = structuredClone(job);
  // deterministic throwaway rng so preview never touches the real stream
  const r = new Rng(12345);
  const res = playCard(clone, ctx, r, handIdx, cell);
  if (!res.ok) return null;
  const rep = computePing(clone, ctx);
  return { before, after: rep.score, sig: rep.signal };
}
