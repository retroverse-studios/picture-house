// The all-day picture house. One clock and one programme, on several screens, each with a look of its own.
//   curl -N localhost:8606        the film, in a terminal (80 by 24 or bigger)
//   curl -N localhost:8606/edges  the same moment on another screen
//   nc localhost 8607             the same for telnet, or anything that opens a plain connection
//   http://localhost:8606         a page for a browser
// It never reads what a visitor sends, beyond the first line of a web request.
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { SCREENS, MAGIC, whatsOn } from './reel.js';
import { shrink, draw, goodbye } from './terminal.js';

const env = (name, or) => Number(process.env[name] ?? or), here = (p) => new URL('../' + p, import.meta.url);
const PORT = env('PORT', 8606), TELNET = env('TELNET_PORT', 8607), MOST = env('MOST', 100), EACH = env('MOST_EACH', 4), MINUTES = env('MINUTES', 60);
const PROXY = process.env.BEHIND_PROXY === '1', SLOW = 128 * 1024;

const programme = JSON.parse(fs.readFileSync(here('programme.json'))), { rate, screens, plain } = programme;
// Reels stay on the disk, and are read a few pictures at a time
function load(id, look) {
  const fd = fs.openSync(here(`reels/${look}/${id}.reel`)), n = (fs.fstatSync(fd).size - 4) / SCREENS[look].size;
  if (piece(fd, 0, 4).toString('latin1') !== MAGIC || !Number.isInteger(n)) throw new Error(`${look}/${id} is not a reel`);
  return { reel: fd, n };
}
function piece(fd, at, long) { const b = Buffer.alloc(long), got = fs.readSync(fd, b, 0, long, at); return got === long ? b : b.subarray(0, got); }
const pictures = (f, look, from, count) => { const { size } = SCREENS[look]; return piece(f.reels[look], 4 + from * size, Math.min(count, f.pictures - from) * size); };
const films = programme.films.map(({ id, title, year, by, page, sound, guide }) => {
  const reels = {}; let long;
  for (const { id: look } of screens) { const { reel, n } = load(id, look); if ((long ??= n) !== n) throw new Error(`${look}/${id} is not as long as the others`); reels[look] = reel; }
  return { id, title, year, by, page, guide, pictures: long, sound: sound?.name, reels, track: sound && fs.readFileSync(here(`reels/sound/${id}.snd`)) };
});
const sessions = programme.sessions.map((s) => ({ ...s, films: s.films.map((id) => { const i = films.findIndex((f) => f.id === id); if (i < 0) throw new Error(`${s.id}: no film called ${id}`); return i; }) }));
const house = { rate, zone: programme.zone.hours, sessions, films };
const about = JSON.stringify({ version: Date.now().toString(36), rate, plain, zone: programme.zone, sessions, screens, films: films.map(({ reels, track, ...f }) => f) });
const caption = (f) => (f.guide ? ` ${f.title}` : ` ${f.title}, ${f.year}. ${f.by}`).slice(0, 79), PART = 240;   // PART: the most pictures a browser may ask for at once

const seats = new Set(), last = new Map();               // last, for each screen: { key, small, film }
// One tick for all: each drawing is made once and sent to every seat that wants it.
function tick() { for (const { id } of screens) show(id, [...seats].filter((s) => s.look === id)); }
function show(look, watching) {
  if (!watching.length) { last.delete(look); return; }
  const { film, picture } = whatsOn(house, Date.now()), key = film + ':' + picture, was = last.get(look); if (was?.key === key) return;
  const f = films[film], small = shrink(SCREENS[look], pictures(f, look, picture, 1), 0), made = {}, now = Date.now();
  last.set(look, { key, small, film });
  for (const s of watching) {
    if (now > s.until) { leave(s, 'Time is up. Come again.'); continue; }
    if (s.out.writableLength > SLOW) { if (!s.behind) s.behind = now; else if (now - s.behind > 20000) { s.out.destroy(); } s.fresh = true; continue; }
    s.behind = 0;
    const whole = s.fresh || !was, kind = s.colours + (whole ? '!' : '');
    made[kind] ??= Buffer.from(draw(whole ? null : was.small, small, whole || was.film !== film ? caption(f) : null, s.colours));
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

const FILES = { '/player.js': ['page/player.js', 'text/javascript'], '/reel.js': ['src/reel.js', 'text/javascript'], '/palette.js': ['src/palette.js', 'text/javascript'], '/guide': ['page/guide.html', 'text/html; charset=utf-8'], '/picture-house-guide.pdf': ['page/picture-house-guide.pdf', 'application/pdf'] };
const part = (f, look, from) => /^\d{1,7}$/.test(from ?? '') && Number(from) < f.pictures && pictures(f, look, Number(from), PART);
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
  if (path === '/programme.json') return send(200, 'application/json', about, { 'cache-control': 'no-cache', 'access-control-allow-origin': '*' });
  if (path === '/now') return send(200, 'application/json', JSON.stringify({ time: Date.now(), seats: seats.size }), { 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
  if (FILES[path]) return send(200, FILES[path][1], fs.readFileSync(here(FILES[path][0])));
  const [, folder, id, end] = path.match(/^\/reels\/([a-z-]+)\/([a-z-]+)\.(reel|snd)$/) ?? [], f = films.find((g) => g.id === id), body = folder === 'sound' ? end === 'snd' && f?.track : end === 'reel' && f && Object.hasOwn(f.reels, folder) && part(f, folder, url.searchParams.get('from'));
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
web.listen(PORT, () => console.log(`${films.filter((f) => !f.guide).length} films on ${screens.length} screens. ${sessions.map((s) => `${s.name}: ${(s.films.reduce((n, f) => n + films[f].pictures, 0) / rate / 60).toFixed(1)} minutes round`).join('. ')}. Web on ${PORT}, telnet on ${TELNET}.`));
telnet.listen(TELNET);
const stop = () => { for (const s of [...seats]) leave(s, 'The house is closing for a moment.'); setTimeout(() => process.exit(0), 300); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
