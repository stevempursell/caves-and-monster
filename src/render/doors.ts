// The doors between caves: one drawing per way down. The details panel under each door is HTML (see ui/screens/route.ts),
// made to look like the lower half of the same frame.
import { INK, S3, S5, DEFS, crystal, esc, glow, mushroom, text } from './svg';

export interface DoorLook {
  frame: string;
  leaf: string;
  kick: string;
  win: string;
  strip: string;
  sign: string;
}

/** Doors are made of whatever the region is made of. */
const REGION: Record<string, DoorLook> = {
  burrows: { frame: '#6a5a78', leaf: '#d9713a', kick: '#a94f22', win: '#ffe08a', strip: '#ffc35a', sign: '#ffb03d' },
  commons: { frame: '#4a6b4e', leaf: '#76a34a', kick: '#527a38', win: '#eaffb8', strip: '#b6ff5c', sign: '#b6ff5c' },
  ministry: { frame: '#5e3432', leaf: '#9c3328', kick: '#6b211b', win: '#ffb84a', strip: '#ff7a3d', sign: '#ffd84a' },
  choir: { frame: '#4b4f8c', leaf: '#8f7fe0', kick: '#6355b5', win: '#efe4ff', strip: '#8ab4ff', sign: '#c88aff' },
  core: { frame: '#5c3a48', leaf: '#c4a0aa', kick: '#93707c', win: '#ffffff', strip: '#ff6ad5', sign: '#ffe08a' },
};
const DEAD: DoorLook = { frame: '#353043', leaf: '#40394f', kick: '#332d40', win: '#0b0911', strip: '', sign: '#ff6a6a' };
const BAZAAR: DoorLook = { frame: '#5a3a6e', leaf: '', kick: '#7a4a8a', win: '#ffcf7a', strip: '', sign: '#ff6ad5' };
const SPRING: DoorLook = { frame: '#3f6a78', leaf: '#9fdbe0', kick: '#7fc0c8', win: '#e8ffff', strip: '#7df5ff', sign: '#3df5ff' };
const CALLER: DoorLook = { frame: '#41506e', leaf: '#7f8fb8', kick: '#5c6a92', win: '#1a1a2c', strip: '#7dff7a', sign: '#7dff7a' };

export interface DoorOpts {
  kind: 'cave' | 'bazaar' | 'event' | 'spring';
  region: string;
  quirk?: string;
  /** the lit sign, one or two lines */
  sign: string[];
  note: string[];
  /** frame height in drawing units; the frame is always 174 wide */
  height: number;
  /** makes clip ids unique on a page with several doors */
  id: string;
  seed: number;
}

export const doorLook = (o: { kind: string; region: string; quirk?: string }): DoorLook =>
  o.kind === 'bazaar' ? BAZAAR : o.kind === 'spring' ? SPRING : o.kind === 'event' ? CALLER : o.quirk === 'unlit' ? DEAD : REGION[o.region];

/** Drawing units above the frame, for the router. */
export const DOOR_TOP = 72;
export const DOOR_W = 180;

const router = (y: number, on: boolean, strong: boolean) => `<g transform="translate(0,${y})"><path d="M-24-8L-32-40M24-8L32-40" stroke="${INK}" stroke-width="10" stroke-linecap="round"/><path d="M-24-8L-32-40M24-8L32-40" stroke="#6b647e" stroke-width="4.5" stroke-linecap="round"/><rect x="-38" y="-14" width="76" height="24" rx="8" fill="${on ? '#e9e4f2' : '#6b647e'}" ${S5}/>${[-20, -7, 6].map((q, i) => `<circle cx="${q}" cy="-2" r="3.5" fill="${on ? ['#7dff7a', '#7dff7a', '#3df5ff'][i] : i ? '#2a2438' : '#ff5a5a'}"/>`).join('')}${on ? `<g class="wifi">${(strong ? [14, 25, 36] : [14, 25]).map((q) => `<path d="M${-q} ${-30 - q * 0.55}A${q * 1.25} ${q * 1.25} 0 0 1 ${q} ${-30 - q * 0.55}" stroke="#3df5ff" stroke-width="5" fill="none" stroke-linecap="round"/>`).join('')}<circle cy="-29" r="4.5" fill="#3df5ff"/></g>` : ''}</g>`;

