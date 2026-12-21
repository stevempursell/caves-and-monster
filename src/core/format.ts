const UNITS = ['KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];

/** Format a score expressed in KB into a human data size: 512 KB, 1.24 MB, 3.9 TB ... */
export function fmtData(kb: number): string {
  if (!isFinite(kb)) return '∞';
  let v = Math.max(0, kb);
  let u = 0;
  while (v >= 1024 && u < UNITS.length - 1) {
    v /= 1024;
    u++;
  }
  if (u === 0) return `${Math.floor(v)} KB`;
  const digits = v >= 100 ? 0 : v >= 10 ? 1 : 2;
  return `${v.toFixed(digits)} ${UNITS[u]}`;
}

export function fmtMult(m: number): string {
  if (m >= 100) return `×${Math.round(m)}`;
  if (m >= 10) return `×${m.toFixed(1)}`;
  return `×${(Math.round(m * 100) / 100).toString()}`;
}
