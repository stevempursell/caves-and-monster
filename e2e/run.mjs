// End-to-end test: drives the real UI with taps on emulated iPhones, through whole descents,
// and checks save/resume across a reload.
//
//   node e2e/run.mjs            # needs `npm run build` first; serves dist/ with vite preview
//   node e2e/run.mjs --shots    # also writes a screenshot of each new screen to e2e/out/
//   node e2e/run.mjs --device=iphoneSE3   # one device only (iphone15pro | iphoneSE3)
//
// Cave decisions come from the heuristic player in src/core/bot.ts (one action at a time); every
// action is then performed by tapping the card, the cell or the button a person would tap.
// Run 1 ("honest"): plays the first-run tutorial descent until it ends (usually a loss).
// Run 2 ("assisted"): same player, but HP is topped up at the start of every cave so the run reaches
//   every screen type, the Core and the ending. That tests UI flow, not balance (see `npm run sim`).
// Exits non-zero on any page error, console error, stuck screen, or failed resume.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const SHOTS = process.argv.includes('--shots');
const out = 'e2e/out';
if (SHOTS) mkdirSync(out, { recursive: true });
const PORT = 4175 + (process.argv.find((a) => a.startsWith('--device='))?.includes('SE') ? 1 : 0);
const server = spawn('node_modules/.bin/vite', ['preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { stdio: 'ignore' });
for (let k = 0; k < 40; k++) {
  await new Promise((r) => setTimeout(r, 250));
  if (await fetch(`http://localhost:${PORT}/`).then((r) => r.ok, () => false)) break;
}

const failures = [];
const fail = (m) => { failures.push(m); console.log('  FAIL', m); };
const browser = await chromium.launch();

const ALL_DEVICES = [
  ['iphone15pro', { ...devices['iPhone 15 Pro'] }],
  ['iphoneSE3', { ...devices['iPhone SE'], viewport: { width: 375, height: 667 }, screen: { width: 375, height: 667 } }],
];

const phase = (page) => page.evaluate(() => (window.__app.run ? window.__app.run.phase : 'none:' + (window.__app.screen?.constructor?.name ?? '')));
/** Nothing is playing out, or a card is up that only a tap will move. */
const idle = (page) => page.waitForFunction(() => !window.__app.screen?.busy || document.querySelector('.veil:not(.out)'), null, { timeout: 15000 });

const only = process.argv.find((a) => a.startsWith('--device='))?.split('=')[1];
const SEEDS = (process.argv.find((a) => a.startsWith('--seeds='))?.split('=')[1] ?? '').split(',').filter(Boolean).map(Number);
/** Force the seed of the next run started from the UI (for reproducing a failure). */
const forceSeed = (page, seed) => page.evaluate((seed) => {
  const app = window.__app;
  const orig = app.__origStart ?? (app.__origStart = app.startRun.bind(app));
  app.startRun = (o) => orig(seed == null ? o : { ...o, seed });
}, seed ?? null);
const dump = (page) => page.evaluate(() => {
  const r = window.__app.run, c = r?.cave;
  if (!c) return { phase: r?.phase };
  return { seed: r.seed, depth: r.depth, phase: r.phase, cave: c.phase, turn: c.turn, hp: c.hp, light: c.light, energy: c.energy, steps: c.steps,
    pos: c.pos, hand: c.hand.map((k) => k.id), mobs: c.mobs.filter((m) => m.hp > 0).map((m) => `${m.id}@${m.cell}:${m.hp}${m.awake ? '' : 'z'}`),
    busy: window.__app.screen?.busy, modal: !!document.querySelector('.modal-back.in'), selected: window.__app.screen?.selected };
});
const DEVICES = ALL_DEVICES.filter(([n]) => !only || n === only);

async function tapCell(page, cell) {
  const [x, y] = await page.evaluate((c) => window.__app.screen.board.clientCenter(c), cell);
  await page.mouse.click(x, y);
}

async function dismissOverlays(page) {
  // the 'data packet recovered' note floats over the cave until the next tap and takes taps meant for the cells under it
  await page.evaluate(() => document.querySelectorAll('.lore-pop').forEach((e) => e.remove()));
  for (let k = 0; k < 6; k++) {
    // the card that names a cave, or the one that sums it up
    const card = page.locator('.veil:not(.out)');
    if (await card.count()) { await card.first().click({ timeout: 800 }).catch(() => {}); await page.waitForTimeout(150); continue; }
    const hint = page.locator('.tut .btn');
    if (await hint.count()) { await hint.first().click({ timeout: 800 }).catch(() => {}); await page.waitForTimeout(120); continue; }
    const modalBtn = page.locator('.modal-back.in .modal .btn');
    if (await modalBtn.count()) { await modalBtn.last().click({ timeout: 800 }).catch(() => {}); await page.waitForTimeout(250); continue; }
    break;
  }
}

let news = 0;
const pendingNews = (page) => page.evaluate(() => window.__app.profile.news.length);
/** Back on the title: what the run unlocked must be shown once, and closing it must leave the title usable. */
async function closeNews(page, name, unlocked) {
  await page.waitForTimeout(400);
  const nice = page.locator('.modal-back.in .news .btn.primary');
  const shown = await nice.count();
  if (unlocked && !shown) fail(`${name}: ${unlocked} unlocks but no pop-up on the title`);
  if (shown) { news++; await nice.click(); await page.waitForTimeout(350); }
  if (await page.evaluate(() => window.__app.profile.news.length)) fail(`${name}: unlocks still pending after the pop-up`);
}

let lessons = 0;
async function closeLesson(page) {
  const b = page.locator('.modal-back.in .lesson .btn');
  if (await b.count()) { await b.first().click(); lessons++; await page.waitForTimeout(300); }
}

let totalWalks = 0, arrived = 0;
/** Play the current cave to its end through the UI. Returns the number of actions taken. */
async function playCave(page, assisted, shot) {
  if (assisted) await page.evaluate(() => { const r = window.__app.run; r.cave.hp = r.cave.maxHp = 900; window.__app.screen.shownHp = 900; window.__app.screen.renderAll(); });
  let actions = 0, shotMid = false, stuck = 0, lastSig = '', walks = 0;
  for (let guard = 0; guard < 700; guard++) {
    if ((await phase(page)) !== 'cave') break;
    await idle(page);
    await dismissOverlays(page);
    const st = await page.evaluate(() => {
      const run = window.__app.run;
      if (!run || run.phase !== 'cave' || !run.cave || run.cave.phase !== 'play') return null;
      const c = run.cave;
      const sig = JSON.stringify([c.turn, c.hp, c.light, c.energy, c.steps, c.pos, c.block, c.hand.map((k) => k.uid), c.mobs.map((m) => [m.cell, m.hp, m.awake]), run.quartz, c.relays, c.things?.length]);
      return { act: window.__bot.nextAction(run), sig, turn: c.turn, awake: c.mobs.filter((m) => m.awake).length };
    });
    if (!st) { await page.waitForTimeout(200); continue; }
    if (!shotMid && st.awake > 0 && st.turn >= 2) { shotMid = true; await shot('cave-fight'); }
    const a = st.act;
    if (!a) { fail('bot returned no action'); break; }
    if (st.sig === lastSig) {
      if (++stuck >= 3) {
        fail(`action did not register: ${JSON.stringify(a)} state ${JSON.stringify(await dump(page))}`);
        await shot('STUCK');
        return -1;
      }
    } else stuck = 0;
    lastSig = st.sig;
    actions++;
    if (a.kind === 'tap') await tapCell(page, a.cell);
    else if (a.kind === 'play') {
      const card = page.locator('.hand .hcard').nth(a.i);
      await card.click();
      if (a.target >= 0) await tapCell(page, a.target);
      else await card.click(); // second tap plays a card that needs no target
      const sure = page.locator('.modal-back.in .btn.danger'); // playing it here would be fatal
      await page.waitForTimeout(80);
      if (await sure.count()) await sure.first().click();
    } else if (a.kind === 'end') {
      // on a quiet turn, sometimes walk on to a far cell instead: one tap has to end turns and arrive (or be interrupted)
      const far = walks < 2 ? await page.evaluate(() => { const t = [...window.__app.screen.board.travel]; return t.length ? { cell: t[t.length - 1][0], turns: t[t.length - 1][1], turn: window.__app.run.cave.turn, light: window.__app.run.cave.light, hp: window.__app.run.cave.hp } : null; }) : null;
      if (far) {
        walks++; totalWalks++;
        // judge the walk alone: with nothing left to do on arrival, auto end turn would end one more, which may cost HP
        await page.evaluate(() => { window.__app.profile.settings.autoEnd = false; });
        await tapCell(page, far.cell);
        await page.waitForTimeout(40);
        await page.waitForFunction(() => !window.__app.screen?.busy && !window.__app.screen?.walking, null, { timeout: 20000 }).catch(() => fail('walk did not finish'));
        const now = await page.evaluate(() => { const c = window.__app.run.cave; return { pos: c.pos, turn: c.turn, light: c.light, hp: c.hp, awake: c.mobs.some((m) => m.awake) }; });
        await page.evaluate(() => { window.__app.profile.settings.autoEnd = true; });
        if (now.pos === far.cell) arrived++;
        if (now.turn === far.turn) fail(`walk to ${far.cell} did not end a turn: ${JSON.stringify(far)} -> ${JSON.stringify(now)}`);
        if (now.hp < far.hp) fail(`walk cost HP: ${JSON.stringify(far)} -> ${JSON.stringify(now)}`);
        if (now.pos === far.cell && now.turn - far.turn > far.turns) fail(`walk took longer than shown: ${JSON.stringify(far)} -> ${JSON.stringify(now)}`);
        continue;
      }
      await page.locator('.controls .end').click();
      const sure = page.locator('.modal-back.in .btn.danger');
      await page.waitForTimeout(80);
      if (await sure.count()) await sure.first().click();
    } else if (a.kind === 'descend') await page.locator('.controls .descend').click();
    await page.waitForTimeout(40);
    // the action must have registered: either the screen went busy/finished or state changed
    await idle(page).catch(() => fail('cave screen stayed busy'));
  }
  return actions;
}

let fusedCount = 0;
async function playRun(page, tag, assisted, shot) {
  const seen = new Set();
  let caves = 0;
  for (let guard = 0; guard < 300; guard++) {
    await page.waitForTimeout(120);
    const p = await phase(page);
    if (!seen.has(p)) { seen.add(p); await page.waitForTimeout(500); await shot(`${tag}-${p}`); }
    await closeLesson(page);
    if (p === 'route') {
      if (await page.locator('.region').count()) {
        const st = await page.evaluate(() => window.__app.run.stratum);
        await shot(`${tag}-region-${st}`);
        await page.locator('.region .btn').click();
        await page.waitForSelector('.options .opt', { timeout: 3000 });
        if (await page.locator('.region').count()) fail(`${tag}: the region title came back`);
      }
      const warden = await page.locator('.door.boss').count();
      if (warden && !seen.has('warden')) { seen.add('warden'); await shot(`${tag}-warden`); }
      // prefer stops we have not seen yet, to cover every screen
      const kinds = await page.evaluate(() => window.__app.run.options.map((o) => o.kind));
      let i = kinds.findIndex((k) => (k === 'bazaar' && !seen.has('shop')) || (k !== 'cave' && k !== 'bazaar' && !seen.has(k)));
      if (i < 0) i = 0;
      await page.locator('.options .opt').nth(i).click();
    } else if (p === 'cave') {
      caves++;
      const n = await playCave(page, assisted, shot);
      if (n === 0) fail(`${tag}: cave ${caves} took no actions`);
      if (n < 0) return { caves, seen: [...seen], end: 'stuck' };
      const done = await page.waitForFunction(() => window.__app.run && window.__app.run.phase !== 'cave', null, { timeout: 15000 }).then(() => true, () => false);
      if (!done) { fail(`${tag}: cave ${caves} did not finish: ${JSON.stringify(await dump(page))}`); await shot('NOT-FINISHED'); return { caves, seen: [...seen], end: 'stuck' }; }
    } else if (p === 'reward') {
      await page.waitForSelector('.choices .card, .choices .btn.primary', { timeout: 8000 });
      await closeLesson(page);
      const card = page.locator('.choices .card');
      if (await card.count()) {
        await card.first().click();
        await page.waitForTimeout(200);
        const replace = page.locator('.modal-back.in .card');
        if (await replace.count()) await replace.first().click();
      }
      await page.locator('.choices .btn.primary').click();
    } else if (p === 'shop') {
      const fits = () => page.evaluate(() => { const q = document.querySelector('.page.shop'); return q.scrollHeight - q.clientHeight; });
      const over = await fits();
      if (over > 0) fail(`the Bazaar scrolls by ${over}`);
      const buy = page.locator('.shelf .on-shelf:not(.sold):not(.poor)');
      if (await buy.count()) {
        const had = await page.evaluate(() => window.__app.run.quartz);
        await buy.first().click();
        await page.waitForTimeout(120);
        if ((await page.evaluate(() => window.__app.run.quartz)) !== had) fail('looking at something in the Bazaar bought it');
        const go = page.locator('.looking .btn.buy:not([disabled])');
        if (await go.count()) await go.click();
        await page.waitForTimeout(200);
        const replace = page.locator('.modal-back.in .card');
        if (await replace.count()) await replace.first().click();
      }
      const fuse = page.locator('.services .btn.fuse:not([disabled])');
      if (await fuse.count()) {
        const n = await page.evaluate(() => window.__app.run.kit.length);
        await fuse.click();
        await page.locator('.modal-back.in .fuse-go').first().click();
        await page.waitForTimeout(300);
        if (!fusedCount++) await shot(`${tag}-fused`);
        await page.locator('.modal-back.in .fused-now .btn').click();
        await page.waitForTimeout(250);
        if ((await page.evaluate(() => window.__app.run.kit.length)) !== n - 1) fail('fusing did not turn two cards into one');
      }
      for (const svc of ['meal', 'upgrade', 'remove']) {
        const b = page.locator(`.services .btn.${svc}:not([disabled])`);
        if (await b.count()) {
          await b.click();
          await page.waitForTimeout(250);
          const pick = page.locator('.modal-back.in .card:not(.disabled)');
          if (await pick.count()) await pick.first().click();
          await page.waitForTimeout(200);
        }
      }
      await shot(`${tag}-shop-after`);
      await page.locator('.shop > .btn.primary').click();
    } else if (p === 'event') {
      const choice = page.locator('.event-actions .btn.choice:not([disabled])');
      if (await choice.count()) { await choice.first().click(); await page.waitForTimeout(200); }
      if (!(await page.locator('.says.answer p').count())) fail(`${tag}: an encounter gave no answer`);
      await page.locator('.event-actions .btn.primary').click();
    } else if (p === 'spring') {
      const choice = page.locator('.event-actions .btn.choice:not([disabled])');
      if (await choice.count()) {
        await choice.first().click();
        await page.waitForTimeout(250);
        const pick = page.locator('.modal-back.in .card:not(.disabled)');
        if (await pick.count()) await pick.first().click();
        await page.waitForTimeout(200);
      }
      const cont = page.locator('.spring .btn.primary, .spring .btn.ghost');
      await cont.first().click();
    } else if (p === 'over' || p === 'victory') {
      return { end: p, caves, seen: [...seen] };
    } else if (p.startsWith('none')) {
      fail(`${tag}: lost the run (${p})`);
      return { end: p, caves, seen: [...seen] };
    }
  }
  fail(`${tag}: run did not end`);
  return { end: 'stuck', caves, seen: [...seen] };
}

for (const [name, dev] of DEVICES) {
  console.log(`== ${name}`);
  const ctx = await browser.newContext({ ...dev });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => fail(`${name}: pageerror ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && m.text().includes('draw failed'))) fail(`${name}: console ${m.text()}`); });
  let n = 0;
  const shot = async (label) => { if (SHOTS) await page.screenshot({ path: `${out}/${name}-${String(++n).padStart(2, '0')}-${label}.png` }); };

  await page.goto(`http://localhost:${PORT}/?e2e=1`);
  await page.waitForFunction(() => window.__app && window.__bot && window.__app.screen);
  // "Fast turns" is a player-facing setting; the test uses it so two full descents fit in a few minutes
  await page.evaluate(() => { window.__app.profile.settings.fast = true; window.__app.saveProfile(); });
  await page.waitForTimeout(600);
  await shot('title');

  // ---- first launch: intro, setup, tutorial descent
  await page.locator('.menu .btn', { hasText: 'New Descent' }).click();
  await page.waitForSelector('.intro');
  await page.waitForTimeout(2500);
  await shot('intro');
  await page.locator('.skip').click();
  await page.waitForSelector('.setup');
  await page.waitForTimeout(400);
  await shot('setup');
  await forceSeed(page, SEEDS[0]);
  await page.locator('.setup > .btn.big').click();
  await page.waitForFunction(() => window.__app.run);
  console.log('  seed 1:', await page.evaluate(() => window.__app.run.seed));
  await page.waitForSelector('.region');
  await shot('region');
  await page.locator('.region .btn').click();
  await page.locator('.options .opt').first().click();
  await page.waitForSelector('.cave-screen');
  await page.waitForTimeout(3000);
  if (!(await page.locator('.veil .cave-intro').count())) fail(`${name}: the card that names the cave left before it was tapped`);
  await page.locator('.veil').click();
  await page.waitForTimeout(500);
  await shot('cave-tutorial');
  if (!(await page.locator('.tut').count())) fail(`${name}: no tutorial hint on the first cave`);

  // save/resume mid-cave: take two actions, reload, state must match
  await dismissOverlays(page);
  for (let k = 0; k < 2; k++) {
    const a = await page.evaluate(() => window.__bot.nextAction(window.__app.run));
    if (a?.kind === 'tap') await tapCell(page, a.cell);
    await page.waitForTimeout(60);
    await idle(page);
    await dismissOverlays(page);
  }
  const snap = () => page.evaluate(() => { const c = window.__app.run.cave; return JSON.stringify([c.pos, c.steps, c.energy, c.light, c.hp, c.hand.map((x) => x.uid), window.__app.run.rng]); });
  const before = await snap();
  await page.evaluate(() => window.__app.flushSave());
  await page.reload();
  await page.waitForFunction(() => window.__app && window.__bot && window.__app.screen);
  await page.waitForTimeout(400);
  const cont = page.locator('.menu .btn', { hasText: 'Continue' });
  if (!(await cont.count())) fail(`${name}: no Continue after reload`);
  else {
    await cont.click();
    await page.waitForSelector('.cave-screen');
    await page.waitForTimeout(500);
    if ((await snap()) !== before) fail(`${name}: cave state changed across reload`);
  }

  const r1 = await playRun(page, 'honest', false, shot);
  console.log(`  honest run: ${r1.end} after ${r1.caves} caves; screens ${r1.seen.join(',')}`);
  await page.waitForTimeout(700);
  await shot(`end-${r1.end}`);

  // ---- second run, assisted, should reach the ending
  const new1 = await pendingNews(page);
  if (r1.end === 'victory') await page.locator('.victory .btn.ghost').click();
  else await page.locator('.over .btn.ghost').click();
  await page.waitForSelector('.title');
  await closeNews(page, name, new1);
  await page.locator('.menu .btn', { hasText: 'New Descent' }).click();
  await page.waitForSelector('.setup');
  await forceSeed(page, SEEDS[1]);
  await page.locator('.setup > .btn.big').click();
  await page.waitForFunction(() => window.__app.run);
  console.log('  seed 2:', await page.evaluate(() => window.__app.run.seed));
  const r2 = await playRun(page, 'assisted', true, shot);
  console.log(`  assisted run: ${r2.end} after ${r2.caves} caves; screens ${r2.seen.join(',')}`);
  await page.waitForTimeout(900);
  await shot(`end-${r2.end}`);
  if (r2.end !== 'victory') fail(`${name}: assisted run ended in ${r2.end}`);
  for (const need of ['route', 'cave', 'reward', 'shop']) if (!r2.seen.includes(need) && !r1.seen.includes(need)) fail(`${name}: never saw the ${need} screen`);

  // ---- menus
  const new2 = await pendingNews(page);
  await page.locator('.victory .btn.ghost, .over .btn.ghost').first().click();
  await page.waitForSelector('.title');
  await closeNews(page, name, new2);
  await shot('title-after');
  if (!(await page.locator('.menu .new-dot').count())) fail(`${name}: no dot on the Archive button after a run with new entries`);
  await page.locator('.menu .btn', { hasText: 'Archive' }).click();
  await page.waitForSelector('.archive');
  for (const t of ['Creatures', 'Cards', 'Apps', 'Records']) {
    await page.locator('.tabs .tab', { hasText: t }).click();
    await page.waitForTimeout(250);
    if (t === 'Cards' || t === 'Apps') {
      const cards = page.locator('.archive .card:not(.back)');
      if (await cards.count() < 20) fail(`${name}: the ${t} tab shows too few cards`);
      await cards.first().click();
      if (!(await page.locator('.modal-back.in .big-card .card').count())) await page.waitForTimeout(400);
      if (!(await page.locator('.modal-back.in .big-card .card').count())) fail(`${name}: tapping a card in ${t} did not open it`);
      await page.locator('.modal-back.in .btn').last().click();
      await page.waitForTimeout(300);
    }
    await shot(`archive-${t.toLowerCase()}`);
  }
  await page.locator('.hud .btn').click();
  await page.locator('.menu .btn', { hasText: 'Settings' }).click();
  await page.waitForSelector('.settings');
  await shot('settings');
  const prof = await page.evaluate(() => { const p = window.__app.profile; return { runs: p.runs, wins: p.wins, tut: p.tutorialDone, guide: p.guide.length, lore: p.lore.length }; });
  console.log('  profile', JSON.stringify(prof));
  if (prof.runs !== 2 || prof.wins !== [r1, r2].filter((r) => r.end === 'victory').length || !prof.tut) fail(`${name}: profile not updated ${JSON.stringify(prof)}`);
  await ctx.close();
}

console.log(`  lessons shown: ${lessons}, unlock pop-ups: ${news}`);
if (!news) fail('the unlock pop-up never appeared');
if (lessons !== 2 * DEVICES.length) fail(`expected two lessons per player, saw ${lessons}`);
console.log(`  fused at the bazaar: ${fusedCount}`);
if (!fusedCount) fail('no fusion was ever made');
console.log(`  long walks: ${totalWalks}, arrived ${arrived} (the rest were interrupted)`);
await browser.close();
server.kill();
if (failures.length) {
  console.log(`\nE2E FAILED (${failures.length})`);
  for (const f of failures) console.log(' -', f);
  process.exit(1);
}
console.log('\nE2E OK');
