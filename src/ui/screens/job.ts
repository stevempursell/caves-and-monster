import type { App, Screen } from '../app';
import type { JobState } from '../../core/types';
import { ctxOf, runPlay, runPing, runReboot, finishJob, CORE } from '../../core/run';
import { computeSignal } from '../../core/signal';
import { computePing, subBars, type Contribution } from '../../core/scoring';
import { targetError, needsTarget, effectiveCost, previewPlay, type JobEvent } from '../../core/job';
import { PARTS, partText } from '../../core/content/parts';
import { SUBS } from '../../core/content/subscribers';
import { BOSSES, QUIRKS, STRATA } from '../../core/content/strata';
import { LORE_BY_ID } from '../../core/content/lore';
import { fmtData, fmtMult } from '../../core/format';
import { BoardView } from '../../render/board';
import { iconURL } from '../../render/icons';
import { audio } from '../../audio/audio';
import { haptic } from '../../platform/platform';
import { h, btn, clear, toast, sleep, bindTap, modal } from '../dom';
import { costPips, fwStrip, pauseMenu, quartz, repHearts, Q } from '../common';

interface TutStep {
  text: string;
  next?: boolean; // show a Next button
  wait?: 'select' | 'place' | 'ping' | 'none';
  highlight?: (job: JobState) => number[];
}

export class JobScreen implements Screen {
  app: App;
  el!: HTMLElement;
  board!: BoardView;
  sel = -1;
  previewCell = -1;
  busy = false;
  info!: HTMLElement;
  handEl!: HTMLElement;
  ctrlEl!: HTMLElement;
  topEl!: HTMLElement;
  demandEl!: HTMLElement;
  tallyEl!: HTMLElement;
  tutEl: HTMLElement | null = null;
  tutStep = -1;
  ro: ResizeObserver | null = null;
  drag: { idx: number; ghost: HTMLElement; cell: number } | null = null;

  constructor(app: App) {
    this.app = app;
  }

  get run() {
    return this.app.run!;
  }
  get job() {
    return this.run.job!;
  }
  get rules() {
    return ctxOf(this.run);
  }

  mount(root: HTMLElement) {
    this.el = h('div', { class: 'job' });
    root.appendChild(this.el);
    this.topEl = h('div', { class: 'job-top' });
    this.demandEl = h('div', { class: 'demand' });
    const boardWrap = h('div', { class: 'board-wrap' });
    this.tallyEl = h('div', { class: 'tally' });
    boardWrap.appendChild(this.tallyEl);
    this.info = h('div', { class: 'info' });
    this.handEl = h('div', { class: 'hand' });
    this.ctrlEl = h('div', { class: 'controls' });
    boardWrap.appendChild(fwStrip(this.run));
    this.el.append(this.topEl, this.demandEl, boardWrap, this.info, this.handEl, this.ctrlEl);
    this.board = new BoardView(boardWrap);
    this.board.reduceMotion = this.app.profile.settings.reduceMotion;
    this.board.setJob(this.job, this.rules);
    this.board.onTap = (cell) => this.tapCell(cell);
    this.ro = new ResizeObserver(() => {
      const r = boardWrap.getBoundingClientRect();
      this.board.resize(r.width, r.height);
    });
    this.ro.observe(boardWrap);
    this.board.start();
    audio.intensity = 0.15;
    this.renderAll();
    if (this.run.flags.tutorial) this.startTutorial();
    else if (this.job.ping === 0 && this.job.placed.length === 0) this.intro();
  }

  unmount() {
    this.board.stop();
    this.ro?.disconnect();
    this.endDrag(true);
  }

  resume() {
    this.board.refresh();
  }