function sign(y: number, lines: string[], col: string, on: boolean, half = 68): string {
  const long = Math.max(...lines.map((l) => l.length));
  const fs = Math.min(lines.length > 1 ? 15.5 : 16.5, ((half - 9) * 2) / (long * 0.76));
  const at = (i: number) => (lines.length > 1 ? -2 + i * 18 : 6);
  const t = (fill: string) => lines.map((l, i) => text(0, at(i), l, fs, fill)).join('');
  return `<g transform="translate(0,${y})" class="sign"><rect x="${-half}" y="-28" width="${half * 2}" height="56" rx="9" fill="${on ? '#1c1128' : '#15111e'}" ${S5}/><rect x="${-half + 6}" y="-22" width="${half * 2 - 12}" height="44" rx="5" fill="none" stroke="${on ? col : '#3a3348'}" stroke-width="2.5" opacity=".85"/>${on ? `<g filter="url(#g-blur)" opacity=".8">${t(col)}</g>` : ''}${t(on ? '#fff6e0' : '#8b83a3')}</g>`;
}

const signalBars = [4, 7, 10, 13].map((h, i) => `<rect x="${-7.5 + i * 4}" y="${-5 - h}" width="3" height="${h}" fill="#3df5ff"/>`).join('');
const keypad = (x: number, y: number, on: boolean) => `<g transform="translate(${x},${y})"><rect x="-15" y="-27" width="30" height="54" rx="7" fill="#1b1728" ${S5}/><rect x="-9" y="-20" width="18" height="17" rx="3" fill="${on ? '#0f3a4a' : '#2a0f16'}"/>${on ? signalBars : '<path d="M-5-16l10 9M5-16l-10 9" stroke="#ff6a6a" stroke-width="3" stroke-linecap="round"/>'}${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${-6 + (i % 3) * 6}" cy="${6 + Math.floor(i / 3) * 8}" r="2" fill="${on ? '#cfc8e0' : '#5a5270'}"/>`).join('')}</g>`;
/** Hangs on the keypad of a sealed shaft. */
const padlock = (x: number, y: number) => `<g transform="translate(${x},${y})"><path d="M-9-4V-13A9 9 0 0 1 9-13V-4" fill="none" stroke="${INK}" stroke-width="11"/><path d="M-9-4V-13A9 9 0 0 1 9-13V-4" fill="none" stroke="#d9d2e6" stroke-width="5"/><rect x="-16" y="-6" width="32" height="26" rx="6" fill="#ff5a5a" ${S5}/><circle cy="5" r="4" fill="${INK}"/><path d="M0 6V12" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/></g>`;
/** The doorbell camera, with somebody far too close to it. */
const doorbell = (x: number, y: number) => `<g transform="translate(${x},${y})"><rect x="-17" y="-30" width="34" height="58" rx="8" fill="#1b1728" ${S5}/><rect x="-11" y="-24" width="22" height="26" rx="4" fill="#294a3a"/><ellipse cx="0" cy="-7" rx="10" ry="11" fill="#8a6a90"/><circle cx="-4" cy="-11" r="3.6" fill="#fff"/><circle cx="5" cy="-11" r="3.6" fill="#fff"/><circle cx="-3" cy="-10" r="1.6" fill="${INK}"/><circle cx="6" cy="-10" r="1.6" fill="${INK}"/><circle cy="15" r="6" fill="#7dff7a" stroke="${INK}" stroke-width="2.5"/></g>`;

export function sticky(x: number, y: number, lines: string[], rot: number, k = 1): string {
  const w = Math.max(44, Math.max(...lines.map((l) => l.length)) * 3.55 + 9);
  const b = lines.length * 17 - 8;
  return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${k})"><path d="M${-w}-20H${w}V${b}L${w - 12} ${b + 12}H${-w}Z" fill="#ffe27a" ${S3}/><path d="M${w} ${b}H${w - 12}V${b + 12}Z" fill="#c9a93f" ${S3}/>${lines.map((t, i) => text(0, i * 17, t, 13, '#33261a', 'Rubik', 'font-style="italic" font-weight="500"')).join('')}</g>`;
}

