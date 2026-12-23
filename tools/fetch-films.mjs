// Keeps the drop folders in step with a list of films: downloads what is new, and takes away what has left the list.
// The lists are films.txt in this repo, and data/films.txt for films you add where the picture house runs.
//   node tools/fetch-films.mjs          looks once a day (hourly while something is wrong), and within a minute of a list being changed
//   node tools/fetch-films.mjs once     looks now, then stops
//   node tools/fetch-films.mjs check    says what it would do, and does nothing
// The converter (tools/drop.mjs) does the rest. It has no network of its own, so the two run side by side.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { TOP, DATA, originalPath, hasOriginal, sourceOf } from '../src/library.js';
import { AGENT, addressOf, copyOf, download } from './archive.mjs';

const start = JSON.parse(fs.readFileSync(path.join(TOP, 'programme.json'))), shows = start.sessions.map((s) => s.id), LISTS = process.env.FILMS ? [process.env.FILMS] : [path.join(TOP, 'films.txt'), path.join(DATA, 'films.txt')];
const KEPT = path.join(DATA, 'fetched.json'), TROUBLE = path.join(DATA, 'problems-list.txt'), MOST = Number(process.env.MOST_MB ?? 2000) * 1e6, how = process.argv[2], VIDEO = /\.(mp4|m4v|mkv|webm|ogv|avi|mov|mpe?g)$/i, DAY = 86400000, HOUR = 3600000;
const say = (t) => console.log(`${new Date().toTimeString().slice(0, 8)} ${t}`), clean = (s) => s.replace(/[/\\:*?"<>|\x00-\x1f]+/g, ' ').replace(/^[. ]+/, '').replace(/\s+/g, ' ').trim().slice(0, 90);

// One film a line:   show | address | Title (Year) | by Someone | sound piano | page https://... | instead of duck | cut 60 400
export function parse(text, from = 'the list') {
  const films = [], wrong = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || line.trim().startsWith('#')) return; const [where, address, ...rest] = line.split('|').map((s) => s.trim()), f = { shows: where.split(',').map((s) => s.trim().toLowerCase().replace(/^the /, '').replace(/\s+/g, '-')), address, notes: {} };
    try {
      const odd = f.shows.find((s) => !shows.includes(s)); if (odd !== undefined) throw new Error(`no show called "${odd}". There are ${shows.join(', ')}`); if (new URL(address ?? '').protocol !== 'https:') throw new Error('the address must start with https://');
      for (const w of rest) {
        const m = w.match(/^(by|sound|page|instead of|cut)\s+(.+)$/i), k = m?.[1].toLowerCase(), v = m?.[2];
        if (!m) { if (!w) continue; if (f.notes.title) throw new Error(`"${w}" is not something I know`); const t = w.match(/^(.+?)\s*\((\d{4})\)$/); f.notes.title = t ? t[1] : w; if (t) f.notes.year = Number(t[2]); }
        else if (k === 'instead of') { if (!start.films.some((g) => g.id === v && !g.guide)) throw new Error(`no starter film called "${v}"`); f.notes.instead = v; }
        else if (k === 'cut') { const c = v.split(/\s+/).map(Number); if (c.length !== 2 || !(c[0] >= 0) || !(c[1] > c[0])) throw new Error('a cut is two times in seconds, from and to'); f.notes.keep = c; }
        else f.notes[k] = v;
      }
      if (films.some((g) => g.address === address)) throw new Error('this film is on the list twice'); films.push(f);
    } catch (e) { wrong.push(`${path.basename(from)}, line ${i + 1}: ${e.code === 'ERR_INVALID_URL' ? 'there is no web address' : e.message}`); }
  }); return { films, wrong };
}
// A slow download does not hold up the rest: three go at a time
const three = async (list, work) => { const left = [...list]; await Promise.all([1, 2, 3].map(async () => { while (left.length) await work(left.shift()); })); };
const read = () => { const out = { films: [], wrong: [] }; for (const l of LISTS) if (fs.existsSync(l)) { const { films, wrong } = parse(fs.readFileSync(l, 'utf8'), l); out.films.push(...films.filter((f) => !out.films.some((g) => g.address === f.address))); out.wrong.push(...wrong); } return out; };

