import type { App, Screen } from '../app';
import type { DistrictOption } from '../../core/types';
import { chooseOption, takeRewardPart, takeRewardFirmware, advance, shopBuy, shopReroll, shopRemove, shopUpgrade, leaveNode, springRest, springUpgrade, resolveEvent, eventChoiceAvailable, demandFor, currentStep, continueEndless, CORE, stratumIndex } from '../../core/run';
import { QUIRKS, BOSSES, STRATA } from '../../core/content/strata';
import { EVENT_BY_ID } from '../../core/content/events';
import { FIRMWARE } from '../../core/content/firmware';
import { PARTS } from '../../core/content/parts';
import { TECH_BY_ID } from '../../core/content/technicians';
import { LORE_BY_ID } from '../../core/content/lore';
import { fmtData } from '../../core/format';
import { audio } from '../../audio/audio';
import { haptic } from '../../platform/platform';
import { EDITION, FREE_STRATA, hasFullGame } from '../../platform/store';
import { h, btn, toast, sleep } from '../dom';
import { runHeader, stratumBanner, partCard, fwCard, kitModal, replaceFirmwareModal, fwStrip, Q } from '../common';

const simple = (fn: (app: App, root: HTMLElement) => void) => (app: App): Screen => ({ mount: (root) => fn(app, root) });

function nodeArt(kind: string) {
  const glyph: Record<string, string> = { bazaar: '⛺', event: '💬', spring: '♨' };
  return h('div', { class: `node-art ${kind}` }, glyph[kind] ?? '?');
}

export const RouteScreen = simple((app, root) => {
  const run = app.run!;
  // paywall at the gate between the free strata and the rest
  if (EDITION === 'freemium' && run.stratum >= FREE_STRATA && !hasFullGame(app.profile.full) && !run.daily) {
    app.go('paywall');
    return;
  }
  const step = currentStep(run);
  const opts = h('div', { class: 'options' });
  run.options.forEach((o, i) => {
    let card: HTMLElement;
    if (o.kind === 'district') {
      const d = o as DistrictOption;
      const boss = step === 'boss' ? (run.stratum === CORE ? BOSSES.root : BOSSES[STRATA[stratumIndex(run)].boss]) : null;
      const q = d.quirk ? QUIRKS[d.quirk] : null;
      card = h('div', { class: `opt district ${boss ? 'boss' : ''}` },
        boss ? h('div', { class: 'outage' }, '⚠ OUTAGE') : h('div', { class: 'kicker' }, 'District'),
        h('h3', null, d.name),
        boss ? h('p', null, boss.text) : q ? h('p', null, h('b', null, q.name), ' · ', q.text) : h('p', { class: 'muted' }, 'No complications. Probably.'),
        h('div', { class: 'opt-meta' },
          h('span', null, 'Demand ', h('b', null, fmtData(demandFor(run, { quirk: d.quirk, boss: boss?.id })))),
          h('span', { class: `rwd r-${d.rewardTier}` }, d.rewardKind === 'firmware' ? 'Firmware reward' : `${d.rewardTier} part`),
        ),
      );
    } else {
      const meta: Record<string, [string, string]> = {
        bazaar: ['The Bazaar', 'Buy parts and firmware. Remove or upgrade parts.'],
        event: ['Forum Thread', 'Someone on MohoBoard needs a technician. Or wants to sell you something.'],
        spring: ['Hot Spring', 'Rest (+1 ♥) or tinker (upgrade a part).'],
      };
      card = h('div', { class: `opt node ${o.kind}` }, nodeArt(o.kind), h('div', null, h('h3', null, meta[o.kind][0]), h('p', null, meta[o.kind][1])));
    }
    card.addEventListener('pointerup', () => {
      audio.unlock();
      audio.sfx('select');
      haptic.light();
      chooseOption(run, i);
      app.saveRunNow();
      app.goRun();
    });
    opts.appendChild(card);
  });
  const st = STRATA[run.stratum === CORE ? CORE : stratumIndex(run)];
  root.appendChild(h('div', { class: 'page route' },
    runHeader(app),
    stratumBanner(run),
    run.step === 0 ? h('p', { class: 'blurb' }, st.blurb) : null,
    h('p', { class: 'prompt' }, step === 'boss' ? 'An outage blocks the way down.' : step === 'job' ? 'Choose your next job.' : 'Choose a stop.'),
    opts,
    fwStrip(run),
  ));
});

