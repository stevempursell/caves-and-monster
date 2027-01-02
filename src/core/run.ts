// A whole descent: route choices, caves, rewards, the Bazaar, encounters, springs.
import { Rng, hashString } from './rng';
import type { CardInst, CaveOption, NodeOption, Profile, RunState, ShopItem, StepKind } from './types';
import { CARDS, FUSIONS, RARITY_PRICE, partnersOf, type Rarity } from './content/cards';
import { APPS, APP_PRICE } from './content/apps';
import { STRATA, QUIRKS, QUIRK_IDS } from './content/strata';
import { CREATURES } from './content/creatures';
import { EXPLORER_BY_ID } from './content/explorers';
import { EVENTS, EVENT_BY_ID, type EventApi } from './content/events';
import { LORE, BOSS_LORE } from './content/lore';
import { generateCave, caveName } from './gen';
import { createCave, descend, endTurn, playCard, tapCell, type ActResult, type CaveEvent } from './cave';
import { at, lvl, type Ctx } from './signal';

export const RUN_VERSION = 2;
export const CORE = 4;
export const STRATA_COUNT = 5;

export const PATCHES: { n: number; name: string; text: string }[] = [
  { n: 0, name: 'Sea Level', text: 'The standard descent.' },
  { n: 1, name: 'Pressure 1', text: 'Creatures have +15% HP.' },
  { n: 2, name: 'Pressure 2', text: 'Start with 4 less max HP.' },
  { n: 3, name: 'Pressure 3', text: 'Bazaar prices +20%.' },
  { n: 4, name: 'Pressure 4', text: '−1 Light in every cave.' },
  { n: 5, name: 'Pressure 5', text: 'Wardens have +25% HP.' },
  { n: 6, name: 'Pressure 6', text: '+1 creature in every cave.' },
  { n: 7, name: 'Pressure 7', text: 'Hand size −1.' },
  { n: 8, name: 'Pressure 8', text: 'Creatures hit for +1. Good luck.' },
];

export interface NewRunOpts {
  explorer: string;
  patch?: number;
  seed?: number;
  daily?: string;
}

export function newRun(profile: Profile, o: NewRunOpts): RunState {
  const seed = o.seed ?? (o.daily ? hashString('daily:' + o.daily) : (Math.random() * 2 ** 32) >>> 0);
  const ex = EXPLORER_BY_ID[o.explorer] ?? EXPLORER_BY_ID.surveyor;
  const patch = o.patch ?? 0;
  let uid = 1;
  const kit: CardInst[] = ex.kit.map((id) => ({ uid: uid++, id }));
  const maxHp = ex.hp - (patch >= 2 ? 4 : 0);
  const run: RunState = {
    v: RUN_VERSION,
    seed,
    rng: seed ^ 0x9e3779b9,
    explorer: ex.id,
    patch,
    daily: o.daily,
    endless: false,
    stratum: 0,
    step: 0,
    hp: maxHp,
    maxHp,
    quartz: ex.quartz,
    kit,
    nextUid: uid,
    apps: [],
    appSlots: 5,
    phase: 'route',
    options: [],
    stats: { caves: 0, kills: 0, relays: 0, steps: 0, quartz: 0, photos: 0, damage: 0, bestHit: 0, startedAt: Date.now() },
    lore: [],
    loreSeen: [...profile.lore],
    photos: [],
    poolCards: Object.values(CARDS).filter((c) => !c.from && (!c.locked || profile.cards.includes(c.id))).map((c) => c.id),
    poolApps: Object.values(APPS).filter((a) => !a.locked || profile.apps.includes(a.id)).map((a) => a.id),
    removals: 0,
    caveIndex: 0,
    flags: {},
  };
  if (!profile.tutorialDone && !o.daily) run.flags.tutorial = 1;
  enterStep(run);
  return run;
}

