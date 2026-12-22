// Turns the films in programme.json into reels/. Downloads a film once into films/, and works on
// several pictures at a time. Name films to do only those: node tools/make-reels.mjs train
// Needs ../picture-cart beside this folder, ffmpeg, and ImageMagick for the horse.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { packPicture, WIDE, LINES, SIZE, MAGIC } from '../src/reel.js';
import { PALETTE } from '../src/palette.js';

const W = 160, H = 192, IN = W * H * 4, top = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
if (!isMainThread) {
  const { convert } = await import('../../picture-cart/src/core/convert.js');
  parentPort.on('message', ({ n, data }) => parentPort.postMessage({ n, out: packPicture(convert({ width: W, height: H, data }, { kind: 'full', shape: 'stretch', colours: workerData.hue, dither: workerData.dither, levels: false, sharpen: 0.6, contrast: workerData.contrast, brightness: workerData.brightness, colour: workerData.colour })) }));
} else {
  const { titlePicture } = await import('../../picture-cart/src/core/title.js');
  const { rate, films } = JSON.parse(fs.readFileSync(path.join(top, 'programme.json'))), only = process.argv.slice(2), CARD = rate * 4;
  for (const d of ['films', 'reels']) fs.mkdirSync(path.join(top, d), { recursive: true });
  for (const f of films) {
    if (only.length && !only.includes(f.id)) continue;
    const start = Date.now(), pictures = f.strip ? strip(f) : await film(f), card = packPicture(titlePicture({ lines: f.card, small: [String(f.year)], look: f.look }));
    fs.writeFileSync(path.join(top, 'reels', f.id + '.reel'), Buffer.concat([Buffer.from(MAGIC), ...Array(CARD).fill(card), ...pictures]));
    console.log(`${f.id}: ${pictures.length} pictures, ${((pictures.length + CARD) / rate).toFixed(0)} s, made in ${((Date.now() - start) / 1000).toFixed(0)} s`);
  }
  // The horse is already 2600 pictures, side by side, 160 screen positions each
  function strip(f) {
    const file = path.join(top, f.strip), wide = Number(execFileSync('magick', ['identify', '-format', '%w', file])), px = execFileSync('magick', [file, '-depth', '8', 'rgba:-'], { maxBuffer: 1 << 28 });
    const at = new Map(PALETTE.map((c, i) => [c.join(), i * 2])), once = [];
    for (let n = 0; n < wide / 160; n++) {
      const pic = { paper: new Uint8Array(LINES), ink: new Uint8Array(LINES), bits: new Uint8Array(LINES * WIDE) };
      for (let y = 0; y < LINES; y++) for (let x = 0; x < WIDE; x++) {
        const i = (y * wide + n * 160 + x * 4) * 4, c = at.get([px[i], px[i + 1], px[i + 2]].join());
        if (c === undefined) throw new Error('not a 2600 colour');
        if (c === 0) pic.bits[y * WIDE + x] = 1; else pic.paper[y] = c;
      }
      once.push(packPicture(pic));
    }
    return Array(f.times).fill(once).flat();
  }
  async function film(f) {
    const file = path.join(top, 'films', f.id + path.extname(new URL(f.from).pathname));
    if (!fs.existsSync(file)) {
      const r = await fetch(f.from, { headers: { 'User-Agent': 'generic-client/1.0' } }); if (!r.ok) throw new Error(f.from + ' ' + r.status);
      fs.writeFileSync(file + '.part', Buffer.from(await r.arrayBuffer())); fs.renameSync(file + '.part', file);
    }
    const ff = spawn('ffmpeg', ['-loglevel', 'error', ...(f.start ? ['-ss', String(f.start)] : []), ...(f.length ? ['-t', String(f.length)] : []), '-i', file, '-an', '-vf', `fps=${rate},crop='min(iw,ih*10/7)':'min(ih,iw*7/10)',scale=${W}:${H}:flags=area`, '-pix_fmt', 'rgba', '-f', 'rawvideo', '-'], { stdio: ['ignore', 'pipe', 'inherit'] });
    const out = [], MANY = 6, workers = Array.from({ length: MANY }, () => new Worker(new URL(import.meta.url), { workerData: { hue: f.hue, dither: f.dither ?? 'none', contrast: f.contrast ?? 0.1, brightness: f.brightness ?? 0, colour: f.colour ?? 1 } })), free = [...workers]; let wake = () => {}, busy = 0, n = 0, failed;
    for (const w of workers) { w.on('message', (m) => { out[m.n] = Buffer.from(m.out); free.push(w); busy--; wake(); }); w.on('error', (e) => { failed = e; wake(); }); }
    const rest = () => new Promise((r) => { wake = r; });
    let have = [], size = 0;
    for await (const chunk of ff.stdout) {
      have.push(chunk); size += chunk.length; if (size < IN) continue;
      let all = Buffer.concat(have);
      while (all.length >= IN) { while (!free.length && !failed) await rest(); if (failed) throw failed; busy++; free.pop().postMessage({ n: n++, data: new Uint8Array(all.subarray(0, IN)) }); all = all.subarray(IN); }
      have = [all]; size = all.length;
    }
    while (busy && !failed) await rest(); if (failed) throw failed;
    await Promise.all(workers.map((w) => w.terminate())); return out;
  }
}
