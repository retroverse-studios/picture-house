// Copies Switchbox's test card, a picture made by running its Atari 2600 cartridge, into page/test-card.bin:
// 160 by 192 screen positions, a byte each, the colour's place among the console's 128.
//   node tools/make-card.mjs      needs ../switchbox beside this folder, and ImageMagick
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PALETTE } from '../src/palette.js';
const px = execFileSync('magick', [fileURLToPath(new URL('../../switchbox/site/testcard.png', import.meta.url)), '-depth', '8', 'rgb:-']), at = new Map(PALETTE.map((c, i) => [c.join(), i])); if (px.length !== 160 * 192 * 3) throw new Error('the card is not 160 by 192');
fs.writeFileSync(new URL('../page/test-card.bin', import.meta.url), Uint8Array.from({ length: 160 * 192 }, (_, i) => { const c = at.get(px.subarray(i * 3, i * 3 + 3).join()); if (c === undefined) throw new Error('not one of the console\'s colours'); return c; }));
