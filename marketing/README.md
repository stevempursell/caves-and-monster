# Dimwit: marketing kit

Everything here describes the game as it is in this repository. Numbers come from the content files.
Anything not yet decided is marked **TBD**; do not fill those in with guesses.

Files:

| Path | What |
|---|---|
| `images/store-1.jpg` … `store-7.jpg` | Captioned App Store screenshots, 1320×2868 (6.9" iPhone) |
| `images/raw-1.jpg` … `raw-9.jpg` | The screenshots used in them, without captions, 1320×2868 |
| `images/itch-cover.png` | itch.io cover, 1260×1000 (itch's 630×500 ratio at 2x) |
| `images/social-card.png` | Link preview / social card, 1200×630 |
| `images/key-art-1920x1080.png` | Wide key art for banners, video end cards, press |
| `images/key-art-clean-1920x1080.png` | The same scene, centred, no words |
| `images/gameplay.mp4` | 24 s, 880×1912, no sound: a fight, a card that pairs up, fusing Battering Run, using it, a warden. Not cut to App Preview spec |
| `images/gameplay.gif` | 10 s from the same descent, 360 px wide: the fusion and its first use. For posts and the itch page |
| `../docs/icon-1024.png` | App icon |

Regenerate: `npm run build`, then `node tools/marketing/capture.mjs --seed=N` (stills into `marketing/raw/`,
not committed), pick stills into `images/raw-N.jpg`, then `node tools/marketing/render.mjs`. For the clip and
GIF, the commands are at the top of `tools/marketing/cut.sh`.

All screenshots and the clip are unedited play of the web build in Chromium at iPhone 6.9" size, with the
game's own test bot making the moves. The clip has cuts but plays at true speed. None are from an iOS device. Check the screenshot sizes App Store
Connect asks for at submission time; they change.

---

## 1. Positioning

**One line.** A deckbuilding cave crawl through a civilization ten thousand years under your feet.

**Elevator pitch.** You fell down a borehole. Underneath is the Moho: five strata of people who have
lived below the crust for ten thousand years and learned everything they know about us from radio that
leaked down through the rock. The only way out is down. Each cave is a small dark grid, a hand of five
cards and a lamp that is running out.

**What is different about it** (use these, in this order, when space is short):

1. **Nothing is hidden once you can see it.** Creatures act the same way every time. The End Turn button
   tells you exactly what the turn will cost before you press it. When you lose, you can see why.
2. **The lamp is the clock.** Stay to loot and the Light runs down. At zero, the dark closes in from the edges.
3. **Where you stand matters.** Old relays flood the caves with signal. Tech cards hit harder the more
   Bars you have and do nothing with none.
4. **A place, not a dungeon.** A fungus commune that votes on everything, a ministry of basalt
   bureaucrats, a bazaar with a loyalty scheme. Their culture is a slightly-off cover version of ours.

**Audience.** People who play turn-based deckbuilders and roguelikes on their phone and want something
they can play one-handed, a cave at a time, with no timers, energy meters or ads.

**Genre tags.** Roguelike, deckbuilder, turn-based tactics, single-player, offline.

---

## 2. Taglines

Primary (already on the title screen):

> Something down there is expecting you.

Alternates:

- The only way out is down.
- Ten thousand years down. Five bars of signal.
- A deck, a lamp, and a very long way down.
- They have been listening to us for a century. Now they would like a word.
- Bring a lamp. They already have your number.
- Your lamp is dim. So was the plan.

---

## 3. App Store

Limits are Apple's field limits; lengths were counted by script. Apple rejects metadata that names other
apps or platforms, so none of this copy does.

**Name** (30 max)

```
Dimwit: Cave Roguelike
```

**Subtitle** (30 max)

```
The only way out is down
```

**Promotional text** (170 max; can be changed without a new build)

```
You fell down a borehole into a civilization ten thousand years old. They have relays in the walls, a bazaar with loyalty points, and questions. The only way out is down.
```

**Keywords** (100 max; do not repeat words from the name or subtitle)

```
deckbuilder,cards,turn-based,strategy,tactics,dungeon,underground,offline,roguelite,solo,explore
```

**Description**

```
You are a survey geologist. The drill floor gave way. You have landed somewhere that should be solid rock, your lamp still works, and your phone has just joined a network called MOHO_Guest.

Dimwit is a turn-based deckbuilding roguelike set in a civilization that has lived under the Earth's crust for ten thousand years. The only way out is down.

EVERY CAVE IS A DECISION
• Each turn: three Steps, three Energy, a hand of five cards.
• Your lamp burns down every turn. Stay to loot and it gets dark. The dark bites.
• HP does not come back between caves. Every point you lose, you carry.

NOTHING IS HIDDEN
• Creatures sleep until your light reaches them, then act the same way every time.
• Every cell shows what standing there would cost you. The End Turn button shows exactly what happens next.
• When a descent ends, you will know which turn did it.

SIGNAL IN THE ROCK
• Ancient relays in the cave walls flood the tunnels with signal.
• Tech cards grow stronger with every Bar and do nothing with none, so where you fight matters as much as what you play.
• Some of what lives down here eats relays. Some of it only behaves while they are on.

A WORLD THAT WAS ALREADY BUSY
• Five strata: the Burrows, the Mycelium Commons, the Magma Ministry, the Resonant Choir, the Core.
• Five wardens, each with its own rules.
• A bazaar with a loyalty scheme, a bureaucracy made of basalt, a fungus commune that votes on everything, including the fungus.
• 28 data packets to recover. Read enough of them and you will work out what they have been trying to tell us.

BUILD A DIFFERENT KIT EVERY DESCENT
• 48 cards and 27 apps, from Pickaxe and Flare to Two-Factor, Airplane Mode and Bat Courier.
• 4 explorers with different starting kits.
• 8 Pressure levels, a daily descent, and an endless mode once you have seen the bottom.

MADE FOR A PHONE
• Portrait, one hand, a cave at a time.
• Saves on every action. Put it down mid-turn and pick it up where you left off.
• Plays offline. No account. No ads. No timers.
```

**What's New (1.0)**

```
First release. Mind the drill floor.
```

**Not yet decided (TBD):** price, release date, age rating answers, support URL, privacy policy URL,
developer name as shown on the store.

If the freemium edition ships instead of premium, replace the last bullet with:
`• The first two strata are free. One purchase unlocks the rest. No ads, no timers, nothing else to buy.`
(Only once the in-app purchase has actually been implemented and tested; it is not today.)

---

## 4. itch.io page

**Short description / tagline** (shown under the title)

```
A deckbuilding cave crawl through a civilization ten thousand years under your feet.
```

**Suggested settings.** Kind: HTML. Classification: Games. Genre: Strategy (or Card Game).
Tags: `roguelike`, `deckbuilding`, `turn-based`, `card-game`, `strategy`, `singleplayer`, `tactical`,
`procedural-generation`, `touch-friendly`, `mobile`. Embed: 420×760, mobile friendly, portrait.

**Page body**

```markdown
## You fell down a borehole. Someone was expecting you.

Underneath the crust is **the Moho**: five strata of people who have lived down here for ten thousand
years and learned everything they know about the surface from radio leaking through the rock.
Your phone has full signal. The only way out is down.

**Dimwit** is a turn-based deckbuilding roguelike played one small dark cave at a time.

### How it plays

- **3 Steps, 3 Energy, 5 cards.** Walk, fight, block, light things up, set things down.
- **Your lamp is the clock.** It burns down every turn. Loot everything and you will be doing it in the dark.
- **Nothing is hidden.** Creatures always act the same way, and the End Turn button tells you exactly
  what the turn will cost before you press it.
- **Signal matters.** Switch on the old relays in the walls. Tech cards scale with the Bars where you
  stand and do nothing at zero.
- **HP does not come back.** Thirteen caves, five wardens, one health bar.

### What is in it

- 48 cards and 27 passive apps (Two-Factor, Airplane Mode, Bat Courier…)
- 13 creatures, 5 of them wardens with their own rules
- 5 strata, 10 kinds of cave, 12 encounters with the locals
- 4 explorers, 8 Pressure levels, a daily descent, endless mode
- 28 data packets that add up to what the Moho has been trying to say

### About this build

This is the browser build of a game made for iPhone. It is laid out for a phone held upright and plays
with mouse or touch. Progress is saved in your browser.
```

---

## 5. Screenshot captions

These are the captions on `store-1.jpg` … `store-7.jpg`, in store order.

| # | Caption | Shows |
|---|---|---|
| 1 | The only way out is down | A fight in the Magma Ministry |
| 2 | See every hit before it lands | A selected card with its targets and the turn forecast |
| 3 | Fuse two cards into one | The Fuse sheet at the Bazaar |
| 4 | Build a deck from 48 cards and 27 apps | The Bazaar, and choosing an app after a cave |
| 5 | Fight where the signal is | Lit relays, Bars, Tech and fused cards |
| 6 | Five wardens are waiting | A warden cave |
| 7 | Meet the neighbours | Two encounters: the Toll Mole, and Pip |

---

## 6. Social posts

Attach `gameplay.mp4` (or the GIF) to the first post; a clip of play does more than any still.

**Announcement**

```
I fell down a borehole and found a civilization that has been listening to our radio for a hundred years.

They have relays in the walls, a bazaar with loyalty points, and a ministry made of basalt.

Dimwit: a deckbuilding cave crawl for iPhone. Playable in the browser now: [itch link]
```

**How it plays** (with `store-2.jpg` or the clip)

```
Rule one of Dimwit: nothing is hidden.

Every creature shows what it will do. Every cell shows what standing there costs. The End Turn button tells you the damage before you press it.

When you die, you know which turn did it.
```

**The lamp** (with a dark-cave screenshot)

```
Your lamp burns down one notch a turn.

You can leave now with what you have. Or you can go and open that cache.

At zero the dark comes in from the edges, one ring a turn. Don't be standing in it.
```

**The apps** (text only, or with `store-4.jpg`)

```
Passive upgrades in Dimwit are apps, because of course they have apps down there.

· Two-Factor: the first hit each turn deals 2 less. "Enter the 6-digit code to be bitten."
· Admin Access: "Password: password. For ten thousand years."
· Cloud Backup: survive one killing blow. "Last backup: 10,000 years ago."
```

**The world**

```
The five strata of the Moho, top to bottom:

−2 km: the Burrows. Tinkers and gravel farmers.
−9 km: the Mycelium Commons. They vote on everything, including the fungus.
−24 km: the Magma Ministry. Permits, queues, heat.
−61 km: the Resonant Choir. They sing to crystal. It sings back.
−6,371 km: the Core.
```

**Call for playtesters** (the game needs this more than it needs anything else)

```
Dimwit has been balanced against a bot and nobody else. I would like that to stop being true.

It runs in a browser, a descent is 13 caves, and I want to know where you died and whether it felt fair: [itch link]
```

Hashtags, pick two or three: `#roguelike` `#deckbuilder` `#indiegame` `#gamedev` `#screenshotsaturday` `#iosgames`

Suggested alt text for the clip: "A top-down cave on a phone screen. A small explorer with a headlamp
walks across a dark grid, plays cards against cave creatures, and switches on a relay in the wall."

---

## 7. Press sheet

| | |
|---|---|
| Title | Dimwit (not trademark-cleared) |
| Genre | Turn-based deckbuilding roguelike |
| Platform | iPhone. A browser build exists for testing |
| Players | 1 |
| Developer | **TBD** |
| Release date | **TBD** |
| Price | **TBD** (planned as a one-time purchase, no ads) |
| Languages | English |
| Contact | **TBD** |

**Description (about 100 words).**
Dimwit is a turn-based deckbuilding roguelike for iPhone. You play a survey geologist who falls down a
reopened deep-drilling shaft into the Moho, a civilization that has lived beneath the Earth's crust for
ten thousand years and learned about the surface from stray radio. Each cave is a small fogged grid:
three steps, three energy and five cards a turn, with a lamp that burns down as you explore. Creatures
behave predictably and the game shows the exact cost of ending each turn. Ancient relays flood the caves
with signal that powers part of your deck. A descent is thirteen caves across five strata.

**Fact list.** 48 cards · 27 apps · 13 creatures including 5 wardens · 5 strata · 10 cave types ·
12 encounters · 4 explorers · 8 Pressure levels · daily descent · endless mode · 28 lore packets ·
offline, no account.

**The name.** Your lamp goes dim, and so did your judgment. The locals call anyone who falls in a dimwit;
they say it is mostly about the lamp. The shaft you fall down is the Mohole: Project Mohole was a real attempt, begun in 1961 and cancelled in 1966, to drill through
the ocean crust to the Mohorovičić discontinuity, the boundary between crust and mantle. In the game,
somebody reopened it.

---

## 8. Trailer outline (30 seconds, portrait)

Built from `gameplay.mp4` plus text cards. No voice-over needed.

| Time | Picture | Text on screen |
|---|---|---|
| 0–3 s | Clean key art: the four explorers staring down the shaft | *You fell down a borehole.* |
| 3–9 s | Walking into a dark cave, creatures waking | *Something was expecting you.* |
| 9–15 s | Selecting a card, targets light up, forecast on End Turn | *See every hit before it lands.* |
| 15–20 s | Switching on a relay, Bars rise, a Tech card lands | *Fight where the signal is.* |
| 20–25 s | Quick cuts: reward choice, Bazaar, a warden | *48 cards. 27 apps. 5 wardens.* |
| 25–30 s | Key art with logo | *DIMWIT. The only way out is down.* |

---

## 9. Claims to avoid until they are true

- "Tested on iPhone", device names, frame rates: no iOS build has been made or run.
- Session length in minutes: nobody has timed a human descent.
- Reviews, ratings, awards, player counts, "hit", "acclaimed".
- "Balanced" or difficulty promises: balance has only been run against a bot.
- VoiceOver or accessibility support, languages other than English.
- A price or a release date.
- The ending. Do not put "the Core is a lift" or the Root's message in any public copy.
