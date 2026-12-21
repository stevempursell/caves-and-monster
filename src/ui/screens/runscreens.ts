import type { App, Screen } from '../app';
import type { CaveOption } from '../../core/types';
import { chooseOption, takeRewardCard, takeRewardApp, advance, shopBuy, shopReroll, shopRemove, shopUpgrade, shopMeal, MEAL_HEAL, leaveNode, springRest, SPRING_HEAL, springUpgrade, resolveEvent, eventChoiceAvailable, currentStep, continueEndless, runScore, CORE, stratumIndex } from '../../core/run';
import { QUIRKS, STRATA } from '../../core/content/strata';
import { CREATURES } from '../../core/content/creatures';
import { EVENT_BY_ID } from '../../core/content/events';
import { EXPLORER_BY_ID } from '../../core/content/explorers';
import { LORE_BY_ID } from '../../core/content/lore';
import { iconURL } from '../../render/icons';
import { audio } from '../../audio/audio';
import { haptic } from '../../platform/platform';
import { EDITION, FREE_STRATA, hasFullGame, store } from '../../platform/store';
import { h, btn, toast, sleep } from '../dom';
import { runHeader, stratumBanner, cardCard, appCard, kitModal, replaceAppModal, Q } from '../common';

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
    if (o.kind === 'cave') {
      const d = o as CaveOption;
      const boss = step === 'boss' ? CREATURES[run.stratum === CORE ? 'root' : STRATA[stratumIndex(run)].boss] : null;
      const q = d.quirk ? QUIRKS[d.quirk] : null;
      card = h('div', { class: `opt cave-opt ${boss ? 'boss' : ''}` },
        boss ? h('div', { class: 'outage' }, 'WARDEN') : h('div', { class: 'kicker' }, 'Cave'),
        boss
          ? h('div', { class: 'opt-boss' }, h('img', { src: iconURL('mob', boss.id, 128), alt: '' }), h('div', null, h('h3', null, d.name), h('small', null, `${boss.hp} HP`)))
          : h('h3', null, d.name),
        boss ? h('p', null, boss.text) : q ? h('p', null, h('b', null, q.name), ' · ', q.text) : h('p', { class: 'muted' }, 'Nothing unusual. Probably.'),
        h('div', { class: 'opt-meta' },
          h('span', null, boss ? 'The only way on' : d.bonusQuartz > 0 ? h('span', null, 'Bonus ', h('b', null, `${Q}${d.bonusQuartz}`)) : ''),
          h('span', { class: `rwd r-${d.rewardTier}` }, d.rewardKind === 'app' || boss ? 'App reward' : `${d.rewardTier} card`),
        ),
      );
    } else {
      const meta: Record<string, [string, string]> = {
        bazaar: ['The Bazaar', 'Buy cards and apps. Drop or upgrade a card. Eat something hot.'],
        event: ['Someone in the tunnel', 'One of the Mohofolk wants a word. It may cost you. It may not.'],
        spring: ['Warm Spring', `Rest (heal ${SPRING_HEAL}) or sharpen a card.`],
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
    h('p', { class: 'prompt' }, step === 'boss' ? 'Something stands between you and the next stratum.' : step === 'cave' ? 'Choose a way down.' : 'Choose a stop.'),
    opts,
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
    h('h2', { class: 'good' }, rw.isBoss ? 'Warden Passed' : 'Cave Charted'),
    list,
    choices,
  );
  root.appendChild(page);
  (async () => {
    for (const [label, q] of rw.breakdown) {
      list.appendChild(h('div', { class: 'line' }, h('span', null, label), q ? h('b', { class: q < 0 ? 'bad' : '' }, `${q > 0 ? '+' : '−'}${Q}${Math.abs(q)}`) : null));
      audio.sfx(q ? 'buy' : 'tap');
      await sleep(140);
    }
    list.appendChild(h('div', { class: 'line total' }, h('span', null, 'Total'), h('b', null, `+${Q}${rw.quartz}`)));
    await sleep(160);
    if (rw.picked || (!rw.cards.length && !rw.apps.length)) {
      rw.picked = true;
      choices.appendChild(cont);
      return;
    }
    const done = () => {
      app.saveRunNow();
      choices.innerHTML = '';
      choices.appendChild(cont);
      page.querySelector('.hud-wrap')?.replaceWith(runHeader(app));
    };
    if (rw.cards.length) {
      choices.appendChild(h('p', { class: 'prompt' }, 'Add a card to your Kit'));
      const row = h('div', { class: 'card-row' });
      for (const id of rw.cards) row.appendChild(cardCard(id, false, { onTap: () => { takeRewardCard(run, id); audio.sfx('buy'); done(); } }));
      choices.appendChild(row);
      choices.appendChild(btn(`Skip (+${Q}5)`, () => { takeRewardCard(run, null); done(); }, 'ghost'));
    } else {
      choices.appendChild(h('p', { class: 'prompt' }, 'Something new is installing itself on your phone'));
      const row = h('div', { class: 'card-row' });
      for (const id of rw.apps) {
        row.appendChild(appCard(id, {
          onTap: () => {
            if (run.apps.length >= run.appSlots) {
              replaceAppModal(run, id, (idx) => { takeRewardApp(run, id, idx); audio.sfx('buy'); done(); });
            } else {
              takeRewardApp(run, id);
              audio.sfx('buy');
              done();
            }
          },
        }));
      }
      choices.appendChild(row);
      choices.appendChild(btn(`Decline (+${Q}10)`, () => { takeRewardApp(run, null); done(); }, 'ghost'));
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
      const cls = it.sold ? 'sold' : can ? '' : 'poor';
      const el = it.kind === 'card' ? cardCard(it.id, false, { price: it.price, cls }) : appCard(it.id, { price: it.price, cls });
      el.addEventListener('pointerup', () => {
        if (it.sold) return;
        if (run.quartz < it.price) { audio.sfx('invalid'); toast('Not enough Quartz', 'bad'); return; }
        const buy = (idx?: number) => {
          if (shopBuy(run, i, idx)) { audio.sfx('buy'); haptic.light(); app.saveRun(); render(); }
        };
        if (it.kind === 'app' && run.apps.length >= run.appSlots) replaceAppModal(run, it.id, buy);
        else buy();
      });
      items.appendChild(el);
    });
    const full = run.hp >= run.maxHp;
    page.append(
      runHeader(app),
      h('div', { class: 'shop-head' }, h('h2', null, 'The Bazaar'), h('p', { class: 'muted' }, '“Everything here fell from somewhere. Most of it from you lot.” Gizmo, proprietor')),
      items,
      h('div', { class: 'services' },
        btn(h('span', null, 'Hot meal', h('small', null, s.ate ? 'eaten' : full ? 'not hungry' : `+${MEAL_HEAL} HP · ${Q}${s.mealCost}`)), () => {
          if (shopMeal(run)) { audio.sfx('fullbars'); app.saveRun(); render(); }
        }, 'meal', !!s.ate || full || run.quartz < s.mealCost),
        btn(h('span', null, 'Drop a card', h('small', null, s.removed ? 'done' : `${Q}${s.removeCost}`)), () => {
          kitModal(run.kit, { title: 'Leave which card behind?', pick: (uid) => { if (shopRemove(run, uid)) { audio.sfx('burnout'); app.saveRun(); render(); } else toast('Can’t drop that', 'bad'); } });
        }, 'remove', !!s.removed || run.quartz < s.removeCost || run.kit.length <= 5),
        btn(h('span', null, 'Upgrade', h('small', null, `${Q}${s.upgradeCost}`)), () => {
          kitModal(run.kit, { title: 'Upgrade which card?', filter: (c) => !c.up, pick: (uid) => { if (shopUpgrade(run, uid)) { audio.sfx('clear'); app.saveRun(); render(); } } });
        }, 'upgrade', run.quartz < s.upgradeCost || run.kit.every((c) => c.up)),
        btn(h('span', null, 'New stock', h('small', null, `${Q}${s.rerollCost}`)), () => { if (shopReroll(run)) { audio.sfx('whoosh'); app.saveRun(); render(); } }, 'reroll', run.quartz < s.rerollCost),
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
      h('div', { class: 'post-head' }, h('span', { class: 'avatar' }, def.who[0].toUpperCase()), h('div', null, h('b', null, def.who), h('small', null, def.where))),
      h('h3', null, def.title),
      h('p', null, def.body),
    );
    const res = run.event!.resolved;
    const actions = h('div', { class: 'event-actions' });
    if (res) {
      post.appendChild(h('div', { class: 'reply' }, h('p', null, res)));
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
    page.append(runHeader(app), h('div', { class: 'board-logo' }, 'ENCOUNTER'), post, actions);
  };
  render();
});

export const SpringScreen = simple((app, root) => {
  const run = app.run!;
  const page = h('div', { class: 'page spring' });
  root.appendChild(page);
  const render = () => {
    page.innerHTML = '';
    const full = run.hp >= run.maxHp;
    page.append(
      runHeader(app),
      h('div', { class: 'spring-art' }, '♨'),
      h('h2', null, 'Warm Spring'),
      h('p', { class: 'muted' }, 'Geothermal water, faintly fizzing. The Mohofolk say it fixes everything. They say that about most things.'),
      run.springDone
        ? btn('Continue', () => { leaveNode(run); app.saveRunNow(); app.goRun(); }, 'primary wide')
        : h('div', { class: 'event-actions' },
          btn(h('span', null, 'Soak', h('small', null, full ? 'You are in one piece already' : `Heal ${Math.min(SPRING_HEAL, run.maxHp - run.hp)} HP`)), () => { springRest(run); audio.sfx('clear'); app.saveRunNow(); render(); }, 'choice wide', full),
          btn(h('span', null, 'Sharpen', h('small', null, 'Upgrade a card for free')), () => {
            kitModal(run.kit, { title: 'Upgrade which card?', filter: (c) => !c.up, pick: (uid) => { springUpgrade(run, uid); audio.sfx('clear'); app.saveRunNow(); render(); } });
          }, 'choice wide', run.kit.every((c) => c.up)),
          btn('Move on', () => { leaveNode(run); app.saveRunNow(); app.goRun(); }, 'ghost wide'),
        ),
    );
  };
  render();
});

function statsBlock(app: App) {
  const run = app.run!;
  const mins = Math.max(1, Math.round((Date.now() - run.stats.startedAt) / 60000));
  return h('div', { class: 'stats' },
    h('div', null, h('small', null, 'Score'), h('b', null, runScore(run))),
    h('div', null, h('small', null, 'Caves charted'), h('b', null, run.stats.caves)),
    h('div', null, h('small', null, 'Relays lit'), h('b', null, run.stats.relays)),
    h('div', null, h('small', null, 'Creatures'), h('b', null, run.stats.kills)),
    h('div', null, h('small', null, 'Hardest hit'), h('b', null, run.stats.bestHit)),
    h('div', null, h('small', null, 'Time'), h('b', null, `${mins} min`)),
  );
}

function unlocksBlock(app: App) {
  const u = app.lastUnlocks;
  app.lastUnlocks = [];
  const lore = app.run!.lore;
  if (!u.length && !lore.length) return null;
  const kind = { explorer: 'NEW EXPLORER', patch: 'NEW DIFFICULTY', card: 'NEW CARD IN THE POOL', app: 'NEW APP IN THE POOL' } as const;
  return h('div', { class: 'unlocks' },
    u.map((x) => h('div', { class: 'unlock' }, h('small', null, kind[x.kind]), h('b', null, x.name), h('span', { class: 'muted' }, x.why))),
    lore.length ? h('div', { class: 'unlock lore' }, h('small', null, 'DATA PACKETS RECOVERED'), h('b', null, `${lore.length} new`), h('span', { class: 'muted' }, lore.map((l) => LORE_BY_ID[l]?.title).filter(Boolean).slice(0, 3).join(' · '))) : null,
  );
}

export const OverScreen = simple((app, root) => {
  const run = app.run!;
  app.finishRun();
  app.menuTheme();
  audio.sfx('modem');
  const ex = EXPLORER_BY_ID[run.explorer];
  const depth = run.stratum > CORE ? `Endless ${run.stratum - CORE}` : STRATA[Math.min(run.stratum, CORE)].name;
  root.appendChild(h('div', { class: 'page over' },
    h('h1', { class: 'glitch' }, 'LIGHTS OUT'),
    h('p', { class: 'muted' }, `${ex.name} was lost to ${run.cause ?? 'the deep'} in ${depth}. The Mohofolk will find the phone. They always do.`),
    statsBlock(app),
    unlocksBlock(app),
    h('div', { class: 'row' },
      btn('Descend Again', () => { app.run = null; app.go('setup'); }, 'primary'),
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
    h('h1', null, 'GOING UP'),
    h('p', null, 'You typed a reply and held your phone against the Root. Every relay in the Moho came on at once. Then the floor began, very gently, to rise.'),
    h('p', { class: 'muted' }, 'It was a lift the whole time. They built a lift, and waited ten thousand years for someone to say: come up.'),
    statsBlock(app),
    unlocksBlock(app),
    h('div', { class: 'row' },
      btn('Go Back Down (Endless)', () => { continueEndless(run); app.saveRunNow(); app.goRun(); }, 'primary'),
      btn('Title', () => { app.run = null; app.go('title'); }, 'ghost'),
    ),
  ));
});

export const PaywallScreen = simple((app, root) => {
  app.menuTheme();
  root.appendChild(h('div', { class: 'page paywall' },
    h('h1', null, 'The Way Down Continues'),
    h('p', null, 'You have reached the Magma Ministry. The rest of the descent (the Ministry, the Resonant Choir, the Core and its ending), every explorer, Pressure levels and Endless mode are part of the full game.'),
    h('ul', { class: 'perks' }, h('li', null, 'One-time purchase. No ads. No subscriptions. No energy timers.'), h('li', null, 'Your current run is saved and continues right here.')),
    h('div', { class: 'row col' },
      btn('Unlock the Full Game', async () => {
        if (!(await store.available())) { toast('The App Store isn’t available right now', 'bad'); return; }
        if (await store.purchase()) { app.profile.full = true; app.saveProfile(); toast('Thank you! The way down is open.', 'good'); app.goRun(); }
      }, 'primary wide'),
      btn('Restore Purchase', async () => {
        if (await store.restore()) { app.profile.full = true; app.saveProfile(); app.goRun(); } else toast('Nothing to restore', 'bad');
      }, 'wide'),
      btn('Back to Title', () => { app.flushSave(); app.go('title'); }, 'ghost wide'),
    ),
  ));
});

