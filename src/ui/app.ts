import type { Profile, RunState } from '../core/types';
import { defaultProfile, migrateProfile, reportRun, type Unlock } from '../core/meta';
import { newRun, RUN_VERSION, stratumIndex, CORE, type NewRunOpts } from '../core/run';
import { STRATA } from '../core/content/strata';
import { storage, onLifecycle, setHaptics } from '../platform/platform';
import { audio } from '../audio/audio';
import { clear } from './dom';

export interface Screen {
  mount(root: HTMLElement): void;
  unmount?(): void;
  /** called when the app returns from background */
  resume?(): void;
}

// The game was called Mohole when these keys were first used; renaming them would lose existing saves.
const PROFILE_KEY = 'mohole.profile.v2';
const RUN_KEY = 'mohole.run.v2';

export class App {
  profile: Profile = defaultProfile();
  run: RunState | null = null;
  root: HTMLElement;
  screen: Screen | null = null;
  lastUnlocks: Unlock[] = [];
  private saveTimer = 0;
  /** lazily-registered screen factories (avoids circular imports) */
  routes: Record<string, (app: App) => Screen> = {};

  constructor(root: HTMLElement) {
    this.root = root;
  }

  async boot() {
    this.profile = migrateProfile(await storage.get<Profile>(PROFILE_KEY));
    const run = await storage.get<RunState>(RUN_KEY);
    if (run && run.v === RUN_VERSION && run.phase !== 'over' && run.phase !== 'victory') this.run = run;
    this.applySettings();
    onLifecycle(
      () => {
        this.flushSave();
        audio.pause();
      },
      () => {
        audio.resume();
        this.screen?.resume?.();
      },
    );
  }

  applySettings() {
    const s = this.profile.settings;
    audio.setVolumes(s.music, s.sfx);
    setHaptics(s.haptics);
    document.body.classList.toggle('reduce-motion', s.reduceMotion);
  }

  show(screen: Screen) {
    this.screen?.unmount?.();
    clear(this.root);
    const wrap = document.createElement('div');
    wrap.className = 'screen enter';
    this.root.appendChild(wrap);
    this.screen = screen;
    screen.mount(wrap);
    requestAnimationFrame(() => wrap.classList.remove('enter'));
  }

  go(name: string) {
    const f = this.routes[name];
    if (!f) throw new Error(`no route ${name}`);
    this.show(f(this));
  }

  /** Show the screen matching the current run phase. */
  goRun() {
    const run = this.run;
    if (!run) return this.go('title');
    this.setTheme(stratumIndex(run), run.stratum === CORE);
    switch (run.phase) {
      case 'route': return this.go('route');
      case 'cave': return this.go('cave');
      case 'reward': return this.go('reward');
      case 'shop': return this.go('shop');
      case 'event': return this.go('event');
      case 'spring': return this.go('spring');
      case 'over': return this.go('over');
      case 'victory': return this.go('victory');
    }
  }

  setTheme(stratum: number, core = false) {
    const st = STRATA[core ? CORE : stratum];
    const r = document.documentElement.style;
    r.setProperty('--bg', st.pal.bg);
    r.setProperty('--bg2', st.pal.bg2);
    r.setProperty('--accent', st.pal.accent);
    r.setProperty('--signal', st.pal.signal);
    r.setProperty('--warm', st.pal.warm);
    audio.setStyle(core ? CORE : stratum);
  }

  menuTheme() {
    const r = document.documentElement.style;
    r.setProperty('--bg', '#08070e');
    r.setProperty('--bg2', '#15122a');
    r.setProperty('--accent', '#ff8a3d');
    r.setProperty('--signal', '#3df5ff');
    r.setProperty('--warm', '#ffc35a');
    audio.setStyle(5);
  }

  startRun(o: NewRunOpts) {
    this.run = newRun(this.profile, o);
    this.saveRunNow();
    this.goRun();
  }

  /** Report a finished run to the profile once and clear the save. */
  finishRun(): Unlock[] {
    if (!this.run) return [];
    const u = reportRun(this.profile, this.run);
    if (u.length) this.lastUnlocks = u;
    this.saveProfile();
    if (this.run.phase === 'over' || (this.run.phase === 'victory' && !this.run.endless)) storage.remove(RUN_KEY);
    return u;
  }

  abandonRun() {
    if (this.run) {
      this.run.phase = 'over';
      this.finishRun();
    }
    this.run = null;
    storage.remove(RUN_KEY);
  }

  saveRun() {
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.saveRunNow(), 250);
  }
  saveRunNow() {
    clearTimeout(this.saveTimer);
    if (this.run && this.run.phase !== 'over') storage.set(RUN_KEY, this.run);
  }
  saveProfile() {
    storage.set(PROFILE_KEY, this.profile);
  }
  flushSave() {
    this.saveRunNow();
    this.saveProfile();
  }

  async resetProgress() {
    this.profile = defaultProfile();
    this.profile.introSeen = true;
    this.run = null;
    await storage.remove(RUN_KEY);
    this.saveProfile();
    this.applySettings();
  }
}
