// End-to-end smoke test: drives the real UI (taps, not internal calls, wherever a person would tap)
// through whole runs on emulated iPhones, and checks save/resume across a reload.
//
//   node e2e/run.mjs            # needs `npm run build` first; serves dist/ with vite preview
//   node e2e/run.mjs --shots    # also writes a screenshot of each new screen to e2e/out/
//
// Run 1 ("honest"): plays with a simple greedy-ish policy until the run ends (usually a loss).
// Run 2 ("assisted"): same policy, but each job's demand is cut to 1 KB, so the run reaches
//   every screen type up to the Core and the victory screen. This tests UI flow, not balance;
//   balance is covered by `npm run sim`.
// Exits non-zero on any page error, console error, stuck screen, or failed resume.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const SHOTS = process.argv.includes('--shots');
const out = 'e2e/out';
if (SHOTS) mkdirSync(out, { recursive: true });
const PORT = 4175;
const server = spawn('node_modules/.bin/vite', ['preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));

const failures = [];
const fail = (m) => { failures.push(m); console.log('  FAIL', m); };
const browser = await chromium.launch();

const DEVICES = [
  ['iphone15pro', { ...devices['iPhone 15 Pro'] }],
  ['iphoneSE3', { ...devices['iPhone SE'], viewport: { width: 375, height: 667 }, screen: { width: 375, height: 667 } }],
];

async function tapCell(page, cell) {
  const [x, y] = await page.evaluate((c) => window.__app.screen.board.clientCenter(c), cell);
  await page.mouse.click(x, y);
}
const phase = (page) => page.evaluate(() => (window.__app.run ? window.__app.run.phase : 'none:' + (window.__app.screen?.constructor?.name ?? '')));

async function dismissOverlays(page) {
  // tutorial "Next", lore readers, any open modal
  for (let k = 0; k < 4; k++) {
    const next = page.locator('.tut .btn', { hasText: /Next|Got it|Done|Start/ });
    if (await next.count()) { await next.first().click().catch(() => {}); await page.waitForTimeout(150); continue; }
    const modalBtn = page.locator('.modal-back.in .modal .btn');
    if (await modalBtn.count()) { await modalBtn.last().click().catch(() => {}); await page.waitForTimeout(250); continue; }
    break;
  }
}

async function playJob(page, assisted) {
  if (assisted) await page.evaluate(() => { const j = window.__app.run.job; j.demand = 1; window.__app.screen.renderAll(); });
  for (let ping = 0; ping < 8; ping++) {
    await dismissOverlays(page);
    const jp = await page.evaluate(() => window.__app.run?.job?.phase);
    if (jp !== 'plan') break;
    for (let k = 0; k < 4; k++) {
      // choose a card and the valid target that is closest to the most unserved subscribers' side of the map:
      // a cheap heuristic, just enough to make progress through the UI
      const mv = await page.evaluate(() => {
        const s = window.__app.screen;
        const job = s.job;
        for (let i = 0; i < job.hand.length; i++) {
          s.tapCard(i);
          if (s.sel !== i) continue;
          const v = [...s.board.valid];
          s.deselect();
          if (v.length) return { i, cell: v[Math.floor(v.length * 0.6)] };
        }
        return null;
      });
      if (!mv) break;
      const card = page.locator('.hand .hcard').nth(mv.i);
      await card.click();
      await page.waitForTimeout(80);
      await tapCell(page, mv.cell); // first tap: preview
      await page.waitForTimeout(80);
      await tapCell(page, mv.cell); // second tap: place
      await page.waitForTimeout(150);
      await dismissOverlays(page);
    }
    await page.locator('.btn.ping').click();
    await page.waitForTimeout(400);
    await page.waitForFunction(() => !window.__app.screen?.busy, null, { timeout: 20000 }).catch(() => fail('ping animation never finished'));
    await page.waitForTimeout(200);
  }
  // result banner → reward screen
  await page.waitForFunction(() => window.__app.run?.phase !== 'job', null, { timeout: 15000 }).catch(() => {});
  if ((await phase(page)) === 'job') {
    const cont = page.locator('.result .btn, .banner .btn');
    if (await cont.count()) await cont.first().click();
    await page.waitForFunction(() => window.__app.run?.phase !== 'job', null, { timeout: 8000 }).catch(() => fail('job never ended'));
  }
}

async function step(page, assisted, seen, name) {
  await dismissOverlays(page);
  const p = await phase(page);
  if (!seen.has(p)) {
    seen.add(p);
    if (SHOTS) await page.screenshot({ path: `${out}/${name}-${assisted ? 'b' : 'a'}-${String(seen.size).padStart(2, '0')}-${p}.png` });
  }
  switch (p) {
    case 'route': await page.locator('.options .opt').first().click(); break;
    case 'job': await playJob(page, assisted); break;
    case 'reward': {
      await page.waitForSelector('.choices .btn, .choices .card', { timeout: 6000 });
      const card = page.locator('.choices .card');
      if (await card.count()) {
        await card.first().click();
        await page.waitForTimeout(250);
        const rep = page.locator('.modal-back.in .card'); // firmware slots full → replace first
        if (await rep.count()) await rep.first().click();
      }
      await page.locator('.choices .btn', { hasText: 'Continue' }).click({ timeout: 6000 });
      break;
    }
    case 'shop': {
      const buyable = page.locator('.shop .card:not(.poor):not(.sold)');
      if (await buyable.count()) { await buyable.first().click(); await page.waitForTimeout(250); await dismissOverlays(page); }
      await page.getByText('Leave the Bazaar').click();
      break;
    }
    case 'event': {
      const choice = page.locator('.event-actions .btn.choice:not([disabled])');
      if (await choice.count()) { await choice.first().click(); await page.waitForTimeout(250); }
      await dismissOverlays(page);
      await page.locator('.event-actions .btn', { hasText: 'Continue' }).click({ timeout: 4000 });
      break;
    }
    case 'spring': {
      const soak = page.locator('.btn.choice:not([disabled])');
      if (await soak.count()) {
        await soak.first().click();
        await page.waitForTimeout(300);
        const pick = page.locator('.modal-back.in .card:not(.disabled)');
        if (await pick.count()) await pick.first().click();
      }
      await page.waitForTimeout(250);
      await page.locator('.btn', { hasText: 'Continue' }).click({ timeout: 4000 });
      break;
    }
    case 'over': case 'victory': return 'end';
    default: fail(`unexpected phase ${p}`); return 'end';
  }
  await page.waitForTimeout(350);
  return 'ok';
}

async function playRun(page, name, assisted) {
  const seen = new Set();
  let last = '', same = 0;
  for (let i = 0; i < 120; i++) {
    const sig = await page.evaluate(() => { const r = window.__app.run; return r ? `${r.phase}/${r.stratum}/${r.step}/${r.job?.ping ?? ''}` : 'none'; });
    same = sig === last ? same + 1 : 0;
    last = sig;
    if (same > 6) { fail(`${name}: stuck at ${sig}`); break; }
    if ((await step(page, assisted, seen, name).catch((e) => { fail(`${name}: ${e.message.split('\n')[0]}`); return 'end'; })) === 'end') break;
  }
  const r = await page.evaluate(() => { const r = window.__app.run; return r && { phase: r.phase, stratum: r.stratum, step: r.step }; });
  console.log(`  ${name} ${assisted ? 'assisted' : 'honest'} run ended:`, JSON.stringify(r), 'screens:', [...seen].join(' '));
  return { r, seen };
}

try {
  for (const [name, dev] of DEVICES) {
    console.log(name);
    const ctx = await browser.newContext({ ...dev, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => fail(`${name} pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') fail(`${name} console: ${m.text()}`); });
    await page.goto(`http://localhost:${PORT}/`);
    await page.waitForTimeout(800);
    await page.getByText('New Descent').click();
    await page.getByText('Skip').click({ timeout: 6000 });
    await page.getByText('Descend').click();
    await page.waitForTimeout(400);

    // a couple of steps in, reload the page mid-run and resume from the title's Continue
    await step(page, false, new Set(), name);
    await page.waitForTimeout(300);
    const before = await page.evaluate(() => JSON.stringify({ p: window.__app.run.phase, s: window.__app.run.step, k: window.__app.run.kit.length, q: window.__app.run.quartz }));
    await page.evaluate(() => window.__app.flushSave());
    await page.reload();
    await page.waitForTimeout(900);
    const cont = page.getByText('Continue', { exact: false });
    if (!(await cont.count())) fail(`${name}: no Continue on title after reload`);
    else {
      await cont.first().click();
      await page.waitForTimeout(500);
      const after = await page.evaluate(() => JSON.stringify({ p: window.__app.run.phase, s: window.__app.run.step, k: window.__app.run.kit.length, q: window.__app.run.quartz }));
      if (before !== after) fail(`${name}: resume mismatch ${before} vs ${after}`);
      else console.log('  resume after reload OK', after);
    }

    await playRun(page, name, false);
    // back to title → new assisted run
    const title = page.locator('.btn', { hasText: 'Title' });
    if (await title.count()) await title.first().click();
    await page.waitForTimeout(500);
    await page.getByText('New Descent').click();
    await page.waitForTimeout(300);
    const skip = page.getByText('Skip');
    if (await skip.count()) await skip.click();
    await page.getByText('Descend').click();
    await page.waitForTimeout(400);
    const { r, seen } = await playRun(page, name, true);
    if (r?.phase !== 'victory') fail(`${name}: assisted run did not reach victory (${JSON.stringify(r)})`);
    for (const need of ['route', 'job', 'reward', 'shop']) if (!seen.has(need)) fail(`${name}: assisted run never showed ${need}`);
    if (SHOTS) await page.screenshot({ path: `${out}/${name}-b-zz-end.png` });
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}
console.log(failures.length ? `\n${failures.length} failure(s)` : '\nE2E OK');
process.exit(failures.length ? 1 : 0);
