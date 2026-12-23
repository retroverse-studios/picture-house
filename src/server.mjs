// The all-day picture house. One clock and one programme, on several screens, each with a look of its own.
//   curl -N localhost:8606        the film, in a terminal (80 by 24 or bigger)
//   curl -N localhost:8606/edges  the same moment on another screen
//   curl localhost:8606/test-card  the test card, once
//   nc localhost 8607             the same for telnet, or anything that opens a plain connection
//   http://localhost:8606         a page for a browser
//   /programme.json, /now, /stories.json, /schedule.json   for other programs; see the README
// Films dropped into the data folder join when the converter has made their reels (see tools/drop.mjs).
// It never reads what a visitor sends, beyond the first line of a web request.
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { SCREENS, MAGIC, whatsOn } from './reel.js';
import { programme, reelPath, originalPath, hasOriginal, DATA, LIBRARY, OLD } from './library.js';
import { shrink, shrinkStill, draw, goodbye } from './terminal.js';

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
      const { id, title, year, by, page, guide, about, instead, part, parts, kept } = f; return { id, instead, part, parts, kept, title, year, by, page: /^https?:\/\//.test(page ?? '') ? page : undefined, guide, about, original: hasOriginal(f) && fs.existsSync(originalPath(f)), video: originalPath(f), dropped: f.dropped, pictures: long, sound: f.sound?.name, reels, track: f.sound && fs.statSync(reelPath(f, 'sound')) && reelPath(f, 'sound') };
    });
    const sessions = list.map((s) => ({ ...s, films: s.films.map((id) => { const i = films.findIndex((f) => f.id === id); if (i < 0) throw new Error(`${s.id}: no film called ${id}`); return i; }) })), version = Date.now().toString(36);
    return { rate, screens, plain, films, sessions, zone: zone.hours, version, opened, about: JSON.stringify({ version, rate, plain, zone, sessions, screens, films: films.map(({ reels, track, video, ...f }) => f) }) };
  } catch (e) { opened.forEach((fd) => fs.closeSync(fd)); throw e; }
}
let house = open(); const { rate, screens, plain } = house;
const PART = 240;                                          // the most pictures a browser may ask for at once
// Under the picture in a terminal: the title, and every so often where to see the original
const caption = (f, picture) => (f.guide ? ` ${f.title}` : f.page && Math.floor(picture / rate) % 16 >= 10 ? ` Watch the original film: ${SITE}/original` : ` ${[f.title, f.year].filter(Boolean).join(', ')}.${f.by ? ` ${f.by}` : ''}`).replace(/[^\x20-\x7e\xa0-\u{ffff}]/gu, '').slice(0, 79);
const said = () => `${house.films.filter((f) => !f.guide).length} films on ${screens.length} screens. ${house.sessions.map((s) => `${s.name}: ${(s.films.reduce((n, f) => n + house.films[f].pictures, 0) / rate / 60).toFixed(1)} minutes round`).join('. ')}.`;

// The library is looked at every few seconds. If the new one is no good, the old one plays on
const when = () => [LIBRARY, DATA + '/originals'].map((p) => fs.statSync(p, { throwIfNoEntry: false })?.mtimeMs).join(); let read = when();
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

