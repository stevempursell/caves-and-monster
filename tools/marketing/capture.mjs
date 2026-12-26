// Captures raw marketing material from the real game: App Store sized screenshots and a gameplay clip.
// The heuristic player (src/core/bot.ts) plays through the real UI; nothing is staged or edited.
//
//   npm run build
//   node tools/marketing/capture.mjs --seed=7              # screenshots into marketing/raw/ (1320x2868)
//   node tools/marketing/capture.mjs --seed=7 --video=40   # a clip instead: ~40 s of play at normal speed
//     --from=4   rush to the 4th cave before filming; the times each scene starts are printed for cutting
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const SEED = Number(arg('seed', '7'));
const VIDEO = Number(arg('video', '0'));
const FROM = Number(arg('from', '1'));
const SLOW = 3; // a clip is filmed with the game's clock slowed this much, then played back at true speed, so it is smooth
const EXPLORER = arg('explorer', '');
const out = arg('out', 'marketing/raw');
mkdirSync(out, { recursive: true });
const PORT = Number(arg('port', '4190'));
const server = spawn('node_modules/.bin/vite', ['preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { stdio: 'ignore' });
for (let k = 0; k < 40; k++) {
  await new Promise((r) => setTimeout(r, 250));
  if (await fetch(`http://localhost:${PORT}/`).then((r) => r.ok, () => false)) break;
}

// iPhone 6.9" class: 440x956 points at 3x = 1320x2868, the largest size App Store Connect asks for
const viewport = { width: 440, height: 956 };
const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport, screen: viewport, deviceScaleFactor: VIDEO ? 2 : 3, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
});
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));

// A slowable clock for the page's timers and frames. CSS animations are slowed separately, by setSlow().
if (VIDEO) await page.addInitScript(() => {
  const real = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window);
  const later = window.setTimeout.bind(window), every = window.setInterval.bind(window);
  let rate = 1, r0 = real(), v0 = r0;
  const now = () => v0 + (real() - r0) / rate;
  performance.now = now;
  window.requestAnimationFrame = (cb) => raf(() => cb(now()));
  window.setTimeout = (f, ms = 0, ...a) => later(f, ms * rate, ...a);
  window.setInterval = (f, ms = 0, ...a) => every(f, ms * rate, ...a);
  window.__slow = (n) => { v0 = now(); r0 = real(); rate = n; };
});
async function setSlow(n) {
  await page.evaluate((k) => window.__slow(k), n);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / n });
}
const rest = page.waitForTimeout.bind(page);
page.waitForTimeout = (ms) => rest(recording ? ms * SLOW : ms);
const clock = () => (Date.now() - t0) / 1000 / SLOW; // seconds into the clip

let recording = false, recorder = null, t0 = 0;
const marks = [];
const counts = {};
const shot = async (label, cap = 4) => {
  if (VIDEO) return;
  // notes that float over the board for a few seconds would hide it
  if (await page.locator('#toast.show, .lore-pop').count()) return;
  counts[label] = (counts[label] ?? 0) + 1;
  if (counts[label] > cap) return;
  await page.screenshot({ path: `${out}/s${SEED}-${label}-${counts[label]}.png` });
};
const phase = () => page.evaluate(() => (window.__app.run ? window.__app.run.phase : 'none'));
const idle = () => page.waitForFunction(() => !window.__app.screen?.busy, null, { timeout: 20000 });
const tapCell = async (cell) => {
  const [x, y] = await page.evaluate((c) => window.__app.screen.board.clientCenter(c), cell);
  await page.mouse.click(x, y);
};
const pause = (ms) => page.waitForTimeout(recording ? ms : Math.min(ms, 120));

await page.goto(`http://localhost:${PORT}/?e2e=1`);
await page.waitForFunction(() => window.__app && window.__bot && window.__app.screen);
await page.evaluate(() => {
  const p = window.__app.profile;
  p.introSeen = true; p.tutorialDone = true; p.tips = ['chain', 'fuse', 'ring']; p.settings.fast = true;
  window.__app.saveProfile();
});
await page.reload();
await page.waitForFunction(() => window.__app && window.__bot && window.__app.screen);
await page.waitForTimeout(1500);
await shot('title', 1);
const timeUp = () => recording && clock() > VIDEO;

