# SUBTERRANET — Design Document (working artifact)

> *A Wi-Fi roguelike from the center of the Earth.*

## Pitch (one line)
Light up a hidden underground civilization by building its Wi-Fi network — one router at a time — in a
puzzle-roguelike where signal strength is the score and the deeper you go, the stranger the network gets.

## Premise
You are a surface cable installer who fell through a sinkhole mid-job. Beneath the crust lies **the Moho**,
a civilization that evolved for ten thousand years around a mysterious signal radiating from the planet's core.
Its people (the Mohofolk) built their cities along the signal the way surface people built along rivers.

Now the signal is failing — **the Great Buffering**. District after district is going dark. Your lanyard says
"CERTIFIED TECHNICIAN", so the Mohofolk hire you. To get home you must descend to the Core and reboot it.
(Have you tried turning it off and on again?)

When a run fails you are *disconnected* and the Lattice reconnects you at the top. That is the roguelike loop,
and it is in-fiction.

Twist (revealed at the end, seeded through lore packets): the surface has always been the Moho's
**guest network**. That's why your Wi-Fi at home is so bad.

## Why this works commercially
| Principle | How SUBTERRANET applies it |
|---|---|
| Simple rules, deep play | "You can only build where there's signal." One rule creates the whole network-growth puzzle. |
| Immediately understandable decisions | Every placement previews its coverage and the exact KB it adds per ping. |
| Emergent synergies | Parts × Firmware × district terrain (rock, crystal, moss, vents) × subscriber types. |
| Escalating power | Scores climb through real data units: KB → MB → GB → TB. Seeing "1.4 TB" is the power fantasy. |
| Short sessions | A job is 4 pings (~2–3 min). Runs save after every action and resume instantly. |
| Distinct identity | Darkness → neon Wi-Fi arcs revealing a strange city. Screenshot-able in one frame. |
| Reason to return | Technicians, Patch levels (ascension), Daily Descent (seeded, offline), lore archive. |

## Core loop
**Job (one district):**
1. A district is a small cave grid, almost entirely dark. The Uplink glows somewhere.
2. Each *ping turn* you draw 5 parts from your Kit and get 3 Power.
3. Spend Power to place parts. **A part can only be placed on a cell that currently has signal.**
   Placing transmitters extends coverage; coverage reveals the dark (subscribers, caches, hazards).
4. Press **PING**. The signal pulses out through the network. Every covered subscriber pays
   `rate × bars` KB. Sum × Mult = ping score.
5. Hazards advance. Repeat for 4 pings. Reach the district's **Demand** to clear it.

**Run:** 4 strata × (2 jobs + intermission + bazaar + Outage boss) + the Core. Between jobs: rewards (pick a part),
quartz, the Bazaar (buy parts/firmware, remove/upgrade parts), Forum threads (events), Hot Springs (rest/upgrade).
Fail a job → lose 1 Reputation (start 3). 0 Reputation → disconnected (run over).

**Meta:** unlock Technicians (different starting kits + passive), new parts and firmware enter the pool,
lore packets fill the Archive, Patch levels raise difficulty after the first win, Daily Descent uses a date seed.

## Signal model
- Each online transmitter floods outward from its cell: orthogonal step costs 1, diagonal 1.5.
- Rock blocks signal (Satellite Dish passes rock at extra cost). Crystal conducts (cost 0.5). Moss costs +1.
- Bars at a cell = floor(power − cost), clamped 0..5; cell value = max over transmitters.
- A transmitter is online if it sits on a cell covered by the online network (iterated from the Uplink).

## Strata
1. **The Junkmarket** (Crust) — scavengers who trade surface junk that falls through sinkholes. Hazard: falling rubble.
2. **The Mycelium Commons** — the fungal co-op; their routers are alive. Hazard: Static Moss spreads.
3. **The Magma Ministry** — geothermal bureaucracy; everything needs a password. Hazard: heat vents.
4. **The Resonant Choir** — crystal monks who sing packets. Crystal conducts; hazard: Dead Zones drift.
5. **The Core** — the Root Server.

## Monetization
Free download, **one-time "Full Connection" unlock** (recommended $5.99), no ads, no consumables, no energy.
Free tier: Intern technician, Strata I–II, unlimited replays. Full: all strata & ending, all technicians,
Patch levels, Daily Descent, endless mode. Rationale in `docs/RELEASE.md`. The build supports a premium
(paid-upfront) edition via one flag if the publisher prefers that model.