const eyes = (x: number, y: number, k: number, c = '#ffd84a') => `<g transform="translate(${x},${y}) scale(${k})"><ellipse cx="-8" rx="6" ry="7.5" fill="${c}"/><ellipse cx="8" rx="6" ry="7.5" fill="${c}"/><ellipse cx="-7" rx="2" ry="5.5" fill="${INK}"/><ellipse cx="9" rx="2" ry="5.5" fill="${INK}"/></g>`;

/** One window in one sliding leaf. Its shape says which region you are in. */
function pane(region: string, x: number, y: number, h: number): string {
  if (region === 'commons') return `<circle cx="${x + 13}" cy="${y + 22}" r="20"/><circle cx="${x + 13}" cy="${y + h - 16}" r="13"/>`;
  if (region === 'ministry') return [0, 1, 2].map((i) => `<rect x="${x - 7}" y="${y + (i * h) / 3}" width="40" height="${h / 3 - 9}" rx="3"/>`).join('');
  if (region === 'choir') return `<path d="M${x - 3} ${y + h}V${y + 26}L${x + 13} ${y}L${x + 29} ${y + 26}V${y + h}Z"/>`;
  if (region === 'core') return `<ellipse cx="${x + 13}" cy="${y + h / 2}" rx="15" ry="${h / 2}"/>`;
  return `<rect x="${x}" y="${y}" width="26" height="${h}" rx="13"/>`;
}

/** Things fixed to the frame or the leaves, by region. */
function trim(region: string, H: number, dead: boolean): string {
  if (region === 'commons') return `${mushroom(-74, 2, 0.72, dead ? '#5a5270' : '#ff8f7a', dead ? '#6b647e' : undefined)}${mushroom(66, 2, 0.5, dead ? '#5a5270' : '#ffd36e', dead ? '#6b647e' : undefined)}`;
  if (region === 'ministry') return [-80, 80].map((x) => [100, H - 120, H - 24].map((y) => `<circle cx="${x}" cy="${y}" r="3.4" fill="${dead ? '#5a5270' : '#d99a7a'}" stroke="${INK}" stroke-width="2"/>`).join('')).join('');
  if (region === 'choir') return `${crystal(-72, 3, 17, 34, dead ? '#4a4460' : '#c88aff', dead ? '#5a5270' : '#f0dcff', -12)}${crystal(-57, 3, 11, 21, dead ? '#3f3a52' : '#8ab4ff', dead ? '#4f4866' : '#e0ecff', 8)}${crystal(70, 3, 13, 25, dead ? '#4a4460' : '#c88aff', dead ? '#5a5270' : '#f0dcff', 10)}`;
  if (region === 'core') return `<path d="M-85 60Q-66 96-84 140T-80 ${H - 60}M85 90Q66 130 84 180T80 ${H - 30}" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/><path d="M-85 60Q-66 96-84 140T-80 ${H - 60}M85 90Q66 130 84 180T80 ${H - 30}" fill="none" stroke="#ff6ad5" stroke-width="4" stroke-linecap="round"/>`;
  return '';
}
const leafTrim = (region: string, x: number, y0: number, H: number, c: string) =>
  region === 'commons' ? [[14, 0.62, 7], [54, 0.74, 9], [30, 0.86, 5]].map(([a, b, r]) => `<circle cx="${x + a}" cy="${y0 + (H - 74 - y0) * b}" r="${r}" fill="#fff" opacity=".16"/>`).join('')
    : region === 'ministry' ? `<path d="M${x} ${H - 58}H${x + 73}" stroke="${INK}" stroke-width="3"/>${[0, 1, 2, 3].map((i) => `<path d="M${x + 4 + i * 19} ${H - 20}l10-26h9l-10 26z" fill="${c}" opacity=".7"/>`).join('')}`
      : region === 'choir' ? `<path d="M${x + 6} ${y0 + 6}L${x + 67} ${H - 80}M${x + 67} ${y0 + 6}L${x + 6} ${H - 80}" stroke="#fff" stroke-width="2.5" opacity=".22"/>`
        : '';