// Playwright's own recorder works in CSS pixels (440 wide). For a sharp clip, grab 2x screenshots as fast
// as they come and let ffmpeg lay them on a constant-rate timeline using their real timestamps.
const frames = [];
const frameDir = `${out}/frames-s${SEED}`;
function startRecording() {
  rmSync(frameDir, { recursive: true, force: true });
  mkdirSync(frameDir, { recursive: true });
  recording = true;
  t0 = Date.now();
  recorder = (async () => {
    while (recording) {
      const t = Date.now();
      const buf = await page.screenshot({ type: 'jpeg', quality: 88 }).catch(() => null);
      if (!buf) break;
      const f = `f${String(frames.length).padStart(5, '0')}.jpg`;
      writeFileSync(`${frameDir}/${f}`, buf);
      frames.push([f, t]);
    }
  })();
}

await page.evaluate((seed) => { const a = window.__app; const o = a.startRun.bind(a); a.startRun = (opts) => o({ ...opts, seed }); }, SEED);
await page.locator('.menu .btn', { hasText: 'New Descent' }).click();
await page.waitForSelector('.setup');
if (EXPLORER) { const e = page.locator(`.tech[data-explorer="${EXPLORER}"]`); if (await e.count()) await e.click(); }
await pause(600);
await shot('setup', 1);
await page.locator('.setup > .btn.big').click();
await page.waitForFunction(() => window.__app.run);

async function overlays() {
  for (let k = 0; k < 6; k++) {
    const intro = page.locator('.cave-intro:not(.out)');
    if (await intro.count()) { await pause(900); await intro.first().click({ timeout: 800 }).catch(() => {}); await page.waitForTimeout(150); continue; }
    const modalBtn = page.locator('.modal-back.in .modal .btn');
    if (await modalBtn.count()) { await shot('packet', 3); await pause(1400); await modalBtn.last().click({ timeout: 800 }).catch(() => {}); await page.waitForTimeout(250); continue; }
    break;
  }
}

/** Fuse through the open Fuse sheet, with a still of the choice and of the result. */
async function fuse() {
  await page.waitForTimeout(400);
  await shot('fuse', 4);
  await pause(1500);
  await page.locator('.modal-back.in .fuse-go').first().click();
  await page.waitForTimeout(1200);
  await shot('fused', 4);
  await pause(1200);
  await page.locator('.modal-back.in .fused-now .btn').click();
  await page.waitForTimeout(300);
}

