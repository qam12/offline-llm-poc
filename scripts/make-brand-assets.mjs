#!/usr/bin/env node
// Generates the app icon, adaptive icon layers, splash image and favicon from the app's logo
// (white ring + centre dot, same proportions as src/components/Logo.tsx) on the theme background.
// Usage: npm run brand:assets   (overwrites files in assets/)
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs'); // already installed via Expo's tooling

const ASSETS = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');
const BG = [0x1e, 0x1f, 0x21]; // colors.bg
const FG = [0xff, 0xff, 0xff]; // colors.accent

/** Coverage (0..1) of the logo at a point, relative to centre, for a logo of diameter d. */
function logoCoverage(dx, dy, d) {
  const r = Math.hypot(dx, dy);
  const outer = d / 2;
  const inner = outer - d * 0.12; // ring stroke = 12% of size
  const dot = (d * 0.36) / 2; // centre dot = 36% of size
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const ring = clamp(outer - r + 0.5) * clamp(r - inner + 0.5);
  const centre = clamp(dot - r + 0.5);
  return Math.max(ring, centre);
}

/** size: px; logoFraction: logo diameter / size; background: rgb or null (transparent). */
function render(file, size, logoFraction, background) {
  const png = new PNG({ width: size, height: size });
  const d = size * logoFraction;
  const c = size / 2;
  const SS = 4; // 4x4 supersampling for smooth edges
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let cov = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          cov += logoCoverage(x + (sx + 0.5) / SS - c, y + (sy + 0.5) / SS - c, d);
        }
      }
      cov /= SS * SS;
      const i = (y * size + x) * 4;
      if (background) {
        for (let k = 0; k < 3; k++)
          png.data[i + k] = Math.round(background[k] * (1 - cov) + FG[k] * cov);
        png.data[i + 3] = 255;
      } else {
        for (let k = 0; k < 3; k++) png.data[i + k] = FG[k];
        png.data[i + 3] = Math.round(cov * 255);
      }
    }
  }
  writeFileSync(join(ASSETS, file), PNG.sync.write(png));
  console.log(`wrote assets/${file}`);
}

render('icon.png', 1024, 0.55, BG);
render('splash-icon.png', 1024, 0.6, null); // fits Android 12+ circular splash mask
render('android-icon-foreground.png', 1024, 0.4, null); // inside adaptive-icon safe zone
render('android-icon-background.png', 1024, 0, BG);
render('android-icon-monochrome.png', 1024, 0.4, null);
render('favicon.png', 48, 0.8, BG);
