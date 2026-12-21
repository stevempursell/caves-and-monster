import type { JobState } from './types';
import { SUBS } from './content/subscribers';
import { computeSignal, neighbors8, cheb, isTx, type Ctx, type SignalResult } from './signal';

export interface Contribution {
  cell: number;
  kind: 'sub' | 'kiosk' | 'moss' | 'spam' | 'cache';
  subId?: string;
  bars: number;
  pay: number;
  note?: string; // e.g. "needs 4 bars", "FULL BARS", "×2"
  /** delay ordering key for animation */
  order: number;
  mult?: number; // mult contributed by this cell
}

export interface PingReport {
  contribs: Contribution[];
  sum: number;
  mult: number;
  xmult: number;
  xnotes: string[];
  multNotes: [string, number][];
  score: number;
  quartz: number; // quartz produced by sniffers
  served: number;
  fullBars: number;
  signal: SignalResult;
}

export function isFirstPing(job: JobState) {
  return job.ping === 0;
}
export function isFinalPing(job: JobState) {
  return job.ping === job.pings - 1;
}

/** Bars a subscriber effectively receives (before data cap). */
export function subBars(job: JobState, ctx: Ctx, sig: SignalResult, cell: number): number {
  let b = sig.bars[cell];
  if (b < 1) return 0;
  const s = job.subs.find((q) => q.cell === cell);
  if (s && s.id === 'elder') return 5;
  const nb = neighbors8(job, cell);
  for (const p of job.placed) {
    if (p.part === 'tuner' && nb.includes(p.cell)) b += p.up ? 2 : 1;
    if (p.part === 'firewall' && nb.includes(p.cell)) b += 1;
  }
  if (ctx.fw.has('meshproto') && sig.cover[cell] >= 3) b += 1;
  return Math.min(5, b);
}

