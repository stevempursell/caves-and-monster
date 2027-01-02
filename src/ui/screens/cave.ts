import type { App, Screen } from '../app';
import type { CardInst } from '../../core/types';
import { BoardView } from '../../render/board';
import { famURL, iconURL } from '../../render/icons';
import { CARDS, FAMILIES, cardCost, cardText, cardV } from '../../core/content/cards';
import { CREATURES } from '../../core/content/creatures';
import { QUIRKS, STRATA } from '../../core/content/strata';
import { EXPLORER_BY_ID } from '../../core/content/explorers';
import { LORE_BY_ID } from '../../core/content/lore';
import { Rng } from '../../core/rng';
import { computeSignal } from '../../core/signal';
import {
  aimedCells, cardBlocked, chainReady, darkBite, darkRings, deployAt, exitOpen, forecast, inDark, mobAt, needsTarget, nothingLeft, playerBars, previewPlay, quietTurn, relayAt, tapActions,
  travelLeg, travelMap, validTargets, wayDown,
  type CaveEvent,
} from '../../core/cave';
import { CORE, ctxOf, finishCave, runDescend, runEndTurn, runPlay, runTap, type RunActResult } from '../../core/run';
import { audio } from '../../audio/audio';
import { haptic } from '../../platform/platform';
import { h, btn, clear, toast, modal, notice, sleep, confirmModal, untilTap } from '../dom';
import { Q, appStrip, costPips, famStyle, hpPill, kitModal, mobInfo, pauseMenu, showCard } from '../common';

interface Hint {
  id: string;
  when: (s: CaveScreen) => boolean;
  text: string | ((s: CaveScreen) => string);
  /** shown once per player, tutorial or not */
  tip?: string;
  /** cells to ring on the board */
  mark?: (s: CaveScreen) => number[];
  /** the hint closes by itself once this is true */
  done?: (s: CaveScreen) => boolean;
}

/** What a warden is up to: while it lines up its big move, and when that comes next. */
const AIM: Record<string, [string, string]> = {
  auditor: ['Taking aim down its row and column.', 'About to fire down its row and column.'],
  sergeant: ['Lining up on you.', 'About to charge the red line.'],
  ringtone: ['Drawing breath. It rings on the turn after.', ''],
  boiler: ['Starting to build steam.', 'About to burst. Get clear, or hit it for 10 this turn.'],
};

const HINTS: Hint[] = [
  {
    id: 'move', when: () => true,
    text: 'You fell a long way. Your lamp shows the cave around you. Tap a glowing dot to walk there. Each cell costs a Step, and you get 3 every turn. While nothing is awake you can tap a farther cell and keep walking: its number is the Light that costs.',
    done: (s) => s.cave.stepsTaken > 0,
  },
  {
    id: 'cards', when: (s) => s.cave.stepsTaken > 0,
    text: 'The cards below are your Kit. You draw 5 each turn and have 3 Energy to spend on them. Tap a card twice to use it, or drag it onto the cave. End Turn brings Steps and Energy back, and your lamp burns down by 1. With Auto end ticked, the turn ends by itself when you have nothing left to do.',
  },
  {
    id: 'chain', tip: 'ring', when: (s) => !!s.ringed(),
    text: (s) => {
      const f = FAMILIES[CARDS[s.ringed()!.id].fam];
      return `See the glowing ring on ${CARDS[s.ringed()!.id].name}? It is the same colour as the card you just played. The second card of a colour each turn sets off a bonus. For ${f.name}: ${f.chain}.`;
    },
    done: (s) => !s.ringed(),
  },
  {
    id: 'relay', when: (s) => s.cave.relays.some((r) => !r.on && s.cave.cells[r.cell].seen),
    text: 'That box in the wall is a relay. Somebody built it. Stand next to it and tap it to switch it on.',
    mark: (s) => s.cave.relays.filter((r) => !r.on).map((r) => r.cell),
    done: (s) => s.cave.relays.some((r) => r.on),
  },
  {
    id: 'bars', when: (s) => s.cave.relays.some((r) => r.on),
    text: 'The cave fills with signal. The Bars meter up top shows how strong it is where you stand. Blue Tech cards such as Zap multiply by your Bars, and do nothing at 0.',
  },
  {
    id: 'mob', when: (s) => s.cave.mobs.some((m) => m.awake),
    text: 'Something woke up. The badge over a creature shows what it will do after your turn; a number is damage. Red cells cost you HP if you stop there. Brace blocks a hit. Pickaxe, Sling and Zap hit back.',
    mark: (s) => s.cave.mobs.filter((m) => m.awake).map((m) => m.cell),
  },
  {
    id: 'hat', tip: 'hat', when: (s) => s.cave.hat === false,
    text: 'Your Hard Hat took that hit, so it cost you no HP. It is cracked now, and the next hit will hurt. You get a new one in every cave.',
  },
  {
    id: 'exit', when: (s) => s.cave.exit >= 0 && s.cave.cells[s.cave.exit].seen,
    text: 'That is the way down. Stand on it and tap Descend. Or look around first: caches and data packets are worth Quartz, and HP does not come back between caves.',
    mark: (s) => [s.cave.exit],
    done: (s) => s.cave.pos === s.cave.exit,
  },
  {
    id: 'cleared', tip: 'cleared', when: (s) => s.cave.hole !== undefined,
    text: (s) => `Floor cleared, but ${s.cave.light > 0 ? 'the light is going out' : 'the dark is closing in'}. The ground gave way where the last creature fell: leave through there or by the usual way down.`,
    mark: (s) => [s.cave.hole!],
    done: (s) => wayDown(s.cave),
  },
  {
    id: 'dark', tip: 'dark', when: (s) => s.cave.darkTurns > 0,
    text: 'Your lamp is out. Now the dark closes in from the edges, one ring every turn. Walking into a dark square costs 1 HP, and so does ending your turn in one. Relays go off when it reaches them. Lit squares are safe.',
  },
  {
    id: 'light', when: (s) => s.cave.light <= 3,
    text: 'Your lamp is nearly out. At 0 Light the dark starts closing in from the edges of the cave, and it hurts to be in it.',
  },
];

