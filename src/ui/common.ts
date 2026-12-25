import type { App } from './app';
import type { CardInst, RunState } from '../core/types';
import { CARDS, FAMILIES, cardText, cardCost, cardRange, partnersOf, partnerHeld, type Family } from '../core/content/cards';
import { APPS, appText } from '../core/content/apps';
import { CREATURES } from '../core/content/creatures';
import { STRATA } from '../core/content/strata';
import { plan, CORE, stratumIndex, appLevel, fusionsIn } from '../core/run';
import { iconURL, famURL, fuseURL } from '../render/icons';
import { audio } from '../audio/audio';
import { h, btn, modal } from './dom';

export const Q = '◆';
export const TITLE = 'DIMWIT';

export function quartz(n: number) {
  return h('span', { class: 'quartz' }, `${Q}${n}`);
}

export function hpPill(hp: number, max: number, block = 0) {
  const low = hp <= Math.ceil(max / 4);
  return h('span', { class: `hp ${low ? 'low' : ''}`, 'aria-label': `Health ${hp} of ${max}` },
    h('i', null), `${hp}`, h('small', null, `/${max}`),
    block > 0 ? h('span', { class: 'blk' }, `+${block}`) : null,
  );
}

export function costPips(n: number) {
  return h('span', { class: `cost ${n === 0 ? 'free' : ''}` }, String(n));
}

/** Short label under a card name: what it needs to work. */
export function cardTag(id: string, up?: boolean): string {
  const d = CARDS[id];
  const r = cardRange(id, up);
  const reach: Record<string, string> = {
    none: '', mob: `Range ${r}`, adjmob: 'Adjacent', strike: 'Adjacent', cell: `Range ${r}`, open: `Range ${r}`,
    line: `Line ${r}`, signal: 'In signal', relay: 'Any relay',
  };
  const parts = [d.type === 'tech' ? 'Tech' : 'Gear', id === 'translate' ? 'Range = Bars' : reach[d.target], d.exhaust ? 'One use per cave' : ''];
  return parts.filter(Boolean).join(' · ');
}

const famIcon = (fam: Family) => h('img', { class: 'fam', src: famURL(fam), alt: FAMILIES[fam].name });
export const famStyle = (fam?: Family) => (fam ? `--fam:${FAMILIES[fam].color}` : '');

/** The fusion mark for a card, given what else is in the kit. */
export function fuseIcon(id: string, kit: CardInst[] = []) {
  if (!partnersOf(id).length) return null;
  const held = !!partnerHeld(id, kit);
  return h('img', { class: `fuse-mark ${held ? 'held' : ''}`, src: fuseURL(id, held), alt: held ? 'Can fuse with a card you have' : 'Can fuse' });
}

/** `kit`: the cards already held, so the card can show whether its partner is among them. */
export function cardCard(id: string, up = false, opts: { onTap?: () => void; cls?: string; price?: number; kit?: CardInst[]; offer?: boolean } = {}) {
  const d = CARDS[id];
  const partner = opts.offer && opts.kit ? partnerHeld(id, opts.kit) : undefined;
  return h('div', { class: `card r-${d.rarity} t-${d.type} ${opts.cls ?? ''}`, style: famStyle(d.fam), onTap: opts.onTap },
    h('div', { class: 'card-cost' }, costPips(cardCost(id, up))),
    h('div', { class: 'card-marks' }, famIcon(d.fam), fuseIcon(id, opts.kit)),
    h('img', { class: 'card-icon', src: iconURL('card', id, 128), alt: '' }),
    h('div', { class: 'card-name' }, d.name, up ? h('span', { class: 'up' }, '+') : null),
    h('div', { class: 'card-tag' }, cardTag(id, up)),
    h('div', { class: 'card-text' }, cardText(id, up)),
    partner ? h('div', { class: 'card-fuse' }, `Fuses with your ${CARDS[partner].name}`)
      : opts.offer && partnersOf(id).length ? h('div', { class: 'card-fuse later' }, `Pairs with ${partnersOf(id).map((x) => CARDS[x.with].name).join(' or ')}`) : null,
    h('div', { class: 'card-foot' }, h('span', null, d.rarity === 'starter' ? 'basic' : d.rarity), opts.price !== undefined ? h('b', { class: 'card-price' }, `${Q}${opts.price}`) : null),
  );
}

