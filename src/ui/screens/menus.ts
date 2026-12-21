import type { App, Screen } from '../app';
import { TECHS } from '../../core/content/technicians';
import { ALL_LORE, LORE } from '../../core/content/lore';
import { STRATA } from '../../core/content/strata';
import { PARTS } from '../../core/content/parts';
import { FIRMWARE } from '../../core/content/firmware';
import { SUBS } from '../../core/content/subscribers';
import { PATCHES } from '../../core/run';
import { todayKey } from '../../core/meta';
import { fmtData } from '../../core/format';
import { hashString } from '../../core/rng';
import { audio } from '../../audio/audio';
import { EDITION, hasFullGame } from '../../platform/store';
import { h, btn, confirmModal, modal, sleep, bindTap } from '../dom';
import { partInfo, fwInfo, subInfo, howToModal } from '../common';
import { iconURL } from '../../render/icons';

const VERSION = '1.0.0';

/** Animated title backdrop: drifting motes and slow Wi-Fi pulses in the dark. */
function backdrop(): { el: HTMLCanvasElement; stop: () => void } {
  const cv = document.createElement('canvas');
  cv.className = 'backdrop';
  const c = cv.getContext('2d')!;
  let raf = 0;
  const motes = Array.from({ length: 60 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() * 2 + 0.5, v: Math.random() * 0.02 + 0.005 }));
  const t0 = performance.now();
  const loop = () => {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = cv.clientWidth, hh = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, hh);
    const t = (performance.now() - t0) / 1000;
    // pulses from below
    for (let k = 0; k < 4; k++) {
      const p = ((t * 0.18 + k / 4) % 1);
      c.strokeStyle = `rgba(61,245,255,${(1 - p) * 0.22})`;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(w / 2, hh * 1.05, p * hh * 0.95, Math.PI * 1.1, Math.PI * 1.9);
      c.stroke();
    }
    for (const m of motes) {
      m.y -= m.v / 60;
      if (m.y < -0.05) { m.y = 1.05; m.x = Math.random(); }
      c.fillStyle = `rgba(255,195,90,${0.25 + 0.25 * Math.sin(t * 2 + m.x * 10)})`;
      c.fillRect(m.x * w, m.y * hh, m.s, m.s);
    }
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return { el: cv, stop: () => cancelAnimationFrame(raf) };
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
        h('div', { class: 'logo-bars' }, [1, 2, 3, 4, 5].map((i) => h('i', { style: `--i:${i}` }))),
        h('h1', null, 'SUBTERRA', h('span', null, 'NET')),
        h('p', null, 'Wi-Fi at the center of the Earth'),
      ),
      h('div', { class: 'menu' },
        run ? btn(h('span', null, 'Continue', h('small', null, `${run.daily ? 'Daily · ' : ''}${STRATA[Math.min(run.stratum, 4)].name}`)), () => app.goRun(), 'primary wide') : null,
        btn('New Descent', () => {
          if (run) confirmModal('Abandon current run?', 'Starting a new descent ends your saved run.', 'Abandon', () => { app.abandonRun(); app.go('setup'); }, true);
          else app.go(p.introSeen ? 'setup' : 'intro');
        }, run ? 'wide' : 'primary wide'),
        btn(h('span', null, 'Daily Descent', h('small', null, p.dailyBest[daily] ? `Today’s best ${fmtData(p.dailyBest[daily])}` : 'Same seed for everyone today')), () => {
          const start = () => {
            const techs = TECHS.map((t) => t.id);
            app.startRun({ tech: techs[hashString(daily) % techs.length], daily, patch: 1 });
          };
          if (run) confirmModal('Abandon current run?', 'Starting the Daily ends your saved run.', 'Abandon', () => { app.abandonRun(); start(); }, true);
          else start();
        }, 'wide', !full || !p.tutorialDone),
        h('div', { class: 'row' },
          btn('Archive', () => app.go('archive'), 'ghost'),
          btn('Settings', () => app.go('settings'), 'ghost'),
        ),
      ),
      h('div', { class: 'foot' }, `v${VERSION}${EDITION === 'freemium' && !p.full ? ' · Free edition' : ''} · ${p.wins} reboot${p.wins === 1 ? '' : 's'} · ${p.lore.length}/${ALL_LORE.length} packets`),
    ));
    root.addEventListener('pointerdown', () => audio.unlock(), { once: true });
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
      ['sys', 'FRIDAY 4:58 PM · last install of the week'],
      ['sys', 'The ground under the Henderson driveway opens.'],
      ['sys', '…'],
      ['sys', 'You wake up very, very far down.'],
      ['sys', '📶 1 network found: MOHO_PUBLIC — 5 bars'],
      ['them', 'u/tinroof_tilly: is that… a TECHNICIAN?? with a LANYARD???'],
      ['them', 'Scrap Guild: Technician. The Signal is failing. District after district is going dark.'],
      ['them', 'Scrap Guild: We call it the Great Buffering. Nobody down here knows how to fix a network. We’ve never had to.'],
      ['them', 'Scrap Guild: The Signal comes from the Core. If you want to go home, you’ll have to go down first.'],
      ['me', 'Have you tried turning it off and on again?'],
      ['them', 'Scrap Guild: …turning WHAT off?'],
    ];
    const feed = h('div', { class: 'chat' });
    const skip = btn('Skip', () => done(), 'ghost small skip');
    const page = h('div', { class: 'page intro' }, h('div', { class: 'phone' }, h('div', { class: 'phone-top' }, h('span', null, 'MOHO_PUBLIC'), h('span', { class: 'sig' }, '▂▃▅▆█')), feed), skip);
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
      feed.appendChild(btn('Pick up your toolbox', () => done(), 'primary wide'));
      feed.scrollTop = feed.scrollHeight;
    })();
  }
}

