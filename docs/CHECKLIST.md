# Development checklist

## Done

- [x] Deterministic core, no DOM: caves, cards, apps, creatures, signal, run structure, meta progression
- [x] Seeded RNG stored in the save; whole run serializable; forecast identical to the real end of turn
- [x] Cave generator: connectivity, relay niches, hazards per stratum, quirks, warden arenas
- [x] 48 cards, 20 fusions, 27 apps, 13 creatures (5 wardens), 12 encounters, 28 data packets, 10 quirks
- [x] Canvas renderer: terrain, fog of war, signal field, danger overlay, creature intents, effects
- [x] Procedural icons for every card, app, creature and object
- [x] Procedural music per stratum and sound effects
- [x] Screens: title, intro, explorer select, route, cave, reward, Bazaar, encounter, spring,
      game over, ending, archive, settings, pause, paywall (free-to-try edition)
- [x] First-run guidance: contextual hints in the first cave; How to Play; tap-anything inspection
- [x] Save after every action; resume mid-turn after reload; pause on background
- [x] Unlocks: 3 explorers, 4 cards, 3 apps, Pressure 1–8; daily seed; endless mode
- [x] Unit tests (`npm test`), balance simulator (`npm run sim`), end-to-end UI test (`npm run e2e`)
- [x] Capacitor iOS project, icon, launch image, Info.plist settings

## Not done

- [ ] Compile, sign and run on iOS (needs a Mac; see RELEASE.md)
- [ ] Human playtesting and the balance pass that follows
- [ ] StoreKit bridge (only needed for the free-to-try edition)
- [ ] Screen-reader accessibility; colour-blind check of the danger and signal overlays
- [ ] Localization (English only)
- [ ] Game Center / iCloud save sync (deliberately out of scope)
- [ ] Name and trademark clearance
