// Lore packets: recovered data found in caches across the Moho. Together they tell the story of the Signal.

export interface LoreDef {
  id: string;
  stratum: number;
  kind: 'forum' | 'chat' | 'memo' | 'ad' | 'hymn' | 'log' | 'ticket';
  title: string;
  from: string;
  body: string;
}

export const LORE: LoreDef[] = [
  // I — Junkmarket
  { id: 'j1', stratum: 0, kind: 'log', title: 'Technician log, day 1', from: 'you', body: 'Fell through a sinkhole on the Henderson install. Phone shows one network: MOHO_PUBLIC. No password. Five bars. Five. Bars. Something is very wrong down here.' },
  { id: 'j2', stratum: 0, kind: 'forum', title: 'SURFACE GUY SPOTTED???', from: 'u/tinroof_tilly', body: 'big pink thing with a LANYARD walked into the swap meet asking where the “main office” is. lanyard says CERTIFIED. my grandma fainted. is this the Prophecy or just a tourist' },
  { id: 'j3', stratum: 0, kind: 'ad', title: 'GRAVEL-COLA™', from: 'Sponsored', body: 'Now with 40% more gravel! Gravel-Cola: the only beverage that is also a building material. Ask about our Wi-Fi Combo Meal.' },
  { id: 'j4', stratum: 0, kind: 'chat', title: '#scrap-guild-general', from: 'Scrap Guild', body: 'BOLT: another satellite dish came down the Big Hole\nRIVET: keep it. we can sell it to the Choir\nBOLT: they say dishes are “spiritually loud”\nRIVET: then charge double' },
  { id: 'j5', stratum: 0, kind: 'memo', title: 'Re: The Buffering', from: 'Scrap Guild Council', body: 'Signal strength in the Junkmarket is down 30% this cycle. Elders blame the surface. Children blame the elders. Everyone blames the router. Recommend: blame the router, it can’t argue.' },
  { id: 'j6', stratum: 0, kind: 'forum', title: 'why is the surface wifi so bad', from: 'u/curious_pebble', body: 'genuine question. we get junk from up there all the time and every phone says “1 bar.” how do they live like that. do they even have rivers of signal like us or do they just… wait?' },
  // II — Mycelium
  { id: 'm1', stratum: 1, kind: 'memo', title: 'Minutes, meeting #88,104', from: 'Spore Co-op', body: 'Motion to end the meeting: tabled. Motion to discuss the motion: carried. The Co-op notes the hyphae are “listening very hard” to something below the Ministry. Nobody seconds the motion to find out what.' },
  { id: 'm2', stratum: 1, kind: 'hymn', title: 'Spore Lullaby', from: 'traditional', body: 'Hush now, little spore, the Signal hums below,\nIt fed your mother’s mother when the first roots learned to grow.\nIf ever it goes quiet, if ever it goes still,\nA stranger from the Up will come, and fix it — so they will.' },
  { id: 'm3', stratum: 1, kind: 'chat', title: 'DM: Ulm → Basalta', from: 'Sporewright Ulm', body: 'ULM: the hyphae picked up a pattern in the Signal\nBASALTA: a pattern?\nULM: it repeats every 9,873 years\nBASALTA: that’s a long time for a song\nULM: I don’t think it’s a song. I think it’s a keep-alive.' },
  { id: 'm4', stratum: 1, kind: 'forum', title: 'my repeater is sentient now?', from: 'u/morel_of_the_story', body: 'grew a spore repeater for my burrow. it now refuses to connect to my neighbor because “he knows what he did.” how do i factory reset a mushroom' },
  { id: 'm5', stratum: 1, kind: 'ad', title: 'MYCO-MESH™', from: 'Sponsored', body: 'Why buy a router when you can grow one? Myco-Mesh: organic, free-range, gluten-free networking. Side effects may include spores.' },
  { id: 'm6', stratum: 1, kind: 'log', title: 'Technician log, day 9', from: 'you', body: 'The Mohofolk built every city along the Signal like surface towns along rivers. Strongest near the vents, weakest at the edges. Nobody here has ever set up a network. They just… found one. Who installed it?' },
  // III — Magma Ministry
  { id: 'g1', stratum: 2, kind: 'memo', title: 'FORM 27-B (Digital)', from: 'Ministry of Heat', body: 'To request Wi-Fi, complete Form 27-B. Form 27-B is available online. To get online, request Wi-Fi. The Ministry thanks you for your patience.' },
  { id: 'g2', stratum: 2, kind: 'memo', title: 'CLASSIFIED: Root Access', from: 'Office of the Deputy Clerk', body: 'The Ministry holds no admin credentials for the Signal. The Ministry has never held admin credentials for the Signal. The Ministry has been pretending to hold admin credentials for 3,200 years. This memo will self-file.' },
  { id: 'g3', stratum: 2, kind: 'chat', title: '#ministry-it', from: 'Ministry IT', body: 'CLERK_44: who is the network admin\nCLERK_12: you are\nCLERK_44: i thought YOU were\nCLERK_12: i thought the Choir was\nCLERK_44: the Choir thinks it’s God\nCLERK_12: so… nobody?' },
  { id: 'g4', stratum: 2, kind: 'ad', title: 'Lava Java Rewards', from: 'Sponsored', body: 'Buy 9 Magma Lattes, get the 10th one at slightly lower temperature. Wi-Fi password: ask the barista (the barista is a rock).' },
  { id: 'g5', stratum: 2, kind: 'forum', title: 'the Archive of Tickets is REAL', from: 'u/obsidian_truther', body: 'my cousin works in the Ministry basement. there is a room full of clay tablets. every tablet is the same. it says “TICKET” and a number. the oldest is #000001. they won’t let anyone read it. WAKE UP.' },
  { id: 'g6', stratum: 2, kind: 'log', title: 'Technician log, day 17', from: 'you', body: 'Basalta showed me a ceremonial lanyard. Same font as mine. Same lanyard clip. “The Lanyard Prophecy,” she called it. I didn’t tell her mine came free with a training video.' },
  // IV — Choir
  { id: 'c1', stratum: 3, kind: 'hymn', title: 'The First Verse', from: 'Crystal Choir', body: 'In the beginning was the Signal, and the Signal was with the Core, and the Signal said: “Your call is important to us.” And it was good, and it was on hold.' },
  { id: 'c2', stratum: 3, kind: 'hymn', title: 'The Waiting Psalm', from: 'Crystal Choir', body: 'Blessed are those who wait between eight and ten,\nFor the Window shall open, and the Technician shall come,\nAnd the Technician shall ask: “Have you tried turning it off and on again?”\nAnd we shall weep, for we had not.' },
  { id: 'c3', stratum: 3, kind: 'chat', title: 'Cantor Vey (voice memo, transcribed)', from: 'Cantor Vey', body: 'The crystals don’t amplify the Signal. They remember it. Every packet that ever passed through this hall is still ringing in there, very quietly. The oldest one isn’t a prayer. It’s a support ticket.' },
  { id: 'c4', stratum: 3, kind: 'forum', title: 'Choir silent for 3 days', from: 'u/amethyst_anon', body: 'the monks stopped singing. not by choice. the Silence came up from below and ate the sound. if the Choir can’t hear the Signal anymore what happens to the rest of us' },
  { id: 'c5', stratum: 3, kind: 'ticket', title: 'Fragment of Ticket #000001', from: 'Clay tablet, Ministry basement', body: 'ISSUE: Signal intermittent. Customer reports “buffering.”\nPRIORITY: Low.\nNEXT STEP: A technician will arrive between 8:00 and [UNREADABLE — the tablet is cracked here]' },
  { id: 'c6', stratum: 3, kind: 'log', title: 'Technician log, day 26', from: 'you', body: 'The whole religion is a service appointment. Ten thousand years of waiting for a technician. And here I am. With a lanyard. Running late, apparently.' },
  // V — Core
  { id: 'r1', stratum: 4, kind: 'log', title: 'ROOT SERVER — admin panel', from: 'the Core', body: 'Network name: MOHO_PRIVATE\nConnected devices: 4,118,220,951\nGuest network: ENABLED — SSID: “SURFACE”\nGuest bandwidth limit: 1 bar' },
  { id: 'r2', stratum: 4, kind: 'ticket', title: 'Ticket #000001 (complete)', from: 'the Core', body: 'ISSUE: Signal intermittent.\nPRIORITY: Low.\nNEXT STEP: A technician will arrive between 8:00 and 10,000 years.\nNOTE: Customer advised to try turning it off and on again. Customer did not.' },
  { id: 'r3', stratum: 4, kind: 'memo', title: 'Uptime report', from: 'the Core', body: 'Uptime: 9,999 years, 364 days. Recommended action: reboot. Recommended action ignored by: everyone. Recommended action acknowledged by: one (1) certified technician.' },
];

