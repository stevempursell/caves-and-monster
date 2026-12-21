import { Rng, hashString } from './rng';
import type { CardInst, DistrictOption, NodeOption, Profile, RouteOption, RunState, ShopItem, StepKind } from './types';
import { PARTS, RARITY_PRICE, type Rarity } from './content/parts';
import { FIRMWARE, FW_PRICE } from './content/firmware';
import { STRATA, QUIRKS, QUIRK_IDS, BOSSES } from './content/strata';
import { TECH_BY_ID } from './content/technicians';
import { EVENTS, EVENT_BY_ID, type EventApi } from './content/events';
import { LORE, BOSS_LORE } from './content/lore';
import { generateBoard, districtName } from './gen';
import { createJob, doPing, playCard, reboot, type JobEvent, type PingOutcome, type PlayResult } from './job';
import type { Ctx } from './signal';

export const RUN_VERSION = 1;
export const CORE = 4;
export const STRATA_COUNT = 5;

export const PATCHES: { n: number; name: string; text: string }[] = [
  { n: 0, name: 'v1.0', text: 'Factory settings.' },
  { n: 1, name: 'Patch 1.1', text: 'Demand +10%.' },
  { n: 2, name: 'Patch 1.2', text: 'Start with 2 Reputation.' },
  { n: 3, name: 'Patch 1.3', text: 'Bazaar prices +20%.' },
  { n: 4, name: 'Patch 1.4', text: 'Only 1 Reboot per job.' },
  { n: 5, name: 'Patch 1.5', text: 'Outages demand +20%.' },
  { n: 6, name: 'Patch 1.6', text: 'Uplinks −1 Power from Stratum II on.' },
  { n: 7, name: 'Patch 1.7', text: 'Hand size −1.' },
  { n: 8, name: 'Patch 2.0', text: 'Demand +20% more. Good luck.' },
];

export interface NewRunOpts {
  tech: string;
  patch?: number;
  seed?: number;
  daily?: string;
}

export function newRun(profile: Profile, o: NewRunOpts): RunState {
  const seed = o.seed ?? (o.daily ? hashString('daily:' + o.daily) : (Math.random() * 2 ** 32) >>> 0);
  const tech = TECH_BY_ID[o.tech] ?? TECH_BY_ID.intern;
  const patch = o.patch ?? 0;
  let uid = 1;
  const kit: CardInst[] = tech.kit.map((part) => ({ uid: uid++, part }));
  const run: RunState = {
    v: RUN_VERSION,
    seed,
    rng: seed ^ 0x9e3779b9,
    tech: tech.id,
    patch,
    daily: o.daily,
    endless: false,
    stratum: 0,
    step: 0,
    rep: patch >= 2 ? 2 : 3,
    maxRep: 3,
    quartz: tech.quartz,
    kit,
    nextUid: uid,
    firmware: [],
    fwSlots: 5 + (tech.id === 'clerk' ? 1 : 0),
    phase: 'route',
    options: [],
    stats: { jobsCleared: 0, bestPing: 0, totalData: 0, pings: 0, fullBars: 0, placed: 0, startedAt: Date.now() },
    lore: [],
    loreSeen: [...profile.lore],
    poolParts: Object.values(PARTS).filter((p) => !p.locked || profile.unlockedParts.includes(p.id)).map((p) => p.id),
    poolFw: Object.values(FIRMWARE).filter((f) => !f.locked || profile.unlockedFirmware.includes(f.id)).map((f) => f.id),
    removals: 0,
    jobIndex: 0,
    flags: {},
  };
  if (!profile.tutorialDone && !o.daily) run.flags.tutorial = 1;
  enterStep(run);
  return run;
}

export function ctxOf(run: RunState): Ctx {
  return { fw: new Set(run.firmware), tech: run.tech, runPings: run.stats.pings, kitSize: run.kit.length };
}

/** Stratum definition index for hazards/palette (endless cycles I–IV with Core visuals excluded). */
export function stratumIndex(run: RunState): number {
  return run.stratum <= CORE ? run.stratum : (run.stratum - CORE - 1) % 4;
}

export function plan(run: RunState): StepKind[] {
  if (run.stratum === CORE) return ['inter', 'boss'];
  return ['job', 'inter', 'job', 'bazaar', 'boss'];
}

export function currentStep(run: RunState): StepKind {
  return plan(run)[run.step];
}

