import { describe, expect, it } from 'vitest';
import { fmtData, fmtMult } from '../src/core/format';
import { Rng } from '../src/core/rng';
import { generateCave } from '../src/core/gen';
import { computeSignal, manhattan, neighbors4, type Ctx } from '../src/core/signal';
import { aimedCells, hitMob, createCave, endTurn, exitOpen, inDark, forecast, playCard, playerBars, reachable, tapActions, tapCell, validTargets, walkable, cardBlocked, makeMob, descend, nothingLeft, quietTurn, travelLeg, travelMap } from '../src/core/cave';
import { UNLOCK_HINT, defaultProfile, migrateProfile, reportRun } from '../src/core/meta';
import { CORE, bossOf, newRun, chooseOption, finishCave, advance, installApp, appLevel, fusionsIn, shopFuse, springFuse, shopBuy, leaveNode, takeRewardCard, takeRewardApp, runScore, runTap, runPlay, runEndTurn, runDescend } from '../src/core/run';
import { CARDS, CARD_LIST, FUSIONS, cardText, partnerHeld } from '../src/core/content/cards';
import { APP_DRAW, MOB_DRAW } from '../src/render/icons';
import { APP_LIST, appText } from '../src/core/content/apps';
import { CREATURES } from '../src/core/content/creatures';
import { EXPLORERS } from '../src/core/content/explorers';
import { STRATA } from '../src/core/content/strata';
import { BOSS_LORE } from '../src/core/content/lore';
import type { CaveState } from '../src/core/types';
import { botTurn, nextAction } from '../src/core/bot';
import { playRun } from '../tools/sim';
import { EVENTS } from '../src/core/content/events';
import { QUIRKS } from '../src/core/content/strata';
import { eventChoiceAvailable, resolveEvent } from '../src/core/run';
import { NOTE, TWIST } from '../src/ui/screens/route';
import { encounterSVG, hasScene } from '../src/render/encounters';
import { regionSVG } from '../src/render/regions';

const ctx = (apps: string[] = [], explorer = 'surveyor'): Ctx => ({ apps: new Set(apps), explorer, patch: 0 });

/** A small hand-built cave: open 7×9 room with a rock border, one relay in the left wall. */
function room(kit: string[], apps: string[] = []): CaveState {
  const w = 7, h = 9;
  const cells = Array.from({ length: w * h }, (_, i) => {
    const x = i % w, y = Math.floor(i / w);
    return { t: x === 0 || y === 0 || x === w - 1 || y === h - 1 ? ('rock' as const) : ('floor' as const), seen: true };
  });
  const relay = 4 * w; // x=0,y=4
  cells[relay].t = 'floor';
  const gen = { w, h, cells, start: 7 * w + 3, exit: 1 * w + 3, relays: [{ cell: relay, on: true }], dead: [], mobs: [] };
  return createCave({ name: 'test', stratum: 0, depth: 0, gen, kit: kit.map((id, i) => ({ uid: i + 1, id })), hp: 20, maxHp: 20, noShuffle: true }, new Rng(1), ctx(apps));
}

describe('format + rng', () => {
  it('formats and repeats', () => {
    expect(fmtData(1536)).toContain('MB');
    expect(fmtMult(1.5)).toBe('×1.5');
    const a = new Rng(42), b = new Rng(42);
    for (let i = 0; i < 20; i++) expect(a.next()).toBe(b.next());
  });
});

