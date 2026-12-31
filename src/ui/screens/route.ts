import type { App, Screen } from '../app';
import type { CaveOption, RouteOption } from '../../core/types';
import { chooseOption, currentStep, CORE, SPRING_HEAL, stratumIndex } from '../../core/run';
import { wardenHp } from '../../core/cave';
import { QUIRKS, STRATA, type StratumDef } from '../../core/content/strata';
import { CREATURES } from '../../core/content/creatures';
import { iconURL } from '../../render/icons';
import { S5, rocks } from '../../render/svg';
import { TOKEN, type Token } from '../../render/tokens';
import { DOOR_TOP, DOOR_W, doorFrame, doorSVG, wardenSVG } from '../../render/doors';
import { regionSVG } from '../../render/regions';
import { audio } from '../../audio/audio';
import { haptic } from '../../platform/platform';
import { EDITION, FREE_STRATA, hasFullGame } from '../../platform/store';
import { h, btn } from '../dom';
import { hpText, runHeader, stepDots, Q } from '../common';

/** One line of the panel under a door. */
interface Row {
  icon: Token;
  tone: 'good' | 'bad' | 'none';
  label: string;
  text: string;
  extra?: string;
}

export const TWIST: Record<string, Row> = {
  packed: { icon: 'packed', tone: 'bad', label: 'CROWDED', text: '+2 creatures, more to find' },
  geodes: { icon: 'geodes', tone: 'good', label: 'GEODE VEIN', text: `Rock full of ${Q}` },
  dark: { icon: 'dark', tone: 'bad', label: 'THIN AIR', text: 'Lamp starts at −3 Light' },
  quiet: { icon: 'quiet', tone: 'good', label: 'QUIET', text: '1 creature fewer, less to find' },
  archive: { icon: 'archive', tone: 'good', label: 'LOST ARCHIVE', text: '+2 data packets' },
  wired: { icon: 'wired', tone: 'good', label: 'WELL KEPT', text: 'Relays start on' },
  unlit: { icon: 'unlit', tone: 'bad', label: 'BLACKOUT', text: 'Relays start off' },
  gate: { icon: 'gate', tone: 'bad', label: 'SEALED', text: 'Ladder needs every relay on' },
  cramped: { icon: 'cramped', tone: 'bad', label: 'TIGHT SQUEEZE', text: 'More rock in the way' },
  locals: { icon: 'locals', tone: 'good', label: 'FRIENDLY', text: 'Someone to meet inside' },
};

/** One joke per door, on a sticky note. */
export const NOTE: Record<string, string[]> = {
  packed: ['Standing', 'room only.'], geodes: ['Please do not', 'lick the walls.'], dark: ['Bring your', 'own air.'], quiet: ['Shh.'],
  archive: ['Overdue', 'since 1961.'], wired: ['Full bars!', 'You’re welcome.'], unlit: ['No bars. Sorry.'], gate: ['Definitely', 'not stuck.'],
  cramped: ['Breathe in.'], locals: ['Wipe your feet.'],
  bazaar: ['No refunds.'], spring: ['Towels are', 'a rumour.'], event: ['Not a scam.'],
  burrows: ['Nothing unusual.', 'Probably.'], commons: ['Mind the', 'spores.'], ministry: ['Please take', 'a number.'], choir: ['Quiet, please.'],
  sergeant: ['Mind the', 'walls.'], quorum: ['Motion to', 'eat you.'], boiler: ['Caution:', 'may be hot.'], echo: ['Hello?', 'Hello?'],
  hoarder: ['Returns: never.'], bloom: ['Meeting in', 'progress.'], auditor: ['You are being', 'assessed.'], silence: ['…'], root: ['Do not unplug.'],
};

