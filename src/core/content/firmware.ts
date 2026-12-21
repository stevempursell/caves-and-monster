// Firmware: passive rule-changers. You have limited slots. Effects are implemented in core/scoring.ts.

export interface FirmwareDef {
  id: string;
  name: string;
  rarity: 'common' | 'uncommon' | 'rare';
  text: string;
  flavor: string;
  locked?: boolean;
}

const F = (id: string, name: string, rarity: FirmwareDef['rarity'], text: string, flavor: string, locked = false): FirmwareDef => ({ id, name, rarity, text, flavor, locked });

export const FIRMWARE: Record<string, FirmwareDef> = Object.fromEntries(
  [
    F('fiber', 'Fiber Backbone', 'common', 'The Uplink gets +2 Power.', 'Laid by hand. By a very long hand.'),
    F('socket', 'Extra Socket', 'common', '+1 Power every ping.', 'Behind the couch. Always behind the couch.'),
    F('pockets', 'Cargo Pockets', 'common', '+1 hand size.', 'Technician chic.'),
    F('safemode', 'Safe Mode', 'common', '+1 Reboot per job.', 'Hold the button for ten seconds. Pray.'),
    F('loyalty', 'Loyalty Program', 'common', 'Subscribers gain +1 rate for each consecutive ping they’re served (max +4).', 'Earn Stalagmite Points™.'),
    F('community', 'Community Board', 'common', '+0.1 Mult for each covered subscriber.', 'LOST: one pet salamander. Answers to “Kevin.”'),
    F('early', 'Early Adopter', 'common', 'The first ping of each job scores ×3.', 'First!'),
    F('lastmile', 'Last Mile', 'common', 'The final ping of each job scores ×3.', 'The hardest mile is always the last.'),
    F('interest', 'Quartz Interest', 'common', 'After each job, gain 1 Quartz per 5 you hold (max 6).', 'The Ministry Bank thanks you.'),
    F('coupon', 'Coupon Book', 'common', 'Bazaar prices are 25% lower.', 'Expired, but nobody checks.'),
    F('viral', 'Viral Algorithm', 'common', 'Gossip Grottos give +2 rate (instead of +1) within 3.', 'You won’t BELIEVE what this mole said.'),
    F('adsupported', 'Ad-Supported', 'common', '+0.5 Mult for each Ad Kiosk on the board.', 'This firmware is brought to you by Gravel-Cola™.'),
    F('hotspothero', 'Hotspot Hero', 'common', 'Pocket Hotspots never burn out.', 'Found a charger. Life is good.'),
    F('premium', 'Premium Tier', 'uncommon', 'Subscribers with 5 bars pay ×2.', 'Now with FULL BARS+.'),
    F('meshproto', 'Mesh Protocol', 'uncommon', 'Subscribers covered by 3+ transmitters get +1 bar.', 'Redundancy is a love language.'),
    F('exclusive', 'Exclusive Contract', 'uncommon', 'Subscribers covered by exactly 1 transmitter pay ×1.5.', 'Monogamous networking.'),
    F('overtime', 'Overtime', 'rare', '+1 ping per job.', 'Time and a half. In quartz.'),
    F('cloud', 'Cloud Storage', 'uncommon', 'Unused Power carries over to the next ping (max 3).', 'There are no clouds down here. It’s a metaphor.'),
    F('culture', 'Spore Culture', 'uncommon', 'Spore Repeaters grow +2 per ping instead of +1.', 'Feed it after midnight. Nothing bad happens.'),
    F('grandma', 'Grandma Mode', 'uncommon', 'Each covered Elder’s Hut gives +0.5 Mult.', 'Large font. Larger heart.'),
    F('mossfarm', 'Moss Farming', 'uncommon', 'Covered Moss gives +3 KB per ping and no longer halves pay.', 'If you can’t beat it, monetize it.'),
    F('heatsink', 'Heat Sink', 'uncommon', 'Vents give +1 Power to adjacent transmitters instead of −1.', 'Toasty.'),
    F('lattice', 'Crystal Lattice', 'uncommon', 'Signal passes through crystal for free.', 'The Choir hums approvingly.'),
    F('fiveg', '5G Conspiracy', 'uncommon', '+0.5 Mult for each transmitter with 5+ Power.', 'The mushrooms are listening. Probably.'),
    F('minimal', 'Minimalist', 'uncommon', '+2 Mult while your Kit has 10 or fewer parts.', 'Does this router spark joy?', true),
    F('spambot', 'Spam Bot', 'uncommon', '+2 KB per ping for every ping you’ve done this run.', 'Hello dear friend, I am a Moho prince.', true),
    F('influencer', 'Influencer', 'rare', 'Each ping, your highest-paying subscriber pays ×4.', 'Like and subscribe. Literally.'),
    F('hog', 'Bandwidth Hog', 'rare', '×2 Mult, but subscribers with 2 or fewer bars pay nothing.', 'Mine. All mine.'),
    F('defaultpw', 'Default Password', 'rare', 'Parts cost 1 less during the first ping of each job.', 'admin / admin', true),
    F('tunneling', 'Quantum Tunneling', 'rare', 'All transmitters pass signal through rock (cost 2).', 'The rock is a suggestion.', true),
    F('datacap', 'Data Cap', 'rare', 'Bars count as at most 3, but ×2.5 Mult.', 'Unlimited* (*limited).'),
    F('compression', 'Compression', 'rare', 'Beat Demand by more and earn more: +1 Quartz per 10% over (max 15).', 'zip it.', true),
    F('fivenines', 'Five Nines', 'rare', 'If every revealed subscriber is paying this ping, ×1.5.', '99.999% uptime. The other 0.001% was a lunch break.'),
    F('redundant', 'Redundant Array', 'uncommon', 'Transmitters next to another transmitter get +1 Power.', 'RAID: Router Array of Inexpensive Devices.'),
  ].map((f) => [f.id, f]),
);

export const FIRMWARE_IDS = Object.keys(FIRMWARE);
export const FW_PRICE = { common: 45, uncommon: 70, rare: 95 } as const;