describe('content', () => {
  it('every card and app has text, every explorer kit is valid', () => {
    for (const c of CARD_LIST) expect(cardText(c.id).length).toBeGreaterThan(5);
    for (const c of CARD_LIST) expect(cardText(c.id, true)).not.toMatch(/\{/);
    expect(new Set(APP_LIST.map((a) => a.id)).size).toBe(APP_LIST.length);
    for (const a of APP_LIST) expect(new Set(a.levels).size).toBe(a.levels.length);
    expect(Object.keys(UNLOCK_HINT).sort()).toEqual([...CARD_LIST, ...APP_LIST].filter((d) => d.locked).map((d) => d.id).sort());
    for (const f of FUSIONS) for (const id of f.from!) { expect(CARDS[id].fam, f.id).toBe(f.fam); expect(CARDS[id].from).toBeUndefined(); expect(CARDS[id].locked).toBeFalsy(); }
    expect(new Set(FUSIONS.map((f) => [...f.from!].sort().join())).size).toBe(FUSIONS.length);
    for (const e of EXPLORERS) for (const id of e.kit) expect(CARDS[id], `${e.id}:${id}`).toBeTruthy();
    for (const s of STRATA) for (const b of s.bosses) { expect(CREATURES[b].boss, b).toBe(true); expect(BOSS_LORE[b], b).toBeTruthy(); }
  });
});

describe('signal', () => {
  it('fades with distance and stops at rock', () => {
    const cave = room([]);
    const sig = computeSignal(cave, ctx());
    const relay = cave.relays[0].cell;
    expect(sig.bars[relay + 1]).toBe(3);
    expect(sig.bars[relay + 2]).toBe(2);
    expect(sig.bars[relay + 3]).toBe(1);
    expect(sig.bars[relay + 4]).toBe(0);
    expect(sig.bars[0]).toBe(0);
    cave.relays[0].on = false;
    expect(computeSignal(cave, ctx()).bars[relay + 1]).toBe(0);
  });
  it('apps and explorers modify the Bars you count', () => {
    const cave = room([]);
    cave.pos = cave.relays[0].cell + 1;
    expect(playerBars(cave, ctx())).toBe(3);
    expect(playerBars(cave, ctx(['unlimited']))).toBe(4);
    expect(playerBars(cave, { ...ctx(['unlimited']), lv: { unlimited: 3 } })).toBe(5);
    expect(playerBars(cave, ctx([], 'cantor'))).toBe(4);
    cave.pos = cave.start;
    expect(playerBars(cave, ctx())).toBe(0);
    expect(playerBars(cave, ctx(['roaming']))).toBe(1);
  });
});

describe('cave generation', () => {
  it('always has a reachable way down, relays in the walls, and sleeping creatures away from the entrance', () => {
    for (let stratum = 0; stratum < 5; stratum++) {
      for (let seed = 1; seed <= 60; seed++) {
        const g = generateCave({ stratum, seed: seed * 977 + stratum });
        const open = (i: number) => (g.cells[i].t === 'floor' || g.cells[i].t === 'vent') && !g.relays.some((r) => r.cell === i);
        const seen = new Set([g.start]);
        const q = [g.start];
        while (q.length) for (const v of neighbors4(g, q.pop()!)) if (open(v) && !seen.has(v)) { seen.add(v); q.push(v); }
        expect(seen.has(g.exit), `exit s${stratum} seed${seed}`).toBe(true);
        expect(g.relays.length).toBeGreaterThanOrEqual(2);
        for (const r of g.relays) expect(neighbors4(g, r.cell).some((v) => seen.has(v))).toBe(true);
        for (const m of g.mobs) { expect(seen.has(m.cell)).toBe(true); expect(manhattan(g, m.cell, g.start)).toBeGreaterThanOrEqual(2); }
        for (let i = 0; i < g.cells.length; i++) if (g.cells[i].poi && g.cells[i].poi !== 'geode') expect(seen.has(i)).toBe(true);
      }
    }
  });
  it('warden caves hold the warden and no exit', () => {
    for (const st of STRATA) for (const boss of st.bosses) for (let seed = 1; seed <= 60; seed++) {
      const g = generateCave({ stratum: STRATA.indexOf(st), seed: seed * 7919, boss });
      expect(g.exit).toBe(-1);
      expect(g.mobs.filter((m) => m.id === boss).length, `${boss} ${seed}`).toBe(CREATURES[boss].pack ?? 1);
      expect(new Set(g.mobs.map((m) => m.cell)).size).toBe(g.mobs.length);
    }
  });
});

describe('moving and acting', () => {
  it('walks within the Step budget and stops at walls', () => {
    const cave = room(['brace']);
    const r = reachable(cave, ctx());
    expect(Math.max(...r.cost.values())).toBe(3);
    for (const c of r.cost.keys()) expect(walkable(cave, c)).toBe(true);
    const up3 = cave.pos - 3 * cave.w;
    const res = tapCell(cave, ctx(), new Rng(1), up3);
    expect(res.ok).toBe(true);
    expect(cave.pos).toBe(up3);
    expect(cave.steps).toBe(0);
    expect(tapCell(cave, ctx(), new Rng(1), up3 - cave.w).ok).toBe(false);
  });
  it('switches on a relay by tapping it from beside it', () => {
    const cave = room([]);
    cave.relays[0].on = false;
    cave.pos = cave.relays[0].cell + 1;
    expect(tapActions(cave, ctx()).get(cave.relays[0].cell)?.kind).toBe('relay');
    expect(tapCell(cave, ctx(), new Rng(1), cave.relays[0].cell).ok).toBe(true);
    expect(cave.relays[0].on).toBe(true);
    expect(cave.steps).toBe(2);
  });
  it('Pickaxe hits a creature or digs rock; Tech needs signal and scales with Bars', () => {
    const cave = room(['zap', 'pickaxe', 'pickaxe']);
    const c = ctx();
    const grub = makeMob(cave, c, 'grub', cave.pos - cave.w, true);
    cave.mobs.push(grub);
    expect(cardBlocked(cave, c, cave.hand.find((x) => x.id === 'zap')!)).toMatch(/signal/i);
    const pick = () => cave.hand.findIndex((x) => x.id === 'pickaxe');
    expect(validTargets(cave, c, cave.hand[pick()])).toContain(grub.cell);
    expect(playCard(cave, c, new Rng(1), pick(), grub.cell).ok).toBe(true);
    expect(grub.hp).toBe(1);
    // dig the wall below
    const wall = cave.pos + cave.w;
    expect(cave.cells[wall].t).toBe('rock');
    expect(playCard(cave, c, new Rng(1), pick(), wall).ok).toBe(true);
    expect(cave.cells[wall].t).toBe('floor');
    // stand beside the relay: 3 bars → Zap deals 6 and finishes a fresh grub
    cave.pos = cave.relays[0].cell + 1;
    const g2 = makeMob(cave, c, 'grub', cave.pos + 2, true);
    cave.mobs.push(g2);
    const zap = cave.hand.findIndex((x) => x.id === 'zap');
    expect(playCard(cave, c, new Rng(1), zap, g2.cell).ok).toBe(true);
    expect(cave.mobs.includes(g2)).toBe(false);
    expect(cave.energy).toBe(0);
  });
  it('Block absorbs a bite; creatures wake only when lit', () => {
    const cave = room(['brace', 'brace']);
    const c = ctx();
    const grub = makeMob(cave, c, 'grub', cave.pos - 2 * cave.w, true);
    cave.mobs.push(grub);
    playCard(cave, c, new Rng(1), 0);
    expect(cave.block).toBe(5);
    const f = forecast(cave, c);
    expect(f.damage).toBe(0);
    endTurn(cave, c, new Rng(1));
    expect(cave.hp).toBe(20);
    expect(grub.cell).toBe(cave.pos - cave.w);
    const sleeper = makeMob(cave, c, 'grub', cave.pos + 1, false);
    cave.mobs.push(sleeper);
    const before = cave.hp;
    cave.block = 99;
    endTurn(cave, c, new Rng(1));
    expect(sleeper.cell).toBe(cave.pos + 1);
    expect(cave.hp).toBe(before);
  });
  it('the dark closes in a ring a turn, takes the relays, and only hurts where it is dark', () => {
    const cave = room([]);
    const relay = 4 * 7, middle = 4 * 7 + 3;
    cave.light = 1;
    cave.pos = 7 + 1; // second ring from the edge
    expect(inDark(cave, 0)).toBe(false);
    endTurn(cave, ctx(), new Rng(1));
    expect(cave.darkTurns).toBe(1);
    expect(inDark(cave, 0)).toBe(true);
    expect(inDark(cave, cave.pos)).toBe(false);
    expect(cave.relays.find((r) => r.cell === relay)!.on).toBe(false);
    expect(cave.hp).toBe(20);
    endTurn(cave, ctx(), new Rng(1));
    expect(inDark(cave, cave.pos)).toBe(true);
    expect(cave.hp).toBe(20); // it went dark at the end of that turn: there is a turn to walk out
    const f = forecast(cave, ctx());
    expect([f.damage, f.dark]).toEqual([1, 1]);
    endTurn(cave, ctx(), new Rng(1));
    expect(cave.hp).toBe(19);
    cave.pos = middle;
    expect(inDark(cave, middle)).toBe(false);
    endTurn(cave, ctx(), new Rng(1));
    expect(cave.hp).toBe(19);
    // everything is dark now, and from here on it gets worse, so no cave can last for ever
    const lost: number[] = [];
    for (let k = 0; k < 3; k++) { const h = cave.hp; endTurn(cave, ctx(), new Rng(1)); lost.push(h - cave.hp); }
    expect(lost).toEqual([1, 2, 3]);
  });
  it('walking into the dark costs 1 HP a square, said beforehand, and never more than it has to', () => {
    const cave = room([]);
    cave.darkTurns = 2;
    cave.pos = 3 * 7 + 2;
    const act = tapActions(cave, ctx()).get(1 * 7 + 2)!;
    expect(act).toEqual({ kind: 'move', cost: 2, hurt: 1 });
    // round the corner in the light rather than straight through the dark, if the Steps allow
    cave.steps = 4;
    cave.cells[4 * 7 + 2].t = 'rock';
    expect(tapActions(cave, ctx()).get(5 * 7 + 2)).toEqual({ kind: 'move', cost: 4, hurt: 0 });
    cave.steps = 3;
    expect(tapActions(cave, ctx()).has(5 * 7 + 2)).toBe(false);
    expect(tapCell(cave, ctx(), new Rng(1), 1 * 7 + 2).ok).toBe(true);
    expect(cave.hp).toBe(19);
    const dm = room([], ['darkmode']);
    dm.darkTurns = 9;
    expect(tapActions(dm, ctx(['darkmode'])).get(5 * 7 + 3)).toEqual({ kind: 'move', cost: 2, hurt: 0 });
    expect(forecast(dm, ctx(['darkmode'])).damage).toBe(6);
    expect(forecast(dm, { ...ctx(['darkmode']), lv: { darkmode: 2 } }).damage).toBe(1);
    dm.hp = 1;
    dm.pos = 3 * 7 + 3;
    dm.steps = 3;
    expect(tapCell(dm, ctx(), new Rng(1), 1 * 7 + 3).ok).toBe(true); // without the app
    expect(dm.phase).toBe('dead');
  });
  it('lamp oil pushes the dark back a ring and holds it there while it burns', () => {
    const cave = room(['lantern']);
    cave.light = 0;
    cave.darkTurns = 2;
    expect(playCard(cave, ctx(), new Rng(1), 0).ok).toBe(true);
    expect([cave.light, cave.darkTurns]).toEqual([2, 1]);
    endTurn(cave, ctx(), new Rng(1));
    expect(cave.darkTurns).toBe(1);
    endTurn(cave, ctx(), new Rng(1));
    expect(cave.darkTurns).toBe(2);
  });
  it('the last creature to die leaves a second way down, lit, even in a sealed cave', () => {
    const cave = room(['pickaxe', 'pickaxe']);
    cave.quirk = 'gate';
    cave.relays[0].on = false;
    const spot = cave.pos - 7;
    const a = makeMob(cave, ctx(), 'grub', spot, true), b = makeMob(cave, ctx(), 'grub', 1 * 7 + 1, false);
    a.hp = b.hp = 1;
    cave.mobs.push(a, b);
    playCard(cave, ctx(), new Rng(1), 0, spot);
    expect(cave.hole).toBeUndefined(); // one is still asleep somewhere
    b.cell = spot;
    const res = playCard(cave, ctx(), new Rng(1), 0, spot);
    expect(res.events.some((e) => e.t === 'cleared' && e.cell === spot)).toBe(true);
    expect(cave.hole).toBe(spot);
    cave.darkTurns = 9;
    expect(inDark(cave, spot)).toBe(false);
    expect(inDark(cave, 4 * 7 + 3)).toBe(true);
    expect(descend(cave).ok).toBe(false);
    cave.pos = cave.exit;
    expect(descend(cave).ok).toBe(false); // still sealed
    cave.pos = spot;
    expect(descend(cave).ok).toBe(true);
    expect(cave.phase).toBe('won');
  });
  it('a sealed way down stays open once it has been opened', () => {
    const cave = room([]);
    cave.quirk = 'gate';
    cave.relays[0].on = false;
    cave.pos = 4 * 7 + 1;
    expect(exitOpen(cave)).toBe(false);
    tapCell(cave, ctx(), new Rng(1), 4 * 7);
    expect(exitOpen(cave)).toBe(true);
    cave.light = 1;
    endTurn(cave, ctx(), new Rng(1));
    expect(cave.relays[0].on).toBe(false);
    expect(exitOpen(cave)).toBe(true);
  });
  it('descends only from the way down', () => {
    const cave = room([]);
    expect(descend(cave).ok).toBe(false);
    cave.pos = cave.exit;
    expect(descend(cave).ok).toBe(true);
    expect(cave.phase).toBe('won');
  });
});

describe('forecast', () => {
  it('matches what ending the turn actually does, throughout bot-played caves', () => {
    const profile = defaultProfile();
    profile.tutorialDone = true;
    let checked = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const run = newRun(profile, { explorer: 'surveyor', seed: seed * 31 });
      run.stratum = seed % 4;
      chooseOption(run, 0);
      for (let t = 0; t < 14 && run.cave && run.cave.phase === 'play'; t++) {
        const cave = run.cave;
        const c: Ctx = { apps: new Set(run.apps), explorer: run.explorer, patch: 0 };
        const f = forecast(cave, c);
        const copy = structuredClone(cave);
        endTurn(copy, c, new Rng(7));
        expect(cave.hp - copy.hp, `seed ${seed} turn ${t}`).toBe(f.damage);
        checked++;
        botTurn(run);
      }
    }
    expect(checked).toBeGreaterThan(60);
  });
});

