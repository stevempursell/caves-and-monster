import type { App, Screen } from '../app';
import { EXPLORERS } from '../../core/content/explorers';
import { ALL_LORE } from '../../core/content/lore';
import { STRATA } from '../../core/content/strata';
import { CARDS, CARD_LIST, FAMILIES, FUSIONS } from '../../core/content/cards';
import { APP_LIST } from '../../core/content/apps';
import { CREATURE_LIST } from '../../core/content/creatures';
import { CORE, PATCHES } from '../../core/run';
import type { RunRecord, Unlock } from '../../core/types';
import { todayKey, UNLOCK_HINT } from '../../core/meta';
import { hashString } from '../../core/rng';
import { audio } from '../../audio/audio';
import { EDITION, hasFullGame } from '../../platform/store';
import { h, btn, confirmModal, modal, sleep, bindTap } from '../dom';
import { appCard, cardBack, cardCard, chainLegend, fuseLegend, showApp, showCard, mobInfo, howToModal, TITLE } from '../common';
import { iconURL } from '../../render/icons';

const FAM_ORDER = Object.keys(FAMILIES);
const VERSION = '1.0.0';

/** Animated title backdrop: looking down a lit shaft through the strata, dust rising past the lamp. */
function backdrop(): { el: HTMLCanvasElement; stop: () => void } {
  const cv = document.createElement('canvas');
  cv.className = 'backdrop';
  const c = cv.getContext('2d')!;
  let raf = 0;
  const motes = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() * 2 + 0.5, v: Math.random() * 0.03 + 0.008 }));
  const bands = STRATA.map((st) => st.pal.accent);
  const t0 = performance.now();
  const loop = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = cv.clientWidth, hh = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, hh);
    const t = (performance.now() - t0) / 1000;
    const cx = w / 2, cy = hh * 0.52;
    // concentric shaft walls sliding slowly outward: the feeling of sinking
    const N = 9;
    for (let k = N - 1; k >= 0; k--) {
      const p = ((k + (t * 0.12) % 1) / N);
      const r = Math.pow(p, 1.9) * Math.max(w, hh) * 0.95 + 6;
      const col = bands[(k + Math.floor(t * 0.12)) % bands.length];
      c.globalAlpha = 0.05 + p * 0.16;
      c.strokeStyle = col;
      c.lineWidth = 1 + p * 5;
      c.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const wob = 1 + 0.07 * Math.sin(a * 5 + k * 1.7) + 0.05 * Math.sin(a * 9 - k);
        const x = cx + Math.cos(a) * r * wob, y = cy + Math.sin(a) * r * wob * 0.78;
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.closePath();
      c.stroke();
    }
    c.globalAlpha = 1;
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, hh * 0.3);
    g.addColorStop(0, `rgba(255,195,90,${0.16 + 0.04 * Math.sin(t * 1.3)})`);
    g.addColorStop(1, 'rgba(255,195,90,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, hh);
    for (const m of motes) {
      m.y -= m.v / 60;
      if (m.y < -0.05) { m.y = 1.05; m.x = Math.random(); }
      c.fillStyle = `rgba(255,220,160,${0.2 + 0.25 * Math.sin(t * 2 + m.x * 10)})`;
      c.fillRect(m.x * w, m.y * hh, m.s, m.s);
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return { el: cv, stop: () => cancelAnimationFrame(raf) };
}

/** Marks something the player has not looked at yet. */
const dot = () => h('i', { class: 'new-dot', role: 'img', 'aria-label': 'New' });
const TABS = { packets: 'lore', creatures: 'creature', cards: 'card', apps: 'app', records: '' } as const;
type Tab = keyof typeof TABS;
const freshIn = (app: App, tab: Tab) => !!TABS[tab] && app.profile.fresh.some((k) => k.startsWith(TABS[tab] + ':'));

const explorerBadge = (id: string) => {
  const t = EXPLORERS.find((x) => x.id === id)!;
  return h('div', { class: 'news-explorer', style: `--c:${t.color}` },
    h('div', { class: 'tech-badge' }, t.title.replace('The ', '')[0]),
    h('div', null, h('small', null, 'New explorer'), h('b', null, `${t.name}, ${t.title}`), h('p', null, t.knack)));
};

/** What the last descent unlocked, shown once on the way back to the title. */
function newsModal(app: App) {
  const news: Unlock[] = app.profile.news;
  if (!news.length) return;
  app.profile.news = [];
  app.saveProfile();
  const cards = news.filter((u) => u.kind === 'card' || u.kind === 'app');
  const m = modal(h('div', { class: 'news' },
    h('h3', null, 'New to you'),
    news.filter((u) => u.kind === 'explorer').map((u) => explorerBadge(u.id)),
    news.filter((u) => u.kind === 'patch').map((u) => h('div', { class: 'news-explorer' }, h('div', null, h('small', null, 'New difficulty'), h('b', null, u.name), h('p', null, PATCHES[Number(u.id)].text)))),
    cards.length ? h('div', { class: `card-grid n${Math.min(3, cards.length)}` }, cards.map((u) => h('div', { class: 'news-card' },
      u.kind === 'card' ? cardCard(u.id, false, { onTap: () => showCard(u.id, false, app.profile.fusions) }) : appCard(u.id, { onTap: () => showApp(u.id) }),
      h('small', null, u.why)))) : null,
    cards.length ? h('p', { class: 'muted' }, `You can now find ${cards.length === 1 ? 'this' : 'these'} on your way down.`) : null,
    h('div', { class: 'row' },
      cards.length ? btn('See the Archive', () => { m.close(); app.go('archive'); }, 'ghost') : null,
      btn('Nice', () => m.close(), 'primary'),
    ),
  ));
}

const place = (r: RunRecord) => (r.stratum > CORE ? `Endless ${r.stratum - CORE}` : r.won ? 'Surfaced' : STRATA[r.stratum].name);
const day = (at: number) => new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** The last few descents, under the title menu. Tapping it opens the whole list. */
function recentScores(app: App) {
  const p = app.profile;
  if (!p.bestScore) return null;
  return h('button', { class: 'recent', 'aria-label': 'All scores', onTap: () => app.go('scores') },
    h('div', { class: 'recent-top' }, h('span', null, 'Best ', h('b', null, p.bestScore.toLocaleString())), h('span', null, 'All scores ›')),
    p.history.slice(0, 3).map((r) => h('div', { class: 'recent-row' }, h('b', { class: r.score === p.bestScore ? 'top' : '' }, r.score.toLocaleString()), h('span', null, place(r)), h('small', null, day(r.at)))),
  );
}

export class ScoresScreen implements Screen {
  app: App;
  byScore = false;
  constructor(app: App) { this.app = app; }
  mount(root: HTMLElement) {
    const app = this.app;
    const p = app.profile;
    const page = h('div', { class: 'page scores' });
    root.appendChild(page);
    const render = () => {
      page.innerHTML = '';
      const list = this.byScore ? [...p.history].sort((a, b) => b.score - a.score) : p.history;
      const tab = (label: string, on: boolean) => btn(label, () => { this.byScore = on; render(); }, this.byScore === on ? 'tab on' : 'tab');
      page.append(
        h('div', { class: 'hud' }, btn('‹ Back', () => app.go('title'), 'ghost small')),
        h('h2', null, 'Scores'),
        h('div', { class: 'stats' },
          h('div', null, h('small', null, 'Best'), h('b', null, p.bestScore.toLocaleString())),
          h('div', null, h('small', null, 'Descents'), h('b', null, p.runs)),
          h('div', null, h('small', null, 'Surfaced'), h('b', null, p.wins)),
        ),
        h('div', { class: 'tabs' }, tab('Latest', false), tab('Highest', true)),
        h('div', { class: 'score-list' }, list.map((r) => {
          const ex = EXPLORERS.find((e) => e.id === r.explorer);
          return h('div', { class: `score ${r.score === p.bestScore ? 'top' : ''}` },
            h('b', null, r.score.toLocaleString()),
            h('div', null,
              h('span', null, place(r), h('small', null, ` · ${r.caves} cave${r.caves === 1 ? '' : 's'}${r.daily ? ' · Daily' : ''}${r.patch && !r.daily ? ` · ${PATCHES[r.patch]?.name ?? ''}` : ''}`)),
              h('small', null, h('i', { style: `color:${ex?.color ?? ''}` }, ex?.name ?? ''), r.cause ? `, lost to ${r.cause}` : ''),
            ),
            h('small', null, day(r.at)),
          );
        })),
      );
      if (p.history.length < p.runs) page.append(h('p', { class: 'muted center' }, 'Earlier descents were not written down.'));
    };
    render();
  }
}

export class TitleScreen implements Screen {
  app: App;
  bd: { el: HTMLCanvasElement; stop: () => void } | null = null;
  constructor(app: App) { this.app = app; }
  mount(root: HTMLElement) {
    const app = this.app;
    app.menuTheme();
    this.bd = backdrop();
    const p = app.profile;
    const run = app.run;
    const full = hasFullGame(p.full);
    const daily = todayKey();
    root.append(this.bd.el, h('div', { class: 'page title' },
      h('div', { class: 'logo' },
        h('h1', null, h('i', null, TITLE.slice(0, 3)), h('span', null, TITLE.slice(3))),
        h('p', null, 'Something down there is expecting you'),
      ),
      h('div', { class: 'menu' },
        run ? btn(h('span', null, 'Continue', h('small', null, `${run.daily ? 'Daily · ' : ''}${STRATA[Math.min(run.stratum, 4)].name}`)), () => app.goRun(), 'primary wide') : null,
        btn('New Descent', () => {
          if (run) confirmModal('Abandon current run?', 'Starting a new descent ends your saved run.', 'Abandon', () => { app.abandonRun(); app.go('setup'); }, true);
          else app.go(p.introSeen ? 'setup' : 'intro');
        }, run ? 'wide' : 'primary wide'),
        btn(h('span', null, 'Daily Descent', h('small', null, p.dailyBest[daily] ? `Today’s best ${p.dailyBest[daily]}` : 'Same caves for everyone today')), () => {
          const start = () => {
            const ids = EXPLORERS.map((t) => t.id);
            app.startRun({ explorer: ids[hashString(daily) % ids.length], daily, patch: 1 });
          };
          if (run) confirmModal('Abandon current run?', 'Starting the Daily ends your saved run.', 'Abandon', () => { app.abandonRun(); start(); }, true);
          else start();
        }, 'wide', !full || !p.tutorialDone),
        h('div', { class: 'row' },
          btn(['Archive', (Object.keys(TABS) as Tab[]).some((t) => freshIn(app, t)) ? dot() : null], () => app.go('archive'), 'ghost has-dot'),
          btn('Settings', () => app.go('settings'), 'ghost'),
        ),
        recentScores(app),
      ),
      h('div', { class: 'foot' }, `v${VERSION}${EDITION === 'freemium' && !p.full ? ' · Free edition' : ''} · surfaced ${p.wins}× · ${p.lore.length}/${ALL_LORE.length} packets`),
    ));
    root.addEventListener('pointerdown', () => audio.unlock(), { once: true });
    newsModal(app);
  }
  unmount() { this.bd?.stop(); }
}

export class IntroScreen implements Screen {
  app: App;
  constructor(app: App) { this.app = app; }
  mount(root: HTMLElement) {
    const app = this.app;
    app.menuTheme();
    const lines: [string, string][] = [
      ['sys', 'MOHOLE RIG · NORTH ATLANTIC · 03:12'],
      ['sys', 'Drill depth 2,140 m. The rig floor is no longer there.'],
      ['sys', '…'],
      ['sys', 'You land in a cavern that is on no survey. Lamp: intact. Phone: intact.'],
      ['sys', '1 network found: MOHO_Guest'],
      ['them', 'hello. you fell a long way. are you broken'],
      ['me', 'Who is this?'],
      ['them', 'burrow cooperative, lost and found. everything that falls down here comes to us. you are the first thing that answered'],
      ['them', 'the way up has been shut for ten thousand years. the only way out is down. past the wardens, to the Root'],
      ['them', 'we call anyone who falls in a dimwit. it is because of the lamp. mostly the lamp'],
      ['me', 'How is there Wi-Fi down here?'],
      ['them', 'how is there Wi-Fi up THERE. we got it from you'],
    ];
    const feed = h('div', { class: 'chat' });
    const skip = btn('Skip', () => done(), 'ghost small skip');
    const page = h('div', { class: 'page intro' }, h('div', { class: 'phone' }, h('div', { class: 'phone-top' }, h('span', null, 'MOHO_Guest'), h('span', { class: 'sig' }, '▂▃▅▆█')), feed), skip);
    root.appendChild(page);
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      app.profile.introSeen = true;
      app.saveProfile();
      app.go('setup');
    };
    (async () => {
      audio.sfx('modem');
      for (const [who, text] of lines) {
        if (finished) return;
        const msg = h('div', { class: `msg ${who}` }, text);
        feed.appendChild(msg);
        feed.scrollTop = feed.scrollHeight;
        audio.sfx(who === 'me' ? 'select' : 'tap');
        await sleep(who === 'sys' ? 900 : 1400);
      }
      if (finished) return;
      feed.appendChild(btn('Pick up your lamp', () => done(), 'primary wide'));
      feed.scrollTop = feed.scrollHeight;
    })();
  }
}