export class SetupScreen implements Screen {
  app: App;
  tech = 'intern';
  patch = 0;
  constructor(app: App) { this.app = app; }
  mount(root: HTMLElement) {
    const app = this.app;
    app.menuTheme();
    const p = app.profile;
    const full = hasFullGame(p.full);
    this.patch = Math.min(p.maxPatch, this.patch);
    const page = h('div', { class: 'page setup' });
    root.appendChild(page);
    const render = () => {
      page.innerHTML = '';
      const list = h('div', { class: 'techs' });
      for (const t of TECHS) {
        const unlocked = p.unlockedTechs.includes(t.id) && (full || t.id === 'intern');
        const el = h('div', { class: `tech ${this.tech === t.id ? 'sel' : ''} ${unlocked ? '' : 'locked'}`, style: `--c:${t.color}` },
          h('div', { class: 'tech-badge' }, t.title.replace('The ', '')[0]),
          h('div', null,
            h('b', null, unlocked ? t.name : '???'), h('small', null, t.title),
            h('p', null, unlocked ? t.passive : (full ? `Locked — ${t.unlock}` : 'Full Connection required')),
            unlocked ? h('div', { class: 'kit-preview' }, [...new Set(t.kit)].map((k) => h('img', { src: iconURL('part', k, 48), alt: PARTS[k].name, title: PARTS[k].name }))) : null,
          ),
        );
        if (unlocked) bindTap(el, () => { this.tech = t.id; render(); });
        list.appendChild(el);
      }
      const tech = TECHS.find((t) => t.id === this.tech)!;
      page.append(
        h('div', { class: 'hud' }, btn('‹ Back', () => app.go('title'), 'ghost small')),
        h('h2', null, 'Choose your technician'),
        list,
        p.maxPatch > 0 ? h('div', { class: 'patch' },
          h('small', null, 'Firmware version (difficulty)'),
          h('div', { class: 'patch-row' },
            btn('−', () => { this.patch = Math.max(0, this.patch - 1); render(); }, 'small', this.patch === 0),
            h('b', null, PATCHES[this.patch].name),
            btn('+', () => { this.patch = Math.min(p.maxPatch, this.patch + 1); render(); }, 'small', this.patch >= p.maxPatch),
          ),
          h('p', { class: 'muted' }, this.patch === 0 ? PATCHES[0].text : PATCHES.slice(1, this.patch + 1).map((x) => x.text).join(' ')),
        ) : '',
        h('p', { class: 'muted bio' }, tech.bio),
        btn('Descend', () => app.startRun({ tech: this.tech, patch: this.patch }), 'primary wide big'),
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
    const toggle = (label: string, key: 'haptics' | 'reduceMotion' | 'fastPing', hint: string) => {
      const el = h('div', { class: `setting toggle ${s[key] ? 'on' : ''}` }, h('span', null, label, h('small', null, hint)), h('i'));
      bindTap(el, () => { s[key] = !s[key]; el.classList.toggle('on', s[key]); app.applySettings(); app.saveProfile(); });
      return el;
    };
    root.appendChild(h('div', { class: 'page settings' },
      h('div', { class: 'hud' }, btn('‹ Back', () => (app.run && app.run.phase === 'job' ? app.goRun() : app.go('title')), 'ghost small')),
      h('h2', null, 'Settings'),
      slider('Music', 'music'),
      slider('Sound effects', 'sfx'),
      toggle('Haptics', 'haptics', 'Vibration feedback'),
      toggle('Reduce motion', 'reduceMotion', 'Less shake and fewer particles'),
      toggle('Fast pings', 'fastPing', 'Speed up payout animations'),
      btn('How to Play', () => howToModal(), 'wide'),
      btn('Replay intro', () => app.go('intro'), 'wide ghost'),
      btn('Reset all progress', () => confirmModal('Reset everything?', 'This erases unlocks, lore, records and any saved run. It cannot be undone.', 'Erase', async () => { await app.resetProgress(); app.go('title'); }, true), 'wide danger'),
      h('div', { class: 'credits' },
        h('b', null, 'SUBTERRANET'),
        h('p', null, 'Design, code, art and audio generated procedurally for this build. Fonts: Bungee, Rubik, Space Mono (SIL Open Font License).'),
        h('p', null, `v${VERSION}`),
      ),
    ));
  }
}

export class ArchiveScreen implements Screen {
  app: App;
  tab: 'lore' | 'parts' | 'firmware' | 'locals' | 'records' = 'lore';
  constructor(app: App) { this.app = app; }
  mount(root: HTMLElement) {
    const app = this.app;
    const p = app.profile;
    const page = h('div', { class: 'page archive' });
    root.appendChild(page);
    const render = () => {
      page.innerHTML = '';
      const tabs = h('div', { class: 'tabs' }, (['lore', 'parts', 'firmware', 'locals', 'records'] as const).map((t) => btn(t[0].toUpperCase() + t.slice(1), () => { this.tab = t; render(); }, this.tab === t ? 'tab on' : 'tab')));
      const body = h('div', { class: 'archive-body' });
      if (this.tab === 'lore') {
        for (let s = 0; s < STRATA.length; s++) {
          const entries = ALL_LORE.filter((l) => l.stratum === s);
          body.appendChild(h('h4', null, STRATA[s].name, h('small', null, ` ${entries.filter((l) => p.lore.includes(l.id)).length}/${entries.length}`)));
          for (const l of entries) {
            const have = p.lore.includes(l.id);
            const el = h('div', { class: `lore-item ${have ? '' : 'locked'} k-${l.kind}` }, h('small', null, have ? `${l.kind} · ${l.from}` : 'encrypted'), h('b', null, have ? l.title : '▒▒▒▒▒▒ ▒▒▒▒'));
            if (have) bindTap(el, () => { const m = modal(h('div', { class: 'lore-read' }, h('small', null, l.from), h('h3', null, l.title), h('pre', null, l.body), btn('Close', () => m.close(), 'ghost wide'))); });
            body.appendChild(el);
          }
        }
        body.prepend(h('p', { class: 'muted' }, `Find data caches in the dark to recover packets. ${p.lore.length}/${ALL_LORE.length} recovered. Story packets: ${LORE.length}.`));
      } else if (this.tab === 'parts') {
        for (const id of Object.keys(PARTS)) {
          const locked = PARTS[id].locked && !p.unlockedParts.includes(id);
          body.appendChild(locked ? h('div', { class: 'info-block locked' }, h('b', null, '??? (locked part)')) : partInfo(id));
        }
      } else if (this.tab === 'firmware') {
        for (const id of Object.keys(FIRMWARE)) {
          const locked = FIRMWARE[id].locked && !p.unlockedFirmware.includes(id);
          body.appendChild(locked ? h('div', { class: 'info-block locked' }, h('b', null, '??? (locked firmware)')) : fwInfo(id));
        }
      } else if (this.tab === 'locals') {
        for (const id of Object.keys(SUBS)) body.appendChild(subInfo(id));
      } else {
        const rec = (k: string, v: string | number) => h('div', null, h('small', null, k), h('b', null, v));
        body.appendChild(h('div', { class: 'stats' },
          rec('Runs', p.runs), rec('Reboots (wins)', p.wins), rec('Deepest', p.deepest >= 5 ? 'The Core ✓' : STRATA[Math.min(p.deepest, 4)].name),
          rec('Best ping', fmtData(p.bestPing)), rec('Best run', fmtData(p.bestRunData)), rec('Highest patch', PATCHES[p.maxPatch].name),
        ));
        body.appendChild(h('h4', null, 'Technician wins'));
        for (const t of TECHS) body.appendChild(h('div', { class: 'line' }, h('span', null, `${t.name} — ${t.title}`), h('b', null, p.techWins[t.id] ?? 0)));
      }
      page.append(h('div', { class: 'hud' }, btn('‹ Back', () => app.go('title'), 'ghost small')), h('h2', null, 'The Archive'), tabs, body);
    };
    render();
  }
}