/** `level`: shown as the level this card would leave you with. */
export function appCard(id: string, opts: { onTap?: () => void; cls?: string; price?: number; level?: number } = {}) {
  const d = APPS[id];
  const level = opts.level ?? 1;
  return h('div', { class: `card app r-${d.rarity} ${opts.cls ?? ''}`, style: famStyle(d.fam), onTap: opts.onTap },
    d.fam ? h('div', { class: 'card-marks' }, famIcon(d.fam)) : null,
    h('img', { class: 'card-icon', src: iconURL('app', id, 192), alt: '' }),
    h('div', { class: 'card-name' }, d.name),
    h('div', { class: 'card-tag' }, `${d.rarity} app${level > 1 ? ` · level ${level}` : ''}`),
    h('div', { class: 'card-text' }, appText(id, level)),
    h('div', { class: 'card-foot' }, h('span', null, 'Passive'), opts.price !== undefined ? h('b', { class: 'card-price' }, `${Q}${opts.price}`) : null),
  );
}

/** Partners by name, so you know what to look for; the result stays a secret until you have made it once. */
function fuseLines(id: string, known: string[]) {
  const d = CARDS[id];
  if (d.from) return h('p', { class: 'fuses' }, `Fused from ${CARDS[d.from[0]].name} + ${CARDS[d.from[1]].name}.`);
  const ps = partnersOf(id);
  return ps.length ? h('p', { class: 'fuses' }, fuseIcon(id), ' Fuses with ', ps.map((x, i) => [i ? ', or ' : '', h('b', null, CARDS[x.with].name), known.includes(x.into) ? ` into ${CARDS[x.into].name}` : '']), '.') : null;
}

/** The card itself, then what does not fit on it. */
export function cardInfo(id: string, up = false, known: string[] = []) {
  const d = CARDS[id];
  return h('div', { class: 'big-card', style: famStyle(d.fam) },
    cardCard(id, up),
    d.type === 'tech' ? h('p', { class: 'muted' }, 'Tech runs on signal: unplayable at 0 Bars.') : null,
    !up && cardText(id, true) !== cardText(id) ? h('p', { class: 'muted' }, `Upgraded: ${cardText(id, true)}`) : null,
    h('p', { class: 'fam-line' }, famIcon(d.fam), h('b', null, FAMILIES[d.fam].name), ` · second one in a turn: ${FAMILIES[d.fam].chain}.`),
    fuseLines(id, known),
    h('p', { class: 'flavor' }, d.flavor),
  );
}

export function appInfo(id: string, level = 0) {
  const d = APPS[id];
  return h('div', { class: 'big-card', style: famStyle(d.fam) },
    appCard(id, { level: level || 1 }),
    d.levels.length > 1 ? h('div', { class: 'levels' }, d.levels.map((t, i) => h('p', { class: level === i + 1 ? 'on' : 'muted' }, h('b', null, `Level ${i + 1}`), t))) : null,
    d.levels.length > 1 ? h('p', { class: 'muted' }, 'Find it again to raise its level.') : null,
    d.fam ? h('p', { class: 'fam-line' }, famIcon(d.fam), `Helps ${FAMILIES[d.fam].name} cards.`) : null,
    h('p', { class: 'flavor' }, d.flavor),
  );
}

/** A face-down card for something not found yet. `from`: the pair a hidden fusion is made of. */
export function cardBack(o: { fam?: Family; from?: [string, string]; hint: string }) {
  return h('div', { class: 'card back', style: famStyle(o.fam) },
    o.fam ? h('div', { class: 'card-marks' }, famIcon(o.fam)) : null,
    o.from ? h('img', { class: 'card-icon', src: fuseURL(o.from[0], false), alt: '' }) : h('div', { class: 'card-icon unknown' }, '?'),
    h('div', { class: 'card-name' }, '???'),
    h('div', { class: 'card-tag' }, o.from ? 'Not made yet' : 'Locked'),
    h('div', { class: 'card-text' }, o.hint),
  );
}