function rngOf(run: RunState) {
  return new Rng(run.rng);
}
function commit(run: RunState, r: Rng) {
  run.rng = r.state;
}

const DEMAND = [50, 75, 110, 170, 270, 440, 660, 930, 1280, 1900, 2600, 3450, 4700];
const BOSS_DEMAND: Record<string, number> = { baron: 1.3, bloom: 1.3, audit: 1.25, silence: 1.1, root: 2 };

export function demandFor(run: RunState, opt: { quirk?: string; boss?: string }): number {
  const g = run.jobIndex;
  // Demand curve fitted to tools/sim.ts output (greedy bot ≈ 1.25× early, ≈ 1.0× late). Endless grows 40%/job.
  const base = g < DEMAND.length ? DEMAND[g] : DEMAND[DEMAND.length - 1] * Math.pow(1.4, g - DEMAND.length + 1);
  let d = base;
  if (opt.quirk) d *= QUIRKS[opt.quirk].demand;
  if (opt.boss) d *= BOSS_DEMAND[opt.boss] ?? 1.3;
  if (run.patch >= 1) d *= 1.1;
  if (opt.boss && run.patch >= 5) d *= 1.2;
  if (run.patch >= 8) d *= 1.2;
  if (run.flags.tutorial && g === 0) d = 26;
  return Math.max(10, Math.round(d / 5) * 5);
}

function rollTier(r: Rng, base: 'common' | 'uncommon' | 'rare'): 'common' | 'uncommon' | 'rare' {
  if (base === 'rare') return 'rare';
  const x = r.next();
  if (base === 'uncommon') return x < 0.55 ? 'uncommon' : 'rare';
  return x < 0.6 ? 'common' : x < 0.92 ? 'uncommon' : 'rare';
}

function makeDistrict(run: RunState, r: Rng, boss?: string): DistrictOption {
  const s = stratumIndex(run);
  const quirk = boss || (run.flags.tutorial && run.jobIndex === 0) ? undefined : r.chance(0.75) ? r.pick(QUIRK_IDS) : undefined;
  const q = quirk ? QUIRKS[quirk] : undefined;
  let tier: DistrictOption['rewardTier'] = run.stratum >= 2 ? 'uncommon' : 'common';
  if (q?.tierUp) tier = tier === 'common' ? 'uncommon' : 'rare';
  return {
    kind: 'district',
    name: boss ? BOSSES[boss].name : districtName(s, r),
    quirk,
    seed: (r.next() * 2 ** 32) >>> 0,
    bonusQuartz: q?.quartz ?? 0,
    rewardTier: boss ? 'rare' : tier,
    rewardKind: boss ? 'firmware' : r.chance(0.2) ? 'firmware' : 'part',
  };
}

export function enterStep(run: RunState) {
  const r = rngOf(run);
  const kind = currentStep(run);
  run.reward = undefined;
  run.event = undefined;
  run.shop = undefined;
  run.springDone = undefined;
  if (kind === 'job') {
    if (run.flags.tutorial && run.jobIndex === 0) run.options = [makeDistrict(run, r)];
    else run.options = [makeDistrict(run, r), makeDistrict(run, r)];
    run.phase = 'route';
  } else if (kind === 'inter') {
    const kinds: NodeOption['kind'][] = r.shuffle(['bazaar', 'event', 'spring'] as NodeOption['kind'][]).slice(0, 2);
    run.options = kinds.map((k) => ({ kind: k, seed: (r.next() * 2 ** 32) >>> 0 }));
    run.phase = 'route';
  } else if (kind === 'bazaar') {
    run.options = [];
    openShop(run, r);
  } else {
    const st = STRATA[stratumIndex(run)];
    const boss = run.stratum === CORE ? 'root' : st.boss;
    run.options = [makeDistrict(run, r, boss)];
    run.phase = 'route';
  }
  commit(run, r);
}

export function chooseOption(run: RunState, i: number) {
  const opt = run.options[i];
  if (!opt || run.phase !== 'route') return;
  const r = rngOf(run);
  if (opt.kind === 'district') startJob(run, opt, r);
  else if (opt.kind === 'bazaar') openShop(run, r);
  else if (opt.kind === 'event') openEvent(run, r);
  else {
    run.phase = 'spring';
    run.springDone = false;
  }
  commit(run, r);
}

