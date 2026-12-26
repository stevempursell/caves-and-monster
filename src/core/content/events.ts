// Encounters: the people of the Moho, met between caves. Effects run through EventApi (implemented in run.ts).

export interface EventApi {
  quartz(): number;
  addQuartz(n: number): void;
  addCard(id: string, up?: boolean): void;
  randomCard(rarity?: 'common' | 'uncommon' | 'rare'): string;
  removeRandom(): string | null; // returns card name
  removeCard(id: string): boolean;
  upgradeRandom(): string | null;
  addRandomApp(rarity?: 'common' | 'uncommon' | 'rare'): string | null;
  /** heal (or, negative, hurt) */
  heal(n: number): void;
  hp(): number;
  maxHp(n: number): void;
  chance(p: number): boolean;
  kitHas(id: string): boolean;
  flag(name: string, v?: number): number;
  stratum(): number;
}

/** What a choice costs or gives, shown as icons on its button. `maybe` is a gamble: the player is told only that. */
export type Fx =
  | { k: 'quartz' | 'hp' | 'max'; n: number }
  | { k: 'up' | 'lose' | 'card' | 'app'; t?: string }
  | { k: 'maybe' };

export interface EventChoice {
  label: string;
  /** costs first, then gains; empty means free */
  fx: Fx[];
  /** returns false if unavailable */
  can?: (a: EventApi) => boolean;
  /** does it, and returns the reply */
  run: (a: EventApi) => string;
}

export interface EventDef {
  id: string;
  title: string;
  /** who you are talking to */
  who: string;
  /** what they say: one speech bubble each. With `silent`, a caption instead. */
  say: string[];
  /** nobody is speaking: lines and replies are narration */
  silent?: boolean;
  minStratum?: number;
  choices: EventChoice[];
}

import { CARDS } from './cards';
const cardName = (id: string) => CARDS[id]?.name ?? id;
const q = (n: number): Fx => ({ k: 'quartz', n });
const hp = (n: number): Fx => ({ k: 'hp', n });
const max = (n: number): Fx => ({ k: 'max', n });
const MAYBE: Fx = { k: 'maybe' };
const UP: Fx = { k: 'up' };
const LOSE: Fx = { k: 'lose' };

