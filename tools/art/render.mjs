// Renders the app icon and launch image into the Xcode asset catalog.
// Usage: node tools/art/render.mjs   (needs Playwright + Chromium; flattens alpha with python3/Pillow)
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const assets = path.join(root, 'ios/App/App/Assets.xcassets');

const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
const page = await browser.newPage();
await page.goto('file://' + path.join(here, 'art.html'));
const save = (url, file) => writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
const icon = path.join(assets, 'AppIcon.appiconset/AppIcon-512@2x.png');
save(await page.evaluate(() => window.renderIcon(1024)), icon);
const splash = path.join(assets, 'Splash.imageset/splash-2732x2732.png');
save(await page.evaluate(() => window.renderSplash(2732)), splash);
await browser.close();
// App Store icons must not have an alpha channel.
execFileSync('python3', ['-c', `
import sys
from PIL import Image
for p in sys.argv[1:]:
    Image.open(p).convert('RGB').save(p, optimize=True)
`, icon, splash]);
for (const n of ['splash-2732x2732-1.png', 'splash-2732x2732-2.png'])
  execFileSync('cp', [splash, path.join(assets, 'Splash.imageset', n)]);
// marketing copy for the repo / store page
execFileSync('cp', [icon, path.join(root, 'docs/icon-1024.png')]);
console.log('icon + splash written');