export class SetupScreen implements Screen {
  app: App;
  pick = 'surveyor';
  patch = 0;
  constructor(app: App) { this.app = app; }
  mount(root: HTMLElement) {
    const app = this.app;
    app.menuTheme();
    const p = app.profile;
    const full = hasFullGame(p.full);
    this.patch = Math.min(p.maxPatch, this.patch);
    // new explorers are marked for this visit only
    const fresh = p.fresh.filter((k) => k.startsWith('explorer:'));
    if (fresh.length) { p.fresh = p.fresh.filter((k) => !fresh.includes(k)); app.saveProfile(); }
    const page = h('div', { class: 'page setup' });
    root.appendChild(page);
    const render = () => {
      page.innerHTML = '';
      const list = h('div', { class: 'techs' });
      for (const t of EXPLORERS) {
        const unlocked = p.explorers.includes(t.id) && (full || t.id === 'surveyor');
        const el = h('div', { class: `tech ${this.pick === t.id ? 'sel' : ''} ${unlocked ? '' : 'locked'}`, style: `--c:${t.color}`, 'data-explorer': t.id },
          unlocked && fresh.includes(`explorer:${t.id}`) ? dot() : null,
          h('div', { class: 'tech-badge' }, t.title.replace('The ', '')[0]),
          h('div', null,
            h('b', null, unlocked ? t.name : '???'), h('small', null, `${t.title} · ${t.hp} HP`),
            h('p', null, unlocked ? t.knack : (full ? `Locked: ${t.unlock}` : 'Full game required')),
            unlocked ? h('div', { class: 'kit-preview' }, [...new Set(t.kit)].map((k) => h('img', { src: iconURL('card', k, 48), alt: CARDS[k].name, title: CARDS[k].name }))) : null,
          ),
        );
        if (unlocked) bindTap(el, () => { this.pick = t.id; render(); });
        list.appendChild(el);
      }
      const ex = EXPLORERS.find((t) => t.id === this.pick)!;
      page.append(
        h('div', { class: 'hud' }, btn('‹ Back', () => app.go('title'), 'ghost small')),
        h('h2', null, 'Who is going down?'),
        list,
        p.maxPatch > 0 ? h('div', { class: 'patch' },
          h('small', null, 'Pressure (difficulty)'),
          h('div', { class: 'patch-row' },
            btn('−', () => { this.patch = Math.max(0, this.patch - 1); render(); }, 'small', this.patch === 0),
            h('b', null, PATCHES[this.patch].name),
            btn('+', () => { this.patch = Math.min(p.maxPatch, this.patch + 1); render(); }, 'small', this.patch >= p.maxPatch),
          ),
          h('p', { class: 'muted' }, this.patch === 0 ? PATCHES[0].text : PATCHES.slice(1, this.patch + 1).map((x) => x.text).join(' ')),
        ) : '',
        h('p', { class: 'muted bio' }, ex.bio),
        btn('Descend', () => app.startRun({ explorer: this.pick, patch: this.patch }), 'primary wide big'),
      );
    };
    render();
  }
}

