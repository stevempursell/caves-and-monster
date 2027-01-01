// Shared game-state types. Everything here is plain JSON so it can be saved/resumed verbatim.

export type Terrain = 'floor' | 'rock' | 'crystal' | 'vent';
export type Poi = 'cache' | 'geode' | 'packet' | 'spring' | 'local';

export interface Cell {
  t: Terrain;
  /** revealed by your light at some point */
  seen: boolean;
  /** static moss: costs 2 Steps to enter and muffles signal */
  moss?: boolean;
  poi?: Poi;
}

export interface CardInst {
  uid: number;
  id: string;
  up?: boolean;
}

export interface Mob {
  uid: number;
  id: string; // creature def id
  cell: number;
  hp: number;
  maxHp: number;
  atk: number;
  awake: boolean;
  stun: number;
  poison: number;
  docile: number;
  /** behaviour counter (boss cycles) */
  cd: number;
  /** the Drill Sergeant: the way it is about to charge, as a cell offset */
  dir?: number;
  /** the Boiler: its HP when it began to build */
  mark?: number;
  /** a Pocket Newt: Quartz of yours it has on it */
  bag?: number;
  /** already photographed this cave */
  snapped?: boolean;
}

export type DeployKind = 'hotspot' | 'decoy' | 'snare' | 'spore';

export interface Deploy {
  uid: number;
  kind: DeployKind;
  cell: number;
  life: number;
  /** hotspot power / snare damage / spore poison */
  v: number;
}

export interface Relay {
  cell: number;
  on: boolean;
}

export type CavePhase = 'play' | 'won' | 'dead';

export interface CaveState {
  name: string;
  stratum: number;
  boss?: string;
  quirk?: string;
  /** difficulty index of this cave within the run */
  depth: number;
  w: number;
  h: number;
  cells: Cell[];
  start: number;
  exit: number;
  relays: Relay[];
  /** dead air: cells where no signal carries */
  dead: number[];
  mobs: Mob[];
  deploys: Deploy[];
  pos: number;
  hp: number;
  maxHp: number;
  block: number;
  energy: number;
  maxEnergy: number;
  steps: number;
  maxSteps: number;
  light: number;
  /** turns the lamp has been out, which is also how many rings of the map the dark has swallowed */
  darkTurns: number;
  /** a second way down, opened where the last creature died */
  hole?: number;
  /** a sealed shaft that has been opened */
  unsealed?: boolean;
  turn: number;
  handSize: number;
  hand: CardInst[];
  draw: CardInst[];
  discard: CardInst[];
  exhausted: CardInst[];
  /** played this turn; joins the discard pile when the turn ends, so nothing can be drawn and played in a loop */
  spent?: CardInst[];
  /** cards of each family played this turn */
  chain?: Record<string, number>;
  /** this turn only: attack bonus, damage and Poison given to whatever hits you up close */
  might?: number;
  thorns?: number;
  spines?: number;
  /** bonus Bars for the rest of this turn (Crystal Lens) */
  boost: number;
  /** bonus Energy / cards waiting for next turn (Battery Pack) */
  nextEnergy: number;
  nextDraw: number;
  /** per-turn / per-cave trackers used by apps */
  hitThisTurn: boolean;
  techThisTurn: number;
  /** cards played this turn */
  played?: number;
  kills: number;
  stepsTaken: number;
  nextUid: number;
  phase: CavePhase;
  /** quartz picked up in this cave (caches, geodes, samples, photos) */
  found: number;
  /** lore ids collected this cave */
  lore: string[];
  /** Quartz you walked in with, which something here might take */
  purse?: number;
  /** set when Cloud Backup saved you in this cave */
  backupUsed?: boolean;
  /** Dana's Hard Hat: true until it takes a hit, false once cracked, absent for everyone else */
  hat?: boolean;
}

export type StepKind = 'cave' | 'inter' | 'bazaar' | 'boss';

export interface CaveOption {
  kind: 'cave';
  name: string;
  /** the warden inside */
  boss?: string;
  quirk?: string;
  seed: number;
  bonusQuartz: number;
  rewardTier: 'common' | 'uncommon' | 'rare';
  rewardKind: 'card' | 'app';
}

