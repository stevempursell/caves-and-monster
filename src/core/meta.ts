import type { Profile, RunRecord, RunState, Unlock } from './types';
import { CORE, runScore } from './run';
import { CARDS } from './content/cards';
import { APPS } from './content/apps';
import { EXPLORER_BY_ID } from './content/explorers';
import { CREATURES } from './content/creatures';
import { LORE_BY_ID } from './content/lore';

export const PROFILE_VERSION = 2;

export function defaultProfile(): Profile {
  return {
    v: PROFILE_VERSION,
    explorers: ['surveyor'],
    cards: [],
    apps: [],
    lore: [],
    guide: [],
    fusions: [],
    tips: [],
    news: [],
    fresh: [],
    maxPatch: 0,
    wins: 0,
    runs: 0,
    deepest: 0,
    bestScore: 0,
    history: [],
    explorerWins: {},
    dailyBest: {},
    tutorialDone: false,
    introSeen: false,
    full: false,
    settings: { music: 0.6, sfx: 0.8, haptics: true, reduceMotion: false, fast: false, autoEnd: true },
  };
}

/** Merge a loaded profile with defaults so older saves gain new fields. */
export function migrateProfile(p: Partial<Profile> | null | undefined): Profile {
  const d = defaultProfile();
  if (!p || typeof p !== 'object' || p.v !== PROFILE_VERSION) return d;
  return { ...d, ...p, settings: { ...d.settings, ...(p.settings ?? {}) } } as Profile;
}

/** Strata whose warden was passed (5 = reached the surface). */
export function depthCleared(run: RunState): number {
  if (run.phase === 'victory' || run.endless) return CORE + 1;
  return run.stratum;
}

const HISTORY_MAX = 500;

/** Add the run to the score list, or update its entry (an endless descent carries on after its win is filed). */
function record(profile: Profile, run: RunState) {
  const score = runScore(run);
  if (!score) return;
  const r: RunRecord = { at: run.stats.startedAt, score, explorer: run.explorer, stratum: run.stratum, caves: run.stats.caves };
  if (run.phase === 'victory' || run.endless) r.won = true;
  if (run.daily) r.daily = run.daily;
  if (run.patch) r.patch = run.patch;
  if (run.cause) r.cause = run.cause;
  const i = profile.history.findIndex((x) => x.at === r.at);
  if (i >= 0) profile.history[i] = r;
  else profile.history = [r, ...profile.history].slice(0, HISTORY_MAX);
  profile.bestScore = Math.max(profile.bestScore, score);
}

export function reportRun(profile: Profile, run: RunState): Unlock[] {
  record(profile, run);
  if (run.reported) return [];
  run.reported = true;
  const won = run.phase === 'victory' || run.endless;
  const depth = depthCleared(run);
  const score = runScore(run);
  profile.runs++;
  profile.deepest = Math.max(profile.deepest, depth);
  const file = (list: string[], id: string, kind: string, real: unknown) => {
    if (!real || list.includes(id)) return;
    list.push(id);
    profile.fresh.push(`${kind}:${id}`);
  };
  for (const l of run.lore) file(profile.lore, l, 'lore', LORE_BY_ID[l]);
  for (const g of run.photos) file(profile.guide, g, 'creature', CREATURES[g]);
  for (const f of run.fused ?? []) file(profile.fusions, f, 'card', CARDS[f]);
  profile.tutorialDone = true;
  if (won) {
    profile.wins++;
    profile.explorerWins[run.explorer] = (profile.explorerWins[run.explorer] ?? 0) + 1;
  }
  if (run.daily) profile.dailyBest[run.daily] = Math.max(profile.dailyBest[run.daily] ?? 0, score);
  const out = checkUnlocks(profile, { won, patch: run.patch, caves: run.stats.caves });
  profile.news.push(...out);
  for (const u of out) if (u.kind !== 'patch') profile.fresh.push(`${u.kind}:${u.id}`);
  return out;
}

export function checkUnlocks(profile: Profile, r: { won: boolean; patch: number; caves: number }): Unlock[] {
  const out: Unlock[] = [];
  const explorer = (id: string, cond: boolean, why: string) => {
    if (cond && !profile.explorers.includes(id)) {
      profile.explorers.push(id);
      out.push({ kind: 'explorer', id, name: `${EXPLORER_BY_ID[id].name}, ${EXPLORER_BY_ID[id].title}`, why });
    }
  };
  const card = (id: string, cond: boolean, why: string) => {
    if (cond && !profile.cards.includes(id)) {
      profile.cards.push(id);
      out.push({ kind: 'card', id, name: CARDS[id].name, why });
    }
  };
  const app = (id: string, cond: boolean, why: string) => {
    if (cond && !profile.apps.includes(id)) {
      profile.apps.push(id);
      out.push({ kind: 'app', id, name: APPS[id].name, why });
    }
  };
  const d = profile.deepest;
  explorer('forager', d >= 2, 'Got out of the Commons');
  explorer('courier', d >= 3, 'Got out of the Ministry');
  explorer('cantor', profile.wins >= 1, 'Reached the surface');
  card('overgrowth', profile.runs >= 2, 'Made 2 descents');
  app('backup', profile.runs >= 3, 'Made 3 descents');
  card('feedback', d >= 1, 'Got out of the Burrows');
  app('fivebars', r.caves >= 6 || d >= 2, 'Charted 6 caves in one descent');
  card('meshnet', d >= 3, 'Reached the Resonant Choir');
  card('surge', d >= 4, 'Reached the Core');
  app('duplicate', profile.wins >= 1, 'Reached the surface');
  if (r.won && r.patch >= profile.maxPatch && profile.maxPatch < 8) {
    profile.maxPatch = r.patch + 1;
    out.push({ kind: 'patch', id: String(profile.maxPatch), name: `Pressure ${profile.maxPatch}`, why: 'Surfaced at the highest pressure' });
  }
  return out;
}

/** What the Archive says about a locked card or app. Keep in step with the conditions above. */
export const UNLOCK_HINT: Record<string, string> = {
  overgrowth: 'Make 2 descents.',
  feedback: 'Get out of the Burrows.',
  meshnet: 'Reach the Resonant Choir.',
  surge: 'Reach the Core.',
  backup: 'Make 3 descents.',
  fivebars: 'Chart 6 caves in one descent.',
  duplicate: 'Reach the surface.',
};

export function todayKey(d = new Date()): string {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}