describe('run flow', () => {
  it('plays a whole descent deterministically and survives a JSON round-trip', () => {
    const a = playRun('surveyor', 0, 1234);
    const b = playRun('surveyor', 0, 1234);
    expect(a).toEqual(b);
    expect(a.log.length).toBeGreaterThan(1);
    const profile = defaultProfile();
    profile.tutorialDone = true;
    const run = newRun(profile, { explorer: 'surveyor', seed: 99 });
    chooseOption(run, 0);
    botTurn(run);
    const copy = JSON.parse(JSON.stringify(run));
    botTurn(run);
    botTurn(copy);
    expect(copy).toEqual(JSON.parse(JSON.stringify(run)));
  });
  it('rewards, app storage and the bazaar behave', () => {
    const profile = defaultProfile();
    profile.tutorialDone = true;
    const run = newRun(profile, { explorer: 'surveyor', seed: 5 });
    chooseOption(run, 0);
    run.cave!.pos = run.cave!.exit;
    run.cave!.cells[run.cave!.exit].seen = true;
    expect(descend(run.cave!).ok).toBe(true);
    finishCave(run);
    expect(run.phase).toBe('reward');
    const n = run.kit.length;
    if (run.reward!.cards.length) { takeRewardCard(run, run.reward!.cards[0]); expect(run.kit.length).toBe(n + 1); }
    else expect(takeRewardApp(run, run.reward!.apps[0])).toBe(true);
    advance(run);
    for (const id of ['torch', 'pedometer', 'autobright', 'twofactor', 'autoreply']) installApp(run, id);
    run.apps = run.apps.slice(0, 5);
    expect(installApp(run, 'vitals')).toBe(false);
    const hp = run.maxHp;
    expect(installApp(run, 'vitals', 0)).toBe(true);
    expect(run.maxHp).toBe(hp + 3);
    expect(run.apps.length).toBe(5);
    // finding it again raises its level without needing room
    expect(installApp(run, 'vitals')).toBe(true);
    expect([run.maxHp, appLevel(run, 'vitals'), run.apps.length]).toEqual([hp + 5, 2, 5]);
    expect(installApp(run, 'vitals')).toBe(true);
    expect(installApp(run, 'vitals')).toBe(false);
    expect(appText('vitals', 3)).toContain('+8');
    installApp(run, 'torch', run.apps.indexOf('vitals'));
    expect([run.maxHp, appLevel(run, 'vitals')]).toEqual([hp, 0]);
    expect(runScore(run)).toBeGreaterThan(0);
    // bazaar
    while (run.phase !== 'shop') {
      if (run.phase === 'route') { const i = run.options.findIndex((o) => o.kind === 'bazaar'); chooseOption(run, Math.max(0, i)); }
      if (run.phase === 'cave') { run.cave!.phase = 'won'; finishCave(run); }
      if (run.phase === 'reward') advance(run);
      if (run.phase === 'event' || run.phase === 'spring') advance(run);
    }
    run.quartz = 0;
    expect(shopBuy(run, 0)).toBe(false);
    run.quartz = 500;
    const k = run.kit.length;
    expect(shopBuy(run, 0)).toBe(true);
    expect(run.kit.length).toBe(k + 1);
    expect(shopBuy(run, 0)).toBe(false);
  });
  it('the Daily has the same caves for everyone, however they play and whatever they have unlocked', () => {
    const descend = (daily: string, idle: number, unlocked: boolean) => {
      const profile = defaultProfile();
      profile.tutorialDone = true;
      if (unlocked) { profile.cards = CARD_LIST.map((c) => c.id); profile.apps = APP_LIST.map((a) => a.id); }
      const run = newRun(profile, { explorer: 'surveyor', daily, patch: 1 });
      const route: string[] = [], caves: string[] = [];
      for (let g = 0; g < 80 && run.phase !== 'victory'; g++) {
        if (run.phase === 'route') {
          route.push(JSON.stringify(run.options));
          run.hp = run.maxHp = 5000;
          chooseOption(run, 0);
          if (!run.cave) continue;
          caves.push(JSON.stringify([run.cave.cells, run.cave.mobs, run.cave.relays]));
          for (let t = 0; t < idle && run.cave.phase === 'play'; t++) runEndTurn(run);
          run.cave.phase = 'won';
          finishCave(run);
        } else if (run.phase === 'reward') {
          takeRewardCard(run, idle ? run.reward!.cards[0] ?? null : null);
          takeRewardApp(run, null);
          advance(run);
        } else leaveNode(run);
      }
      expect(run.phase).toBe('victory');
      expect(caves.length).toBe(13);
      return { route, caves };
    };
    const a = descend('2026-12-23', 0, false);
    expect(descend('2026-12-23', 3, true)).toEqual(a);
    expect(descend('2026-12-24', 0, false).route).not.toEqual(a.route);
  });

  it('reports a finished run once and unlocks things', () => {
    const profile = defaultProfile();
    const run = newRun(profile, { explorer: 'surveyor', seed: 3 });
    run.phase = 'over';
    run.stratum = 2;
    const unlocks = reportRun(profile, run);
    expect(profile.runs).toBe(1);
    expect(profile.explorers).toContain('forager');
    expect(unlocks.some((u) => u.kind === 'explorer')).toBe(true);
    expect(reportRun(profile, run)).toEqual([]);
    expect(profile.runs).toBe(1);
  });
  it('keeps what is new until it has been shown', () => {
    const { news: _n, fresh: _f, ...old } = { ...defaultProfile(), runs: 1, guide: ['grub'] }; // saved before these fields existed
    const p = migrateProfile(old);
    const run = newRun(p, { explorer: 'surveyor', seed: 5 });
    run.lore.push('a1');
    run.photos.push('grub', 'shell');
    run.fused = ['jackhammer'];
    run.phase = 'over';
    const out = reportRun(p, run);
    expect(out.map((u) => u.id)).toContain('overgrowth');
    expect(p.news).toEqual(out);
    expect(p.fresh.sort()).toEqual(['card:jackhammer', 'card:overgrowth', 'creature:shell', 'lore:a1']);
    reportRun(p, run);
    expect(p.news).toEqual(out); // once only
  });
  it('migrates old or broken profiles to defaults', () => {
    expect(migrateProfile(null).explorers).toEqual(['surveyor']);
    expect(migrateProfile({ v: 1 } as never).explorers).toEqual(['surveyor']);
    const p = migrateProfile({ v: 2, wins: 3, settings: { music: 0.1 } } as never);
    expect(p.wins).toBe(3);
    expect(p.settings.sfx).toBe(0.8);
    expect(p.history).toEqual([]); // saves from before the score list
  });
  it('keeps every finished descent, and updates a win that carries on into Endless', () => {
    const profile = defaultProfile();
    const a = newRun(profile, { explorer: 'surveyor', seed: 3 });
    a.stats.startedAt = 1; a.stats.caves = 2; a.cause = 'a Cave Spider'; a.phase = 'over';
    reportRun(profile, a);
    const b = newRun(profile, { explorer: 'surveyor', seed: 4 });
    b.stats.startedAt = 2; b.stats.caves = 13; b.stratum = 4; b.phase = 'victory';
    reportRun(profile, b);
    expect(profile.history.map((r) => r.at)).toEqual([2, 1]);
    expect(profile.history[1]).toMatchObject({ score: runScore(a), caves: 2, cause: 'a Cave Spider' });
    const won = profile.history[0].score;
    b.endless = true; b.stratum = 6; b.stats.caves = 16; b.phase = 'over';
    reportRun(profile, b);
    expect(profile.history.length).toBe(2);
    expect(profile.history[0]).toMatchObject({ won: true, caves: 16 });
    expect(profile.history[0].score).toBeGreaterThan(won);
    expect(profile.bestScore).toBe(profile.history[0].score);
    expect(profile.runs).toBe(2);
    const quit = newRun(profile, { explorer: 'surveyor', seed: 5 });
    quit.stats.startedAt = 3; quit.phase = 'over';
    reportRun(profile, quit); // abandoned before doing anything
    expect(profile.history.length).toBe(2);
  });
});