// ---------------- teaching: the same pictures in the lessons, How to Play and the Archive ----------------
export const chainLegend = () => h('div', { class: 'legend' }, (Object.keys(FAMILIES) as Family[]).map((f) =>
  h('div', { style: famStyle(f) }, famIcon(f), h('b', null, FAMILIES[f].name), h('span', null, FAMILIES[f].chain))));

export const fuseLegend = () => h('div', { class: 'legend' },
  h('div', { style: famStyle('force') }, h('img', { class: 'fuse-mark', src: fuseURL('pickaxe', false), alt: 'Hollow diamonds' }), h('span', null, 'Has a partner somewhere. The Archive lists every pair.')),
  h('div', { style: famStyle('force') }, h('img', { class: 'fuse-mark held', src: fuseURL('pickaxe', true), alt: 'Filled diamonds' }), h('span', null, 'You hold its partner. Ready to fuse.')));

const CHAIN_TEXT = 'Colour and symbol show what a card works with. Play two of one colour in a turn and the second sets off a bonus:';
const FUSE_TEXT = 'Some pairs of one colour fuse into a single, stronger card. Look for the linked diamonds:';
const FUSE_WHERE = 'Fuse at the Bazaar, or at a Warm Spring instead of resting. Both cards are used up.';

const LESSONS = {
  chain: () => [h('h3', null, 'Cards come in four colours'), h('p', null, CHAIN_TEXT), chainLegend()],
  fuse: () => [h('h3', null, 'Two cards can become one'),
    h('div', { class: 'fuse-eq', style: famStyle('force') }, (['pickaxe', '+', 'rebar', '=', 'jackhammer']).map((x) => (CARDS[x] ? h('img', { src: iconURL('card', x, 128), alt: CARDS[x].name }) : h('b', null, x)))),
    h('p', null, FUSE_TEXT), fuseLegend(), h('p', { class: 'muted' }, FUSE_WHERE)],
};
/** Show a lesson once per player, the first time it matters. */
export function lesson(app: App, id: keyof typeof LESSONS) {
  if (app.profile.tips.includes(id)) return;
  app.profile.tips.push(id);
  app.saveProfile();
  const m = modal(h('div', { class: 'lesson' }, LESSONS[id](), btn('Got it', () => m.close(), 'primary wide')));
}

export function mobInfo(id: string, known = true) {
  const d = CREATURES[id];
  return h('div', { class: 'info-block' },
    h('div', { class: 'info-head' },
      h('img', { src: iconURL('mob', id, 96), alt: '' }),
      h('div', null, h('b', null, d.name), h('small', null, `${d.hp} HP · hits for ${d.atk}${d.boss ? ' · Warden' : ''}`)),
    ),
    h('p', null, d.text),
    known ? h('p', { class: 'flavor' }, d.note) : h('p', { class: 'muted' }, 'Photograph one with Snapshot to file a field-guide entry.'),
  );
}

export function showApp(id: string, level = 0) {
  const m = modal(h('div', null, appInfo(id, level), btn('Close', () => m.close(), 'ghost wide')));
}

export function showCard(id: string, up = false, known: string[] = []) {
  const m = modal(h('div', null, cardInfo(id, up, known), btn('Close', () => m.close(), 'ghost wide')));
}

export function appStrip(run: RunState) {
  const el = h('div', { class: 'app-strip' });
  for (let i = 0; i < run.appSlots; i++) {
    const id = run.apps[i];
    if (id) el.appendChild(h('img', { class: 'chip', src: iconURL('app', id, 96), alt: APPS[id].name, onTap: () => showApp(id, appLevel(run, id)) }));
    else el.appendChild(h('span', { class: 'chip empty' }));
  }
  return el;
}

