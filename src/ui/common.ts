import type { App } from './app';
import type { CardInst, RunState } from '../core/types';
import { CARDS, cardText, cardCost, cardRange } from '../core/content/cards';
import { APPS } from '../core/content/apps';
import { CREATURES } from '../core/content/creatures';
import { STRATA } from '../core/content/strata';
import { plan, CORE, stratumIndex } from '../core/run';
import { iconURL } from '../render/icons';
import { h, btn, modal } from './dom';

export const Q = '◆';
export const TITLE = 'MOHOLE';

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

export function cardCard(id: string, up = false, opts: { onTap?: () => void; cls?: string; price?: number } = {}) {
  const d = CARDS[id];
  return h('div', { class: `card r-${d.rarity} t-${d.type} ${opts.cls ?? ''}`, onTap: opts.onTap },
    h('div', { class: 'card-cost' }, costPips(cardCost(id, up))),
    h('img', { class: 'card-icon', src: iconURL('card', id, 128), alt: '' }),
    h('div', { class: 'card-name' }, d.name, up ? h('span', { class: 'up' }, '+') : null),
    h('div', { class: 'card-tag' }, cardTag(id, up)),
    h('div', { class: 'card-text' }, cardText(id, up)),
    opts.price !== undefined ? h('div', { class: 'card-price' }, `${Q}${opts.price}`) : null,
  );
}

export function appCard(id: string, opts: { onTap?: () => void; cls?: string; price?: number } = {}) {
  const d = APPS[id];
  return h('div', { class: `card app r-${d.rarity} ${opts.cls ?? ''}`, onTap: opts.onTap },
    h('img', { class: 'card-icon', src: iconURL('app', id, 128, d.rarity), alt: '' }),
    h('div', { class: 'card-name' }, d.name),
    h('div', { class: 'card-tag' }, 'App'),
    h('div', { class: 'card-text' }, d.text),
    opts.price !== undefined ? h('div', { class: 'card-price' }, `${Q}${opts.price}`) : null,
  );
}

export function cardInfo(id: string, up = false) {
  const d = CARDS[id];
  return h('div', { class: 'info-block' },
    h('div', { class: 'info-head' },
      h('img', { src: iconURL('card', id, 96), alt: '' }),
      h('div', null, h('b', null, d.name, up ? ' +' : ''), h('small', null, `${cardTag(id, up)} · ${cardCost(id, up)} Energy`)),
    ),
    h('p', null, cardText(id, up)),
    d.type === 'tech' ? h('p', { class: 'muted' }, 'Tech runs on signal: unplayable at 0 Bars.') : null,
    !up && CARDS[id].v[0] !== CARDS[id].v[1] ? h('p', { class: 'muted' }, `Upgraded: ${cardText(id, true)}`) : null,
    h('p', { class: 'flavor' }, d.flavor),
  );
}

export function appInfo(id: string) {
  const d = APPS[id];
  return h('div', { class: 'info-block' },
    h('div', { class: 'info-head' },
      h('img', { src: iconURL('app', id, 96, d.rarity), alt: '' }),
      h('div', null, h('b', null, d.name), h('small', { class: `r-${d.rarity}` }, `${d.rarity} app`)),
    ),
    h('p', null, d.text),
    h('p', { class: 'flavor' }, d.flavor),
  );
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

export function showApp(id: string) {
  const m = modal(h('div', null, appInfo(id), btn('Close', () => m.close(), 'ghost wide')));
}

export function showCard(id: string, up = false) {
  const m = modal(h('div', null, cardInfo(id, up), btn('Close', () => m.close(), 'ghost wide')));
}

export function appStrip(run: RunState) {
  const el = h('div', { class: 'app-strip' });
  for (let i = 0; i < run.appSlots; i++) {
    const id = run.apps[i];
    if (id) el.appendChild(h('img', { class: 'chip', src: iconURL('app', id, 64, APPS[id].rarity), alt: APPS[id].name, onTap: () => showApp(id) }));
    else el.appendChild(h('span', { class: 'chip empty' }));
  }
  return el;
}

/** Kit viewer. With pick, tapping a card calls pick(uid). */
export function kitModal(kit: CardInst[], opts: { title?: string; sub?: string; pick?: (uid: number) => void; filter?: (c: CardInst) => boolean } = {}) {
  const sorted = [...kit].sort((a, b) => CARDS[a.id].type.localeCompare(CARDS[b.id].type) || CARDS[a.id].name.localeCompare(CARDS[b.id].name));
  const grid = h('div', { class: 'card-grid' });
  for (const c of sorted) {
    const ok = !opts.filter || opts.filter(c);
    grid.appendChild(cardCard(c.id, c.up, {
      cls: ok ? '' : 'disabled',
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
  run.apps.forEach((id, i) => list.appendChild(appCard(id, { onTap: () => { m.close(); onPick(i); } })));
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
        h('li', null, h('b', null, 'Follow the signal. '), 'Relays in the walls fill the cave with the Hum. Tech cards hit harder the more Bars you stand in, and do nothing at 0.'),
        h('li', null, h('b', null, 'Read the cave. '), 'Creatures show what they will do next. Red cells cost you HP if you end the turn there. Nothing is hidden.'),
        h('li', null, h('b', null, 'Mind the lamp. '), 'Light burns down every turn. When it is gone, the dark starts taking HP.'),
        h('li', null, h('b', null, 'HP does not come back '), 'between caves. Springs, meals and a few cards are all you get.'),
      ),
      h('p', { class: 'muted' }, 'Tap anything on the board to see what it is. Tap a card twice to play it, or drag it onto its target.'),
      btn('Got it', () => m.close(), 'primary wide'),
    ),
  );
}
