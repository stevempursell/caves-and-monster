// Shared pieces for the drawn scenes (doors, encounters, region titles). Everything is SVG text, so it stays sharp at
// any size and costs nothing to load.
import type { Palette } from '../core/content/strata';

export const INK = '#0a0710';
export const S5 = `stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`;
export const S3 = `stroke="${INK}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"`;

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** A small repeatable random source, so that a scene looks the same every time it is drawn. */
export const seeded = (n: number) => () => ((n = (n * 16807) % 2147483647) / 2147483647);

export const text = (x: number, y: number, t: string, size: number, fill: string, font: 'Bungee' | 'Rubik' | 'Space Mono' = 'Bungee', more = '') =>
  `<text x="${x}" y="${y}" text-anchor="middle" font-family="${font}" font-size="${size}" fill="${fill}" ${more}>${esc(t)}</text>`;

export const DEFS = `<defs>
<radialGradient id="g-lamp"><stop offset="0" stop-color="#ffc35a" stop-opacity=".6"/><stop offset=".45" stop-color="#ff8a3d" stop-opacity=".2"/><stop offset="1" stop-color="#ff8a3d" stop-opacity="0"/></radialGradient>
<radialGradient id="g-cyan"><stop offset="0" stop-color="#3df5ff" stop-opacity=".6"/><stop offset="1" stop-color="#3df5ff" stop-opacity="0"/></radialGradient>
<radialGradient id="g-red"><stop offset="0" stop-color="#ff4a3a" stop-opacity=".6"/><stop offset="1" stop-color="#ff4a3a" stop-opacity="0"/></radialGradient>
<radialGradient id="g-green"><stop offset="0" stop-color="#b6ff5c" stop-opacity=".5"/><stop offset="1" stop-color="#b6ff5c" stop-opacity="0"/></radialGradient>
<radialGradient id="g-violet"><stop offset="0" stop-color="#c88aff" stop-opacity=".55"/><stop offset="1" stop-color="#c88aff" stop-opacity="0"/></radialGradient>
<radialGradient id="g-white"><stop offset="0" stop-color="#ffffff" stop-opacity=".6"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
<filter id="g-blur" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="7"/></filter>
</defs>`;

export type Glow = 'lamp' | 'cyan' | 'red' | 'green' | 'violet' | 'white';
export const glow = (x: number, y: number, r: number, c: Glow = 'lamp', o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#g-${c})" opacity="${o}"/>`;

/** A wall of overlapping rock. */
export function rocks(w: number, h: number, seed: number, pal: Palette): string {
  const r = seeded(seed);
  let o = `<rect width="${w}" height="${h}" fill="${pal.bg2}"/>`;
  const n = Math.round((w * h) / 2800);
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = r() * h, a = 34 + r() * 54, b = 24 + r() * 34;
    const p: string[] = [];
    for (let k = 0; k < 7; k++) {
      const t = (k / 7) * Math.PI * 2;
      p.push(`${(x + Math.cos(t) * a * (0.78 + r() * 0.3)).toFixed(0)},${(y + Math.sin(t) * b * (0.78 + r() * 0.3)).toFixed(0)}`);
    }
    o += `<polygon points="${p.join(' ')}" fill="${r() < 0.35 ? pal.rockHi : pal.rock}" stroke="${pal.bg}" stroke-width="5" stroke-linejoin="round"/>`;
  }
  return o;
}

export const mushroom = (x: number, y: number, k: number, cap = '#ff8f7a', stem = '#d9d2c3') =>
  `<g transform="translate(${x},${y}) scale(${k})"><path d="M-7 0L-5-24H5L7 0Z" fill="${stem}" ${S3}/><path d="M-24-20Q0-56 24-20Z" fill="${cap}" ${S3}/><circle cx="-7" cy="-30" r="3.5" fill="#fff" opacity=".6"/><circle cx="8" cy="-27" r="2.5" fill="#fff" opacity=".6"/></g>`;

export const crystal = (x: number, y: number, w: number, h: number, c: string, hi: string, rot = 0) =>
  `<g transform="translate(${x},${y}) rotate(${rot})"><path d="M${-w / 2} 0L${-w / 2} ${-h * 0.72}L0 ${-h}L${w / 2} ${-h * 0.72}L${w / 2} 0Z" fill="${c}" ${S3}/><path d="M${-w / 2 + 3} -4V${-h * 0.7}L0 ${-h + 7}L${-w * 0.08} ${-h * 0.62}V-4Z" fill="${hi}" opacity=".75"/></g>`;