describe('families and fusion', () => {
  it('every app has its own icon art', () => {
    expect(Object.keys(APP_DRAW).sort()).toEqual(APP_LIST.map((a) => a.id).sort());
  });
  const all = ctx();
  it('the second card of a colour sets off its chain, once a turn', () => {
    const cave = room(['brace', 'brace', 'brace', 'sling', 'zap', 'thermos', 'flare']);
    cave.energy = 9;
    const names = () => cave.hand.map((c) => c.id);
    const play = (id: string, target = -1) => playCard(cave, all, new Rng(1), names().indexOf(id), target);
    cave.draw = [{ uid: 90, id: 'sling' }, { uid: 91, id: 'sling' }];
    cave.hand = ['brace', 'brace', 'brace'].map((id, i) => ({ uid: 80 + i, id }));
    play('brace');
    expect(cave.hand.length).toBe(2);
    expect(play('brace').events.some((e) => e.id === 'chain')).toBe(true);
    expect(cave.hand.length).toBe(2); // one played, one drawn
    expect(play('brace').events.some((e) => e.id === 'chain')).toBe(false);
    endTurn(cave, all, new Rng(1));
    expect(cave.chain).toEqual({});
  });
  it('Force and Signal chains count for the card that sets them off', () => {
    const cave = room(['sling', 'sling', 'zap', 'zap']);
    cave.energy = 9;
    cave.pos = cave.relays[0].cell + 1; // 3 Bars
    cave.hand = ['sling', 'sling', 'zap', 'zap'].map((id, i) => ({ uid: 80 + i, id }));
    const m = makeMob(cave, all, 'grub', cave.pos + 2, true);
    m.hp = m.maxHp = 200;
    cave.mobs = [m];
    const hit = () => { const hp = m.hp; playCard(cave, all, new Rng(1), 0, m.cell); return hp - m.hp; };
    expect([hit(), hit()]).toEqual([3, 5]);
    cave.might = 0;
    expect([hit(), hit()]).toEqual([6, 8]);
  });
  it('a card played this turn cannot be drawn again until the next', () => {
    const cave = room(['ping', 'ping']);
    cave.pos = cave.relays[0].cell + 1;
    cave.hand = [{ uid: 1, id: 'ping' }, { uid: 2, id: 'ping' }];
    cave.draw = []; cave.discard = [];
    let n = 0;
    while (cave.hand.length && n < 20) { playCard(cave, all, new Rng(1), 0); n++; }
    expect(n).toBe(2);
    endTurn(cave, all, new Rng(1));
    expect(cave.hand.length).toBe(2);
  });
  it('every card can be played, upgraded or not, and nothing goes missing', () => {
    for (const def of CARD_LIST) for (const up of [false, true]) {
      const cave = room(['brace', 'brace', 'brace']);
      cave.energy = 9;
      cave.pos = cave.relays[0].cell + 1;
      cave.hp = 10;
      cave.hand = [{ uid: 80, id: def.id, up }, { uid: 81, id: 'sling' }];
      cave.cells[cave.pos + 7].t = 'rock';
      cave.relays.push({ cell: 6, on: false });
      cave.cells[6].seen = true;
      for (const c of [cave.pos + 2, cave.pos - 7]) { const m = makeMob(cave, all, 'shell', c, true); m.poison = 3; cave.mobs.push(m); }
      const total = () => [cave.hand, cave.draw, cave.discard, cave.exhausted, cave.spent ?? []].flat().length;
      const before = total();
      const targets = CARDS[def.id].target === 'none' ? [-1] : validTargets(cave, all, cave.hand[0]);
      expect(targets.length, def.id).toBeGreaterThan(0);
      expect(playCard(cave, all, new Rng(1), 0, targets[0]).ok, def.id).toBe(true);
      expect(total(), def.id).toBe(before);
      expect(new Set(cave.mobs.map((m) => m.cell)).size, def.id).toBe(cave.mobs.length);
      expect(cave.mobs.some((m) => m.cell === cave.pos), def.id).toBe(false);
      forecast(cave, all);
      endTurn(cave, all, new Rng(1));
    }
  });
  it('two cards become one, at the Bazaar once a visit and at a spring instead of resting', () => {
    const profile = defaultProfile();
    profile.tutorialDone = true;
    const run = newRun(profile, { explorer: 'surveyor', seed: 5 });
    expect(run.poolCards.some((id) => CARDS[id].from)).toBe(false);
    run.kit = ['brace', 'flare', 'pickaxe', 'rebar', 'brace'].map((id, i) => ({ uid: 100 + i, id, up: id === 'rebar' || undefined }));
    expect(partnerHeld('rebar', run.kit)).toBe('pickaxe');
    expect(partnerHeld('zap', run.kit)).toBeUndefined();
    expect(fusionsIn(run)).toEqual([{ into: 'jackhammer', up: true }, { into: 'blindguard', up: false }]);
    run.phase = 'shop';
    run.shop = { items: [], rerollCost: 5, removeCost: 20, upgradeCost: 25, mealCost: 12, fuseCost: 20 };
    run.quartz = 19;
    expect(shopFuse(run, 'jackhammer')).toBe(false);
    run.quartz = 100;
    expect(shopFuse(run, 'laser')).toBe(false);
    expect(shopFuse(run, 'jackhammer')).toBe(true);
    expect(run.quartz).toBe(80);
    expect(run.kit.map((c) => c.id).sort()).toEqual(['brace', 'brace', 'flare', 'jackhammer']);
    expect(run.kit.find((c) => c.id === 'jackhammer')!.up).toBe(true);
    expect(shopFuse(run, 'blindguard')).toBe(false); // one a visit
    run.phase = 'spring'; run.springDone = false;
    expect(springFuse(run, 'blindguard')).toBe(true);
    expect(run.springDone).toBe(true);
    run.phase = 'over';
    reportRun(profile, run);
    expect(profile.fusions.sort()).toEqual(['blindguard', 'jackhammer']);
  });
});