export class CaveScreen implements Screen {
  app: App;
  el!: HTMLElement;
  board!: BoardView;
  sel = -1;
  busy = false;
  ended = false;
  /** left the screen: any walk or animation still in flight must not touch the run */
  gone = false;
  walking = false;
  stopWalk = false;
  shownHp = 0;
  info!: HTMLElement;
  handEl!: HTMLElement;
  ctrlEl!: HTMLElement;
  topEl!: HTMLElement;
  statEl!: HTMLElement;
  hintEl: HTMLElement | null = null;
  hint: Hint | null = null;
  /** the card that names the cave is still up */
  reading = false;
  ro: ResizeObserver | null = null;
  drag: { idx: number; ghost: HTMLElement } | null = null;

  constructor(app: App) {
    this.app = app;
  }

  get run() {
    return this.app.run!;
  }
  get cave() {
    return this.run.cave!;
  }
  get ctx() {
    return ctxOf(this.run);
  }
  get speed() {
    return this.app.profile.settings.fast ? 0.4 : 1;
  }

  mount(root: HTMLElement) {
    this.el = h('div', { class: 'cave-screen' });
    root.appendChild(this.el);
    this.topEl = h('div', { class: 'cave-top' });
    this.statEl = h('div', { class: 'status' });
    const boardWrap = h('div', { class: 'board-wrap' });
    this.info = h('div', { class: 'info' });
    this.handEl = h('div', { class: 'hand' });
    this.ctrlEl = h('div', { class: 'controls' });
    boardWrap.appendChild(appStrip(this.run));
    this.el.append(this.topEl, this.statEl, boardWrap, this.info, this.handEl, this.ctrlEl);
    this.board = new BoardView(boardWrap);
    this.board.reduceMotion = this.app.profile.settings.reduceMotion;
    this.board.explorerColor = EXPLORER_BY_ID[this.run.explorer]?.color ?? '#ffc35a';
    this.board.setCave(this.cave, this.ctx);
    this.board.onTap = (cell) => this.tapCell(cell);
    this.ro = new ResizeObserver(() => {
      const r = boardWrap.getBoundingClientRect();
      this.board.resize(r.width, r.height);
    });
    this.ro.observe(boardWrap);
    this.board.start();
    this.shownHp = this.cave.hp;
    audio.intensity = this.cave.boss ? 0.7 : 0.2;
    this.renderAll();
    if (this.cave.phase !== 'play') {
      this.finish();
      return;
    }
    if (this.cave.turn <= 1 && this.cave.stepsTaken === 0) this.intro();
    this.checkHints();
  }

  unmount() {
    this.gone = true;
    this.board.stop();
    this.ro?.disconnect();
    this.endDrag();
  }

  resume() {
    this.board.refresh();
  }

  private intro() {
    const cave = this.cave;
    const boss = cave.boss ? CREATURES[cave.boss] : null;
    const q = cave.quirk ? QUIRKS[cave.quirk] : null;
    const card = h('div', { class: `cave-intro ${boss ? 'boss' : ''}` },
      boss ? h('div', { class: 'outage' }, 'WARDEN') : h('div', { class: 'kicker' }, STRATA[Math.min(cave.stratum, CORE)].name),
      h('h2', null, cave.name),
      boss ? h('p', null, boss.text) : q ? h('p', null, h('b', null, q.name), ': ', q.text) : null,
      h('div', { class: 'need' }, boss ? 'Get past it.' : 'Find the way down.', ' Light ', h('b', null, cave.light)),
    );
    audio.sfx(boss ? 'fail' : 'whoosh');
    this.reading = true;
    void untilTap(this.el, card, 'Tap to start').then(() => {
      this.reading = false;
      if (!this.gone) this.checkHints();
    });
  }

  // ---------------- rendering ----------------
  renderAll() {
    this.updateBoard();
    this.renderTop();
    this.renderStatus();
    this.renderHand();
    this.renderControls();
    this.renderInfo();
  }

  /** Recompute everything the board overlays: signal, moves, danger, intents, targets. */
  updateBoard() {
    const cave = this.cave, ctx = this.ctx, b = this.board;
    b.refresh(ctx);
    b.valid.clear();
    b.moves.clear();
    b.travel.clear();
    b.danger.clear();
    b.aimed = aimedCells(cave);
    b.forecast = null;
    if (cave.phase !== 'play' || this.busy) return;
    b.forecast = forecast(cave, ctx);
    const card = this.sel >= 0 ? cave.hand[this.sel] : null;
    if (card && needsTarget(card.id) && !cardBlocked(cave, ctx, card)) {
      for (const c of validTargets(cave, ctx, card)) b.valid.add(c);
      return;
    }
    b.moves = tapActions(cave, ctx);
    b.travel = travelMap(cave, ctx);
    for (const [cell, a] of b.moves) {
      if (a.kind !== 'move') continue;
      const f = forecast(cave, ctx, cell);
      const n = Math.max(0, f.damage) + a.hurt;
      if (n > 0) b.danger.set(cell, { n, dark: f.dark + a.hurt });
    }
  }

  renderTop() {
    const cave = this.cave;
    const boss = cave.mobs.filter((m) => m.id === cave.boss);
    const q = cave.quirk ? QUIRKS[cave.quirk] : null;
    clear(this.topEl);
    this.topEl.append(
      h('button', { class: 'icon-btn', 'aria-label': 'Menu', onTap: () => pauseMenu(this.app) }, h('span', { class: 'burger' })),
      h('div', { class: 'cave-title' },
        h('b', null, cave.name),
        cave.boss ? h('small', { class: 'bad' }, CREATURES[cave.boss].pack ? `${boss.length} left · ${boss.reduce((n, m) => n + m.hp, 0)} HP` : `${boss[0]?.hp ?? 0}/${boss[0]?.maxHp ?? 0} HP`) : h('small', null, q ? q.name : STRATA[Math.min(cave.stratum, CORE)].name),
      ),
      h('div', { class: 'hud-mid' }, hpPill(this.shownHp, cave.maxHp, cave.block), this.hatEl(), h('span', { class: 'quartz' }, `${Q}${this.run.quartz}`, cave.found ? h('small', null, `${cave.found > 0 ? '+' : '−'}${Math.abs(cave.found)}`) : null)),
    );
  }

