// Turns the films in programme.json into reels/: one for each screen, and the sound. Downloads a film
// once into films/, and works on several reels at a time. Name films or screens to do only those:
//   node tools/make-reels.mjs train edges sound
// Needs ../picture-cart, ../2600-goggles and ../film-to-atari beside this folder, ffmpeg, and
// ImageMagick for the horse. The looks and the piano are Film to Atari's.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { packPicture, SCREENS, MAGIC, SOUND_RATE } from '../src/reel.js';
import { PALETTE } from '../src/palette.js';

const top = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), { rate, screens, films } = JSON.parse(fs.readFileSync(path.join(top, 'programme.json'))), CARD = rate * 4;
const run = (what, args) => execFileSync(what, args, { maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'inherit'] });
const fileOf = (f) => f.file ? path.join(top, f.file) : path.join(top, 'films', f.id + path.extname(new URL(f.from).pathname).replace('.zip', '.mp4')), cutsOf = (f) => f.cuts ?? [[f.start ?? 0, f.length]];
const split = (all, size) => Array.from({ length: Math.floor(all.length / size) }, (_, i) => new Uint8Array(all.subarray(i * size, (i + 1) * size)));

// The film's frames, `rate` a second. One thread: with more, the decoder of .ogv files gives slightly different frames each time
function frames(f, w, h, format, bytes, first = '') {
  const crop = f.crop ? `crop=${f.crop}` : "crop='min(iw,ih*10/7)':'min(ih,iw*7/10)'";
  return cutsOf(f).flatMap(([from, long]) => split(run('ffmpeg', ['-v', 'error', '-threads', '1', '-ss', String(from), ...(long ? ['-t', String(long)] : []), '-i', fileOf(f), '-an', '-vf', `fps=${rate},${crop},${first}scale=${w}:${h}:flags=area`, '-pix_fmt', format, '-f', 'rawvideo', '-']), w * h * bytes));
}
// Muybridge's plate, cut into its eleven photographs as ../film-to-atari/tools/horse.mjs does
function photographs(f, w, h) {
  const CAPS = [[224, 563, 906, 1243], [229, 565, 905, 1236], [224, 562, 897]], GROUND = [222, 444, 662], n = (v) => Math.round((v * 5694) / 1400);
  return CAPS.flatMap((row, r) => row.map((cap) => new Uint8Array(run('magick', [path.join(top, f.photo), '-crop', `${n(274)}x${n(192)}+${n(cap - 161)}+${n(GROUND[r] - 175)}`, '+repage', '-resize', `${w}x${h}!`, '-colorspace', 'sRGB', '-type', 'TrueColor', '-depth', '8', 'rgb:-']))));
}
// On the first screen the horse is already 2600 pictures, side by side, 160 screen positions each
function strip(f) {
  const file = path.join(top, f.strip), wide = Number(run('magick', ['identify', '-format', '%w', file])), px = run('magick', [file, '-depth', '8', 'rgba:-']), at = new Map(PALETTE.map((c, i) => [c.join(), i * 2]));
  return Array.from({ length: wide / 160 }, (_, n) => {
    const pic = { paper: new Uint8Array(192), ink: new Uint8Array(192), bits: new Uint8Array(192 * 40) };
    for (let y = 0; y < 192; y++) for (let x = 0; x < 40; x++) {
      const i = (y * wide + n * 160 + x * 4) * 4, c = at.get([px[i], px[i + 1], px[i + 2]].join()); if (c === undefined) throw new Error('not a 2600 colour');
      if (c === 0) pic.bits[y * 40 + x] = 1; else pic.paper[y] = c;
    }
    return pic;
  });
}
async function pictures(f, look) {
  const over = (list) => Array(f.times ?? 1).fill(list).flat();
  if (look === 'blocks') {
    if (f.strip) return over(strip(f));
    const { convert } = await import('../../picture-cart/src/core/convert.js');
    return frames(f, 160, 192, 'rgba', 4, f.lines ? 'format=gray,negate,dilation,dilation,dilation,eq=contrast=1.8:brightness=0.05,' : '')   // a drawing in thin dark lines: light and dark turned round, and the lines thicker
     .map((data) => convert({ width: 160, height: 192, data }, { kind: 'full', shape: 'stretch', colours: f.hue, dither: f.dither ?? 'none', levels: false, sharpen: 0.6, contrast: f.contrast ?? 0.1, brightness: f.brightness ?? 0, colour: f.colour ?? 1 }));
  }
  const { maker, tint, INKS, TINTS } = await import('../../film-to-atari/src/looks.js'), { cells } = await import('../../film-to-atari/src/cells.js');
  const { wide, lines } = SCREENS[look], [w, h] = look === 'moviecart' ? [wide * 2, lines] : [wide * 2, lines * 2];
  const dye = TINTS.find(([n]) => n === (f.untinted?.includes(look) ? 'None' : f.tint ?? 'None')), ink = INKS.find(([n]) => n === f.ink); if (!dye || !ink) throw new Error(f.id + ': no such tint or ink');
  const all = (f.photo ? over(photographs(f, w, h)) : frames(f, w, h, 'rgb24', 3)).map((p) => tint(p, dye));
  if (look === 'moviecart') return all.map(cells({ from: [w, h], to: [wide, lines] }));
  return all.map(maker(look === 'colour-cells' ? 'cells' : look, [0.12, 0.5, 0.88].map((p) => all[Math.floor(all.length * p)]), { ink }));
}
// The title card, drawn for 40 blocks by 192 lines, on any screen: two dots to a block on the finer ones
async function card(f, s) {
  const { titlePicture } = await import('../../picture-cart/src/core/title.js'), t = titlePicture({ lines: f.card, small: [String(f.year)], look: f.look }); if (s.wide === 40) return t;
  const rows = s.lines / s.tall, pic = { paper: new Uint8Array(rows), ink: new Uint8Array(rows * s.inks), bits: new Uint8Array(s.wide * s.lines) }, side = (s.wide - 80) / 2;
  for (let r = 0; r < rows; r++) {
    const from = Math.floor(((r + 0.5) * 192) / rows); pic.ink.fill(t.ink[from], r * s.inks, (r + 1) * s.inks);
    for (let l = 0; l < s.tall; l++) for (let x = 0; x < 80; x++) pic.bits[(r * s.tall + l) * s.wide + side + x] = t.bits[from * 40 + (x >> 1)];
  }
  return pic;
}
async function sound(f) {
  const { play, bangs } = await import('../../film-to-atari/src/piano.js'), { toLevels, gallop } = await import('../../film-to-atari/src/sound.js');
  const n = (fs.statSync(path.join(top, `reels/blocks/${f.id}.reel`)).size - 4) / SCREENS.blocks.size - CARD, length = Math.floor((n / rate) * SOUND_RATE), how = f.sound; let wave;
  if (how.hooves) wave = gallop(length, SOUND_RATE, Array.from({ length: f.times }, (_, k) => [3.2, 4.8, 6.6, 8.6].map((p) => (k * 11 + p) / n)).flat());
  else if (how.voice || how.music) {                        // the film's own
    if (cutsOf(f).length > 1 || !cutsOf(f)[0][1]) throw new Error(f.id + ': a film with its own sound needs one cut, with a length');
    const [[from, long]] = cutsOf(f), raw = run('ffmpeg', ['-v', 'error', '-ss', String(from), '-t', String(long + 1), '-i', fileOf(f), '-ac', '1', '-af', `${how.music ? 'highpass=f=120,treble=g=4:f=2200,acompressor=threshold=-24dB:ratio=3:attack=10:release=200:makeup=4' : 'highpass=f=180,afftdn=nr=12,treble=g=7:f=2200,acompressor=threshold=-24dB:ratio=4:attack=5:release=80:makeup=6'},aresample=${Math.round(SOUND_RATE)}:filter_size=64`, '-f', 'f32le', '-']);
    wave = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + length * 4)); if (wave.length < length) throw new Error('the sound is too short');
  } else wave = play(how.tune, length, SOUND_RATE);
  if (how.bangs) {                                          // where the picture suddenly goes white
    const light = frames(f, 1, 1, 'gray', 1).map((p) => p[0]), at = []; light.forEach((v, i) => { if (i && v - light[i - 1] > 25 && !(i - at.at(-1) < 4)) at.push(i); });
    bangs(wave, SOUND_RATE, at.map((i) => i / rate)); console.log(`${f.id}: ${at.length} gunshots`);
  }
  const v = toLevels(wave), out = Buffer.alloc(Math.ceil(length / 2)); v.forEach((l, i) => { out[i >> 1] |= i & 1 ? l : l << 4; });
  fs.writeFileSync(path.join(top, `reels/sound/${f.id}.snd`), out); return `${(length / SOUND_RATE).toFixed(1)} s of sound`;
}