export const RewardScreen = simple((app, root) => {
  const run = app.run!;
  const rw = run.reward!;
  const list = h('div', { class: 'breakdown' });
  const choices = h('div', { class: 'choices' });
  const cont = btn('Continue', () => {
    advance(run);
    app.saveRunNow();
    app.goRun();
  }, 'primary wide');
  const page = h('div', { class: 'page reward' },
    runHeader(app),
    h('h2', { class: rw.cleared ? 'good' : 'bad' }, rw.cleared ? (rw.isBoss ? 'Outage Resolved' : 'Job Complete') : 'Demand Missed'),
    list,
    choices,
  );
  root.appendChild(page);
  (async () => {
    for (const [label, q] of rw.breakdown) {
      list.appendChild(h('div', { class: 'line' }, h('span', null, label), q ? h('b', null, `+${Q}${q}`) : null));
      audio.sfx(q ? 'buy' : 'tap');
      await sleep(140);
    }
    list.appendChild(h('div', { class: 'line total' }, h('span', null, 'Total'), h('b', null, `+${Q}${rw.quartz}`)));
    await sleep(160);
    if (rw.picked || (!rw.parts.length && !rw.firmware.length)) {
      rw.picked = true;
      choices.appendChild(cont);
      return;
    }
    const done = () => {
      app.saveRunNow();
      choices.innerHTML = '';
      choices.appendChild(cont);
      page.querySelector('.hud')?.replaceWith(runHeader(app));
    };
    if (rw.parts.length) {
      choices.appendChild(h('p', { class: 'prompt' }, 'Add a part to your Kit'));
      const row = h('div', { class: 'card-row' });
      for (const id of rw.parts) row.appendChild(partCard(id, false, { onTap: () => { takeRewardPart(run, id); audio.sfx('buy'); done(); } }));
      choices.appendChild(row);
      choices.appendChild(btn(`Skip (+${Q}5)`, () => { takeRewardPart(run, null); done(); }, 'ghost'));
    } else {
      choices.appendChild(h('p', { class: 'prompt' }, 'Install firmware'));
      const row = h('div', { class: 'card-row' });
      for (const id of rw.firmware) {
        row.appendChild(fwCard(id, {
          onTap: () => {
            if (run.firmware.length >= run.fwSlots) {
              replaceFirmwareModal(run, id, (idx) => { takeRewardFirmware(run, id, idx); audio.sfx('buy'); done(); });
            } else {
              takeRewardFirmware(run, id);
              audio.sfx('buy');
              done();
            }
          },
        }));
      }
      choices.appendChild(row);
      choices.appendChild(btn(`Skip (+${Q}10)`, () => { takeRewardFirmware(run, null); done(); }, 'ghost'));
    }
  })();
});

export const ShopScreen = simple((app, root) => {
  const run = app.run!;
  const page = h('div', { class: 'page shop' });
  root.appendChild(page);
  const render = () => {
    const s = run.shop!;
    page.innerHTML = '';
    const items = h('div', { class: 'card-grid shop-grid' });
    s.items.forEach((it, i) => {
      const can = !it.sold && run.quartz >= it.price;
      const el = it.kind === 'part'
        ? partCard(it.id, false, { price: it.price, cls: it.sold ? 'sold' : can ? '' : 'poor' })
        : fwCard(it.id, { price: it.price, cls: it.sold ? 'sold' : can ? '' : 'poor' });
      el.addEventListener('pointerup', () => {
        if (it.sold) return;
        if (run.quartz < it.price) { audio.sfx('invalid'); toast('Not enough Quartz', 'bad'); return; }
        const buy = (idx?: number) => {
          if (shopBuy(run, i, idx)) { audio.sfx('buy'); haptic.light(); app.saveRun(); render(); }
        };
        if (it.kind === 'firmware' && run.firmware.length >= run.fwSlots) replaceFirmwareModal(run, it.id, buy);
        else buy();
      });
      items.appendChild(el);
    });
    page.append(
      runHeader(app),
      h('div', { class: 'shop-head' }, h('h2', null, 'The Bazaar'), h('p', { class: 'muted' }, '“Everything fell from somewhere. No refunds.” — Gizmo, proprietor')),
      items,
      h('div', { class: 'services' },
        btn(h('span', null, 'Remove a part', h('small', null, s.removed ? 'done' : `${Q}${s.removeCost}`)), () => {
          kitModal(run.kit, { title: 'Remove which part?', pick: (c) => { if (shopRemove(run, c.uid)) { audio.sfx('burnout'); app.saveRun(); render(); } else toast('Can’t remove that', 'bad'); } });
        }, '', s.removed || run.quartz < s.removeCost || run.kit.length <= 5),
        btn(h('span', null, 'Upgrade a part', h('small', null, `${Q}${s.upgradeCost}`)), () => {
          kitModal(run.kit, { title: 'Upgrade which part?', filter: (c) => !c.up, pick: (c) => { if (shopUpgrade(run, c.uid)) { audio.sfx('clear'); app.saveRun(); render(); } } });
        }, '', run.quartz < s.upgradeCost),
        btn(h('span', null, 'Reroll stock', h('small', null, `${Q}${s.rerollCost}`)), () => { if (shopReroll(run)) { audio.sfx('whoosh'); app.saveRun(); render(); } }, '', run.quartz < s.rerollCost),
      ),
      btn('Leave the Bazaar', () => { leaveNode(run); app.saveRunNow(); app.goRun(); }, 'primary wide'),
    );
  };
  render();
});

