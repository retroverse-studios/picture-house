// The programme: the starter films in this repo, and any films dropped into the data folder.
// The converter (tools/drop.mjs) lists dropped films in data/library.json once their reels are ready, and
// writes that file last, so whoever reads it never sees half a film:
//   { stamp, films: [{ id, stamp, title, ... }], sessions: { matinee: [ids] } }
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
  p.films.push(...more.films.map((f) => ({ ...f, dropped: true }))); for (const s of p.sessions) s.films.push(...(more.sessions[s.id] ?? []));
  return p;
}
export const reelPath = (f, look) => path.join(f.stamp ? DATA : TOP, 'reels', look, `${f.id}${f.stamp ? '.' + f.stamp : ''}.${look === 'sound' ? 'snd' : 'reel'}`);