describe('the newer creatures', () => {
  const put = (cave: CaveState, id: string, cell: number, awake = true) => { const m = makeMob(cave, ctx(), id, cell, awake); cave.mobs.push(m); return m; };
  const at = (x: number, y: number) => y * 7 + x;
  const arena = () => { const cave = room([]); Object.assign(cave, { hat: false, pos: at(3, 6), light: 8, purse: 20 }); return cave; };
  const end = (cave: CaveState) => endTurn(cave, ctx(), new Rng(1));
  const strike = (cave: CaveState, id: string, cell: number) => { cave.hand = [{ uid: 1, id }]; cave.energy = 9; expect(playCard(cave, ctx(), new Rng(1), 0, cell).ok).toBe(true); };

  it('a Pocket Newt takes Quartz and no HP, runs, and gives it back when caught', () => {
    const cave = arena(), m = put(cave, 'newt', at(3, 4));
    expect(forecast(cave, ctx()).mobs.get(m.uid)).toMatchObject({ note: 'steal', n: 6, dmg: 0 });
    end(cave);
    expect([cave.hp, cave.found, m.bag]).toEqual([20, -6, 6]);
    const near = manhattan(cave, m.cell, cave.pos);
    end(cave);
    expect(manhattan(cave, m.cell, cave.pos)).toBeGreaterThan(near);
    m.hp = 1; cave.pos = m.cell + (m.cell % 7 > 1 ? -1 : 1);
    strike(cave, 'pickaxe', m.cell);
    expect(cave.found).toBe(CREATURES.newt.loot);
    const poor = arena(); poor.purse = 3; put(poor, 'newt', at(3, 5)); end(poor);
    expect(poor.found).toBe(-3); // never more than you have
  });
  it('what was stolen comes off your Quartz, and never below nothing', () => {
    const run = newRun({ ...defaultProfile(), tutorialDone: true }, { explorer: 'surveyor', seed: 4 });
    run.quartz = 6;
    chooseOption(run, 0);
    expect(run.cave!.purse).toBe(6);
    run.pending!.bonusQuartz = 0; run.cave!.light = 0; run.cave!.found = -6; run.cave!.phase = 'won';
    finishCave(run);
    expect(run.quartz).toBe(8); // the 8 for charting it
    expect(run.reward!.breakdown).toContainEqual(['Stolen', -6]);
  });
  it('a Ringtone Bat gives one turn of warning, then wakes everything', () => {
    const cave = arena(); put(cave, 'ringtone', at(1, 1)); const g = put(cave, 'grub', at(5, 1), false);
    expect(forecast(cave, ctx()).mobs.values().next().value!.note).toBe('aim');
    end(cave);
    expect(g.awake).toBe(false);
    expect(forecast(cave, ctx()).mobs.values().next().value!.note).toBe('ring');
    const home = g.cell;
    end(cave);
    expect([g.awake, g.cell]).toEqual([true, home]);
  });
  it('a Parasol shelters those within 2 cells, but not itself and not from Poison', () => {
    const cave = arena(), m = put(cave, 'grub', at(3, 5)), p = put(cave, 'parasol', at(3, 3));
    m.hp = p.hp = 30;
    strike(cave, 'pickaxe', m.cell);
    const soaked = 30 - m.hp;
    p.cell = at(1, 1); m.hp = 30; cave.chain = {};
    strike(cave, 'pickaxe', m.cell);
    expect(30 - m.hp).toBe(soaked + 3);
  });
  it('a Gasbag bursts on whatever is beside it, and one burst can set off the next', () => {
    const cave = arena(), a = put(cave, 'gasbag', at(3, 5)), b = put(cave, 'gasbag', at(3, 4)), g = put(cave, 'grub', at(3, 3));
    a.hp = b.hp = 1; g.hp = 20;
    strike(cave, 'pickaxe', a.cell);
    expect(cave.mobs).toEqual([g]);
    expect([cave.hp, g.hp]).toEqual([15, 15]);
    const last = arena(), m = put(last, 'gasbag', at(3, 5)); m.hp = 1; last.hp = 5;
    strike(last, 'pickaxe', m.cell);
    expect(last.phase).toBe('dead');
  });
  it('clearing the floor with a burst opens exactly one way down', () => {
    const cave = arena(), a = put(cave, 'gasbag', at(3, 4)), b = put(cave, 'gasbag', at(3, 3)); a.hp = b.hp = 1;
    cave.hand = [{ uid: 1, id: 'sling' }]; cave.energy = 9;
    const r = playCard(cave, ctx(), new Rng(1), 0, a.cell);
    expect(r.events.filter((e) => e.t === 'cleared').length).toBe(1);
    expect(cave.hole).toBe(b.cell);
  });
  it('a Magma Custard splits under a big hit and keeps its HP between the halves', () => {
    const cave = arena(), m = put(cave, 'custard', at(3, 5)); m.hp = 30;
    hitMob(cave, ctx(), m, 7, [], false);
    expect(cave.mobs.length).toBe(1);
    hitMob(cave, ctx(), m, 8, [], false);
    expect(cave.mobs.map((x) => [x.id, x.hp])).toEqual([['dollop', 8], ['dollop', 7]]);
    expect(new Set(cave.mobs.map((x) => x.uid)).size).toBe(2);
    hitMob(cave, ctx(), cave.mobs[0], 7, [], false);
    expect(cave.mobs.length).toBe(2);
  });
  it('a Snuffer takes Light, and bites only in the dark', () => {
    const cave = arena(); put(cave, 'snuffer', at(3, 5));
    expect(forecast(cave, ctx())).toMatchObject({ damage: 0, light: 5 });
    end(cave);
    expect([cave.hp, cave.light]).toEqual([20, 5]);
    cave.light = 0;
    const f = forecast(cave, ctx());
    expect(f.damage - f.dark).toBe(CREATURES.snuffer.atk);
  });
  it('every creature has a picture, a note and a region, or is made by another', () => {
    for (const c of Object.values(CREATURES)) { expect(MOB_DRAW[c.id], c.id).toBeTruthy(); expect(c.note.length, c.id).toBeGreaterThan(10); }
    const loose = Object.values(CREATURES).filter((c) => !c.boss && !c.w.some((x) => x > 0)).map((c) => c.id);
    expect(loose).toEqual(['sporeling', 'dollop']);
  });
});

