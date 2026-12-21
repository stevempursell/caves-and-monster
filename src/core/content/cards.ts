// Kit cards. Gear works anywhere. Tech (cyan) runs on the Hum: it scales with the Bars where you stand
// and cannot be played at 0 Bars. Effects are implemented in core/cave.ts.

export type Rarity = 'starter' | 'common' | 'uncommon' | 'rare';
export type Target =
  | 'none'
  | 'mob' // a creature within range (line of sight if los)
  | 'adjmob' // orthogonally adjacent creature
  | 'strike' // adjacent creature OR adjacent rock (Pickaxe)
  | 'cell' // any cell within range
  | 'open' // a seen, free, walkable cell within range
  | 'line' // a cell in the same row/column within range
  | 'signal' // a seen, free, walkable cell that has signal
  | 'relay'; // a seen offline relay

export interface CardDef {
  id: string;
  name: string;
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
}

const C = (d: CardDef) => d;

export const CARD_LIST: CardDef[] = [
  // ---- starter gear
  C({ id: 'pickaxe', name: 'Pickaxe', type: 'gear', rarity: 'starter', cost: 1, target: 'strike', v: [5, 8], text: 'Deal {v} to an adjacent creature, or dig out an adjacent rock.', flavor: 'Standard issue. The rock is not.' }),
  C({ id: 'sling', name: 'Sling', type: 'gear', rarity: 'starter', cost: 1, target: 'mob', range: 3, upRange: 4, los: true, v: [3, 5], text: 'Deal {v} to a creature within {r}.', flavor: 'The cave supplies the ammunition.' }),
  C({ id: 'brace', name: 'Brace', type: 'gear', rarity: 'starter', cost: 1, target: 'none', v: [5, 8], text: 'Gain {v} Block.', flavor: 'Helmet on. Elbows in.' }),
  C({ id: 'flare', name: 'Flare', type: 'gear', rarity: 'starter', cost: 1, target: 'cell', range: 4, upRange: 5, v: [1, 2], text: 'Light up everything within 2 of a spot up to {r} away. Creatures within {v} of it are Stunned.', flavor: 'For a moment the cavern has a ceiling.' }),
  C({ id: 'zap', name: 'Zap', type: 'tech', rarity: 'starter', cost: 1, target: 'mob', range: 3, los: true, v: [2, 3], text: 'Deal {v}×Bars to a creature within {r}.', flavor: 'Your phone was not built for this. The Hum does not care.' }),
  // ---- common
  C({ id: 'hustle', name: 'Hustle', type: 'gear', rarity: 'common', cost: 0, target: 'none', v: [2, 3], text: '+{v} Steps this turn.', flavor: 'Walk with purpose. Preferably away.' }),
  C({ id: 'thermos', name: 'Thermos', type: 'gear', rarity: 'common', cost: 1, target: 'none', v: [2, 3], text: 'Draw {v} cards.', flavor: 'Still warm. Somehow still warm.' }),
  C({ id: 'shove', name: 'Shove', type: 'gear', rarity: 'common', cost: 0, target: 'adjmob', v: [4, 7], text: 'Push an adjacent creature 2 cells. If it hits something, it takes {v} and is Stunned.', flavor: 'Diplomacy, abbreviated.' }),
  C({ id: 'rope', name: 'Rope & Hook', type: 'gear', rarity: 'common', cost: 1, upCost: 0, target: 'open', range: 3, v: [3, 3], text: 'Swing to a lit, free cell within {r}, over anything in between.', flavor: 'Thirty metres of confidence.' }),
  C({ id: 'firstaid', name: 'First Aid', type: 'gear', rarity: 'common', cost: 1, target: 'none', v: [4, 7], exhaust: true, text: 'Heal {v}. Exhaust.', flavor: 'The plasters have little moles on them.' }),
  C({ id: 'lantern', name: 'Spare Lantern', type: 'gear', rarity: 'common', cost: 1, target: 'none', v: [2, 4], exhaust: true, text: '+{v} Light. Reveal everything within 3. Exhaust.', flavor: 'Burns glow-lichen oil. Smells of toast.' }),
  C({ id: 'snapshot', name: 'Snapshot', type: 'gear', rarity: 'common', cost: 1, target: 'mob', range: 3, los: true, v: [3, 5], text: 'Photograph a creature within {r}: the flash Stuns it. First photo of each creature here: +{v} Quartz.', flavor: 'For the field guide. And the group chat.' }),
  C({ id: 'hotspot', name: 'Pocket Relay', type: 'gear', rarity: 'common', cost: 1, target: 'open', range: 1, v: [3, 4], text: 'Set down a relay beside you: signal Power {v} for {v} turns.', flavor: 'A Moho child’s toy. It outperforms your office.' }),
  C({ id: 'firewall', name: 'Firewall', type: 'tech', rarity: 'common', cost: 1, target: 'none', v: [2, 3], text: 'Gain {v}×Bars Block.', flavor: 'It is, alarmingly, an actual wall of fire.' }),
  C({ id: 'ping', name: 'Ping', type: 'tech', rarity: 'common', cost: 0, target: 'none', v: [1, 2], text: 'Reveal everything within Bars+1. Draw {v}.', flavor: 'The cave answers. Mostly.' }),
  C({ id: 'ration', name: 'Cave Ration', type: 'gear', rarity: 'common', cost: 0, target: 'none', v: [1, 2], exhaust: true, text: 'Heal {v}. +1 Step. Exhaust.', flavor: 'Mushroom jerky. Do not ask which mushroom.' }),
  // ---- uncommon
  C({ id: 'snare', name: 'Snare', type: 'gear', rarity: 'uncommon', cost: 1, target: 'open', range: 1, v: [7, 11], text: 'Set a snare beside you. The first creature to step in takes {v} and is Stunned.', flavor: 'Patience, with teeth.' }),
  C({ id: 'decoy', name: 'Decoy', type: 'gear', rarity: 'uncommon', cost: 1, target: 'open', range: 2, v: [2, 3], text: 'Place a noisy decoy within 2. Creatures chase it instead of you for {v} turns.', flavor: 'Plays the hold music from the Ministry. Irresistible.' }),
  C({ id: 'dynamite', name: 'Blasting Charge', type: 'gear', rarity: 'uncommon', cost: 2, target: 'cell', range: 3, v: [9, 13], text: 'Deal {v} to everything within 1 of a spot up to {r} away (you too). Shatters rock.', flavor: 'Survey regulation 14: announce “fire in the hole.”' }),
  C({ id: 'rebar', name: 'Rebar', type: 'gear', rarity: 'uncommon', cost: 2, target: 'adjmob', v: [12, 17], text: 'Deal {v} to an adjacent creature.', flavor: 'Fell from the rig with you. Loyal.' }),
  C({ id: 'adrenaline', name: 'Adrenaline', type: 'gear', rarity: 'uncommon', cost: 0, target: 'none', v: [2, 3], exhaust: true, text: '+{v} Energy. Exhaust.', flavor: 'Side effects include everything.' }),
  C({ id: 'dash', name: 'Courier Dash', type: 'gear', rarity: 'uncommon', cost: 1, target: 'line', range: 4, v: [6, 9], text: 'Sprint in a straight line up to {r}. A creature in the way takes {v}.', flavor: 'Moho couriers deliver in thirty minutes or the tunnel is free.' }),
  C({ id: 'battery', name: 'Battery Pack', type: 'gear', rarity: 'uncommon', cost: 1, target: 'none', v: [2, 3], text: 'Next turn: +{v} Energy and draw 1 more.', flavor: 'Charged from a geothermal socket shaped like a nostril.' }),
  C({ id: 'sporebomb', name: 'Spore Bomb', type: 'gear', rarity: 'uncommon', cost: 1, target: 'cell', range: 3, v: [3, 4], text: 'Creatures within 1 of a spot up to {r} away get {v} Poison.', flavor: 'A gift from the Commons. They said “gift.”' }),
  C({ id: 'mycelium', name: 'Mycelium Patch', type: 'gear', rarity: 'uncommon', cost: 1, target: 'open', range: 1, v: [2, 3], text: 'Plant beside you. Each turn, creatures within 1 of it gain {v} Poison. Lasts 3 turns.', flavor: 'It grows where you leave it. And slightly where you didn’t.' }),
  C({ id: 'translate', name: 'Translate', type: 'tech', rarity: 'uncommon', cost: 1, target: 'mob', range: 0, v: [2, 3], text: 'A creature within Bars cells turns Docile for {v} turns. Not bosses.', flavor: '“It says it was just as scared of you.”' }),
  C({ id: 'hailcart', name: 'Hail-a-Cart', type: 'tech', rarity: 'uncommon', cost: 1, upCost: 0, target: 'signal', v: [0, 0], text: 'Ride to any lit, free cell that has signal.', flavor: 'Your driver, Grint, is 2 stalagmites away.' }),
  C({ id: 'lens', name: 'Crystal Lens', type: 'gear', rarity: 'uncommon', cost: 0, target: 'none', v: [2, 3], text: '+{v} Bars for the rest of this turn.', flavor: 'Hold it up and the Hum gets opinions.' }),
  C({ id: 'tuningfork', name: 'Tuning Fork', type: 'tech', rarity: 'uncommon', cost: 1, target: 'none', v: [0, 2], text: 'Creatures within 2 take Bars+{v} and are pushed back 1.', flavor: 'The Choir’s only weapon. They call it a correction.' }),
  C({ id: 'remote', name: 'Remote Reboot', type: 'gear', rarity: 'uncommon', cost: 1, upCost: 0, target: 'relay', v: [1, 1], text: 'Switch on any relay you can see. Draw 1.', flavor: 'Have you tried turning the mountain off and on again?' }),
  // ---- rare
  C({ id: 'feedback', name: 'Feedback Loop', type: 'tech', rarity: 'rare', cost: 2, target: 'mob', range: 2, upRange: 4, los: true, v: [1, 1], text: 'Deal Bars×Bars to a creature within {r}.', flavor: 'Five bars. Twenty-five regrets.', locked: true }),
  C({ id: 'meshnet', name: 'Mesh Net', type: 'tech', rarity: 'rare', cost: 2, upCost: 1, target: 'none', v: [1, 1], exhaust: true, text: 'Stun every creature standing in signal. Exhaust.', flavor: 'Everyone, please hold.', locked: true }),
  C({ id: 'surge', name: 'Surge', type: 'tech', rarity: 'rare', cost: 1, target: 'none', v: [3, 5], text: 'Deal {v} to every awake creature for each relay that is on.', flavor: 'The lights flicker three strata up.', locked: true }),
  C({ id: 'overgrowth', name: 'Overgrowth', type: 'gear', rarity: 'rare', cost: 1, target: 'none', v: [2, 3], text: 'Double the Poison on every creature, then give each +{v}.', flavor: 'The Commons calls this “networking.”', locked: true }),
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
  return CARDS[id].text.replace(/\{v\}/g, String(cardV(id, up))).replace(/\{r\}/g, String(cardRange(id, up)));
}

export const RARITY_PRICE: Record<Rarity, number> = { starter: 14, common: 18, uncommon: 28, rare: 42 };