  /** Dana's hat: whole, or cracked until the next cave. */
  private hatEl() {
    const hat = this.cave.hat;
    if (hat === undefined) return null;
    return h('span', { class: `hat ${hat ? '' : 'cracked'}`, role: 'button', 'aria-label': hat ? 'Hard Hat ready' : 'Hard Hat cracked', onTap: () => this.say(hat ? 'Hard Hat: the first hit in this cave does no damage. Block is used up first.' : 'Your Hard Hat is cracked. You get a new one in the next cave.') },
      h('img', { src: iconURL('thing', hat ? 'hat' : 'hatcracked', 48), alt: '' }));
  }

  renderStatus() {
    const cave = this.cave;
    const bars = playerBars(cave, this.ctx);
    const meter = h('span', { class: 'meter' });
    for (let i = 1; i <= 5; i++) meter.appendChild(h('i', { class: i <= bars ? 'on' : '', style: `height:${4 + i * 3}px` }));
    const pips = (n: number, max: number, cls: string) => {
      const el = h('span', { class: `pipset ${cls}` });
      const shown = Math.max(n, max);
      if (shown > 3) return h('span', { class: `pipset ${cls}` }, h('i', { class: n > 0 ? 'on' : '' }), h('b', null, String(n)));
      for (let i = 0; i < shown; i++) el.appendChild(h('i', { class: i < n ? 'on' : '' }));
      return el;
    };
    const dark = cave.light <= 0;
    clear(this.statEl);
    this.statEl.append(
      h('div', { class: `stat light ${dark ? 'dark' : cave.light <= 3 ? 'low' : ''}`, onTap: () => this.say(dark ? this.darkText() : `Light ${cave.light}: your lamp burns down by 1 every turn. At 0 the dark closes in from the edges, a ring a turn.`) },
        h('small', null, 'LIGHT'), h('b', null, dark ? 'OUT' : String(cave.light))),
      h('div', { class: `stat bars ${bars === 0 ? 'none' : ''}`, onTap: () => this.say(bars ? `${bars} Bar${bars === 1 ? '' : 's'} where you stand. Tech cards multiply by this.` : 'No signal here. Tech cards will not work. Find a relay, or walk back into the glow.') },
        h('small', null, 'BARS'), meter, bars > 5 ? h('b', null, `+${bars - 5}`) : null),
      h('div', { class: 'stat', onTap: () => this.say(`${cave.steps} Step${cave.steps === 1 ? '' : 's'} left this turn. Walking a cell costs 1. Switching on a relay costs 1, cracking a geode 2.`) },
        h('small', null, 'STEPS'), pips(cave.steps, cave.maxSteps, 'steps')),
      h('div', { class: 'stat', onTap: () => this.say(`${cave.energy} Energy left this turn. Cards cost Energy to play.`) },
        h('small', null, 'ENERGY'), pips(cave.energy, cave.maxEnergy, 'energy')),
    );
  }

  /** What the dark is doing, and what it costs where you stand. */
  darkText(): string {
    const cave = this.cave;
    const free = this.run.apps.includes('darkmode');
    const bite = darkBite(cave, this.ctx);
    if (bite) return `You are in the dark. Ending your turn here costs ${bite} HP${free ? '.' : ', and each dark square you walk into costs 1.'}`;
    if (cave.darkTurns >= darkRings(cave)) return 'Your lamp is out and the dark is everywhere but here.';
    return `Your lamp is out. The dark closes in every turn. Dark squares cost ${free ? 'HP to stop in.' : '1 HP to enter and 1 to stop in.'}`;
  }

  /** The number a Bars-scaled card would produce right now. */
  liveValue(card: CardInst): string | null {
    const bars = playerBars(this.cave, this.ctx) + (CARDS[card.id].fam === 'signal' && chainReady(this.cave, card.id) ? 1 : 0);
    const v = cardV(card.id, card.up);
    switch (card.id) {
      case 'zap': case 'firewall': case 'broadcast': case 'laser': case 'wallofsound': return String(v * bars);
      case 'feedback': return String(bars * bars);
      case 'tuningfork': return String(bars + v);
      case 'surge': return String(v * this.cave.relays.filter((r) => r.on).length);
      default: return null;
    }
  }

  renderHand() {
    const cave = this.cave, ctx = this.ctx;
    clear(this.handEl);
    this.handEl.classList.toggle('dim', this.busy || cave.phase !== 'play');
    if (!cave.hand.length) {
      this.handEl.appendChild(h('div', { class: 'empty-hand' }, cave.phase === 'play' ? 'No cards left this turn.' : ''));
      return;
    }
    const sig = computeSignal(cave, ctx);
    cave.hand.forEach((card, i) => {
      const d = CARDS[card.id];
      const blocked = cardBlocked(cave, ctx, card, sig);
      const live = this.liveValue(card);
      const el = h('div', { class: `hcard t-${d.type} ${this.sel === i ? 'sel' : ''} ${blocked ? 'poor' : ''} ${!blocked && chainReady(cave, card.id) ? 'chain' : ''}`, style: famStyle(d.fam), 'data-card': card.id },
        h('img', { class: 'fam', src: famURL(d.fam), alt: FAMILIES[d.fam].name }),
        h('div', { class: 'card-cost' }, costPips(cardCost(card.id, card.up))),
        h('img', { src: iconURL('card', card.id, 96), alt: '' }),
        h('div', { class: 'hname' }, d.name, card.up ? h('span', { class: 'up' }, '+') : null),
        live !== null ? h('div', { class: 'live' }, live) : null,
      );
      this.bindCard(el, i);
      this.handEl.appendChild(el);
    });
  }

