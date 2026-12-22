// Turns the films in programme.json into reels/: one for each screen, and the sound. Downloads a film
// once into films/, and works on several reels at a time. Name films or screens to do only those:
//   node tools/make-reels.mjs train edges sound
//   node tools/make-reels.mjs guides          only the guides
// The programme guides are made again every time (unless you say no-guides), as they show the other films and when they start.
// Needs ../picture-cart, ../2600-goggles and ../film-to-atari beside this folder, ffmpeg, and
// ImageMagick for the horse. The looks and the piano are Film to Atari's.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { packPicture, SCREENS, MAGIC, SOUND_RATE } from '../src/reel.js';
import { PALETTE } from '../src/palette.js';
import { programme, reelPath, DATA } from '../src/library.js';

const top = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), { rate, screens, films, sessions } = programme(), CARD = rate * 4;
const run = (what, args) => execFileSync(what, args, { maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'inherit'] });
const fileOf = (f) => f.video ? path.join(DATA, f.video) : f.file ? path.join(top, f.file) : path.join(top, 'films', f.id + path.extname(new URL(f.from).pathname).replace('.zip', '.mp4')), cutsOf = (f) => f.scenes?.map((s) => s.cut) ?? f.cuts ?? [[f.start ?? 0, f.length]];
// A film told in scenes, or one whose own sound is cut, has exactly this many pictures from each cut
const exact = (f) => f.scenes || ((f.sound?.voice || f.sound?.music) && cutsOf(f).length > 1), many = ([, long]) => Math.round(long * rate), SAY = Math.round(rate * 2.75);
const split = (all, size) => Array.from({ length: Math.floor(all.length / size) }, (_, i) => new Uint8Array(all.subarray(i * size, (i + 1) * size)));