function startJob(run: RunState, opt: DistrictOption, r: Rng) {
  const ctx = ctxOf(run);
  const s = stratumIndex(run);
  const boss = currentStep(run) === 'boss' ? (run.stratum === CORE ? 'root' : STRATA[s].boss) : undefined;
  const tutorial = !!run.flags.tutorial && run.jobIndex === 0;
  const board = generateBoard({ stratum: run.stratum === CORE ? CORE : s, seed: opt.seed, quirk: opt.quirk, boss, jobIndex: run.jobIndex, tutorial });
  let uplinkPower = 4;
  if (opt.quirk === 'oldwire') uplinkPower -= 1;
  if (boss === 'root') uplinkPower = 5;
  if (run.patch >= 6 && run.stratum >= 1) uplinkPower -= 1;
  let pings = boss === 'root' ? 5 : opt.quirk === 'rush' ? 3 : 4;
  if (ctx.fw.has('overtime')) pings += 1;
  let hand = 5 + (ctx.fw.has('pockets') ? 1 : 0) - (run.patch >= 7 ? 1 : 0);
  if (tutorial) hand = 4;
  const reboots = (run.patch >= 4 ? 1 : 2) + (ctx.fw.has('safemode') ? 1 : 0);
  run.pendingDistrict = opt;
  run.job = createJob(
    {
      name: opt.name, stratum: run.stratum === CORE ? CORE : s, boss, quirk: opt.quirk, board,
      demand: demandFor(run, { quirk: opt.quirk, boss }), pings, uplinkPower,
      maxPower: 3 + (ctx.fw.has('socket') ? 1 : 0), handSize: hand, reboots,
      kit: tutorial ? tutorialKit(run) : run.kit, runPingsBefore: run.stats.pings, noShuffle: tutorial,
    },
    r, ctx,
  );
  run.phase = 'job';
}

function tutorialKit(run: RunState): CardInst[] {
  // The tutorial deals a scripted hand: routers first, then the rest of the Kit.
  // cards are drawn from the end: first hand = Router, Router, Antenna, Router
  const take = (part: string) => {
    const i = pool.findIndex((c) => c.part === part);
    return i >= 0 ? pool.splice(i, 1)[0] : undefined;
  };
  const pool = [...run.kit];
  const first = ['router', 'antenna', 'router', 'router'].map(take).filter(Boolean) as CardInst[];
  return [...pool, ...first];
}

/** Apply job events at run level (lore from caches). */
function absorbEvents(run: RunState, r: Rng, ev: JobEvent[]): string[] {
  const found: string[] = [];
  for (const e of ev) {
    if (e.type === 'collect' && e.item === 'cache') {
      const lore = nextLore(run);
      if (lore && (r.chance(0.7) || run.lore.length === 0)) {
        run.lore.push(lore);
        run.loreSeen.push(lore);
        run.job?.lore.push(lore);
        found.push(lore);
      }
    }
  }
  return found;
}

function nextLore(run: RunState): string | null {
  const s = Math.min(run.stratum, CORE);
  const seen = new Set(run.loreSeen);
  const cand = LORE.filter((l) => l.stratum <= s && !seen.has(l.id));
  if (!cand.length) return null;
  // prefer the current stratum's story first
  const here = cand.filter((l) => l.stratum === s);
  return (here[0] ?? cand[0]).id;
}

export interface RunPlayResult extends PlayResult {
  lore: string[];
}

export function runPlay(run: RunState, handIdx: number, cell = -1): RunPlayResult {
  const job = run.job!;
  const r = rngOf(run);
  const res = playCard(job, ctxOf(run), r, handIdx, cell);
  let lore: string[] = [];
  if (res.ok) {
    run.stats.placed++;
    lore = absorbEvents(run, r, res.events);
  }
  commit(run, r);
  return { ...res, lore };
}

export function runReboot(run: RunState): boolean {
  const r = rngOf(run);
  const ok = reboot(run.job!, r);
  commit(run, r);
  return ok;
}

export interface RunPingResult extends PingOutcome {
  lore: string[];
}

export function runPing(run: RunState): RunPingResult {
  const job = run.job!;
  const r = rngOf(run);
  const out = doPing(job, ctxOf(run), r);
  run.stats.pings++;
  run.stats.totalData += out.report.score;
  run.stats.bestPing = Math.max(run.stats.bestPing, out.report.score);
  run.stats.fullBars += out.report.fullBars;
  const lore = absorbEvents(run, r, out.events);
  commit(run, r);
  return { ...out, lore };
}

