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

export interface EventChoice {
  label: string;
  hint?: string;
  /** returns false if unavailable */
  can?: (a: EventApi) => boolean;
  run: (a: EventApi) => string;
}

export interface EventDef {
  id: string;
  title: string;
  /** who you are talking to */
  who: string;
  where: string;
  body: string;
  minStratum?: number;
  choices: EventChoice[];
}

import { CARDS } from './cards';
const cardName = (id: string) => CARDS[id]?.name ?? id;

export const EVENTS: EventDef[] = [
  {
    id: 'toll', title: 'The Toll Mole', who: 'Gatekeeper Prunt', where: 'a tunnel mouth',
    body: 'A very small mole behind a very large desk blocks the tunnel. “Toll,” it says. “For the upkeep of the tunnel.” The tunnel is visibly not kept up.',
    choices: [
      { label: 'Pay the toll', hint: '−10 Quartz. Get a receipt.', can: (a) => a.quartz() >= 10, run: (a) => { a.addQuartz(-10); const n = a.upgradeRandom(); return n ? `The receipt is beautifully engraved. Prunt also sharpens your ${n} “as a courtesy to payers.”` : 'The receipt is beautifully engraved. It is the nicest thing you own.'; } },
      { label: 'Ask what the toll is for', hint: 'He may talk himself out of it.', run: (a) => { if (a.chance(0.5)) { a.addQuartz(6); return 'Prunt explains for forty minutes, realises nobody has ever paid, and gives you 6 Quartz as a refund for the inconvenience.'; } a.heal(-2); return 'Prunt explains for forty minutes. You lose the will to stand. −2 HP.'; } },
      { label: 'Squeeze past', run: () => 'You squeeze past. Prunt writes something down. It feels like it will matter in a few thousand years.' },
    ],
  },
  {
    id: 'stew', title: 'The Long Table', who: 'Sporewright Hesk', where: 'the Commons kitchen',
    body: 'The Commons eats together, always, at a table that curves out of sight. A place has been set for you. It has apparently been set for you for some time.',
    minStratum: 1,
    choices: [
      { label: 'Sit and eat', hint: 'Heal 7.', run: (a) => { a.heal(7); return 'It is the best soup you have ever had. Nobody will tell you what is in it. Everyone is smiling.'; } },
      { label: 'Add something to the pot', hint: 'Lose a random card. +4 max HP.', run: (a) => { const n = a.removeRandom(); if (!n) return 'You have nothing you can spare. They ladle you a bowl anyway.'; a.maxHp(4); return `Your ${n} goes into the pot. The Commons hums approvingly. You feel sturdier. +4 max HP.`; } },
      { label: 'Decline politely', run: () => 'They pack you a lunch regardless. It is still warm three strata later.' },
    ],
  },
  {
    id: 'permit', title: 'Form 27-B', who: 'Under-Clerk Scoria', where: 'a Ministry checkpoint',
    body: '“Open flame below the twentieth kilometre requires a Lamp Permit.” The clerk slides a form across the basalt. It has more pages than your contract with the drilling company.',
    minStratum: 2,
    choices: [
      { label: 'Pay the expedited fee', hint: '−18 Quartz. A stamped phone.', can: (a) => a.quartz() >= 18, run: (a) => { a.addQuartz(-18); const n = a.addRandomApp('uncommon'); return n ? `The stamp is so official your phone installs something. You now have ${n}.` : 'The stamp is so official it comes with a 20 Quartz rebate. Your phone is full.'; } },
      { label: 'Fill in the form', hint: 'It takes a toll. −3 HP. Upgrade a card.', run: (a) => { a.heal(-3); const n = a.upgradeRandom(); return n ? `Nine hours later you hold a Lamp Permit and a deep understanding of your ${n}.` : 'Nine hours later you hold a Lamp Permit. That is all you hold.'; } },
      { label: 'Blow out the lamp and walk through', run: () => '“No flame, no permit,” Scoria admits, impressed. You relight it round the corner.' },
    ],
  },
  {
    id: 'practice', title: 'Choir Practice', who: 'Cantor Ilm', where: 'a crystal loft',
    body: 'Forty monks hold one note against a wall of quartz. The wall holds it back. Your phone, in your pocket, has gone warm.',
    minStratum: 3,
    choices: [
      { label: 'Join in', hint: 'Gain a Tuning Fork.', run: (a) => { a.addCard('tuningfork'); return 'You are flat. The Cantor hands you a fork, the way you would hand a child a smaller spoon.'; } },
      { label: 'Just listen', hint: 'Heal 5.', run: (a) => { a.heal(5); return 'For a minute nothing hurts. The note goes on after you leave. It was going on before you came.'; } },
      { label: 'Record it', hint: 'The Burrows would pay for this.', run: (a) => { if (a.chance(0.65)) { a.addQuartz(14); return 'A Burrows trader buys the recording for 14 Quartz. “My gran will lose her mind.”'; } a.heal(-3); return 'The note finds your phone’s speaker and comes back out. Loudly. −3 HP, and your ears ring in a key that does not exist.'; } },
    ],
  },
  {
    id: 'museum', title: 'The Museum of Above', who: 'Curator Tallow', where: 'the Burrows',
    body: 'Glass cases of things that fell down sinkholes. A traffic cone is labelled CROWN. A garden gnome is labelled SURFACE DWELLER (ADULT). The curator looks at you, then at the gnome.',
    choices: [
      { label: 'Correct the labels', hint: 'Paid consultancy.', run: (a) => { a.addQuartz(12); return 'You spend an hour relabelling. Tallow pays 12 Quartz and quietly keeps the gnome sign. “For attendance.”'; } },
      { label: 'Donate a piece of kit', hint: 'Lose a random card. +22 Quartz.', run: (a) => { const n = a.removeRandom(); if (!n) return 'You cannot spare anything. Tallow sketches you instead.'; a.addQuartz(22); return `Your ${n} gets its own case and a plaque: TOOL (CEREMONIAL?). You get 22 Quartz.`; } },
      { label: 'Stand very still in a case', run: () => 'You are briefly the most popular exhibit. Nobody pays you.' },
    ],
  },
  {
    id: 'tinker', title: 'Grint Fixes Things', who: 'Grint', where: 'a workbench in a wall',
    body: '“Surface gear. Lovely. Wrong, obviously, but lovely.” A tinker with six pairs of spectacles is already holding something of yours.',
    choices: [
      { label: 'Let Grint improve it', hint: 'Upgrade a card. Probably.', run: (a) => { if (a.chance(0.75)) { const n = a.upgradeRandom(); return n ? `Grint hands back your ${n}. It is better. It also hums.` : 'Grint finds nothing left to improve and is visibly hurt.'; } const n = a.removeRandom(); return n ? `There is a small bang. “Ah,” says Grint. Your ${n} is now two smaller, worse things.` : 'There is a small bang. Nothing of yours was in it.'; } },
      { label: 'Pay for the careful service', hint: '−14 Quartz. Upgrade a card.', can: (a) => a.quartz() >= 14, run: (a) => { a.addQuartz(-14); const n = a.upgradeRandom(); return n ? `Grint puts on a seventh pair of spectacles. Your ${n} comes back perfect.` : 'Grint refunds you in advice.'; } },
      { label: 'Take your things back', run: () => '“Suit yourself. It’s on upside down, by the way.” He does not say what.' },
    ],
  },
  {
    id: 'shells', title: 'Find the Pebble', who: 'A grinning Skink', where: 'a market corner',
    body: 'Three stalagmite cups, one pebble, very fast hands. “Ten in, twenty-five out. Surface eyes are good, yes? All that sun.”',
    choices: [
      { label: 'Play', hint: '−10 Quartz. Maybe +25.', can: (a) => a.quartz() >= 10, run: (a) => { a.addQuartz(-10); if (a.chance(0.42)) { a.addQuartz(25); return 'You watch the pebble, not the hands. The Skink pays up, delighted. “Again?”'; } return 'It was under none of them. It is, you later find, in your boot.'; } },
      { label: 'Watch someone else lose', run: (a) => { a.addQuartz(3); return 'You learn the trick. Someone tips you 3 Quartz for explaining it, then loses anyway.'; } },
    ],
  },
  {
    id: 'child', title: 'Small and Lost', who: 'Pip (age: “nearly”)', where: 'a fork in the tunnel',
    body: 'A Moho child, lamp-eyed and not at all frightened of you, is lost. “I was following a Skitterling. Are you from the ceiling?”',
    choices: [
      { label: 'Walk them home', hint: 'It is a long way. −3 HP. A grateful family.', run: (a) => { a.heal(-3); const n = a.addRandomApp('common'); return n ? `Pip’s parents insist. Somebody’s cousin “does phones.” You leave with ${n} and a jar of something pickled.` : 'Pip’s parents insist you take 20 Quartz and a jar of something pickled.'; } },
      { label: 'Show them the way on your phone', hint: 'Faster.', run: (a) => { a.addQuartz(8); return 'Pip studies the map, says “that’s wrong, but I see what it meant,” and leaves you 8 Quartz and a drawing of yourself. You have too many legs.'; } },
    ],
  },
  {
    id: 'crate', title: 'Something Fell', who: 'nobody', where: 'under a sinkhole',
    body: 'A shipping crate from the surface, split at one corner, lies in a pool of grey daylight that has come a very long way. Something inside is moving. Or settling.',
    choices: [
      { label: 'Open it', hint: 'Could be anything.', run: (a) => { if (a.chance(0.6)) { const id = a.randomCard('uncommon'); a.addCard(id); return `Packing foam, a manual in nine languages, and a ${cardName(id)}. You take the ${cardName(id)}.`; } a.heal(-4); return 'A Ceiling Lurker had moved in. It objects. −4 HP.'; } },
      { label: 'Salvage the outside', hint: '+7 Quartz.', run: (a) => { a.addQuartz(7); return 'The Burrows pay 7 Quartz for the planks. Surface wood is “vintage.”'; } },
      { label: 'Stand in the daylight for a minute', hint: 'Heal 3.', run: (a) => { a.heal(3); return 'It is barely light at all. It helps anyway.'; } },
    ],
  },
  {
    id: 'shrine', title: 'The Charging Shrine', who: 'Acolyte Sard', where: 'a quartz alcove',
    body: 'A slab of crystal, worn smooth by ten thousand years of people setting things down on it. An acolyte gestures: your phone, please. It is at 4%. It has been at 4% since you fell.',
    minStratum: 1,
    choices: [
      { label: 'Set it down', hint: '−8 Quartz offering. A Tech card.', can: (a) => a.quartz() >= 8, run: (a) => { a.addQuartz(-8); const id = a.chance(0.5) ? 'firewall' : a.chance(0.5) ? 'ping' : 'zap'; a.addCard(id, true); return `It charges to 100% in one breath and comes back with ${cardName(id)}+ on the home screen. Sard bows to the phone, not to you.`; } },
      { label: 'Set yourself down', hint: 'Heal 4.', run: (a) => { a.heal(4); return 'You sit on the slab. Sard is scandalised. Your knees feel wonderful.'; } },
      { label: 'Keep walking', run: () => '4%. It will be fine. It is always, somehow, fine.' },
    ],
  },
  {
    id: 'census', title: 'The Census', who: 'Enumerator Flint', where: 'a Ministry corridor',
    body: '“Category?” The enumerator’s form offers three boxes: ROCK, RESIDENT, OTHER (PLEASE DO NOT).',
    minStratum: 2,
    choices: [
      { label: 'Tick OTHER', hint: 'Honesty has a fee. −8 Quartz, +3 max HP.', can: (a) => a.quartz() >= 8, run: (a) => { a.addQuartz(-8); a.maxHp(3); return 'Flint sighs, charges the Other Fee, and issues you a ration card. You eat properly for the first time in days. +3 max HP.'; } },
      { label: 'Tick ROCK', hint: 'Rocks pay no tax.', run: (a) => { if (a.chance(0.5)) { a.addQuartz(15); return 'Flint taps you, listens, and nods. Rocks are owed a 15 Quartz mineral rebate. You say nothing, as a rock would.'; } a.heal(-3); return 'Flint taps you with the assay hammer to confirm. −3 HP. “Soft rock,” he writes.'; } },
      { label: 'Tick RESIDENT', run: () => 'You are now registered to vote in the Commons and liable for jury duty in the Burrows. Nothing else changes yet.' },
    ],
  },
  {
    id: 'pool', title: 'The Still Pool', who: 'your reflection', where: 'a side chamber',
    body: 'Black water, perfectly flat. Your lamp shows your reflection, and behind it, deeper, a second light that is not yours. Your phone buzzes once: UPDATE AVAILABLE.',
    minStratum: 1,
    choices: [
      { label: 'Accept the update', hint: '−3 max HP. A rare App.', run: (a) => { a.maxHp(-3); const n = a.addRandomApp('rare'); return n ? `The water climbs your arm and lets go. Something of yours stays in the pool. Your phone has ${n} now.` : 'The water climbs your arm and lets go. Your phone is full; it leaves 20 Quartz on the bank instead.'; } },
      { label: 'Drink', hint: 'Heal 6.', run: (a) => { a.heal(6); return 'Cold, mineral, clean. The second light dims, as if disappointed.'; } },
      { label: 'Back out slowly', run: () => 'Your reflection waits a moment longer than you do.' },
    ],
  },
];

export const EVENT_BY_ID: Record<string, EventDef> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
