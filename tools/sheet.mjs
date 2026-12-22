// A picture to check the reels by: moments from each film as the console would draw them, and
// below each the same moment as a terminal shows it. node tools/sheet.mjs out.png
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { WIDE, LINES, SIZE, colourAt } from '../src/reel.js';
import { shrink, ROWS } from '../src/terminal.js';
import { PALETTE } from '../src/palette.js';
const { films } = JSON.parse(fs.readFileSync(new URL('../programme.json', import.meta.url))), only = process.argv.slice(3), at = [0.02, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85];
const list = films.filter((f) => !only.length || only.includes(f.id)), CW = WIDE * 6, CH = 168, W = CW * at.length, H = CH * 2 * list.length, px = Buffer.alloc(W * H * 3);
list.forEach((f, r) => { const reel = fs.readFileSync(new URL(`../reels/${f.id}.reel`, import.meta.url)).subarray(4), n = reel.length / SIZE;
  at.forEach((t, c) => { const o = Math.floor(t * n) * SIZE, small = shrink(reel, o);
    for (let y = 0; y < CH * 2; y++) for (let x = 0; x < CW; x++) { const X = Math.floor(x / 6), v = y < CH ? colourAt(reel, o, X, Math.floor((y * LINES) / CH)) >> 1 : small[Math.floor(((y - CH) * ROWS) / CH) * WIDE + X]; px.set(PALETTE[v], ((r * CH * 2 + y) * W + c * CW + x) * 3); } }); });
execFileSync('magick', ['-size', `${W}x${H}`, '-depth', '8', 'rgb:-', process.argv[2]], { input: px });