export const EventScreen = simple((app, root) => {
  const run = app.run!;
  const def = EVENT_BY_ID[run.event!.id];
  const page = h('div', { class: 'page event' });
  root.appendChild(page);
  const render = () => {
    page.innerHTML = '';
    const post = h('div', { class: 'post' },
      h('div', { class: 'post-head' }, h('span', { class: 'avatar' }, def.author.replace('u/', '')[0].toUpperCase()), h('div', null, h('b', null, def.author), h('small', null, 'MohoBoard · just now'))),
      h('h3', null, def.title),
      h('p', null, def.body),
    );
    const res = run.event!.resolved;
    const actions = h('div', { class: 'event-actions' });
    if (res) {
      post.appendChild(h('div', { class: 'reply' }, h('b', null, 'You'), h('p', null, res)));
      actions.appendChild(btn('Continue', () => {
        if (run.phase === 'over') { app.finishRun(); app.goRun(); return; }
        leaveNode(run); app.saveRunNow(); app.goRun();
      }, 'primary wide'));
    } else {
      def.choices.forEach((c, i) => {
        const ok = eventChoiceAvailable(run, i);
        actions.appendChild(btn(h('span', null, c.label, c.hint ? h('small', null, c.hint) : null), () => {
          if (resolveEvent(run, i)) { audio.sfx('select'); app.saveRunNow(); render(); }
        }, 'choice wide', !ok));
      });
    }
    page.append(runHeader(app), h('div', { class: 'board-logo' }, 'MohoBoard'), post, actions);
  };
  render();
});

export const SpringScreen = simple((app, root) => {
  const run = app.run!;
  const page = h('div', { class: 'page spring' });
  root.appendChild(page);
  const render = () => {
    page.innerHTML = '';
    page.append(
      runHeader(app),
      h('div', { class: 'spring-art' }, '♨'),
      h('h2', null, 'Hot Spring'),
      h('p', { class: 'muted' }, 'Geothermal water, faintly fizzy with signal. The Mohofolk swear it fixes everything.'),
      run.springDone
        ? btn('Continue', () => { leaveNode(run); app.saveRunNow(); app.goRun(); }, 'primary wide')
        : h('div', { class: 'event-actions' },
          btn(h('span', null, 'Soak', h('small', null, run.rep >= run.maxRep ? 'Reputation is full' : '+1 Reputation')), () => { springRest(run); audio.sfx('clear'); app.saveRunNow(); render(); }, 'choice wide', run.rep >= run.maxRep),
          btn(h('span', null, 'Tinker', h('small', null, 'Upgrade a part for free')), () => {
            kitModal(run.kit, { title: 'Upgrade which part?', filter: (c) => !c.up, pick: (c) => { springUpgrade(run, c.uid); audio.sfx('clear'); app.saveRunNow(); render(); } });
          }, 'choice wide', run.kit.every((c) => c.up)),
        ),
    );
  };
  render();
});

function statsBlock(app: App) {
  const run = app.run!;
  const mins = Math.max(1, Math.round((Date.now() - run.stats.startedAt) / 60000));
  return h('div', { class: 'stats' },
    h('div', null, h('small', null, 'Data delivered'), h('b', null, fmtData(run.stats.totalData))),
    h('div', null, h('small', null, 'Best ping'), h('b', null, fmtData(run.stats.bestPing))),
    h('div', null, h('small', null, 'Jobs cleared'), h('b', null, run.stats.jobsCleared)),
    h('div', null, h('small', null, 'Full-bar payouts'), h('b', null, run.stats.fullBars)),
    h('div', null, h('small', null, 'Parts placed'), h('b', null, run.stats.placed)),
    h('div', null, h('small', null, 'Session'), h('b', null, `${mins} min`)),
  );
}