async function playCave() {
  let lastTurn = -1;
  for (let guard = 0; guard < 700 && !timeUp(); guard++) {
    if ((await phase()) !== 'cave') return;
    await idle();
    await overlays();
    const st = await page.evaluate(() => {
      const run = window.__app.run;
      if (!run || run.phase !== 'cave' || !run.cave || run.cave.phase !== 'play') return null;
      const c = run.cave;
      const awake = c.mobs.filter((m) => m.awake && m.hp > 0);
      return {
        act: window.__bot.nextAction(run), turn: c.turn, awake: awake.length, boss: c.boss ?? '', bossUp: awake.some((m) => m.id === c.boss),
        lit: c.relays.filter((r) => r.on).length, hp: c.hp, maxHp: c.maxHp, light: c.light, depth: run.caveIndex,
        near: awake.filter((m) => Math.abs((m.cell % c.w) - (c.pos % c.w)) + Math.abs(Math.floor(m.cell / c.w) - Math.floor(c.pos / c.w)) <= 3).length,
      };
    });
    if (!st) { await page.waitForTimeout(200); continue; }
    const a = st.act;
    if (!a) return;
    const fresh = st.turn !== lastTurn;
    lastTurn = st.turn;
    // moments worth a screenshot, taken at the start of a turn with a full hand
    if (fresh && st.hp > st.maxHp * 0.4) {
      if (st.bossUp) await shot(`warden-${st.boss}`, 3);
      else if (st.near >= 2) await shot('fight', 8);
      else if (st.lit >= 2 && st.awake >= 1) await shot('signal', 5);
      else if (st.turn === 1) await shot('explore', 4);
    }
    if (a.kind === 'tap') { await pause(350); await tapCell(a.cell); }
    else if (a.kind === 'play') {
      const card = page.locator('.hand .hcard').nth(a.i);
      await pause(450);
      await card.click();
      if (a.target >= 0) {
        if (st.near >= (st.bossUp ? 1 : 2) && st.depth >= 2 && st.hp > st.maxHp * 0.4) await shot(st.bossUp ? 'aim-warden' : 'aim', 8);
        await pause(500);
        await tapCell(a.target);
      } else { await pause(250); await card.click(); }
    } else if (a.kind === 'end') {
      await pause(500);
      await page.locator('.controls .end').click();
      await page.waitForTimeout(80);
      const sure = page.locator('.modal-back.in .btn.danger');
      if (await sure.count()) await sure.first().click();
    } else if (a.kind === 'descend') { await pause(400); await page.locator('.controls .descend').click(); }
    await page.waitForTimeout(40);
    await idle().catch(() => {});
  }
}

let end = 'time';
for (let guard = 0; guard < 300 && !timeUp(); guard++) {
  await page.waitForTimeout(150);
  const p = await phase();
  if (VIDEO && !recording && p === 'route' && (await page.evaluate(() => window.__app.run.caveIndex)) >= FROM - 1) {
    await page.evaluate(() => { window.__app.profile.settings.fast = false; });
    await setSlow(SLOW);
    startRecording();
  }
  if (recording && marks.at(-1)?.[1] !== p) marks.push([clock().toFixed(1), p]);
  if (p === 'route') {
    if (await page.locator('.region').count()) {
      await page.waitForTimeout(700);
      await shot('region', 5);
      await pause(1200);
      await page.locator('.region .btn').click();
      await page.waitForSelector('.options .opt');
    }
    await pause(1200);
    await page.waitForTimeout(350);
    const kinds = await page.evaluate(() => window.__app.run.options.map((o) => o.kind));
    await shot(kinds.includes('boss') ? 'route-warden' : 'route', 3);
    // in a clip, one stop at the Bazaar and otherwise straight for caves; for stills, visit everything
    const bazaar = kinds.indexOf('bazaar');
    let i = recording && bazaar >= 0 && !marks.some((m) => m[1] === 'shop') ? bazaar : VIDEO ? kinds.findIndex((k) => k === 'cave' || k === 'boss') : kinds.findIndex((k) => k !== 'cave' && k !== 'boss' && !counts[k === 'bazaar' ? 'shop' : k === 'inter' ? 'event' : k]);
    if (i < 0) i = 0;
    await page.locator('.options .opt').nth(i).click();
    // the doors take a moment to slide open
    await page.waitForFunction(() => window.__app.run?.phase !== 'route', null, { timeout: 5000 });
  } else if (p === 'cave') {
    await page.waitForSelector('.cave-screen');
    await playCave();
    if (timeUp()) break;
    await page.waitForFunction(() => window.__app.run && window.__app.run.phase !== 'cave', null, { timeout: 15000 }).catch(() => {});
  } else if (p === 'reward') {
    await page.waitForSelector('.choices .card, .choices .btn.primary', { timeout: 8000 });
    await page.waitForTimeout(500);
    await shot((await page.locator('.choices .card.app').count()) ? 'reward-app' : 'reward', 4);
    await pause(1500);
    const card = page.locator('.choices .card');
    if (await card.count()) {
      // take a card that fuses with one already held, if there is one
      const pair = page.locator('.choices .card:has(.fuse-mark.held)');
      await ((await pair.count()) ? pair : card).first().click();
      await page.waitForTimeout(250);
      const replace = page.locator('.modal-back.in .card');
      if (await replace.count()) await replace.first().click();
    }
    await pause(700);
    await page.locator('.choices .btn.primary').click();
  } else if (p === 'shop') {
    await page.waitForTimeout(500);
    await shot('shop', 2);
    const melt = page.locator('.shop > .btn.fuse:not([disabled])');
    if (await melt.count()) { await melt.click(); await fuse(); }
    const buy = page.locator('.shop-grid .card:not(.sold):not(.poor)');
    if (await buy.count()) {
      await buy.first().click();
      await page.waitForTimeout(200);
      const replace = page.locator('.modal-back.in .card');
      if (await replace.count()) await replace.first().click();
    }
    const meal = page.locator('.services .btn.meal:not([disabled])');
    if (await meal.count()) await meal.click();
    await page.waitForTimeout(200);
    await page.locator('.shop > .btn.primary').click();
  } else if (p === 'event') {
    await page.waitForTimeout(500);
    await shot('event', 3);
    const choice = page.locator('.event-actions .btn.choice:not([disabled])');
    if (await choice.count()) { await choice.first().click(); await page.waitForTimeout(400); await shot('event-result', 2); }
    await page.locator('.event-actions .btn.primary').click();
  } else if (p === 'spring') {
    await page.waitForTimeout(500);
    await shot('spring', 1);
    const choice = page.locator('.event-actions .btn.choice:not([disabled])');
    const melt = choice.filter({ hasText: 'Fuse' });
    if (await melt.count()) { await melt.click(); await fuse(); }
    else if (await choice.count()) {
      await choice.first().click();
      await page.waitForTimeout(250);
      const pick = page.locator('.modal-back.in .card:not(.disabled)');
      if (await pick.count()) await pick.first().click();
      await page.waitForTimeout(200);
    }
    await page.locator('.spring .btn.primary, .spring .btn.ghost').first().click();
  } else if (p === 'over' || p === 'victory') { end = p; await page.waitForTimeout(900); await shot(p, 1); break; }
  else if (p === 'none') break;
}
const info = await page.evaluate(() => { const r = window.__app.run; return r ? { cave: r.caveIndex, hp: r.hp } : null; });
console.log(`seed ${SEED}: ${end}`, JSON.stringify(info), JSON.stringify(counts));

