// Watches the data folder and puts what it finds on the programme. One folder for each show:
//   data/early-show/   data/matinee/   data/late-show/
// Drop in "Some Film (1931).mp4". Its reels are made and it joins, usually a few minutes later. Take the
// file away and it leaves. A file "Some Film (1931).json" beside it can say more; see the README.
//   node tools/drop.mjs          keeps watching
//   node tools/drop.mjs once     does what is waiting, then stops
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { TOP, DATA } from '../src/library.js';
import { SCREENS } from '../src/reel.js';
import { draft, slug, named } from './draft.mjs';

const LIBRARY = path.join(DATA, 'library.json'), NEXT = path.join(DATA, 'library.next.json'), TROUBLE = path.join(DATA, 'problems.txt'), once = process.argv.includes('once'), WAIT = 10000;
const start = JSON.parse(fs.readFileSync(path.join(TOP, 'programme.json'))), shows = start.sessions.map((s) => s.id), taken = new Set(start.films.map((f) => f.id)), medley = start.films.find((f) => f.id === 'general').sound.medley;
const VIDEO = /\.(mp4|m4v|mkv|webm|ogv|avi|mov|mpe?g)$/i, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), sign = (p) => { const s = fs.statSync(p, { throwIfNoEntry: false }); return s ? `${s.size}:${Math.round(s.mtimeMs)}` : ''; };
const say = (t) => console.log(`${new Date().toTimeString().slice(0, 8)} ${t}`), read = (p) => { try { return JSON.parse(fs.readFileSync(p)); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
for (const s of shows) fs.mkdirSync(path.join(DATA, s), { recursive: true });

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
const reels = (args) => { const r = spawnSync(process.execPath, [path.join(TOP, 'tools/make-reels.mjs'), ...args], { env: { ...process.env, DATA, LIBRARY: NEXT }, encoding: 'utf8', maxBuffer: 1 << 26 }); if (r.status !== 0) throw new Error((r.stderr.match(/Error[^\n]*: .*/) ?? [r.stderr.trim().split('\n').at(-1) || 'the reels could not be made'])[0]); };
const failed = new Map();                                  // films that would not go, until their file changes
function change(found) {
  const was = read(LIBRARY) ?? { films: [], sessions: {} }, stamp = Date.now().toString(36), films = [], problems = [];
  const write = (list) => fs.writeFileSync(NEXT, JSON.stringify({ stamp, films: list, sessions: Object.fromEntries(shows.map((s) => [s, found.filter((f) => f.shows.includes(s) && list.some((g) => g.id === f.id)).map((f) => f.id)])) }, null, 1));
  for (const f of found) {
    const old = was.films.find((g) => g.id === f.id && g.mark === f.mark); if (old) { films.push(old); continue; }
    if (failed.get(f.id)?.mark === f.mark) { problems.push(`${f.video}: ${failed.get(f.id).why}`); continue; }
    const began = Date.now();
    try {
      say(`${f.video}: working on it`); let extra; try { extra = read(path.join(DATA, f.notes)) ?? {}; } catch (e) { throw new Error('its .json file has a mistake: ' + e.message); }
      const { entry } = draft(path.join(DATA, f.video), { extra, medley }), whole = { ...entry, id: f.id, stamp, video: f.video, mark: f.mark };
      write([...films, whole]); reels([f.id, 'no-guides']); films.push(whole); say(`${f.video}: ready, in ${Math.round((Date.now() - began) / 1000)} s`);
    } catch (e) { failed.set(f.id, { mark: f.mark, why: e.message }); problems.push(`${f.video}: ${e.message}`); say(`${f.video}: left out. ${e.message}`); }
  }
  if (problems.length) fs.writeFileSync(TROUBLE, problems.join('\n') + '\n'); else fs.rmSync(TROUBLE, { force: true });
  const key = (l) => JSON.stringify([l.films.map((f) => [f.id, f.mark]), l.sessions]); write(films); const next = read(NEXT);
  if (key({ films: was.films, sessions: Object.fromEntries(shows.map((s) => [s, was.sessions[s] ?? []])) }) === key(next)) { fs.rmSync(NEXT); return; }
  reels(['guides']); fs.renameSync(NEXT, LIBRARY); say(`The programme has ${films.length} dropped film${films.length === 1 ? '' : 's'}`);
  // Reels that nothing uses any more, except the last set: a server may still be playing it
  const keep = new Set([stamp, was.stamp, ...films.map((f) => f.stamp), ...was.films.map((f) => f.stamp)]);
  for (const l of [...Object.keys(SCREENS), 'sound']) { const d = path.join(DATA, 'reels', l); if (fs.existsSync(d)) for (const n of fs.readdirSync(d)) { const s = n.match(/^[a-z0-9-]+\.([a-z0-9]+)\.(reel|snd)$/)?.[1]; if (s && !keep.has(s)) fs.rmSync(path.join(d, n)); } }
}
say(`Watching ${DATA}`);
for (let before = null; ;) {
  const found = look(), now = JSON.stringify(found);       // a file still being copied is not the same twice running
  if (now === before) { try { change(found); } catch (e) { say('Trouble: ' + e.message); if (once) process.exit(1); } if (once) break; }
  before = now; await sleep(once ? 2000 : WAIT);
}
