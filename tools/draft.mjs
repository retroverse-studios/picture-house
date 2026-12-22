// Works out how to show a film from the file alone: its title, title card, length, crop and colours.
// Anything in the .json file beside the film is used instead.
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export const LONGEST = 12 * 60, PIECES = 8, PIECE = 45;     // a film longer than this is shown as eight pieces of 45 seconds
const run = (what, args) => { const r = spawnSync(what, args, { maxBuffer: 1 << 28 }); if (r.error) throw r.error; return r; };

export const slug = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'film';
export function named(file) {
  const name = path.basename(file, path.extname(file)).replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim(), m = name.match(/^(.+?)\s*[([](\d{4})[)\]]/);
  return m ? { title: m[1].trim(), year: Number(m[2]) } : { title: name };
}
// Two lines of up to ten letters. A small word at the front goes first if there is no room, then whatever is left over
export function cardOf(title) {
  const words = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/&/g, 'AND').replace(/['’]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  const fit = (list) => { const out = ['']; for (const w of list) { const word = w.slice(0, 10), l = out.at(-1); if (!l) out[out.length - 1] = word; else if ((l + ' ' + word).length <= 10) out[out.length - 1] += ' ' + word; else out.push(word); } return out; };
  let lines = fit(words); if (lines.length > 2 && /^(THE|A|AN)$/.test(words[0])) lines = fit(words.slice(1));
  return lines.slice(0, 2).filter(Boolean).length ? lines.slice(0, 2) : ['FILM'];
}
export function cutsFor(long) {
  if (long <= LONGEST) return [[0, long]];
  const from = long * 0.04, step = (long * 0.9 - PIECE) / (PIECES - 1); return Array.from({ length: PIECES }, (_, i) => [Math.round(from + i * step), PIECE]);
}
export function draft(file, { extra = {}, medley }) {
  const info = JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]).stdout.toString() || '{}'), v = info.streams?.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic), a = info.streams?.find((s) => s.codec_type === 'audio');
  if (!v) throw new Error('there is no picture in this file');
  const all = [info.format.duration, v.duration, a?.duration].map(Number).filter((n) => n > 0), long = Math.floor((Math.min(...all) - 0.3) * 10) / 10; if (!(long > 1)) throw new Error('this film is too short');
  const moments = [0.1, 0.25, 0.4, 0.55, 0.7, 0.85].map((p) => (long * p).toFixed(1));
  // The black borders: the most of the frame that is ever lit
  let x0 = v.width, y0 = v.height, x1 = 0, y1 = 0;
  for (const t of moments) { const m = [...run('ffmpeg', ['-ss', t, '-i', file, '-t', '2', '-an', '-vf', 'cropdetect=30:2:0', '-f', 'null', '-']).stderr.toString().matchAll(/crop=(\d+):(\d+):(\d+):(\d+)/g)].at(-1); if (m) { const [w, h, x, y] = m.slice(1).map(Number); if (w > 0 && h > 0) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); } } }
  if (x1 - x0 < v.width / 2 || y1 - y0 < v.height / 2) { x0 = y0 = 0; x1 = v.width; y1 = v.height; }
  // The middle of what is left, 10 wide to 7 high, as seen: some films have dots that are not square
  const [n, d] = (v.sample_aspect_ratio ?? '1:1').split(':').map(Number), dot = n > 0 && d > 0 ? n / d : 1; let w = x1 - x0, h = y1 - y0; if ((w * dot) / h > 10 / 7) w = (h * 10) / 7 / dot; else h = (w * dot * 7) / 10;
  const crop = [w, h, x0 + (x1 - x0 - w) / 2, y0 + (y1 - y0 - h) / 2].map((q) => Math.floor(q / 2) * 2).join(':');
  // Its colours. One hue all over is an old tint or a faded print, and shows better as grey
  let sum = 0, cx = 0, cy = 0, light = 0, dots = 0;
  for (const t of moments) { const px = run('ffmpeg', ['-v', 'error', '-ss', t, '-i', file, '-frames:v', '1', '-vf', `crop=${crop},scale=32:22:flags=area`, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-']).stdout; for (let i = 0; i + 2 < px.length; i += 3) { const [r, g, b] = [px[i], px[i + 1], px[i + 2]], p = r - (g + b) / 2, q = ((g - b) * Math.sqrt(3)) / 2; sum += Math.hypot(p, q); cx += p; cy += q; light += 0.3 * r + 0.59 * g + 0.11 * b; dots++; } }
  if (!dots) throw new Error('no pictures could be read'); const strong = sum / dots, one = sum ? Math.hypot(cx, cy) / sum : 1, colour = strong > 9 && one < 0.93, dark = light / dots < 75;
  const who = { ...named(file), ...extra }, looks = ['Sunset', 'Orange', 'Violet', 'Blue', 'Green', 'Red'], pick = [...who.title].reduce((s, c) => s + c.codePointAt(0), 0);
  const filter = (colour ? '' : 'hue=s=0,') + (dark ? 'eq=gamma=1.3,' : '');
  const f = { card: cardOf(who.title), look: colour ? looks[pick % looks.length] : 'Silver', hue: colour ? 'all' : 0, ink: colour ? 'Orange on black' : 'White on black', ...(colour ? { colour: 1.4 } : {}), contrast: colour ? 0.1 : 0.35, crop, ...(filter ? { filter } : {}), cuts: cutsFor(long), ...who };
  if (f.scenes) delete f.cuts;
  const bad = (f.scenes?.map((s) => s.cut) ?? f.cuts).find((c) => !Array.isArray(c) || !(c[0] >= 0) || !(c[1] > 0) || c[0] + c[1] > long + 0.5); if (bad) throw new Error(`the cut ${JSON.stringify(bad)} is not in the film, which is ${long} seconds long`);
  // A silent film's music was added later and may belong to someone, so it gets our piano unless its file says "own"
  const how = typeof extra.sound === 'string' ? extra.sound : extra.sound ? 'set' : a && !(who.year < 1929) ? 'own' : 'piano';
  if (how === 'own') { if (!a) throw new Error('its .json asks for its own sound, and it has none'); f.sound = { name: "The film's own sound", music: true }; } else if (how === 'piano') f.sound = { name: 'A medley of old tunes on the piano', medley }; else if (how === 'none') delete f.sound; else if (how !== 'set') throw new Error('sound can be "own", "piano" or "none"');
  return { entry: f, seen: { long, colour, strong: +strong.toFixed(1), one: +one.toFixed(2), light: Math.round(light / dots) } };
}
