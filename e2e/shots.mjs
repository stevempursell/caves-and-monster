// Screenshot tour + smoke play on emulated iPhones. Usage: node e2e/shots.mjs [outDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const out = process.argv[2] ?? 'e2e/out';
mkdirSync(out, { recursive: true });
const server = spawn('node_modules/.bin/vite', ['preview', '--port', '4174', '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const browser = await chromium.launch();
const errors = [];
const DEVICES = [
  ['iphone15pro', { ...devices['iPhone 15 Pro'] }],
  ['iphoneSE3', { ...devices['iPhone SE'], viewport: { width: 375, height: 667 }, screen: { width: 375, height: 667 } }],
];
const tapCell = async (page, cell) => {
  const [x, y] = await page.evaluate((c) => window.__app.screen.board.clientCenter(c), cell);
  await page.mouse.click(x, y);
};
try {
  for (const [name, dev] of DEVICES) {
    const ctx = await browser.newContext({ ...dev, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${name} console: ${m.text()}`); });
    await page.goto('http://localhost:4174/');
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${out}/${name}-01-title.png` });
    await page.getByText('New Descent').click();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${out}/${name}-02-intro.png` });
    await page.getByText('Skip').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/${name}-03-setup.png` });
    await page.getByText('Descend').click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/${name}-04-route.png` });
    await page.locator('.opt').first().click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/${name}-05-job.png` });
    // tutorial: Next, select router, place at suggested cell
    await page.getByText('Next').click();
    await page.locator('.hcard').first().click();
    await page.waitForTimeout(300);
    const sug = await page.evaluate(() => window.__app.screen.board.highlight[0]);
    if (sug !== undefined) {
      await tapCell(page, sug);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${out}/${name}-06-preview.png` });
      await tapCell(page, sug);
      await page.waitForTimeout(500);
    }
    await page.screenshot({ path: `${out}/${name}-07-placed.png` });
    // play the rest of the job with a simple policy, screenshot the first ping mid-animation
    for (let turn = 0; turn < 6; turn++) {
      const phase = await page.evaluate(() => window.__app.run?.job?.phase);
      if (phase !== 'plan') break;
      for (let k = 0; k < 3; k++) {
        const mv = await page.evaluate(() => {
          const s = window.__app.screen;
          const job = s.job;
          for (let i = 0; i < job.hand.length; i++) {
            s.tapCard(i);
            if (s.sel !== i) continue;
            const v = [...s.board.valid];
            if (v.length) return { i, cell: v[Math.floor(v.length / 2)] };
            s.deselect();
          }
          return null;
        });
        if (!mv) break;
        await tapCell(page, mv.cell);
        await page.waitForTimeout(120);
        await tapCell(page, mv.cell);
        await page.waitForTimeout(200);
      }
      const tut = page.getByText('Next');
      if (await tut.count()) await tut.first().click().catch(() => {});
      await page.locator('.btn.ping').click();
      await page.waitForTimeout(900);
      if (turn === 0) await page.screenshot({ path: `${out}/${name}-08-ping.png` });
      await page.waitForFunction(() => !window.__app.screen.busy || window.__app.run?.phase !== 'job', null, { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(300);
      const tut2 = page.getByText('Next');
      if (await tut2.count()) await tut2.first().click().catch(() => {});
    }
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${out}/${name}-09-after-job.png` });
    console.log(name, 'phase after job:', await page.evaluate(() => window.__app.run?.phase));
    await ctx.close();
  }
} finally {
  await browser.close();
  server.kill();
}
console.log(errors.length ? errors.join('\n') : 'no errors');
