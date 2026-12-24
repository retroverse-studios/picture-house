// The programme: the starter films in this repo, and any films dropped into the data folder.
// The converter (tools/drop.mjs) lists dropped films in data/library.json once their reels are ready, and
// writes that file last, so whoever reads it never sees half a film:
//   { stamp, films: [{ id, stamp, title, ... }], sessions: { matinee: [ids] } }
// A film with `instead` takes the place of that starter film, wherever it was showing. Of a film in parts, only today's is listed.
// A stamp is part of a reel's file name. New reels get a new one, so old reels can play until the change.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCREENS, MAGIC } from './reel.js';

export const TOP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), DATA = process.env.DATA ? path.resolve(process.env.DATA) : path.join(TOP, 'data');
export const LIBRARY = process.env.LIBRARY ?? path.join(DATA, 'library.json');
export function programme() {
  const p = JSON.parse(fs.readFileSync(path.join(TOP, 'programme.json'))); let more = null;
  try { more = JSON.parse(fs.readFileSync(LIBRARY)); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  if (!more) return p;
  for (const f of p.films) if (f.guide) f.stamp = more.stamp;             // the guides show the dropped films too, so they are made again
  const swap = new Map(more.films.filter((f) => f.instead).map((f) => [f.instead, f.id])); p.films = p.films.filter((f) => !swap.has(f.id));
  p.films.push(...more.films.map((f) => ({ ...f, dropped: true }))); for (const s of p.sessions) s.films = [...new Set([...s.films.map((id) => swap.get(id) ?? id), ...(more.sessions[s.id] ?? [])])];
  return p;
}
// The original film as ordinary video, as long as its reels. Always in the data folder: they are too big for the repo
export const originalPath = (f) => path.join(DATA, 'originals', `${f.id}${f.stamp ? '.' + f.stamp : ''}.mp4`), hasOriginal = (f) => !f.guide && !f.photo && f.original !== false;
// A starter film's own file, if it is here
export const sourceOf = (f) => { const name = f.id + path.extname(new URL(f.from).pathname).replace('.zip', '.mp4'), here = path.join(TOP, 'films', name), there = path.join(DATA, 'starters', name); return !fs.existsSync(here) && fs.existsSync(there) ? there : here; };
// REELS: another place for the starter films' reels, to try something out beside the real ones
const reelIn = (f, folder) => path.join(f.stamp ? DATA : process.env.REELS ? path.resolve(process.env.REELS) : TOP, 'reels', folder, `${f.id}${f.stamp ? '.' + f.stamp : ''}.${folder === 'sound' ? 'snd' : 'reel'}`);
// Fine cells was called MovieCart until December 2026. Films dropped before then have their reels in a folder of that name
export const OLD = { 'fine-cells': 'moviecart' };
export const reelPath = (f, look) => { const here = reelIn(f, look), old = f.stamp && OLD[look] && reelIn(f, OLD[look]); return old && !fs.existsSync(here) && fs.existsSync(old) ? old : here; };
// The four-tone screens came later than the films dropped in before them. Until the converter has made such a film
// again, they show it as the screen they grew from does: the same picture in both turns
const BEFORE = { 'four-own': 'two-tone', 'fine-four': 'fine-cells' };
export function openReel(f, look) {
  const from = f.stamp && BEFORE[look] && !fs.existsSync(reelPath(f, look)) ? BEFORE[look] : look, { size } = SCREENS[from], times = SCREENS[look].size / size, fd = fs.openSync(reelPath(f, from));
  const piece = (at, long) => { const b = Buffer.alloc(long), got = fs.readSync(fd, b, 0, long, at); return got === long ? b : b.subarray(0, got); }, pictures = (fs.fstatSync(fd).size - 4) / size, close = () => fs.closeSync(fd);
  if (piece(0, 4).toString('latin1') !== MAGIC || !Number.isInteger(pictures)) { close(); throw new Error(`${from}/${f.id} is not a reel`); }
  return { pictures, close, read(at, count) { const b = piece(4 + at * size, Math.max(0, Math.min(count, pictures - at)) * size); return times === 1 ? b : Buffer.concat(Array.from({ length: (b.length / size) * times }, (_, i) => b.subarray(Math.floor(i / times) * size, (Math.floor(i / times) + 1) * size))); } };
}
