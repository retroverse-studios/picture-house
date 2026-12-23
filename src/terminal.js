// Draws a reel's picture for a terminal of 80 by 24: 44 rows down, two to a line of text, and 40
// blocks across, two columns each, or 80 for the finer screens. The terminal has fewer rows than the
// console has lines, so each is the average of a few, brought back to the nearest 2600 colour.
import { SCREENS, pairAt } from './reel.js';
import { PALETTE } from './palette.js';

export const ROWS = 44, across = (s) => (s.wide === 40 ? 40 : 80), TEXT = ROWS / 2, ESC = '\x1b';
const LINEAR = PALETTE.map((c) => c.map((v) => (v / 255) ** 2.2));
const near = new Map();
// The nearest of the console's colours, keeping to the hues that were there, so greys stay grey.
function nearest(r, g, b, hues) {
  const q = (v) => Math.round(255 * v ** (1 / 2.2)), R = q(r), G = q(g), B = q(b), key = hues * 262144 + (((R >> 2) << 12) | ((G >> 2) << 6) | (B >> 2));
  if (near.has(key)) return near.get(key);
  let best = Infinity, pick = 0;
  PALETTE.forEach((c, i) => { if (i && !((hues >> (i >> 3)) & 1)) return; const d = 2 * (c[0] - R) ** 2 + 4 * (c[1] - G) ** 2 + 3 * (c[2] - B) ** 2; if (d < best) { best = d; pick = i; } });
  if (near.size > 200000) near.clear();
  near.set(key, pick); return pick;
}
// Which pixels, and how much of each, make up each of `to` places along `from` pixels
const shares = (from, to) => Array.from({ length: to }, (_, i) => { const a = (i * from) / to, b = ((i + 1) * from) / to, out = []; for (let p = Math.floor(a); p < b - 1e-9; p++) out.push([p, Math.min(b, p + 1) - Math.max(a, p)]); return out; });
// Down, whole lines only: a line belongs to one row
const lines = (from) => Array.from({ length: ROWS }, (_, r) => { const a = Math.floor((r * from) / ROWS), b = Math.floor(((r + 1) * from) / ROWS); return Array.from({ length: b - a }, (_, i) => a + i); });
const PLAN = new Map(Object.values(SCREENS).map((s) => [s, { cols: shares(s.wide, across(s)), rows: lines(s.lines) }]));
export const shrink = (s, reel, at) => smaller(PLAN.get(s), (x, y) => pairAt(s, reel, at, x, y));
// A still picture, a byte for each position: the test card
export const shrinkStill = (px, wide, high) => smaller({ cols: shares(wide, 80), rows: lines(high) }, (x, y) => px[y * wide + x] * 129);
function smaller({ cols, rows }, at) {
  const W = cols.length, out = new Uint8Array(W * ROWS);
  for (let r = 0; r < ROWS; r++) for (let x = 0; x < W; x++) {
    let R = 0, G = 0, B = 0, n = 0, hues = 0;
    for (const y of rows[r]) for (const [p, part] of cols[x]) {
      const pair = at(p, y), i = pair >> 7, j = pair & 127, c = LINEAR[i], d = LINEAR[j], h = part / 2;
      R += (c[0] + d[0]) * h; G += (c[1] + d[1]) * h; B += (c[2] + d[2]) * h; n += part; if (i) hues |= 1 << (i >> 3); if (j) hues |= 1 << (j >> 3);
    }
    out[r * W + x] = nearest(R / n, G / n, B / n, hues);
  }
  return out;
}

// 256 colours work nearly everywhere; ?colour=full sends the exact ones.
const CUBE = [0, 95, 135, 175, 215, 255];
const to256 = PALETTE.map((c) => {
  let best = Infinity, pick = 16; const d = (r, g, b) => (r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2;
  for (let i = 0; i < 216; i++) { const e = d(CUBE[Math.floor(i / 36)], CUBE[Math.floor(i / 6) % 6], CUBE[i % 6]); if (e < best) { best = e; pick = 16 + i; } }
  for (let i = 0; i < 24; i++) { const v = 8 + i * 10, e = d(v, v, v); if (e < best) { best = e; pick = 232 + i; } }
  return pick;
});
const SGR = { 256: (n, c) => `${n};5;${to256[c]}`, full: (n, c) => `${n};2;${PALETTE[c].join(';')}` };

// The text that turns the picture `was` into `now`. With no `was`, the whole picture.
// The cursor is left visible and parked under the picture, so Ctrl-C leaves a tidy terminal.
export function draw(was, now, caption, colours = '256') {
  const WIDE = now.length / ROWS, each = 80 / WIDE, block = '▀'.repeat(each);
  let out = was ? '' : `${ESC}[0m${ESC}[2J`, fg = -1, bg = -1;
  for (let t = 0; t < TEXT; t++) {
    let here = -1;
    for (let x = 0; x < WIDE; x++) {
      const i = t * 2 * WIDE + x, j = i + WIDE, a = now[i], b = now[j];
      if (was && was[i] === a && was[j] === b) continue;
      if (here !== x) out += `${ESC}[${t + 1};${x * each + 1}H`;
      const set = []; if (a !== fg) set.push(SGR[colours](38, a)); if (b !== bg) set.push(SGR[colours](48, b));
      if (set.length) out += `${ESC}[${set.join(';')}m`;
      out += block; fg = a; bg = b; here = x + 1;
    }
  }
  if (caption !== null) out += `${ESC}[0m${ESC}[${TEXT + 1};1H${ESC}[2K${caption}`;
  return out && out + `${ESC}[0m${ESC}[${TEXT + 2};1H`;
}
export const goodbye = (why) => `${ESC}[0m${ESC}[${TEXT + 2};1H${why}\r\n`;