if (!isMainThread) {
  const f = films.find((g) => g.id === workerData.film), look = workerData.look, start = Date.now(); let said;
  if (look === 'sound') said = await sound(f);
  else {
    const s = SCREENS[look], title = packPicture(s, await card(f, s)), pics = (await pictures(f, look)).map((p) => packPicture(s, p));
    fs.writeFileSync(path.join(top, `reels/${look}/${f.id}.reel`), Buffer.concat([Buffer.from(MAGIC), ...Array(CARD).fill(title), ...pics])); said = pics.length + ' pictures';
  }
  parentPort.postMessage(`${look}/${f.id}: ${said}, made in ${((Date.now() - start) / 1000).toFixed(0)} s`);
} else {
  const args = process.argv.slice(2), all = [...screens.map((s) => s.id), 'sound'], looks = all.filter((l) => args.includes(l)), ids = films.map((f) => f.id).filter((i) => args.includes(i));
  const wrong = args.find((a) => !all.includes(a) && !films.some((f) => f.id === a)); if (wrong) throw new Error('no film or screen called ' + wrong);
  const chosen = films.filter((f) => !ids.length || ids.includes(f.id)), want = all.filter((l) => !looks.length || looks.includes(l));
  for (const d of ['films', ...want.map((l) => 'reels/' + l)]) fs.mkdirSync(path.join(top, d), { recursive: true });
  for (const f of chosen) if (f.from && !f.file && !fs.existsSync(fileOf(f))) {
    const r = await fetch(f.from, { headers: { 'User-Agent': 'generic-client/1.0' } }); if (!r.ok) throw new Error(f.from + ' ' + r.status);
    const got = fileOf(f) + '.part'; fs.writeFileSync(got, Buffer.from(await r.arrayBuffer()));
    if (f.from.endsWith('.zip')) fs.writeFileSync(got, run('unzip', ['-p', got, '*.mp4'])); fs.renameSync(fileOf(f) + '.part', fileOf(f));
  }
  const work = async (jobs) => { const next = async () => { for (let j; (j = jobs.shift());) await new Promise((done, no) => { const w = new Worker(new URL(import.meta.url), { workerData: j }); w.on('message', (m) => { console.log(m); }); w.on('error', no); w.on('exit', done); }); }; await Promise.all(Array.from({ length: 5 }, next)); };
  await work(chosen.flatMap((f) => want.filter((l) => l !== 'sound').map((look) => ({ film: f.id, look }))));
  if (want.includes('sound')) await work(chosen.filter((f) => f.sound).map((f) => ({ film: f.id, look: 'sound' })));   // last, as it is as long as the pictures
}
