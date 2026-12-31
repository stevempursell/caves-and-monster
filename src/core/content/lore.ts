// Data packets recovered below. Together they explain who the Mohofolk are, and why your phone works down here.

export interface LoreDef {
  id: string;
  stratum: number;
  kind: 'log' | 'post' | 'memo' | 'ad' | 'hymn' | 'sign' | 'record';
  title: string;
  from: string;
  body: string;
}

export const LORE: LoreDef[] = [
  // I: the Burrows
  { id: 'a1', stratum: 0, kind: 'log', title: 'Survey log, day 1', from: 'you', body: 'Rig floor gave way at 2,140 m. Fell into a cavern that is not on any model. Lamp intact. Phone intact. Phone has signal. Network name: MOHO_Guest. No password. I am not going to think about that yet.' },
  { id: 'a2', stratum: 0, kind: 'post', title: 'CEILING PERSON IN THE SWAP MEET', from: 'tinroof_tilly', body: 'big pink one. hard hat. asked where “up” was like it was a place you could just go. gran says the last one was in her gran’s time and it was mostly a boot' },
  { id: 'a3', stratum: 0, kind: 'sign', title: 'Burrow Cooperative notice', from: 'the Cooperative', body: 'FALLEN GOODS are the common property of the Burrow in which they land. Finders may keep: string, anything warm. Finders must surrender: wheels (still under study).' },
  { id: 'a4', stratum: 0, kind: 'ad', title: 'GRAVEL-COLA', from: 'sponsored', body: 'The only drink that is also a building material. Now in Fine, Coarse, and Structural. Ask for it by name, because we copied the name from a noise we heard and are not sure how it is said.' },
  { id: 'a5', stratum: 0, kind: 'log', title: 'Survey log, day 2', from: 'you', body: 'They are people. Short, pale, enormous eyes, very dry sense of humour. They trade in quartz. They have forums, delivery riders, and a museum of things that fell off my planet. They have never invented the wheel. I checked twice.' },
  // II: the Commons
  { id: 'b1x', stratum: 1, kind: 'record', title: 'How the Commons learned to talk', from: 'Spore Commons, oral record', body: 'Before relays there was root. A thought put into the mycelium at one end of the Commons came out the other by the next meal. It still does. It is slower than the Hum, and it has never once gone down.' },
  { id: 'b2x', stratum: 1, kind: 'post', title: 'Minutes of the 40,112th Assembly', from: 'the Commons', body: 'Motion to end the Assembly: tabled. Motion to un-table the motion: under discussion. The surface visitor was offered soup and a vote. They accepted the soup.' },
  { id: 'b3x', stratum: 1, kind: 'log', title: 'Survey log, day 5', from: 'you', body: 'Asked a Sporewright how long they have had signal. She said “the Hum? Always.” Asked how long they have had video. She said “since you lot got loud.” Did not like how she said “you lot.”' },
  { id: 'b4x', stratum: 1, kind: 'sign', title: 'Relay etiquette', from: 'carved beside a relay', body: 'Switch on what you find off. Do not feed the Moths. If a relay will not wake, sing to it; if it still will not wake, it is a stalagmite, and you should move on.' },
  { id: 'b5x', stratum: 1, kind: 'ad', title: 'BAT COURIER', from: 'sponsored', body: 'Anything, anywhere in the Moho, in thirty minutes, by bat. Fragile items carried by a second, more careful bat. Rate your bat.' },
  // III: the Ministry
  { id: 'c1', stratum: 2, kind: 'memo', title: 'Re: The Noise', from: 'Ministry of Heat, Listening Office', body: 'One hundred and twenty years ago a new sound entered the Hum from above: thin, fast, and constant. The Office’s position remains that it is weather. The Office notes the weather now includes cooking programmes.' },
  { id: 'c2', stratum: 2, kind: 'memo', title: 'Re: Re: The Noise', from: 'Listening Office, junior desk', body: 'We have decoded most of it. They have a network much like the Hum but built on purpose. We have been copying the good parts for a generation. Requesting permission to stop calling it weather.' },
  { id: 'c3', stratum: 2, kind: 'memo', title: 'Re: Re: Re: The Noise', from: 'Ministry of Heat', body: 'Permission denied. Please file the cooking programmes under Weather (Savoury).' },
  { id: 'c4', stratum: 2, kind: 'log', title: 'Survey log, day 9', from: 'you', body: 'So that is why my phone works. Their relays are ten thousand years old, but everything running on them was learned by eavesdropping on us. Their apps are our apps, heard through twenty kilometres of rock and rebuilt from memory. Some are better.' },
  { id: 'c5', stratum: 2, kind: 'sign', title: 'Queue notice', from: 'Ministry of Heat', body: 'You are number 4 in the queue. The queue began in the reign of the Ninth Thermarch. Numbers 1 to 3 are still being served. Please do not lean on the magma.' },
  // IV: the Choir
  { id: 'd1', stratum: 3, kind: 'hymn', title: 'First Lesson', from: 'Crystal Choir', body: 'The stone was singing before there were ears. We did not make the Hum. We found the note it was already holding, and we learned to put words in it.' },
  { id: 'd2', stratum: 3, kind: 'hymn', title: 'Second Lesson', from: 'Crystal Choir', body: 'Someone built the Root, before the Burrows, before the Commons, before us. They built it to send one message upward and then they were gone. The message is still being sent. We keep the relays on so it can finish.' },
  { id: 'd3', stratum: 3, kind: 'log', title: 'Survey log, day 14', from: 'you', body: 'Asked a Cantor what the message says. He said nobody below can read it; it is not addressed to them. Then he looked at my phone for a long time.' },
  { id: 'd4', stratum: 3, kind: 'post', title: 'is the surface real', from: 'quartz_and_effect', body: 'my cousin says the noise from above is just the Hum echoing off the top of the world. then a geologist walked through our cloister eating a sandwich. so. updating my views.' },
  { id: 'd5', stratum: 3, kind: 'record', title: 'On the Silence', from: 'Choir archive, sealed', body: 'It was a relay-keeper once. It kept its relays on for a message that was never answered, for longer than anyone should. Now it keeps them off. Do not sing near it. It remembers the tune.' },
  // V: the Core
  { id: 'e1', stratum: 4, kind: 'record', title: 'ROOT: outbound queue', from: 'the Root', body: 'MESSAGE 1 OF 1. ATTEMPT 3,650,112. TO: ANYONE ABOVE. BODY: WE ARE DOWN HERE. IS ANYONE UP THERE. STATUS: NO REPLY.' },
  { id: 'e2', stratum: 4, kind: 'record', title: 'ROOT: inbound, last 120 years', from: 'the Root', body: 'RECEIVED: 4.1e21 MESSAGES. NONE ADDRESSED TO SENDER. CLASSIFYING… CLASSIFYING… CONCLUSION: SOMEONE IS UP THERE. THEY ARE NOT LISTENING. THEY ARE VERY LOUD.' },
  { id: 'e3', stratum: 4, kind: 'log', title: 'Survey log, day 19', from: 'you', body: 'They sent one question up through the rock for ten thousand years. We answered by accident, with everything we have ever broadcast, to everyone but them. No wonder it is angry. I would be.' },
];

