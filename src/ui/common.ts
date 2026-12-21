import type { App } from './app';
import type { CardInst, RunState } from '../core/types';
import { PARTS, partText, partCost } from '../core/content/parts';
import { FIRMWARE } from '../core/content/firmware';
import { SUBS } from '../core/content/subscribers';
import { STRATA } from '../core/content/strata';
import { plan, CORE, stratumIndex } from '../core/run';
import { iconURL } from '../render/icons';
import { h, btn, modal } from './dom';

export const Q = '◆';

export function quartz(n: number) {
  return h('span', { class: 'quartz' }, `${Q}${n}`);
}

export function repHearts(run: RunState) {
  const out = h('span', { class: 'rep', 'aria-label': `Reputation ${run.rep} of ${run.maxRep}` });
  for (let i = 0; i < run.maxRep; i++) out.appendChild(h('i', { class: i < run.rep ? 'on' : '' }));
  return out;
}

export function costPips(n: number) {
  const el = h('span', { class: 'pips' });
  if (n === 0) el.appendChild(h('b', { class: 'free' }, '0'));
  for (let i = 0; i < n; i++) el.appendChild(h('b', null, '⚡'));
  return el;
}

export function partCard(part: string, up = false, opts: { compact?: boolean; onTap?: () => void; cls?: string; price?: number } = {}) {
  const p = PARTS[part];
  return h('div', { class: `card r-${p.rarity} ${opts.compact ? 'compact' : ''} ${opts.cls ?? ''}`, onTap: opts.onTap },
    h('div', { class: 'card-cost' }, costPips(partCost(part, up))),
    h('img', { class: 'card-icon', src: iconURL('part', part, 112), alt: '' }),
    h('div', { class: 'card-name' }, p.name, up ? h('span', { class: 'up' }, '+') : null),
    opts.compact ? null : h('div', { class: 'card-text' }, partText(part, up)),
    opts.price !== undefined ? h('div', { class: 'card-price' }, `${Q}${opts.price}`) : null,
  );
}

export function fwCard(id: string, opts: { onTap?: () => void; cls?: string; price?: number } = {}) {
  const f = FIRMWARE[id];
  return h('div', { class: `card fw r-${f.rarity} ${opts.cls ?? ''}`, onTap: opts.onTap },
    h('img', { class: 'card-icon', src: iconURL('chip', id, 112, f.rarity), alt: '' }),
    h('div', { class: 'card-name' }, f.name),
    h('div', { class: 'card-text' }, f.text),
    opts.price !== undefined ? h('div', { class: 'card-price' }, `${Q}${opts.price}`) : null,
  );
}

export function partInfo(part: string, up = false) {
  const p = PARTS[part];
  return h('div', { class: 'info-block' },
    h('div', { class: 'info-head' },
      h('img', { src: iconURL('part', part, 96), alt: '' }),
      h('div', null, h('b', null, p.name, up ? '+' : ''), h('small', null, `${p.rarity} · ${p.kind === 'tx' ? 'transmitter' : p.kind}`)),
      costPips(partCost(part, up)),
    ),
    h('p', null, partText(part, up)),
    h('p', { class: 'flavor' }, p.flavor),
  );
}

export function fwInfo(id: string) {
  const f = FIRMWARE[id];
  return h('div', { class: 'info-block' },
    h('div', { class: 'info-head' }, h('img', { src: iconURL('chip', id, 96, f.rarity), alt: '' }), h('div', null, h('b', null, f.name), h('small', null, `${f.rarity} firmware`))),
    h('p', null, f.text),
    h('p', { class: 'flavor' }, f.flavor),
  );
}

export function subInfo(id: string) {
  const s = SUBS[id];
  return h('div', { class: 'info-block' },
    h('div', { class: 'info-head' }, h('img', { src: iconURL('sub', id, 96), alt: '' }), h('div', null, h('b', null, s.name), h('small', null, `rate ${s.rate}${s.minBars ? ` · needs ${s.minBars}+ bars` : ''}`))),
    h('p', null, s.text),
    h('p', { class: 'flavor' }, `“${s.quotes[0]}”`),
  );
}

