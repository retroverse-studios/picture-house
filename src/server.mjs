// The all-day picture house. One clock, one programme, and the same picture for everybody.
//   curl -N localhost:8606        the film, in a terminal (80 by 24 or bigger)
//   nc localhost 8607             the same for telnet, or anything that opens a plain connection
//   http://localhost:8606         a page for a browser
// It never reads what a visitor sends, beyond the first line of a web request.
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { SIZE, MAGIC, whatsOn } from './reel.js';
import { shrink, draw, goodbye } from './terminal.js';

const env = (name, or) => Number(process.env[name] ?? or), here = (p) => new URL('../' + p, import.meta.url);
const PORT = env('PORT', 8606), TELNET = env('TELNET_PORT', 8607), MOST = env('MOST', 100), EACH = env('MOST_EACH', 4), MINUTES = env('MINUTES', 60);
const PROXY = process.env.BEHIND_PROXY === '1', SLOW = 128 * 1024;

const programme = JSON.parse(fs.readFileSync(here('programme.json'))), { rate } = programme;
const films = programme.films.map(({ id, title, year, by, page }) => {
  const file = fs.readFileSync(here(`reels/${id}.reel`)); if (file.toString('latin1', 0, 4) !== MAGIC || (file.length - 4) % SIZE) throw new Error(id + ' is not a reel');
  return { id, title, year, by, page, reel: file.subarray(4), pictures: (file.length - 4) / SIZE };
});
const about = JSON.stringify({ rate, films: films.map(({ reel, ...f }) => f) });
const caption = (f) => ` ${f.title}, ${f.year}. ${f.by}`.slice(0, 79);

const seats = new Set(); let last = null;               // last: { key, small, film }
// One tick for all: each drawing is made once and sent to every seat that wants it.
function tick() {
  if (!seats.size) { last = null; return; }
  const { film, picture } = whatsOn(films, rate, Date.now()), key = film + ':' + picture; if (last?.key === key) return;
  const f = films[film], small = shrink(f.reel, picture * SIZE), made = {}, was = last, now = Date.now();
  last = { key, small, film };
  for (const s of seats) {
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
function sit(out, who, colours = '256') {
  const s = { out, who, colours, fresh: true, behind: 0, until: Date.now() + MINUTES * 60000 }; seats.add(s);
  const gone = () => seats.delete(s); out.on('close', gone); out.on('error', gone);
}
function leave(s, why) { seats.delete(s); s.out.end(goodbye(why)); }

const FILES = { '/player.js': ['page/player.js', 'text/javascript'], '/reel.js': ['src/reel.js', 'text/javascript'], '/palette.js': ['src/palette.js', 'text/javascript'] };
const web = http.createServer((q, a) => {
  const url = new URL(q.url, 'http://x'), path = url.pathname, send = (code, type, body, more = {}) => { a.writeHead(code, { 'content-type': type, 'x-content-type-options': 'nosniff', ...more }); a.end(q.method === 'HEAD' ? undefined : body); };
  if (q.method !== 'GET' && q.method !== 'HEAD') return send(405, 'text/plain', 'Only watching here.\n');
  const terminal = /^(curl|wget|httpie|fetch)/i.test(q.headers['user-agent'] ?? '');
  if (path === '/watch' || (path === '/' && terminal)) {
    if (q.method === 'HEAD') return send(200, 'text/plain; charset=utf-8');
    const who = (PROXY && q.headers['x-forwarded-for']?.split(',').pop().trim()) || q.socket.remoteAddress, no = full(who); if (no) return send(503, 'text/plain', no + '\n');
    a.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
    return sit(a, who, url.searchParams.get('colour') === 'full' ? 'full' : '256');
  }
  if (path === '/') return send(200, 'text/html; charset=utf-8', fs.readFileSync(here('page/index.html')));
  if (path === '/programme.json') return send(200, 'application/json', about, { 'cache-control': 'no-cache', 'access-control-allow-origin': '*' });
  if (path === '/now') return send(200, 'application/json', JSON.stringify({ time: Date.now(), seats: seats.size }), { 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
  if (FILES[path]) return send(200, FILES[path][1], fs.readFileSync(here(FILES[path][0])));
  const f = films.find((g) => path === `/reels/${g.id}.reel`); if (f) return send(200, 'application/octet-stream', f.reel, { 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*' });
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
web.listen(PORT, () => console.log(`${films.length} films, ${Math.round(films.reduce((n, f) => n + f.pictures, 0) / rate)} seconds round. Web on ${PORT}, telnet on ${TELNET}.`));
telnet.listen(TELNET);
const stop = () => { for (const s of [...seats]) leave(s, 'The house is closing for a moment.'); setTimeout(() => process.exit(0), 300); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
