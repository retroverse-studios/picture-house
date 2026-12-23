// The programme: the starter films in this repo, and any films dropped into the data folder.
// The converter (tools/drop.mjs) lists dropped films in data/library.json once their reels are ready, and
// writes that file last, so whoever reads it never sees half a film:
//   { stamp, films: [{ id, stamp, title, ... }], sessions: { matinee: [ids] } }
// A film with `instead` takes the place of that starter film, wherever it was showing. Of a film in parts, only today's is listed.
// A stamp is part of a reel's file name. New reels get a new one, so old reels can play until the change.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
export const originalPath = (f) => path.join(DATA, 'originals', `${f.id}${f.stamp ? '.' + f.stamp : ''}.mp4`), hasOriginal = (f) => !f.guide && !f.strip && f.original !== false;
// A starter film's own file, if it is here
export const sourceOf = (f) => { const name = f.id + path.extname(new URL(f.from).pathname).replace('.zip', '.mp4'), here = path.join(TOP, 'films', name), there = path.join(DATA, 'starters', name); return !fs.existsSync(here) && fs.existsSync(there) ? there : here; };
export const reelPath = (f, look) => path.join(f.stamp ? DATA : TOP, 'reels', look, `${f.id}${f.stamp ? '.' + f.stamp : ''}.${look === 'sound' ? 'snd' : 'reel'}`);
