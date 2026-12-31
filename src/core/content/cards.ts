// Kit cards. Gear works anywhere. Tech (cyan) runs on the Hum: it scales with the Bars where you stand
// and cannot be played at 0 Bars. Effects are implemented in core/cave.ts.

export type Rarity = 'starter' | 'common' | 'uncommon' | 'rare' | 'fused';
/** Cards of a family work together: the second one played in a turn sets off its chain, and some pairs fuse. */
export type Family = 'signal' | 'force' | 'lamp' | 'spore';
export const FAMILIES: Record<Family, { name: string; color: string; chain: string }> = {
  signal: { name: 'Signal', color: '#3df5ff', chain: '+1 Bar this turn' },
  force: { name: 'Force', color: '#ff8a3d', chain: 'your attacks deal +2 this turn' },
  lamp: { name: 'Lamp', color: '#ffd84a', chain: 'draw a card' },
  spore: { name: 'Spore', color: '#9dff5c', chain: 'every poisoned creature gets 1 more Poison' },
};
export type Target =
  | 'none'
  | 'mob' // a creature within range (line of sight if los)
  | 'adjmob' // orthogonally adjacent creature
  | 'strike' // adjacent creature OR adjacent rock (Pickaxe)
  | 'cell' // any cell within range
  | 'open' // a seen, free, walkable cell within range
  | 'line' // a cell in the same row/column within range
  | 'linemob' // the first creature along a row/column within range
  | 'signal' // a seen, free, walkable cell that has signal
  | 'relay'; // a seen offline relay

export interface CardDef {
  id: string;
  name: string;
  fam: Family;
  type: 'gear' | 'tech';
  rarity: Rarity;
  cost: number;
  upCost?: number;
  target: Target;
  range?: number;
  upRange?: number;
  los?: boolean;
  /** base / upgraded magnitude, meaning depends on the card */
  v: [number, number];
  exhaust?: boolean;
  /** text template: {v} magnitude, {r} range, {b} "×Bars" */
  text: string;
  flavor: string;
  locked?: boolean;
  /** the two cards this one is fused from */
  from?: [string, string];
}

const C = (d: CardDef) => d;

