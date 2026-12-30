import type { App, Screen } from '../app';
import type { EventGot, ShopItem } from '../../core/types';
import { CARDS, FAMILIES, cardCost, cardText, partnerHeld, partnersOf } from '../../core/content/cards';
import { APPS, appText } from '../../core/content/apps';
import { takeRewardCard, takeRewardApp, advance, shopBuy, shopReroll, shopRemove, shopUpgrade, shopMeal, MEAL_HEAL, leaveNode, springRest, SPRING_HEAL, springUpgrade, springFuse, shopFuse, fuseCost, fusionsIn, appLevel, canLevel, resolveEvent, eventChoiceAvailable, continueEndless, runScore, CORE, stratumIndex } from '../../core/run';
import { STRATA } from '../../core/content/strata';
import { EVENT_BY_ID, type Fx } from '../../core/content/events';
import { famURL, iconURL } from '../../render/icons';
import { encounterSVG } from '../../render/encounters';
import { TOKEN, type Token } from '../../render/tokens';
import { audio } from '../../audio/audio';
import { haptic } from '../../platform/platform';
import { EDITION, FREE_STRATA, hasFullGame, store } from '../../platform/store';
import { h, btn, toast, sleep } from '../dom';
import { runHeader, cardCard, appCard, cardTag, costPips, famStyle, fuseIcon, kitModal, fuseModal, replaceAppModal, lesson, Q } from '../common';