/** Called once the job's phase is 'done'. Builds the reward screen or ends the run. */
export function finishJob(run: RunState) {
  const job = run.job!;
  const opt = run.pendingDistrict!;
  const ctx = ctxOf(run);
  const r = rngOf(run);
  const isBoss = !!job.boss;
  const breakdown: [string, number][] = [];
  let quartz = 0;
  if (job.cleared) {
    run.stats.jobsCleared++;
    const base = 10 + 2 * Math.min(run.stratum, 6);
    breakdown.push(['Job cleared', base]);
    quartz += base;
    const unused = job.pings - job.ping;
    if (unused > 0) { breakdown.push([`Unused pings ×${unused}`, unused * 4]); quartz += unused * 4; }
    if (opt.bonusQuartz) { breakdown.push(['District bonus', opt.bonusQuartz]); quartz += opt.bonusQuartz; }
    if (run.tech === 'clerk') { breakdown.push(['Filed in Triplicate', 2]); quartz += 2; }
    if (ctx.fw.has('compression')) {
      const over = Math.min(15, Math.floor(((job.total - job.demand) / job.demand) * 10));
      if (over > 0) { breakdown.push(['Compression', over]); quartz += over; }
    }
    if (isBoss) { breakdown.push(['Outage resolved', 15]); quartz += 15; }
  } else {
    const loss = isBoss ? 2 : 1;
    run.rep -= loss;
    breakdown.push([isBoss ? 'Outage unresolved: −2 Reputation' : 'Demand missed: −1 Reputation', 0]);
    const pity = 5;
    breakdown.push(['Hazard pay', pity]);
    quartz += pity;
  }
  if (job.found) { breakdown.push(['Found on site', job.found]); quartz += job.found; }
  if (ctx.fw.has('interest')) {
    const i = Math.min(6, Math.floor((run.quartz + quartz) / 5));
    if (i) { breakdown.push(['Quartz Interest', i]); quartz += i; }
  }
  quartz = Math.max(0, quartz);
  run.quartz += quartz;
  if (job.cleared && isBoss) {
    const bl = BOSS_LORE[Math.min(job.stratum, CORE)];
    if (bl && !run.loreSeen.includes(bl.id)) { run.lore.push(bl.id); run.loreSeen.push(bl.id); }
  }
  if (run.flags.tutorial) delete run.flags.tutorial;
  run.jobIndex++;
  if (run.rep <= 0) {
    run.phase = 'over';
    run.job = undefined;
    commit(run, r);
    return;
  }
  const parts: string[] = [];
  const firmware: string[] = [];
  if (job.cleared) {
    if (opt.rewardKind === 'firmware' || isBoss) {
      firmware.push(...rollFirmware(run, r, 3, isBoss ? 'uncommon' : opt.rewardTier));
    } else {
      for (let k = 0; k < 3; k++) parts.push(rollPart(run, r, rollTier(r, opt.rewardTier), parts));
    }
  }
  run.reward = { parts, firmware, quartz, breakdown, isBoss, cleared: job.cleared };
  run.phase = 'reward';
  commit(run, r);
}

export function rollPart(run: RunState, r: Rng, tier: Rarity, exclude: string[] = []): string {
  const pool = run.poolParts.filter((id) => !exclude.includes(id));
  const byTier = pool.filter((id) => PARTS[id].rarity === tier);
  const list = byTier.length ? byTier : pool.filter((id) => PARTS[id].rarity !== 'starter');
  return r.pick(list.length ? list : pool);
}

export function rollFirmware(run: RunState, r: Rng, n: number, base: 'common' | 'uncommon' | 'rare'): string[] {
  const out: string[] = [];
  for (let k = 0; k < n; k++) {
    const tier = rollTier(r, base);
    const pool = run.poolFw.filter((id) => !run.firmware.includes(id) && !out.includes(id));
    if (!pool.length) break;
    const t = pool.filter((id) => FIRMWARE[id].rarity === tier);
    out.push(r.pick(t.length ? t : pool));
  }
  return out;
}

export function addPart(run: RunState, part: string, up?: boolean) {
  run.kit.push({ uid: run.nextUid++, part, up });
}

export function takeRewardPart(run: RunState, part: string | null) {
  if (!run.reward || run.reward.picked) return;
  if (part && run.reward.parts.includes(part)) addPart(run, part);
  else if (!part && run.reward.parts.length) run.quartz += 5; // skip bonus
  run.reward.picked = true;
}

