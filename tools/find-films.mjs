// Looks for films in the Internet Archive and makes a list to choose from. Nothing is downloaded until you ask.
//   node tools/find-films.mjs list            the most watched of each kind that are marked public domain or free to use
//   node tools/find-films.mjs list cartoons 20
//   node tools/find-films.mjs search "space robots"
//   node tools/find-films.mjs pick AboutBan1935 lost_world  a list of your own, by the last part of each film's address
//   node tools/find-films.mjs get 3 late-show    downloads number 3 on the list into a show's folder, with its notes
// "Public domain" on the Archive is what the person who uploaded the film says. Check before you choose.
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { DATA } from '../src/library.js';

const LIST = path.join(DATA, 'shortlist.json'), AGENT = { headers: { 'User-Agent': 'generic-client/1.0' } }, OLD = new Date().getFullYear() - 96;
const FREE = '(licenseurl:*publicdomain* OR licenseurl:*licenses\\/by\\/*)';
export const KINDS = {
  cartoons: ['early-show', '(collection:classic_cartoons OR subject:(cartoon AND animation))'], silents: ['matinee', 'collection:silent_films'],
  documentaries: ['matinee', 'collection:prelinger AND NOT subject:advertising'], advertisements: ['matinee', 'collection:prelinger AND subject:advertising'],
  newsreels: ['matinee', 'title:"universal newsreel"'], features: ['late-show', 'collection:feature_films'], creatures: ['late-show', 'collection:SciFi_Horror'],
};
const json = async (u) => { for (let i = 0; ; i++) try { const r = await fetch(u, { ...AGENT, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`${new URL(u).host} said ${r.status}`); return await r.json(); } catch (e) { if (i === 2) throw e; await new Promise((r) => setTimeout(r, 2000)); } };
const find = async (q, n) => { const p = new URLSearchParams({ q: `mediatype:movies AND ${FREE} AND (${q})`, rows: n, output: 'json', 'sort[]': 'downloads desc' }); for (const f of ['identifier', 'title', 'year', 'licenseurl', 'downloads']) p.append('fl[]', f); return (await json('https://archive.org/advancedsearch.php?' + p)).response.docs; };
const one = (v) => String(Array.isArray(v) ? v[0] : v ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(), secs = (l) => /:/.test(l ?? '') ? String(l).split(':').reduce((n, v) => n * 60 + Number(v), 0) : Number(l) || 0;
// The smallest copy that is still bigger than the screen
async function details(d, kind) {
  const m = await json('https://archive.org/metadata/' + encodeURIComponent(d.identifier)), vids = (m.files ?? []).filter((f) => /\.(mp4|m4v|ogv|avi|mpe?g)$/i.test(f.name) && Number(f.size) > 0 && f.private !== 'true'), long = Math.max(0, ...vids.map((f) => secs(f.length)));
  const whole = vids.filter((f) => secs(f.length) > long * 0.95), big = whole.filter((f) => !f.height || Number(f.height) >= 200), f = (big.length ? big : whole).sort((a, b) => (/\.(mp4|m4v)$/i.test(b.name) - /\.(mp4|m4v)$/i.test(a.name)) || a.size - b.size)[0]; if (!f || long < 20) return null;
  const year = Number(one(m.metadata.year ?? m.metadata.date ?? d.year).match(/\d{4}/)?.[0]) || undefined, creator = one(m.metadata.director ?? m.metadata.creator);
  return { kind, show: KINDS[kind]?.[0] ?? 'matinee', id: d.identifier, title: one(d.title).replace(/\s+[([]?(1[89]|20)\d\d[)\]]?\s*$/, ''), year, by: creator && creator.length < 60 ? creator : undefined, minutes: +(long / 60).toFixed(1), mb: Math.round(f.size / 1e6), views: d.downloads, licence: /publicdomain/.test(d.licenseurl) ? 'public domain' : 'CC BY', page: 'https://archive.org/details/' + d.identifier, file: f.name };
}
function show(list) {
  list.forEach((f, i) => { if (f.kind !== list[i - 1]?.kind) console.log(`\n${f.kind[0].toUpperCase() + f.kind.slice(1)}`); console.log(`${String(i + 1).padStart(3)}  ${(f.title + (f.year ? ` (${f.year})` : '')).slice(0, 56).padEnd(56)} ${String(f.minutes).padStart(5)} min ${String(f.mb).padStart(4)} MB  ${f.licence}${f.year && f.year <= OLD ? ', old enough in the US' : ''}\n     ${f.page}`); });
  console.log(`\nTo download one: node tools/find-films.mjs get <number> <show>`);
}
const [what = 'list', a, b] = process.argv.slice(2);
if (what === 'get') {
  const f = JSON.parse(fs.readFileSync(LIST))[Number(a) - 1]; if (!f) throw new Error('no film with that number'); const dir = path.join(DATA, b ?? f.show); if (!fs.existsSync(dir)) throw new Error('no show called ' + b);
  const name = `${f.title.replace(/[/\\:*?"<>|]+/g, ' ').replace(/^\.+/, '').replace(/\s+/g, ' ').trim().slice(0, 90)}${f.year ? ` (${f.year})` : ''}`, to = path.join(dir, name + path.extname(f.file).toLowerCase()), r = await fetch(`https://archive.org/download/${encodeURIComponent(f.id)}/${f.file.split('/').map(encodeURIComponent).join('/')}`, AGENT); if (!r.ok) throw new Error('the Archive said ' + r.status);
  const got = path.join(dir, `.${name}.part`); await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(got)); const size = Number(r.headers.get('content-length')); if (size && fs.statSync(got).size !== size) throw new Error('the download was cut short');
  fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify({ title: f.title, year: f.year, by: f.by, page: f.page, licence: f.licence }, null, 2) + '\n'); fs.renameSync(got, to); console.log(`${to}, ${Math.round(fs.statSync(to).size / 1e6)} MB`);
} else {
  if (!['list', 'search', 'pick'].includes(what)) throw new Error('list, search, pick or get'); if (what === 'list' && a && !KINDS[a]) throw new Error('kinds: ' + Object.keys(KINDS).join(', '));
  const wanted = what === 'pick' ? process.argv.slice(3).map((id) => ['picked', `identifier:${id}`, 1]) : what === 'search' ? [['found', `title:(${a}) OR subject:(${a})`, Number(b) || 10]] : (a ? [a] : Object.keys(KINDS)).map((k) => [k, KINDS[k][1], Number(b) || (a ? 10 : 5)]), seen = new Set(), list = [];
  for (const [kind, q, n] of wanted) { const docs = await find(q, n * 3), got = (await Promise.all(docs.map((d) => details(d, kind).catch(() => null)))).filter((f) => f && !seen.has(f.id)).slice(0, n); got.forEach((f) => seen.add(f.id)); list.push(...got); }
  fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(LIST, JSON.stringify(list, null, 1)); show(list);
}
