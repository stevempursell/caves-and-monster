// Renders the composed marketing images from tools/marketing/compose.html into marketing/images/.
//   node tools/marketing/render.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, '../../marketing/images');

const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 2000, height: 1200 }, deviceScaleFactor: 1 });
await page.goto('file://' + path.join(here, 'compose.html'));
await page.evaluate(() => window.ready);
await page.evaluate(() => Promise.all(['Bungee', 'Rubik', 'Space Mono'].map((f) => document.fonts.load(`700 40px "${f}"`))));
for (const id of await page.evaluate(() => [...document.querySelectorAll('section')].map((s) => s.id))) {
  const store = id.startsWith('store-');
  await page.locator('#' + id).screenshot({ path: `${out}/${id}.${store ? 'jpg' : 'png'}`, ...(store ? { type: 'jpeg', quality: 92 } : {}) });
  console.log(id);
}
await browser.close();