describe('the second wardens', () => {
  /** A room with a warden in it, and you a few cells below. */
  const arena = (id: string, at: number, pos = 6 * 7 + 3, kit: string[] = []) => {
    const cave = room(kit);
    Object.assign(cave, { boss: id, hat: false, pos, light: 14 });
    cave.mobs.push(makeMob(cave, ctx(), id, at, true));
    return cave;
  };
  const end = (cave: CaveState) => { const want = forecast(cave, ctx()).damage, hp = cave.hp; endTurn(cave, ctx(), new Rng(1)); expect(hp - cave.hp).toBe(want); return want; };

  it('are met about as often as the first, and the Daily has the same for everyone', () => {
    const met: Record<string, number> = {};
    for (let seed = 1; seed <= 400; seed++) {
      const run = newRun({ ...defaultProfile(), tutorialDone: true }, { explorer: 'surveyor', seed });
      for (let s = 0; s < CORE; s++) { run.stratum = s; const b = bossOf(run); met[b] = (met[b] ?? 0) + 1; run.stratum = CORE + 1 + s; expect(bossOf(run)).not.toBe(b); }
      run.stratum = CORE;
      expect(bossOf(run)).toBe('root');
    }
    expect(Object.keys(met).length).toBe(8);
    for (const [id, n] of Object.entries(met)) expect(n, id).toBeGreaterThan(150);
    const daily = (explorer: string) => { const run = newRun(defaultProfile(), { explorer, daily: '2027-01-05' }); return [0, 1, 2, 3].map((s) => { run.stratum = s; return bossOf(run); }); };
    expect(daily('surveyor')).toEqual(daily('cantor'));
  });
  it('a descent saved at a warden door before there were two still opens on the first', () => {
    const run = newRun({ ...defaultProfile(), tutorialDone: true }, { explorer: 'surveyor', seed: 3 });
    Object.assign(run, { step: 4, phase: 'route', options: [{ kind: 'cave', name: 'The Hoarder', seed: 9, bonusQuartz: 0, rewardTier: 'rare', rewardKind: 'app' }] });
    chooseOption(run, 0);
    expect(run.cave!.boss).toBe('hoarder');
  });
  it('the Drill Sergeant shows its lane, hits for 8 in it, and dazes itself when you step out', () => {
    const cave = arena('sergeant', 1 * 7 + 3);
    expect(end(cave)).toBe(0);
    expect(aimedCells(cave)).toContain(cave.pos);
    const stay = structuredClone(cave);
    expect(end(stay)).toBe(8);
    expect(stay.mobs[0].cell).toBe(5 * 7 + 3);
    cave.pos -= 1;
    expect(end(cave)).toBe(0);
    const s = cave.mobs[0];
    expect(s.cell).toBe(7 * 7 + 3);
    expect(s.stun).toBe(1);
    expect(cave.cells[8 * 7 + 3].t).toBe('floor'); // straight through the wall
    expect(aimedCells(cave)).toEqual([]);
    expect(end(cave)).toBe(0); // dazed
    expect(end(cave)).toBeGreaterThanOrEqual(0);
  });
  it('the Quorum needs two to bite, falls only when all have, and the last elects another', () => {
    const cave = arena('quorum', 5 * 7 + 3);
    const [a] = cave.mobs;
    const b = makeMob(cave, ctx(), 'quorum', 1 * 7 + 1, true);
    cave.mobs.push(b);
    expect(forecast(cave, ctx()).mobs.get(a.uid)?.dmg ?? 0).toBe(0); // too far from its colleague
    b.cell = 5 * 7 + 2;
    expect(forecast(cave, ctx()).damage).toBe(8);
    cave.mobs = [a];
    expect(end(cave)).toBe(0);
    expect(cave.mobs.length).toBe(1);
    expect(end(cave)).toBe(0);
    expect(cave.mobs.length).toBe(2);
    cave.hand = [{ uid: 1, id: 'jackhammer' }]; cave.energy = 9; a.hp = 1;
    expect(playCard(cave, ctx(), new Rng(1), 0, a.cell).ok).toBe(true);
    expect(cave.phase).toBe('play');
    cave.mobs[0].hp = 1; cave.mobs[0].cell = a.cell; cave.hand = [{ uid: 1, id: 'jackhammer' }];
    expect(playCard(cave, ctx(), new Rng(1), 0, a.cell).ok).toBe(true);
    expect(cave.phase).toBe('won');
  });
  it('the Boiler bursts around itself unless it is hit hard enough first', () => {
    const cave = arena('boiler', 5 * 7 + 3);
    cave.mobs[0].cd = 2;
    expect(end(cave)).toBe(0);
    expect(aimedCells(cave)).toContain(cave.pos);
    const near = structuredClone(cave), hit = structuredClone(cave), away = structuredClone(cave);
    expect(end(near)).toBe(9);
    hit.mobs[0].hp -= 10;
    expect(aimedCells(hit)).toEqual([]);
    expect(end(hit)).toBe(0);
    away.pos = 7 * 7 + 4;
    expect(aimedCells(away)).not.toContain(away.pos);
    expect(end(away)).toBe(0);
  });
  it('the Echo repeats every card after the first', () => {
    for (const n of [0, 1, 2, 4]) {
      const cave = arena('echo', 4 * 7 + 3, 6 * 7 + 3, []);
      cave.hand = Array.from({ length: n }, (_, i) => ({ uid: i + 1, id: 'lantern' })); cave.energy = 9;
      for (let k = 0; k < n; k++) expect(playCard(cave, ctx(), new Rng(1), 0).ok).toBe(true);
      expect(end(cave), `${n} cards`).toBe(Math.max(0, n - 1) * 2);
      expect(cave.played).toBe(0);
    }
  });
});

