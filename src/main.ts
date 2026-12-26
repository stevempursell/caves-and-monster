import './style.css';
import { App } from './ui/app';
import { nativeBoot } from './platform/platform';
import { clearIconCache } from './render/icons';
import { TitleScreen, IntroScreen, SetupScreen, SettingsScreen, ArchiveScreen, ScoresScreen } from './ui/screens/menus';
import { CaveScreen } from './ui/screens/cave';
import { RouteScreen } from './ui/screens/route';
import { RewardScreen, ShopScreen, EventScreen, SpringScreen, OverScreen, VictoryScreen, PaywallScreen } from './ui/screens/runscreens';

async function main() {
  const root = document.getElementById('app')!;
  const app = new App(root);
  app.routes = {
    title: (a) => new TitleScreen(a),
    intro: (a) => new IntroScreen(a),
    setup: (a) => new SetupScreen(a),
    settings: (a) => new SettingsScreen(a),
    archive: (a) => new ArchiveScreen(a),
    scores: (a) => new ScoresScreen(a),
    cave: (a) => new CaveScreen(a),
    route: RouteScreen,
    reward: RewardScreen,
    shop: ShopScreen,
    event: EventScreen,
    spring: SpringScreen,
    over: OverScreen,
    victory: VictoryScreen,
    paywall: PaywallScreen,
  };
  await app.boot();
  try {
    await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
  } catch {
    /* fonts are optional */
  }
  clearIconCache();
  app.go('title');
  nativeBoot();
  // prevent iOS double-tap zoom & rubber-band on the game surface
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
  (window as unknown as { __app: App }).__app = app;
  // the end-to-end test drives the UI with the same heuristic player the balance simulator uses
  if (location.search.includes('e2e=1')) import('./core/bot').then((m) => ((window as unknown as { __bot: typeof m }).__bot = m));
}

main();
