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
const splash = path.join(assets, 'Splash.imageset/splash.png');
save(await page.evaluate(() => window.renderSplash(2732)), splash);
await browser.close();
// App Store icons must not have an alpha channel.
execFileSync('python3', ['-c', `
import sys
from PIL import Image
icon, splash = sys.argv[1:]
Image.open(icon).convert('RGB').save(icon, optimize=True)
# iOS shows black instead of a launch screen that needs too much memory (about 25 MB unpacked), which the full
# square does. Phones only ever show the middle, and 9:16 is the widest iPhone.
im = Image.open(splash).convert('RGB')
w = im.height * 9 // 16
x = (im.width - w) // 2
im.crop((x, 0, x + w, im.height)).resize((1242, 2208), Image.LANCZOS).save(splash, optimize=True)
`, icon, splash]);
// marketing copy for the repo / store page
execFileSync('cp', [icon, path.join(root, 'docs/icon-1024.png')]);
console.log('icon + splash written');