function rows(o: RouteOption): Row[] {
  if (o.kind === 'bazaar') return [{ icon: 'bag', tone: 'good', label: `SPEND ${Q}`, text: 'Cards and apps' }, { icon: 'up', tone: 'good', label: 'OR', text: 'Eat, upgrade or fuse' }];
  if (o.kind === 'spring') return [{ icon: 'heart', tone: 'good', label: 'REST', text: `Heal ${SPRING_HEAL}` }, { icon: 'up', tone: 'good', label: 'OR', text: 'Upgrade or fuse' }];
  if (o.kind === 'event') return [{ icon: 'chat', tone: 'good', label: 'MEET', text: 'One of the locals' }, { icon: 'maybe', tone: 'none', label: 'COULD GO', text: 'Either way' }];
  const c = o as CaveOption;
  const tier = c.rewardTier[0].toUpperCase() + c.rewardTier.slice(1);
  return [
    { icon: c.rewardKind === 'app' ? 'app' : c.rewardTier, tone: 'good', label: 'YOU WIN', text: c.rewardKind === 'app' ? 'New app' : `${tier} card`, extra: c.bonusQuartz ? `${c.bonusQuartz > 0 ? '+' : '−'}${Q}${Math.abs(c.bonusQuartz)}` : undefined },
    c.quirk ? TWIST[c.quirk] : { icon: 'calm', tone: 'none', label: 'NO TWIST', text: 'Normal cave' },
  ];
}
const rowEl = (r: Row) => h('div', { class: `door-row ${r.tone}` }, h('i', { html: TOKEN[r.icon] }), h('div', null, h('small', null, r.label), h('b', null, r.text), r.extra ? h('b', { class: 'extra' }, r.extra) : null));

/** A cave name as two lines on a sign: the last one or two words go below. */
function signLines(name: string, def: StratumDef): string[] {
  const up = name.toUpperCase();
  const noun = def.noun.map((n) => n.toUpperCase()).find((n) => up.endsWith(' ' + n));
  return noun ? [up.slice(0, -noun.length - 1), noun] : [up];
}

/** Shown once on the way into each region: where you are, in one picture and one line. */
function regionTitle(app: App, root: HTMLElement, st: StratumDef) {
  const run = app.run!;
  let gone = false;
  const go = () => {
    if (gone) return;
    gone = true;
    run.flags['in:' + run.stratum] = 1;
    audio.sfx('select');
    app.saveRunNow();
    app.goRun();
  };
  root.appendChild(h('div', { class: 'region', onTap: go, role: 'button', 'aria-label': `${st.name}. ${st.line} Continue.` },
    h('div', { class: 'region-art', html: regionSVG(st) }),
    h('div', { class: 'region-text' },
      h('small', null, run.stratum > CORE ? `ENDLESS ${run.stratum - CORE}` : st.depth),
      h('h1', null, st.name),
      h('p', null, st.line),
      btn('Go on in', go, 'primary'),
    ),
  ));
}

