// The five strata of the Moho: palettes, peoples, hazards, wardens, and cave quirks.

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
  /** creatures in an ordinary cave */
  mobs: number;
  hazard: 'none' | 'moss' | 'vent' | 'dead' | 'mix';
  adj: string[];
  noun: string[];
  boss: string;
}

export const STRATA: StratumDef[] = [
  {
    id: 'burrows', name: 'The Burrows', faction: 'Burrow Cooperative', depth: '−2 km',
    blurb: 'Tinkers and gravel farmers under a ceiling of fallen surface junk. They have never seen the sky, and they have opinions about it.',
    pal: { bg: '#0d0b14', bg2: '#1a1424', rock: '#2a2233', rockHi: '#3d3149', floor: '#1b1724', floorHi: '#272033', accent: '#ff8a3d', signal: '#3df5ff', warm: '#ffc35a' },
    rockRate: 0.42, mobs: 3, hazard: 'none',
    adj: ['Rusty', 'Tin Can', 'Gravel', 'Lamplit', 'Pothole', 'Crooked', 'Bent Fork', 'Dripping'],
    noun: ['Warren', 'Gallery', 'Row', 'Scree', 'Crawl', 'Undercroft', 'Sump', 'Swap Meet'],
    boss: 'hoarder',
  },
  {
    id: 'commons', name: 'The Mycelium Commons', faction: 'Spore Commons', depth: '−9 km',
    blurb: 'A fungal cooperative that thinks with its roots. The first network down here was grown, not built.',
    pal: { bg: '#07110e', bg2: '#0f1f1a', rock: '#1c2b25', rockHi: '#2a3f35', floor: '#0f1c18', floorHi: '#172a23', accent: '#b6ff5c', signal: '#5cffc8', warm: '#ffd36e' },
    rockRate: 0.4, mobs: 3, hazard: 'moss',
    adj: ['Spore', 'Gill', 'Puffball', 'Truffle', 'Damp', 'Lichen', 'Morel', 'Shelf'],
    noun: ['Hollow', 'Commons', 'Patch', 'Grove', 'Ring', 'Cellar', 'Bloomery'],
    boss: 'bloom',
  },
  {
    id: 'ministry', name: 'The Magma Ministry', faction: 'Ministry of Heat', depth: '−24 km',
    blurb: 'A geothermal bureaucracy that taxes warmth and stamps everything, including visitors.',
    pal: { bg: '#120706', bg2: '#22100c', rock: '#33191a', rockHi: '#4a2424', floor: '#1d0e0d', floorHi: '#2b1513', accent: '#ff5a3d', signal: '#ffd84a', warm: '#ff9a4a' },
    rockRate: 0.4, mobs: 4, hazard: 'vent',
    adj: ['Basalt', 'Ember', 'Obsidian', 'Cinder', 'Sulfur', 'Red Tape', 'Form 27-B', 'Bureau'],
    noun: ['Plaza', 'Ward', 'Annex', 'Block', 'Quarter', 'Archive', 'Queue'],
    boss: 'auditor',
  },
  {
    id: 'choir', name: 'The Resonant Choir', faction: 'Crystal Choir', depth: '−61 km',
    blurb: 'Monks who sing to the crystal and hear it sing back. They call the signal the Hum, and they are not surprised you can hear it too.',
    pal: { bg: '#090a18', bg2: '#141530', rock: '#1f2040', rockHi: '#2e2f5c', floor: '#11122a', floorHi: '#1a1b3a', accent: '#c88aff', signal: '#8ab4ff', warm: '#ffd1f0' },
    rockRate: 0.38, mobs: 4, hazard: 'dead',
    adj: ['Quartz', 'Amethyst', 'Echo', 'Prism', 'Hymn', 'Silica', 'Chime', 'Tuning Fork'],
    noun: ['Nave', 'Cloister', 'Hall', 'Vault', 'Loft', 'Cavern', 'Reliquary'],
    boss: 'silence',
  },
  {
    id: 'core', name: 'The Core', faction: 'The Root', depth: '−6,371 km',
    blurb: 'Everything down here was built around one signal. This is where it starts.',
    pal: { bg: '#0a0608', bg2: '#1c0f14', rock: '#2a1a20', rockHi: '#40262f', floor: '#170c11', floorHi: '#24131a', accent: '#ffffff', signal: '#ff6ad5', warm: '#ffe08a' },
    rockRate: 0.34, mobs: 3, hazard: 'mix',
    adj: ['Root'], noun: ['Chamber'],
    boss: 'root',
  },
];

export interface QuirkDef {
  id: string;
  name: string;
  text: string;
  quartz: number; // bonus quartz on leaving
  tierUp?: boolean;
}

export const QUIRKS: Record<string, QuirkDef> = {
  packed: { id: 'packed', name: 'Crowded', text: '+2 creatures. More to find.', quartz: 6 },
  geodes: { id: 'geodes', name: 'Geode Vein', text: 'The rock is full of geodes.', quartz: 0 },
  dark: { id: 'dark', name: 'Thin Air', text: 'Your lamp burns fast: −3 Light. Better reward.', quartz: 3, tierUp: true },
  quiet: { id: 'quiet', name: 'Quiet Hours', text: 'One creature fewer. Less to find.', quartz: -3 },
  archive: { id: 'archive', name: 'Lost Archive', text: '+2 data packets to recover.', quartz: 0 },
  wired: { id: 'wired', name: 'Well Kept', text: 'Every relay is already on.', quartz: 0 },
  unlit: { id: 'unlit', name: 'Blackout', text: 'No relay is on when you arrive. Better reward.', quartz: 3, tierUp: true },
  gate: { id: 'gate', name: 'Sealed Shaft', text: 'The way down opens only when every relay is on.', quartz: 6 },
  cramped: { id: 'cramped', name: 'Tight Squeeze', text: 'More rock, fewer ways round.', quartz: 2 },
  locals: { id: 'locals', name: 'Friendly Locals', text: 'Somebody down here wants to meet you.', quartz: 4 },
};

export const QUIRK_IDS = Object.keys(QUIRKS);