/** What you can see through the windows. */
function behind(quirk: string | undefined, region: string, y: number, h: number): string {
  // the Commons has portholes: line things up with those
  const round = region === 'commons';
  if (quirk === 'packed') return round ? `${eyes(-27, y + 22, 0.95)}${eyes(27, y + 22, 0.95)}${eyes(-27, y + h - 16, 0.6)}${eyes(27, y + h - 16, 0.6)}` : `${eyes(-27, y + h * 0.24, 0.72)}${eyes(27, y + h * 0.34, 0.66)}${eyes(-27, y + h * 0.56, 0.6)}${eyes(27, y + h * 0.72, 0.68)}`;
  if (quirk === 'geodes') return `${crystal(-27, y + h + 6, 22, h * 0.6, '#c88aff', '#f0dcff')}${crystal(27, y + h + 6, 24, h * 0.8, '#b06aff', '#f0dcff')}`;
  if (quirk === 'locals') return `<g transform="translate(27,${round ? y + 25 : y + h * 0.55})"><path d="M-17 90V6Q-17-20 0-20Q17-20 17 6V90Z" fill="#8a6a90" stroke="${INK}" stroke-width="4"/><circle cx="-5" cy="0" r="4.5" fill="#fff"/><circle cx="6" cy="0" r="4.5" fill="#fff"/><circle cx="-6" cy="1" r="2" fill="${INK}"/><circle cx="5" cy="1" r="2" fill="${INK}"/><path d="M-6 10q6 6 12 0" fill="none" stroke="${INK}" stroke-width="2.5"/></g>`;
  if (quirk === 'archive') return `<g fill="#f4e6c0" stroke="${INK}" stroke-width="2.5">${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${-42 + (i % 2) * 3}" y="${y + h - 10 - i * 9}" width="30" height="9"/><rect x="${13 - (i % 2) * 3}" y="${y + h - 10 - i * 9}" width="30" height="9"/>`).join('')}</g>`;
  return '';
}

const boulders = (H: number) => `<g fill="#5a5068" ${S5}><path d="M-86 ${H + 4}L-82 ${H - 34}L-56 ${H - 46}L-36 ${H - 22}L-34 ${H + 4}Z"/><path d="M-44 ${H + 4}L-36 ${H - 20}L-12 ${H - 24}L-4 ${H + 4}Z" fill="#6c617c"/><path d="M-78 ${H - 38}L-68 ${H - 66}L-46 ${H - 60}L-44 ${H - 38}Z" fill="#6c617c"/></g>`;

const bulbs = (H0: number) => {
  const c = ['#ff6ad5', '#3df5ff', '#ffc35a'];
  return `<path d="M-79 ${H0 - 4}Q0 ${H0 + 22} 79 ${H0 - 4}" fill="none" stroke="${INK}" stroke-width="4"/>${[0, 1, 2, 3, 4, 5].map((i) => {
    const x = -78 + i * 31.2, y = H0 - 4 + Math.sin((i / 5) * Math.PI) * 13;
    return `<circle cx="${x}" cy="${y}" r="13" fill="${c[i % 3]}" opacity=".35" filter="url(#g-blur)"/><circle class="bulb b${i % 3}" cx="${x}" cy="${y}" r="5.5" fill="${c[i % 3]}" stroke="${INK}" stroke-width="2.5"/>`;
  }).join('')}`;
};

/** The proprietor, behind the counter. */
const gizmo = (x: number, y: number, k = 1) => `<g transform="translate(${x},${y}) scale(${k})"><path d="M-30 34V8Q-30-26 0-26Q30-26 30 8V34Z" fill="#8a6a90" ${S5}/><circle cx="-10" cy="-4" r="6" fill="#fff" ${S3}/><circle cx="10" cy="-4" r="6" fill="#fff" ${S3}/><circle cx="-9" cy="-3" r="2.3" fill="${INK}"/><circle cx="11" cy="-3" r="2.3" fill="${INK}"/><path d="M-9 11q9 8 18 0" fill="none" ${S3}/><path d="M-32-14Q-30-40 0-40Q30-40 32-14Z" fill="#c8602c" ${S5}/></g>`;

const svgOpen = (w: number, h: number) => `<svg viewBox="${-w / 2} ${-DOOR_TOP} ${w} ${h + DOOR_TOP}" aria-hidden="true">${DEFS}`;
const frame = (half: number, H: number, c: string) => `<rect x="${-half}" y="0" width="${half * 2}" height="${H + 60}" rx="16" fill="${c}" ${S5}/>`;

export function doorSVG(o: DoorOpts): string {
  const L = doorLook(o), H = o.height, W = 73, y0 = 84;
  const on = o.quirk !== 'unlit';
  const dim = o.quirk === 'dark';
  const inner = H - y0;
  const head = `${svgOpen(DOOR_W, H)}${on ? glow(0, H * 0.45, 88, o.kind === 'spring' ? 'cyan' : 'lamp', 0.8) : ''}${frame(W + 14, H, L.frame)}<rect x="${-W}" y="${y0}" width="${W * 2}" height="${inner}" fill="#08060d"/>`;
  const top = sign(46, o.sign, L.sign, on) + router(-6, on, o.quirk === 'wired');
  const clip = `<clipPath id="${o.id}"><rect x="${-W}" y="${y0}" width="${W * 2}" height="${inner}"/></clipPath>`;

  if (o.kind === 'bazaar') {
    const shelf = y0 + Math.max(84, inner * 0.36), counter = H - 56;
    const goods = [[-56, '#ff8f7a'], [-26, '#7dff7a'], [3, '#c88aff'], [34, '#3df5ff'], [59, '#ff6ad5']] as [number, string][];
    return `${head}${clip}<g clip-path="url(#${o.id})"><rect x="${-W}" y="${y0}" width="${W * 2}" height="${inner}" fill="#ffcf7a"/><rect x="${-W}" y="${shelf + 20}" width="${W * 2}" height="${inner}" fill="#ffb95a"/>${goods.map(([x, c], i) => (i % 2 ? `<circle cx="${x}" cy="${shelf - 16}" r="11" fill="${c}" ${S3}/>` : `<rect x="${x - 10}" y="${shelf - 29}" width="20" height="25" rx="4" fill="${c}" ${S3}/>`)).join('')}<path d="M${-W} ${shelf}H${W}" stroke="${INK}" stroke-width="7"/>${inner > 250 ? sticky(0, shelf + 21, o.note, 5, 0.85) : ''}${gizmo(0, counter - 32)}</g><path d="M-78 ${counter}H78V${H}H-78Z" fill="${L.kick}" ${S5}/>${inner > 250 ? '' : sticky(0, counter + 30, o.note, -3, 0.85)}<g class="shutter"><path d="M-81 ${y0}H81V${y0 + 48}H-81Z" fill="#8a92a6" ${S5}/><path d="M-79 ${y0 + 12}H79M-79 ${y0 + 24}H79M-79 ${y0 + 36}H79" stroke="${INK}" stroke-width="2.5" opacity=".6"/></g>${top}${bulbs(y0)}</svg>`;
  }

  const kickH = Math.min(74, inner * 0.26), wy = y0 + 24;
  const wh = Math.max(44, Math.min(130, (inner - kickH) * 0.52));
  const reg = o.kind === 'cave' ? o.region : '';
  const gap = o.kind === 'event' ? 23 : 0;
  const winC = dim ? '#4a3f2a' : o.quirk === 'packed' ? '#1a1018' : L.win;
  // the panes are holes onto what is behind the door, so a crowd is seen through both leaves at once
  const leaf = (s: -1 | 1) => {
    const x = s < 0 ? -W - gap : gap;
    const px = s < 0 ? -40 : 14;
    const p = pane(reg, px + s * gap, wy, wh);
    return `<g class="leaf ${s < 0 ? 'l' : 'r'}"><rect x="${x}" y="${y0}" width="${W}" height="${inner}" fill="${L.leaf}" ${S5}/>${leafTrim(on ? reg : '', x, y0, H, L.strip)}<rect x="${x}" y="${H - kickH}" width="${W}" height="${kickH}" fill="${L.kick}" ${S5} ${reg === 'ministry' ? 'fill-opacity=".55"' : ''}/><clipPath id="${o.id}${s < 0 ? 'l' : 'r'}">${p}</clipPath><g fill="${winC}">${p}</g><g clip-path="url(#${o.id}${s < 0 ? 'l' : 'r'})">${on ? behind(o.quirk, reg, wy, wh) : ''}</g><g fill="none" ${S5}>${p}</g>${reg === '' || reg === 'burrows' ? `<path d="M${px + s * gap + 7} ${wy + 22}v${wh * 0.3}" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".35"/>` : ''}</g>`;
  };
  const someone = o.kind === 'event' ? `<rect x="-30" y="${y0}" width="60" height="${inner}" fill="#2a1f14"/>${glow(0, H - 120, 90)}<g transform="translate(0,${H - 96})"><path d="M-34 110V10Q-34-34 0-34Q34-34 34 10V110Z" fill="#17101c"/>${eyes(0, -4, 0.95)}</g>` : '';
  const strips = L.strip ? `<path d="M-80 ${y0 + 8}V${H - 10}M80 ${y0 + 8}V${H - 10}" stroke="${L.strip}" stroke-width="12" stroke-linecap="round" opacity=".25" filter="url(#g-blur)"/><path d="M-80 ${y0 + 8}V${H - 10}M80 ${y0 + 8}V${H - 10}" stroke="${L.strip}" stroke-width="4" stroke-linecap="round" ${dim ? 'opacity=".3"' : ''}/>` : '';
  const steam = o.kind === 'spring' ? [-68, 68].map((x) => `<path class="steam" d="M${x} -2q-12-18 0-34t0-30" stroke="#eaffff" stroke-width="9" fill="none" stroke-linecap="round" opacity=".5"/>`).join('') : '';
  // clear of the keypad, even if that means lapping over the windows
  const ny = Math.min(wy + wh + 30, H - 74 - o.note.length * 17);
  const caller = o.kind === 'event';
  const rot = ((o.seed % 7) - 3) || 3;
  return `${head}${clip}<g clip-path="url(#${o.id})">${someone}${leaf(-1)}${leaf(1)}</g><rect x="${-W}" y="${y0}" width="${W * 2}" height="${inner}" fill="none" ${S5}/>${reg === 'core' ? '' : strips}${steam}${trim(reg, H, !on)}${top}<g class="stuck">${o.kind === 'event' ? doorbell(50, H - 42) : keypad(51, H - 39, on)}${o.quirk === 'gate' ? padlock(51, H - 34) : ''}</g>${o.quirk === 'cramped' ? boulders(H) : ''}<g class="stuck">${caller ? sticky(-32, H - 34, o.note, -5, 0.88) : sticky(-2, ny, o.note, rot)}</g></svg>`;
}

/** A warden's door is one huge door, and there is something behind it. `shadow` is a picture of the warden. */
export function wardenSVG(o: { region: string; sign: string; note: string[]; height: number; width: number; shadow: string }): string {
  const L = REGION[o.region], H = o.height, half = o.width / 2 - 3, W = half - 16, y0 = 84;
  const inner = H - y0, kickH = Math.min(70, inner * 0.24), wy = y0 + 20, wh = inner - kickH - 40, ww = W - 34;
  const pane = (s: number) => `<rect x="${s < 0 ? -ww - 12 : 12}" y="${wy}" width="${ww}" height="${wh}" rx="22"/>`;
  const big = Math.min(W * 1.75, wh * 1.35);
  const leaf = (s: -1 | 1) => `<g class="leaf ${s < 0 ? 'l' : 'r'}"><path fill-rule="evenodd" d="M${s < 0 ? -W : 0} ${y0}h${W}v${inner}h${-W}Z M${s < 0 ? -ww - 12 : 12} ${wy + 22}a22 22 0 0 1 22-22h${ww - 44}a22 22 0 0 1 22 22v${wh - 44}a22 22 0 0 1-22 22h${-(ww - 44)}a22 22 0 0 1-22-22Z" fill="${L.kick}" ${S5}/><rect x="${s < 0 ? -W : 0}" y="${H - kickH}" width="${W}" height="${kickH}" fill="${L.frame}" ${S5}/>${[0.12, 0.5, 0.88].map((q) => `<circle cx="${s * W * q}" cy="${H - kickH / 2}" r="5" fill="${L.strip}" opacity=".7" stroke="${INK}" stroke-width="3"/>`).join('')}</g>`;
  return `${svgOpen(o.width, H)}<filter id="g-shade"><feColorMatrix values=".16 0 0 0 .03 0 .1 0 0 0 0 0 .14 0 .02 0 0 0 1 0"/></filter>${glow(0, H * 0.5, half, 'red')}${frame(half, H, L.frame)}<clipPath id="wd"><rect x="${-W}" y="${y0}" width="${W * 2}" height="${inner}"/></clipPath><clipPath id="wp">${pane(-1)}${pane(1)}</clipPath><g clip-path="url(#wd)"><rect x="${-W}" y="${y0}" width="${W * 2}" height="${inner}" fill="#5e1a1a"/>${glow(0, wy + wh * 0.5, W * 0.95, 'red')}${glow(0, wy + wh * 0.5, W * 0.7, 'lamp')}<g class="lurk"><image href="${esc(o.shadow)}" x="${-big / 2}" y="${wy + wh - big * 0.9}" width="${big}" height="${big}" filter="url(#g-shade)"/></g>${leaf(-1)}${leaf(1)}</g><rect x="${-W}" y="${y0}" width="${W * 2}" height="${inner}" fill="none" ${S5}/><path d="M${-W - 7} ${y0 + 8}V${H - 10}M${W + 7} ${y0 + 8}V${H - 10}" stroke="#ff5a5a" stroke-width="12" stroke-linecap="round" opacity=".3" filter="url(#g-blur)"/><path d="M${-W - 7} ${y0 + 8}V${H - 10}M${W + 7} ${y0 + 8}V${H - 10}" stroke="#ff5a5a" stroke-width="4" stroke-linecap="round"/>${trim(o.region === 'ministry' || o.region === 'core' ? '' : o.region, H, false)}${sign(46, [o.sign], '#ff5a5a', true, Math.min(118, W - 20))}${router(-6, true, false)}<g class="stuck">${sticky(-W * 0.4, H - kickH - 6, o.note, -4)}</g></svg>`;
}

/** The wall the doors are set in, and the floor in front of them. */
export const cable = (x1: number, x2: number, y: number) => {
  const d = `M${x1} ${y}C${x1 + 40} ${y - 44} ${x1 + 48} ${y + 8} ${(x1 + x2) / 2} ${y - 26}S${x2 - 34} ${y - 44} ${x2} ${y}`;
  return `<path d="${d}" fill="none" stroke="${INK}" stroke-width="10" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#4d4660" stroke-width="4.5" stroke-linecap="round"/>`;
};