function unlocksBlock(app: App) {
  const u = app.lastUnlocks;
  app.lastUnlocks = [];
  const lore = app.run!.lore;
  if (!u.length && !lore.length) return null;
  return h('div', { class: 'unlocks' },
    u.map((x) => h('div', { class: 'unlock' }, h('small', null, x.kind === 'tech' ? 'NEW TECHNICIAN' : x.kind === 'patch' ? 'NEW DIFFICULTY' : x.kind === 'part' ? 'NEW PART IN THE POOL' : 'NEW FIRMWARE IN THE POOL'), h('b', null, x.name), h('span', { class: 'muted' }, x.why))),
    lore.length ? h('div', { class: 'unlock lore' }, h('small', null, 'DATA PACKETS RECOVERED'), h('b', null, `${lore.length} new`), h('span', { class: 'muted' }, lore.map((l) => LORE_BY_ID[l]?.title).filter(Boolean).slice(0, 3).join(' · '))) : null,
  );
}

export const OverScreen = simple((app, root) => {
  const run = app.run!;
  app.finishRun();
  app.menuTheme();
  audio.sfx('modem');
  const tech = TECH_BY_ID[run.tech];
  const depth = run.stratum > CORE ? `Endless ${run.stratum - CORE}` : STRATA[Math.min(run.stratum, CORE)].name;
  root.appendChild(h('div', { class: 'page over' },
    h('h1', { class: 'glitch', 'data-text': 'DISCONNECTED' }, 'DISCONNECTED'),
    h('p', { class: 'muted' }, `${tech.name} lost the signal in ${depth}. The Lattice is reconnecting you to the surface…`),
    statsBlock(app),
    unlocksBlock(app),
    h('div', { class: 'row' },
      btn('Reconnect', () => { const t = run.tech, p = run.patch; app.run = null; app.go('setup'); void t; void p; }, 'primary'),
      btn('Title', () => { app.run = null; app.go('title'); }, 'ghost'),
    ),
  ));
});

export const VictoryScreen = simple((app, root) => {
  const run = app.run!;
  app.finishRun();
  audio.sfx('clear');
  root.appendChild(h('div', { class: 'page victory' },
    h('div', { class: 'bars-anim' }, [1, 2, 3, 4, 5].map((i) => h('i', { style: `--i:${i}` }))),
    h('h1', null, 'REBOOT COMPLETE'),
    h('p', null, 'You held the button for ten seconds. Every crystal in the Choir sang at once. Far above, for one beautiful second, every phone on the surface showed five bars.'),
    h('p', { class: 'muted' }, 'Then a new ticket opened: #000002.'),
    statsBlock(app),
    unlocksBlock(app),
    h('div', { class: 'row' },
      btn('Keep Descending (Endless)', () => { continueEndless(run); app.saveRunNow(); app.goRun(); }, 'primary'),
      btn('Title', () => { app.run = null; app.go('title'); }, 'ghost'),
    ),
  ));
});

export const PaywallScreen = simple((app, root) => {
  app.menuTheme();
  root.appendChild(h('div', { class: 'page paywall' },
    h('h1', null, 'Signal Lost Below'),
    h('p', null, 'You’ve reached the Magma Ministry. The rest of the descent — the Ministry, the Resonant Choir, the Core and its ending — plus every technician, Patch levels, Daily Descents and Endless mode, are part of the Full Connection.'),
    h('ul', { class: 'perks' }, h('li', null, 'One-time purchase. No ads. No subscriptions. No energy timers.'), h('li', null, 'Your current run is saved and continues right here.')),
    h('div', { class: 'row col' },
      btn('Unlock Full Connection', async () => {
        const { store } = await import('../../platform/store');
        if (!(await store.available())) { toast('The App Store isn’t available right now', 'bad'); return; }
        if (await store.purchase()) { app.profile.full = true; app.saveProfile(); toast('Thank you! The way down is open.', 'good'); app.goRun(); }
      }, 'primary wide'),
      btn('Restore Purchase', async () => {
        const { store } = await import('../../platform/store');
        if (await store.restore()) { app.profile.full = true; app.saveProfile(); app.goRun(); } else toast('Nothing to restore', 'bad');
      }, 'wide'),
      btn('Back to Title', () => { app.flushSave(); app.go('title'); }, 'ghost wide'),
    ),
  ));
});

export { PARTS, FIRMWARE };