// The film's frames, `rate` a second. One thread: with more, the decoder of .ogv files gives slightly different frames each time
function frames(f, w, h, format, bytes, first = '') {
  const crop = f.crop ? `crop=${f.crop}` : "crop='min(iw,ih*10/7)':'min(ih,iw*7/10)'";
  return cutsOf(f).flatMap(([from, long]) => { const got = split(run('ffmpeg', ['-v', 'error', '-threads', '1', '-ss', String(from), ...(long ? ['-t', String(long)] : []), '-i', fileOf(f), '-an', '-vf', `fps=${rate},${crop},${f.filter ?? ''}${first}scale=${w}:${h}:flags=area`, '-pix_fmt', format, '-f', 'rawvideo', '-']), w * h * bytes); if (exact(f)) { const n = many([from, long]); while (got.length < n) got.push(got.at(-1)); got.length = n; } return got; });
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
async function card(f, s, lines = f.card, small = f.year ? [String(f.year)] : []) {
  const { titlePicture } = await import('../../picture-cart/src/core/title.js'), t = titlePicture({ lines, small, look: f.look }); if (s.wide === 40) return t;
  const rows = s.lines / s.tall, pic = { paper: new Uint8Array(rows), ink: new Uint8Array(rows * s.inks), bits: new Uint8Array(s.wide * s.lines) }, side = (s.wide - 80) / 2;
  for (let r = 0; r < rows; r++) {
    const from = Math.floor(((r + 0.5) * 192) / rows); pic.ink.fill(t.ink[from], r * s.inks, (r + 1) * s.inks);
    for (let l = 0; l < s.tall; l++) for (let x = 0; x < 80; x++) pic.bits[(r * s.tall + l) * s.wide + side + x] = t.bits[from * 40 + (x >> 1)];
  }
  return pic;
}
async function sound(f) {
  const { play, bangs } = await import('../../film-to-atari/src/piano.js'), { toLevels, gallop } = await import('../../film-to-atari/src/sound.js');
  const n = (fs.statSync(reelPath(f, 'blocks')).size - 4) / SCREENS.blocks.size - CARD, length = Math.floor((n / rate) * SOUND_RATE), how = f.sound; let wave;
  if (how.hooves) wave = gallop(length, SOUND_RATE, Array.from({ length: f.times }, (_, k) => [3.2, 4.8, 6.6, 8.6].map((p) => (k * 11 + p) / n)).flat());
  else if (how.voice || how.music) {                        // the film's own
    if (cutsOf(f).some(([, long]) => !long)) throw new Error(f.id + ': a film with its own sound needs a length for each cut');
    const one = ([from, long], length) => { const raw = run('ffmpeg', ['-v', 'error', '-ss', String(from), '-t', String(long + 1), '-i', fileOf(f), '-ac', '1', '-af', `${how.music ? 'highpass=f=120,treble=g=4:f=2200,acompressor=threshold=-24dB:ratio=3:attack=10:release=200:makeup=4' : 'highpass=f=180,afftdn=nr=12,treble=g=7:f=2200,acompressor=threshold=-24dB:ratio=4:attack=5:release=80:makeup=6'},aresample=${Math.round(SOUND_RATE)}:filter_size=64`, '-f', 'f32le', '-']);
    const w = new Float32Array(length), got = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~3))); if (got.length < length - SOUND_RATE / 2) throw new Error('the sound is too short'); w.set(got.subarray(0, length));
      for (let i = 0; i < 200; i++) { w[i] *= i / 200; w[length - 1 - i] *= i / 200; } return w; };          // no click at a cut
    if (cutsOf(f).length === 1) wave = one(cutsOf(f)[0], length);
    else { wave = new Float32Array(length); let n = 0; for (const c of cutsOf(f)) { const a = Math.round((n / rate) * SOUND_RATE); n += many(c); const b = Math.min(length, Math.round((n / rate) * SOUND_RATE)); wave.set(one(c, b - a), a); } }
  } else if (how.medley) {                                  // several tunes in turn, each `seconds` long, until the film ends
    wave = new Float32Array(length); for (let at = 0, i = 0; at < length; i++) { const t = how.medley[i % how.medley.length], w = play(t, Math.round(t.seconds * SOUND_RATE), SOUND_RATE).subarray(0, length - at); wave.set(w, at); at += w.length; }
    const fade = Math.min(length, SOUND_RATE * 2); for (let i = 0; i < fade; i++) wave[length - 1 - i] *= i / fade;
  } else wave = play(how.tune, length, SOUND_RATE);
  if (how.bangs) {                                          // where the picture suddenly goes white
    const light = frames(f, 1, 1, 'gray', 1).map((p) => p[0]), at = []; light.forEach((v, i) => { if (i && v - light[i - 1] > 25 && !(i - at.at(-1) < 4)) at.push(i); });
    bangs(wave, SOUND_RATE, at.map((i) => i / rate)); console.log(`${f.id}: ${at.length} gunshots`);
  }
  const v = toLevels(wave), out = Buffer.alloc(Math.ceil(length / 2)); v.forEach((l, i) => { out[i >> 1] |= i & 1 ? l : l << 4; });
  fs.writeFileSync(reelPath(f, 'sound'), out); return `${(length / SOUND_RATE).toFixed(1)} s of sound`;
}

// A programme guide: a card for each film in its session, saying how soon it starts, and a few seconds of it
async function guide(f, look) {
  const s = SCREENS[look], long = (g) => (fs.statSync(reelPath(g, 'blocks')).size - 4) / SCREENS.blocks.size, SHOW = rate * 3, CLIP = rate * 4;
  const coming = sessions.find((q) => q.films[0] === f.id).films.slice(1).map((id) => films.find((g) => g.id === id)), out = []; let starts = coming.length * (SHOW + CLIP);
  for (const g of coming) {
    const wait = Math.round((starts - out.length) / rate / 60), n = long(g), fd = fs.openSync(reelPath(g, look)), clip = Buffer.alloc(s.size * CLIP), from = Math.max(CARD, Math.min(n - CLIP, CARD + Math.round((g.clip ?? ((n - CARD) / rate) * 0.4) * rate)));
    out.push(...Array(SHOW).fill(packPicture(s, await card(g, s, g.card, [wait < 1 ? 'SOON' : `IN ${wait} MIN`]))));
    fs.readSync(fd, clip, 0, clip.length, 4 + from * s.size); fs.closeSync(fd); out.push(...split(clip, s.size)); starts += n;
  }
  return out;
}