/** Install firmware. If slots are full, replaceIdx names the firmware to scrap. Returns false if impossible. */
export function installFirmware(run: RunState, id: string, replaceIdx?: number): boolean {
  if (run.firmware.includes(id)) return false;
  if (run.firmware.length >= run.fwSlots) {
    if (replaceIdx === undefined || replaceIdx < 0 || replaceIdx >= run.firmware.length) return false;
    run.firmware.splice(replaceIdx, 1);
  }
  run.firmware.push(id);
  return true;
}

export function takeRewardFirmware(run: RunState, id: string | null, replaceIdx?: number): boolean {
  if (!run.reward || run.reward.picked) return false;
  if (id) {
    if (!run.reward.firmware.includes(id)) return false;
    if (!installFirmware(run, id, replaceIdx)) return false;
  } else run.quartz += 10;
  run.reward.picked = true;
  return true;
}

export function advance(run: RunState) {
  run.job = undefined;
  run.pendingDistrict = undefined;
  run.step++;
  if (run.step >= plan(run).length) {
    if (run.stratum === CORE && !run.endless) {
      run.phase = 'victory';
      return;
    }
    run.stratum++;
    run.step = 0;
  }
  enterStep(run);
}

export function continueEndless(run: RunState) {
  run.endless = true;
  run.stratum = CORE + 1;
  run.step = 0;
  run.rep = Math.max(run.rep, 1);
  enterStep(run);
}

// ---------------- Bazaar ----------------

function priceMod(run: RunState): number {
  let m = 1;
  if (run.firmware.includes('coupon')) m *= 0.75;
  if (run.patch >= 3) m *= 1.2;
  return m;
}

function openShop(run: RunState, r: Rng) {
  const m = priceMod(run);
  const items: ShopItem[] = [];
  const ex: string[] = [];
  for (let k = 0; k < 3; k++) {
    const id = rollPart(run, r, rollTier(r, run.stratum >= 2 ? 'uncommon' : 'common'), ex);
    ex.push(id);
    items.push({ kind: 'part', id, price: Math.round(RARITY_PRICE[PARTS[id].rarity] * m) });
  }
  for (const id of rollFirmware(run, r, 2, 'common')) items.push({ kind: 'firmware', id, price: Math.round(FW_PRICE[FIRMWARE[id].rarity] * m) });
  run.shop = {
    items,
    rerollCost: Math.round(5 * m),
    removeCost: Math.round((20 + 10 * run.removals) * m),
    upgradeCost: Math.round(25 * m),
  };
  run.phase = 'shop';
}

export function shopBuy(run: RunState, i: number, replaceIdx?: number): boolean {
  const it = run.shop?.items[i];
  if (!it || it.sold || run.quartz < it.price) return false;
  if (it.kind === 'part') addPart(run, it.id);
  else if (!installFirmware(run, it.id, replaceIdx)) return false;
  run.quartz -= it.price;
  it.sold = true;
  return true;
}

export function shopReroll(run: RunState): boolean {
  const s = run.shop;
  if (!s || run.quartz < s.rerollCost) return false;
  run.quartz -= s.rerollCost;
  const r = rngOf(run);
  const m = priceMod(run);
  const keepFw = s.items.filter((it) => it.kind === 'firmware');
  const ex: string[] = [];
  const parts: ShopItem[] = [];
  for (let k = 0; k < 3; k++) {
    const id = rollPart(run, r, rollTier(r, run.stratum >= 2 ? 'uncommon' : 'common'), ex);
    ex.push(id);
    parts.push({ kind: 'part', id, price: Math.round(RARITY_PRICE[PARTS[id].rarity] * m) });
  }
  const fw = rollFirmware(run, r, 2, 'common').map((id) => ({ kind: 'firmware' as const, id, price: Math.round(FW_PRICE[FIRMWARE[id].rarity] * m) }));
  s.items = [...parts, ...(fw.length ? fw : keepFw)];
  s.rerollCost += 2;
  commit(run, r);
  return true;
}

export function shopRemove(run: RunState, uid: number): boolean {
  const s = run.shop;
  if (!s || s.removed || run.quartz < s.removeCost || run.kit.length <= 5) return false;
  const i = run.kit.findIndex((c) => c.uid === uid);
  if (i < 0) return false;
  run.kit.splice(i, 1);
  run.quartz -= s.removeCost;
  run.removals++;
  s.removed = true;
  return true;
}