  private intro() {
    const job = this.job;
    const boss = job.boss ? BOSSES[job.boss] : null;
    const q = job.quirk ? QUIRKS[job.quirk] : null;
    const card = h('div', { class: `job-intro ${boss ? 'boss' : ''}` },
      boss ? h('div', { class: 'outage' }, '⚠ OUTAGE') : h('div', { class: 'kicker' }, STRATA[Math.min(job.stratum, CORE)].name),
      h('h2', null, job.name),
      boss ? h('p', null, boss.text) : q ? h('p', null, h('b', null, q.name), ' — ', q.text) : null,
      boss ? h('p', { class: 'taunt' }, boss.taunt) : null,
      h('div', { class: 'need' }, 'Demand ', h('b', null, fmtData(job.demand)), ` in ${job.pings} pings`),
    );
    this.el.appendChild(card);
    audio.sfx(boss ? 'fail' : 'whoosh');
    setTimeout(() => card.classList.add('out'), boss ? 2600 : 1700);
    setTimeout(() => card.remove(), boss ? 3100 : 2200);
    card.addEventListener('pointerup', () => card.classList.add('out'));
  }

  // ---------------- rendering ----------------
  renderAll() {
    this.renderTop();
    this.renderDemand();
    this.renderHand();
    this.renderControls();
    this.renderInfo();
    this.updateValid();
  }

  renderTop() {
    clear(this.topEl);
    const job = this.job;
    this.topEl.append(
      h('button', { class: 'icon-btn', 'aria-label': 'Menu', onTap: () => !this.busy && pauseMenu(this.app) }, h('span', { class: 'burger' })),
      h('div', { class: 'job-title' },
        h('b', null, job.name),
        h('small', null, job.boss ? '⚠ OUTAGE' : job.quirk ? QUIRKS[job.quirk].name : STRATA[Math.min(job.stratum, CORE)].name),
      ),
      h('div', { class: 'hud-mid' }, repHearts(this.run), quartz(this.run.quartz + job.found)),
    );
  }

  renderDemand(total = this.job.total) {
    clear(this.demandEl);
    const job = this.job;
    const pct = Math.min(100, (total / job.demand) * 100);
    const pings = h('div', { class: 'pings' });
    for (let i = 0; i < job.pings; i++) pings.appendChild(h('i', { class: i < job.ping ? 'used' : i === job.ping ? 'now' : '' }));
    this.demandEl.append(
      h('div', { class: 'bar' }, h('div', { class: `fill ${pct >= 100 ? 'full' : ''}`, style: `width:${pct}%` }), h('span', null, `${fmtData(total)} / ${fmtData(job.demand)}`)),
      pings,
    );
  }

  renderHand() {
    clear(this.handEl);
    const job = this.job;
    job.hand.forEach((card, i) => {
      const cost = effectiveCost(job, this.rules, card);
      const afford = cost <= job.power;
      const el = h('div', { class: `hcard r-${PARTS[card.part].rarity} ${i === this.sel ? 'sel' : ''} ${afford ? '' : 'poor'}`, 'data-idx': i },
        h('div', { class: 'card-cost' }, costPips(cost)),
        h('img', { src: iconURL('part', card.part, 112), alt: '' }),
        h('div', { class: 'hname' }, PARTS[card.part].name, card.up ? h('span', { class: 'up' }, '+') : null),
      );
      this.bindCard(el, i);
      this.handEl.appendChild(el);
    });
    if (!job.hand.length) this.handEl.appendChild(h('div', { class: 'empty-hand' }, 'Hand empty — PING to draw'));
  }

  renderControls() {
    clear(this.ctrlEl);
    const job = this.job;
    const est = computePing(job, this.rules).score;
    const power = h('div', { class: 'power', 'aria-label': `Power ${job.power}` });
    const maxShow = Math.max(job.maxPower, job.power);
    for (let i = 0; i < maxShow; i++) power.appendChild(h('i', { class: i < job.power ? 'on' : '' }));
    this.ctrlEl.append(
      btn(h('span', null, 'Reboot', h('small', null, `×${job.reboots}`)), () => this.doReboot(), 'reboot', job.reboots <= 0 || this.busy),
      power,
      h('button', { class: `btn ping ${this.busy ? 'disabled' : ''}`, onTap: () => this.doPing() }, h('span', null, 'PING'), h('small', null, `≈ ${fmtData(est)}`)),
    );
  }