const simple = (fn: (app: App, root: HTMLElement) => void) => (app: App): Screen => ({ mount: (root) => fn(app, root) });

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
      for (const id of rw.cards) row.appendChild(cardCard(id, false, { kit: run.kit, offer: true, onTap: () => { takeRewardCard(run, id); audio.sfx('buy'); done(); } }));
      choices.appendChild(row);
      choices.appendChild(btn(`Skip (+${Q}5)`, () => { takeRewardCard(run, null); done(); }, 'ghost'));
      if (!app.profile.tips.includes('chain')) lesson(app, 'chain');
      else if (rw.cards.some((id) => partnerHeld(id, run.kit)) || fusionsIn(run).length) lesson(app, 'fuse');
    } else {
      choices.appendChild(h('p', { class: 'prompt' }, 'Something new is installing itself on your phone'));
      choices.appendChild(h('p', { class: 'muted' }, 'Apps are passive: always on. Find one again to raise its level.'));
      const row = h('div', { class: 'card-row' });
      for (const id of rw.apps) {
        row.appendChild(appCard(id, {
          level: appLevel(run, id) + 1,
          onTap: () => {
            if (run.apps.length >= run.appSlots && !run.apps.includes(id)) {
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

/** The shelf holds small cards, as in your hand. The one you tap is explained below it, with the button that buys it. */
export const ShopScreen = simple((app, root) => {
  const run = app.run!;
  const page = h('div', { class: 'page shop' });
  root.appendChild(page);
  let sel = Math.max(0, run.shop!.items.findIndex((it) => !it.sold));
  const service = (label: string, sub: string, cls: string, off: boolean, onTap: () => void) => btn(h('span', null, label, h('small', null, sub)), onTap, cls, off);

  const shelfItem = (it: ShopItem, i: number) => {
    const card = it.kind === 'card';
    const d = card ? CARDS[it.id] : APPS[it.id];
    const state = it.sold ? 'sold' : run.quartz < it.price ? 'poor' : '';
    return h('div', { class: `hcard on-shelf ${it.kind} ${state} ${i === sel ? 'sel' : ''}`, style: famStyle(d.fam), role: 'button', 'aria-label': `${d.name}, ${it.sold ? 'bought' : `${it.price} Quartz`}`, onTap: () => { sel = i; audio.sfx('tap'); render(); } },
      d.fam ? h('img', { class: 'fam', src: famURL(d.fam), alt: FAMILIES[d.fam].name }) : null,
      card ? h('div', { class: 'card-cost' }, costPips(cardCost(it.id, false))) : null,
      card && !it.sold && partnerHeld(it.id, run.kit) ? fuseIcon(it.id, run.kit) : null,
      h('img', { class: 'pic', src: iconURL(it.kind, it.id, 128), alt: '' }),
      h('div', { class: 'hname' }, d.name),
      h('b', { class: 'card-price' }, it.sold ? '✓' : `${Q}${it.price}`),
    );
  };

  /** What the chosen thing does, and the button that buys it. */
  const looking = () => {
    const i = sel, it = run.shop!.items[i];
    if (!it) return h('div', { class: 'looking' });
    const card = it.kind === 'card';
    const d = card ? CARDS[it.id] : APPS[it.id];
    const level = card ? 0 : appLevel(run, it.id) + (it.sold ? 0 : 1);
    const maxed = !card && !it.sold && run.apps.includes(it.id) && !canLevel(run, it.id);
    const swap = !card && !run.apps.includes(it.id) && run.apps.length >= run.appSlots;
    const short = it.price - run.quartz;
    const partner = card && !it.sold ? partnerHeld(it.id, run.kit) : undefined;
    const buy = (idx?: number) => { if (shopBuy(run, i, idx)) { audio.sfx('buy'); haptic.light(); app.saveRun(); render(); } };
    return h('div', { class: 'looking', style: famStyle(d.fam) },
      h('div', { class: 'looking-at' },
        h('img', { src: iconURL(it.kind, it.id, 192), alt: '' }),
        h('div', null,
          h('b', { class: 'card-name' }, d.name),
          h('div', { class: 'card-tag' }, card ? cardTag(it.id) : `Passive · ${d.rarity} app${level > 1 ? ` · level ${level}` : ''}`),
          h('p', null, card ? cardText(it.id) : appText(it.id, level)),
          partner ? h('div', { class: 'card-fuse' }, `Fuses with your ${CARDS[partner].name}`)
            : card && !it.sold && partnersOf(it.id).length ? h('div', { class: 'card-fuse later' }, `Pairs with ${partnersOf(it.id).map((x) => CARDS[x.with].name).join(' or ')}`) : null,
        ),
      ),
      btn(it.sold ? 'Yours now' : maxed ? 'Already at its highest level' : short > 0 ? `You need ${Q}${short} more` : `${swap ? 'Swap in' : level > 1 ? 'Level up' : 'Buy'} · ${Q}${it.price}`,
        () => { if (swap) replaceAppModal(run, it.id, buy); else buy(); }, 'buy wide', !!it.sold || maxed || short > 0),
    );
  };

  const render = () => {
    const s = run.shop!;
    const full = run.hp >= run.maxHp, pair = fusionsIn(run).length > 0;
    page.replaceChildren(
      runHeader(app),
      h('div', { class: 'shop-head' },
        h('div', null, h('h2', null, 'The Bazaar'), h('p', { class: 'muted' }, '“Most of it fell from you lot.”')),
        service('New stock', `${Q}${s.rerollCost}`, 'reroll', run.quartz < s.rerollCost, () => { if (shopReroll(run)) { sel = 0; audio.sfx('whoosh'); app.saveRun(); render(); } }),
      ),
      h('div', { class: 'shelf' }, s.items.map(shelfItem)),
      looking(),
      h('div', { class: 'services' },
        service('Fuse two cards', s.fused ? 'done for today' : pair ? `${Q}${fuseCost(run)}` : 'no matching pair yet', `fuse ${!s.fused && pair ? 'ready' : ''}`, !!s.fused || !pair || run.quartz < fuseCost(run), () => {
          fuseModal(app, `Two cards become one, for ${Q}${fuseCost(run)}. One fusion per visit.`, (into) => { const ok = shopFuse(run, into); if (ok) { app.saveRunNow(); render(); } return ok; });
        }),
        service('Upgrade a card', `${Q}${s.upgradeCost}`, 'upgrade', run.quartz < s.upgradeCost || run.kit.every((c) => c.up), () => {
          kitModal(run.kit, { title: 'Upgrade which card?', filter: (c) => !c.up, pick: (uid) => { if (shopUpgrade(run, uid)) { audio.sfx('clear'); app.saveRun(); render(); } } });
        }),
        service('Hot meal', s.ate ? 'eaten' : full ? 'not hungry' : `+${MEAL_HEAL} HP · ${Q}${s.mealCost}`, 'meal', !!s.ate || full || run.quartz < s.mealCost, () => {
          if (shopMeal(run)) { audio.sfx('fullbars'); app.saveRun(); render(); }
        }),
        service('Drop a card', s.removed ? 'done' : `${Q}${s.removeCost}`, 'remove', !!s.removed || run.quartz < s.removeCost || run.kit.length <= 5, () => {
          kitModal(run.kit, { title: 'Leave which card behind?', pick: (uid) => { if (shopRemove(run, uid)) { audio.sfx('burnout'); app.saveRun(); render(); } else toast('Can’t drop that', 'bad'); } });
        }),
      ),
      btn('Leave the Bazaar', () => { leaveNode(run); app.saveRunNow(); app.goRun(); }, 'primary wide'),
    );
  };
  render();
  if (fusionsIn(run).length) lesson(app, 'fuse');
});

/** A drawn scene behind, the character's words over it, and the choices along the bottom. */
function scenePage(app: App, o: { scene: string; title: string; who: string; done: boolean; say: string[]; silent?: boolean; got?: HTMLElement | null; actions: (HTMLElement | null)[] }) {
  const run = app.run!;
  const st = STRATA[run.stratum === CORE ? CORE : stratumIndex(run)];
  return [
    h('div', { class: 'scene', html: encounterSVG(o.scene, st, o.done) }),
    runHeader(app, { bare: true }),
    h('div', { class: 'scene-title' }, h('h2', null, o.title), h('small', null, o.who)),
    h('div', { class: `says ${o.silent ? 'silent' : ''} ${o.done ? 'answer' : ''}` }, o.say.map((t) => h('p', { class: t.length < 11 ? 'short' : '' }, t))),
    o.got ?? null,
    h('div', { class: 'event-actions' }, o.actions),
  ].filter((x): x is HTMLElement => !!x);
}

const signed = (n: number, unit = '') => `${n > 0 ? '+' : '−'}${unit}${Math.abs(n)}`;
/** One cost or gain, as it stands on a choice. */
function fxEl(f: Fx) {
  const pic = (t: Token, caption: string) => h('span', { class: 'fx-pic' }, h('i', { html: TOKEN[t] }), h('small', null, caption));
  switch (f.k) {
    case 'quartz': return h('b', { class: f.n < 0 ? 'neg' : 'q' }, signed(f.n, Q));
    case 'hp': return h('b', { class: `${f.n < 0 ? 'neg' : 'pos'} life` }, signed(f.n), h('i', { html: TOKEN.heart }));
    case 'max': return h('b', { class: `${f.n < 0 ? 'neg' : 'pos'} life` }, signed(f.n), h('i', { html: TOKEN.heart }), h('small', null, 'max'));
    case 'up': return pic('up', 'upgrade');
    case 'lose': return pic('lose', 'lose a card');
    case 'card': return pic('uncommon', f.t ?? 'new card');
    case 'app': return pic('app', f.t ?? 'new app');
    default: return h('span', { class: 'fx-pic' }, h('i', { html: TOKEN.maybe }));
  }
}
const isCost = (f: Fx) => f.k === 'lose' || ('n' in f && f.n < 0);
function choiceBtn(label: string, fx: Fx[], onTap: () => void, off = false, why = 'free') {
  const costs = fx.filter(isCost), gains = fx.filter((f) => !isCost(f));
  return btn([
    h('span', { class: 'choice-label' }, label),
    h('span', { class: 'fx' }, fx.length ? [costs.map(fxEl), costs.length && gains.length ? h('em', null, '→') : null, gains.map(fxEl)] : h('small', null, why)),
  ], onTap, 'choice wide', off);
}

/** What just changed: big numbers, and the real face of any card or app. */
function gotEl(g: EventGot | undefined) {
  if (!g) return null;
  const nums = [
    g.quartz ? h('b', { class: g.quartz < 0 ? 'neg' : 'q' }, signed(g.quartz, Q)) : null,
    g.hp ? h('b', { class: g.hp < 0 ? 'neg' : 'pos' }, `${signed(g.hp)} HP`) : null,
    g.max ? h('b', { class: g.max < 0 ? 'neg' : 'pos' }, `${signed(g.max)} max HP`) : null,
  ];
  const face = (kind: 'card' | 'app', id: string, label: string, cls = '') => h('div', { class: `got-card ${cls}` }, h('small', null, label), h('img', { src: iconURL(kind, id, 128), alt: '' }), h('b', null, kind === 'card' ? CARDS[id].name : APPS[id].name));
  const faces = [
    g.lost ? face('card', g.lost, 'Lost', 'lost') : null,
    g.up ? face('card', g.up, 'Upgraded', 'up') : null,
    g.card ? face('card', g.card, 'New card') : null,
    g.app ? face('app', g.app, 'New app') : null,
  ];
  if (![...nums, ...faces].some(Boolean)) return null;
  return h('div', { class: 'got' }, nums, faces.some(Boolean) ? h('div', { class: 'got-cards' }, faces) : null);
}

export const EventScreen = simple((app, root) => {
  const run = app.run!;
  const def = EVENT_BY_ID[run.event!.id];
  const page = h('div', { class: 'encounter' });
  root.appendChild(page);
  const render = () => {
    const res = run.event!.resolved;
    page.replaceChildren(...scenePage(app, {
      scene: def.id, title: def.title, who: def.who, done: !!res, silent: def.silent,
      say: res ? [res] : def.say,
      got: res ? gotEl(run.event!.got) : null,
      actions: res
        ? [btn('Continue', () => {
          if (run.phase === 'over') { app.finishRun(); app.goRun(); return; }
          leaveNode(run); app.saveRunNow(); app.goRun();
        }, 'primary wide')]
        : def.choices.map((c, i) => choiceBtn(c.label, c.fx, () => {
          if (!resolveEvent(run, i)) return;
          const g = run.event!.got ?? {};
          audio.sfx((g.hp ?? 0) < 0 || g.lost ? 'invalid' : g.app || g.card || g.up || (g.quartz ?? 0) > 0 ? 'clear' : 'select');
          app.saveRunNow();
          render();
        }, !eventChoiceAvailable(run, i))),
    }));
  };
  render();
});

export const SpringScreen = simple((app, root) => {
  const run = app.run!;
  const page = h('div', { class: 'encounter spring' });
  root.appendChild(page);
  let did: string | null = null;
  const render = () => {
    const full = run.hp >= run.maxHp;
    const leave = () => { leaveNode(run); app.saveRunNow(); app.goRun(); };
    page.replaceChildren(...scenePage(app, {
      scene: 'spring', title: 'Warm Spring', who: 'One thing each, please', done: !!run.springDone,
      say: run.springDone ? [did ?? 'Better?'] : ['Come in, come in.', 'It fixes everything. We say that about most things.'],
      actions: run.springDone
        ? [btn('Continue', leave, 'primary wide')]
        : [
          choiceBtn('Soak', [{ k: 'hp', n: Math.min(SPRING_HEAL, run.maxHp - run.hp) || SPRING_HEAL }], () => { springRest(run); did = 'There. Good as new. Newer, even.'; audio.sfx('clear'); app.saveRunNow(); render(); }, full),
          choiceBtn('Sharpen a card', [{ k: 'up' }], () => {
            kitModal(run.kit, { title: 'Upgrade which card?', filter: (c) => !c.up, pick: (uid) => { springUpgrade(run, uid); did = 'Hot water and patience. That’s all it ever is.'; audio.sfx('clear'); app.saveRunNow(); render(); } });
          }, run.kit.every((c) => c.up)),
          choiceBtn('Fuse two cards', [], () => {
            fuseModal(app, 'Two cards become one.', (into) => { const ok = springFuse(run, into); if (ok) { did = 'Two went in. We don’t ask.'; app.saveRunNow(); render(); } return ok; });
          }, !fusionsIn(run).length, fusionsIn(run).length ? 'free' : 'no matching pair'),
          btn('Move on', leave, 'ghost wide'),
        ],
    }));
  };
  render();
  if (fusionsIn(run).length) lesson(app, 'fuse');
});

/** The score, large, with everything else on one line. Call after finishRun, which files it. */
function scoreBlock(app: App) {
  const run = app.run!, p = app.profile, st = run.stats;
  const score = runScore(run);
  const n = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`;
  return h('div', { class: 'final' },
    h('small', null, 'Score'),
    h('b', null, score.toLocaleString()),
    score > 0 && score >= p.bestScore ? (p.history.length > 1 ? h('span', { class: 'best' }, 'New best!') : null) : h('span', { class: 'muted' }, `Best ${p.bestScore.toLocaleString()}`),
    h('span', { class: 'muted' }, [n(st.caves, 'cave'), n(st.relays, 'relay'), n(st.kills, 'creature')].join(' · ')),
  );
}

function unlocksBlock(app: App) {
  const u = app.lastUnlocks;
  app.lastUnlocks = [];
  const packets = app.run!.lore.length;
  if (!u.length && !packets) return null;
  const kind = { explorer: 'New explorer', patch: 'New difficulty', card: 'New card', app: 'New app' } as const;
  return h('div', { class: 'unlocks' },
    u.map((x) => h('div', { class: 'unlock' }, h('small', null, kind[x.kind]), h('b', null, x.name))),
    packets ? h('div', { class: 'unlock lore' }, h('small', null, 'To read in the Archive'), h('b', null, `${packets} data packet${packets === 1 ? '' : 's'}`)) : null,
  );
}

export const OverScreen = simple((app, root) => {
  const run = app.run!;
  app.finishRun();
  app.menuTheme();
  audio.sfx('modem');
  root.appendChild(h('div', { class: 'page over' },
    h('h1', { class: 'glitch' }, 'LIGHTS OUT'),
    h('p', { class: 'dimwit' }, 'What a dimwit.'),
    scoreBlock(app),
    unlocksBlock(app),
    h('div', { class: 'row' },
      btn('Descend Again', () => { app.run = null; app.go('setup'); }, 'primary again'),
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
    scoreBlock(app),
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