if (!VIDEO && (end === 'over' || end === 'victory')) {
  await page.locator('.victory .btn.ghost, .over .btn.ghost').first().click();
  await page.waitForSelector('.title');
  await page.waitForTimeout(400);
  const nice = page.locator('.modal-back.in .news .btn.primary');
  if (await nice.count()) { await nice.click(); await page.waitForTimeout(350); }
  await page.locator('.menu .btn', { hasText: 'Archive' }).click();
  await page.waitForSelector('.archive');
  await page.waitForTimeout(400);
  await shot('archive-packets', 1);
  for (const t of ['Creatures', 'Cards', 'Apps']) {
    await page.locator('.tabs .tab', { hasText: t }).click();
    await page.waitForTimeout(300);
    await shot(`archive-${t.toLowerCase()}`, 1);
  }
}
if (VIDEO) {
  recording = false;
  await recorder;
  const end = Date.now();
  const list = frames.map(([f, t], i) => `file '${f}'\nduration ${(((frames[i + 1]?.[1] ?? end) - t) / 1000 / SLOW).toFixed(4)}`).join('\n') + `\nfile '${frames.at(-1)[0]}'\n`;
  writeFileSync(`${frameDir}/list.txt`, list);
  console.log('scenes: ' + marks.map(([t, p]) => `${t}s ${p}`).join(', '));
  const mp4 = `${out}/clip-s${SEED}.mp4`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', `${frameDir}/list.txt`, '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-movflags', '+faststart', mp4]);
  rmSync(frameDir, { recursive: true, force: true });
  console.log(`video: ${mp4} from ${frames.length} frames over ${((end - frames[0][1]) / 1000 / SLOW).toFixed(1)} s`);
}
await ctx.close();
await browser.close();
server.kill();