  renderInfo(content?: HTMLElement | string) {
    clear(this.info);
    if (content) {
      if (typeof content === 'string') this.info.appendChild(h('span', null, content));
      else this.info.appendChild(content);
      return;
    }
    const job = this.job;
    if (this.sel >= 0) {
      const c = job.hand[this.sel];
      const p = PARTS[c.part];
      const hint = !needsTarget(c) ? 'Tap the card again to use it.' : p.target === 'rock' ? 'Tap a rock next to signal.' : p.target === 'vent' ? 'Tap a heat vent with signal.' : 'Tap a glowing cell to preview.';
      this.info.append(h('b', null, p.name + (c.up ? '+' : '') + ': '), h('span', null, partText(c.part, c.up) + ' '), h('em', null, hint));
    } else if (job.power <= 0 || job.hand.every((c) => effectiveCost(job, this.rules, c) > job.power)) {
      this.info.append(h('span', { class: 'pulse' }, 'Out of Power — hit PING!'));
    } else {
      this.info.append(h('span', { class: 'muted' }, 'Pick a part, then a glowing cell. Tap anything on the board to inspect.'));
    }
  }

  updateValid() {
    this.board.valid.clear();
    if (this.sel < 0 || this.busy) return;
    const c = this.job.hand[this.sel];
    if (!c || !needsTarget(c)) return;
    const sig = computeSignal(this.job, this.rules);
    for (let i = 0; i < this.job.cells.length; i++) if (!targetError(this.job, this.rules, c, i, sig)) this.board.valid.add(i);
  }

