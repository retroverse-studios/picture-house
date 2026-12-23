// Looks for films in the Internet Archive and makes a list to choose from. Nothing is downloaded until you ask.
//   node tools/find-films.mjs list            the most watched of each kind that are marked public domain or free to use
//   node tools/find-films.mjs list cartoons 20
//   node tools/find-films.mjs search "space robots"
//   node tools/find-films.mjs pick AboutBan1935 lost_world  a list of your own, by the last part of each film's address
//   node tools/find-films.mjs get 3 late-show    downloads number 3 on the list into a show's folder, with its notes
// "Public domain" on the Archive is what the person who uploaded the film says. Check before you choose.
import fs from 'node:fs';
import path from 'node:path';
import { DATA } from '../src/library.js';
import { json, one, copyOf, addressOf, download } from './archive.mjs';

const LIST = path.join(DATA, 'shortlist.json'), OLD = new Date().getFullYear() - 96;
const FREE = '(licenseurl:*publicdomain* OR licenseurl:*licenses\\/by\\/*)';
export const KINDS = {
  cartoons: ['early-show', '(collection:classic_cartoons OR subject:(cartoon AND animation))'], silents: ['matinee', 'collection:silent_films'],
  documentaries: ['matinee', 'collection:prelinger AND NOT subject:advertising'], advertisements: ['matinee', 'collection:prelinger AND subject:advertising'],
  newsreels: ['matinee', 'title:"universal newsreel"'], features: ['late-show', 'collection:feature_films'], creatures: ['late-show', 'collection:SciFi_Horror'],
};
const find = async (q, n) => { const p = new URLSearchParams({ q: `mediatype:movies AND ${FREE} AND (${q})`, rows: n, output: 'json', 'sort[]': 'downloads desc' }); for (const f of ['identifier', 'title', 'year', 'licenseurl', 'downloads']) p.append('fl[]', f); return (await json('https://archive.org/advancedsearch.php?' + p)).response.docs; };
async function details(d, kind) {
  const c = await copyOf(d.identifier); if (!c) return null;
  return { kind, show: KINDS[kind]?.[0] ?? 'matinee', id: d.identifier, title: one(d.title).replace(/\s+[([]?(1[89]|20)\d\d[)\]]?\s*$/, ''), year: c.year ?? (Number(one(d.year).match(/\d{4}/)?.[0]) || undefined), by: c.by, minutes: +(c.long / 60).toFixed(1), mb: Math.round(c.size / 1e6), views: d.downloads, licence: /publicdomain/.test(d.licenseurl) ? 'public domain' : 'CC BY', page: 'https://archive.org/details/' + d.identifier, file: c.file };
}
function show(list) {
  list.forEach((f, i) => { if (f.kind !== list[i - 1]?.kind) console.log(`\n${f.kind[0].toUpperCase() + f.kind.slice(1)}`); console.log(`${String(i + 1).padStart(3)}  ${(f.title + (f.year ? ` (${f.year})` : '')).slice(0, 56).padEnd(56)} ${String(f.minutes).padStart(5)} min ${String(f.mb).padStart(4)} MB  ${f.licence}${f.year && f.year <= OLD ? ', old enough in the US' : ''}\n     ${f.page}`); });
  console.log(`\nTo have one, add its line to films.txt, like this:\n  matinee | ${list[0]?.page ?? 'https://archive.org/details/...'}\nOr download it now: node tools/find-films.mjs get <number> <show>`);
}
const [what = 'list', a, b] = process.argv.slice(2);
if (what === 'get') {
  const f = JSON.parse(fs.readFileSync(LIST))[Number(a) - 1]; if (!f) throw new Error('no film with that number'); const dir = path.join(DATA, b ?? f.show); if (!fs.existsSync(dir)) throw new Error('no show called ' + b);
  const name = `${f.title.replace(/[/\\:*?"<>|]+/g, ' ').replace(/^\.+/, '').replace(/\s+/g, ' ').trim().slice(0, 90)}${f.year ? ` (${f.year})` : ''}`, to = path.join(dir, name + path.extname(f.file).toLowerCase());
  const got = path.join(dir, `.${name}.part`); await download(addressOf(f.id, f.file), got);
  fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify({ title: f.title, year: f.year, by: f.by, page: f.page, licence: f.licence }, null, 2) + '\n'); fs.renameSync(got, to); console.log(`${to}, ${Math.round(fs.statSync(to).size / 1e6)} MB`);
} else {
  if (!['list', 'search', 'pick'].includes(what)) throw new Error('list, search, pick or get'); if (what === 'list' && a && !KINDS[a]) throw new Error('kinds: ' + Object.keys(KINDS).join(', '));
  const wanted = what === 'pick' ? process.argv.slice(3).map((id) => ['picked', `identifier:${id}`, 1]) : what === 'search' ? [['found', `title:(${a}) OR subject:(${a})`, Number(b) || 10]] : (a ? [a] : Object.keys(KINDS)).map((k) => [k, KINDS[k][1], Number(b) || (a ? 10 : 5)]), seen = new Set(), list = [];
  for (const [kind, q, n] of wanted) { const docs = await find(q, n * 3), got = (await Promise.all(docs.map((d) => details(d, kind).catch(() => null)))).filter((f) => f && !seen.has(f.id)).slice(0, n); got.forEach((f) => seen.add(f.id)); list.push(...got); }
  fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(LIST, JSON.stringify(list, null, 1)); show(list);
}
