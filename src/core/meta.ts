import type { Profile, RunState } from './types';
import { CORE } from './run';
import { PARTS } from './content/parts';
import { FIRMWARE } from './content/firmware';
import { TECH_BY_ID } from './content/technicians';
import { LORE_BY_ID } from './content/lore';

export const PROFILE_VERSION = 1;

export function defaultProfile(): Profile {
  return {
    v: PROFILE_VERSION,
    unlockedTechs: ['intern'],
    unlockedParts: [],
    unlockedFirmware: [],
    lore: [],
    maxPatch: 0,
    wins: 0,
    runs: 0,
    deepest: 0,
    bestPing: 0,
    bestRunData: 0,
    techWins: {},
    dailyBest: {},
    tutorialDone: false,
    introSeen: false,
    full: false,
    settings: { music: 0.6, sfx: 0.8, haptics: true, reduceMotion: false, fastPing: false },
    seenFirmware: [],
    seenParts: [],
  };
}

/** Merge a loaded profile with defaults so older saves gain new fields. */
export function migrateProfile(p: Partial<Profile> | null | undefined): Profile {
  const d = defaultProfile();
  if (!p || typeof p !== 'object') return d;
  return { ...d, ...p, settings: { ...d.settings, ...(p.settings ?? {}) } } as Profile;
}

export interface Unlock {
  kind: 'tech' | 'part' | 'firmware' | 'patch';
  id: string;
  name: string;
  why: string;
}

/** Depth reached: number of strata whose Outage was cleared (5 = Core rebooted). */
export function depthCleared(run: RunState): number {
  if (run.phase === 'victory' || run.endless) return CORE + 1;
  return run.stratum; // stratum N reached means N outages cleared
}

export function reportRun(profile: Profile, run: RunState): Unlock[] {
  if (run.reported) return [];
  run.reported = true;
  const won = run.phase === 'victory' || run.endless;
  const depth = depthCleared(run);
  profile.runs++;
  profile.deepest = Math.max(profile.deepest, depth);
  profile.bestPing = Math.max(profile.bestPing, run.stats.bestPing);
  profile.bestRunData = Math.max(profile.bestRunData, run.stats.totalData);
  for (const l of run.lore) if (!profile.lore.includes(l) && LORE_BY_ID[l]) profile.lore.push(l);
  profile.tutorialDone = true;
  if (won) {
    profile.wins++;
    profile.techWins[run.tech] = (profile.techWins[run.tech] ?? 0) + 1;
  }
  if (run.daily) profile.dailyBest[run.daily] = Math.max(profile.dailyBest[run.daily] ?? 0, run.stats.totalData);
  return checkUnlocks(profile, { depth, won, patch: run.patch, jobsCleared: run.stats.jobsCleared });
}

export function checkUnlocks(profile: Profile, r: { depth: number; won: boolean; patch: number; jobsCleared: number }): Unlock[] {
  const out: Unlock[] = [];
  const tech = (id: string, cond: boolean, why: string) => {
    if (cond && !profile.unlockedTechs.includes(id)) {
      profile.unlockedTechs.push(id);
      out.push({ kind: 'tech', id, name: `${TECH_BY_ID[id].name}, ${TECH_BY_ID[id].title}`, why });
    }
  };
  const part = (id: string, cond: boolean, why: string) => {
    if (cond && !profile.unlockedParts.includes(id)) {
      profile.unlockedParts.push(id);
      out.push({ kind: 'part', id, name: PARTS[id].name, why });
    }
  };
  const fw = (id: string, cond: boolean, why: string) => {
    if (cond && !profile.unlockedFirmware.includes(id)) {
      profile.unlockedFirmware.push(id);
      out.push({ kind: 'firmware', id, name: FIRMWARE[id].name, why });
    }
  };
  const d = profile.deepest;
  tech('myco', d >= 2, 'Cleared the Mycelium Commons');
  tech('clerk', d >= 3, 'Cleared the Magma Ministry');
  tech('cantor', profile.wins >= 1, 'Rebooted the Core');
  part('sniffer', profile.runs >= 2, 'Played 2 runs');
  fw('spambot', profile.runs >= 3, 'Played 3 runs');
  fw('defaultpw', d >= 1, 'Cleared the Junkmarket');
  fw('minimal', r.jobsCleared >= 5, 'Cleared 5 jobs in one run');
  part('tower', d >= 2, 'Reached the Magma Ministry');
  part('amp', d >= 3, 'Reached the Resonant Choir');
  fw('tunneling', d >= 4, 'Reached the Core');
  part('cache', profile.wins >= 1, 'Rebooted the Core');
  fw('compression', profile.wins >= 1, 'Rebooted the Core');
  if (r.won && r.patch >= profile.maxPatch && profile.maxPatch < 8) {
    profile.maxPatch = r.patch + 1;
    out.push({ kind: 'patch', id: String(profile.maxPatch), name: `Patch level ${profile.maxPatch}`, why: 'Won on the highest patch' });
  }
  return out;
}

export function todayKey(d = new Date()): string {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}