export function showFirmware(id: string) {
  const m = modal(h('div', null, fwInfo(id), btn('Close', () => m.close(), 'ghost wide')));
}

export function fwStrip(run: RunState) {
  const el = h('div', { class: 'fw-strip' });
  for (let i = 0; i < run.fwSlots; i++) {
    const id = run.firmware[i];
    if (id) el.appendChild(h('img', { class: 'chip', src: iconURL('chip', id, 64, FIRMWARE[id].rarity), alt: FIRMWARE[id].name, onTap: () => showFirmware(id) }));
    else el.appendChild(h('span', { class: 'chip empty' }));
  }
  return el;
}

/** Kit viewer. With pick, tapping a part calls pick(uid). */
export function kitModal(kit: CardInst[], opts: { title?: string; pick?: (c: CardInst) => void; filter?: (c: CardInst) => boolean; note?: string } = {}) {
  const sorted = [...kit].sort((a, b) => a.part.localeCompare(b.part) || Number(!!a.up) - Number(!!b.up));
  const grid = h('div', { class: 'card-grid' });
  for (const c of sorted) {
    const ok = !opts.filter || opts.filter(c);
    grid.appendChild(partCard(c.part, c.up, {
      cls: ok ? '' : 'disabled',
      onTap: opts.pick && ok ? () => { m.close(); opts.pick!(c); } : () => {},
    }));
  }
  const m = modal(
    h('div', { class: 'kit-modal' },
      h('h3', null, opts.title ?? `Your Kit (${kit.length})`),
      opts.note ? h('p', { class: 'muted' }, opts.note) : null,
      grid,
      btn(opts.pick ? 'Cancel' : 'Close', () => m.close(), 'ghost wide'),
    ),
    { cls: 'tall' },
  );
  return m;
}

/** Firmware replacement picker when slots are full. */
export function replaceFirmwareModal(run: RunState, incoming: string, onPick: (idx: number) => void) {
  const list = h('div', { class: 'card-grid' });
  run.firmware.forEach((id, i) => list.appendChild(fwCard(id, { onTap: () => { m.close(); onPick(i); } })));
  const m = modal(h('div', { class: 'kit-modal' },
    h('h3', null, 'Firmware slots full'),
    h('p', { class: 'muted' }, `Choose firmware to scrap for ${FIRMWARE[incoming].name}.`),
    list,
    btn('Cancel', () => m.close(), 'ghost wide'),
  ), { cls: 'tall' });
}

export function runHeader(app: App, opts: { menu?: () => void } = {}) {
  const run = app.run!;
  return h('div', { class: 'hud' },
    h('button', { class: 'icon-btn', 'aria-label': 'Menu', onTap: opts.menu ?? (() => pauseMenu(app)) }, h('span', { class: 'burger' })),
    h('div', { class: 'hud-mid' }, repHearts(run), quartz(run.quartz)),
    h('button', { class: 'icon-btn kit-btn', 'aria-label': 'Kit', onTap: () => kitModal(run.kit) }, h('img', { src: iconURL('part', 'router', 64), alt: '' }), h('span', null, run.kit.length)),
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
        h('li', null, h('b', null, 'Build only where there’s signal. '), 'Parts go on glowing cells. Transmitters spread the glow further.'),
        h('li', null, h('b', null, 'Bars = money. '), 'Each subscriber pays its rate × the bars it receives (max 5). Some need a minimum.'),
        h('li', null, h('b', null, 'Spend ⚡ Power, then PING. '), 'Every ping, the whole network pays out: total × Mult.'),
        h('li', null, h('b', null, 'Meet the Demand '), 'before you run out of pings. Miss it and you lose Reputation (♥).'),
        h('li', null, h('b', null, 'Reboot '), 'redraws your hand. Tap any cell to inspect it.'),
        h('li', null, h('b', null, 'Between jobs '), 'pick new parts, buy firmware at the Bazaar, and choose your route down.'),
      ),
      h('p', { class: 'muted' }, 'Tip: tap a card, tap a cell to preview the exact gain, tap again to build. You can also drag cards onto the board.'),
      btn('Got it', () => m.close(), 'primary wide'),
    ),
  );
}