// The test card is one still picture, so it is sent once and takes no seat
const CARD = shrinkStill(fs.readFileSync(here('page/test-card.bin')), 160, 192), card = (colours) => draw(null, CARD, ' Test card. Drawn by an Atari 2600.', colours);
// Video goes out in the pieces a browser asks for
function video(q, a, file) {
  const size = fs.statSync(file, { throwIfNoEntry: false })?.size; if (!size) return false; const m = q.headers.range?.match(/^bytes=(\d{0,12})-(\d{0,12})$/), some = m && (m[1] || m[2]); let from = 0, to = size - 1;
  if (some) { if (m[1]) { from = Number(m[1]); if (m[2]) to = Math.min(to, Number(m[2])); } else from = Math.max(0, size - Number(m[2])); }
  const head = { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff' };
  if (from > to) { a.writeHead(416, { ...head, 'content-range': `bytes */${size}` }); a.end(); return true; }
  a.writeHead(some ? 206 : 200, { ...head, 'content-length': to - from + 1, ...(some ? { 'content-range': `bytes ${from}-${to}/${size}` } : {}) }); if (q.method === 'HEAD') { a.end(); return true; }
  const s = fs.createReadStream(file, { start: from, end: to }); s.on('error', () => a.destroy()); a.on('close', () => s.destroy()); s.pipe(a); return true;
}
const FILES = { '/follow.js': ['src/follow.js', 'text/javascript'], '/test-card.bin': ['page/test-card.bin', 'application/octet-stream'], '/player.js': ['page/player.js', 'text/javascript'], '/reel.js': ['src/reel.js', 'text/javascript'], '/palette.js': ['src/palette.js', 'text/javascript'], '/picture-house-guide.pdf': ['page/picture-house-guide.pdf', 'application/pdf'] };
const part = (f, look, from) => /^\d{1,7}$/.test(from ?? '') && Number(from) < f.pictures && pictures(f, look, Number(from), PART);
// Dropped films in the programme guide: what the folder knows about them
const h = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const more = () => { const list = house.films.filter((f) => f.dropped && !f.instead); return list.length ? `<section><h2>Also showing</h2>${list.map((f) => `<p><b>${h(f.title)}</b>${f.year ? `, ${h(f.year)}` : ''}. ${[f.by, f.about].filter(Boolean).map((s) => h(s).replace(/\.?$/, '.')).join(' ')}${f.page ? ` <a href="${h(f.page)}">The original</a>.` : ''}</p>`).join('')}</section>` : ''; };
// The printed guide describes the short starter films. Where a longer one has taken over, the page says so
const minutes = (f) => { const s = f.pictures / rate; return s < 90 ? `${Math.round(s)} seconds` : `${Math.round(s / 60)} minutes`; };
const shows = (f) => (f.parts ? `The whole film in ${f.parts} parts, a new one each day. Today it is part ${f.part}.` : f.kept ? 'A long piece of the film.' : 'The whole film.');
const guidePage = () => house.films.filter((f) => f.instead).reduce((page, f) => page.replace(new RegExp(`<article id="${f.instead}">[\\s\\S]*?</article>`), (a) => a.replace(/, for [^<,]*\.<\/p>/, () => `, for ${minutes(f)}.</p>`).replace(/(<b>What we show:<\/b>)[^<]*/, (_, b) => `${b} ${shows(f)} `).replace(/(<b>Sound:<\/b>)[^<]*/, (all, b) => (f.sound ? `${b} ${h(f.sound)}.` : all)).replace(/(<b>The original:<\/b> )<a [^>]*>[^<]*<\/a>/, (all, b) => (f.page ? `${b}<a href="${h(f.page)}">${h(new URL(f.page).host.replace(/^www\./, ''))}</a>` : all))), fs.readFileSync(here('page/guide.html'), 'utf8')).replace('<!-- more -->', () => more());
// The story of each film, by its id. A longer version has the story of the short one it took over from
const NOTES = JSON.parse(fs.readFileSync(here('guide-notes.json')));
const stories = () => Object.fromEntries(house.films.filter((f) => !f.guide).map((f) => { const n = NOTES[f.instead ?? f.id]; return [f.id, n ? { story: n.story, back: n.back, here: f.instead ? shows(f) : n.here, more: n.more } : { story: f.about }]; }));
// What is on and when, from the film playing now
function schedule(hours) {
  const list = [], until = Date.now() + hours * 3600000; let ms = Date.now();
  while (ms < until) { const o = whatsOn(house, ms), f = house.films[o.film], starts = ms - (o.picture / rate) * 1000, ends = Math.min(o.ends, starts + (f.pictures / rate) * 1000), at = (t) => new Date(Math.round(t / 1000) * 1000).toISOString().replace('.000', ''); list.push({ starts: at(starts), ends: at(ends), show: house.sessions[o.session].name, id: f.id, title: f.title, year: f.year, by: f.by, page: f.page, guide: f.guide || undefined }); ms = ends + 100; }
  return list;
}
function printed(list) {
  const clock = (t) => new Date(Date.parse(t) + house.zone * 3600000).toISOString().slice(11, 16); let show = '';
  return `The All-Day Picture House. Times are ${JSON.parse(house.about).zone.name} time.\n` + list.map((x) => `${x.show === show ? '' : `\n${(show = x.show)}\n`}  ${clock(x.starts)}  ${x.title}${x.year ? `, ${x.year}` : ''}\n`).join('');
}
// A screen's old name still works in an address
const named = (path) => { for (const [now, was] of Object.entries(OLD)) { if (path === '/' + was) return '/' + now; if (path.startsWith(`/reels/${was}/`)) return `/reels/${now}/` + path.slice(`/reels/${was}/`.length); } return path; };
const web = http.createServer((q, a) => {
  const url = new URL(q.url, 'http://x'), path = named(url.pathname), look = path === '/' ? plain : screens.find((s) => path === '/' + s.id)?.id, send = (code, type, body, more = {}) => { a.writeHead(code, { 'content-type': type, 'x-content-type-options': 'nosniff', ...more }); a.end(q.method === 'HEAD' ? undefined : body); };
  if (q.method !== 'GET' && q.method !== 'HEAD') return send(405, 'text/plain', 'Only watching here.\n');
  const terminal = /^(curl|wget|httpie|fetch)/i.test(q.headers['user-agent'] ?? '');
  if (path === '/test-card') return terminal ? send(200, 'text/plain; charset=utf-8', card(url.searchParams.get('colour') === 'full' ? 'full' : '256') + '\n') : send(200, 'text/html; charset=utf-8', fs.readFileSync(here('page/index.html')));
  if (path === '/film') return terminal ? send(200, 'text/plain; charset=utf-8', `The original film plays in a browser: http${SITE.startsWith('localhost') ? '' : 's'}://${SITE}/film\n`) : send(200, 'text/html; charset=utf-8', fs.readFileSync(here('page/index.html')));
  if (path === '/watch' || (look && terminal)) {
    if (q.method === 'HEAD') return send(200, 'text/plain; charset=utf-8');
    const who = (PROXY && q.headers['x-forwarded-for']?.split(',').pop().trim()) || q.socket.remoteAddress, no = full(who); if (no) return send(503, 'text/plain', no + '\n');
    a.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
    return sit(a, who, look, url.searchParams.get('colour') === 'full' ? 'full' : '256');
  }
  if (look) return send(200, 'text/html; charset=utf-8', fs.readFileSync(here('page/index.html')));
  if (path === '/original') { const { page } = house.films[whatsOn(house, Date.now()).film]; return send(302, 'text/plain', (page ?? 'Coming up') + '\n', { location: page ?? '/', 'cache-control': 'no-store' }); }
  if (path === '/guide') return send(200, 'text/html; charset=utf-8', guidePage());
  if (path === '/programme.json') return send(200, 'application/json', house.about, { 'cache-control': 'no-cache', 'access-control-allow-origin': '*' });
  if (path === '/stories.json') return send(200, 'application/json', JSON.stringify(stories()), { 'cache-control': 'no-cache', 'access-control-allow-origin': '*' });
  if (path === '/schedule' || path === '/schedule.json') { const list = schedule(Math.min(48, Math.max(1, Number(url.searchParams.get('hours')) || 24))), open = { 'cache-control': 'no-store', 'access-control-allow-origin': '*' }; return path === '/schedule' ? send(200, 'text/plain; charset=utf-8', printed(list), open) : send(200, 'application/json', JSON.stringify(list), open); }
  if (path === '/now') return send(200, 'application/json', JSON.stringify({ time: Date.now(), seats: seats.size, version: house.version }), { 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
  const film = path.match(/^\/originals\/([a-z0-9-]+)\.mp4$/), shown = film && house.films.find((g) => g.id === film[1] && g.original); if (shown && video(q, a, shown.video)) return;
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
