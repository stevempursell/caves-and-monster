# Dimwit

A roguelike for iPhone. You fell down a borehole into a civilization that has lived under the crust for ten
thousand years. The only way out is down.

Each cave is a small dark grid. You get 3 Steps, 3 Energy and 5 cards a turn. Find the way down before your
lamp runs out; fight, dodge or talk past what lives there; switch on the relays in the walls and your Tech
cards wake up. HP does not come back. Nothing is hidden: every creature shows its next move and every cell
shows what stopping there would cost.

![icon](docs/icon-1024.png)

## Run it

```sh
npm ci
npm run dev        # http://localhost:5173, use a phone-sized viewport
npm test           # unit tests
npm run sim        # heuristic bot plays 40 descents: npx tsx tools/sim.ts [runs] [explorer] [pressure] [seed]
npm run build && npm run e2e   # drives the built app through whole descents on emulated iPhones
                   # flags: --shots, --device=iphone15pro|iphoneSE3, --seeds=a,b (replay a failure)
npm run ios:sync   # build + copy into the Xcode project (then open on a Mac)
npm run build:itch # web build with relative paths in dist-itch/, for itch.io (butler push dist-itch neon-arterial/dimwit:html5)
```

## Layout

| Path | What |
|---|---|
| `src/core/` | Game rules, no DOM. `cave.ts` (one cave), `run.ts` (a descent), `signal.ts`, `gen.ts`, `meta.ts`, `bot.ts`, `content/` |
| `src/render/` | Canvas board renderer and procedural icons |
| `src/ui/` | Screens and shared widgets (plain DOM) |
| `src/audio/` | Web Audio synth: music and effects |
| `src/platform/` | Capacitor wrappers: storage, haptics, lifecycle, store |
| `tests/`, `tools/sim.ts`, `e2e/` | Unit tests, balance simulator, end-to-end test |
| `ios/` | Capacitor 8 Xcode project (Swift Package Manager) |
| `docs/` | `DESIGN.md`, `RELEASE.md`, `CHECKLIST.md` |

## Status

Playable start to finish in a browser. The iOS project is generated but has **not** been compiled, signed
or run on a device; see `docs/RELEASE.md`.
