// A page to compare the dark-scene lift with the reels as they are: data/lifted/index.html. For each film and
// screen, one video with the film, the reel now and the lifted reel, side by side. Make the lifted reels first:
//   REELS=data/lifted LIFT=1 node tools/make-reels.mjs moonwalk llamigos no-guides
//   node tools/compare-lift.mjs moonwalk llamigos
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { SCREENS, pairAt } from '../src/reel.js';
import { PALETTE } from '../src/palette.js';
import { programme, reelPath, sourceOf, TOP } from '../src/library.js';
import { measure, SMALL } from '../../film-to-atari/src/lift.js';

const { rate, films, screens } = programme(), W = 320, H = 224, CARD = rate * 4, AT = path.join(TOP, 'data/lifted'), MOST = rate * 40, looks = screens.map((s) => s.id), light = (v) => (v / 255) ** 2.2, mixed = [];
const seen = (p) => (mixed[p] ??= PALETTE[p >> 7].map((v, c) => Math.round(255 * ((light(v) + light(PALETTE[p & 127][c])) / 2) ** (1 / 2.2))));
const lifted = (f, look) => path.join(AT, 'reels', look, f.id + '.reel');
// Worked out once for each of the screen's own dots, then made bigger
function picture(s, fd, n, px, left) {
  const b = Buffer.alloc(s.size), row = Buffer.alloc(W * 3); fs.readSync(fd, b, 0, s.size, 4 + n * s.size); let was = -1;
  for (let y = 0; y < H; y++) { const line = Math.floor((y * s.lines) / H); if (line !== was) { was = line; for (let x = 0, dot = -1, c; x < W; x++) { const d = Math.floor((x * s.wide) / W); if (d !== dot) { dot = d; c = seen(pairAt(s, b, 0, d, line)); } row[x * 3] = c[0]; row[x * 3 + 1] = c[1]; row[x * 3 + 2] = c[2]; } } row.copy(px, (y * W * 3 + left) * 3); }
}
// The film's own pictures, cut as make-reels.mjs cuts them
const original = (f, w, h) => (f.cuts ?? [[f.start ?? 0, f.length]]).flatMap(([from, long]) => { const crop = f.crop ? `crop=${f.crop}` : "crop='min(iw,ih*10/7)':'min(ih,iw*7/10)'", raw = execFileSync('ffmpeg', ['-v', 'error', '-threads', '1', '-ss', String(from), ...(long ? ['-t', String(long)] : []), '-i', sourceOf(f), '-an', '-vf', `fps=${rate},${crop},${f.filter ?? ''}scale=${w}:${h}:flags=area`, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 }), size = w * h * 3; return Array.from({ length: Math.floor(raw.length / size) }, (_, i) => raw.subarray(i * size, (i + 1) * size)); });
const jobs = [], list = [];
for (const id of process.argv.slice(2)) {
  const f = films.find((g) => g.id === id); if (!f || f.scenes) throw new Error('cannot compare ' + id);
  const { frames, grey } = measure(original(f, ...SMALL), rate), dark = frames.map((s) => s.dark), much = dark.filter((d) => d > 0.05).length;
  // The forty seconds with the most dark in them
  let from = 0, best = -1, sum = 0; const span = Math.min(MOST, dark.length); for (let i = 0; i < dark.length; i++) { sum += dark[i] - (i >= span ? dark[i - span] : 0); if (i >= span - 1 && sum > best + 1e-6) { best = sum; from = i - span + 1; } }
  list.push({ f, from, span, much: much / dark.length, grey }); console.log(`${id}: ${Math.round((100 * much) / dark.length)}% dark${grey ? ', black and white' : ''}. Showing ${Math.round(from / rate)} to ${Math.round((from + span) / rate)} s`);
  if (much) for (const look of looks) jobs.push({ f, from, span, look });
}
fs.mkdirSync(path.join(AT, 'video'), { recursive: true }); const pics = new Map(); for (const { f, from, span, much } of list) if (much) pics.set(f.id, original(f, W, H).slice(from, from + span).map((b) => Buffer.from(b)));
async function film({ f, from, span, look }) {
  const s = SCREENS[look], a = fs.openSync(reelPath(f, look)), b = fs.openSync(lifted(f, look)), film = pics.get(f.id), to = path.join(AT, 'video', `${f.id}-${look}.mp4`);
  const p = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-video_size', `${W * 3}x${H}`, '-framerate', String(rate), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p', '-threads', '2', '-movflags', '+faststart', to], { stdio: ['pipe', 'inherit', 'inherit'] }), end = once(p, 'close');
  for (let i = 0; i < span; i++) { const px = Buffer.alloc(W * 3 * H * 3); if (film[i]) for (let y = 0; y < H; y++) film[i].copy(px, y * W * 9, y * W * 3, (y + 1) * W * 3); picture(s, a, CARD + from + i, px, W); picture(s, b, CARD + from + i, px, W * 2); if (!p.stdin.write(px)) await once(p.stdin, 'drain'); }
  p.stdin.end(); if ((await end)[0]) throw new Error(to); fs.closeSync(a); fs.closeSync(b);
}
await Promise.all(Array.from({ length: Math.min(4, os.cpus().length) }, async () => { for (let j; (j = jobs.shift());) await film(j); }));
const h = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
fs.writeFileSync(path.join(AT, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Dark scenes: now and lifted</title>
<style>body{margin:0;background:#0b0b0e;color:#ecebe4;font:17px/1.5 system-ui,sans-serif}main{max-width:1000px;margin:0 auto;padding:24px 20px 60px}h2{margin:44px 0 4px}h3{margin:18px 0 4px;font-size:17px}video{display:block;width:100%;background:#000}.heads{display:grid;grid-template-columns:repeat(3,1fr);color:#aaa9b3;font-size:15px}button{font:inherit;padding:6px 14px;background:#1d1d25;color:#ecebe4;border:1px solid #55545f;border-radius:4px;cursor:pointer}p{margin:6px 0}</style></head><body><main>
<h1>Dark scenes: now and lifted</h1><p>Each row is the same moment three times: the film, the screen as it is now, and the screen with the shadows lifted.</p>
${list.map(({ f, much, from, span }) => `<section><h2>${h(f.title)}</h2><p>${Math.round(much * 100)}% of the film counts as dark.${f.lift === false ? ' Set to stay dark; lifted here only to compare.' : ''}${much ? ` This is ${Math.round(span / rate)} seconds from ${Math.round(from / rate)} seconds in.` : ' Nothing to lift.'}</p>${much ? `<p><button type="button">Play all five</button></p>` + screens.map((s) => `<h3>${s.channel}. ${h(s.name)}</h3><div class="heads"><span>Film</span><span>Now</span><span>Lifted</span></div><video src="video/${f.id}-${s.id}.mp4" controls loop muted playsinline preload="metadata"></video>`).join('') : ''}</section>`).join('\n')}
</main><script>for (const b of document.querySelectorAll('button')) b.onclick = () => { const v = [...b.closest('section').querySelectorAll('video')], go = v[0].paused; b.textContent = go ? 'Pause all five' : 'Play all five'; for (const x of v) { x.currentTime = v[0].currentTime; if (go) x.play(); else x.pause(); } };</script></body></html>
`);
console.log(path.join(AT, 'index.html'));
