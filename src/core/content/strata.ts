// The five layers of the Moho, their palettes, quirks and Outage bosses.

export interface Palette {
  bg: string;
  bg2: string;
  rock: string;
  rockHi: string;
  floor: string;
  floorHi: string;
  accent: string;
  signal: string;
  warm: string;
}

export interface StratumDef {
  id: string;
  name: string;
  faction: string;
  depth: string;
  blurb: string;
  pal: Palette;
  rockRate: number;
  subs: number;
  hazard: 'junk' | 'moss' | 'vent' | 'dead' | 'mix';
  adj: string[];
  noun: string[];
  boss: string;
}

export const STRATA: StratumDef[] = [
  {
    id: 'junk', name: 'The Junkmarket', faction: 'Scrap Guild', depth: '−2 km',
    blurb: 'Scavengers trade everything that falls through the sinkholes. Their Wi-Fi is held together with tape.',
    pal: { bg: '#0d0b14', bg2: '#1a1424', rock: '#2a2233', rockHi: '#3d3149', floor: '#1b1724', floorHi: '#272033', accent: '#ff8a3d', signal: '#3df5ff', warm: '#ffc35a' },
    rockRate: 0.42, subs: 8, hazard: 'junk',
    adj: ['Rusty', 'Tin Can', 'Scrap', 'Neon', 'Dumpster', 'Gravel', 'Pothole', 'Overflow', 'Bent Fork'],
    noun: ['Alley', 'Yard', 'Row', 'Heap', 'Arcade', 'Lot', 'Underpass', 'Swap Meet'],
    boss: 'baron',
  },
  {
    id: 'myc', name: 'The Mycelium Commons', faction: 'Spore Co-op', depth: '−9 km',
    blurb: 'A fungal cooperative whose routers are alive and whose meetings never end.',
    pal: { bg: '#07110e', bg2: '#0f1f1a', rock: '#1c2b25', rockHi: '#2a3f35', floor: '#0f1c18', floorHi: '#172a23', accent: '#b6ff5c', signal: '#5cffc8', warm: '#ffd36e' },
    rockRate: 0.4, subs: 9, hazard: 'moss',
    adj: ['Spore', 'Gill', 'Puffball', 'Truffle', 'Damp', 'Lichen', 'Morel', 'Shelf'],
    noun: ['Hollow', 'Commons', 'Patch', 'Grove', 'Ring', 'Cellar', 'Bloomery'],
    boss: 'bloom',
  },
  {
    id: 'magma', name: 'The Magma Ministry', faction: 'Ministry of Heat', depth: '−24 km',
    blurb: 'A geothermal bureaucracy. Every router needs a permit. Every permit needs a router.',
    pal: { bg: '#120706', bg2: '#22100c', rock: '#33191a', rockHi: '#4a2424', floor: '#1d0e0d', floorHi: '#2b1513', accent: '#ff5a3d', signal: '#ffd84a', warm: '#ff9a4a' },
    rockRate: 0.4, subs: 10, hazard: 'vent',
    adj: ['Basalt', 'Ember', 'Obsidian', 'Cinder', 'Sulfur', 'Red Tape', 'Form 27-B', 'Bureau'],
    noun: ['Plaza', 'Ward', 'Annex', 'Block', 'Quarter', 'Office Park', 'Queue'],
    boss: 'audit',
  },
  {
    id: 'choir', name: 'The Resonant Choir', faction: 'Crystal Choir', depth: '−61 km',
    blurb: 'Crystal monks who sing packets across the dark. Signal rings through the stone like a bell.',
    pal: { bg: '#090a18', bg2: '#141530', rock: '#1f2040', rockHi: '#2e2f5c', floor: '#11122a', floorHi: '#1a1b3a', accent: '#c88aff', signal: '#8ab4ff', warm: '#ffd1f0' },
    rockRate: 0.38, subs: 10, hazard: 'dead',
    adj: ['Quartz', 'Amethyst', 'Echo', 'Prism', 'Hymn', 'Silica', 'Chime', 'Tuning Fork'],
    noun: ['Nave', 'Cloister', 'Hall', 'Vault', 'Loft', 'Cavern', 'Reliquary'],
    boss: 'silence',
  },
  {
    id: 'core', name: 'The Core', faction: 'The Root Server', depth: '−6,371 km',
    blurb: 'Everything down here was built around this signal. Nobody remembers who plugged it in.',
    pal: { bg: '#0a0608', bg2: '#1c0f14', rock: '#2a1a20', rockHi: '#40262f', floor: '#170c11', floorHi: '#24131a', accent: '#ffffff', signal: '#ff6ad5', warm: '#ffe08a' },
    rockRate: 0.36, subs: 12, hazard: 'mix',
    adj: ['Root'], noun: ['Server'],
    boss: 'root',
  },
];

export interface BossDef {
  id: string;
  name: string;
  text: string;
  taunt: string;
}

export const BOSSES: Record<string, BossDef> = {
  baron: { id: 'baron', name: 'The Junk Baron', text: 'Every ping, two piles of surface junk crash into the district.', taunt: '“Everything that falls is MINE. Including you.”' },
  bloom: { id: 'bloom', name: 'The Bloom', text: 'Static Moss starts everywhere and spreads 3 cells per ping.', taunt: '“…grow… connect… grow…”' },
  audit: { id: 'audit', name: 'The Audit', text: 'You may place at most 2 parts per ping. Vents everywhere.', taunt: '“Please have your receipts ready.”' },
  silence: { id: 'silence', name: 'The Silence', text: 'Three zones of dead air drift through the hall, swallowing every signal they touch.', taunt: '“ ”' },
  root: { id: 'root', name: 'The Root Server', text: '5 pings. A bit of every hazard. The final ping is the REBOOT: it scores ×3.', taunt: '“HAVE YOU TRIED TURNING ME OFF AND ON AGAIN?”' },
};

export interface QuirkDef {
  id: string;
  name: string;
  text: string;
  demand: number; // demand multiplier
  quartz: number; // bonus quartz
  tierUp?: boolean;
}

export const QUIRKS: Record<string, QuirkDef> = {
  packed: { id: 'packed', name: 'Packed Block', text: '+3 subscribers. Demand +25%.', demand: 1.25, quartz: 4 },
  geodes: { id: 'geodes', name: 'Geode Vein', text: 'The rock is full of geodes.', demand: 1, quartz: 0 },
  oldwire: { id: 'oldwire', name: 'Old Wiring', text: 'Uplink −1 Power. Better reward.', demand: 1, quartz: 3, tierUp: true },
  quiet: { id: 'quiet', name: 'Quiet Hours', text: 'No hazards. Less Quartz.', demand: 1, quartz: -5 },
  archive: { id: 'archive', name: 'Abandoned Archive', text: '+2 lost data caches to find.', demand: 1.05, quartz: 0 },
  vip: { id: 'vip', name: 'VIP Block', text: 'High-demand subscribers move in. Demand +15%.', demand: 1.15, quartz: 2 },
  cramped: { id: 'cramped', name: 'Cramped Tunnels', text: 'More rock. Demand −15%.', demand: 0.85, quartz: 0 },
  rush: { id: 'rush', name: 'Rush Order', text: 'Only 3 pings. Demand −30%. Better reward.', demand: 0.7, quartz: 5, tierUp: true },
  generous: { id: 'generous', name: 'Generous Locals', text: '+8 Quartz on clear.', demand: 1.05, quartz: 8 },
};

export const QUIRK_IDS = Object.keys(QUIRKS);