if (!isMainThread) {
  const f = films.find((g) => g.id === workerData.film), look = workerData.look, start = Date.now(); let said;
  if (look === 'sound') said = await sound(f);
  else {
    const s = SCREENS[look], title = packPicture(s, f.guide ? await card(f, s, f.card, []) : await card(f, s)); let pics = f.guide ? await guide(f, look) : (await pictures(f, look)).map((p) => packPicture(s, p));
    if (f.scenes) { const told = []; let n = 0; for (const { say, cut } of f.scenes) { if (say) told.push(...Array(SAY).fill(packPicture(s, await card(f, s, say.slice(0, 2), say.slice(2))))); told.push(...pics.slice(n, (n += many(cut)))); } pics = told; }
    fs.writeFileSync(reelPath(f, look), Buffer.concat([Buffer.from(MAGIC), ...Array(CARD).fill(title), ...pics])); said = pics.length + ' pictures';
  }
  parentPort.postMessage(`${look}/${f.id}: ${said}, made in ${((Date.now() - start) / 1000).toFixed(0)} s`);
} else {
  const WORDS = ['guides', 'no-guides'], given = process.argv.slice(2), args = given.filter((a) => !WORDS.includes(a)), all = [...screens.map((s) => s.id), 'sound'], looks = all.filter((l) => args.includes(l)), ids = films.map((f) => f.id).filter((i) => args.includes(i));
  const wrong = args.find((a) => !all.includes(a) && !films.some((f) => f.id === a)); if (wrong) throw new Error('no film or screen called ' + wrong);
  const guides = given.includes('no-guides') ? [] : films.filter((f) => f.guide), chosen = given.includes('guides') ? [] : films.filter((f) => !f.guide && (!ids.length || ids.includes(f.id))), want = all.filter((l) => !looks.length || looks.includes(l));
  for (const d of ['films', ...want.map((l) => 'reels/' + l)]) fs.mkdirSync(path.join(d !== 'films' && [...chosen, ...guides].some((f) => f.stamp) ? DATA : top, d), { recursive: true });
  for (const f of chosen) if (f.from && !f.file && !f.video && !fs.existsSync(fileOf(f))) {
    const r = await fetch(f.from, { headers: { 'User-Agent': 'generic-client/1.0' } }); if (!r.ok) throw new Error(f.from + ' ' + r.status);
    const got = fileOf(f) + '.part'; fs.writeFileSync(got, Buffer.from(await r.arrayBuffer()));
    if (f.from.endsWith('.zip')) fs.writeFileSync(got, run('unzip', ['-p', got, '*.mp4'])); fs.renameSync(fileOf(f) + '.part', fileOf(f));
  }
  const work = async (jobs) => { const next = async () => { for (let j; (j = jobs.shift());) await new Promise((done, no) => { const w = new Worker(new URL(import.meta.url), { workerData: j }); w.on('message', (m) => { console.log(m); }); w.on('error', no); w.on('exit', done); }); }; await Promise.all(Array.from({ length: 5 }, next)); };
  await work(chosen.flatMap((f) => want.filter((l) => l !== 'sound').map((look) => ({ film: f.id, look }))));
  const seen = want.filter((l) => l !== 'sound'); if (seen.length) await work(guides.flatMap((f) => seen.map((look) => ({ film: f.id, look }))));
  if (want.includes('sound')) await work([...chosen, ...guides].filter((f) => f.sound).map((f) => ({ film: f.id, look: 'sound' })));   // last, as it is as long as the pictures
}