function unzip(part) { const r = spawnSync('unzip', ['-p', part, '*.mp4'], { maxBuffer: 1 << 30 }); fs.rmSync(part); if (r.status !== 0 || !r.stdout.length) throw new Error('there is no film in that zip file'); fs.writeFileSync(part, r.stdout); }
// The starter films come as reels only. Their own files are needed once, to make the Original screen
async function starters(listed) {
  const wrong = [];
  await three(start.films, async (f) => { if (hasOriginal(f) && f.from && !listed.some((g) => g.notes.instead === f.id) && !fs.existsSync(originalPath(f)) && !fs.existsSync(sourceOf(f))) try {
    const to = path.join(DATA, 'starters', path.basename(sourceOf(f))), part = to + '.part', { bavail, bsize } = fs.statfsSync(DATA); fs.mkdirSync(path.dirname(to), { recursive: true }); say(`${f.title}: downloading the original`); await download(f.from, part, Math.min(MOST, bavail * bsize - 2e9)); if (/\.zip$/.test(f.from)) unzip(part); fs.renameSync(part, to);
  } catch (e) { wrong.push(`${f.title}, the original: ${e.message}`); } }); return wrong;
}
async function get(f) {
  const starter = start.films.find((g) => g.id === f.notes.instead), notes = { ...f.notes }, id = f.address.match(/^https:\/\/archive\.org\/details\/([^/?#]+)/)?.[1]; let from = f.address;
  if (id) { const c = await copyOf(decodeURIComponent(id)); if (!c) throw new Error('there is no film there that I can use'); from = addressOf(decodeURIComponent(id), c.file); notes.page ??= f.address; if (!starter) { notes.title ??= c.title.replace(/\s+[([]?\s*(1[89]|20)\d\d[)\]]?\s*$/, ''); notes.year ??= c.year; notes.by ??= c.by; } }
  if (starter) { notes.title ??= starter.title; notes.year ??= starter.year; notes.by ??= starter.by; notes.page ??= starter.page; } notes.title ??= decodeURIComponent(path.basename(new URL(from).pathname)).replace(/\.[^.]+$/, '').replace(/_/g, ' '); notes.source = f.address;
  let ext = path.extname(new URL(from).pathname).toLowerCase(); const zip = ext === '.zip'; if (zip) ext = '.mp4'; if (!VIDEO.test(ext)) throw new Error('that address is a page or some other file, not a film');
  const name = `${clean(notes.title)}${notes.year ? ` (${notes.year})` : ''}`, to = path.join(DATA, f.shows[0], name + ext), part = path.join(DATA, f.shows[0], `.${name}.part`); // A copy you put there yourself, under the same name, is as good as a download
  const yours = fs.readdirSync(path.join(DATA, f.shows[0])).find((n) => !n.startsWith('.') && VIDEO.test(n) && n.replace(/\.[^.]+$/, '').toLowerCase() === name.toLowerCase()); if (yours) { const e = path.extname(yours), n = yours.slice(0, -e.length), own = path.join(DATA, f.shows[0], n + '.json'); let said = {}; try { said = JSON.parse(fs.readFileSync(own)); } catch { /* it has no notes yet */ } return { name: n, ext: e, notes: { ...notes, ...said }, to: path.join(DATA, f.shows[0], yours) }; }
  const mine = starter?.from === f.address && sourceOf(starter);
  if (mine && fs.existsSync(mine)) { fs.copyFileSync(mine, part); if (mine.startsWith(path.join(DATA, 'starters'))) fs.rmSync(mine); }   // the starter films' own files, if they are here already
  else {
    const { bavail, bsize } = fs.statfsSync(DATA), free = bavail * bsize; say(`${name}: downloading`); await download(from, part, Math.min(MOST, free - 2e9));
    if (zip) unzip(part);
  }
  return { name, ext, notes, part, to };
}
const put = (from, to) => { fs.rmSync(to, { force: true }); try { fs.linkSync(from, to); } catch { fs.copyFileSync(from, to); } };
export async function look() {
  const { films, wrong } = read(), kept = fs.existsSync(KEPT) ? JSON.parse(fs.readFileSync(KEPT)) : {}, save = () => { fs.writeFileSync(KEPT + '.new', JSON.stringify(kept, null, 1)); fs.renameSync(KEPT + '.new', KEPT); }, file = (k, s, e = k.ext) => path.join(DATA, s, k.name + e);
  if (how === 'check') { for (const f of films) console.log(`${kept[f.address] ? 'have  ' : 'fetch '} ${f.shows.join(', ')}: ${f.notes.title ?? f.notes.instead ?? f.address}`); for (const [a, k] of Object.entries(kept)) if (!films.some((f) => f.address === a)) console.log(`remove ${k.name}`); wrong.forEach((w) => console.log(w)); return; }
  for (const s of shows) fs.mkdirSync(path.join(DATA, s), { recursive: true });
  await three(films, async (f) => { try {
    let k = kept[f.address], line = JSON.stringify(f.notes); const got = k && k.shows.find((s) => fs.existsSync(file(k, s)));
    if (!got) { const g = await get(f); for (const s of f.shows) fs.writeFileSync(path.join(DATA, s, g.name + '.json'), JSON.stringify(g.notes, null, 2) + '\n'); if (g.part) fs.renameSync(g.part, g.to); else say(`${g.name}: using the copy that is already here`); k = kept[f.address] = { name: g.name, ext: g.ext, shows: [f.shows[0]], line }; for (const s of f.shows.slice(1)) put(g.to, file(k, s)); k.shows = f.shows; save(); if (g.part) say(`${g.name}: here, ${Math.round(fs.statSync(g.to).size / 1e6)} MB`); return; }
    for (const s of f.shows) if (!fs.existsSync(file(k, s))) { fs.copyFileSync(file(k, got, '.json'), file(k, s, '.json')); put(file(k, got), file(k, s)); say(`${k.name}: also in ${s}`); }
    for (const s of k.shows) if (!f.shows.includes(s)) { fs.rmSync(file(k, s), { force: true }); fs.rmSync(file(k, s, '.json'), { force: true }); say(`${k.name}: no longer in ${s}`); } k.shows = f.shows;
    if (k.line !== line) { for (const s of f.shows) { const was = JSON.parse(fs.readFileSync(file(k, s, '.json'))), old = JSON.parse(k.line); for (const w in old) if (!(w in f.notes)) delete was[w]; fs.writeFileSync(file(k, s, '.json'), JSON.stringify({ ...was, ...f.notes }, null, 2) + '\n'); } k.line = line; say(`${k.name}: its line has changed`); } save();
  } catch (e) { wrong.push(`${f.notes.title ?? f.notes.instead ?? f.address}: ${e.message}`); } });
  // A film that leaves the list is put aside, not deleted. An empty or missing list, or one with a mistake in it, takes nothing away
  if (films.length && !wrong.length) for (const [a, k] of Object.entries(kept)) if (!films.some((f) => f.address === a)) { const aside = path.join(DATA, 'removed'); fs.mkdirSync(aside, { recursive: true }); for (const s of k.shows) for (const e of [k.ext, '.json']) if (fs.existsSync(file(k, s, e))) fs.renameSync(file(k, s, e), path.join(aside, k.name + e)); delete kept[a]; save(); say(`${k.name}: off the list, and now in data/removed`); }
  wrong.push(...await starters(films));
  if (wrong.length) { fs.writeFileSync(TROUBLE, wrong.join('\n') + '\n'); wrong.forEach((w) => say(w)); } else fs.rmSync(TROUBLE, { force: true }); return wrong;
}
if (process.argv[1] === import.meta.filename) {
  if (how && !['once', 'check'].includes(how)) throw new Error('once, check, or nothing'); const sign = () => LISTS.map((l) => fs.statSync(l, { throwIfNoEntry: false })?.mtimeMs).join(); fs.mkdirSync(DATA, { recursive: true });
  if (how) { const wrong = await look(); if (wrong?.length) process.exitCode = 1; } else { say(`Following ${LISTS.join(' and ')}`); for (let was = '', at = 0, rest = DAY; ; await new Promise((r) => setTimeout(r, 60000))) { const s = sign(); if (s !== was || Date.now() - at > rest) { was = s; at = Date.now(); try { rest = (await look())?.length ? HOUR : DAY; } catch (e) { rest = HOUR; say('Trouble: ' + e.message); } } } }
}