describe('walking on across quiet turns', () => {
  it('the Bloom stands in the open, and no single gap leads to it', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const g = generateCave({ stratum: 1, seed: seed * 7919, boss: 'bloom' });
      const at = g.mobs.find((m) => m.id === 'bloom')!.cell;
      const open = (i: number) => g.cells[i].t === 'floor' && !g.relays.some((r) => r.cell === i);
      for (const d of [-8, -7, -6, -1, 1, 6, 7, 8]) expect(open(at + d)).toBe(true);
      expect(manhattan(g, at, g.start)).toBeGreaterThan(3); // out of its reach when you climb in
      for (let gap = 0; gap < g.cells.length; gap++) {
        if (gap === at || gap === g.start || !open(gap)) continue;
        const seen = new Set([g.start]);
        for (const u of seen) for (const v of neighbors4(g, u)) if (v !== gap && open(v)) seen.add(v);
        expect(seen.has(at)).toBe(true);
      }
    }
  });
  it('the Bloom cannot lash you through rock', () => {
    const cave = room([]);
    cave.hat = false; // or Dana would shrug the lash off
    cave.pos = 4 * cave.w + 1;
    cave.mobs.push(makeMob(cave, ctx(), 'bloom', cave.pos + 3, true));
    expect(forecast(cave, ctx()).damage).toBe(3);
    cave.cells[cave.pos + 1].t = 'rock';
    expect(forecast(cave, ctx()).damage).toBe(0);
  });
  it('a long walk plans around a vent it would have to rest on', () => {
    const cave = room([]);
    // a corridor along one row, with a vent exactly where the first turn would end
    cave.cells.forEach((c, k) => { c.seen = true; c.t = Math.floor(k / cave.w) === 4 ? 'floor' : 'rock'; });
    const row = 4 * cave.w;
    Object.assign(cave, { pos: row, steps: 3, maxSteps: 3, light: 9 });
    cave.cells[row + 3].t = 'vent';
    // six cells is two full turns, but stopping one short of the vent makes it three
    expect(travelMap(cave, ctx()).get(row + 5)).toBe(1);
    expect(travelMap(cave, ctx()).get(row + 6)).toBe(2);
    expect(travelLeg(cave, row + 6)).toBe(row + 2);
  });
  it('offers far cells with their price in Light, and arrives in exactly that many turns', () => {
    const cave = room(['brace']);
    const far = 1 * 7 + 3; // six cells up, three Steps a turn
    expect(tapActions(cave, ctx()).has(far)).toBe(false);
    expect(travelMap(cave, ctx()).get(far)).toBe(1);
    const light = cave.light, hp = cave.hp;
    for (let k = 0; k < 10 && cave.pos !== far; k++) {
      const leg = travelLeg(cave, far);
      if (leg !== cave.pos) expect(tapCell(cave, ctx(), new Rng(1), leg).ok).toBe(true);
      else { expect(quietTurn(cave, ctx())).toBe(true); endTurn(cave, ctx(), new Rng(1)); }
    }
    expect(cave.pos).toBe(far);
    expect(cave.light).toBe(light - 1);
    expect(cave.hp).toBe(hp);
  });
  it('is off as soon as anything is awake, and never walks the lamp out', () => {
    const cave = room(['brace']);
    cave.light = 1;
    expect(travelMap(cave, ctx()).size).toBe(0);
    cave.light = 10;
    expect(travelMap(cave, ctx()).size).toBeGreaterThan(0);
    cave.mobs.push(makeMob(cave, ctx(), 'grub', 1 * 7 + 1, true));
    expect(travelMap(cave, ctx()).size).toBe(0);
    expect(quietTurn(cave, ctx())).toBe(false);
  });
  it('does not stop on a steam vent on the way past', () => {
    const cave = room(['brace']);
    for (let x = 1; x < 6; x++) if (x !== 3) cave.cells[4 * 7 + x].t = 'rock';
    cave.cells[4 * 7 + 3].t = 'vent'; // the third Step of the only way north
    const leg = travelLeg(cave, 1 * 7 + 3);
    expect(leg).toBe(5 * 7 + 3);
  });
  it('knows when only End Turn is left', () => {
    const cave = room(['brace']);
    expect(nothingLeft(cave, ctx())).toBe(false);
    cave.steps = 0;
    expect(nothingLeft(cave, ctx())).toBe(false); // Brace is still playable
    cave.energy = 0;
    expect(nothingLeft(cave, ctx())).toBe(true);
    cave.pos = cave.exit;
    expect(nothingLeft(cave, ctx())).toBe(false); // Descend is
  });
});

describe('bot', () => {
  it('names one legal action at a time without touching the run, until the cave ends', () => {
    const profile = defaultProfile();
    profile.tutorialDone = true;
    for (const seed of [11, 12, 13]) {
      const run = newRun(profile, { explorer: 'surveyor', seed });
      chooseOption(run, 0);
      let n = 0;
      while (run.cave!.phase === 'play' && n++ < 400) {
        const before = JSON.stringify(run);
        const a = nextAction(run);
        expect(JSON.stringify(run)).toBe(before);
        expect(a).not.toBeNull();
        const res = a!.kind === 'tap' ? runTap(run, a!.cell) : a!.kind === 'play' ? runPlay(run, a!.i, a!.target) : a!.kind === 'end' ? runEndTurn(run) : runDescend(run);
        expect(res.ok).toBe(true);
      }
      expect(run.cave!.phase).not.toBe('play');
    }
  });

  it('opens a sealed shaft instead of waiting in the dark (regression)', () => {
    const profile = defaultProfile();
    profile.tutorialDone = true;
    const run = newRun(profile, { explorer: 'surveyor', seed: 2087317128 });
    chooseOption(run, 0);
    const cave = run.cave!;
    expect(cave.quirk).toBe('gate');
    cave.hp = cave.maxHp = 300;
    for (let t = 0; t < 60 && cave.phase === 'play'; t++) botTurn(run);
    expect(cave.phase).toBe('won');
  });
});

