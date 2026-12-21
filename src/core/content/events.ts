// Forum threads: small narrative choices between jobs. Effects run through EventApi (implemented in run.ts).

export interface EventApi {
  quartz(): number;
  addQuartz(n: number): void;
  addPart(id: string, up?: boolean): void;
  randomPart(rarity?: 'common' | 'uncommon' | 'rare'): string;
  removeRandom(): string | null; // returns part name
  removePart(id: string): boolean;
  upgradeRandom(): string | null;
  addRandomFirmware(rarity?: 'common' | 'uncommon' | 'rare'): string | null;
  rep(n: number): void;
  repNow(): number;
  maxRep(n: number): void;
  chance(p: number): boolean;
  kitHas(id: string): boolean;
  flag(name: string, v?: number): number;
  stratum(): number;
}

export interface EventChoice {
  label: string;
  hint?: string;
  /** returns false/undefined if unavailable */
  can?: (a: EventApi) => boolean;
  run: (a: EventApi) => string;
}

export interface EventDef {
  id: string;
  title: string;
  author: string;
  body: string;
  minStratum?: number;
  choices: EventChoice[];
}

export const EVENTS: EventDef[] = [
  {
    id: 'selling', title: 'WTS: barely used router', author: 'u/bolt_from_the_blue',
    body: 'found it in the Big Hole. still has the sticker. 20 quartz OBO. no lowballers i know what i have',
    choices: [
      { label: 'Buy it (20◆)', hint: 'Add a Router+', can: (a) => a.quartz() >= 20, run: (a) => { a.addQuartz(-20); a.addPart('router', true); return 'It’s a Router+. The sticker says “Property of the Henderson residence.” Huh.'; } },
      { label: 'Haggle (10◆)', hint: '50%: Router+ · 50%: blocked', can: (a) => a.quartz() >= 10, run: (a) => { if (a.chance(0.5)) { a.addQuartz(-10); a.addPart('router', true); return '“fine. FINE. enjoy ur router.”'; } return '“blocked. reported. muted. touch grass.” (There is no grass.)'; } },
      { label: 'Scroll past', run: () => 'You scroll past. The thread gets 400 replies arguing about whether routers have feelings.' },
    ],
  },
  {
    id: 'password', title: 'found a sticky note??', author: 'u/curious_pebble',
    body: 'it says “admin / admin” and it was stuck to a really old rock near the Ministry. is this important. should i eat it',
    choices: [
      { label: 'Take the note', hint: 'Gain a random Firmware', run: (a) => { const n = a.addRandomFirmware('common'); return n ? `You log into something. You get ${n}. You feel like a hacker.` : 'You log in. There is nothing left to configure.'; } },
      { label: 'Sell the password (+25◆)', run: (a) => { a.addQuartz(25); return 'A Ministry clerk buys it, files it, and loses it immediately.'; } },
    ],
  },
  {
    id: 'grandma', title: 'my grandma needs help w/ wifi', author: 'u/gneiss_grandson',
    body: 'she keeps asking “is the internet on.” she’s been asking since the Buffering. she has offered quartz. she has offered soup.',
    choices: [
      { label: 'Help her', hint: '+1 Reputation', run: (a) => { a.rep(1); return 'You turn her router off and on again. She cries. She tells everyone. Your reputation grows.'; } },
      { label: 'Take the quartz (+15◆)', run: (a) => { a.addQuartz(15); return 'She pays in exact change, counted slowly, out loud.'; } },
      { label: 'Take the soup', hint: 'Remove a random part', run: (a) => { const n = a.removeRandom(); return n ? `The soup is incredible. While you eat, a grandchild “borrows” your ${n}.` : 'The soup is incredible.'; } },
    ],
  },
  {
    id: 'scrap', title: 'SCRAP GUILD CLEARANCE', author: 'Scrap Guild (verified)',
    body: 'Everything must go! Dented antennas, haunted modems, one (1) Relay Tower slightly on fire.',
    choices: [
      { label: 'Dented Antenna (15◆)', can: (a) => a.quartz() >= 15, run: (a) => { a.addQuartz(-15); a.addPart('antenna'); return 'It points slightly left. So does everyone down here.'; } },
      { label: 'Mystery box (25◆)', hint: 'A random uncommon part, upgraded', can: (a) => a.quartz() >= 25, run: (a) => { a.addQuartz(-25); const id = a.randomPart('uncommon'); a.addPart(id, true); return 'Inside: packing peanuts made of pumice, and a part that hums.'; } },
      { label: 'Just browsing', run: () => 'A merchant follows you for three caverns.' },
    ],
  },
  {
    id: 'meeting', title: 'Co-op meeting (ongoing)', author: 'Spore Co-op', minStratum: 1,
    body: 'The Co-op invites the Technician to address meeting #88,105. Attendance is mandatory. Leaving is discouraged. Snacks are spores.',
    choices: [
      { label: 'Give a speech', hint: 'Add 2 Spore Repeaters', run: (a) => { a.addPart('spore'); a.addPart('spore'); return 'Standing ovation. They gift you two saplings. The meeting continues without you.'; } },
      { label: 'Sneak out', hint: '60%: +20◆ (you take snacks) · 40%: −1 Reputation', run: (a) => { if (a.chance(0.6)) { a.addQuartz(20); return 'You escape with pockets full of spore snacks. They sell well.'; } a.rep(-1); return 'Caught. Motion to censure the Technician: carried.'; } },
    ],
  },
  {
    id: 'permit', title: 'NOTICE OF INSPECTION', author: 'Ministry of Heat', minStratum: 2,
    body: 'Your Kit has been selected for random inspection. Please surrender one (1) item for review. It will be returned in 6–8 geological eras.',
    choices: [
      { label: 'Comply', hint: 'Remove a part, +1 max Reputation', run: (a) => { const n = a.removeRandom(); a.maxRep(1); return `They take your ${n ?? 'patience'}. You receive a commendation and a stamp.`; } },
      { label: 'Bribe (30◆)', can: (a) => a.quartz() >= 30, run: (a) => { a.addQuartz(-30); a.upgradeRandom(); return 'The inspector “accidentally” upgrades one of your parts while not looking.'; } },
      { label: 'Argue', hint: '−1 Reputation', run: (a) => { a.rep(-1); return 'You file a complaint. The complaint is filed. You are filed.'; } },
    ],
  },
  {
    id: 'choir', title: 'Choir seeks a tenor', author: 'Crystal Choir', minStratum: 3,
    body: 'The Choir is short one voice since the Silence. Any voice will do. Even yours.',
    choices: [
      { label: 'Sing', hint: 'Add a Crystal Tuner+', run: (a) => { a.addPart('tuner', true); return 'You are terrible. The crystals love it. They give you a tuner as a gentle hint.'; } },
      { label: 'Hum quietly', hint: 'Upgrade a random part', run: (a) => { const n = a.upgradeRandom(); return n ? `Your ${n} resonates and improves.` : 'Nothing happens, beautifully.'; } },
    ],
  },
  {
    id: 'influencer', title: 'collab?? 👀', author: 'u/stalagmite_stacy (2.1M)',
    body: 'omg ur the surface technician!! do a collab with me. i will make u FAMOUS. u will also have to wear this hat',
    choices: [
      { label: 'Collab', hint: '+35◆, add a Billboard', run: (a) => { a.addQuartz(35); a.addPart('billboard'); return 'The video gets 900k views. The hat gets its own fan club.'; } },
      { label: 'Decline', hint: '+1 Reputation', run: (a) => { a.rep(1); return '“wow ok” — but the Choir respects your humility.'; } },
    ],
  },
  {
    id: 'cave-in', title: '⚠ CAVE-IN ON ROUTE 9', author: 'Moho Transit',
    body: 'The usual tunnel is blocked. Detours available: one dark, one very dark.',
    choices: [
      { label: 'Dig through', hint: 'Add a Drill+, −1 Reputation (you’re late)', run: (a) => { a.addPart('drill', true); a.rep(-1); return 'You dig a beautiful tunnel. You are four hours late. People notice.'; } },
      { label: 'Take the dark way', hint: '50%: find 30◆ · 50%: nothing', run: (a) => { if (a.chance(0.5)) { a.addQuartz(30); return 'You trip over a geode. A big one.'; } return 'It is dark. Then it is less dark. Nothing else happens.'; } },
    ],
  },
  {
    id: 'outage-map', title: 'crowd-sourced outage map', author: 'u/signal_seeker',
    body: 'made a map of every dead zone in the Moho. it took 3 years. it’s mostly black. anyway here it is for 10 quartz',
    choices: [
      { label: 'Buy it (10◆)', hint: 'Add a Survey Drone+', can: (a) => a.quartz() >= 10, run: (a) => { a.addQuartz(-10); a.addPart('drone', true); return 'The map comes with a drone. The drone comes with opinions.'; } },
      { label: 'Upvote and move on', run: () => 'You upvote. They cry with joy. It’s the first upvote in three years.' },
    ],
  },
  {
    id: 'trade', title: 'trade? ur junk for my junk', author: 'u/rivet_rights',
    body: 'i’ll take any part off your hands for something random from my bag. no refunds. bag smells.',
    choices: [
      { label: 'Trade a starter part', hint: 'Lose a Router, gain a random uncommon part', can: (a) => a.kitHas('router'), run: (a) => { a.removePart('router'); const id = a.randomPart('uncommon'); a.addPart(id); return 'The bag does smell. The part inside is pretty good, though.'; } },
      { label: 'No thanks', run: () => '“ur loss.” It might be.' },
    ],
  },
  {
    id: 'hotspring-ad', title: 'Spa day at the Vents', author: 'Sponsored',
    body: 'Technicians! Unwind in our geothermal pools. Today only: soak AND tune-up, 30 quartz.',
    choices: [
      { label: 'Book it (30◆)', hint: '+1 Reputation and upgrade a part', can: (a) => a.quartz() >= 30, run: (a) => { a.addQuartz(-30); a.rep(1); const n = a.upgradeRandom(); return `You emerge refreshed. Your ${n ?? 'soul'} has been tuned.`; } },
      { label: 'Not today', run: () => 'Tomorrow it will also be “today only.”' },
    ],
  },
  {
    id: 'ghost', title: 'haunted modem??', author: 'u/dial_up_dad',
    body: 'found an old modem in a cache. when i plug it in it screams. like EEEE-OOOO-KSHHHHH. is it possessed',
    choices: [
      { label: 'Take the modem', hint: 'Gain a rare Firmware, −1 Reputation', run: (a) => { const n = a.addRandomFirmware('rare'); a.rep(-1); return n ? `The scream resolves into a handshake. You gain ${n}. Everyone in the cavern heard the scream.` : 'It screams. That’s all it does.'; } },
      { label: 'Tell them it’s normal', hint: '+10◆ tip', run: (a) => { a.addQuartz(10); return '“that’s just how they talked back then.” They tip you for the reassurance.'; } },
    ],
  },
];

export const EVENT_BY_ID: Record<string, EventDef> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
