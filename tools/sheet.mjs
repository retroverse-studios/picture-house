// A picture to check the reels by: moments from each film on one screen, and below each the same
// moment as a terminal shows it. node tools/sheet.mjs out.png edges [films]
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { SCREENS, pairAt } from '../src/reel.js';
import { shrink, ROWS } from '../src/terminal.js';
import { PALETTE } from '../src/palette.js';
const { films } = JSON.parse(fs.readFileSync(new URL('../programme.json', import.meta.url))), [out, look = 'blocks', ...only] = process.argv.slice(2), at = [0.02, 0.4, 0.6, 0.75, 0.93], s = SCREENS[look];
const list = films.filter((f) => !only.length || only.includes(f.id)), CW = 240, CH = 168, W = CW * at.length * 2, H = CH * list.length, px = Buffer.alloc(W * H * 3);
const half = (a, b) => Math.round(255 * (((a / 255) ** 2.2 + (b / 255) ** 2.2) / 2) ** (1 / 2.2));
list.forEach((f, r) => { const reel = fs.readFileSync(new URL(`../reels/${look}/${f.id}.reel`, import.meta.url)).subarray(4), n = reel.length / s.size;
  at.forEach((t, c) => { const o = Math.floor(t * n) * s.size, small = shrink(s, reel, o), cols = small.length / ROWS;
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW * 2; x++) {
      let v; if (x < CW) { const p = pairAt(s, reel, o, Math.floor((x * s.wide) / CW), Math.floor((y * s.lines) / CH)), a = PALETTE[p >> 7], b = PALETTE[p & 127]; v = a.map((q, i) => half(q, b[i])); } else v = PALETTE[small[Math.floor((y * ROWS) / CH) * cols + Math.floor(((x - CW) * cols) / CW)]];
      px.set(v, ((r * CH + y) * W + c * CW * 2 + x) * 3); } }); });
execFileSync('magick', ['-size', `${W}x${H}`, '-depth', '8', 'rgb:-', out], { input: px });