export class SettingsScreen implements Screen {
  app: App;
  constructor(app: App) { this.app = app; }
  mount(root: HTMLElement) {
    const app = this.app;
    const s = app.profile.settings;
    const slider = (label: string, key: 'music' | 'sfx') => {
      const input = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: s[key] }) as HTMLInputElement;
      input.addEventListener('input', () => { s[key] = Number(input.value); app.applySettings(); });
      input.addEventListener('change', () => { app.saveProfile(); audio.unlock(); audio.sfx('pay', 3); });
      return h('label', { class: 'setting' }, h('span', null, label), input);
    };
    const toggle = (label: string, key: 'haptics' | 'reduceMotion' | 'fast', hint: string) => {
      const el = h('div', { class: `setting toggle ${s[key] ? 'on' : ''}` }, h('span', null, label, h('small', null, hint)), h('i'));
      bindTap(el, () => { s[key] = !s[key]; el.classList.toggle('on', s[key]); app.applySettings(); app.saveProfile(); });
      return el;
    };
    root.appendChild(h('div', { class: 'page settings' },
      h('div', { class: 'hud' }, btn('‹ Back', () => (app.run && app.run.phase !== 'over' ? app.goRun() : app.go('title')), 'ghost small')),
      h('h2', null, 'Settings'),
      slider('Music', 'music'),
      slider('Sound effects', 'sfx'),
      toggle('Haptics', 'haptics', 'Vibration feedback'),
      toggle('Reduce motion', 'reduceMotion', 'Less shake and fewer particles'),
      toggle('Fast turns', 'fast', 'Speed up creature and card animations'),
      btn('How to Play', () => howToModal(), 'wide'),
      btn('Replay intro', () => app.go('intro'), 'wide ghost'),
      btn('Reset all progress', () => confirmModal('Reset everything?', 'This erases unlocks, lore, records and any saved run. It cannot be undone.', 'Erase', async () => { await app.resetProgress(); app.go('title'); }, true), 'wide danger'),
      h('div', { class: 'credits' },
        h('b', null, TITLE),
        h('p', null, 'Design, code, art and audio generated procedurally for this build. Fonts: Bungee, Rubik, Space Mono (SIL Open Font License).'),
        h('p', null, `v${VERSION}`),
      ),
    ));
  }
}

