// Shared game-state types. Everything here is plain JSON so it can be saved/resumed verbatim.

export type Terrain = 'floor' | 'rock' | 'crystal' | 'vent';
export type ItemKind = 'cache' | 'geode' | 'junk';

export interface Cell {
  t: Terrain;
  /** ever had signal — revealed permanently */
  ex: boolean;
  moss?: boolean;
  item?: ItemKind;
  /** vent capped by a geothermal tap */
  capped?: boolean;
}

export interface Sub {
  id: string; // subscriber def id
  cell: number;
  /** consecutive pings served (for loyalty) */
  streak: number;
  /** total KB this subscriber paid this job (for flavor/inspect) */
  paid: number;
}

export interface CardInst {
  uid: number;
  part: string;
  up?: boolean; // upgraded
}

export interface Placed {
  uid: number; // same uid as the card that placed it
  part: string;
  up?: boolean;
  cell: number;
  /** pings this part has been on the board */
  age: number;
  /** ping index when placed */
  bornPing: number;
}

export type Phase = 'plan' | 'done';

export interface JobMod {
  id: string;
}

export interface DeadZone {
  cell: number;
}

export interface JobState {
  name: string;
  stratum: number;
  boss?: string; // boss id
  quirk?: string; // district quirk id
  w: number;
  h: number;
  cells: Cell[];
  uplink: number;
  uplinkPower: number;
  subs: Sub[];
  placed: Placed[];
  dead: number[]; // dead-zone cells
  ping: number; // pings already performed
  pings: number; // total pings
  demand: number;
  total: number;
  power: number;
  maxPower: number;
  handSize: number;
  hand: CardInst[];
  draw: CardInst[];
  discard: CardInst[];
  exhausted: CardInst[];
  reboots: number;
  overclock: number; // +power to all tx for the coming ping
  history: number[]; // score per ping
  phase: Phase;
  cleared: boolean;
  /** quartz found during the job (caches, geodes, junk) */
  found: number;
  /** lore ids collected this job */
  lore: string[];
  /** cumulative ping count of the run when the job started (for scaling firmware) */
  runPingsBefore: number;
  /** placements made this ping (for Audit boss) */
  placedThisPing: number;
  bankedPower: number;
}

export type StepKind = 'job' | 'inter' | 'bazaar' | 'boss';

export interface DistrictOption {
  kind: 'district';
  name: string;
  quirk?: string;
  seed: number;
  bonusQuartz: number;
  rewardTier: 'common' | 'uncommon' | 'rare';
  rewardKind: 'part' | 'firmware';
}

export interface NodeOption {
  kind: 'bazaar' | 'event' | 'spring';
  seed: number;
}

export type RouteOption = DistrictOption | NodeOption;

export interface ShopItem {
  kind: 'part' | 'firmware';
  id: string;
  price: number;
  sold?: boolean;
}

export interface ShopState {
  items: ShopItem[];
  rerollCost: number;
  removeCost: number;
  upgradeCost: number;
  removed?: boolean;
}

export interface RewardState {
  parts: string[];
  firmware: string[];
  quartz: number;
  breakdown: [string, number][];
  picked?: boolean;
  isBoss: boolean;
  cleared: boolean;
}

export interface EventState {
  id: string;
  resolved?: string; // result text
}

export type RunPhase = 'route' | 'job' | 'reward' | 'shop' | 'event' | 'spring' | 'over' | 'victory';

export interface RunStats {
  jobsCleared: number;
  bestPing: number;
  totalData: number;
  pings: number;
  fullBars: number;
  placed: number;
  startedAt: number;
}

export interface RunState {
  v: number;
  seed: number;
  rng: number;
  tech: string;
  patch: number;
  daily?: string;
  endless: boolean;
  stratum: number;
  step: number;
  rep: number;
  maxRep: number;
  quartz: number;
  kit: CardInst[];
  nextUid: number;
  firmware: string[];
  fwSlots: number;
  phase: RunPhase;
  options: RouteOption[];
  job?: JobState;
  pendingDistrict?: DistrictOption;
  reward?: RewardState;
  shop?: ShopState;
  event?: EventState;
  springDone?: boolean;
  stats: RunStats;
  lore: string[];
  loreSeen: string[];
  poolParts: string[];
  poolFw: string[];
  removals: number;
  /** total jobs started (difficulty index) */
  jobIndex: number;
  /** event flags */
  flags: Record<string, number>;
  /** set when the run is finished and results reported to the profile */
  reported?: boolean;
}

export interface Profile {
  v: number;
  unlockedTechs: string[];
  unlockedParts: string[];
  unlockedFirmware: string[];
  lore: string[];
  maxPatch: number; // highest patch level unlocked
  wins: number;
  runs: number;
  deepest: number; // deepest stratum reached (0-based)
  bestPing: number;
  bestRunData: number;
  techWins: Record<string, number>;
  dailyBest: Record<string, number>;
  tutorialDone: boolean;
  introSeen: boolean;
  full: boolean; // full-game entitlement
  settings: { music: number; sfx: number; haptics: boolean; reduceMotion: boolean; fastPing: boolean };
  seenFirmware: string[];
  seenParts: string[];
}