export const CARD_LIST: CardDef[] = [
  // ---- starter gear
  C({ id: 'pickaxe', fam: 'force', name: 'Pickaxe', type: 'gear', rarity: 'starter', cost: 1, target: 'strike', v: [5, 8], text: 'Deal {v} to an adjacent creature, or dig out an adjacent rock.', flavor: 'Standard issue. The rock is not.' }),
  C({ id: 'sling', fam: 'force', name: 'Sling', type: 'gear', rarity: 'starter', cost: 1, target: 'mob', range: 3, upRange: 4, los: true, v: [3, 5], text: 'Deal {v} to a creature within {r}.', flavor: 'The cave supplies the ammunition.' }),
  C({ id: 'brace', fam: 'lamp', name: 'Brace', type: 'gear', rarity: 'starter', cost: 1, target: 'none', v: [5, 8], text: 'Gain {v} Block.', flavor: 'Helmet on. Elbows in.' }),
  C({ id: 'flare', fam: 'lamp', name: 'Flare', type: 'gear', rarity: 'starter', cost: 1, target: 'cell', range: 4, upRange: 5, v: [1, 2], text: 'Light up everything within 2 of a spot up to {r} away. Creatures within {v} of it are Stunned.', flavor: 'For a moment the cavern has a ceiling.' }),
  C({ id: 'zap', fam: 'signal', name: 'Zap', type: 'tech', rarity: 'starter', cost: 1, target: 'mob', range: 3, los: true, v: [2, 3], text: 'Deal {v}×Bars to a creature within {r}.', flavor: 'Your phone was not built for this. The Hum does not care.' }),
  // ---- common
  C({ id: 'hustle', fam: 'force', name: 'Hustle', type: 'gear', rarity: 'common', cost: 0, target: 'none', v: [2, 3], text: '+{v} Steps this turn.', flavor: 'Walk with purpose. Preferably away.' }),
  C({ id: 'thermos', fam: 'lamp', name: 'Thermos', type: 'gear', rarity: 'common', cost: 1, target: 'none', v: [2, 3], text: 'Draw {v} cards.', flavor: 'Still warm. Somehow still warm.' }),
  C({ id: 'shove', fam: 'force', name: 'Shove', type: 'gear', rarity: 'common', cost: 0, target: 'adjmob', v: [4, 7], text: 'Push an adjacent creature 2 cells. If it hits something, it takes {v} and is Stunned.', flavor: 'Diplomacy, abbreviated.' }),
  C({ id: 'rope', fam: 'force', name: 'Rope & Hook', type: 'gear', rarity: 'common', cost: 1, upCost: 0, target: 'open', range: 3, v: [3, 3], text: 'Swing to a lit, free cell within {r}, over anything in between.', flavor: 'Thirty metres of confidence.' }),
  C({ id: 'firstaid', fam: 'spore', name: 'First Aid', type: 'gear', rarity: 'common', cost: 1, target: 'none', v: [4, 7], exhaust: true, text: 'Heal {v}. Exhaust.', flavor: 'The plasters have little moles on them.' }),
  C({ id: 'lantern', fam: 'lamp', name: 'Spare Lantern', type: 'gear', rarity: 'common', cost: 1, target: 'none', v: [2, 4], exhaust: true, text: '+{v} Light. Reveal everything within 3. Exhaust.', flavor: 'Burns glow-lichen oil. Smells of toast.' }),
  C({ id: 'snapshot', fam: 'lamp', name: 'Snapshot', type: 'gear', rarity: 'common', cost: 1, target: 'mob', range: 3, los: true, v: [3, 5], text: 'Photograph a creature within {r}: the flash Stuns it. First photo of each creature here: +{v} Quartz.', flavor: 'For the field guide. And the group chat.' }),
  C({ id: 'hotspot', fam: 'signal', name: 'Pocket Relay', type: 'gear', rarity: 'common', cost: 1, target: 'open', range: 1, v: [3, 4], text: 'Set down a relay beside you: signal Power {v} for {v} turns.', flavor: 'A Moho child’s toy. It outperforms your office.' }),
  C({ id: 'firewall', fam: 'signal', name: 'Firewall', type: 'tech', rarity: 'common', cost: 1, target: 'none', v: [2, 3], text: 'Gain {v}×Bars Block.', flavor: 'It is, alarmingly, an actual wall of fire.' }),
  C({ id: 'ping', fam: 'signal', name: 'Ping', type: 'tech', rarity: 'common', cost: 0, target: 'none', v: [1, 2], text: 'Reveal everything within Bars+1. Draw {v}.', flavor: 'The cave answers. Mostly.' }),
  C({ id: 'ration', fam: 'spore', name: 'Cave Ration', type: 'gear', rarity: 'common', cost: 0, target: 'none', v: [1, 2], exhaust: true, text: 'Heal {v}. +1 Step. Exhaust.', flavor: 'Mushroom jerky. Do not ask which mushroom.' }),
  // ---- uncommon
  C({ id: 'snare', fam: 'force', name: 'Snare', type: 'gear', rarity: 'uncommon', cost: 1, target: 'open', range: 1, v: [7, 11], text: 'Set a snare beside you. The first creature to step in takes {v} and is Stunned.', flavor: 'Patience, with teeth.' }),
  C({ id: 'decoy', fam: 'lamp', name: 'Decoy', type: 'gear', rarity: 'uncommon', cost: 1, target: 'open', range: 2, v: [2, 3], text: 'Place a noisy decoy within 2. Creatures chase it instead of you for {v} turns.', flavor: 'Plays the hold music from the Ministry. Irresistible.' }),
  C({ id: 'dynamite', fam: 'force', name: 'Blasting Charge', type: 'gear', rarity: 'uncommon', cost: 2, target: 'cell', range: 3, v: [9, 13], text: 'Deal {v} to everything within 1 of a spot up to {r} away (you too). Shatters rock.', flavor: 'Survey regulation 14: announce “fire in the hole.”' }),
  C({ id: 'rebar', fam: 'force', name: 'Rebar', type: 'gear', rarity: 'uncommon', cost: 2, target: 'adjmob', v: [12, 17], text: 'Deal {v} to an adjacent creature.', flavor: 'Fell from the rig with you. Loyal.' }),
  C({ id: 'adrenaline', fam: 'force', name: 'Adrenaline', type: 'gear', rarity: 'uncommon', cost: 0, target: 'none', v: [2, 3], exhaust: true, text: '+{v} Energy. Exhaust.', flavor: 'Side effects include everything.' }),
  C({ id: 'dash', fam: 'force', name: 'Courier Dash', type: 'gear', rarity: 'uncommon', cost: 1, target: 'line', range: 4, v: [6, 9], text: 'Sprint in a straight line up to {r}. A creature in the way takes {v}.', flavor: 'Moho couriers deliver in thirty minutes or the tunnel is free.' }),
  C({ id: 'battery', fam: 'lamp', name: 'Battery Pack', type: 'gear', rarity: 'uncommon', cost: 1, target: 'none', v: [2, 3], text: 'Next turn: +{v} Energy and draw 1 more.', flavor: 'Charged from a geothermal socket shaped like a nostril.' }),
  C({ id: 'sporebomb', fam: 'spore', name: 'Spore Bomb', type: 'gear', rarity: 'uncommon', cost: 1, target: 'cell', range: 3, v: [3, 4], text: 'Creatures within 1 of a spot up to {r} away get {v} Poison.', flavor: 'A gift from the Commons. They said “gift.”' }),
  C({ id: 'mycelium', fam: 'spore', name: 'Mycelium Patch', type: 'gear', rarity: 'uncommon', cost: 1, target: 'open', range: 1, v: [2, 3], text: 'Plant beside you. Each turn, creatures within 1 of it gain {v} Poison. Lasts 3 turns.', flavor: 'It grows where you leave it. And slightly where you didn’t.' }),
  C({ id: 'translate', fam: 'signal', name: 'Translate', type: 'tech', rarity: 'uncommon', cost: 1, target: 'mob', range: 0, v: [2, 3], text: 'A creature within Bars cells turns Docile for {v} turns. Not bosses.', flavor: '“It says it was just as scared of you.”' }),
  C({ id: 'hailcart', fam: 'signal', name: 'Hail-a-Cart', type: 'tech', rarity: 'uncommon', cost: 1, upCost: 0, target: 'signal', v: [0, 0], text: 'Ride to any lit, free cell that has signal.', flavor: 'Your driver, Grint, is 2 stalagmites away.' }),
  C({ id: 'lens', fam: 'signal', name: 'Crystal Lens', type: 'gear', rarity: 'uncommon', cost: 0, target: 'none', v: [2, 3], text: '+{v} Bars for the rest of this turn.', flavor: 'Hold it up and the Hum gets opinions.' }),
  C({ id: 'tuningfork', fam: 'signal', name: 'Tuning Fork', type: 'tech', rarity: 'uncommon', cost: 1, target: 'none', v: [0, 2], text: 'Creatures within 2 take Bars+{v} and are pushed back 1.', flavor: 'The Choir’s only weapon. They call it a correction.' }),
  C({ id: 'remote', fam: 'signal', name: 'Remote Reboot', type: 'gear', rarity: 'uncommon', cost: 1, upCost: 0, target: 'relay', v: [1, 1], text: 'Switch on any relay you can see. Draw 1.', flavor: 'Have you tried turning the mountain off and on again?' }),
  // ---- rare
  C({ id: 'feedback', fam: 'signal', name: 'Feedback Loop', type: 'tech', rarity: 'rare', cost: 2, target: 'mob', range: 2, upRange: 4, los: true, v: [1, 1], text: 'Deal Bars×Bars to a creature within {r}.', flavor: 'Five bars. Twenty-five regrets.', locked: true }),
  C({ id: 'meshnet', fam: 'signal', name: 'Mesh Net', type: 'tech', rarity: 'rare', cost: 2, upCost: 1, target: 'none', v: [1, 1], exhaust: true, text: 'Stun every creature standing in signal. Exhaust.', flavor: 'Everyone, please hold.', locked: true }),
  C({ id: 'surge', fam: 'signal', name: 'Surge', type: 'tech', rarity: 'rare', cost: 1, target: 'none', v: [3, 5], text: 'Deal {v} to every awake creature for each relay that is on.', flavor: 'The lights flicker three strata up.', locked: true }),
  C({ id: 'overgrowth', fam: 'spore', name: 'Overgrowth', type: 'gear', rarity: 'rare', cost: 1, target: 'none', v: [2, 3], text: 'Double the Poison on every creature, then give each +{v}.', flavor: 'The Commons calls this “networking.”', locked: true }),
  // ---- signal
  C({ id: 'voicemail', fam: 'signal', name: 'Voicemail', type: 'tech', rarity: 'common', cost: 1, target: 'none', v: [2, 3], text: 'Draw {v}. On 3 or more Bars, get the Energy back.', flavor: 'You have forty-one new messages. Forty are the Ministry.' }),
  // ---- force
  C({ id: 'boulder', fam: 'force', name: 'Boulder Roll', type: 'gear', rarity: 'common', cost: 1, target: 'linemob', range: 4, v: [5, 8], text: 'Roll a rock in a straight line, up to {r}. The first creature takes {v} and is pushed back 2.', flavor: 'Gravity does the paperwork.' }),
  C({ id: 'windup', fam: 'force', name: 'Wind-Up', type: 'gear', rarity: 'common', cost: 0, target: 'none', v: [2, 3], text: 'Your attacks deal +{v} this turn.', flavor: 'Like pitching, but for spiders.' }),
  // ---- lamp
  C({ id: 'glowstick', fam: 'lamp', name: 'Glow Stick', type: 'gear', rarity: 'common', cost: 0, target: 'cell', range: 3, v: [1, 2], text: 'Light up everything within 1 of a spot up to {r} away. Draw {v}.', flavor: 'Snap, shake, throw, regret nothing.' }),
  C({ id: 'highbeam', fam: 'lamp', name: 'High Beam', type: 'gear', rarity: 'common', cost: 1, target: 'mob', range: 4, los: true, v: [4, 6], text: 'Deal {v} to a creature within {r}. Double if it is Stunned.', flavor: 'They hate this. You would too.' }),
  C({ id: 'mirror', fam: 'lamp', name: 'Mirror Shield', type: 'gear', rarity: 'uncommon', cost: 1, target: 'none', v: [5, 7], text: 'Gain {v} Block. This turn, creatures that hit you up close take {v}.', flavor: 'Polished by someone very vain, very long ago.' }),
  C({ id: 'stove', fam: 'lamp', name: 'Camp Stove', type: 'gear', rarity: 'uncommon', cost: 1, target: 'none', v: [2, 3], exhaust: true, text: '+{v} Light. Heal {v}. Exhaust.', flavor: 'One setting: enthusiastic.' }),
  C({ id: 'oil', fam: 'lamp', name: 'Burning Oil', type: 'gear', rarity: 'uncommon', cost: 1, target: 'mob', range: 3, los: true, v: [11, 15], text: 'Spend 1 Light: deal {v} to a creature within {r}.', flavor: 'Technically it is still your lamp.' }),
  // ---- spore
  C({ id: 'dart', fam: 'spore', name: 'Thorn Dart', type: 'gear', rarity: 'common', cost: 1, target: 'mob', range: 3, los: true, v: [4, 6], text: 'Give a creature within {r} {v} Poison.', flavor: 'Hand-picked. Wear gloves.' }),
  C({ id: 'puffball', fam: 'spore', name: 'Puffball', type: 'gear', rarity: 'common', cost: 0, target: 'none', v: [2, 3], text: 'Creatures within 2 of you get {v} Poison.', flavor: 'Hold your breath. Longer than that.' }),
  C({ id: 'mosscloak', fam: 'spore', name: 'Moss Cloak', type: 'gear', rarity: 'common', cost: 1, target: 'none', v: [5, 8], text: 'Gain {v} Block, and 2 more for every poisoned creature.', flavor: 'It is alive. It likes you. Do not discuss it.' }),
  C({ id: 'compost', fam: 'spore', name: 'Compost', type: 'gear', rarity: 'common', cost: 0, target: 'none', v: [1, 2], exhaust: true, text: 'Discard your hand. Draw that many plus {v}. Exhaust.', flavor: 'Everything comes back. Slightly warmer.' }),
  C({ id: 'leech', fam: 'spore', name: 'Leech Jar', type: 'gear', rarity: 'uncommon', cost: 1, target: 'mob', range: 3, v: [5, 8], exhaust: true, text: 'Heal as much as a creature within {r} has Poison, up to {v}. Exhaust.', flavor: 'The jar is labelled “Trevor.”' }),
  C({ id: 'harvest', fam: 'spore', name: 'Harvest', type: 'gear', rarity: 'uncommon', cost: 1, target: 'mob', range: 3, v: [2, 3], text: 'Deal {v}× a creature’s Poison to it, within {r}. The Poison is used up.', flavor: 'Ripe is a matter of opinion.' }),
  // ---- fused: made from two cards of a family, never found
  C({ id: 'broadcast', fam: 'signal', from: ['zap', 'ping'], name: 'Broadcast', type: 'tech', rarity: 'fused', cost: 1, target: 'none', v: [2, 3], text: 'Deal {v}×Bars to every creature within Bars+1. Light up the same area.', flavor: 'Reply all.' }),
  C({ id: 'laser', fam: 'signal', from: ['zap', 'lens'], name: 'Focused Beam', type: 'tech', rarity: 'fused', cost: 1, target: 'linemob', range: 7, v: [4, 5], text: 'Deal {v}×Bars to every creature in a straight line, up to {r}.', flavor: 'Do not point at eyes. Or do.' }),
  C({ id: 'wallofsound', fam: 'signal', from: ['firewall', 'tuningfork'], name: 'Wall of Sound', type: 'tech', rarity: 'fused', cost: 1, target: 'none', v: [2, 3], text: 'Gain {v}×Bars Block. Creatures within 2 take {v}×Bars and are pushed back 2.', flavor: 'The Choir has asked you to stop. The Choir.' }),
  C({ id: 'celltower', fam: 'signal', from: ['hotspot', 'remote'], name: 'Cell Tower', type: 'gear', rarity: 'fused', cost: 0, target: 'open', range: 2, v: [6, 7], text: 'Set down a tower within {r}: signal Power {v} for 9 turns. Draw 1.', flavor: 'Not in anyone’s back yard. Until now.' }),
  C({ id: 'holdmusic', fam: 'signal', from: ['translate', 'voicemail'], name: 'Hold Music', type: 'tech', rarity: 'fused', cost: 1, target: 'none', v: [2, 3], exhaust: true, text: 'Every creature standing in signal turns Docile for {v} turns. Not bosses. Exhaust.', flavor: 'Your fall is important to us.' }),
  C({ id: 'jackhammer', fam: 'force', from: ['pickaxe', 'rebar'], name: 'Road Drill', type: 'gear', rarity: 'fused', cost: 1, target: 'strike', v: [12, 16], text: 'Deal {v} to an adjacent creature, or dig a tunnel 3 cells long.', flavor: 'The neighbours have been informed.' }),
  C({ id: 'bombsling', fam: 'force', from: ['sling', 'dynamite'], name: 'Bomb Sling', type: 'gear', rarity: 'fused', cost: 1, target: 'mob', range: 4, los: true, v: [7, 10], text: 'Deal {v} to a creature within {r} and everything within 1 of it. Never you.', flavor: 'Regulation 14 has been repealed.' }),
  C({ id: 'batteringrun', fam: 'force', from: ['dash', 'shove'], name: 'Battering Run', type: 'gear', rarity: 'fused', cost: 1, target: 'line', range: 5, v: [7, 10], text: 'Sprint in a straight line up to {r}. A creature in the way takes {v} and is thrown back 3; if it hits something, 4 more and Stunned.', flavor: 'Express delivery.' }),
  C({ id: 'grapple', fam: 'force', from: ['rope', 'snare'], name: 'Grapple', type: 'gear', rarity: 'fused', cost: 1, target: 'mob', range: 4, los: true, v: [6, 9], text: 'Yank a creature within {r} right up to you. It takes {v} and is Stunned.', flavor: 'Come here. No, closer.' }),
  C({ id: 'fulltilt', fam: 'force', from: ['hustle', 'windup'], name: 'Full Tilt', type: 'gear', rarity: 'fused', cost: 0, target: 'none', v: [3, 4], text: '+{v} Steps, and your attacks deal +{v} this turn.', flavor: 'There is no brake. There was never a brake.' }),
  C({ id: 'blindguard', fam: 'lamp', from: ['brace', 'flare'], name: 'Blinding Guard', type: 'gear', rarity: 'fused', cost: 2, target: 'none', v: [8, 12], text: 'Gain {v} Block. Creatures within 2 are Stunned.', flavor: 'Smile.' }),
  C({ id: 'burningglass', fam: 'lamp', from: ['highbeam', 'oil'], name: 'Burning Glass', type: 'gear', rarity: 'fused', cost: 1, target: 'mob', range: 5, los: true, v: [9, 12], text: 'Deal {v} to a creature within {r}. Double if it is Stunned.', flavor: 'As practised on ants, by worse people.' }),
  C({ id: 'hearth', fam: 'lamp', from: ['lantern', 'stove'], name: 'Hearth', type: 'gear', rarity: 'fused', cost: 1, target: 'none', v: [5, 7], exhaust: true, text: '+{v} Light. Heal {v}. Reveal everything within 3. Exhaust.', flavor: 'For a minute it is almost a living room.' }),
  C({ id: 'dynamo', fam: 'lamp', from: ['thermos', 'battery'], name: 'Flask Dynamo', type: 'gear', rarity: 'fused', cost: 1, target: 'none', v: [3, 4], text: 'Draw {v}. Next turn: +2 Energy.', flavor: 'Runs on tea. So do you.' }),
  C({ id: 'selfiestand', fam: 'lamp', from: ['snapshot', 'decoy'], name: 'Selfie Stand', type: 'gear', rarity: 'fused', cost: 1, target: 'open', range: 3, v: [3, 4], text: 'Set up a cardboard you within {r}. The flash Stuns everything within 2 of it, and creatures chase it for {v} turns.', flavor: 'It has more followers than you.' }),
  C({ id: 'mushroomcloud', fam: 'spore', from: ['sporebomb', 'mycelium'], name: 'Mushroom Cloud', type: 'gear', rarity: 'fused', cost: 2, target: 'cell', range: 4, v: [3, 5], text: 'Creatures within 2 of a spot up to {r} away get {v} Poison.', flavor: 'The Commons would like it noted that they voted against this.' }),
  C({ id: 'quillburst', fam: 'spore', from: ['dart', 'puffball'], name: 'Quill Burst', type: 'gear', rarity: 'fused', cost: 1, target: 'none', v: [4, 6], text: 'Deal {v} to every creature within 2, and give each {v} Poison.', flavor: 'Personal space, enforced.' }),
  C({ id: 'properlunch', fam: 'spore', from: ['firstaid', 'ration'], name: 'Proper Lunch', type: 'gear', rarity: 'fused', cost: 0, target: 'none', v: [5, 8], exhaust: true, text: 'Heal {v}. +2 Steps. +1 Energy. Exhaust.', flavor: 'With a napkin and everything.' }),
  C({ id: 'reaper', fam: 'spore', from: ['harvest', 'leech'], name: 'Bumper Crop', type: 'gear', rarity: 'fused', cost: 1, target: 'mob', range: 3, v: [2, 3], text: 'Deal {v}× a creature’s Poison to it, within {r}. The Poison stays. Heal 3 if this defeats it.', flavor: 'It was a very good year.' }),
  C({ id: 'livingcoat', fam: 'spore', from: ['mosscloak', 'compost'], name: 'Living Coat', type: 'gear', rarity: 'fused', cost: 1, target: 'none', v: [9, 13], text: 'Gain {v} Block. This turn, creatures that hit you up close get 4 Poison.', flavor: 'It has opinions about your posture.' }),
];