export const RouteScreen = (app: App): Screen => {
  let watch: ResizeObserver | null = null;
  return {
    mount(root) {
      const run = app.run!;
      // paywall at the gate between the free strata and the rest
      if (EDITION === 'freemium' && run.stratum >= FREE_STRATA && !hasFullGame(app.profile.full) && !run.daily) {
        app.go('paywall');
        return;
      }
      const st = STRATA[run.stratum === CORE ? CORE : stratumIndex(run)];
      if (run.step === 0 && !run.flags['in:' + run.stratum]) return regionTitle(app, root, st);

      const step = currentStep(run);
      const boss = step === 'boss' ? CREATURES[(run.options[0] as CaveOption).boss ?? st.bosses[0]] : null;
      const bossHp = boss ? wardenHp(boss.id, run.stratum === CORE ? CORE : stratumIndex(run), run.patch) : 0;
      const wall = h('div', { class: 'route-wall' });
      const opts = h('div', { class: `options doors ${boss ? 'warden' : run.options.length === 1 ? 'one' : ''}` });
      const calm = app.profile.settings.fast || app.profile.settings.reduceMotion;
      let picked = false;
      const pick = (i: number, el: HTMLElement) => {
        if (picked) return;
        picked = true;
        audio.sfx('select');
        haptic.light();
        const go = () => {
          if (app.run !== run || run.phase !== 'route') return;
          chooseOption(run, i);
          app.saveRunNow();
          app.goRun();
        };
        if (calm) return go();
        el.classList.add('open');
        audio.sfx('whoosh');
        setTimeout(go, 380);
      };

      const arts: HTMLElement[] = [];
      run.options.forEach((o, i) => {
        const art = h('div', { class: 'door-art' });
        arts.push(art);
        let el: HTMLElement;
        if (boss) {
          const win: Row = run.stratum === CORE ? { icon: 'wired', tone: 'good', label: 'YOU WIN', text: 'The way out' } : { icon: 'app', tone: 'good', label: 'YOU WIN', text: 'New app' };
          el = h('div', { class: 'opt door boss', role: 'button', 'aria-label': `Warden: ${boss.name}, ${hpText(boss, bossHp)}. ${boss.text}`, onTap: () => pick(i, el) },
            art,
            h('div', { class: 'door-panel' },
              h('div', { class: 'door-pair' }, rowEl({ icon: 'skull', tone: 'bad', label: 'WARDEN', text: hpText(boss, bossHp) }), rowEl(win)),
              h('p', null, boss.text),
            ));
          el.style.setProperty('--frame', doorFrame({ kind: 'cave', region: st.id }));
        } else {
          const list = rows(o);
          const quirk = o.kind === 'cave' ? (o as CaveOption).quirk : undefined;
          const name = o.kind === 'cave' ? (o as CaveOption).name : { bazaar: 'The Bazaar', spring: 'Warm Spring', event: 'Unknown Caller' }[o.kind];
          el = h('div', { class: `opt door ${o.kind}`, role: 'button', 'aria-label': `${name}. ${list.map((r) => `${r.label}: ${r.text} ${r.extra ?? ''}`).join('. ')}${quirk ? `. ${QUIRKS[quirk].text}` : ''}`, onTap: () => pick(i, el) },
            art, h('div', { class: 'door-panel' }, list.map(rowEl)));
          el.style.setProperty('--frame', doorFrame({ kind: o.kind, region: st.id, quirk }));
        }
        opts.appendChild(el);
      });

      const page = h('div', { class: 'route' },
        wall,
        runHeader(app, { bare: true }),
        h('div', { class: 'route-title' }, h('h2', null, st.name), h('small', null, boss ? 'THE ONLY WAY ON' : step === 'cave' ? 'PICK A WAY DOWN' : 'PICK A STOP'), stepDots(run)),
        opts,
      );
      root.appendChild(page);

      /** Doors are as tall as the screen allows, so they are drawn once the screen has a size. */
      const draw = () => {
        const w = page.clientWidth, H = page.clientHeight;
        if (!w || !opts.clientWidth) return;
        page.classList.toggle('short', H < 740);
        const panel = opts.querySelector<HTMLElement>('.door-panel')!.offsetHeight;
        const room = opts.clientHeight - panel;
        arts.forEach((art, i) => {
          const px = art.clientWidth;
          const units = boss ? 360 : DOOR_W;
          const k = px / units;
          const height = Math.round(Math.max(190, Math.min(430, room / k - DOOR_TOP)));
          (art.parentElement as HTMLElement).style.setProperty('--k', `${k}px`);
          const o = run.options[i];
          if (boss) art.innerHTML = wardenSVG({ region: st.id, sign: boss.name.toUpperCase(), note: NOTE[boss.id], height, width: units, shadow: iconURL('mob', boss.id, 256) });
          else if (o.kind === 'cave') {
            const c = o as CaveOption;
            art.innerHTML = doorSVG({ kind: 'cave', region: st.id, quirk: c.quirk, sign: signLines(c.name, st), note: NOTE[c.quirk ?? st.id], height, id: `d${i}`, seed: c.seed });
          } else art.innerHTML = doorSVG({ kind: o.kind, region: st.id, sign: o.kind === 'event' ? ['UNKNOWN', 'CALLER'] : [o.kind === 'bazaar' ? 'THE BAZAAR' : 'WARM SPRING'], note: NOTE[o.kind], height, id: `d${i}`, seed: o.seed });
        });
        const box = page.getBoundingClientRect();
        const p0 = opts.querySelector('.door-panel')!.getBoundingClientRect();
        const floor = p0.top - box.top;
        wall.innerHTML = `<svg viewBox="0 0 ${w} ${H}" aria-hidden="true">${rocks(w, floor + 30, 7 + run.stratum * 13 + run.step, st.pal)}<path d="M0 ${floor}H${w}V${H}H0Z" fill="${st.pal.floor}"/><path d="M0 ${floor}H${w}" ${S5}/></svg>`;
      };
      draw();
      watch = new ResizeObserver(() => { if (!picked) draw(); });
      watch.observe(page);
    },
    unmount() { watch?.disconnect(); },
  };
};
