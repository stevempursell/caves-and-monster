// The view on the way into each region: 393 by 852, with room for the title in the lower third.
import type { StratumDef } from '../core/content/strata';
import { INK, S3, S5, DEFS, crystal, glow, mushroom, rocks, seeded, text } from './svg';

const line = (d: string, c: string, w: number, more = '') => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 6}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
/** You, from behind, looking at it. */
const you = (x: number, y: number) => `<g transform="translate(${x},${y})">${glow(0, -52, 60)}<path d="M-9 0V-14M9 0V-14" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><path d="M-20-10Q-22-44 0-46Q22-44 20-10Z" fill="#2f5f6a" ${S5}/><rect x="-12" y="-38" width="24" height="24" rx="6" fill="#a9774a" ${S3}/><circle cy="-56" r="13" fill="#e0b48a" ${S5}/><path d="M-17-54Q-16-76 0-76Q16-76 17-54Z" fill="#ffc35a" ${S5}/></g>`;
const ledge = (c: string) => `<path d="M-6 600Q60 578 128 588T262 582T400 600V860H-6Z" fill="${c}" ${S5}/>`;
const windows = (x: number, y: number, cols: number, rows: number, dx: number, dy: number, w: number, h: number, lit: string, seed: number) => {
  const r = seeded(seed);
  let o = '';
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) o += `<rect x="${x + i * dx}" y="${y + j * dy}" width="${w}" height="${h}" rx="2" fill="${r() < 0.68 ? lit : '#1a1018'}" stroke="${INK}" stroke-width="2.5"/>`;
  return o;
};