/** Packets awarded for defeating each stratum’s Outage, in addition to caches. */
export const BOSS_LORE: Record<number, LoreDef> = {
  0: { id: 'b0', stratum: 0, kind: 'chat', title: 'The Junk Baron, after', from: 'the Junk Baron', body: 'Fine. FINE. Take the signal. But you’re keeping the lanyard on. If they see a surface-dweller without credentials they’ll start a religion about it. Again.' },
  1: { id: 'b1', stratum: 1, kind: 'hymn', title: 'The Bloom recedes', from: 'the hyphae', body: '…we only grew toward the Signal… we were hungry… it was getting so quiet… thank you, technician… please hurry… it is quieter below…' },
  2: { id: 'b2', stratum: 2, kind: 'memo', title: 'Audit complete', from: 'Ministry of Heat', body: 'Findings: the technician’s receipts are in order. The Ministry’s are not. The Ministry has fined itself and filed the fine. Proceed to the Choir. Bring forms.' },
  3: { id: 'b3', stratum: 3, kind: 'hymn', title: 'The Silence breaks', from: 'Crystal Choir', body: 'The Window is open. The Technician has come. Go down, go down, to where the Signal begins. The Root is waiting, and it has been on hold for a very long time.' },
  4: { id: 'b4', stratum: 4, kind: 'log', title: 'REBOOT', from: 'you', body: 'I held the button for ten seconds. Every crystal in the Choir sang at once. Somewhere far above, for one beautiful second, every phone on the surface showed five bars. Then a new ticket opened: #000002.' },
};

export const ALL_LORE: LoreDef[] = [...LORE, ...Object.values(BOSS_LORE)];
export const LORE_BY_ID: Record<string, LoreDef> = Object.fromEntries(ALL_LORE.map((l) => [l.id, l]));
