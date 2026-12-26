// Small drawn icons for what a door or a choice costs and gives.
import { INK, S3 } from './svg';

const box = (inner: string) => `<svg viewBox="0 0 48 48" aria-hidden="true">${inner}</svg>`;
const card = (c: string, bg: string, inner: string) => box(`<rect x="9" y="4" width="30" height="40" rx="6" fill="${bg}" stroke="${c}" stroke-width="3"/>${inner}`);
const Qm = '<text x="24" y="32" text-anchor="middle" font-family="Bungee" font-size="22" fill="#fff">?</text>';
const line = (d: string, c: string, w = 5) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const bars = (c: string) => `<g fill="${c}"><rect x="6" y="31" width="7" height="9" rx="2"/><rect x="16" y="24" width="7" height="16" rx="2"/><rect x="26" y="16" width="7" height="24" rx="2"/><rect x="36" y="8" width="7" height="32" rx="2"/></g>`;
const gem = (x: number, y: number, k: number) => `<path d="M${x} ${y - 13 * k}L${x + 10 * k} ${y}L${x} ${y + 13 * k}L${x - 10 * k} ${y}Z" fill="#d59bff" ${S3}/>`;
const eye = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="4.5" fill="#ffd84a"/><circle cx="${x + 1}" cy="${y}" r="1.8" fill="${INK}"/>`;

export const TOKEN = {
  common: card('#3df5ff', '#14505f', Qm),
  uncommon: card('#c88aff', '#4a2a70', Qm),
  rare: card('#ffb03d', '#6a4310', Qm),
  app: box(`<rect x="5" y="5" width="38" height="38" rx="10" fill="#14505f" stroke="#3df5ff" stroke-width="3"/>${Qm}`),
  up: card('#7dff7a', '#1d3a26', line('M24 34V15M15 23l9-9 9 9', '#7dff7a')),
  lose: card('#ff6a6a', '#3a1620', line('M17 17l14 14M31 17L17 31', '#ff6a6a')),
  heart: box(`<path d="M24 41C4 27 6 9 17 9q5 0 7 6q2-6 7-6c11 0 13 18-7 32z" fill="#ff6a7a" ${S3}/>`),
  bag: box(`<path d="M9 17H39L42 43H6Z" fill="#c88aff" ${S3}/><path d="M16 21V14Q16 6 24 6T32 14V21" fill="none" stroke="${INK}" stroke-width="4"/>`),
  chat: box(`<path d="M8 8H40a4 4 0 0 1 4 4V28a4 4 0 0 1-4 4H24L13 42V32H8a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4Z" fill="#7dff7a" ${S3}/><circle cx="15" cy="20" r="3" fill="${INK}"/><circle cx="24" cy="20" r="3" fill="${INK}"/><circle cx="33" cy="20" r="3" fill="${INK}"/>`),
  maybe: box(`<rect x="5" y="5" width="38" height="38" rx="11" fill="#ffc35a" stroke="${INK}" stroke-width="3"/><text x="24" y="33" text-anchor="middle" font-family="Bungee" font-size="25" fill="#1a1000">?</text>`),
  calm: box(`<circle cx="24" cy="24" r="17" fill="none" stroke="#6f6787" stroke-width="4"/>${line('M16 24.5l6 6 11-13', '#a79fbe', 4.5)}`),
  skull: box(`<path d="M8 22C8 10 16 5 24 5S40 10 40 22C40 28 37 31 34 33V41H14V33C11 31 8 28 8 22Z" fill="#ff6a6a" ${S3}/><circle cx="17.500" cy="22" r="5" fill="${INK}"/><circle cx="30.500" cy="22" r="5" fill="${INK}"/><path d="M20 35V41M24 35V41M28 35V41" stroke="${INK}" stroke-width="2.500"/>`),
  // twists
  unlit: box(`${bars('#6a4048')}${line('M7 7L41 42', INK, 10)}${line('M7 7L41 42', '#ff6a6a')}`),
  wired: box(bars('#7dff7a')),
  packed: box(`<path d="M3 40V24Q3 12 13 12T23 24V40Z" fill="#6a4048" ${S3}/><path d="M25 40V24Q25 12 35 12T45 24V40Z" fill="#6a4048" ${S3}/><path d="M13 44V24Q13 10 24 10T35 24V44Z" fill="#a34a54" ${S3}/>${eye(19.5, 24)}${eye(28.5, 24)}`),
  quiet: box(`<path d="M10 42V24Q10 8 24 8T38 24V42Z" fill="#3a5a4a" ${S3}/>${line('M15 24q3 4 6 0M27 24q3 4 6 0', '#cfe8d8', 3)}`),
  geodes: box(`${gem(16, 28, 1)}${gem(33, 20, 1)}${gem(31, 38, 0.6)}`),
  dark: box(`<path d="M17 14H31L35 20V36L31 42H17L13 36V20Z" fill="#4d4660" ${S3}/><path d="M24 13V5" stroke="${INK}" stroke-width="5"/><rect x="18" y="22" width="12" height="14" rx="3" fill="#15101f"/>${line('M24 34v-4', '#ff8a3d', 4)}`),
  archive: box(`<path d="M8 6H30L40 16V42H8Z" fill="#7dc8d8" ${S3}/>${line('M15 20H32M15 27H32M15 34H26', INK, 3)}`),
  gate: box(`<path d="M14 24V16A10 10 0 0 1 34 16V24" fill="none" stroke="${INK}" stroke-width="10"/><path d="M14 24V16A10 10 0 0 1 34 16V24" fill="none" stroke="#d9d2e6" stroke-width="4.500"/><rect x="8" y="21" width="32" height="23" rx="6" fill="#ff5a5a" ${S3}/><circle cx="24" cy="32" r="3.500" fill="${INK}"/>`),
  cramped: box(`<path d="M3 44V8L17 4L20 18L13 28L19 44Z" fill="#8a5a62" ${S3}/><path d="M45 44V6L31 10L30 22L36 30L30 44Z" fill="#8a5a62" ${S3}/>`),
  locals: box(`<path d="M10 42V24Q10 8 24 8T38 24V42Z" fill="#8a6a90" ${S3}/><circle cx="18" cy="23" r="4.500" fill="#fff"/><circle cx="30" cy="23" r="4.500" fill="#fff"/><circle cx="19" cy="23.500" r="2" fill="${INK}"/><circle cx="31" cy="23.500" r="2" fill="${INK}"/>${line('M18 32q6 5 12 0', INK, 3)}`),
} as const;
export type Token = keyof typeof TOKEN;
