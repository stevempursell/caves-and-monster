// Apps: passives from the Moho network that install themselves on your phone. Storage is limited.
// Always on, never drawn. Finding one you already have raises its level.
// Effects are implemented in core/cave.ts and core/run.ts.

import type { Family } from './cards';

export interface AppDef {
  id: string;
  name: string;
  rarity: 'common' | 'uncommon' | 'rare';
  /** the card family it helps, if any */
  fam?: Family;
  /** what it does at each level */
  levels: string[];
  flavor: string;
  locked?: boolean;
}

const A = (id: string, name: string, rarity: AppDef['rarity'], fam: Family | undefined, levels: string[], flavor: string, locked = false): AppDef => ({ id, name, rarity, fam, levels, flavor, locked });

export const APP_LIST: AppDef[] = [
  A('torch', 'Torch+', 'common', 'lamp', [
    'You see 1 cell farther.',
    'You see 2 cells farther.',
  ], 'Free tier. Shows ads on the cave wall.'),
  A('pedometer', 'StepCount', 'common', 'force', [
    '+1 Step on the first turn of every cave.',
    '+1 Step every other turn.',
    '+1 Step every turn.',
  ], 'Congratulations! You are 0.004% of the way to the Core.'),
  A('autobright', 'Auto-Brightness', 'common', 'lamp', [
    '+1 Light in every cave.',
    '+2 Light in every cave.',
    '+4 Light in every cave.',
  ], 'Dims the lamp when you blink.'),
  A('vitals', 'Vitals', 'common', 'spore', [
    '+3 max HP. Heal 1 whenever you descend.',
    '+5 max HP. Heal 2 whenever you descend.',
    '+8 max HP. Heal 3 whenever you descend.',
  ], 'Resting heart rate: concerning.'),
  A('twofactor', 'Two-Factor', 'common', 'lamp', [
    'The first hit you take each turn deals 1 less.',
    'The first hit you take each turn deals 2 less.',
    'The first hit you take each turn deals 3 less.',
  ], 'Enter the 6-digit code to be bitten.'),
  A('autoreply', 'Auto-Reply', 'common', 'force', [
    'Creatures that hit you up close take 2.',
    'Creatures that hit you up close take 3.',
    'Creatures that hit you up close take 5.',
  ], '“I am currently out of the office.”'),
  A('interest', 'Quartz Savings', 'common', undefined, [
    'After each cave, gain 1 Quartz per 15 you hold (max 3).',
    'After each cave, gain 1 Quartz per 10 you hold (max 5).',
    'After each cave, gain 1 Quartz per 10 you hold (max 8).',
  ], 'The Ministry Bank thanks you.'),
  A('loyalty', 'Bazaar Rewards', 'common', undefined, [
    'Bazaar prices are 15% lower.',
    'Bazaar prices are 25% lower.',
    'Bazaar prices are 35% lower.',
  ], 'Earn Stalagmite Points™.'),
  A('admin', 'Admin Access', 'common', 'signal', [
    'Switching on a relay gives 3 Block.',
    'Switching on a relay gives 5 Block.',
    'Switching on a relay gives 5 Block and draws 1.',
  ], 'Password: password. For ten thousand years.'),
  A('hotspothero', 'Long Life', 'common', 'signal', [
    'Things you set down last 1 turn longer.',
    'Things you set down last 2 turns longer.',
    'Things you set down last 3 turns longer.',
  ], 'Found a charger. Life is good.'),
  A('journal', 'Field Journal', 'common', undefined, [
    'Data packets heal 2 and give +2 Quartz.',
    'Data packets heal 3 and give +3 Quartz.',
    'Data packets heal 5 and give +5 Quartz.',
  ], 'Dear diary: today I met a bureaucrat made of basalt.'),
  A('filter', 'Specimen Tags', 'common', undefined, [
    '+1 Quartz for every creature you defeat.',
    '+2 Quartz for every creature you defeat.',
  ], 'The Guild pays by the tentacle.'),
  A('delivery', 'Bat Courier', 'uncommon', 'signal', [
    'Start your turn on 5+ Bars: +1 Energy.',
    'Start your turn on 4+ Bars: +1 Energy.',
    'Start your turn on 3+ Bars: +1 Energy.',
  ], 'Your order is 2 bats away.'),
  A('unlimited', 'Unlimited Plan', 'uncommon', 'signal', [
    'On 2 or more Bars, count +1 Bar.',
    'While you have any signal, count +1 Bar.',
    'While you have any signal, count +2 Bars.',
  ], 'Unlimited*. *Limited.'),
  A('roaming', 'Roaming', 'uncommon', 'signal', [
    'With no signal, your Tech still runs as if on 1 Bar.',
    'With no signal, your Tech still runs as if on 2 Bars.',
  ], 'Charges apply. Charges always apply.'),
  A('pockets', 'Cargo Pockets', 'uncommon', 'lamp', [
    'Draw 1 more on the first turn of every cave.',
    'Draw 1 more every other turn.',
    'Draw 1 more every turn.',
  ], 'Not an app. It just started appearing in the list.'),
  A('strobe', 'Strobe', 'uncommon', 'lamp', [
    'Whenever you Stun a creature, it also takes 2.',
    'Whenever you Stun a creature, it also takes 3.',
    'Whenever you Stun a creature, it also takes 5.',
  ], 'Party mode.'),
  A('culture', 'Culture', 'uncommon', 'spore', [
    'Whenever you Poison a creature, it gets 1 more.',
    'Whenever you Poison a creature, it gets 2 more.',
  ], 'Do not refrigerate. Do not name it.'),
  A('push', 'Push Alerts', 'uncommon', 'signal', [
    'When a relay switches on, creatures within 3 of it take 3.',
    'When a relay switches on, creatures within 3 of it take 5.',
    'When a relay switches on, creatures within 3 of it take 8.',
  ], 'DING.'),
  A('streak', 'Streak', 'uncommon', 'force', [
    'Each creature you defeat in a cave: your attacks deal +1 there (max +2).',
    'Each creature you defeat in a cave: your attacks deal +1 there (max +4).',
    'Each creature you defeat in a cave: your attacks deal +1 there (max +6).',
  ], 'Day 1 of not being eaten.'),
  A('meshproto', 'Mesh Protocol', 'uncommon', 'signal', [
    'Relays have +1 Power.',
    'Relays have +2 Power.',
  ], 'Redundancy is a love language.'),
  A('mohomaps', 'MohoMaps', 'uncommon', undefined, [
    'Every cave starts with the way down marked.',
    'Every cave starts with the way down and all relays marked.',
  ], 'In 40 metres, squeeze left.'),
  A('darkmode', 'Dark Mode', 'rare', 'lamp', [
    'Walking through the dark is free. While your lamp is out, your attacks deal +2.',
    'Also: ending a turn in the dark never costs more than 1 HP. Attacks deal +3.',
  ], 'Easier on the eyes. Harder on everything else.'),
  A('airplane', 'Airplane Mode', 'rare', 'force', [
    'Start your turn on 0 Bars: +1 Step.',
    'Start your turn on 0 Bars: +1 Energy.',
    'Start your turn on 0 Bars: +1 Energy and +1 Step.',
  ], 'Peace. Quiet. Violence.'),
  A('fivebars', 'Five Bar Club', 'rare', 'signal', [
    'On 5 or more Bars, your attacks deal half as much again.',
    'On 5 or more Bars, your attacks deal double.',
  ], 'Members only. You’ll know.', true),
  A('duplicate', 'Send Twice', 'rare', 'signal', [
    'The first Tech card you play each turn triggers twice.',
  ], 'Did you get my message? Did you get my message?', true),
  A('backup', 'Cloud Backup', 'rare', undefined, [
    'Once per run, a killing blow leaves you on 6 HP instead.',
  ], 'Last backup: 10,000 years ago.', true),
];

export const APPS: Record<string, AppDef> = Object.fromEntries(APP_LIST.map((a) => [a.id, a]));
export const APP_PRICE: Record<AppDef['rarity'], number> = { common: 45, uncommon: 70, rare: 95 };
export const appText = (id: string, level = 1) => APPS[id].levels[Math.min(level, APPS[id].levels.length) - 1];