const VIEW: Record<string, () => string> = {
  burrows: () => {
    const hut = (x: number, y: number, w: number, h: number, c: string, roof: string, seed: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" ${S5}/><path d="M${x - 9} ${y + 2}L${x + 4} ${y - 20}H${x + w - 4}L${x + w + 9} ${y + 2}Z" fill="${roof}" ${S5}/>${windows(x + 10, y + 14, Math.floor((w - 12) / 24), Math.max(1, Math.floor((h - 16) / 30)), 24, 30, 15, 17, '#ffd36e', seed)}`;
    const cone = `<g transform="translate(118,170) rotate(180)"><path d="M-20 0H20V-8H-20Z" fill="#ff8a3d" ${S3}/><path d="M-14-8L-4-60H4L14-8Z" fill="#ff8a3d" ${S3}/><path d="M-11-22L-8-38H8L11-22Z" fill="#fff"/></g>`;
    const dish = `<g transform="translate(300,300)"><path d="M0 0V-24" stroke="${INK}" stroke-width="8"/><path d="M-20-44Q-4-16 24-26Z" fill="#c5ccdc" ${S5}/><path d="M2-34L12-50" stroke="${INK}" stroke-width="4"/><circle cx="12" cy="-51" r="4" fill="#3df5ff" ${S3}/></g>`;
    return `<path d="M-9-9H402V170Q330 206 280 172T190 180T96 168T-9 196Z" fill="#3d3149" ${S5}/>${cone}<g transform="translate(212,172) rotate(172)"><path d="M-24-30H20L14-4H-18ZM20-30L28-44" fill="none" stroke="${INK}" stroke-width="8"/><path d="M-24-30H20L14-4H-18ZM20-30L28-44" fill="none" stroke="#8a92a6" stroke-width="3.500"/><circle cx="-14" cy="4" r="4" fill="#8a92a6" ${S3}/><circle cx="10" cy="4" r="4" fill="#8a92a6" ${S3}/></g><g transform="translate(330,178) rotate(168)"><circle r="1"/><path d="M-22 0V-36H22V0Z" fill="#c8453a" ${S3}/>${text(0, -12, 'STOP', 13, '#fff')}</g>${glow(C, 460, 230)}${hut(20, 420, 88, 172, '#6b4426', '#c8602c', 5)}${hut(70, 340, 66, 80, '#8a5c36', '#5a7a8a', 9)}${hut(282, 400, 96, 190, '#7a4a3a', '#8a92a6', 13)}${hut(258, 322, 78, 80, '#8a5c36', '#c8602c', 17)}${dish}${hut(150, 470, 92, 120, '#5a4458', '#d9713a', 23)}<path d="M134 372Q196 420 258 352M108 440Q200 500 282 430" fill="none" stroke="${INK}" stroke-width="4"/>${[[150, 384], [176, 393], [204, 394], [232, 380], [140, 459], [174, 470], [212, 471], [250, 455]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="13" fill="${['#ffc35a', '#ff6ad5', '#3df5ff'][i % 3]}" opacity=".3"/><circle class="bulb b${i % 3}" cx="${x}" cy="${y}" r="5" fill="${['#ffc35a', '#ff6ad5', '#3df5ff'][i % 3]}" stroke="${INK}" stroke-width="2.5"/>`).join('')}`;
  },
  commons: () => {
    const big = (x: number, y: number, k: number, cap: string, stem: string, seed: number) => `<g transform="translate(${x},${y}) scale(${k})"><path d="M-22 0Q-12-90-15-170H15Q12-90 22 0Z" fill="${stem}" ${S5}/>${windows(-7, -130, 1, 4, 0, 32, 14, 17, '#eaffb8', seed)}<path d="M-92-160Q-86-262 0-266Q86-262 92-160Q0-190-92-160Z" fill="${cap}" ${S5}/><path d="M-60-168Q0-186 60-168Q0-150-60-168Z" fill="#000" opacity=".25"/><circle cx="-42" cy="-206" r="12" fill="#fff" opacity=".45"/><circle cx="8" cy="-232" r="9" fill="#fff" opacity=".45"/><circle cx="46" cy="-198" r="11" fill="#fff" opacity=".45"/></g>`;
    const web = 'M-5 250Q90 330 196 270T400 300M-5 380Q110 330 196 420T400 380M60 180Q120 260 90 420M330 170Q270 280 300 440';
    return `${glow(C, 390, 250, 'green')}${line(web, '#7ad8a0', 2.5, 'opacity=".8"')}${big(74, 600, 1.15, '#4f8a6a', '#a8b898', 3)}${big(326, 604, 1.3, '#c86a5a', '#c8bc9a', 7)}${big(196, 596, 0.86, '#d8a83f', '#c8bc9a', 11)}${[[92, 303], [196, 270], [300, 312], [196, 420], [88, 372], [303, 392], [40, 282], [356, 272]].map(([x, y], i) => `${glow(x, y, 26, 'green')}<circle class="bulb b${i % 3}" cx="${x}" cy="${y}" r="6" fill="#eaffb8" ${S3}/>`).join('')}${mushroom(26, 604, 1.2, '#b6ff5c')}${mushroom(262, 598, 0.8, '#ffd36e')}${mushroom(140, 600, 0.9, '#7ad8c0')}`;
  },
  ministry: () => {
    const tower = (x: number, y: number, w: number, c: string, seed: number) => `<path d="M${x} 620V${y}H${x + w}V620Z" fill="${c}" ${S5}/><path d="M${x - 6} ${y}H${x + w + 6}V${y - 14}H${x - 6}Z" fill="#6b3a34" ${S5}/>${windows(x + 9, y + 14, Math.floor((w - 10) / 19), Math.floor((590 - y) / 26), 19, 26, 11, 14, '#ffb84a', seed)}`;
    return `${glow(C, 480, 260, 'red')}${tower(6, 300, 76, '#3a1f20', 3)}${tower(312, 260, 78, '#3a1f20', 5)}${tower(70, 380, 66, '#4a2626', 7)}${tower(258, 360, 68, '#4a2626', 9)}<path d="M166 620Q176 500 168 420Q160 330 184 176H214Q236 330 226 420Q218 500 232 620Z" fill="#ff5a2a" ${S5}/><path class="lava" d="M186 620Q192 500 186 420Q182 330 194 176H203Q214 330 208 420Q204 500 212 620Z" fill="#ffc35a"/><g transform="translate(196,268)"><path d="M-92-60H92V-34H-92Z" fill="#8a4a40" ${S5}/><path d="M-12-34H12V14H-12Z" fill="#8a92a6" ${S5}/><path d="M-60 14H60V52H-60Z" fill="#9c3328" ${S5}/>${text(0, 41, 'STAMPED', 19, '#ffd84a')}</g>`;
  },
  choir: () => {
    const spire = (x: number, y: number, w: number, h: number, c: string, hi: string, r = 0) => crystal(x, y, w, h, c, hi, r);
    const monk = (x: number, y: number) => `<g transform="translate(${x},${y})"><path d="M-13 0Q-13-20-9-26Q-9-40 0-41Q9-40 9-26Q13-20 13 0Z" fill="#c88aff" ${S3}/><ellipse cy="-28" rx="5.500" ry="7" fill="#1a1b3a"/></g>`;
    return `${glow(C, 370, 270, 'violet')}${spire(48, 610, 92, 390, '#4a4a98', '#8ab4ff', -5)}${spire(350, 610, 96, 420, '#4a4a98', '#8ab4ff', 5)}${spire(120, 606, 66, 290, '#6355b5', '#c0b2ff', -3)}${spire(282, 606, 70, 300, '#6355b5', '#c0b2ff', 3)}${spire(196, 604, 104, 430, '#8f7fe0', '#efe4ff')}${[86, 128, 170].map((r, i) => `<path class="wave w${i}" d="M${C - r} ${330 - i * 14}A${r} ${r} 0 0 1 ${C + r} ${330 - i * 14}" fill="none" stroke="#e9dcff" stroke-width="5" stroke-linecap="round" opacity="${0.7 - i * 0.2}"/>`).join('')}${[74, 106, 138, 254, 286, 318].map((x, i) => monk(x, 592 + (i % 2) * 5)).join('')}`;
  },
  core: () => {
    const roots = 'M196 330Q90 300 40 160M196 330Q300 290 352 150M196 340Q80 380-10 340M196 340Q310 390 403 350M196 350Q130 460 60 600M196 350Q260 470 336 600M196 330Q180 200 150 80M196 330Q220 190 250 70';
    return `${glow(C, 335, 280, 'red', 0.7)}${glow(C, 335, 210, 'white', 0.6)}${line(roots, '#7a4a58', 17)}<path d="${roots}" fill="none" stroke="#ff6ad5" stroke-width="4" stroke-linecap="round" class="lava"/><circle cx="196" cy="335" r="84" fill="#5c3a48" ${S5}/><circle cx="196" cy="335" r="60" fill="#2a1a20" ${S5}/>${glow(C, 335, 70, 'white')}<g transform="translate(196,368)"><circle cy="0" r="9" fill="#fff"/>${[22, 40, 58].map((q, i) => `<path class="wave w${i}" d="M${-q * 0.78} ${-q * 0.62}A${q} ${q} 0 0 1 ${q * 0.78} ${-q * 0.62}" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/>`).join('')}</g>`;
  },
};
const C = 196;

export const regionSVG = (st: StratumDef) => `<svg viewBox="0 0 393 852" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${DEFS}${rocks(393, 852, 61, st.pal)}${VIEW[st.id]()}${ledge(st.pal.floorHi)}${you(C, 590)}</svg>`;