  renderControls() {
    const cave = this.cave;
    clear(this.ctrlEl);
    const f = this.board.forecast;
    const onExit = cave.pos === cave.exit || cave.pos === cave.hole;
    const open = wayDown(cave);
    const off = this.busy || cave.phase !== 'play';
    const pile = h('button', { class: 'btn pile', 'aria-label': 'Draw pile', onTap: () => this.showPiles() },
      h('span', null, h('b', null, cave.draw.length), h('small', null, 'draw')),
    );
    const dmg = f?.damage ?? 0;
    const end = btn(
      h('span', null, 'END TURN', h('small', null, f?.dead ? `−${dmg} HP: fatal` : dmg > 0 ? (f!.dark === dmg ? `the dark takes ${dmg}` : `you take ${dmg}`) : cave.light <= 0 ? 'the dark closes in' : `Light ${cave.light} → ${f?.light ?? Math.max(0, cave.light - 1)}`)),
      () => this.endTurn(),
      `end ${dmg > 0 ? (f!.dark === dmg ? 'gloom' : 'hurt') : ''} ${f?.dead ? 'fatal' : ''} ${onExit && open ? 'second' : ''}`,
      off,
    );
    this.ctrlEl.append(pile);
    if (onExit) {
      this.ctrlEl.append(btn(h('span', null, 'DESCEND', h('small', null, open ? 'leave this cave' : 'sealed: relays off')), () => this.descend(), 'descend', off || !open));
    }
    this.ctrlEl.append(end);
    // on the way down the turn never ends by itself, and Descend needs the room
    if (!onExit) {
      const on = this.app.profile.settings.autoEnd;
      this.ctrlEl.append(h('button', { class: `btn auto ${on ? 'on' : ''}`, role: 'checkbox', 'aria-checked': on ? 'true' : 'false', 'aria-label': 'Auto end turn', onTap: () => this.toggleAuto() },
        h('i', null, on ? '✓' : ''), h('small', null, 'Auto end')));
    }
  }

  private toggleAuto() {
    const s = this.app.profile.settings;
    s.autoEnd = !s.autoEnd;
    this.app.saveProfile();
    this.renderControls();
    if (this.busy) return;
    this.say(s.autoEnd ? 'Auto end is on: when you have nothing left to do, the turn ends by itself. Never if it would kill you.' : 'Auto end is off: every turn waits for you to tap End Turn.');
    void this.autoEnd();
  }

  say(text: string) {
    this.board.inspect = -1;
    this.renderInfo(h('span', null, text));
  }

  renderInfo(content?: HTMLElement | string) {
    clear(this.info);
    if (content) {
      this.info.appendChild(typeof content === 'string' ? h('span', null, content) : content);
      return;
    }
    const cave = this.cave;
    const card = this.sel >= 0 ? cave.hand[this.sel] : null;
    if (card) {
      const d = CARDS[card.id];
      const blocked = cardBlocked(cave, this.ctx, card);
      const live = this.liveValue(card);
      this.info.appendChild(h('span', null,
        h('b', { class: `t-${d.type}` }, d.name), cardText(card.id, card.up), ' ',
        !blocked && chainReady(cave, card.id) ? h('em', null, `${FAMILIES[d.fam].name} chain: ${FAMILIES[d.fam].chain}. `) : null,
        blocked ? h('em', { class: 'bad' }, blocked) : needsTarget(card.id) ? h('em', { class: 'pulse' }, 'Tap a highlighted cell.') : h('em', { class: 'pulse' }, live !== null ? `Now: ${live}. Tap again to play.` : 'Tap again to play.'),
      ));
      return;
    }
    if (cave.phase !== 'play') return;
    const hasMoves = this.board.moves.size > 0 || this.board.travel.size > 0;
    const playable = cave.hand.some((c) => !cardBlocked(cave, this.ctx, c));
    const text = wayDown(cave) ? 'You are on the way down. Descend when you are ready.'
      : cave.light <= 0 ? (cave.hole !== undefined && !inDark(cave, cave.pos) ? 'Floor cleared, but the dark is closing in. Get to a way down.' : this.darkText())
      : cave.hole !== undefined ? 'Floor cleared, but the light is going out. Leave by either way down.'
      : this.board.travel.size ? 'Tap a dot to walk. Tap a ring to keep walking; its number is the Light it costs.'
      : hasMoves || playable ? 'Tap a dot to walk. Tap a card, or drag it onto the cave, to use it.'
      : 'Nothing left to do this turn. End Turn.';
    this.info.appendChild(h('span', { class: 'muted' }, text));
  }

  // ---------------- input ----------------
  bindCard(el: HTMLElement, i: number) {
    let sx = 0, sy = 0, down = false, dragging = false, held = 0, long = false;
    el.addEventListener('pointerdown', (e) => {
      if (this.busy) return;
      audio.unlock();
      down = true;
      dragging = false;
      long = false;
      sx = e.clientX;
      sy = e.clientY;
      el.setPointerCapture(e.pointerId);
      held = window.setTimeout(() => {
        if (!down || dragging) return;
        long = true;
        const c = this.cave.hand[i];
        if (c) showCard(c.id, c.up, this.app.profile.fusions);
      }, 480);
    });
    el.addEventListener('pointermove', (e) => {
      if (!down || this.busy || long) return;
      if (!dragging && Math.hypot(e.clientX - sx, e.clientY - sy) > 14) {
        const c = this.cave.hand[i];
        if (c && !cardBlocked(this.cave, this.ctx, c)) {
          dragging = true;
          clearTimeout(held);
          this.startDrag(i, el);
        }
      }
      if (dragging) this.moveDrag(e.clientX, e.clientY);
    });
    el.addEventListener('pointerup', (e) => {
      clearTimeout(held);
      if (!down) return;
      down = false;
      if (long) return;
      if (dragging) {
        dragging = false;
        this.dropDrag(e.clientX, e.clientY);
      } else this.tapCard(i);
    });
    el.addEventListener('pointercancel', () => {
      clearTimeout(held);
      down = false;
      if (dragging) { this.endDrag(); this.deselect(); }
    });
  }

