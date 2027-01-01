# DIMWIT: design document

*Formerly Mohole, dropped because another game uses it. The shaft is still the Mohole and its people are still
the Mohofolk, who call anyone who falls in a dimwit. The name has not been trademark-cleared.*

## Pitch

You fell down a borehole into a civilization that has been living under the crust for ten thousand years.
The only way out is down. Explore dark caves one card at a time, deal with what lives there, and find out
why your phone has had full signal since you landed.

## Premise

In 1961 Project Mohole tried to drill through the Earth's crust to the mantle and was cancelled. In this
game somebody reopened it. You are Dana Okafor, survey geologist on the rig, and the drill floor gave way.

Below is **the Moho**: five strata, each with its own people and its own way of running things.

| Stratum | Who lives there | Hazard | Warden (one of) |
|---|---|---|---|
| I. The Burrows | Burrow Cooperative: tinkers and gravel farmers living under everything that ever fell down a sinkhole | none | The Hoarder, the Drill Sergeant |
| II. The Spore Commons | A fungus-farming commune that votes on everything, including the fungus | Static Moss | The Bloom, the Quorum |
| III. The Magma Ministry | Basalt bureaucrats; permits, queues, heat | Steam vents | The Auditor, the Boiler |
| IV. The Resonant Choir | Monks who sing to crystal and hear it sing back | Dead air | The Silence, the Echo |
| V. The Core | The Root | all of them | The Root |

**The technology.** Relays older than writing are set into the walls of every cave. The Mohofolk call what
they carry *the Hum*. Your phone calls it `MOHO_Guest`. The relays are ten thousand years old; everything
that runs on them (the Bazaar's loyalty scheme, the Ministry's forms, the bat courier service) the Mohofolk
learned in the last century by listening to surface radio leaking down through the rock. Their culture is a
slightly-off cover version of ours, assembled from broadcasts with no context.

**The secret** (told through 32 recoverable data packets, and the ending): the Root has been sending one
message upward the whole time: *we are down here, is anyone up there.* We answered by accident, with
everything we ever broadcast, to everyone but them. At the Core you reply. The Core is a lift.

Signal is one system among several, not the subject of the game. It is where their technology (and the
phone in your pocket) works, and where it does not.

## Core loop

**A cave** (7×9 grid, about 8 turns):

1. The cave is dark. You see what your lamp reaches. Somewhere is the way down.
2. Each turn you get **3 Steps**, **3 Energy** and a hand of **5 cards** from your Kit.
3. Tap a lit cell to walk there. Play cards to fight, block, light things up, set things down.
4. End the turn: creatures you have woken act, your lamp burns down by 1, you draw a new hand.
   While nothing is awake you do not press End Turn to walk: tap any lit cell, see its price in Light, and
   keep walking. The walk stops when something wakes, a packet turns up, or a turn would cost HP. A turn
   with nothing left to do ends itself (the *Auto end* checkbox beside End Turn).
5. Stand on the way down and descend. Or stay to loot caches, crack geodes, recover data packets,
   and switch on relays, while the lamp runs down. At **0 Light** the dark deals 1, then 2, then 3…

**The four pressures** are what make each turn a decision:

- **HP does not regenerate** between caves. Every point lost is carried.
- **Light** is a clock. Thorough exploration pays Quartz and costs oil.
- **Signal.** Relays flood open cave with Bars (0–5). Rock blocks it, crystal passes it weakened, moss
  soaks it, dead air kills it. **Tech** cards multiply by the Bars where you stand and do nothing at 0,
  so where you fight matters as much as what you play. Some creatures care too: Sweepers are docile in
  signal and hostile out of it; Static Moths eat relays; Pocket Newts take Quartz and Snuffers take Light; the Silence carries dead air with it; the Root
  is armoured by every relay that is off.
- **Perfect information.** Nothing in the creature phase is random. Every creature shows what it will do,
  every reachable cell shows what ending the turn there would cost, and the End Turn button shows the
  damage you are about to take. Losses are the player's, which is what makes "one more run" work.

**A descent**: five strata. Strata I–IV are *cave → stop → cave → Bazaar → warden*; the Core is
*stop → the Root*. Between caves you choose 1 of 3 cards (or an app), pick a route (caves have quirks
that trade risk for reward), shop, rest at a spring, or meet one of the Mohofolk.

**The deck is the build.** Every card belongs to one of four families, marked by colour and symbol. The second
card of a family played in a turn sets off its chain: Signal +1 Bar, Force +2 damage, Lamp draws a card, Spore
adds Poison to everything already poisoned. Twenty pairs, always within one family, fuse into a single stronger
card at the Bazaar (once a visit, for Quartz) or at a Warm Spring (instead of resting or upgrading). Linked diamonds mark a card
with a partner, filled when you hold it. An upgraded ingredient gives an upgraded result. Results stay "???"
in the Archive until made once. A played card rests until the turn ends, so no hand can loop. Apps are
the quiet half: passives that start small and gain a level when found again.

**Between descents**: explorers, cards and apps unlock; packets and field-guide entries persist;
Pressure levels 1–8 stack modifiers after each win; a Daily Descent gives everyone the same seed.

## Why these choices (the commercial reasoning)

| Principle | Applied here |
|---|---|
| Simple rules | Walk, play cards, end turn. One screen. The whole rule set fits in six lines of help text. |
| Decisions readable at a glance | Exact forecasts everywhere; no hidden rolls in combat. |
| Synergies that emerge | Families, chains and fusions; kit cards × apps × terrain × signal. Poison builds, relay builds, push-into-walls builds, dark-mode builds. |
| Escalation | Bars multiply Tech; apps stack; upgraded cards; creatures and wardens scale to match. |
| Short sessions | A cave is a few minutes. The run is saved after every action and resumes mid-turn. |
| Identity | A borehole through coloured strata; a lamp in the dark; a phone that should not work. |
| Reasons to return | 4 explorers with different Kits, 9 difficulty levels, daily seed, endless mode, archive. |

## Content in this build

- 48 cards in four families (4 unlockable), each with an upgrade, plus 20 fused cards
- 27 apps (passives with up to 3 levels; 5 slots)
- 15 creatures + 9 wardens (two for each of the first four strata, one of which turns up), each with its own deterministic behaviour
- 5 strata with their own palette, hazard, cave names and music mode
- 10 cave quirks, 12 encounters, 32 data packets
- 4 explorers, 9 difficulty levels, daily seed, endless mode

## Monetization

Recommended: **premium, one price, no ads, no IAP.** The audience for this genre on iOS (Slay the Spire,
Balatro, Dawncaster, Pocket City) pays up front and reviews badly anything that feels like a meter.

The build also supports a **free-to-try edition** (`VITE_EDITION=freemium`): strata I–II and the Surveyor
are free; one non-consumable purchase unlocks the rest. No timers, currencies or consumables in either.
The StoreKit bridge for that purchase is **not implemented**; see `RELEASE.md`.

## Art and audio

All art is drawn procedurally at runtime on Canvas 2D (terrain, fog, signal field, creatures, card and app
icons) and all audio is synthesized with Web Audio (per-stratum generative music, about 20 sound effects).
No image or audio files ship except the app icon and launch image, which `tools/art/render.mjs` generates.
Fonts: Bungee, Rubik, Space Mono (SIL Open Font License).

## Known design risks

- Balance has only been tested by a heuristic bot (`npm run sim`), not by people.
- The Cantor depends on fighting inside signal, which the bot does badly; their real strength is unknown.
- Pressure 5–8 are untested beyond "the bot loses".