export function ctxOf(run: RunState): Ctx {
  return { apps: new Set(run.apps), lv: run.appLv, explorer: run.explorer, patch: run.patch };
}

/** Stratum definition index for hazards/palette (endless cycles I–IV). */
export function stratumIndex(run: RunState): number {
  return run.stratum <= CORE ? run.stratum : (run.stratum - CORE - 1) % 4;
}

export function plan(run: RunState): StepKind[] {
  if (run.stratum === CORE) return ['inter', 'boss'];
  return ['cave', 'inter', 'cave', 'bazaar', 'boss'];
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

function rollTier(r: Rng, base: 'common' | 'uncommon' | 'rare'): 'common' | 'uncommon' | 'rare' {
  if (base === 'rare') return 'rare';
  const x = r.next();
  if (base === 'uncommon') return x < 0.55 ? 'uncommon' : 'rare';
  return x < 0.6 ? 'common' : x < 0.92 ? 'uncommon' : 'rare';
}

/** Which warden holds this region. Fixed by the descent's seed, so the Daily is the same for everyone; Endless swaps them each time round. */
export function bossOf(run: RunState): string {
  const s = stratumIndex(run), all = STRATA[s].bosses;
  const lap = run.stratum > CORE ? 1 + Math.floor((run.stratum - CORE - 1) / 4) : 0;
  return all[(new Rng(hashString(`warden:${run.seed}:${s}`)).int(0, all.length - 1) + lap) % all.length];
}

function makeCave(run: RunState, r: Rng, boss?: string): CaveOption {
  const s = stratumIndex(run);
  const quirk = boss || (run.flags.tutorial && run.caveIndex === 0) ? undefined : r.chance(0.75) ? r.pick(QUIRK_IDS) : undefined;
  const q = quirk ? QUIRKS[quirk] : undefined;
  let tier: CaveOption['rewardTier'] = run.stratum >= 2 ? 'uncommon' : 'common';
  if (q?.tierUp) tier = tier === 'common' ? 'uncommon' : 'rare';
  return {
    kind: 'cave',
    ...(boss ? { boss } : {}),
    name: boss ? CREATURES[boss].name : caveName(s, r),
    quirk,
    seed: (r.next() * 2 ** 32) >>> 0,
    bonusQuartz: q?.quartz ?? 0,
    rewardTier: boss ? 'rare' : tier,
    rewardKind: boss ? 'app' : r.chance(0.22) ? 'app' : 'card',
  };
}

export function enterStep(run: RunState) {
  const kind = currentStep(run);
  // The Daily's way down depends only on the date and the depth, so everyone gets the same caves however they
  // play. Card draws, rewards and stock still come from the run's own stream and the player's unlocks.
  const fixed = !!run.daily && kind !== 'bazaar';
  const r = fixed ? new Rng(hashString(`daily:${run.daily}:${run.stratum}:${run.step}`)) : rngOf(run);
  run.reward = undefined;
  run.event = undefined;
  run.shop = undefined;
  run.springDone = undefined;
  if (kind === 'cave') {
    if (run.flags.tutorial && run.caveIndex === 0) run.options = [makeCave(run, r)];
    else {
      const a = makeCave(run, r);
      let b = makeCave(run, r);
      for (let k = 0; k < 4 && b.quirk === a.quirk; k++) b = makeCave(run, r);
      run.options = [a, b];
    }
    run.phase = 'route';
  } else if (kind === 'inter') {
    const kinds: NodeOption['kind'][] = r.shuffle(['bazaar', 'event', 'spring'] as NodeOption['kind'][]).slice(0, 2);
    run.options = kinds.map((k) => ({ kind: k, seed: (r.next() * 2 ** 32) >>> 0 }));
    run.phase = 'route';
  } else if (kind === 'bazaar') {
    run.options = [];
    openShop(run, r);
  } else {
    run.options = [makeCave(run, r, bossOf(run))];
    run.phase = 'route';
  }
  if (!fixed) commit(run, r);
}

export function chooseOption(run: RunState, i: number) {
  const opt = run.options[i];
  if (!opt || run.phase !== 'route') return;
  const r = rngOf(run);
  if (opt.kind === 'cave') startCave(run, opt, r);
  else if (opt.kind === 'bazaar') openShop(run, r);
  else if (opt.kind === 'event') openEvent(run, r);
  else {
    run.phase = 'spring';
    run.springDone = false;
  }
  commit(run, r);
}

function startCave(run: RunState, opt: CaveOption, r: Rng) {
  const ctx = ctxOf(run);
  const s = run.stratum === CORE ? CORE : stratumIndex(run);
  // descents saved before there were two wardens to a region have the first one waiting
  const boss = currentStep(run) === 'boss' ? opt.boss ?? STRATA[s].bosses[0] : undefined;
  const tutorial = !!run.flags.tutorial && run.caveIndex === 0;
  const gen = generateCave({ stratum: s, seed: opt.seed, quirk: opt.quirk, boss, tutorial, extraMobs: run.patch >= 6 ? 1 : 0 });
  run.pending = opt;
  run.cave = createCave(
    { name: opt.name, stratum: s, boss, quirk: opt.quirk, depth: run.caveIndex, gen, kit: tutorial ? tutorialKit(run) : run.kit, hp: run.hp, maxHp: run.maxHp, noShuffle: tutorial },
    r, ctx,
  );
  run.cave.purse = run.quartz;
  run.phase = 'cave';
}

/** The first cave deals a scripted opening hand (cards are drawn from the end of the pile). */
function tutorialKit(run: RunState): CardInst[] {
  const pool = run.kit.map((c) => ({ ...c }));
  const take = (id: string) => {
    const i = pool.findIndex((c) => c.id === id);
    return i >= 0 ? pool.splice(i, 1)[0] : undefined;
  };
  const first = ['brace', 'sling', 'pickaxe', 'zap', 'pickaxe'].map(take).filter(Boolean) as CardInst[];
  return [...pool, ...first.reverse()];
}

function nextLore(run: RunState): string | null {
  const s = Math.min(run.stratum, CORE);
  const seen = new Set(run.loreSeen);
  const cand = LORE.filter((l) => l.stratum <= s && !seen.has(l.id));
  if (!cand.length) return null;
  const here = cand.filter((l) => l.stratum === s);
  return (here[0] ?? cand[0]).id;
}

export interface RunActResult extends ActResult {
  /** lore entries recovered by this action */
  lore: string[];
  /** creature ids newly added to the field guide */
  guide: string[];
}

/** Fold what happened in the cave into the run: stats, lore, field guide, used-up apps. */
function absorb(run: RunState, res: ActResult): RunActResult {
  const cave = run.cave!;
  const lore: string[] = [];
  const guide: string[] = [];
  for (const e of res.events) {
    if (e.t === 'lore') {
      const id = nextLore(run);
      if (id) { run.lore.push(id); run.loreSeen.push(id); cave.lore.push(id); lore.push(id); }
    } else if (e.t === 'photo' && e.id) {
      run.stats.photos++;
      if (!run.photos.includes(e.id)) { run.photos.push(e.id); guide.push(e.id); }
    } else if (e.t === 'kill') {
      run.stats.kills++;
      if (e.id && !run.photos.includes(e.id)) { run.photos.push(e.id); guide.push(e.id); }
    }
    else if (e.t === 'relay' && e.on) run.stats.relays++;
    else if (e.t === 'hit') { run.stats.damage += e.n ?? 0; run.stats.bestHit = Math.max(run.stats.bestHit, e.n ?? 0); }
    else if (e.t === 'backup') uninstall(run, 'backup');
    else if (e.t === 'dead') run.cause = e.text;
  }
  run.hp = cave.hp;
  return { ...res, lore, guide };
}

function act(run: RunState, f: (r: Rng) => ActResult): RunActResult {
  const r = rngOf(run);
  const res = f(r);
  commit(run, r);
  return res.ok ? absorb(run, res) : { ...res, lore: [], guide: [] };
}

export const runTap = (run: RunState, cell: number) => act(run, (r) => tapCell(run.cave!, ctxOf(run), r, cell));
export const runPlay = (run: RunState, handIdx: number, target = -1) => act(run, (r) => playCard(run.cave!, ctxOf(run), r, handIdx, target));
export const runEndTurn = (run: RunState) => act(run, (r) => endTurn(run.cave!, ctxOf(run), r));
export const runDescend = (run: RunState) => act(run, () => descend(run.cave!));

/** Called once the cave's phase is 'won' or 'dead'. Builds the reward screen or ends the run. */
export function finishCave(run: RunState) {
  const cave = run.cave!;
  const opt = run.pending!;
  const ctx = ctxOf(run);
  const r = rngOf(run);
  const isBoss = !!cave.boss;
  run.hp = cave.hp;
  run.stats.steps += cave.stepsTaken;
  if (run.flags.tutorial) delete run.flags.tutorial;
  run.caveIndex++;
  if (cave.phase === 'dead') {
    run.phase = 'over';
    run.cave = undefined;
    commit(run, r);
    return;
  }
  run.stats.caves++;
  const breakdown: [string, number][] = [];
  let quartz = 0;
  const add = (label: string, n: number) => { if (n) { breakdown.push([label, n]); quartz += n; } };
  add(isBoss ? 'Warden passed' : 'Cave charted', isBoss ? 20 : 8 + 2 * Math.min(run.stratum, 6));
  add('Found below', Math.max(0, cave.found));
  if (!isBoss) add(`Lamp oil left ×${Math.min(6, cave.light)}`, Math.min(6, cave.light));
  add('Cave bonus', Math.max(-quartz, opt.bonusQuartz));
  add('Stolen', Math.min(0, cave.found));
  if (ctx.apps.has('interest')) add('Quartz Savings', Math.min(at(ctx, 'interest', [3, 5, 8]), Math.floor((run.quartz + quartz) / at(ctx, 'interest', [15, 10, 10]))));
  run.quartz += quartz;
  run.stats.quartz += quartz;
  const heal = (isBoss ? 6 : 0) + lvl(ctx, 'vitals');
  if (heal && run.hp < run.maxHp) {
    const h = Math.min(heal, run.maxHp - run.hp);
    run.hp += h;
    breakdown.push([`Caught your breath: +${h} HP`, 0]);
  }
  if (isBoss) {
    const bl = BOSS_LORE[cave.boss!];
    if (bl && !run.loreSeen.includes(bl.id)) { run.lore.push(bl.id); run.loreSeen.push(bl.id); }
  }
  const cards: string[] = [];
  const apps: string[] = [];
  if (opt.rewardKind === 'app' || isBoss) apps.push(...rollApps(run, r, 3, isBoss ? 'uncommon' : opt.rewardTier));
  if (!apps.length) for (let k = 0; k < 3; k++) cards.push((k === 0 && r.chance(0.25) && rollPartner(run, r)) || rollCard(run, r, rollTier(r, opt.rewardTier), cards));
  run.reward = { cards, apps, quartz, breakdown, isBoss };
  run.phase = 'reward';
  commit(run, r);
}

export function rollCard(run: RunState, r: Rng, tier: Rarity, exclude: string[] = []): string {
  const pool = run.poolCards.filter((id) => !exclude.includes(id) && CARDS[id].rarity !== 'starter');
  const byTier = pool.filter((id) => CARDS[id].rarity === tier);
  return r.pick(byTier.length ? byTier : pool);
}

/** A card that would complete a fusion with something in the kit, if there is one still to find. */
function rollPartner(run: RunState, r: Rng): string | undefined {
  const have = new Set(run.kit.map((c) => c.id));
  const want = new Set<string>();
  for (const id of have) for (const p of partnersOf(id)) if (!have.has(p.with) && !have.has(p.into) && run.poolCards.includes(p.with) && CARDS[p.with].rarity !== 'starter') want.add(p.with);
  return want.size ? r.pick([...want]) : undefined;
}

export function rollApps(run: RunState, r: Rng, n: number, base: 'common' | 'uncommon' | 'rare'): string[] {
  const out: string[] = [];
  for (let k = 0; k < n; k++) {
    const tier = rollTier(r, base);
    const pool = run.poolApps.filter((id) => !out.includes(id) && (!run.apps.includes(id) || canLevel(run, id)));
    if (!pool.length) break;
    // often enough, one of the choices is something you already use
    const grow = k === 0 && r.chance(0.5) ? pool.filter((id) => run.apps.includes(id)) : [];
    if (grow.length) { out.push(r.pick(grow)); continue; }
    const t = pool.filter((id) => APPS[id].rarity === tier);
    out.push(r.pick(t.length ? t : pool));
  }
  return out;
}

export function addCard(run: RunState, id: string, up?: boolean) {
  run.kit.push({ uid: run.nextUid++, id, up });
}

export function takeRewardCard(run: RunState, id: string | null) {
  if (!run.reward || run.reward.picked) return;
  if (id && run.reward.cards.includes(id)) addCard(run, id);
  else if (!id && run.reward.cards.length) run.quartz += 5; // skip bonus
  run.reward.picked = true;
}

export const appLevel = (run: RunState, id: string) => (run.apps.includes(id) ? run.appLv?.[id] ?? 1 : 0);
/** Installed, with a level still to gain. */
export const canLevel = (run: RunState, id: string) => run.apps.includes(id) && appLevel(run, id) < APPS[id].levels.length;

const VITALS = [0, 3, 5, 8];

/** Install an app, or raise the level of one you have. If storage is full, replaceIdx names the app to delete. Returns false if impossible. */
export function installApp(run: RunState, id: string, replaceIdx?: number): boolean {
  if (run.apps.includes(id)) {
    if (!canLevel(run, id)) return false;
    const l = appLevel(run, id);
    (run.appLv ??= {})[id] = l + 1;
    if (id === 'vitals') { run.maxHp += VITALS[l + 1] - VITALS[l]; run.hp += VITALS[l + 1] - VITALS[l]; }
    return true;
  }
  if (run.apps.length >= run.appSlots) {
    if (replaceIdx === undefined || replaceIdx < 0 || replaceIdx >= run.apps.length) return false;
    uninstall(run, run.apps[replaceIdx]);
  }
  run.apps.push(id);
  if (id === 'vitals') { run.maxHp += VITALS[1]; run.hp += VITALS[1]; }
  return true;
}

function uninstall(run: RunState, id: string) {
  const l = appLevel(run, id);
  run.apps = run.apps.filter((a) => a !== id);
  if (run.appLv) delete run.appLv[id];
  if (id === 'vitals') { run.maxHp -= VITALS[l]; run.hp = Math.max(1, Math.min(run.hp, run.maxHp)); }
}

export function takeRewardApp(run: RunState, id: string | null, replaceIdx?: number): boolean {
  if (!run.reward || run.reward.picked) return false;
  if (id) {
    if (!run.reward.apps.includes(id)) return false;
    if (!installApp(run, id, replaceIdx)) return false;
  } else run.quartz += 10;
  run.reward.picked = true;
  return true;
}

export function advance(run: RunState) {
  run.cave = undefined;
  run.pending = undefined;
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
  enterStep(run);
}

// ---------------- Bazaar ----------------

function priceMod(run: RunState): number {
  let m = 1;
  if (run.apps.includes('loyalty')) m *= 1 - at(ctxOf(run), 'loyalty', [0.15, 0.25, 0.35]);
  if (run.patch >= 3) m *= 1.2;
  return m;
}

function stock(run: RunState, r: Rng): ShopItem[] {
  const m = priceMod(run);
  const items: ShopItem[] = [];
  const ex: string[] = [];
  for (let k = 0; k < 3; k++) {
    const id = (k === 0 && r.chance(0.3) && rollPartner(run, r)) || rollCard(run, r, rollTier(r, run.stratum >= 2 ? 'uncommon' : 'common'), ex);
    ex.push(id);
    items.push({ kind: 'card', id, price: Math.round(RARITY_PRICE[CARDS[id].rarity] * m) });
  }
  for (const id of rollApps(run, r, 2, 'common')) items.push({ kind: 'app', id, price: Math.round(APP_PRICE[APPS[id].rarity] * m) });
  return items;
}

function openShop(run: RunState, r: Rng) {
  const m = priceMod(run);
  run.shop = {
    items: stock(run, r),
    rerollCost: Math.round(5 * m),
    removeCost: Math.round((20 + 10 * run.removals) * m),
    upgradeCost: Math.round(25 * m),
    fuseCost: Math.round(FUSE_COST * m),
    mealCost: Math.round(12 * m),
  };
  run.phase = 'shop';
}

export function shopBuy(run: RunState, i: number, replaceIdx?: number): boolean {
  const it = run.shop?.items[i];
  if (!it || it.sold || run.quartz < it.price) return false;
  if (it.kind === 'card') addCard(run, it.id);
  else if (!installApp(run, it.id, replaceIdx)) return false;
  run.quartz -= it.price;
  it.sold = true;
  return true;
}

export function shopReroll(run: RunState): boolean {
  const s = run.shop;
  if (!s || run.quartz < s.rerollCost) return false;
  run.quartz -= s.rerollCost;
  const r = rngOf(run);
  s.items = stock(run, r);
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

const FUSE_COST = 20;

/** Every fusion the kit can make right now. */
export function fusionsIn(run: RunState): { into: string; up: boolean }[] {
  return FUSIONS.filter((f) => f.from!.every((id) => run.kit.some((c) => c.id === id)))
    .map((f) => ({ into: f.id, up: f.from!.some((id) => run.kit.some((c) => c.id === id && c.up)) }));
}

/** Two cards become one. An upgraded ingredient is used first, and makes the result upgraded. */
function fuse(run: RunState, into: string): boolean {
  if (!fusionsIn(run).some((f) => f.into === into)) return false;
  let up = false;
  for (const id of CARDS[into].from!) {
    let i = run.kit.findIndex((c) => c.id === id && c.up);
    if (i < 0) i = run.kit.findIndex((c) => c.id === id);
    up ||= !!run.kit[i].up;
    run.kit.splice(i, 1);
  }
  addCard(run, into, up || undefined);
  (run.fused ??= []).push(into);
  return true;
}

export const fuseCost = (run: RunState) => run.shop?.fuseCost ?? FUSE_COST;
export function shopFuse(run: RunState, into: string): boolean {
  if (!run.shop || run.shop.fused || run.quartz < fuseCost(run) || !fuse(run, into)) return false;
  run.quartz -= fuseCost(run);
  run.shop.fused = true;
  return true;
}
export function springFuse(run: RunState, into: string): boolean {
  if (run.phase !== 'spring' || run.springDone || !fuse(run, into)) return false;
  run.springDone = true;
  return true;
}

export const MEAL_HEAL = 7;
export function shopMeal(run: RunState): boolean {
  const s = run.shop;
  if (!s || s.ate || run.quartz < s.mealCost || run.hp >= run.maxHp) return false;
  run.quartz -= s.mealCost;
  run.hp = Math.min(run.maxHp, run.hp + MEAL_HEAL);
  s.ate = true;
  return true;
}

export function leaveNode(run: RunState) {
  advance(run);
}

// ---------------- Hot Spring ----------------

export const SPRING_HEAL = 9;
export function springRest(run: RunState) {
  if (run.phase !== 'spring' || run.springDone) return;
  run.hp = Math.min(run.maxHp, run.hp + SPRING_HEAL);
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

// ---------------- Encounters ----------------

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
    addCard: (id, up) => addCard(run, id, up),
    randomCard: (rarity = 'common') => rollCard(run, r, rarity),
    removeRandom: () => {
      if (run.kit.length <= 5) return null;
      const i = r.int(0, run.kit.length - 1);
      const [c] = run.kit.splice(i, 1);
      return CARDS[c.id].name;
    },
    removeCard: (id) => {
      const i = run.kit.findIndex((c) => c.id === id);
      if (i < 0) return false;
      run.kit.splice(i, 1);
      return true;
    },
    upgradeRandom: () => {
      const c = r.shuffle(run.kit.filter((k) => !k.up))[0];
      if (!c) return null;
      c.up = true;
      return CARDS[c.id].name;
    },
    addRandomApp: (rarity = 'common') => {
      if (run.apps.length >= run.appSlots) {
        run.quartz += 20;
        return null;
      }
      const [id] = rollApps(run, r, 1, rarity);
      if (!id) return null;
      installApp(run, id);
      return APPS[id].name + (appLevel(run, id) > 1 ? ` (now level ${appLevel(run, id)})` : '');
    },
    heal: (n) => {
      run.hp = Math.min(run.maxHp, run.hp + n);
      if (run.hp <= 0) { run.hp = 0; run.cause = 'a bad decision'; }
    },
    hp: () => run.hp,
    maxHp: (n) => {
      run.maxHp = Math.max(1, run.maxHp + n);
      run.hp = Math.max(1, Math.min(run.maxHp, run.hp + Math.max(0, n)));
    },
    chance: (p) => r.chance(p),
    kitHas: (id) => run.kit.some((c) => c.id === id),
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
  const was = { quartz: run.quartz, hp: run.hp, max: run.maxHp, kit: run.kit.map((c) => ({ ...c })), apps: [...run.apps], lv: { ...run.appLv } };
  const text = ch.run(api);
  run.event.resolved = text;
  const max = run.maxHp - was.max;
  const hp = run.hp - was.hp;
  const old = new Map(was.kit.map((c) => [c.uid, c]));
  run.event.got = {
    quartz: run.quartz - was.quartz || undefined,
    max: max || undefined,
    // a change of maximum already says what happened to HP
    hp: max ? undefined : hp || undefined,
    up: run.kit.find((c) => c.up && old.has(c.uid) && !old.get(c.uid)!.up)?.id,
    card: run.kit.find((c) => !old.has(c.uid))?.id,
    lost: was.kit.find((c) => !run.kit.some((k) => k.uid === c.uid))?.id,
    app: run.apps.find((id) => !was.apps.includes(id) || run.appLv?.[id] !== was.lv[id]),
  };
  commit(run, r);
  if (run.hp <= 0) run.phase = 'over';
  return text;
}

export function eventChoiceAvailable(run: RunState, choice: number): boolean {
  if (!run.event) return false;
  const ch = EVENT_BY_ID[run.event.id].choices[choice];
  if (!ch) return false;
  if (!ch.can) return true;
  return ch.can(eventApi(run, new Rng(1)));
}

/** One number for leaderboards and the daily: depth first, then how thoroughly you explored. */
export function runScore(run: RunState): number {
  const cleared = run.phase === 'victory' || run.endless ? CORE + 1 + Math.max(0, run.stratum - CORE - 1) : run.stratum;
  return cleared * 500 + run.stats.caves * 60 + run.stats.kills * 12 + run.stats.relays * 15 + run.lore.length * 25 + run.photos.length * 20 + run.stats.quartz;
}

export type { CaveEvent };