  tapCard(i: number) {
    if (this.busy) return;
    const cave = this.cave;
    const card = cave.hand[i];
    if (!card) return;
    if (this.sel === i) {
      if (!needsTarget(card.id) && !cardBlocked(cave, this.ctx, card)) return void this.play(i, -1);
      return this.deselect();
    }
    audio.sfx(cardBlocked(cave, this.ctx, card) ? 'invalid' : 'card');
    haptic.tick();
    this.sel = i;
    this.board.inspect = -1;
    this.updateBoard();
    this.renderHand();
    this.renderInfo();
  }

  deselect() {
    if (this.sel < 0) return;
    this.sel = -1;
    this.updateBoard();
    this.renderHand();
    this.renderInfo();
  }

  tapCell(cell: number) {
    if (this.walking) { this.stopWalk = true; return; }
    if (this.busy || this.cave.phase !== 'play') return;
    audio.unlock();
    if (this.sel >= 0) {
      if (this.board.valid.has(cell)) return void this.play(this.sel, cell);
      this.deselect();
      return this.inspectCell(cell);
    }
    const move = this.board.moves.get(cell);
    if (move) {
      const go = () => this.act(() => runTap(this.run, cell));
      if (move.kind === 'move' && move.hurt >= this.cave.hp) return void confirmModal('That would kill you', `Walking there through the dark costs ${move.hurt} HP and you have ${this.cave.hp}.`, 'Walk anyway', go, true);
      return void go();
    }
    if (this.board.travel.has(cell)) return void this.walkTo(cell);
    this.inspectCell(cell);
  }

  inspectCell(cell: number) {
    const cave = this.cave;
    const c = cave.cells[cell];
    this.board.inspect = cell;
    if (!c.seen) return this.renderInfo(h('span', { class: 'muted' }, 'Unlit. Walk closer, or throw a Flare.'));
    const m = mobAt(cave, cell);
    if (m) {
      const d = CREATURES[m.id];
      const f = this.board.forecast?.mobs.get(m.uid);
      const intent = !m.awake ? 'Asleep until the light reaches it.'
        : m.stun > 0 ? 'Stunned: skips its next turn.'
        : m.docile > 0 ? `Docile for ${m.docile} more turn${m.docile === 1 ? '' : 's'}.`
        : f?.note === 'aim' ? AIM[m.id]?.[0] ?? 'Taking aim.'
        : f?.note === 'beam' ? AIM[m.id]?.[1] ?? 'About to fire.'
        : f?.dmg ? `Will hit you for ${f.dmg}.`
        : f?.note === 'steal' ? `Will take ${Q}${f.n} from you.`
        : f?.note === 'snuff' ? `Will take ${f.n} Light.`
        : f?.note === 'ring' ? 'About to wake the whole cave.'
        : f?.note === 'drain' ? 'Will drain a relay.'
        : m.bag ? `Running off with ${Q}${m.bag} of yours.`
        : f?.moves ? 'Will move.' : 'Waiting.';
      const more = h('em', { class: 'link', onTap: () => { const mm = modal(h('div', null, mobInfo(m.id, this.app.profile.guide.includes(m.id) || this.run.photos.includes(m.id)), btn('Close', () => mm.close(), 'ghost wide'))); } }, 'more');
      return this.renderInfo(h('span', null,
        h('img', { class: 'inline-ic', src: iconURL('mob', m.id, 48), alt: '' }),
        h('b', null, d.name), `${m.hp}/${m.maxHp} HP`, m.poison > 0 ? ` · Poison ${m.poison}` : '', '. ', d.text, ' ', h('em', null, intent), ' ', more,
      ));
    }
    if (cell === cave.pos) return this.renderInfo(h('span', null, h('b', null, 'You.'), `${cave.hp}/${cave.maxHp} HP`, cave.block ? `, ${cave.block} Block until your next turn` : '', cave.hat ? '. Hard Hat ready' : '', '.'));
    const r = relayAt(cave, cell);
    if (r) return this.renderInfo(h('span', null, h('b', null, 'Relay'), r.on ? 'Humming. It fills the open cave around it with signal.' : 'Dark. Stand next to it and tap it to switch it on (1 Step).'));
    const dp = deployAt(cave, cell);
    if (dp) {
      const names = { hotspot: 'Pocket Relay', decoy: 'Decoy', snare: 'Snare', spore: 'Mycelium Patch' } as const;
      return this.renderInfo(h('span', null, h('b', null, names[dp.kind]), dp.kind === 'snare' ? 'Waiting for something to step on it.' : `${dp.life} turn${dp.life === 1 ? '' : 's'} left.`));
    }
    if (cell === cave.hole) return this.renderInfo(h('span', null, h('b', null, 'A way down'), 'The floor gave way under the last creature here. Stand on it and Descend.'));
    if (cell === cave.exit) return this.renderInfo(h('span', null, h('b', null, 'The way down'), exitOpen(cave) ? 'Stand on it and Descend.' : 'Sealed until every relay is on.'));
    const poi: Record<string, string> = {
      cache: 'Supply cache. Walk onto it for Quartz.',
      packet: 'Data packet. Somebody’s lost message, and a little Quartz.',
      spring: 'Warm spring. Walk in to heal a little.',
      local: 'One of the Mohofolk. Walk over and say hello.',
      geode: 'Geode in the rock. Stand next to it and tap to crack it (2 Steps).',
    };
    if (c.poi) return this.renderInfo(h('span', null, poi[c.poi] ?? c.poi));
    const dead = cave.dead.includes(cell);
    const terr: Record<string, string> = {
      rock: 'Rock. A Pickaxe digs through it. It blocks signal and sight.',
      crystal: 'Crystal. Too hard to dig. Signal passes through it weakened.',
      vent: 'Steam vent. Anything ending a turn on it takes 3.',
      floor: c.moss ? 'Static Moss. Costs 2 Steps to enter and soaks up signal.' : dead ? 'Dead air. No signal carries here.' : `Open cave. ${this.board.sig?.bars[cell] ?? 0} Bars here.`,
    };
    this.renderInfo(h('span', null, inDark(cave, cell) && c.t !== 'rock' && c.t !== 'crystal' ? h('em', { class: 'gloom' }, 'In the dark. ') : null, terr[c.t] ?? ''));
  }

