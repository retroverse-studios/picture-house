// The all-day picture house. One clock and one programme, on several screens, each with a look of its own.
//   curl -N localhost:8606        the film, in a terminal (80 by 24 or bigger)
//   curl -N localhost:8606/edges  the same moment on another screen
//   nc localhost 8607             the same for telnet, or anything that opens a plain connection
//   http://localhost:8606         a page for a browser
// Films dropped into the data folder join when the converter has made their reels (see tools/drop.mjs).
// It never reads what a visitor sends, beyond the first line of a web request.
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { SCREENS, MAGIC, whatsOn } from './reel.js';
import { programme, reelPath, LIBRARY } from './library.js';
import { shrink, draw, goodbye } from './terminal.js';

const env = (name, or) => Number(process.env[name] ?? or), here = (p) => new URL('../' + p, import.meta.url);
const PORT = env('PORT', 8606), TELNET = env('TELNET_PORT', 8607), MOST = env('MOST', 100), EACH = env('MOST_EACH', 4), MINUTES = env('MINUTES', 60);
const PROXY = process.env.BEHIND_PROXY === '1', SLOW = 128 * 1024, SITE = process.env.SITE ?? `localhost:${PORT}`;

// Reels and sound stay on the disk, and are read a piece at a time
function load(f, look) {
  const fd = fs.openSync(reelPath(f, look)), n = (fs.fstatSync(fd).size - 4) / SCREENS[look].size;
  if (piece(fd, 0, 4).toString('latin1') !== MAGIC || !Number.isInteger(n)) throw new Error(`${look}/${f.id} is not a reel`);
  return { reel: fd, n };
}
function piece(fd, at, long) { const b = Buffer.alloc(long), got = fs.readSync(fd, b, 0, long, at); return got === long ? b : b.subarray(0, got); }
const pictures = (f, look, from, count) => { const { size } = SCREENS[look]; return piece(f.reels[look], 4 + from * size, Math.min(count, f.pictures - from) * size); };
function open() {
  const { rate, screens, plain, zone, sessions: list, films: all } = programme(), opened = [];
  try {
    const films = all.map((f) => {
      const reels = {}; let long;
      for (const { id: look } of screens) { const { reel, n } = load(f, look); opened.push(reel); if ((long ??= n) !== n) throw new Error(`${look}/${f.id} is not as long as the others`); reels[look] = reel; }
      const { id, title, year, by, page, guide, about } = f; return { id, title, year, by, page: /^https?:\/\//.test(page ?? '') ? page : undefined, guide, about, dropped: f.dropped, pictures: long, sound: f.sound?.name, reels, track: f.sound && fs.statSync(reelPath(f, 'sound')) && reelPath(f, 'sound') };
    });
    const sessions = list.map((s) => ({ ...s, films: s.films.map((id) => { const i = films.findIndex((f) => f.id === id); if (i < 0) throw new Error(`${s.id}: no film called ${id}`); return i; }) })), version = Date.now().toString(36);
    return { rate, screens, plain, films, sessions, zone: zone.hours, version, opened, about: JSON.stringify({ version, rate, plain, zone, sessions, screens, films: films.map(({ reels, track, ...f }) => f) }) };
  } catch (e) { opened.forEach((fd) => fs.closeSync(fd)); throw e; }
}
let house = open(); const { rate, screens, plain } = house;
const PART = 240;                                          // the most pictures a browser may ask for at once
// Under the picture in a terminal: the title, and every so often where to see the original
const caption = (f, picture) => (f.guide ? ` ${f.title}` : f.page && Math.floor(picture / rate) % 16 >= 10 ? ` Watch the original film: ${SITE}/original` : ` ${[f.title, f.year].filter(Boolean).join(', ')}.${f.by ? ` ${f.by}` : ''}`).replace(/[^\x20-\x7e\xa0-\u{ffff}]/gu, '').slice(0, 79);
const said = () => `${house.films.filter((f) => !f.guide).length} films on ${screens.length} screens. ${house.sessions.map((s) => `${s.name}: ${(s.films.reduce((n, f) => n + house.films[f].pictures, 0) / rate / 60).toFixed(1)} minutes round`).join('. ')}.`;

// The library is looked at every few seconds. If the new one is no good, the old one plays on
const when = () => fs.statSync(LIBRARY, { throwIfNoEntry: false })?.mtimeMs; let read = when();
setInterval(() => {
  const now = when(); if (now === read) return; read = now;
  try { const was = house; house = open(); last.clear(); was.opened.forEach((fd) => fs.closeSync(fd)); console.log('New programme. ' + said()); } catch (e) { console.error('The new programme was left out: ' + e.message); }
}, 3000);

const seats = new Set(), last = new Map();               // last, for each screen: { key, small, text }
// One tick for all: each drawing is made once and sent to every seat that wants it.
function tick() { for (const { id } of screens) show(id, [...seats].filter((s) => s.look === id)); }
function show(look, watching) {
  if (!watching.length) { last.delete(look); return; }
  const { film, picture } = whatsOn(house, Date.now()), key = film + ':' + picture, was = last.get(look); if (was?.key === key) return;
  const f = house.films[film], text = caption(f, picture), small = shrink(SCREENS[look], pictures(f, look, picture, 1), 0), made = {}, now = Date.now();
  last.set(look, { key, small, text });
  for (const s of watching) {
    if (now > s.until) { leave(s, 'Time is up. Come again.'); continue; }
    if (s.out.writableLength > SLOW) { if (!s.behind) s.behind = now; else if (now - s.behind > 20000) { s.out.destroy(); } s.fresh = true; continue; }
    s.behind = 0;
    const whole = s.fresh || !was, kind = s.colours + (whole ? '!' : '');
    made[kind] ??= Buffer.from(draw(whole ? null : was.small, small, whole || was.text !== text ? text : null, s.colours));
    s.fresh = false; if (made[kind].length) s.out.write(made[kind]);
  }
}
setInterval(tick, 1000 / rate / 2);

const full = (who) => seats.size >= MOST ? 'The house is full. Try again in a few minutes.' : [...seats].filter((s) => s.who === who).length >= EACH ? 'You have enough seats already.' : '';
function sit(out, who, look = plain, colours = '256') {
  const s = { out, who, look, colours, fresh: true, behind: 0, until: Date.now() + MINUTES * 60000 }; seats.add(s);
  const gone = () => seats.delete(s); out.on('close', gone); out.on('error', gone);
}
function leave(s, why) { seats.delete(s); s.out.end(goodbye(why)); }

const FILES = { '/player.js': ['page/player.js', 'text/javascript'], '/reel.js': ['src/reel.js', 'text/javascript'], '/palette.js': ['src/palette.js', 'text/javascript'], '/picture-house-guide.pdf': ['page/picture-house-guide.pdf', 'application/pdf'] };
const part = (f, look, from) => /^\d{1,7}$/.test(from ?? '') && Number(from) < f.pictures && pictures(f, look, Number(from), PART);
// Dropped films in the programme guide: what the folder knows about them
const h = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const more = () => { const list = house.films.filter((f) => f.dropped); return list.length ? `<section><h2>Also showing</h2>${list.map((f) => `<p><b>${h(f.title)}</b>${f.year ? `, ${h(f.year)}` : ''}. ${[f.by, f.about].filter(Boolean).map((s) => h(s).replace(/\.?$/, '.')).join(' ')}${f.page ? ` <a href="${h(f.page)}">The original</a>.` : ''}</p>`).join('')}</section>` : ''; };
const web = http.createServer((q, a) => {
  const url = new URL(q.url, 'http://x'), path = url.pathname, look = path === '/' ? plain : screens.find((s) => path === '/' + s.id)?.id, send = (code, type, body, more = {}) => { a.writeHead(code, { 'content-type': type, 'x-content-type-options': 'nosniff', ...more }); a.end(q.method === 'HEAD' ? undefined : body); };
  if (q.method !== 'GET' && q.method !== 'HEAD') return send(405, 'text/plain', 'Only watching here.\n');
  const terminal = /^(curl|wget|httpie|fetch)/i.test(q.headers['user-agent'] ?? '');
  if (path === '/watch' || (look && terminal)) {
    if (q.method === 'HEAD') return send(200, 'text/plain; charset=utf-8');
    const who = (PROXY && q.headers['x-forwarded-for']?.split(',').pop().trim()) || q.socket.remoteAddress, no = full(who); if (no) return send(503, 'text/plain', no + '\n');
    a.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
    return sit(a, who, look, url.searchParams.get('colour') === 'full' ? 'full' : '256');
  }
  if (look) return send(200, 'text/html; charset=utf-8', fs.readFileSync(here('page/index.html')));
  if (path === '/original') { const { page } = house.films[whatsOn(house, Date.now()).film]; return send(302, 'text/plain', (page ?? 'Coming up') + '\n', { location: page ?? '/', 'cache-control': 'no-store' }); }
  if (path === '/guide') return send(200, 'text/html; charset=utf-8', fs.readFileSync(here('page/guide.html'), 'utf8').replace('<!-- more -->', () => more()));
  if (path === '/programme.json') return send(200, 'application/json', house.about, { 'cache-control': 'no-cache', 'access-control-allow-origin': '*' });
  if (path === '/now') return send(200, 'application/json', JSON.stringify({ time: Date.now(), seats: seats.size, version: house.version }), { 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
  if (FILES[path]) return send(200, FILES[path][1], fs.readFileSync(here(FILES[path][0])));
  const [, folder, id, end] = path.match(/^\/reels\/([a-z-]+)\/([a-z0-9-]+)\.(reel|snd)$/) ?? [], f = house.films.find((g) => g.id === id), body = folder === 'sound' ? end === 'snd' && f?.track && fs.readFileSync(f.track) : end === 'reel' && f && Object.hasOwn(f.reels, folder) && part(f, folder, url.searchParams.get('from'));
  if (body?.length) return send(200, 'application/octet-stream', body, { 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*' });
  send(404, 'text/plain', 'Nothing showing here.\n');
});
web.headersTimeout = 10000; web.requestTimeout = 10000; web.maxConnections = MOST * 4;

const telnet = net.createServer((c) => {
  c.on('error', () => {}); const who = c.remoteAddress, no = full(who); if (no) return c.end(no + '\r\n');
  // Ctrl-C, Ctrl-D, q or telnet's own "interrupt" lets a visitor out. Everything else is ignored.
  c.on('data', (d) => { if (d.includes(3) || d.includes(4) || d.includes(113) || d.includes(Buffer.from([255, 244]))) { const s = [...seats].find((t) => t.out === c); if (s) leave(s, 'Goodbye.'); } });
  sit(c, who);
});
telnet.maxConnections = MOST;
web.listen(PORT, () => console.log(`${said()} Web on ${PORT}, telnet on ${TELNET}.`));
telnet.listen(TELNET);
const stop = () => { for (const s of [...seats]) leave(s, 'The house is closing for a moment.'); setTimeout(() => process.exit(0), 300); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
