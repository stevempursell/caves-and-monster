// The Mohofolk who pay for your Wi-Fi. Payout per ping = rate × bars (bars capped at 5).

export interface SubDef {
  id: string;
  name: string;
  rate: number;
  minBars?: number;
  text: string;
  quotes: string[];
  /** spawn weight per stratum [junk, myc, magma, choir, core] */
  w: [number, number, number, number, number];
}

export const SUBS: Record<string, SubDef> = {
  burrow: {
    id: 'burrow', name: 'Burrow', rate: 1,
    text: 'A family home. Pays 1 KB per bar.',
    quotes: ['finally!!', 'the kids can do homework again', 'is this 5G?', 'mom the wifi is back', 'ok who changed the password'],
    w: [10, 8, 7, 6, 6],
  },
  farm: {
    id: 'farm', name: 'Fungus Farm', rate: 2,
    text: 'Smart irrigation for mushrooms. Pays 2 KB per bar.',
    quotes: ['spores uploading', 'the shiitakes are trending', 'harvest livestream in 5'],
    w: [3, 8, 4, 3, 4],
  },
  cafe: {
    id: 'cafe', name: 'Lava Java', rate: 3, minBars: 2,
    text: 'Café. Needs 2+ bars. Pays 3 KB per bar.',
    quotes: ['wifi password is on the receipt', 'one magma latte pls', 'no laptops after 6'],
    w: [4, 4, 5, 4, 4],
  },
  streamer: {
    id: 'streamer', name: 'Streamer Den', rate: 5, minBars: 4,
    text: 'Needs 4+ bars or pays nothing. Pays 5 KB per bar.',
    quotes: ['chat is my signal back??', 'LAG. LAG. LAG.', 'smash that stalactite', 'pog'],
    w: [1, 2, 3, 3, 4],
  },
  gossip: {
    id: 'gossip', name: 'Gossip Grotto', rate: 1,
    text: 'Covered subscribers within 2 earn +1 rate.',
    quotes: ['did u hear about the surface guy', 'omg', 'spill the minerals'],
    w: [2, 3, 2, 2, 2],
  },
  elder: {
    id: 'elder', name: 'Elder’s Hut', rate: 2,
    text: 'Always counts as 5 bars if covered at all.',
    quotes: ['is the internet on?', 'how do i make the font bigger', 'back in my day we had ONE bar and we were grateful'],
    w: [2, 2, 2, 2, 2],
  },
  shrine: {
    id: 'shrine', name: 'Data Shrine', rate: 0, minBars: 3,
    text: 'Pays nothing. +1 Mult while it has 3+ bars.',
    quotes: ['the signal is holy', 'om… ping… om…', 'blessed be the uplink'],
    w: [1, 1, 2, 4, 3],
  },
  market: {
    id: 'market', name: 'Night Market', rate: 1,
    text: 'Pays +2 rate for each covered subscriber next to it.',
    quotes: ['contactless payment accepted', 'fresh surface junk!', '3 for 1 quartz'],
    w: [4, 2, 3, 2, 2],
  },
  server: {
    id: 'server', name: 'Mole Server Farm', rate: 10, minBars: 5,
    text: 'Needs 5 bars. Pays 10 KB per bar.',
    quotes: ['uptime is a lifestyle', 'please do not unplug us again', 'cooling with groundwater'],
    w: [0, 1, 2, 2, 4],
  },
  ministry: {
    id: 'ministry', name: 'Permit Office', rate: 4,
    text: 'Pays 4 KB per bar, but only on even-numbered pings.',
    quotes: ['take a number', 'form 27-B is now digital', 'we close in 5 minutes'],
    w: [0, 0, 6, 1, 1],
  },
};

export const SUB_IDS = Object.keys(SUBS);