export class ArchiveScreen implements Screen {
  app: App;
  tab: Tab;
  private watch: IntersectionObserver | null = null;
  private timers = new Map<Element, number>();
  constructor(app: App) {
    this.app = app;
    this.tab = (Object.keys(TABS) as Tab[]).find((t) => freshIn(app, t)) ?? 'packets';
  }
  unmount() { this.unwatch(); }
  private unwatch() {
    this.watch?.disconnect();
    this.watch = null;
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
  }
  /** Put a dot on something new. It stays for this visit, and is gone the next time once it has really been on screen. */
  private mark(el: HTMLElement, key: string) {
    const p = this.app.profile;
    if (!p.fresh.includes(key)) return el;
    el.classList.add('has-dot');
    el.appendChild(dot());
    this.watch ??= new IntersectionObserver((list) => {
      for (const e of list) {
        clearTimeout(this.timers.get(e.target));
        if (!e.isIntersecting) continue;
        this.timers.set(e.target, window.setTimeout(() => {
          const k = (e.target as HTMLElement).dataset.new;
          p.fresh = p.fresh.filter((x) => x !== k);
          this.app.saveProfile();
        }, 700));
      }
    }, { threshold: 0.6 });
    el.dataset.new = key;
    this.watch.observe(el);
    return el;
  }
  mount(root: HTMLElement) {
    const app = this.app;
    const p = app.profile;
    const page = h('div', { class: 'page archive' });
    root.appendChild(page);
    const render = () => {
      page.innerHTML = '';
      this.unwatch();
      const tabs = h('div', { class: 'tabs' }, (Object.keys(TABS) as Tab[]).map((t) => btn([t[0].toUpperCase() + t.slice(1), freshIn(app, t) ? dot() : null], () => { this.tab = t; render(); }, this.tab === t ? 'tab on has-dot' : 'tab has-dot')));
      const body = h('div', { class: 'archive-body' });
      if (this.tab === 'packets') {
        body.appendChild(h('p', { class: 'muted' }, `Data packets lie about in the caves. Together they say who lives down here, and why your phone works. ${p.lore.length}/${ALL_LORE.length} recovered.`));
        for (let s = 0; s < STRATA.length; s++) {
          const entries = ALL_LORE.filter((l) => l.stratum === s);
          body.appendChild(h('h4', null, STRATA[s].name, h('small', null, ` ${entries.filter((l) => p.lore.includes(l.id)).length}/${entries.length}`)));
          for (const l of entries) {
            const have = p.lore.includes(l.id);
            const el = h('div', { class: `lore-item ${have ? '' : 'locked'} k-${l.kind}` }, h('small', null, have ? `${l.kind} · ${l.from}` : 'not recovered'), h('b', null, have ? l.title : '▒▒▒▒▒▒ ▒▒▒▒'));
            if (have) bindTap(el, () => { const m = modal(h('div', { class: 'lore-read' }, h('small', null, l.from), h('h3', null, l.title), h('pre', null, l.body), btn('Close', () => m.close(), 'ghost wide'))); });
            body.appendChild(this.mark(el, `lore:${l.id}`));
          }
        }
      } else if (this.tab === 'creatures') {
        body.appendChild(h('p', { class: 'muted' }, `Defeat or photograph a creature to file it. ${p.guide.length}/${CREATURE_LIST.length} documented.`));
        for (const d of CREATURE_LIST) body.appendChild(p.guide.includes(d.id) ? this.mark(mobInfo(d.id, true), `creature:${d.id}`) : h('div', { class: 'info-block locked' }, h('b', null, d.boss ? '??? (a warden)' : '??? (undocumented)')));
      } else if (this.tab === 'cards') {
        body.appendChild(h('p', { class: 'muted' }, `Cards of one colour work together, and some pairs fuse. ${p.fusions.length}/${FUSIONS.length} fusions discovered.`));
        const order = [...CARD_LIST].sort((a, b) => FAM_ORDER.indexOf(a.fam) - FAM_ORDER.indexOf(b.fam) || Number(!!a.from) - Number(!!b.from));
        body.append(h('div', { class: 'info-block' }, h('b', null, 'Second card of a colour in a turn'), chainLegend()), h('div', { class: 'info-block' }, h('b', null, 'Linked diamonds'), fuseLegend()));
        let fam = '', grid = h('div');
        for (const d of order) {
          if (d.fam !== fam) {
            fam = d.fam;
            body.append(h('h4', { style: `color:${FAMILIES[d.fam].color}` }, FAMILIES[d.fam].name), grid = h('div', { class: 'card-grid' }));
          }
          if (d.from && !p.fusions.includes(d.id)) {
            grid.appendChild(cardBack({ fam: d.fam, from: d.from, hint: `${CARDS[d.from[0]].name} + ${CARDS[d.from[1]].name}` }));
            continue;
          }
          const locked = d.locked && !p.cards.includes(d.id);
          grid.appendChild(locked ? cardBack({ fam: d.fam, hint: UNLOCK_HINT[d.id] }) : this.mark(cardCard(d.id, false, { onTap: () => showCard(d.id, false, p.fusions) }), `card:${d.id}`));
        }
      } else if (this.tab === 'apps') {
        body.appendChild(h('p', { class: 'muted' }, 'Apps are passive: installed once, always on. Find one again to raise its level. Tap one to see every level.'));
        const grid = h('div', { class: 'card-grid' });
        body.appendChild(grid);
        for (const d of APP_LIST) {
          const locked = d.locked && !p.apps.includes(d.id);
          grid.appendChild(locked ? cardBack({ hint: UNLOCK_HINT[d.id] }) : this.mark(appCard(d.id, { onTap: () => showApp(d.id) }), `app:${d.id}`));
        }
      } else {
        const rec = (k: string, v: string | number) => h('div', null, h('small', null, k), h('b', null, v));
        body.appendChild(h('div', { class: 'stats' },
          rec('Descents', p.runs), rec('Surfaced', p.wins), rec('Deepest', p.deepest >= 5 ? 'The Core ✓' : STRATA[Math.min(p.deepest, 4)].name),
          rec('Best score', p.bestScore), rec('Packets', `${p.lore.length}/${ALL_LORE.length}`), rec('Highest', PATCHES[p.maxPatch].name),
        ));
        body.appendChild(h('h4', null, 'Times surfaced'));
        for (const t of EXPLORERS) body.appendChild(h('div', { class: 'line' }, h('span', null, `${t.name}, ${t.title}`), h('b', null, p.explorerWins[t.id] ?? 0)));
      }
      page.append(h('div', { class: 'hud' }, btn('‹ Back', () => app.go('title'), 'ghost small')), h('h2', null, 'The Archive'), tabs, body);
    };
    render();
  }
}