  // ---------------- input ----------------
  bindCard(el: HTMLElement, i: number) {
    let sx = 0, sy = 0, down = false, dragging = false;
    el.addEventListener('pointerdown', (e) => {
      if (this.busy) return;
      audio.unlock();
      down = true;
      dragging = false;
      sx = e.clientX;
      sy = e.clientY;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!down || this.busy) return;
      const c = this.job.hand[i];
      if (!dragging && Math.hypot(e.clientX - sx, e.clientY - sy) > 14 && c && needsTarget(c)) {
        dragging = true;
        this.startDrag(i, el);
      }
      if (dragging) this.moveDrag(e.clientX, e.clientY);
    });
    const up = (e: PointerEvent) => {
      if (!down) return;
      down = false;
      if (dragging) {
        dragging = false;
        this.dropDrag(e.clientX, e.clientY);
      } else this.tapCard(i);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', () => {
      down = false;
      if (dragging) this.endDrag(true);
    });
  }

  tapCard(i: number) {
    if (this.busy) return;
    const job = this.job;
    const card = job.hand[i];
    if (!card) return;
    if (this.sel === i) {
      if (!needsTarget(card)) {
        this.play(i, -1);
        return;
      }
      this.deselect();
      return;
    }
    if (effectiveCost(job, this.rules, card) > job.power) {
      audio.sfx('invalid');
      toast('Not enough Power', 'bad');
      return;
    }
    audio.sfx('card');
    haptic.tick();
    this.sel = i;
    this.previewCell = -1;
    this.board.preview = null;
    this.board.inspect = -1;
    this.renderHand();
    this.renderInfo();
    this.updateValid();
    this.tutEvent('select');
  }

  deselect() {
    this.sel = -1;
    this.previewCell = -1;
    this.board.preview = null;
    this.renderHand();
    this.renderInfo();
    this.updateValid();
  }

  tapCell(cell: number) {
    if (this.busy) return;
    const job = this.job;
    if (this.sel < 0) return this.inspectCell(cell);
    const card = job.hand[this.sel];
    if (!needsTarget(card)) return this.inspectCell(cell);
    const err = targetError(job, this.rules, card, cell);
    if (this.previewCell === cell && !err) {
      this.play(this.sel, cell);
      return;
    }
    this.showPreview(cell);
  }

  showPreview(cell: number) {
    const job = this.job;
    const card = job.hand[this.sel];
    const err = targetError(job, this.rules, card, cell);
    this.previewCell = cell;
    if (err) {
      this.board.preview = { cell, part: card.part, up: card.up, sig: null, gain: 0, valid: false };
      audio.sfx('invalid');
      this.renderInfo(h('span', { class: 'bad' }, err));
      return;
    }
    const pv = previewPlay(job, this.rules, this.sel, cell);
    const gain = pv ? pv.after - pv.before : 0;
    this.board.preview = { cell, part: card.part, up: card.up, sig: pv?.sig ?? null, gain, valid: true };
    audio.sfx('select');
    const newCells = pv ? pv.sig.bars.filter((b, i) => b >= 1 && this.board.sig!.bars[i] < 1 && job.cells[i].t !== 'rock').length : 0;
    this.renderInfo(h('span', null,
      h('b', { class: gain > 0 ? 'good' : 'muted' }, gain > 0 ? `+${fmtData(gain)} next ping` : 'No gain next ping'),
      newCells ? h('span', { class: 'muted' }, ` · lights ${newCells} new cell${newCells > 1 ? 's' : ''}`) : null,
      h('em', null, ' — tap again to build'),
    ));
  }

  inspectCell(cell: number) {
    const job = this.job;
    this.board.inspect = cell;
    const sig = this.board.sig!;
    const c = job.cells[cell];
    const bars = sig.bars[cell];
    if (!c.ex) {
      this.renderInfo(h('span', { class: 'muted' }, 'Unexplored. Bring signal here to see what’s in the dark.'));
      return;
    }
    const sub = job.subs.find((s) => s.cell === cell);
    const placed = job.placed.find((p) => p.cell === cell);
    if (sub) {
      const def = SUBS[sub.id];
      const b = subBars(job, this.rules, sig, cell);
      const rep = computePing(job, this.rules, sig);
      const con = rep.contribs.find((k) => k.cell === cell && k.kind === 'sub');
      const q = def.quotes[(cell + job.ping) % def.quotes.length];
      this.renderInfo(h('span', null,
        h('img', { class: 'inline-ic', src: iconURL('sub', sub.id, 64), alt: '' }),
        h('b', null, `${def.name}: `), `${def.text} `,
        h('em', { class: b >= 1 ? 'good' : 'bad' }, b >= 1 ? `${b} bar${b > 1 ? 's' : ''} → ${con?.pay ? `${fmtData(con.pay)}` : con?.note ?? 'nothing'}` : 'no signal'),
        b >= 1 ? h('span', { class: 'quote' }, ` “${q}”`) : null,
      ));
      return;
    }
    if (placed) {
      const tx = sig.txs.find((t) => t.uid === placed.uid);
      this.renderInfo(h('span', null,
        h('b', null, `${PARTS[placed.part].name}${placed.up ? '+' : ''}: `), partText(placed.part, placed.up),
        tx ? h('em', { class: tx.online ? 'good' : 'bad' }, tx.online ? ` Online · Power ${tx.power}` : ' OFFLINE — no signal reaches it') : null,
      ));
      return;
    }
    if (cell === job.uplink) {
      this.renderInfo(h('span', null, h('b', null, 'The Uplink: '), `The district's link to the Signal. Power ${sig.txs[0].power}. Everything starts here.`));
      return;
    }
    if (job.dead.includes(cell)) return this.renderInfo(h('span', null, h('b', null, 'Dead air: '), 'Nothing can hear anything here. Signal passing through weakens. It drifts each ping.'));
    const terr: Record<string, string> = {
      rock: c.item === 'geode' ? 'Rock with a geode inside — Drill it for Quartz.' : c.item === 'junk' ? 'A pile of surface junk. Drill it for scrap Quartz.' : 'Solid rock. Blocks signal. A Drill can clear it.',
      crystal: 'Resonant crystal. Signal passes through it cheaply. Can’t build on it.',
      vent: c.capped ? 'A capped vent. Harmless now.' : 'Heat vent: transmitters next to it lose 1 Power. A Geothermal Tap caps it.',
      floor: c.moss ? 'Static Moss: signal through it weakens; subscribers here pay half. It spreads. Firewalls clear it.' : `Open ground. ${bars} bar${bars === 1 ? '' : 's'}.`,
    };
    this.renderInfo(h('span', null, terr[c.t]));
  }

  // drag & drop
  startDrag(i: number, el: HTMLElement) {
    if (effectiveCost(this.job, this.rules, this.job.hand[i]) > this.job.power) return;
    this.sel = i;
    const ghost = el.cloneNode(true) as HTMLElement;
    ghost.classList.add('drag-ghost');
    document.body.appendChild(ghost);
    this.drag = { idx: i, ghost, cell: -1 };
    this.updateValid();
    this.renderInfo();
    audio.sfx('card');
  }
  moveDrag(x: number, y: number) {
    if (!this.drag) return;
    this.drag.ghost.style.transform = `translate(${x - 30}px, ${y - 90}px) scale(0.8)`;
    const cell = this.board.cellAt(x, y - 56);
    if (cell !== this.drag.cell) {
      this.drag.cell = cell;
      if (cell >= 0) this.showPreview(cell);
      else {
        this.board.preview = null;
        this.previewCell = -1;
      }
    }
  }
  dropDrag(x: number, y: number) {
    if (!this.drag) return;
    const cell = this.board.cellAt(x, y - 56);
    const idx = this.drag.idx;
    this.endDrag(false);
    if (cell >= 0 && !targetError(this.job, this.rules, this.job.hand[idx], cell)) this.play(idx, cell);
    else {
      this.deselect();
      if (cell >= 0) audio.sfx('invalid');
    }
  }
  endDrag(cancel: boolean) {
    if (!this.drag) return;
    this.drag.ghost.remove();
    this.drag = null;
    if (cancel) this.deselect();
  }

  // ---------------- actions ----------------
  play(idx: number, cell: number) {
    const card = this.job.hand[idx];
    const def = PARTS[card.part];
    const res = runPlay(this.run, idx, cell);
    if (!res.ok) {
      audio.sfx('invalid');
      toast(res.error ?? 'Can’t play that', 'bad');
      return;
    }
    this.sel = -1;
    this.previewCell = -1;
    this.board.preview = null;
    this.board.refresh();
    if (cell >= 0 && def.kind !== 'instant') {
      this.board.burst(cell, this.board.pal.signal, 14, 70);
      this.board.ring(cell, this.board.pal.signal, this.board.cs * 2.5, 0.7, 3);
      this.board.doShake(3);
    }
    audio.sfx(card.part === 'drill' ? 'drill' : def.kind === 'instant' ? 'select' : 'place');
    haptic.light();
    this.handleEvents(res.events);
    this.handleLore(res.lore);
    this.app.saveRun();
    this.renderAll();
    this.tutEvent('place');
  }

  handleEvents(ev: JobEvent[]) {
    for (const e of ev) {
      if (e.type === 'reveal' && e.cells.length > 2) audio.sfx('reveal');
      if (e.type === 'collect') {
        this.board.float(e.cell, `+${Q}${e.quartz}`, '#c88aff', 16);
        this.board.burst(e.cell, '#c88aff', 16);
        audio.sfx('buy');
      }
      if (e.type === 'power') this.board.float(this.job.uplink, `+${e.n}⚡`, '#ffe27a', 16);
      if (e.type === 'junk') {
        this.board.burst(e.cell, '#8a92a6', 18, 90);
        this.board.doShake(6);
        audio.sfx('junk');
      }
      if (e.type === 'moss') {
        this.board.burst(e.cell, '#9b5cff', 8, 30);
        audio.sfx('moss');
      }
      if (e.type === 'burnout') {
        this.board.burst(e.cell, '#ff8a3d', 12, 50);
        this.board.float(e.cell, 'burnt out', '#ff8a3d', 12);
        audio.sfx('burnout');
      }
    }
  }

  handleLore(ids: string[]) {
    for (const id of ids) {
      const l = LORE_BY_ID[id];
      if (!l) continue;
      audio.sfx('lore');
      const pop = h('div', { class: 'lore-pop' }, h('small', null, 'DATA PACKET RECOVERED'), h('b', null, l.title));
      bindTap(pop, () => {
        pop.remove();
        const m = modal(h('div', { class: 'lore-read' }, h('small', null, l.from), h('h3', null, l.title), h('pre', null, l.body), btn('Close', () => m.close(), 'ghost wide')));
      });
      this.el.appendChild(pop);
      setTimeout(() => pop.classList.add('out'), 3500);
      setTimeout(() => pop.remove(), 4000);
    }
  }

  doReboot() {
    if (this.busy) return;
    if (!runReboot(this.run)) return;
    audio.sfx('whoosh');
    this.sel = -1;
    this.board.preview = null;
    this.app.saveRun();
    this.renderAll();
  }

  async doPing() {
    if (this.busy || this.job.phase !== 'plan') return;
    this.busy = true;
    this.sel = -1;
    this.board.preview = null;
    this.board.valid.clear();
    this.board.inspect = -1;
    this.tutEvent('ping');
    const snapshot: JobState = structuredClone(this.job);
    const totalBefore = this.job.total;
    const out = runPing(this.run);
    this.app.saveRunNow();
    const rules = this.rules;
    this.board.setJob(snapshot, rules);
    this.renderControls();
    this.handEl.classList.add('dim');

    const fast = this.app.profile.settings.fastPing;
    const rep = out.report;
    audio.sfx('ping');
    audio.intensity = 0.8;
    haptic.medium();
    this.board.ring(snapshot.uplink, this.board.pal.signal, this.board.cs * 9, 1.1, 5);
    await sleep(fast ? 150 : 380);

    // tally
    clear(this.tallyEl);
    const sumEl = h('b', { class: 'sum' }, '0 KB');
    const multEl = h('b', { class: 'mult' }, '×1');
    const scoreEl = h('div', { class: 'score' });
    this.tallyEl.append(h('div', { class: 'tally-row' }, sumEl, h('span', { class: 'x' }, ''), multEl), scoreEl);
    this.tallyEl.classList.add('show');

    const contribs = [...rep.contribs].sort((a, b) => a.order - b.order);
    const step = fast ? 45 : Math.max(55, Math.min(130, 1500 / Math.max(1, contribs.length)));
    let running = 0;
    let note = 0;
    let multRun = 1;
    for (const c of contribs) {
      this.showContribution(c, note);
      if (c.pay > 0) {
        running += c.pay;
        note++;
      }
      if (c.mult) {
        multRun += c.mult;
        multEl.textContent = fmtMult(multRun);
        multEl.classList.remove('pop');
        void multEl.offsetWidth;
        multEl.classList.add('pop');
      }
      sumEl.textContent = fmtData(running);
      await sleep(step);
    }
    // mult sources that aren't on cells
    if (rep.mult !== multRun) {
      multEl.textContent = fmtMult(rep.mult);
      audio.sfx('mult');
    }
    await sleep(fast ? 80 : 220);
    for (const x of rep.xnotes) {
      const chip = h('span', { class: 'xnote' }, x);
      this.tallyEl.appendChild(chip);
      audio.sfx('mult');
      haptic.light();
      await sleep(fast ? 100 : 280);
    }
    scoreEl.textContent = `= ${fmtData(rep.score)}`;
    scoreEl.classList.add('slam');
    audio.sfx('score');
    const ratio = rep.score / Math.max(1, this.job.demand);
    this.board.doShake(Math.min(14, 3 + ratio * 14));
    haptic.heavy();
    // fill the demand bar
    const steps = 14;
    for (let k = 1; k <= steps; k++) {
      this.renderDemand(totalBefore + (rep.score * k) / steps);
      await sleep(fast ? 12 : 26);
    }
    await sleep(fast ? 200 : 500);
    this.tallyEl.classList.remove('show');
    audio.intensity = 0.15;

    // post-ping world changes
    this.board.setJob(this.job, rules);
    this.handleEvents(out.events);
    this.handleLore(out.lore);
    this.handEl.classList.remove('dim');

    if (out.finished) {
      await this.finish(out.cleared);
      return;
    }
    this.busy = false;
    this.renderAll();
    audio.sfx('card');
  }

  showContribution(c: Contribution, n: number) {
    const b = this.board;
    if (c.pay > 0) {
      const full = c.note === 'FULL BARS' || c.note?.includes('×');
      b.float(c.cell, `+${fmtData(c.pay)}`, full ? '#ffffff' : this.board.pal.warm, full ? 17 : 14);
      b.burst(c.cell, this.board.pal.warm, full ? 14 : 6, 50);
      audio.sfx('pay', n);
      if (c.note === 'FULL BARS') {
        audio.sfx('fullbars');
        setTimeout(() => b.float(c.cell, 'FULL BARS', '#3df5ff', 11, 1.3), 120);
      } else if (c.note && c.note !== 'mossy (½)') setTimeout(() => b.float(c.cell, c.note!, '#ffe27a', 11, 1.2), 120);
      if (n % 3 === 0) haptic.tick();
    } else if (c.mult) {
      b.float(c.cell, `+${fmtMult(c.mult).slice(1)} Mult`, '#d59bff', 14);
      b.burst(c.cell, '#c88aff', 10, 50);
      audio.sfx('mult');
    } else if (c.note) {
      b.float(c.cell, c.note, '#ff7a7a', 11, 1.3);
    }
  }

  async finish(cleared: boolean) {
    const job = this.job;
    const banner = h('div', { class: `result ${cleared ? 'win' : 'lose'}` },
      h('h2', null, cleared ? 'DEMAND MET' : 'DEMAND MISSED'),
      h('p', null, `${fmtData(job.total)} / ${fmtData(job.demand)}`),
      cleared && job.ping < job.pings ? h('small', null, `${job.pings - job.ping} ping${job.pings - job.ping > 1 ? 's' : ''} to spare`) : null,
    );
    this.el.appendChild(banner);
    if (cleared) {
      audio.sfx('clear');
      haptic.success();
      // light everything up
      for (const s of job.subs) if (job.cells[s.cell].ex) this.board.burst(s.cell, this.board.pal.warm, 8, 70);
    } else {
      audio.sfx('fail');
      haptic.warning();
    }
    await sleep(1600);
    finishJob(this.run);
    this.app.saveRunNow();
    if (this.run.phase === 'over') this.app.finishRun();
    this.app.goRun();
  }

  // ---------------- tutorial ----------------
  steps(): TutStep[] {
    return [
      { text: 'Welcome to the Moho. That glowing tower is the Uplink — its Wi-Fi lights up the dark. Everything glowing has signal.', next: true, highlight: (j) => [j.uplink] },
      { text: 'Your hand holds parts from your Kit. Tap a Router.', wait: 'select', highlight: () => [] },
      { text: 'You can only build where there’s signal. Tap a glowing cell to preview, then tap it again to build. Reach for those burrows!', wait: 'place', highlight: (j) => this.suggestCells(j) },
      { text: 'Each building pays KB for every bar of signal it gets (max 5). More bars, more data. Spend the rest of your ⚡ Power the same way.', next: true },
      { text: 'When you’re ready, hit PING. The whole network pays out.', wait: 'ping' },
      { text: 'Meet the Demand before your pings run out. Placed parts stay, so the network grows every ping. Good luck, technician.', next: true },
    ];
  }

  suggestCells(job: JobState): number[] {
    const card = job.hand.findIndex((c) => c.part === 'router');
    if (card < 0) return [];
    let best = -1, bestGain = 0;
    const sig = computeSignal(job, this.rules);
    for (let i = 0; i < job.cells.length; i++) {
      if (targetError(job, this.rules, job.hand[card], i, sig)) continue;
      const pv = previewPlay(job, this.rules, card, i);
      if (pv && pv.after - pv.before > bestGain) {
        bestGain = pv.after - pv.before;
        best = i;
      }
    }
    return best >= 0 ? [best] : [];
  }

  startTutorial() {
    this.tutStep = 0;
    this.showTut();
  }

  showTut() {
    this.tutEl?.remove();
    const s = this.steps()[this.tutStep];
    if (!s) {
      this.tutEl = null;
      this.board.highlight = [];
      return;
    }
    this.board.highlight = s.highlight ? s.highlight(this.job) : [];
    this.tutEl = h('div', { class: 'tut' },
      h('p', null, s.text),
      s.next ? btn('Next', () => this.advanceTut(), 'primary small') : null,
    );
    this.el.appendChild(this.tutEl);
  }

  advanceTut() {
    this.tutStep++;
    this.showTut();
  }

  tutEvent(kind: 'select' | 'place' | 'ping') {
    if (this.tutStep < 0) return;
    const s = this.steps()[this.tutStep];
    if (s?.wait === kind) {
      this.advanceTut();
    } else if (kind === 'ping' && this.tutStep < 5) {
      // player pinged early: jump to the end message
      this.tutStep = 5;
      this.tutEl?.remove();
      this.tutEl = null;
      this.board.highlight = [];
      setTimeout(() => this.showTut(), 2500);
    }
  }
}

export function fmtScore(n: number) {
  return fmtData(n);
}
