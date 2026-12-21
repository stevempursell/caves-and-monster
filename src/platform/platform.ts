// Thin wrapper over Capacitor plugins with web fallbacks. Everything here must fail soft.
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { App } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';

export const isNative = Capacitor.isNativePlatform();

export const storage = {
  async get<T>(key: string): Promise<T | null> {
    try {
      const { value } = await Preferences.get({ key });
      return value ? (JSON.parse(value) as T) : null;
    } catch {
      return null;
    }
  },
  async set(key: string, v: unknown): Promise<void> {
    try {
      await Preferences.set({ key, value: JSON.stringify(v) });
    } catch {
      /* storage full or unavailable: the game keeps running */
    }
  },
  async remove(key: string): Promise<void> {
    try {
      await Preferences.remove({ key });
    } catch {
      /* ignore */
    }
  },
};

let hapticsOn = true;
export function setHaptics(on: boolean) {
  hapticsOn = on;
}

export const haptic = {
  light() {
    if (hapticsOn && isNative) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
  },
  medium() {
    if (hapticsOn && isNative) Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
  },
  heavy() {
    if (hapticsOn && isNative) Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {});
  },
  success() {
    if (hapticsOn && isNative) Haptics.notification({ type: NotificationType.Success }).catch(() => {});
  },
  warning() {
    if (hapticsOn && isNative) Haptics.notification({ type: NotificationType.Warning }).catch(() => {});
  },
  tick() {
    if (hapticsOn && isNative) Haptics.selectionChanged().catch(() => {});
  },
};

/** Calls onPause when the app is backgrounded/hidden and onResume when it returns. */
export function onLifecycle(onPause: () => void, onResume: () => void) {
  if (isNative) {
    App.addListener('pause', onPause).catch(() => {});
    App.addListener('resume', onResume).catch(() => {});
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) onPause();
    else onResume();
  });
  window.addEventListener('pagehide', onPause);
}

export async function nativeBoot() {
  if (!isNative) return;
  try {
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setOverlaysWebView({ overlay: true });
  } catch {
    /* not critical */
  }
  try {
    await SplashScreen.hide({ fadeOutDuration: 300 });
  } catch {
    /* not critical */
  }
}