export function computePing(job: JobState, ctx: Ctx, sig = computeSignal(job, ctx)): PingReport {
  const contribs: Contribution[] = [];
  const multNotes: [string, number][] = [];
  let addMult = 0;
  const dataCap = ctx.fw.has('datacap');
  const txOrder = (cell: number) => {
    const ti = sig.best[cell];
    if (ti < 0) return 99;
    const t = sig.txs[ti];
    return t.hop * 3 + cheb(job, t.cell, cell);
  };

  // which subscribers are covered
  const coveredSubs = job.subs.filter((s) => sig.bars[s.cell] >= 1);
  const coveredSet = new Set(coveredSubs.map((s) => s.cell));
  const gossipRadius = ctx.fw.has('viral') ? 3 : 2;
  const gossipBonus = ctx.fw.has('viral') ? 2 : 1;
  const pingNo = job.ping + 1; // 1-based

  let served = 0;
  let fullBars = 0;
  for (const s of job.subs) {
    const def = SUBS[s.id];
    let bars = subBars(job, ctx, sig, s.cell);
    if (bars < 1) continue;
    const raw = bars;
    if (dataCap) bars = Math.min(3, bars);
    const c: Contribution = { cell: s.cell, kind: 'sub', subId: s.id, bars, pay: 0, order: txOrder(s.cell) };
    contribs.push(c);
    if (def.minBars && bars < def.minBars) {
      c.note = `needs ${def.minBars} bars`;
      continue;
    }
    if (s.id === 'ministry' && pingNo % 2 === 1) {
      c.note = 'closed (odd ping)';
      continue;
    }
    if (ctx.fw.has('hog') && bars <= 2) {
      c.note = 'throttled';
      continue;
    }
    if (s.id === 'shrine') {
      addMult += 1;
      c.mult = 1;
      multNotes.push(['Data Shrine', 1]);
      served++;
      continue;
    }
    let rate = def.rate;
    for (const g of coveredSubs) {
      if (g.id === 'gossip' && g.cell !== s.cell && cheb(job, g.cell, s.cell) <= gossipRadius) rate += gossipBonus;
    }
    if (s.id === 'market') {
      for (const n of neighbors8(job, s.cell)) if (coveredSet.has(n)) rate += 2;
    }
    if (ctx.fw.has('loyalty')) rate += Math.min(4, s.streak);
    let pay = rate * bars;
    const cell = job.cells[s.cell];
    if (cell.moss && !ctx.fw.has('mossfarm')) {
      pay = Math.floor(pay / 2);
      c.note = 'mossy (½)';
    }
    if (raw >= 5) {
      fullBars++;
      if (ctx.fw.has('premium')) pay *= 2;
      for (const p of job.placed) {
        if (p.part === 'amp' && cheb(job, p.cell, s.cell) <= (p.up ? 2 : 1)) {
          pay *= 2;
          break;
        }
      }
      c.note = c.note ?? 'FULL BARS';
      if (ctx.tech === 'cantor') {
        addMult += 0.2;
        c.mult = (c.mult ?? 0) + 0.2;
      }
    }
    if (ctx.fw.has('exclusive') && sig.cover[s.cell] === 1) pay = Math.floor(pay * 1.5);
    if (s.id === 'elder' && ctx.fw.has('grandma')) {
      addMult += 0.5;
      c.mult = (c.mult ?? 0) + 0.5;
    }
    c.pay = pay;
    served++;
  }

  if (ctx.fw.has('influencer')) {
    let top: Contribution | undefined;
    for (const c of contribs) if (c.kind === 'sub' && c.pay > 0 && (!top || c.pay > top.pay)) top = c;
    if (top) {
      top.pay *= 4;
      top.note = 'INFLUENCER ×4';
    }
  }

  // structures
  let quartz = 0;
  for (const p of job.placed) {
    const b = sig.bars[p.cell];
    if (p.part === 'kiosk' && b >= 1) {
      contribs.push({ cell: p.cell, kind: 'kiosk', bars: b, pay: b * (p.up ? 7 : 4), order: txOrder(p.cell) });
    }
    if (p.part === 'billboard') {
      let m = 0;
      for (const n of neighbors8(job, p.cell)) if (coveredSet.has(n)) m += p.up ? 0.5 : 0.3;
      if (m > 0) {
        addMult += m;
        multNotes.push(['Billboard', m]);
        contribs.push({ cell: p.cell, kind: 'kiosk', bars: b, pay: 0, mult: m, order: txOrder(p.cell) });
      }
    }
    if (p.part === 'sniffer' && b >= 1) {
      const cnt = coveredSubs.filter((s) => cheb(job, s.cell, p.cell) <= 2).length;
      quartz += p.up ? cnt : Math.floor(cnt / 2);
    }
    if (p.part === 'cache' && job.history.length > 0 && b >= 1) {
      const prev = job.history[job.history.length - 1];
      const pay = Math.floor(prev * (p.up ? 0.2 : 0.1));
      if (pay > 0) contribs.push({ cell: p.cell, kind: 'cache', bars: b, pay, order: txOrder(p.cell) + 1 });
    }
  }
  if (ctx.fw.has('mossfarm')) {
    for (let i = 0; i < job.cells.length; i++) {
      if (job.cells[i].moss && sig.bars[i] >= 1) contribs.push({ cell: i, kind: 'moss', bars: sig.bars[i], pay: 3, order: txOrder(i) });
    }
  }
  if (ctx.fw.has('spambot') && ctx.runPings > 0) {
    contribs.push({ cell: job.uplink, kind: 'spam', bars: 0, pay: 2 * ctx.runPings, order: 0 });
  }

  // global mult sources
  if (ctx.fw.has('community')) {
    const m = 0.1 * coveredSubs.length;
    if (m) { addMult += m; multNotes.push(['Community Board', m]); }
  }
  if (ctx.fw.has('adsupported')) {
    const m = 0.5 * job.placed.filter((p) => p.part === 'kiosk').length;
    if (m) { addMult += m; multNotes.push(['Ad-Supported', m]); }
  }
  if (ctx.fw.has('fiveg')) {
    const m = 0.5 * sig.txs.filter((t) => t.online && t.power >= 5).length;
    if (m) { addMult += m; multNotes.push(['5G Conspiracy', m]); }
  }
  if (ctx.fw.has('minimal') && ctx.kitSize <= 10) {
    addMult += 2;
    multNotes.push(['Minimalist', 2]);
  }
  if (ctx.tech === 'cantor' && fullBars) multNotes.push(['Perfect Pitch', 0.2 * fullBars]);

  let xmult = 1;
  const xnotes: string[] = [];
  if (ctx.fw.has('early') && isFirstPing(job)) { xmult *= 3; xnotes.push('Early Adopter ×3'); }
  if (ctx.fw.has('lastmile') && isFinalPing(job)) { xmult *= 3; xnotes.push('Last Mile ×3'); }
  if (ctx.fw.has('hog')) { xmult *= 2; xnotes.push('Bandwidth Hog ×2'); }
  if (dataCap) { xmult *= 2.5; xnotes.push('Data Cap ×2.5'); }
  if (ctx.fw.has('fivenines')) {
    const revealed = job.subs.filter((s) => job.cells[s.cell].ex);
    const allPaid = revealed.length > 0 && revealed.every((s) => contribs.some((c) => c.cell === s.cell && c.kind === 'sub' && (c.pay > 0 || c.mult)));
    if (allPaid) { xmult *= 1.5; xnotes.push('Five Nines ×1.5'); }
  }
  if (job.boss === 'root' && isFinalPing(job)) { xmult *= 3; xnotes.push('REBOOT ×3'); }

  const sum = contribs.reduce((a, c) => a + c.pay, 0);
  const mult = 1 + addMult;
  const score = Math.floor(sum * mult * xmult);
  return { contribs, sum, mult, xmult, xnotes, multNotes, score, quartz, served, fullBars, signal: sig };
}

export { isTx };
