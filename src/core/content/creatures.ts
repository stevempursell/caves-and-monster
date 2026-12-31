// Things that live below. Behaviour is implemented in core/cave.ts (mob phase).

export type Behave =
  | 'chase' // walks at you, bites when adjacent
  | 'ambush' // sits still until you come close, then lunges
  | 'ranged' // spits along a clear line
  | 'moth' // goes for the nearest live relay and drains it
  | 'drone' // Moho maintenance machine: harmless while it has signal, hostile without
  | 'hoarder' | 'bloom' | 'auditor' | 'silence' | 'root'
  | 'sergeant' | 'quorum' | 'boiler' | 'echo';

export interface CreatureDef {
  id: string;
  name: string;
  hp: number;
  atk: number;
  move: number;
  range: number;
  behave: Behave;
  /** damage soaked from every hit */
  armor?: number;
  /** quartz for a specimen */
  loot: number;
  /** spawn weight per stratum I..V */
  w: [number, number, number, number, number];
  boss?: boolean;
  /** a warden that is several creatures: how many. Unlike the others, its members can be pushed and stunned */
  pack?: number;
  text: string;
  note: string; // field-guide entry
}

const M = (d: CreatureDef) => d;

export const CREATURE_LIST: CreatureDef[] = [
  M({ id: 'grub', name: 'Gravel Grub', hp: 6, atk: 2, move: 1, range: 1, behave: 'chase', loot: 1, w: [6, 3, 2, 1, 1], text: 'Slow. Bites.', note: 'Eats gravel, excretes slightly finer gravel. The Burrows’ entire road network is grub-made.' }),
  M({ id: 'skitter', name: 'Skitterling', hp: 4, atk: 2, move: 3, range: 1, behave: 'chase', loot: 1, w: [4, 4, 3, 3, 2], text: 'Fast and fragile.', note: 'Eleven legs. Nobody has found where the twelfth went and nobody wants to.' }),
  M({ id: 'lurker', name: 'Ceiling Lurker', hp: 9, atk: 5, move: 2, range: 1, behave: 'ambush', loot: 2, w: [2, 4, 3, 3, 2], text: 'Motionless until you are within 3. Then it drops.', note: 'Mohofolk children are taught one rule before their own names: look up.' }),
  M({ id: 'spitter', name: 'Brine Spitter', hp: 5, atk: 3, move: 1, range: 3, behave: 'ranged', loot: 2, w: [0, 3, 4, 3, 2], text: 'Spits along any clear line within 3.', note: 'The brine is prized by Ministry cooks. The Spitter is not consulted.' }),
  M({ id: 'shell', name: 'Shellback', hp: 10, atk: 4, move: 1, range: 1, behave: 'chase', armor: 2, loot: 3, w: [1, 2, 4, 3, 3], text: 'Armoured: every hit deals 2 less.', note: 'The shell is basalt. The Ministry issues them building permits.' }),
  M({ id: 'moth', name: 'Static Moth', hp: 4, atk: 1, move: 3, range: 1, behave: 'moth', loot: 2, w: [0, 2, 2, 5, 3], text: 'Drawn to live relays. Drains them dark.', note: 'Feeds on the Hum itself. The Choir consider them heretics with wings.' }),
  M({ id: 'drone', name: 'Sweeper', hp: 8, atk: 4, move: 2, range: 1, behave: 'drone', loot: 2, w: [0, 0, 4, 3, 5], text: 'Moho machine. Docile on 2+ Bars. Out of signal it “tidies” intruders.', note: 'Ten thousand years of maintenance contracts. It only wants things put back where they were. You were not here before.' }),
  M({ id: 'sporeling', name: 'Sporeling', hp: 3, atk: 2, move: 2, range: 1, behave: 'chase', loot: 0, w: [0, 0, 0, 0, 0], text: 'Budded off something bigger.', note: 'Technically a committee.' }),
  // ---- wardens (bosses)
  M({ id: 'hoarder', name: 'The Hoarder', hp: 34, atk: 5, move: 2, range: 1, behave: 'hoarder', armor: 1, loot: 0, w: [0, 0, 0, 0, 0], boss: true, text: 'Armour 1. Every third turn it whistles up a Gravel Grub.', note: 'Everything that ever fell down a sinkhole is hers. She has receipts. She wrote them herself.' }),
  M({ id: 'bloom', name: 'The Bloom', hp: 40, atk: 3, move: 0, range: 3, behave: 'bloom', loot: 0, w: [0, 0, 0, 0, 0], boss: true, text: 'Rooted. Lashes anything it can see within 3. Buds a Sporeling every third turn.', note: 'The Commons’ oldest member, and the only one who has never missed a meeting.' }),
  M({ id: 'auditor', name: 'The Auditor', hp: 48, atk: 4, move: 2, range: 1, behave: 'auditor', loot: 0, w: [0, 0, 0, 0, 0], boss: true, text: 'Every third turn it takes aim, then fires down its whole row and column for 9.', note: 'Ministry enforcement engine. It has never lost a case because it files both sides.' }),
  M({ id: 'silence', name: 'The Silence', hp: 46, atk: 6, move: 2, range: 1, behave: 'silence', loot: 0, w: [0, 0, 0, 0, 0], boss: true, text: 'No signal carries within 2 cells of it.', note: 'The Choir will not say what it is. They only stop singing when it passes.' }),
  // ---- the other warden each region may send
  M({ id: 'sergeant', name: 'The Drill Sergeant', hp: 34, atk: 3, move: 2, range: 1, behave: 'sergeant', armor: 2, loot: 0, w: [0, 0, 0, 0, 0], boss: true, text: 'Armour 2. Lines up, then charges for 8. Make it hit a wall and it is dazed, with no armour.', note: 'A drill head from 1961. It fell in, woke up, and promoted itself.' }),
  M({ id: 'quorum', name: 'The Quorum', hp: 19, atk: 4, move: 2, range: 1, behave: 'quorum', loot: 0, w: [0, 0, 0, 0, 0], boss: true, pack: 3, text: 'Three members. They only bite when two are within 3 cells of each other. The last one left elects another.', note: 'Every attack is proposed, seconded and minuted. The minutes are excellent.' }),
  M({ id: 'boiler', name: 'The Boiler', hp: 50, atk: 4, move: 2, range: 1, behave: 'boiler', loot: 0, w: [0, 0, 0, 0, 0], boss: true, text: 'Every fourth turn it bursts: 9 to all within 2 steps. Hit it for 10 while it builds and it fizzles.', note: 'Heats the whole Ministry. Was due an inspection. Ate the inspector.' }),
  M({ id: 'echo', name: 'The Echo', hp: 38, atk: 2, move: 2, range: 2, behave: 'echo', loot: 0, w: [0, 0, 0, 0, 0], boss: true, text: 'Hits for 2 for every card after your first this turn, from up to 2 cells away.', note: 'The Choir sang into the deep crystal once, to hear what it would say. It is still saying it.' }),
  M({ id: 'root', name: 'The Root', hp: 56, atk: 3, move: 0, range: 4, behave: 'root', loot: 0, w: [0, 0, 0, 0, 0], boss: true, text: 'Armour 3 for every relay that is off. Strikes anything it can see within 4, calls Sweepers, and knocks relays out.', note: 'The first relay. Everything down here was built around it. Nobody remembers who switched it on.' }),
];

export const CREATURES: Record<string, CreatureDef> = Object.fromEntries(CREATURE_LIST.map((c) => [c.id, c]));
export const SPAWNABLE = CREATURE_LIST.filter((c) => !c.boss && c.w.some((x) => x > 0)).map((c) => c.id);