export const EVENTS: EventDef[] = [
  {
    id: 'toll', title: 'The Toll Mole', who: 'Gatekeeper Prunt',
    say: ['Toll.', 'For the upkeep of the tunnel.'],
    choices: [
      { label: 'Pay the toll', fx: [q(-10), UP], can: (a) => a.quartz() >= 10, run: (a) => { a.addQuartz(-10); const n = a.upgradeRandom(); return n ? `Your receipt. I have also sharpened your ${n}. A courtesy to payers.` : 'Your receipt. It is engraved. Please frame it.'; } },
      { label: 'Ask what it’s for', fx: [MAYBE], run: (a) => { if (a.chance(0.5)) { a.addQuartz(6); return 'I explained it for forty minutes, and I realise nobody has ever paid. Here. A refund for the inconvenience.'; } a.heal(-2); return 'And that, forty minutes later, concludes part one. You look unwell.'; } },
      { label: 'Squeeze past', fx: [], run: () => 'I am writing this down.' },
    ],
  },
  {
    id: 'stew', title: 'The Long Table', who: 'Sporewright Hesk',
    say: ['Sit, sit!', 'We set your place before you fell.'],
    minStratum: 1,
    choices: [
      { label: 'Sit and eat', fx: [hp(7)], run: (a) => { a.heal(7); return 'Good, yes? No, we do not say what is in it.'; } },
      { label: 'Add something to the pot', fx: [LOSE, max(4)], run: (a) => { const n = a.removeRandom(); if (!n) return 'You have nothing to spare? Then have a bowl anyway.'; a.maxHp(4); return `Your ${n}? Oh, that will thicken nicely.`; } },
      { label: 'Decline politely', fx: [], run: () => 'Then take a packed lunch. It stays warm. We do not know why.' },
    ],
  },
  {
    id: 'permit', title: 'Form 27-B', who: 'Under-Clerk Scoria',
    say: ['That lamp.', 'Do you have a permit for that lamp?'],
    minStratum: 2,
    choices: [
      { label: 'Pay the fast-track fee', fx: [q(-18), { k: 'app', t: 'Uncommon app' }], can: (a) => a.quartz() >= 18, run: (a) => { a.addQuartz(-18); const n = a.addRandomApp('uncommon'); return n ? `Stamped. So official that your phone has installed ${n}.` : 'Stamped. Your phone is full, so here is a rebate.'; } },
      { label: 'Fill in the form', fx: [hp(-3), UP], run: (a) => { a.heal(-3); const n = a.upgradeRandom(); return n ? `Nine hours. A new record. Your ${n} looks sharper for it.` : 'Nine hours. A new record. Here is your permit.'; } },
      { label: 'Blow out the lamp', fx: [], run: () => 'No flame, no permit. Hm. Nobody has tried that.' },
    ],
  },
  {
    id: 'practice', title: 'Choir Practice', who: 'Cantor Ilm',
    say: ['Shh.', 'We are holding a note. Since last spring.'],
    minStratum: 3,
    choices: [
      { label: 'Join in', fx: [{ k: 'card', t: 'Tuning Fork' }], run: (a) => { a.addCard('tuningfork'); return 'You are flat. Take this fork. Practise.'; } },
      { label: 'Just listen', fx: [hp(5)], run: (a) => { a.heal(5); return 'There. It was going on before you came. It will go on after.'; } },
      { label: 'Record it', fx: [MAYBE], run: (a) => { if (a.chance(0.65)) { a.addQuartz(14); return 'You sold it to a Burrows trader? We would like a copy.'; } a.heal(-3); return 'It has heard itself. Now it is louder. Cover your ears.'; } },
    ],
  },
  {
    id: 'museum', title: 'The Museum of Above', who: 'Curator Tallow',
    say: ['You are from Above!', 'Are my labels right?'],
    choices: [
      { label: 'Correct the labels', fx: [q(12)], run: (a) => { a.addQuartz(12); return 'A hat for roads? Remarkable. I am keeping the gnome sign, though.'; } },
      { label: 'Donate some gear', fx: [LOSE, q(22)], run: (a) => { const n = a.removeRandom(); if (!n) return 'You cannot spare a thing? Then hold still. I will sketch you.'; a.addQuartz(22); return `Your ${n} gets its own case. The label will say CEREMONIAL.`; } },
      { label: 'Stand in a case', fx: [], run: () => 'Our best exhibit all year! No, we do not pay exhibits.' },
    ],
  },
  {
    id: 'tinker', title: 'Grint Fixes Things', who: 'Grint',
    say: ['Surface gear! Lovely.', 'Wrong, obviously. But lovely.'],
    choices: [
      { label: 'Let Grint improve it', fx: [MAYBE], run: (a) => { if (a.chance(0.75)) { const n = a.upgradeRandom(); return n ? `Your ${n}. Better. It hums now.` : 'Nothing left to improve. I need a moment.'; } const n = a.removeRandom(); return n ? `Ah. Your ${n} is now two smaller, worse things.` : 'Small bang. Nothing of yours, luckily.'; } },
      { label: 'Pay for the careful service', fx: [q(-14), UP], can: (a) => a.quartz() >= 14, run: (a) => { a.addQuartz(-14); const n = a.upgradeRandom(); return n ? `I wore the seventh pair for this. Your ${n} is perfect.` : 'Nothing left to fix. My advice is yours to keep.'; } },
      { label: 'Take your things back', fx: [], run: () => 'Suit yourself. It’s on upside down, by the way.' },
    ],
  },
  {
    id: 'shells', title: 'Find the Pebble', who: 'A Grinning Skink',
    say: ['Ten in, twenty-five out!', 'You have sun eyes. Easy for you, yes?'],
    choices: [
      { label: 'Play', fx: [q(-10), MAYBE], can: (a) => a.quartz() >= 10, run: (a) => { a.addQuartz(-10); if (a.chance(0.42)) { a.addQuartz(25); return 'Sun eyes! I said so! Again?'; } return 'Under none of them! Check your boot.'; } },
      { label: 'Watch someone else lose', fx: [q(3)], run: (a) => { a.addQuartz(3); return 'You told him the trick, he tipped you, and he still lost. Beautiful.'; } },
    ],
  },
  {
    id: 'child', title: 'Small and Lost', who: 'Pip, age “nearly”',
    say: ['Hello. I’m lost.', 'Are you from the ceiling?'],
    choices: [
      { label: 'Walk them home', fx: [hp(-3), { k: 'app', t: 'New app' }], run: (a) => { a.heal(-3); const n = a.addRandomApp('common'); return n ? `My cousin does phones. You have ${n} now. Also, this jar is pickled.` : 'Your phone is full, so you get money. Also, this jar is pickled.'; } },
      { label: 'Show them your map', fx: [q(8)], run: (a) => { a.addQuartz(8); return 'That’s wrong, but I see what it meant. I drew you. You have six legs.'; } },
    ],
  },
  {
    id: 'crate', title: 'Something Fell', who: 'From the surface', silent: true,
    say: ['Something inside is moving. Or settling.'],
    choices: [
      { label: 'Open it', fx: [MAYBE], run: (a) => { if (a.chance(0.6)) { const id = a.randomCard('uncommon'); a.addCard(id); return `Packing foam, nine manuals and one ${cardName(id)}.`; } a.heal(-4); return 'A Ceiling Lurker had moved in. It objects.'; } },
      { label: 'Sell the planks', fx: [q(7)], run: (a) => { a.addQuartz(7); return 'Surface wood. The Burrows call it vintage.'; } },
      { label: 'Stand in the daylight', fx: [hp(3)], run: (a) => { a.heal(3); return 'It is barely light at all. It helps anyway.'; } },
    ],
  },
  {
    id: 'shrine', title: 'The Charging Shrine', who: 'Acolyte Sard',
    say: ['Your phone is at 4%.', 'Set it down. Gently.'],
    minStratum: 1,
    choices: [
      { label: 'Set it down', fx: [q(-8), { k: 'card', t: 'Tech card' }], can: (a) => a.quartz() >= 8, run: (a) => { a.addQuartz(-8); const id = a.chance(0.5) ? 'firewall' : a.chance(0.5) ? 'ping' : 'zap'; a.addCard(id, true); return `One hundred percent. And it has learned ${cardName(id)}+. I bow to it. Not to you.`; } },
      { label: 'Sit on it yourself', fx: [hp(4)], run: (a) => { a.heal(4); return 'That is a sacred slab. …How are your knees?'; } },
      { label: 'Keep walking', fx: [], run: () => 'Four percent. Brave.' },
    ],
  },
  {
    id: 'census', title: 'The Census', who: 'Enumerator Flint',
    say: ['Category?', 'Please do not say Other.'],
    minStratum: 2,
    choices: [
      { label: 'Tick OTHER', fx: [q(-8), max(3)], can: (a) => a.quartz() >= 8, run: (a) => { a.addQuartz(-8); a.maxHp(3); return 'There is a fee for Other. There is also a ration card. Eat something.'; } },
      { label: 'Tick ROCK', fx: [MAYBE], run: (a) => { if (a.chance(0.5)) { a.addQuartz(15); return 'Rocks are owed a mineral rebate. Say nothing if you accept.'; } a.heal(-3); return 'I will just tap you with the hammer to confirm. …Soft rock.'; } },
      { label: 'Tick RESIDENT', fx: [], run: () => 'Welcome home. You have jury duty.' },
    ],
  },
  {
    id: 'pool', title: 'The Still Pool', who: 'Your reflection', silent: true,
    say: ['Behind your reflection there is a second light.'],
    minStratum: 1,
    choices: [
      { label: 'Accept the update', fx: [max(-3), { k: 'app', t: 'Rare app' }], run: (a) => { a.maxHp(-3); const n = a.addRandomApp('rare'); return n ? `Something of yours stays in the pool. Your phone has ${n} now.` : 'Your phone is full. The pool leaves Quartz on the bank instead.'; } },
      { label: 'Drink', fx: [hp(6)], run: (a) => { a.heal(6); return 'Cold and clean. The second light dims, as if disappointed.'; } },
      { label: 'Back out slowly', fx: [], run: () => 'Your reflection waits a moment longer than you do.' },
    ],
  },
];

export const EVENT_BY_ID: Record<string, EventDef> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