  showPiles() {
    const cave = this.cave;
    kitModal(cave.draw, { title: `Draw pile (${cave.draw.length})`, sub: `Shown in no particular order. Discard pile: ${cave.discard.length + (cave.spent?.length ?? 0)}. Used up this cave: ${cave.exhausted.length}.` });
  }

  // drag & drop
  startDrag(i: number, el: HTMLElement) {
    this.sel = i;
    const ghost = el.cloneNode(true) as HTMLElement;
    ghost.classList.add('drag-ghost');
    document.body.appendChild(ghost);
    this.drag = { idx: i, ghost };
    this.board.inspect = -1;
    this.updateBoard();
    this.renderInfo();
    audio.sfx('card');
  }
  moveDrag(x: number, y: number) {
    if (!this.drag) return;
    this.drag.ghost.style.transform = `translate(${x - 30}px, ${y - 90}px) scale(0.8)`;
    const cell = this.board.cellAt(x, y - 56);
    this.board.target = this.board.valid.has(cell) ? cell : -1;
  }
  dropDrag(x: number, y: number) {
    if (!this.drag) return;
    const idx = this.drag.idx;
    const card = this.cave.hand[idx];
    const cell = this.board.cellAt(x, y - 56);
    const overBoard = y < this.handEl.getBoundingClientRect().top - 10;
    this.endDrag();
    if (card && needsTarget(card.id)) {
      if (this.board.valid.has(cell)) return void this.play(idx, cell);
      if (cell >= 0) audio.sfx('invalid');
      return this.deselect();
    }
    if (card && overBoard) return void this.play(idx, -1);
    this.deselect();
  }
  endDrag() {
    if (!this.drag) return;
    this.drag.ghost.remove();
    this.drag = null;
    this.board.target = -1;
  }

  // ---------------- actions ----------------
  play(idx: number, cell: number) {
    const go = () => this.act(() => runPlay(this.run, idx, cell));
    if (previewPlay(this.cave, this.ctx, new Rng(this.run.rng), idx, cell).after.phase === 'dead') return confirmModal('That would kill you', `Playing ${CARDS[this.cave.hand[idx].id].name} here costs more HP than you have left.`, 'Play it anyway', go, true);
    return go();
  }

  endTurn() {
    const f = this.board.forecast;
    const go = () => this.act(() => runEndTurn(this.run), true);
    if (f?.dead) return confirmModal('That would kill you', `Ending the turn here costs ${f.damage} HP and you have ${this.cave.hp}.`, 'End turn anyway', go, true);
    go();
  }

  descend() {
    return this.act(() => runDescend(this.run));
  }

  /** Run one game action, animate what happened, then redraw. */
  async act(f: () => RunActResult, turnEnd = false) {
    if (this.busy || this.ended) return;
    const hpBefore = this.cave.hp;
    const res = f();
    if (!res.ok) {
      audio.sfx('invalid');
      if (res.reason) toast(res.reason, 'bad');
      return;
    }
    this.sel = -1;
    this.busy = true;
    this.shownHp = hpBefore;
    this.board.inspect = -1;
    this.board.target = -1;
    this.updateBoard();
    this.renderHand();
    this.renderControls();
    this.app.saveRun();
    if (turnEnd) audio.sfx('whoosh');
    await this.animate(res.events);
    this.shownHp = this.cave.hp;
    if (this.gone) return;
    this.busy = false;
    this.handleLore(res.lore);
    if (res.guide.length) toast(`Field guide: ${res.guide.map((id) => CREATURES[id].name).join(', ')}`, 'good');
    this.renderAll();
    if (this.cave.phase !== 'play') return this.finish();
    this.checkHints();
    if (!turnEnd && !this.walking) await this.autoEnd();
  }

  /** Nothing playable, nowhere to go: end the turn without asking. Never when it would be fatal. */
  private async autoEnd() {
    const idle = () => this.app.profile.settings.autoEnd && !this.hint && !this.board.forecast?.dead && nothingLeft(this.cave, this.ctx);
    if (!idle()) return;
    this.busy = true;
    // say so before it happens, or the turn seems to end at random
    this.say('Nothing left to do. Ending the turn…');
    this.ctrlEl.querySelector('.end')?.classList.add('going');
    await sleep(600 * this.speed);
    if (this.gone) return;
    this.busy = false;
    if (this.modalOpen() || !idle()) return this.renderAll();
    await this.act(() => runEndTurn(this.run), true);
  }

  private modalOpen() {
    return !!document.querySelector('.modal-back');
  }