export interface NodeOption {
  kind: 'bazaar' | 'event' | 'spring';
  seed: number;
}

export type RouteOption = CaveOption | NodeOption;

export interface ShopItem {
  kind: 'card' | 'app';
  id: string;
  price: number;
  sold?: boolean;
}

export interface ShopState {
  items: ShopItem[];
  rerollCost: number;
  removeCost: number;
  upgradeCost: number;
  fuseCost?: number;
  fused?: boolean;
  mealCost: number;
  removed?: boolean;
  ate?: boolean;
}

export interface RewardState {
  cards: string[];
  apps: string[];
  quartz: number;
  breakdown: [string, number][];
  picked?: boolean;
  isBoss: boolean;
}

/** What an encounter changed, for the result screen. */
export interface EventGot {
  quartz?: number;
  hp?: number;
  max?: number;
  /** card and app ids */
  up?: string;
  card?: string;
  lost?: string;
  app?: string;
}

export interface EventState {
  id: string;
  resolved?: string; // the reply
  got?: EventGot;
}

export type RunPhase = 'route' | 'cave' | 'reward' | 'shop' | 'event' | 'spring' | 'over' | 'victory';

export interface RunStats {
  caves: number;
  kills: number;
  relays: number;
  steps: number;
  quartz: number;
  photos: number;
  damage: number;
  bestHit: number;
  startedAt: number;
}

export interface RunState {
  v: number;
  seed: number;
  rng: number;
  explorer: string;
  patch: number;
  daily?: string;
  endless: boolean;
  stratum: number;
  step: number;
  hp: number;
  maxHp: number;
  quartz: number;
  kit: CardInst[];
  nextUid: number;
  apps: string[];
  /** app levels above 1 */
  appLv?: Record<string, number>;
  appSlots: number;
  phase: RunPhase;
  options: RouteOption[];
  cave?: CaveState;
  pending?: CaveOption;
  reward?: RewardState;
  shop?: ShopState;
  event?: EventState;
  springDone?: boolean;
  stats: RunStats;
  lore: string[];
  loreSeen: string[];
  /** creature ids documented this run: photographed or defeated (field guide) */
  photos: string[];
  poolCards: string[];
  poolApps: string[];
  removals: number;
  /** fused cards made this run */
  fused?: string[];
  /** caves started (difficulty index) */
  caveIndex: number;
  flags: Record<string, number>;
  /** what ended the run, for the game-over screen */
  cause?: string;
  /** set when the run is finished and results reported to the profile */
  reported?: boolean;
}

/** One finished descent, for the score list. */
export interface RunRecord {
  /** when the descent began; also tells descents apart */
  at: number;
  score: number;
  explorer: string;
  /** stratum reached; past the Core it counts endless depth */
  stratum: number;
  caves: number;
  won?: boolean;
  daily?: string;
  patch?: number;
  cause?: string;
}

export interface Unlock {
  kind: 'explorer' | 'card' | 'app' | 'patch';
  id: string;
  name: string;
  why: string;
}

export interface Profile {
  v: number;
  explorers: string[];
  cards: string[]; // unlocked locked-cards
  apps: string[]; // unlocked locked-apps
  lore: string[];
  /** fusions discovered */
  fusions: string[];
  /** one-time lessons already shown */
  tips: string[];
  /** unlocks the title screen has not shown yet */
  news: Unlock[];
  /** new things not looked at yet, as `kind:id` (card, app, creature, lore, explorer) */
  fresh: string[];
  /** creatures documented in the field guide */
  guide: string[];
  maxPatch: number;
  wins: number;
  runs: number;
  deepest: number; // strata cleared in the best run
  bestScore: number;
  /** finished descents, newest first */
  history: RunRecord[];
  explorerWins: Record<string, number>;
  dailyBest: Record<string, number>;
  tutorialDone: boolean;
  introSeen: boolean;
  full: boolean; // full-game entitlement
  settings: { music: number; sfx: number; haptics: boolean; reduceMotion: boolean; fast: boolean; autoEnd: boolean };
}