/** Kit viewer. With pick, tapping a card calls pick(uid). */
export function kitModal(kit: CardInst[], opts: { title?: string; sub?: string; pick?: (uid: number) => void; filter?: (c: CardInst) => boolean } = {}) {
  const sorted = [...kit].sort((a, b) => CARDS[a.id].fam.localeCompare(CARDS[b.id].fam) || CARDS[a.id].name.localeCompare(CARDS[b.id].name));
  const grid = h('div', { class: 'card-grid' });
  for (const c of sorted) {
    const ok = !opts.filter || opts.filter(c);
    grid.appendChild(cardCard(c.id, c.up, {
      cls: ok ? '' : 'disabled',
      kit,
      onTap: () => {
        if (opts.pick) { if (ok) { m.close(); opts.pick(c.uid); } } else showCard(c.id, c.up);
      },
    }));
  }
  const m = modal(h('div', { class: 'kit-modal' },
    h('h3', null, opts.title ?? `Your Kit (${kit.length})`),
    opts.sub ? h('p', { class: 'muted' }, opts.sub) : null,
    grid,
    btn(opts.pick ? 'Cancel' : 'Close', () => m.close(), 'ghost wide'),
  ), { cls: 'tall' });
  return m;
}

export function replaceAppModal(run: RunState, incoming: string, onPick: (idx: number) => void) {
  const list = h('div', { class: 'card-grid' });
  run.apps.forEach((id, i) => list.appendChild(appCard(id, { level: appLevel(run, id), onTap: () => { m.close(); onPick(i); } })));
  const m = modal(h('div', { class: 'kit-modal' },
    h('h3', null, 'Storage full'),
    h('p', { class: 'muted' }, `Choose an app to delete for ${APPS[incoming].name}.`),
    list,
    btn('Cancel', () => m.close(), 'ghost wide'),
  ), { cls: 'tall' });
}

export function runHeader(app: App, opts: { menu?: () => void } = {}) {
  const run = app.run!;
  const strip = appStrip(run);
  strip.prepend(h('small', { class: 'muted' }, 'APPS'));
  return h('div', { class: 'hud-wrap' },
    h('div', { class: 'hud' },
      h('button', { class: 'icon-btn', 'aria-label': 'Menu', onTap: opts.menu ?? (() => pauseMenu(app)) }, h('span', { class: 'burger' })),
      h('div', { class: 'hud-mid' }, hpPill(run.hp, run.maxHp), quartz(run.quartz)),
      h('button', { class: 'icon-btn kit-btn', 'aria-label': 'Kit', onTap: () => kitModal(run.kit) }, h('img', { src: iconURL('card', 'pickaxe', 64), alt: '' }), h('span', null, run.kit.length)),
    ),
    strip,
  );
}

export function stratumBanner(run: RunState) {
  const si = run.stratum === CORE ? CORE : stratumIndex(run);
  const st = STRATA[si];
  const steps = plan(run);
  const dots = h('div', { class: 'steps' }, steps.map((k, i) => h('i', { class: `${k} ${i < run.step ? 'done' : i === run.step ? 'now' : ''}` })));
  const label = run.stratum > CORE ? `Endless ${run.stratum - CORE}` : `Stratum ${['I', 'II', 'III', 'IV', 'V'][run.stratum]}`;
  return h('div', { class: 'banner' },
    h('div', { class: 'banner-top' }, h('span', { class: 'depth' }, `${label} · ${st.depth}`), dots),
    h('h2', null, st.name),
  );
}

export function pauseMenu(app: App) {
  const run = app.run;
  const m = modal(
    h('div', { class: 'menu-list' },
      h('h3', null, 'Paused'),
      btn('Resume', () => m.close(), 'primary wide'),
      run ? btn('View Kit', () => { m.close(); kitModal(run.kit); }, 'wide') : null,
      btn('How to Play', () => { m.close(); howToModal(); }, 'wide'),
      btn('Settings', () => { m.close(); app.go('settings'); }, 'wide'),
      btn('Save & Quit to Title', () => { m.close(); app.flushSave(); app.go('title'); }, 'wide ghost'),
    ),
  );
}