  /** Keep walking toward a lit cell, ending quiet turns on the way. Stops the moment anything changes. */
  async walkTo(target: number) {
    if (this.busy || this.ended) return;
    this.walking = true;
    this.stopWalk = false;
    const lore = this.run.lore.length, hint = this.hint;
    // a relay, a creature or a hazard can close the way, so the route is worked out afresh every leg
    for (let k = 0; k < 40; k++) {
      const cave = this.cave, ctx = this.ctx;
      if (this.gone || this.ended || this.stopWalk || cave.phase !== 'play' || cave.pos === target) break;
      if (this.modalOpen() || (this.hint && this.hint !== hint) || this.run.lore.length > lore || cave.mobs.some((m) => m.awake)) break;
      const leg = travelLeg(cave, target);
      if (leg < 0) break;
      if (leg !== cave.pos) await this.act(() => runTap(this.run, leg));
      else if (quietTurn(cave, ctx)) await this.act(() => runEndTurn(this.run), true);
      else break;
    }
    this.walking = false;
    if (this.gone || this.ended) return;
    await this.autoEnd();
  }

  async animate(events: CaveEvent[]) {
    const b = this.board, cave = this.cave, sp = this.speed;
    const wait = (ms: number) => sleep(ms * sp);
    let revealed = false;
    for (const e of events) {
      const cell = e.cell ?? cave.pos;
      switch (e.t) {
        case 'move':
          if (e.id === 'rope' || e.id === 'hailcart') { b.snap(-1); b.ring(cave.pos, b.pal.signal, b.cs * 0.9, 0.5); audio.sfx('whoosh'); } else audio.sfx('tap');
          await wait(60 + 70 * (e.cells?.length ?? 1));
          break;
        case 'reveal':
          if (!revealed) { audio.sfx('reveal'); revealed = true; }
          break;
        case 'wake':
          b.float(cell, '!', '#ff6a6a', 20, 0.9);
          audio.sfx('moss');
          haptic.tick();
          await wait(160);
          break;
        case 'pickup':
          if (e.n) b.float(cell, `+${Q}${e.n}`, '#d59bff', 15);
          if (e.text) this.renderInfo(h('span', null, e.text));
          audio.sfx(e.id === 'spring' ? 'fullbars' : 'pay');
          b.burst(cell, e.id === 'geode' ? '#d59bff' : b.pal.warm, 8, 50);
          await wait(120);
          break;
        case 'relay':
          b.ring(cell, e.on ? b.pal.signal : '#ff6a6a', b.cs * 3, 0.9, 3);
          b.float(cell, e.on ? 'ONLINE' : 'OFFLINE', e.on ? b.pal.signal : '#ff6a6a', 13);
          audio.sfx(e.on ? 'fullbars' : 'burnout');
          if (e.on) haptic.success();
          this.board.refresh(this.ctx);
          this.renderStatus();
          await wait(260);
          break;
        case 'hit':
          b.float(cell, `${e.n ?? 0}`, '#ffffff', 17, 0.9);
          b.burst(cell, '#ffffff', 6, 55);
          b.flash([cell], '#ffffff', 0.18);
          audio.sfx('place');
          haptic.tick();
          await wait(130);
          break;
        case 'kill':
          b.burst(cell, b.pal.accent, 16, 80);
          if (e.n) b.float(cell, `+${Q}${e.n}`, '#d59bff', 13, 1.2);
          audio.sfx('burnout');
          await wait(150);
          break;
        case 'hurt':
          this.shownHp = Math.max(0, this.shownHp - (e.n ?? 0));
          b.float(cave.pos, `−${e.n ?? 0}`, e.text === 'the dark' ? '#cdb2ff' : '#ff6a6a', 20, 1.2);
          b.flash([cave.pos], e.text === 'the dark' ? '#7a48d8' : '#ff3b3b', 0.3);
          b.doShake(e.text === 'the dark' ? 2 : 5);
          audio.sfx('fail');
          haptic.warning();
          this.renderTop();
          await wait(220);
          break;
        case 'hat':
          b.float(cave.pos, 'HARD HAT!', '#ffc35a', 17, 1.4);
          b.burst(cave.pos, '#ffc35a', 14, 70);
          b.doShake(3);
          audio.sfx('junk');
          haptic.light();
          this.renderTop();
          await wait(260);
          break;
        case 'block':
          b.float(cave.pos, `blocked ${e.n ?? 0}`, '#9ad1ff', 12, 0.9);
          audio.sfx('select');
          await wait(120);
          break;
        case 'heal':
          this.shownHp = Math.min(cave.maxHp, this.shownHp + (e.n ?? 0));
          b.float(cave.pos, `+${e.n ?? 0}`, '#7dff7a', 17);
          audio.sfx('fullbars');
          this.renderTop();
          break;
        case 'draw': audio.sfx('card'); break;
        case 'stun': b.float(cell, 'STUN', '#ffe27a', 12, 0.9); break;
        case 'push': audio.sfx('whoosh'); await wait(120); break;
        case 'poison': b.float(cell, `☣${e.n ?? ''}`, '#b6ff5c', 13, 0.9); break;
        case 'docile': b.float(cell, '♪', '#9ad1ff', 18, 1); audio.sfx('ping'); break;
        case 'deploy': b.ring(cell, b.pal.signal, b.cs * 1.2, 0.5, 2); audio.sfx('place'); break;
        case 'expire': b.burst(cell, '#8a84a3', 5, 30); break;
        case 'mobmove': await wait(90); break;
        case 'mobattack':
          if (e.uid !== undefined && e.to !== undefined) b.doLunge(e.uid, e.to);
          audio.sfx('drill');
          await wait(190);
          break;
        case 'spawn': b.ring(cell, '#ff6a6a', b.cs, 0.5, 2); audio.sfx('moss'); await wait(140); break;
        case 'dig': b.burst(cell, b.pal.rockHi, 10, 60); audio.sfx('drill'); await wait(90); break;
        case 'beam':
          b.flash(e.cells ?? [], e.id === 'blast' ? '#ffb03d' : e.id === 'laser' ? '#3df5ff' : e.id === 'steam' ? '#ffe3d0' : '#ff3b3b', 0.5);
          b.doShake(6);
          audio.sfx('burnout');
          await wait(280);
          break;
        case 'aim': b.float(cell, e.text ?? 'AIMING', e.id === 'fizzle' ? '#7dff7a' : '#ff6a6a', 12, 1.1); audio.sfx(e.id === 'fizzle' ? 'ping' : 'modem'); await wait(200); break;
        case 'photo':
          b.flash([cell], '#ffffff', 0.35);
          if (e.n) b.float(cell, `+${Q}${e.n}`, '#d59bff', 14, 1.2);
          audio.sfx('select');
          break;
        case 'backup': toast('Cloud Backup restored you.', 'good'); audio.sfx('fullbars'); this.shownHp = cave.hp; this.renderTop(); await wait(300); break;
        case 'light': b.float(cave.pos, `${(e.n ?? 0) < 0 ? '−' : '+'}${Math.abs(e.n ?? 0)} Light`, b.pal.warm, 14); audio.sfx('fullbars'); break;
        case 'gain': b.float(cave.pos, e.text ?? '', b.pal.warm, 14); audio.sfx('mult'); break;
        case 'steal':
          if (e.uid !== undefined) b.doLunge(e.uid, cave.pos);
          b.float(cave.pos, `−${Q}${e.n ?? 0}`, '#d59bff', 16, 1.3);
          audio.sfx('junk'); haptic.light(); this.renderTop();
          await wait(220);
          break;
        case 'snuff':
          if (e.uid !== undefined) b.doLunge(e.uid, cave.pos);
          b.float(cave.pos, `−${e.n ?? 0} Light`, b.pal.warm, 16, 1.3);
          audio.sfx('burnout'); haptic.light(); this.renderStatus();
          await wait(220);
          break;
        case 'ring':
          b.float(cell, 'RING RING', '#ffb03d', 15, 1.4);
          b.ring(cell, '#ffb03d', b.cs * 7, 0.9, 3);
          audio.sfx('modem'); haptic.warning();
          await wait(300);
          break;
        case 'drain': b.float(cell, 'DRAINED', '#ff6a6a', 12); break;
        case 'dark':
          if (e.n === 1) { toast('Your lamp is out. The dark is closing in.', 'bad'); audio.sfx('burnout'); } else audio.sfx('whoosh');
          await wait(260);
          break;
        case 'cleared': {
          b.ring(cell, b.pal.warm, b.cs * 3, 0.9, 3);
          b.burst(cell, b.pal.warm, 14, 70);
          audio.sfx('clear');
          haptic.success();
          const lit = cave.light > 0;
          notice(h('div', { class: 'cleared' }, h('b', null, 'FLOOR CLEARED'), h('span', null, lit ? 'but the light is going out' : 'get to a way down')));
          await wait(350);
          break;
        }
        case 'text': b.float(cave.pos, e.text ?? '', b.pal.signal, 14); break;
        default: break;
      }
    }
    await wait(60);
  }