describe('Hard Hat', () => {
  const start = (explorer: string, quirk?: string) => createCave({ name: 'x', stratum: 0, depth: 0, quirk, gen: generateCave({ stratum: 0, seed: 4 }), kit: [], hp: 20, maxHp: 20 } as never, new Rng(1), ctx([], explorer));
  const bitten = (block = 0) => {
    const cave = room([]);
    cave.hat = true;
    cave.block = block;
    cave.mobs.push(makeMob(cave, ctx(), 'grub', cave.pos + 1, true));
    return cave;
  };

  it('is new in every cave, and only Dana has one', () => {
    expect(start('surveyor').hat).toBe(true);
    expect(start('forager').hat).toBeUndefined();
  });
  it('takes the first hit whole, says so beforehand, and not the second', () => {
    const cave = bitten();
    expect(forecast(cave, ctx()).damage).toBe(0);
    expect(cave.hat).toBe(true);
    const res = endTurn(cave, ctx(), new Rng(1));
    expect(res.events.some((e) => e.t === 'hat')).toBe(true);
    expect([cave.hp, cave.hat]).toEqual([20, false]);
    const next = forecast(cave, ctx()).damage;
    expect(next).toBeGreaterThan(0);
    endTurn(cave, ctx(), new Rng(1));
    expect(cave.hp).toBe(20 - next);
  });
  it('is not spent on a hit that Block stops, nor on the dark', () => {
    const cave = bitten(99);
    endTurn(cave, ctx(), new Rng(1));
    expect([cave.hp, cave.hat]).toEqual([20, true]);
    const dark = room([]);
    dark.hat = true;
    dark.darkTurns = 9;
    endTurn(dark, ctx(), new Rng(1));
    expect(dark.hp).toBeLessThan(20);
    expect(dark.hat).toBe(true);
  });
  it('the bot leaves a dark cave rather than chase an ambusher it cannot reach', () => {
    // two long walks in this cave wake a lurker behind a wall just as the lamp dies
    const run = newRun({ ...defaultProfile(), tutorialDone: true }, { explorer: 'surveyor', seed: 538472595 });
    chooseOption(run, 0);
    const cave = run.cave!, c = ctx();
    cave.hp = cave.maxHp = 900;
    let walks = 0;
    for (let k = 0; k < 400 && cave.phase === 'play' && cave.turn < 25; k++) {
      const a = nextAction(run)!;
      const far = a.kind === 'end' && walks < 2 ? [...travelMap(cave, c).keys()].pop() : undefined;
      if (far !== undefined) {
        walks++;
        while (cave.phase === 'play' && cave.pos !== far && !cave.mobs.some((m) => m.awake)) {
          const leg = travelLeg(cave, far);
          if (leg < 0) break;
          if (leg !== cave.pos) runTap(run, leg);
          else runEndTurn(run);
        }
      } else if (a.kind === 'end') runEndTurn(run);
      else if (a.kind === 'tap') runTap(run, a.cell);
      else if (a.kind === 'play') runPlay(run, a.i, a.target);
      else runDescend(run);
    }
    expect(cave.phase).toBe('won');
  });
  it('a normal cave starts with 8 Light', () => {
    expect(start('surveyor').light).toBe(8);
    expect(start('surveyor', 'dark').light).toBe(5);
  });
});

describe('doors and encounters', () => {
  const meet = (id: string, seed = 5) => {
    const run = newRun(defaultProfile(), { seed, explorer: 'surveyor' });
    Object.assign(run, { phase: 'event', event: { id }, quartz: 60, hp: 14 });
    return run;
  };

  it('every twist, stop, region and warden has its sign and note', () => {
    for (const q of Object.keys(QUIRKS)) expect(TWIST[q] && NOTE[q], q).toBeTruthy();
    for (const k of ['bazaar', 'spring', 'event']) expect(NOTE[k], k).toBeTruthy();
    for (const st of STRATA) {
      if (st.id !== 'core') for (const b of st.bosses) expect(NOTE[st.id] && NOTE[b], b).toBeTruthy();
      expect(st.line.length, st.id).toBeGreaterThan(10);
      expect(regionSVG(st)).not.toMatch(/undefined|NaN/);
    }
    expect(NOTE.root).toBeTruthy();
  });

  it('every encounter is drawn, in both moods, and keeps its words short', () => {
    for (const e of EVENTS) {
      expect(hasScene(e.id), e.id).toBe(true);
      for (const done of [false, true]) expect(encounterSVG(e.id, STRATA[0], done), e.id).not.toMatch(/undefined|NaN/);
      expect(e.say.join(' ').length, e.id).toBeLessThan(90);
    }
  });

  it('a choice does what its icons say', () => {
    for (const e of EVENTS) e.choices.forEach((c, i) => {
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const run = meet(e.id, seed);
        const where = `${e.id}/${c.label}`;
        if (!eventChoiceAvailable(run, i)) continue;
        const was = { q: run.quartz, hp: run.hp, max: run.maxHp, kit: run.kit.length };
        expect(resolveEvent(run, i), where).toBeTruthy();
        expect(run.event!.resolved, where).toBeTruthy();
        const g = run.event!.got ?? {};
        expect(g.quartz ?? 0, where).toBe(run.quartz - was.q);
        // the HP that comes with a higher maximum is reported as the maximum
        expect(g.hp ?? 0, where).toBe(run.hp - was.hp - Math.max(0, run.maxHp - was.max));
        expect(g.max ?? 0, where).toBe(run.maxHp - was.max);
        if (c.fx.some((f) => f.k === 'maybe')) continue;
        const sum = (k: string) => c.fx.reduce((n, f) => n + (f.k === k && 'n' in f ? f.n : 0), 0);
        expect(run.quartz - was.q, where).toBe(sum('quartz'));
        expect(run.maxHp - was.max, where).toBe(sum('max'));
        if (sum('max') >= 0 && !sum('max')) expect(run.hp - was.hp, where).toBe(Math.min(sum('hp'), was.max - was.hp));
        expect(!!g.up, where).toBe(c.fx.some((f) => f.k === 'up'));
        expect(!!g.lost, where).toBe(c.fx.some((f) => f.k === 'lose'));
        expect(!!g.card, where).toBe(c.fx.some((f) => f.k === 'card'));
        expect(!!g.app, where).toBe(c.fx.some((f) => f.k === 'app'));
      }
    });
  });

  it('a choice that costs quartz cannot be taken without it', () => {
    for (const e of EVENTS) e.choices.forEach((c, i) => {
      const cost = c.fx.reduce((n, f) => n + (f.k === 'quartz' && f.n < 0 ? -f.n : 0), 0);
      if (!cost) return;
      const run = meet(e.id);
      run.quartz = cost - 1;
      expect(eventChoiceAvailable(run, i), `${e.id}/${c.label}`).toBe(false);
      run.quartz = cost;
      expect(eventChoiceAvailable(run, i), `${e.id}/${c.label}`).toBe(true);
    });
  });
});
