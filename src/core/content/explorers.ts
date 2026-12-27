// Playable explorers: each has a starting Kit and a knack.

export interface ExplorerDef {
  id: string;
  name: string;
  title: string;
  knack: string;
  bio: string;
  kit: string[];
  hp: number;
  quartz: number;
  unlock: string;
  color: string;
}

export const EXPLORERS: ExplorerDef[] = [
  {
    id: 'surveyor', name: 'Dana Okafor', title: 'The Surveyor',
    knack: 'Hard Hat: the first hit in each cave does no damage. Starts with 25 Quartz for shops.',
    bio: 'Geologist on the reopened Mohole rig. Was on the drill floor when the floor stopped being there.',
    kit: ['pickaxe', 'pickaxe', 'pickaxe', 'sling', 'sling', 'brace', 'brace', 'brace', 'flare', 'zap'],
    hp: 24, quartz: 25, unlock: 'Available from the start.', color: '#ffc35a',
  },
  {
    id: 'forager', name: 'Sporewright Ulm', title: 'The Forager',
    knack: 'Green Thumb: whenever you Poison a creature, it gets 1 more.',
    bio: 'Votes in the Commons. Has been outvoted by a mushroom. Left to see if the surface is real.',
    kit: ['pickaxe', 'pickaxe', 'sling', 'sporebomb', 'mycelium', 'brace', 'brace', 'brace', 'ration', 'glowstick'],
    hp: 18, quartz: 15, unlock: 'Get past the Bloom (Stratum II).', color: '#b6ff5c',
  },
  {
    id: 'courier', name: 'Basalta Quickstep', title: 'The Courier',
    knack: 'Thirty Minutes Or Less: +1 Step every turn. Starts with 15 max HP.',
    bio: 'Ministry parcel runner, badge no. 7. Badges 1 to 6 are still in a queue.',
    kit: ['pickaxe', 'pickaxe', 'dash', 'dash', 'shove', 'sling', 'brace', 'brace', 'hustle', 'snare'],
    hp: 15, quartz: 15, unlock: 'Get past the Auditor (Stratum III).', color: '#ff9a4a',
  },
  {
    id: 'cantor', name: 'Cantor Vey', title: 'The Cantor',
    knack: 'Perfect Pitch: always counts +1 Bar, even with no signal.',
    bio: 'Sang the Hum for forty years. Wants a word with whoever is on the other end.',
    kit: ['zap', 'zap', 'zap', 'firewall', 'firewall', 'tuningfork', 'hotspot', 'pickaxe', 'pickaxe', 'brace'],
    hp: 22, quartz: 15, unlock: 'Reach the surface once.', color: '#c88aff',
  },
];

export const EXPLORER_BY_ID: Record<string, ExplorerDef> = Object.fromEntries(EXPLORERS.map((t) => [t.id, t]));