  handleLore(ids: string[]) {
    for (const id of ids) {
      const l = LORE_BY_ID[id];
      if (!l) continue;
      audio.sfx('lore');
      const pop = h('div', { class: 'lore-pop', onTap: () => {
        pop.remove();
        const m = modal(h('div', { class: 'lore-read' }, h('small', { class: 'muted' }, l.kind.toUpperCase()), h('h3', null, l.title), h('pre', null, l.body), btn('Close', () => m.close(), 'ghost wide')));
      } }, h('small', null, 'DATA PACKET RECOVERED'), h('b', null, l.title), h('small', { class: 'muted' }, 'tap to read'));
      notice(pop);
    }
  }

  async finish() {
    if (this.ended) return;
    this.ended = true;
    this.busy = true;
    this.closeHint();
    this.handEl.classList.add('dim');
    const cave = this.cave;
    const won = cave.phase === 'won';
    await sleep(250);
    const card = h('div', { class: `result ${won ? 'win' : 'lose'}` },
      h('h2', null, won ? (cave.boss ? 'WARDEN PASSED' : 'DEEPER') : 'LIGHTS OUT'),
      h('p', null, won ? (cave.found > 0 ? `${Q}${cave.found} found` : cave.found < 0 ? `${Q}${-cave.found} stolen` : 'Onward.') : `Lost to ${this.run.cause ?? 'the deep'}.`),
    );
    const read = untilTap(this.el, card);
    audio.sfx(won ? 'clear' : 'fail');
    if (won) haptic.success(); else haptic.warning();
    audio.intensity = 0.1;
    await read;
    if (this.gone) return; // quit to title meanwhile: Continue picks the result up from the save
    finishCave(this.run);
    if (this.run.phase === 'over') this.app.finishRun();
    this.app.saveRunNow();
    this.app.goRun();
  }

  /** a card in hand that would set off its colour's bonus right now */
  ringed() {
    return this.cave.hand.find((c) => chainReady(this.cave, c.id) && !cardBlocked(this.cave, this.ctx, c));
  }

  // ---------------- first-run hints ----------------
  checkHints(): void {
    if (this.ended || this.reading) return;
    if (this.hint) {
      if (this.hint.done?.(this)) this.closeHint();
      else { this.board.highlight = this.hint.mark?.(this) ?? []; return; }
    }
    const next = HINTS.find((x) => (x.tip ? !this.app.profile.tips.includes(x.tip) : this.run.flags.tutorial) && !this.run.flags['hint:' + x.id] && x.when(this));
    if (!next) return;
    this.run.flags['hint:' + next.id] = 1;
    if (next.done?.(this)) return this.checkHints();
    if (next.tip) { this.app.profile.tips.push(next.tip); this.app.saveProfile(); }
    this.hint = next;
    this.board.highlight = next.mark?.(this) ?? [];
    this.hintEl = h('div', { class: 'tut' }, h('p', null, typeof next.text === 'string' ? next.text : next.text(this)), btn('Got it', () => { this.closeHint(); this.checkHints(); }, 'primary small'));
    this.el.appendChild(this.hintEl);
  }

  closeHint() {
    this.hintEl?.remove();
    this.hintEl = null;
    this.hint = null;
    this.board.highlight = [];
  }
}