export function shopUpgrade(run: RunState, uid: number): boolean {
  const s = run.shop;
  const c = run.kit.find((k) => k.uid === uid);
  if (!s || !c || c.up || run.quartz < s.upgradeCost) return false;
  c.up = true;
  run.quartz -= s.upgradeCost;
  s.upgradeCost += 10;
  return true;
}

export function leaveNode(run: RunState) {
  advance(run);
}

// ---------------- Hot Spring ----------------

export function springRest(run: RunState) {
  if (run.phase !== 'spring' || run.springDone) return;
  run.rep = Math.min(run.maxRep, run.rep + 1);
  run.springDone = true;
}

export function springUpgrade(run: RunState, uid: number): boolean {
  if (run.phase !== 'spring' || run.springDone) return false;
  const c = run.kit.find((k) => k.uid === uid);
  if (!c || c.up) return false;
  c.up = true;
  run.springDone = true;
  return true;
}

// ---------------- Events ----------------

function openEvent(run: RunState, r: Rng) {
  const seen = Object.keys(run.flags).filter((k) => k.startsWith('ev:')).map((k) => k.slice(3));
  let pool = EVENTS.filter((e) => (e.minStratum ?? 0) <= run.stratum && !seen.includes(e.id));
  if (!pool.length) pool = EVENTS.filter((e) => (e.minStratum ?? 0) <= run.stratum);
  const ev = r.pick(pool);
  run.flags['ev:' + ev.id] = 1;
  run.event = { id: ev.id };
  run.phase = 'event';
}

export function eventApi(run: RunState, r: Rng): EventApi {
  return {
    quartz: () => run.quartz,
    addQuartz: (n) => { run.quartz = Math.max(0, run.quartz + n); },
    addPart: (id, up) => addPart(run, id, up),
    randomPart: (rarity = 'common') => rollPart(run, r, rarity),
    removeRandom: () => {
      if (run.kit.length <= 5) return null;
      const i = r.int(0, run.kit.length - 1);
      const [c] = run.kit.splice(i, 1);
      return PARTS[c.part].name;
    },
    removePart: (id) => {
      const i = run.kit.findIndex((c) => c.part === id);
      if (i < 0) return false;
      run.kit.splice(i, 1);
      return true;
    },
    upgradeRandom: () => {
      const c = r.shuffle(run.kit.filter((k) => !k.up))[0];
      if (!c) return null;
      c.up = true;
      return PARTS[c.part].name;
    },
    addRandomFirmware: (rarity = 'common') => {
      if (run.firmware.length >= run.fwSlots) {
        run.quartz += 20;
        return null;
      }
      const [id] = rollFirmware(run, r, 1, rarity);
      if (!id) return null;
      run.firmware.push(id);
      return FIRMWARE[id].name;
    },
    rep: (n) => {
      run.rep = Math.min(run.maxRep, run.rep + n);
    },
    repNow: () => run.rep,
    maxRep: (n) => {
      run.maxRep += n;
      run.rep += n;
    },
    chance: (p) => r.chance(p),
    kitHas: (id) => run.kit.some((c) => c.part === id),
    flag: (name, v) => {
      if (v !== undefined) run.flags[name] = v;
      return run.flags[name] ?? 0;
    },
    stratum: () => run.stratum,
  };
}

export function resolveEvent(run: RunState, choice: number): string | null {
  if (!run.event || run.event.resolved) return null;
  const def = EVENT_BY_ID[run.event.id];
  const ch = def.choices[choice];
  if (!ch) return null;
  const r = rngOf(run);
  const api = eventApi(run, r);
  if (ch.can && !ch.can(api)) return null;
  const text = ch.run(api);
  run.event.resolved = text;
  commit(run, r);
  if (run.rep <= 0) run.phase = 'over';
  return text;
}

export function eventChoiceAvailable(run: RunState, choice: number): boolean {
  if (!run.event) return false;
  const ch = EVENT_BY_ID[run.event.id].choices[choice];
  if (!ch) return false;
  if (!ch.can) return true;
  // availability checks are read-only; use a throwaway rng
  return ch.can(eventApi(run, new Rng(1)));
}

export function kitCounts(kit: CardInst[]): [string, number][] {
  const m = new Map<string, number>();
  for (const c of kit) m.set(c.part + (c.up ? '+' : ''), (m.get(c.part + (c.up ? '+' : '')) ?? 0) + 1);
  return [...m.entries()];
}