export function howToModal() {
  const m = modal(
    h('div', { class: 'howto' },
      h('h3', null, 'How to Play'),
      h('ol', null,
        h('li', null, h('b', null, 'Find the way down. '), 'Each cave is dark until you walk it. Tap a lit cell to move; every cell costs a Step. While nothing is awake you can tap farther: you keep walking, and the number on the cell is the Light it costs.'),
        h('li', null, h('b', null, 'Play your Kit. '), 'You draw 5 cards a turn and have 3 Energy. Gear works anywhere.'),
        h('li', null, h('b', null, 'Match colours. '), CHAIN_TEXT, chainLegend()),
        h('li', null, h('b', null, 'Fuse cards. '), FUSE_TEXT, fuseLegend(), FUSE_WHERE),
        h('li', null, h('b', null, 'Collect apps. '), 'Apps are passive: installed once, always on. Find the same one again and it gains a level.'),
        h('li', null, h('b', null, 'Follow the signal. '), 'Relays in the walls fill the cave with the Hum. Tech cards hit harder the more Bars you stand in, and do nothing at 0.'),
        h('li', null, h('b', null, 'Read the cave. '), 'Creatures show what they will do next. Red cells cost you HP if you end the turn there. Nothing is hidden.'),
        h('li', null, h('b', null, 'Mind the lamp. '), 'Light burns down every turn. When it is gone, the dark closes in from the edges, one ring a turn. Dark squares cost 1 HP to walk into and 1 to stop in, and relays go off in them.'),
        h('li', null, h('b', null, 'Clear the floor. '), 'The ground gives way where the last creature falls: a second way down.'),
        h('li', null, h('b', null, 'HP does not come back '), 'between caves. Springs, meals and a few cards are all you get.'),
      ),
      h('p', { class: 'muted' }, 'Tap anything on the board to see what it is. Tap a card twice to play it, or drag it onto its target.'),
      btn('Got it', () => m.close(), 'primary wide'),
    ),
  );
}

/** Pick a fusion, see exactly what it makes, and make it. `go` does the fusing and returns false if it could not. */
export function fuseModal(app: App, note: string, go: (into: string) => boolean) {
  const run = app.run!;
  const m = modal(h('div', { class: 'kit-modal fuse-modal' },
    h('h3', null, 'Fuse two cards'),
    h('p', { class: 'muted' }, note),
    h('div', { class: 'fuse-list' }, fusionsIn(run).map((f) => {
      const [a, b] = CARDS[f.into].from!;
      const isNew = !app.profile.fusions.includes(f.into) && !run.fused?.includes(f.into);
      return h('div', { class: 'fuse-row', style: famStyle(CARDS[f.into].fam) },
        h('div', { class: 'fuse-eq' },
          h('span', null, h('img', { src: iconURL('card', a, 96), alt: '' }), h('small', null, CARDS[a].name)), h('b', null, '+'),
          h('span', null, h('img', { src: iconURL('card', b, 96), alt: '' }), h('small', null, CARDS[b].name)),
        ),
        h('div', { class: 'fuse-out' },
          h('b', null, CARDS[f.into].name, f.up ? h('span', { class: 'up' }, '+') : null, isNew ? h('small', { class: 'new' }, 'NEW') : null),
          h('small', { class: 'muted' }, `${cardTag(f.into, f.up)} · ${cardCost(f.into, f.up)} Energy`),
          h('p', null, cardText(f.into, f.up)),
        ),
        btn('Fuse', () => {
          m.close();
          if (!go(f.into)) return;
          audio.sfx('score', 6);
          audio.sfx('mult');
          const done = modal(h('div', { class: 'fused-now', style: famStyle(CARDS[f.into].fam) },
            h('small', null, isNew ? 'NEW FUSION' : 'FUSED'), cardCard(f.into, f.up), h('p', { class: 'flavor' }, CARDS[f.into].flavor), btn('Take it', () => done.close(), 'primary wide')));
        }, 'primary fuse-go'),
      );
    })),
    btn('Not now', () => m.close(), 'ghost wide'),
  ), { cls: 'tall' });
}
