// Watches the data folder and puts what it finds on the programme. One folder for each show:
//   data/early-show/   data/matinee/   data/late-show/
// Drop in "Some Film (1931).mp4". Its reels are made and it joins, usually a few minutes later. Take the
// file away and it leaves. A file "Some Film (1931).json" beside it can say more; see the README.
// A film longer than ten minutes is shown in parts, one a day. Only today's part and tomorrow's are made, and
// yesterday's is cleared away, so a long film takes no more room than a short one. After the last it starts again.
// When the screens or the lift for dark scenes change, the films already here are made again, one at a time, and each
// goes on playing as it was until its new reels are ready.
//   node tools/drop.mjs          keeps watching
//   node tools/drop.mjs once     does what is waiting, then stops
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { TOP, DATA, programme, originalPath, hasOriginal, sourceOf } from '../src/library.js';
import { LIFTED } from '../../film-to-atari/src/lift.js';
import { draft, slug, named } from './draft.mjs';

const LIBRARY = path.join(DATA, 'library.json'), SERIES = path.join(DATA, 'series.json'), NEXT = path.join(DATA, 'library.next.json'), TROUBLE = path.join(DATA, 'problems.txt'), once = process.argv.includes('once'), WAIT = 10000;
const start = JSON.parse(fs.readFileSync(path.join(TOP, 'programme.json'))), shows = start.sessions.map((s) => s.id), taken = new Set(start.films.map((f) => f.id)), medley = start.films.find((f) => f.id === 'general').sound.medley;
const VIDEO = /\.(mp4|m4v|mkv|webm|ogv|avi|mov|mpe?g)$/i, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), sign = (p) => { const s = fs.statSync(p, { throwIfNoEntry: false }); return s ? `${s.size}:${Math.round(s.mtimeMs)}` : ''; };
const say = (t) => console.log(`${new Date().toTimeString().slice(0, 8)} ${t}`), read = (p) => { try { return JSON.parse(fs.readFileSync(p)); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
for (const s of shows) fs.mkdirSync(path.join(DATA, s), { recursive: true });

// The house's day starts with its first show, by its own clock
const today = () => process.env.DAY ? Number(process.env.DAY) : Math.floor((Date.now() + (start.zone.hours - start.sessions[0].from) * 3600000) / 86400000);
// A film that stands in for a starter film borrows the way that one was set up. A tune is made to last as long as its film, so a long film gets several
function like(id, source) { const g = start.films.find((f) => f.id === id); if (!g) throw new Error(`no starter film called "${id}"`); const keep = Object.fromEntries(Object.entries(g).filter(([k]) => !['id', 'from', 'file', 'cuts', 'start', 'length', 'scenes', 'clip', 'strip', 'times', 'photo', 'crop'].includes(k))); if (g.crop && source === g.from) keep.crop = g.crop; keep.filter = ''; if (keep.sound) keep.sound = { ...keep.sound, bangs: undefined }; return keep; }
const tunes = (f) => { const long = f.cuts?.[0][1] ?? 0, t = f.sound?.tune; return t && long > 120 ? { ...f, sound: { name: `${f.sound.name.split(',')[0]}, and other old tunes`, medley: [{ ...t, seconds: 45 }, ...medley.filter((m) => m.melody !== t.melody)] } } : f; };

// What is in the folders: the same file name in two folders is one film, in two shows
function look() {
  const found = new Map();
  for (const show of shows) for (const name of fs.readdirSync(path.join(DATA, show)).sort()) {
    if (name.startsWith('.') || !VIDEO.test(name)) continue;
    const video = path.join(show, name), notes = video.replace(/\.[^.]+$/, '.json'), base = slug(Object.values(named(name)).join(' ')), id = taken.has(base) ? base + '-2' : base;
    if (found.has(id)) { if (!found.get(id).shows.includes(show)) found.get(id).shows.push(show); } else found.set(id, { id, video, notes, shows: [show], mark: sign(path.join(DATA, video)) + '|' + sign(path.join(DATA, notes)) });
  }
  return [...found.values()];
}
const reels = (args, LIBRARY = NEXT) => { const r = spawnSync(process.execPath, [path.join(TOP, 'tools/make-reels.mjs'), ...args], { env: { ...process.env, DATA, LIBRARY }, encoding: 'utf8', maxBuffer: 1 << 26 }); if (r.status !== 0) throw new Error((r.stderr.match(/Error[^\n]*: .*/) ?? [r.stderr.trim().split('\n').at(-1) || 'the reels could not be made'])[0]); };
// What the reels were made with: the screens, and which lift. A film's own say on the lift counts
const madeWith = (f) => [...start.screens.map((s) => s.id), ...(start.lift && f.lift !== false && !f.lines ? ['lift ' + LIFTED] : [])].join(), tired = new Set();   // films that could not be made again
const failed = new Map();                                  // films that would not go, until their file changes
function change(found) {
  const was = read(LIBRARY) ?? { films: [], sessions: {} }, series = read(SERIES) ?? {}, day = today(), stamp = Date.now().toString(36), films = [], problems = [];
  const write = (list) => fs.writeFileSync(NEXT, JSON.stringify({ stamp, films: list, sessions: Object.fromEntries(shows.map((s) => [s, found.filter((f) => f.shows.includes(s)).map((f) => list.find((g) => g.film === f.id)?.id).filter(Boolean)])) }, null, 1));
  const keepSeries = () => { fs.writeFileSync(SERIES + '.new', JSON.stringify(series, null, 1)); fs.renameSync(SERIES + '.new', SERIES); };
  const partOf = (f, k) => { const { entry, parts } = series[f.id]; return tunes({ ...entry, id: `${f.id}-part-${k + 1}`, title: `${entry.title}, part ${k + 1} of ${parts.length}`, small: [`PART ${k + 1}`, `OF ${parts.length}`], cuts: [parts[k]], part: k + 1, parts: parts.length }); };
  const make = (f, entry, list) => { const began = Date.now(), whole = { ...entry, film: f.id, stamp, video: f.video, mark: f.mark, made: madeWith(entry) }; write([...list, whole]); reels([whole.id, 'no-guides']); say(`${whole.title}: ready, in ${Math.round((Date.now() - began) / 1000)} s`); return whole; };
  let turns = once ? Infinity : 1;                         // one a round, so that a new film never waits long
  const again = (f, g, list) => {
    if (g.made === madeWith(g) || !turns || tired.has(`${g.id}.${g.stamp}`)) return g; turns--;
    try { const { film, stamp: before, video, mark, made, ...entry } = g, fresh = make(f, entry, list), from = originalPath(g); if (fs.existsSync(from)) fs.copyFileSync(from, originalPath(fresh)); return fresh; } catch (e) { tired.add(`${g.id}.${g.stamp}`); say(`${g.title}: stays as it was. ${e.message}`); return g; }
  };
  for (const id in series) if (!found.some((f) => f.id === id && f.mark === series[id].mark)) delete series[id];
  for (const f of found) {
    const s = series[f.id], k = s && (day - s.began) % s.parts.length, old = was.films.find((g) => (g.film ?? g.id) === f.id && g.mark === f.mark && (!s || g.part === k + 1)); if (old) { films.push(again(f, { film: f.id, ...old }, films)); continue; }
    if (s?.next?.part === k + 1) { films.push(s.next); say(`${s.next.title}: on today`); continue; }
    if (failed.get(f.id)?.mark === f.mark) { problems.push(`${f.video}: ${failed.get(f.id).why}`); continue; }
    try {
      say(`${f.video}: working on it`); let extra; try { extra = read(path.join(DATA, f.notes)) ?? {}; } catch (e) { throw new Error('its .json file has a mistake: ' + e.message); }
      if (!s) { const { entry, parts } = draft(path.join(DATA, f.video), { extra: { ...(extra.instead ? like(extra.instead, extra.source) : {}), ...extra }, medley }); delete entry.source; if (!parts) { films.push(make(f, tunes({ ...entry, id: f.id }), films)); continue; } series[f.id] = { mark: f.mark, began: day, entry, parts }; say(`${entry.title}: ${parts.length} parts, of ${parts.map(([, l]) => (l / 60).toFixed(1)).join(', ')} minutes`); }
      films.push(make(f, partOf(f, (day - series[f.id].began) % series[f.id].parts.length), films)); keepSeries();
    } catch (e) { failed.set(f.id, { mark: f.mark, why: e.message }); problems.push(`${f.video}: ${e.message}`); say(`${f.video}: left out. ${e.message}`); }
  }
  if (problems.length) fs.writeFileSync(TROUBLE, problems.join('\n') + '\n'); else fs.rmSync(TROUBLE, { force: true });
  const key = (l) => JSON.stringify([l.films.map((f) => [f.id, f.mark, f.stamp]), l.sessions]); write(films); const next = read(NEXT);
  const changed = !(key({ films: was.films, sessions: Object.fromEntries(shows.map((s) => [s, was.sessions[s] ?? []])) }) === key(next));
  if (!changed) fs.rmSync(NEXT);
  else { reels(['guides']); fs.renameSync(NEXT, LIBRARY); say(`The programme has ${films.length} added film${films.length === 1 ? '' : 's'}`); }
  // Tomorrow's parts, made ahead so that the day can change at once
  let more = 0; for (const f of found) { const s = series[f.id]; if (!s || !films.some((g) => g.film === f.id)) continue; const k = (day + 1 - s.began) % s.parts.length; if (s.next?.part === k + 1) { const fresh = again(f, s.next, films); fs.rmSync(NEXT, { force: true }); if (fresh !== s.next) { s.next = fresh; more++; } continue; } try { s.next = make(f, partOf(f, k), films); more++; } catch (e) { say(`${f.video}: tomorrow's part would not go. ${e.message}`); } finally { fs.rmSync(NEXT, { force: true }); } }
  if (more || JSON.stringify(series) !== JSON.stringify(read(SERIES) ?? {})) keepSeries(); else if (!changed) return;
  // Reels that nothing uses any more, except the last set: a server may still be playing it
  const guides = start.films.filter((f) => f.guide), keep = new Set([...films, ...was.films, ...Object.values(series).map((s) => s.next).filter(Boolean), ...[was, read(LIBRARY)].flatMap((l) => guides.map((g) => ({ id: g.id, stamp: l?.stamp })))].map((f) => `${f.id}.${f.stamp}`));
  for (const l of fs.readdirSync(path.join(DATA, 'reels'))) { const d = path.join(DATA, 'reels', l); if (fs.statSync(d).isDirectory()) for (const n of fs.readdirSync(d)) { const s = n.match(/^([a-z0-9-]+\.[a-z0-9]+)\.(reel|snd)$/)?.[1]; if (s && !keep.has(s)) fs.rmSync(path.join(d, n)); } }
  const d = path.join(DATA, 'originals'); if (fs.existsSync(d)) for (const n of fs.readdirSync(d)) { const s = n.match(/^([a-z0-9-]+\.[a-z0-9]+)\.mp4$/)?.[1]; if (s && !keep.has(s)) fs.rmSync(path.join(d, n)); }
}
// The original films as video, for any on the programme that have none yet. A starter film's own file is fetched by
// tools/fetch-films.mjs, and let go once it is used
const without = new Set();
function originals() {
  for (const f of programme().films) {
    if (!hasOriginal(f) || without.has(f.id) || fs.existsSync(originalPath(f)) || (!f.video && !fs.existsSync(sourceOf(f)))) continue;
    try { reels([f.id, 'original', 'no-guides'], LIBRARY); say(`${f.title}: the original is ready`); if (!f.video && sourceOf(f).startsWith(path.join(DATA, 'starters'))) fs.rmSync(sourceOf(f)); } catch (e) { without.add(f.id); say(`${f.title}: no original. ${e.message}`); }
  }
}
say(`Watching ${DATA}`);
for (let before = null; ;) {
  const found = look(), now = JSON.stringify(found);       // a file still being copied is not the same twice running
  if (now === before) { try { change(found); originals(); } catch (e) { say('Trouble: ' + e.message); if (once) process.exit(1); } if (once) break; }
  before = now; await sleep(once ? 2000 : WAIT);
}
