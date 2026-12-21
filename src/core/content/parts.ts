// Parts are the cards in your Kit. Each ping you draw a hand and spend Power to deploy them.

export type PartKind = 'tx' | 'struct' | 'instant' | 'tool';
export type Rarity = 'starter' | 'common' | 'uncommon' | 'rare';

export interface PartDef {
  id: string;
  name: string;
  kind: PartKind;
  cost: number;
  /** transmitter power */
  power?: number;
  rarity: Rarity;
  text: string;
  upText: string;
  flavor: string;
  /** must be unlocked in the profile before it appears in pools */
  locked?: boolean;
  /** removed from the job's cycle when played (instants) */
  once?: boolean;
  /** transmitter that burns out after N pings */
  life?: number;
  /** placement target: floor (default), vent, rock, any covered cell */
  target?: 'floor' | 'vent' | 'rock' | 'covered' | 'none';
}

export const PARTS: Record<string, PartDef> = {
  router: {
    id: 'router', name: 'Router', kind: 'tx', cost: 1, power: 3, rarity: 'starter',
    text: 'Transmitter. Power 3.', upText: 'Transmitter. Power 4.',
    flavor: 'Beige. Blinking. Reliable.',
  },
  antenna: {
    id: 'antenna', name: 'Long Antenna', kind: 'tx', cost: 2, power: 5, rarity: 'common',
    text: 'Transmitter. Power 5.', upText: 'Transmitter. Power 6.',
    flavor: 'Salvaged from a weather station that fell through a sinkhole.',
  },
  hotspot: {
    id: 'hotspot', name: 'Pocket Hotspot', kind: 'tx', cost: 0, power: 2, rarity: 'starter', life: 2,
    text: 'Transmitter. Power 2. Burns out after 2 pings.', upText: 'Transmitter. Power 3. Burns out after 2 pings.',
    flavor: '“Battery 4%.”',
  },
  drill: {
    id: 'drill', name: 'Drill', kind: 'tool', cost: 1, rarity: 'starter', target: 'rock',
    text: 'Destroy a rock next to signal. Geodes and junk pay out Quartz.', upText: 'Costs 0. Destroy a rock next to signal. Geodes and junk pay out Quartz.',
    flavor: 'The oldest networking tool in the Moho.',
  },
  booster: {
    id: 'booster', name: 'Booster', kind: 'struct', cost: 1, rarity: 'starter',
    text: 'Adjacent transmitters get +1 Power.', upText: 'Adjacent transmitters get +2 Power.',
    flavor: 'Mostly a fan with ambitions.',
  },
  spore: {
    id: 'spore', name: 'Spore Repeater', kind: 'tx', cost: 1, power: 2, rarity: 'common',
    text: 'Transmitter. Power 2. Grows +1 Power after each ping (max 6).', upText: 'Transmitter. Power 3. Grows +1 Power after each ping (max 7).',
    flavor: 'A living router. Water it with packets.',
  },
  mesh: {
    id: 'mesh', name: 'Mesh Node', kind: 'tx', cost: 1, power: 2, rarity: 'common',
    text: 'Transmitter. Power 2, +1 for each other Mesh Node (max +3).', upText: 'Transmitter. Power 3, +1 for each other Mesh Node (max +3).',
    flavor: 'Alone it is nothing. Together it is still mostly nothing, but louder.',
  },
  tuner: {
    id: 'tuner', name: 'Crystal Tuner', kind: 'struct', cost: 1, rarity: 'common',
    text: 'Adjacent subscribers get +1 bar.', upText: 'Adjacent subscribers get +2 bars.',
    flavor: 'Hums in B-flat. The Choir insists it is “more of a C.”',
  },
  kiosk: {
    id: 'kiosk', name: 'Ad Kiosk', kind: 'struct', cost: 0, rarity: 'common',
    text: 'Each ping: +4 KB per bar on its cell.', upText: 'Each ping: +7 KB per bar on its cell.',
    flavor: 'SPONSORED BY GRAVEL-COLA™. Now with more gravel.',
  },
  billboard: {
    id: 'billboard', name: 'Billboard', kind: 'struct', cost: 1, rarity: 'uncommon',
    text: '+0.3 Mult for each covered subscriber next to it.', upText: '+0.5 Mult for each covered subscriber next to it.',
    flavor: '“HAVE YOU TRIED TURNING IT OFF AND ON AGAIN?”',
  },
  dish: {
    id: 'dish', name: 'Satellite Dish', kind: 'tx', cost: 2, power: 4, rarity: 'uncommon',
    text: 'Transmitter. Power 4. Signal passes through rock (cost 2).', upText: 'Transmitter. Power 5. Signal passes through rock (cost 2).',
    flavor: 'Points at a sky nobody down here has seen.',
  },
  tower: {
    id: 'tower', name: 'Relay Tower', kind: 'tx', cost: 3, power: 7, rarity: 'rare', locked: true,
    text: 'Transmitter. Power 7.', upText: 'Transmitter. Power 8.',
    flavor: 'Municipal-grade. Comes with a ribbon-cutting ceremony.',
  },
  firewall: {
    id: 'firewall', name: 'Firewall', kind: 'struct', cost: 1, rarity: 'common',
    text: 'Clears Moss within 1 and blocks it from growing there. Neighbors gain +1 bar.', upText: 'Clears Moss within 2 and blocks it from growing there. Neighbors gain +1 bar.',
    flavor: 'Literally a wall. Literally on fire.',
  },
  tap: {
    id: 'tap', name: 'Geothermal Tap', kind: 'struct', cost: 1, rarity: 'common', target: 'vent',
    text: 'Place on a heat vent: caps it and gives +1 max Power this job.', upText: 'Place on a heat vent: caps it and gives +2 max Power this job.',
    flavor: 'Free energy! Paperwork not included.',
  },
  coffee: {
    id: 'coffee', name: 'Coffee', kind: 'instant', cost: 0, rarity: 'starter', target: 'none',
    text: 'Draw 2 parts.', upText: 'Draw 3 parts.',
    flavor: 'Lava Java. Roasted on actual lava.',
  },
  overclock: {
    id: 'overclock', name: 'Overclock', kind: 'instant', cost: 1, rarity: 'uncommon', target: 'none',
    text: 'All transmitters +1 Power until the next ping.', upText: 'All transmitters +2 Power until the next ping.',
    flavor: 'Smells like toast. That is normal.',
  },
  powerbank: {
    id: 'powerbank', name: 'Power Bank', kind: 'instant', cost: 0, rarity: 'uncommon', target: 'none', once: true,
    text: '+2 Power. Once per job.', upText: '+3 Power. Once per job.',
    flavor: 'Fully charged, for once.',
  },
  drone: {
    id: 'drone', name: 'Survey Drone', kind: 'tool', cost: 0, rarity: 'common', target: 'covered',
    text: 'Reveal everything within 2 of a covered cell. Draw 1.', upText: 'Reveal everything within 3 of a covered cell. Draw 1.',
    flavor: 'Bonks into stalactites professionally.',
  },
  sniffer: {
    id: 'sniffer', name: 'Packet Sniffer', kind: 'struct', cost: 1, rarity: 'uncommon', locked: true,
    text: 'Each ping: +1 Quartz per 2 covered subscribers within 2.', upText: 'Each ping: +1 Quartz per covered subscriber within 2.',
    flavor: 'Technically legal in three of the four strata.',
  },
  amp: {
    id: 'amp', name: 'Resonance Amp', kind: 'struct', cost: 2, rarity: 'rare', locked: true,
    text: 'Subscribers within 1 with 5 bars pay ×2.', upText: 'Subscribers within 2 with 5 bars pay ×2.',
    flavor: 'Built by the Choir to sing one perfect note forever.',
  },
  cache: {
    id: 'cache', name: 'Edge Cache', kind: 'struct', cost: 1, rarity: 'rare', locked: true,
    text: 'Each ping: +10% of the previous ping’s score.', upText: 'Each ping: +20% of the previous ping’s score.',
    flavor: 'Remembers everything. Judges nothing. Mostly.',
  },
};

export const PART_IDS = Object.keys(PARTS);

export function partPower(id: string, up?: boolean): number {
  const p = PARTS[id];
  let pw = p.power ?? 0;
  if (up) {
    pw += 1;
  }
  return pw;
}

export function partCost(id: string, up?: boolean): number {
  const p = PARTS[id];
  if (id === 'drill' && up) return 0;
  return p.cost;
}

export function partText(id: string, up?: boolean): string {
  const p = PARTS[id];
  return up ? p.upText : p.text;
}

export const RARITY_PRICE: Record<Rarity, number> = { starter: 14, common: 18, uncommon: 28, rare: 42 };
