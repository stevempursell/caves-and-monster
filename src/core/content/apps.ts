// Apps: passives from the Moho network that install themselves on your phone. Storage is limited.
// Effects are implemented in core/cave.ts and core/run.ts.

export interface AppDef {
  id: string;
  name: string;
  rarity: 'common' | 'uncommon' | 'rare';
  text: string;
  flavor: string;
  locked?: boolean;
}

const A = (id: string, name: string, rarity: AppDef['rarity'], text: string, flavor: string, locked = false): AppDef => ({ id, name, rarity, text, flavor, locked });

export const APP_LIST: AppDef[] = [
  A('torch', 'Torch+', 'common', 'You see 1 cell farther.', 'Free tier. Shows ads on the cave wall.'),
  A('pedometer', 'StepCount', 'common', '+1 Step every turn.', 'Congratulations! You are 0.004% of the way to the Core.'),
  A('autobright', 'Auto-Brightness', 'common', '+3 Light in every cave.', 'Dims the lamp when you blink.'),
  A('vitals', 'Vitals', 'common', '+5 max HP. Heal 2 whenever you descend.', 'Resting heart rate: concerning.'),
  A('twofactor', 'Two-Factor', 'common', 'The first hit you take each turn deals 2 less.', 'Enter the 6-digit code to be bitten.'),
  A('autoreply', 'Auto-Reply', 'common', 'Creatures that hit you up close take 3.', '“I am currently out of the office.”'),
  A('interest', 'Quartz Savings', 'common', 'After each cave, gain 1 Quartz per 10 you hold (max 5).', 'The Ministry Bank thanks you.'),
  A('loyalty', 'Bazaar Rewards', 'common', 'Bazaar prices are 25% lower.', 'Earn Stalagmite Points™.'),
  A('admin', 'Admin Access', 'common', 'Switching on a relay gives 4 Block and draws 1.', 'Password: password. For ten thousand years.'),
  A('hotspothero', 'Long Life', 'common', 'Things you set down last 2 turns longer.', 'Found a charger. Life is good.'),
  A('journal', 'Field Journal', 'common', 'Data packets heal 3 and give +3 Quartz.', 'Dear diary: today I met a bureaucrat made of basalt.'),
  A('filter', 'Specimen Tags', 'common', '+1 Quartz for every creature you defeat.', 'The Guild pays by the tentacle.'),
  A('delivery', 'Bat Courier', 'uncommon', 'Start your turn on 3+ Bars: +1 Energy.', 'Your order is 2 bats away.'),
  A('unlimited', 'Unlimited Plan', 'uncommon', 'While you have any signal, count +1 Bar.', 'Unlimited*. *Limited.'),
  A('roaming', 'Roaming', 'uncommon', 'With no signal, your Tech still runs as if on 1 Bar.', 'Charges apply. Charges always apply.'),
  A('pockets', 'Cargo Pockets', 'uncommon', '+1 hand size.', 'Not an app. It just started appearing in the list.'),
  A('strobe', 'Strobe', 'uncommon', 'Whenever you Stun a creature, it also takes 3.', 'Party mode.'),
  A('push', 'Push Alerts', 'uncommon', 'When a relay switches on, creatures within 3 of it take 5.', 'DING.'),
  A('streak', 'Streak', 'uncommon', 'Each creature you defeat in a cave: your attacks deal +1 there (max +4).', 'Day 1 of not being eaten.'),
  A('meshproto', 'Mesh Protocol', 'uncommon', 'Relays have +1 Power.', 'Redundancy is a love language.'),
  A('mohomaps', 'MohoMaps', 'uncommon', 'Every cave starts with the way down and all relays marked.', 'In 40 metres, squeeze left.'),
  A('darkmode', 'Dark Mode', 'rare', 'The dark only ever takes 1 HP a turn, and in it your attacks deal +3.', 'Easier on the eyes. Harder on everything else.'),
  A('airplane', 'Airplane Mode', 'rare', 'Start your turn on 0 Bars: +1 Energy and +1 Step.', 'Peace. Quiet. Violence.'),
  A('fivebars', 'Five Bar Club', 'rare', 'On 5 or more Bars, your attacks deal double.', 'Members only. You’ll know.', true),
  A('duplicate', 'Send Twice', 'rare', 'The first Tech card you play each turn triggers twice.', 'Did you get my message? Did you get my message?', true),
  A('backup', 'Cloud Backup', 'rare', 'Once per run, a killing blow leaves you on 6 HP instead.', 'Last backup: 10,000 years ago.', true),
];

export const APPS: Record<string, AppDef> = Object.fromEntries(APP_LIST.map((a) => [a.id, a]));
export const APP_PRICE: Record<AppDef['rarity'], number> = { common: 45, uncommon: 70, rare: 95 };