/** Granted when a stratum's warden is passed. */
export const BOSS_LORE: Record<string, LoreDef> = {
  hoarder: { id: 'w0', stratum: 0, kind: 'post', title: 'she let one THROUGH??', from: 'tinroof_tilly', body: 'the Hoarder had the ceiling person cornered and then just. stopped. counted them. said “not mine, too heavy” and went back to her pile. anyway the ceiling person is heading for the Commons, someone warn the soup' },
  bloom: { id: 'w1', stratum: 1, kind: 'record', title: 'The Bloom, afterwards', from: 'the mycelium', body: 'noted. the visitor is not food. the visitor is going down. amend the minutes. tell the stone.' },
  auditor: { id: 'w2', stratum: 2, kind: 'memo', title: 'Audit closed', from: 'Ministry of Heat', body: 'Finding: the visitor’s papers are not in order, because the visitor has no papers. Finding: neither does the Ministry, for the Root. Visitor to proceed downward. All relevant forms to be invented retroactively.' },
  silence: { id: 'w3', stratum: 3, kind: 'hymn', title: 'Third Lesson (new)', from: 'Crystal Choir', body: 'The Silence was passed by one who cannot sing. Write it down. Then go quiet a while, and listen downward. Something at the Root has noticed there is finally someone to talk to.' },
  root: { id: 'w4', stratum: 4, kind: 'log', title: 'Survey log, last entry below', from: 'you', body: 'I typed a reply on my phone and held it against the Root. “Yes. We’re up here. Sorry. We didn’t know.” Every relay in the Moho came on at once. Then the floor began, very gently, to rise. It was a lift the whole time. They built a lift, and waited for someone to say come up.' },
  sergeant: { id: 'w5', stratum: 0, kind: 'post', title: 'ok who parked the DRILL', from: 'tinroof_tilly', body: 'update: nobody parked it. it chased the ceiling person into a wall, went through the wall, saluted the hole and called it a job well done. ceiling person is fine and heading for the Commons. we have a new road now' },
  quorum: { id: 'w6', stratum: 1, kind: 'record', title: 'Minutes, emergency session', from: 'the mycelium', body: 'present: fewer than usual. motion to eat the visitor: failed, for want of members. motion to let the visitor go on down: carried, there being nobody left to object. next meeting: when we have grown back.' },
  boiler: { id: 'w7', stratum: 2, kind: 'memo', title: 'Loss of heating', from: 'Ministry of Heat', body: 'The Boiler is out. Staff may wear a second hat. The visitor responsible is to be fined, thanked, and sent downward, in that order. It has not been this quiet in nine hundred years and several clerks report that they can hear the Root.' },
  echo: { id: 'w8', stratum: 3, kind: 'hymn', title: 'Third Lesson, repeated', from: 'Crystal Choir', body: 'We sang, and it gave us back ourselves, and we took that for an answer. The visitor made it stop. Write it down. Now there is room to hear the other voice, the one below, which has never once repeated us.' },
};

export const ALL_LORE: LoreDef[] = [...LORE, ...Object.values(BOSS_LORE)];
export const LORE_BY_ID: Record<string, LoreDef> = Object.fromEntries(ALL_LORE.map((l) => [l.id, l]));
