// Playable technicians: each has a starting Kit and a passive.

export interface TechDef {
  id: string;
  name: string;
  title: string;
  passive: string;
  bio: string;
  kit: string[];
  quartz: number;
  unlock: string; // human description of the unlock condition
  color: string;
}

export const TECHS: TechDef[] = [
  {
    id: 'intern', name: 'Dana Okafor', title: 'The Intern',
    passive: 'Lanyard of Authority: +10 starting Quartz. Locals trust the lanyard.',
    bio: 'Surface cable installer. Fell through a sinkhole on the last job of a Friday.',
    kit: ['router', 'router', 'router', 'router', 'router', 'antenna', 'hotspot', 'hotspot', 'drill', 'booster'],
    quartz: 25, unlock: 'Available from the start.', color: '#3df5ff',
  },
  {
    id: 'myco', name: 'Sporewright Ulm', title: 'The Mycologist',
    passive: 'Green Thumb: Spore Repeaters grow +1 extra per ping and shrug off heat vents.',
    bio: 'Elected to the Spore Co-op board in a meeting that is technically still going on.',
    kit: ['spore', 'spore', 'spore', 'spore', 'router', 'router', 'router', 'antenna', 'firewall', 'drill'],
    quartz: 15, unlock: 'Clear the Mycelium Commons Outage (Stratum II).', color: '#b6ff5c',
  },
  {
    id: 'clerk', name: 'Deputy Clerk Basalta', title: 'The Clerk',
    passive: 'Filed in Triplicate: +1 Firmware slot. +2 Quartz per job cleared.',
    bio: 'Holds every permit in the Ministry. Including the permit to hold permits.',
    kit: ['router', 'router', 'router', 'router', 'router', 'kiosk', 'billboard', 'hotspot', 'drill', 'coffee'],
    quartz: 15, unlock: 'Clear the Magma Ministry Outage (Stratum III).', color: '#ff9a4a',
  },
  {
    id: 'cantor', name: 'Cantor Vey', title: 'The Cantor',
    passive: 'Perfect Pitch: each subscriber at 5 bars gives +0.2 Mult.',
    bio: 'Can hear a dropped packet from three caverns away. Finds it rude.',
    kit: ['router', 'router', 'router', 'router', 'tuner', 'tuner', 'dish', 'antenna', 'drill', 'hotspot'],
    quartz: 15, unlock: 'Reboot the Core once.', color: '#c88aff',
  },
];

export const TECH_BY_ID: Record<string, TechDef> = Object.fromEntries(TECHS.map((t) => [t.id, t]));