export const CARDS: Record<string, CardDef> = Object.fromEntries(CARD_LIST.map((c) => [c.id, c]));

export function cardCost(id: string, up?: boolean): number {
  const c = CARDS[id];
  return up && c.upCost !== undefined ? c.upCost : c.cost;
}
export function cardV(id: string, up?: boolean): number {
  return CARDS[id].v[up ? 1 : 0];
}
export function cardRange(id: string, up?: boolean): number {
  const c = CARDS[id];
  return (up && c.upRange !== undefined ? c.upRange : c.range) ?? 0;
}
export function cardText(id: string, up?: boolean): string {
  return CARDS[id].text.replace(/\{v\}/g, String(cardV(id, up))).replace(/\{r\}/g, String(cardRange(id, up))).replace('Bars+0', 'Bars');
}

export const RARITY_PRICE: Record<Rarity, number> = { starter: 14, common: 18, uncommon: 28, rare: 42, fused: 60 };

// ---------------- fusion

export const FUSIONS = CARD_LIST.filter((c) => c.from);
/** What a card can be fused with, and into what. */
export function partnersOf(id: string): { with: string; into: string }[] {
  return FUSIONS.filter((f) => f.from!.includes(id)).map((f) => ({ with: f.from![0] === id ? f.from![1] : f.from![0], into: f.id }));
}
/** The partner of `id` already in this kit, if there is one. */
export function partnerHeld(id: string, kit: { id: string }[]): string | undefined {
  return partnersOf(id).find((p) => kit.some((k) => k.id === p.with))?.with;
}
