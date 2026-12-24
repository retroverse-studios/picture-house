// Starts the real server on spare ports and watches from several seats at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { cardOf, draft, partsFor, named, slug } from '../tools/draft.mjs';
import { parse } from '../tools/fetch-films.mjs';
import { download } from '../tools/archive.mjs';
import { once } from 'node:events';
import { shrink, draw, COLUMNS, ROWS } from '../src/terminal.js';
import { PALETTE } from '../src/palette.js';
import { SCREENS, SOUND_RATE, packPicture, mixAt, parts, seer, whatsOn } from '../src/reel.js';

const LOOKS = Object.keys(SCREENS), { films: FILMS, rate: RATE, sessions: SESSIONS } = JSON.parse(fs.readFileSync(new URL('../programme.json', import.meta.url)));
const WEB = 18606, TEL = 18607, home = `http://127.0.0.1:${WEB}`, wait = (ms) => new Promise((r) => setTimeout(r, ms));
let child;
async function start(env = {}) {
  child = spawn(process.execPath, [new URL('../src/server.mjs', import.meta.url).pathname.replaceAll('%20', ' ')], { env: { ...process.env, PORT: WEB, TELNET_PORT: TEL, ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
  await once(child.stdout, 'data');
}
const stop = async () => { const gone = once(child, 'exit'); child.kill(); await gone; };
const telnet = (ms, say) => new Promise((done) => { const c = net.connect(TEL, '127.0.0.1'), got = []; let ended = false; c.on('data', (d) => got.push(d)); c.on('error', () => {}); c.on('end', () => { ended = true; }); if (say) setTimeout(() => c.write(say), ms / 2); setTimeout(() => { c.destroy(); done({ text: Buffer.concat(got).toString(), ended, got }); }, ms); });
const curl = async (path, ms) => { const stopper = new AbortController(), r = await fetch(home + path, { headers: { 'user-agent': 'curl/8' }, signal: stopper.signal }); let n = '', got = [], t = setTimeout(() => stopper.abort(), ms); const d = new TextDecoder(); try { for await (const c of r.body) { got.push(Buffer.from(c)); n += d.decode(c, { stream: true }); } } catch {} clearTimeout(t); return { status: r.status, text: n, got }; };

// A very small terminal: enough to replay what the server sends and see what is on the screen.
function replay(text, WIDE = COLUMNS) {
  const each = 80 / WIDE;
  const cells = Array(WIDE * ROWS).fill(''); let row = 0, col = 0, fg = '', bg = '', beyond = false;
  for (const m of text.matchAll(/\x1b\[([\d;]*)([A-Za-z])|([^\x1b])/g)) {
    if (m[2] === 'H') [row, col] = m[1].split(';').map((v) => v - 1);
    else if (m[2] === 'm') { const p = m[1].split(';'); for (let i = 0; i < p.length;) { if (p[i] === '0') { fg = bg = ''; i++; } else { const n = p[i + 1] === '5' ? 3 : 5, c = p.slice(i + 1, i + n).join(); if (p[i] === '38') fg = c; else bg = c; i += n; } } }
    else if (m[3] === '▀') { if (row >= ROWS / 2 || col >= 80) beyond = true; else { cells[row * 2 * WIDE + Math.floor(col / each)] = fg; cells[(row * 2 + 1) * WIDE + Math.floor(col / each)] = bg; } col++; }
    else if (m[3]) col++;
  }
  return { cells, beyond };
}

test('a picture survives being packed, for every screen, with one turn or two', () => {
  for (const s of Object.values(SCREENS)) {
    const rows = s.lines / s.tall, make = (n) => ({ paper: Uint8Array.from({ length: rows }, (_, i) => (i * 2 + n * 8) & 254), ink: Uint8Array.from({ length: rows * s.inks }, (_, i) => (i * 6 + 2 + n * 20) & 254), bits: Uint8Array.from({ length: s.wide * s.lines }, (_, i) => ((i + n) * 7919 >> 3) & 1) }), two = [make(0), make(1)];
    const want = (pic, x, y) => { const r = Math.floor(y / s.tall), paper = s.paper ? pic.paper[r] / 2 : 0; return [pic.bits[y * s.wide + x] ? pic.ink[r * s.inks + (x >> 3) % s.inks] / 2 : paper, paper]; };
    for (const [pic, [a, b]] of [[two[0], [two[0], two[0]]], ...(s.turns === 2 ? [[{ halves: two }, two]] : [])]) { const p = packPicture(s, pic); assert.equal(p.length, s.size); for (let y = 0; y < s.lines; y++) for (let x = 0; x < s.wide; x++) assert.deepEqual(parts(mixAt(s, p, 0, x, y)), [...want(a, x, y), ...want(b, x, y)]); }
  }
  const seen = seer(PALETTE); PALETTE.forEach((c, i) => assert.deepEqual(seen(i * 2113665), c)); const [white, half, quarter] = [[7, 7, 7, 7], [7, 0, 7, 0], [7, 0, 0, 0]].map((p) => seen(p.reduce((n, v) => n * 128 + v, 0))[0]); assert.ok(white > half && half > quarter && quarter > 0);
});
test('every film is as long on every screen, and its sound as long as its pictures', () => {
  for (const f of FILMS) {
    const long = LOOKS.map((l) => (fs.statSync(new URL(`../reels/${l}/${f.id}.reel`, import.meta.url)).size - 4) / SCREENS[l].size); assert.ok(Number.isInteger(long[0]) && long.every((n) => n === long[0]), f.id + ': ' + long);
    if (f.sound) { const s = (fs.statSync(new URL(`../reels/sound/${f.id}.snd`, import.meta.url)).size * 2) / SOUND_RATE; assert.ok(Math.abs(s - (long[0] / RATE - 4)) < 0.01, f.id + ' sound: ' + s); }
  }
});
test('drawing only what changed ends with the same screen as drawing it all, on every screen', () => {
  for (const l of LOOKS) {
    const s = SCREENS[l], reel = fs.readFileSync(new URL(`../reels/${l}/dance.reel`, import.meta.url)).subarray(4);
    for (const colours of ['256', 'full']) { let was = shrink(s, reel, 60 * s.size), text = draw(null, was, 'x', colours); const wide = was.length / ROWS;
      for (let n = 61; n < 160; n++) { const now = shrink(s, reel, n * s.size); text += draw(was, now, null, colours); was = now; }
      const a = replay(text, wide), b = replay(draw(null, was, 'x', colours), wide); assert.deepEqual(a.cells, b.cells); assert.ok(!a.beyond && b.cells.every(Boolean)); }
  }
});
test('the clock starts each session at its hour, goes round its films, and runs the last one past midnight', () => {
  const h = { rate: 12, zone: 8, sessions: [{ from: 6, films: [0] }, { from: 12, films: [1, 0] }, { from: 18, films: [2] }], films: [{ pictures: 12 }, { pictures: 24 }, { pictures: 36 }] };
  const at = (t) => { const w = whatsOn(h, Date.parse(`2026-12-23T${t}+08:00`)); return [w.session, w.film, w.picture, w.next, new Date(w.ends).toISOString().slice(8, 13)]; };
  assert.deepEqual(['05:59:59', '06:00:00', '12:00:00', '12:00:02', '12:00:03', '18:00:01', '00:00:00'].map(at), [[2, 2, 24, 2, '22T22'], [0, 0, 0, 0, '23T04'], [1, 1, 0, 0, '23T10'], [1, 0, 0, 1, '23T10'], [1, 1, 0, 0, '23T10'], [2, 2, 12, 2, '23T22'], [2, 2, 0, 2, '22T22']]);
});
test('every session opens with its guide, and every film is in a session', () => {
  const ids = FILMS.map((f) => f.id), shown = SESSIONS.flatMap((s) => s.films); assert.equal(new Set(ids).size, ids.length);
  for (const s of SESSIONS) { assert.ok(FILMS.find((f) => f.id === s.films[0]).guide); assert.equal(s.films.filter((i) => FILMS.find((f) => f.id === i).guide).length, 1); }
  for (const i of ids) assert.ok(shown.includes(i), i); for (const i of shown) assert.ok(ids.includes(i), i);
});
test('the house', async (t) => {
  await start();
  try {
    await t.test('two seats see the same screen, by curl and by telnet', async () => {
      const [a, b] = await Promise.all([curl('/', 1500), telnet(1500)]); assert.equal(a.status, 200);
      for (const s of [a.text, b.text]) { const r = replay(s); assert.ok(r.cells.every(Boolean) && !r.beyond); assert.ok(s.length < 400000); }
      // They stop a picture or two apart, and in a fast scene those differ a lot. So: some picture near the end must be the same for both
      const lately = ({ got }) => [0, 1, 2, 3].map((k) => replay(Buffer.concat(got.slice(0, got.length - k)).toString()).cells), x = lately(a), y = lately(b), same = Math.max(...x.flatMap((p) => y.map((q) => p.filter((v, i) => v === q[i]).length / p.length)));
      assert.ok(same > 0.99, 'alike: ' + same);
    });
    await t.test('every screen has an address for curl and for a browser, and they keep the same time', async () => {
      const got = await Promise.all(['two-tone', 'four-own', 'fine-four'].map((l) => curl('/' + l, 1500)));
      for (const g of got) { assert.equal(g.status, 200); const r = replay(g.text, 80); assert.ok(r.cells.every(Boolean) && !r.beyond); }
      const names = got.map((g) => g.text.match(/\x1b\[2K([^\x1b]+)/g).at(-1)); assert.equal(new Set(names).size, 1);
      for (const p of ['/fine-cells', '/moviecart']) assert.ok(replay((await curl(p, 500)).text, 80).cells.every(Boolean), p);   // its old name still works
      for (const p of ['/edges', '/blocks', '/colour-cells']) assert.ok(replay((await curl(p, 500)).text).cells.every(Boolean), p);        // gone, and they lead to the plain address
      for (const l of ['', 'edges', ...LOOKS]) assert.match(await (await fetch(`${home}/${l}`, { headers: { 'user-agent': 'Mozilla/5.0' } })).text(), /<canvas/);
    });
    await t.test('Ctrl-C and q leave by telnet; rubbish does nothing', async () => {
      const [c, q, junk] = await Promise.all([telnet(700, Buffer.from([3])), telnet(700, 'q'), telnet(700, 'hello\r\n\x00\xff'.repeat(500))]);
      assert.ok(c.ended && c.text.includes('Goodbye')); assert.ok(q.ended); assert.ok(!junk.ended);
    });
    await t.test('a browser gets a page, and the programme and reels', async () => {
      const get = (p) => fetch(home + p, { headers: { 'user-agent': 'Mozilla/5.0' } });
      assert.match(await (await get('/')).text(), /<canvas/); const { films } = await (await get('/programme.json')).json(); assert.equal(films.length, FILMS.length); assert.ok(!/"(reels|track|tune)"/.test(JSON.stringify(films)));
      const sizes = await Promise.all(films.flatMap((f) => LOOKS.map(async (l) => { const size = async (n) => (await (await get(`/reels/${l}/${f.id}.reel?from=${n}`)).arrayBuffer()).byteLength / SCREENS[l].size, last = f.pictures - 1; return (await size(0)) === Math.min(240, f.pictures) && (await size(last)) === 1 && (await get(`/reels/${l}/${f.id}.reel?from=${f.pictures}`)).status === 404; }))); assert.ok(sizes.every(Boolean));
      for (const p of ['/../package.json', '/%2e%2e/src/server.mjs', '/reels/../../README.md', '/nothing', '/reels/nothing/horse.reel', '/reels/constructor/horse.reel', '/reels/sound/train.snd', '/reels/sound/horse.reel', '/reels/edges/horse.reel?from=0', '/reels/two-tone/horse.reel', '/reels/two-tone/horse.reel?from=-1']) assert.equal((await get(p)).status, 404);
      assert.equal((await fetch(home + '/', { method: 'POST', body: 'x' })).status, 405);
    });
    await t.test('seats are given back, and one visitor gets four at most', async () => {
      await wait(200); assert.equal((await (await fetch(home + '/now')).json()).seats, 0);
      const r = await Promise.all(Array.from({ length: 6 }, () => telnet(500))); assert.equal(r.filter((s) => s.text.includes('enough seats')).length, 2);
      await wait(200); assert.equal((await (await fetch(home + '/now')).json()).seats, 0);
    });
  } finally { await stop(); }
  await start({ MOST: 50, MOST_EACH: 50, MINUTES: 0.02 });
  try {
    await t.test('the programme guide covers every film, as a page and as a PDF', async () => {
      const page = await (await fetch(home + '/guide')).text(), pdf = await fetch(home + '/picture-house-guide.pdf'), notes = JSON.parse(fs.readFileSync(new URL('../guide-notes.json', import.meta.url)));
      for (const f of FILMS.filter((g) => !g.guide)) { assert.ok(notes[f.id], f.id); assert.ok(page.includes(`<article id="${f.id}">`), f.id); assert.ok(page.includes(`href="${f.page}"`), f.page); }
      assert.equal(pdf.headers.get('content-type'), 'application/pdf'); assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
    });
    await t.test('fifty watch at once, one of them not reading, and time runs out', async () => {
      const lazy = net.connect(TEL, '127.0.0.1'); lazy.on('error', () => {}); lazy.pause();
      const r = await Promise.all(Array.from({ length: 49 }, () => telnet(2200))); assert.ok(r.every((s) => { const seen = replay(s.text); return seen.cells.every(Boolean) && !seen.beyond; })); assert.ok(r.every((s) => s.ended && s.text.includes('Time is up'))); lazy.destroy();
    });
  } finally { await stop(); }
});
test('one colour all over is a faded print in an old film, and its own colour in a newer one', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hue-')), film = (name, colour) => { const f = path.join(dir, name); assert.equal(spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', `color=${colour}:s=160x112:d=2:r=10`, '-pix_fmt', 'yuv420p', f]).status, 0); return draft(f, { medley: [] }).entry; };
  try { assert.match(film('Desert (1910).mp4', 'orange').filter, /hue=s=0/); const own = film('Desert (2013).mp4', 'orange'); assert.doesNotMatch(own.filter ?? '', /hue/); assert.notEqual(own.look, 'Silver'); assert.match(film('Grey (2013).mp4', 'gray').filter, /hue=s=0/); assert.match(film('Desert.mp4', 'orange').filter, /hue=s=0/); } finally { fs.rmSync(dir, { recursive: true }); }
});
test('a dropped film gets a title, a card and a length from its file', () => {
  assert.deepEqual(named('late-show/The_Lost  World (1925).mp4'), { title: 'The Lost World', year: 1925 }); assert.deepEqual(named('Oddity.mkv'), { title: 'Oddity' });
  assert.equal(slug('Méliès & Co: 20,000 Leagues'), 'melies-and-co-20-000-leagues'); assert.equal(slug('???'), 'film');
  assert.deepEqual(['Gertie', 'The Lost World', 'The Phantom of the Opera', '日本', 'Supercalifragilistic'].map(cardOf), [['GERTIE'], ['THE LOST', 'WORLD'], ['PHANTOM OF', 'THE OPERA'], ['FILM'], ['SUPERCALIF']]);
});
test('a film over ten minutes becomes parts of five to ten, with nothing lost between them', () => {
  assert.deepEqual(partsFor(0, 600), [[0, 600]]); assert.deepEqual(partsFor(434, 800), [[434, 366]]);
  for (const long of [601, 690, 831, 1201, 4723, 7800]) for (const change of [undefined, (a) => a, (a, n) => a + n]) {   // no change of scene found, or as early or as late as it can be
    const p = partsFor(5, 5 + long, change); assert.equal(p[0][0], 5); assert.ok(Math.abs(p.reduce((n, [, l]) => n + l, 0) - long) < 0.5); p.forEach(([a, l], i) => { assert.ok(l <= 600.2 && l > 240, `${long}: a part of ${l}`); if (i) assert.ok(Math.abs(p[i - 1][0] + p[i - 1][1] - a) < 0.2); });
  }
});
test('the list of films is read, and says what is wrong with a line', () => {
  const { films, wrong } = parse(fs.readFileSync(new URL('../films.txt', import.meta.url), 'utf8')); assert.deepEqual(wrong, []); assert.ok(films.length >= 6); assert.ok(films.filter((f) => f.notes.instead).every((f) => FILMS.some((g) => g.id === f.notes.instead)));
  assert.deepEqual(parse('The Matinee, late-show | https://a.b/c.mp4 | A Film (1931) | by Someone | cut 10 90 | sound piano').films, [{ shows: ['matinee', 'late-show'], address: 'https://a.b/c.mp4', notes: { title: 'A Film', year: 1931, by: 'Someone', keep: [10, 90], sound: 'piano' } }]);
  const bad = parse('evening | https://a.b/c.mp4\nmatinee | http://a.b/c.mp4\nmatinee\nmatinee | https://a.b/c.mp4 | instead of nothing\nmatinee | https://a.b/d.mp4 | cut 9 3\n# matinee | x\n\nmatinee | https://a.b/e.mp4\nmatinee | https://a.b/e.mp4'); assert.equal(bad.films.length, 1); assert.equal(bad.wrong.length, 6); assert.match(bad.wrong[0], /line 1: no show called "evening"/);
});
test('the schedule has no gaps, agrees with the clock, and every film has a story', async () => {
  await start({ DATA: path.join(os.tmpdir(), 'no-such-house') });
  try {
    const list = await (await fetch(home + '/schedule.json')).json(), p = await (await fetch(home + '/programme.json')).json(), told = await (await fetch(home + '/stories.json')).json(), t = Date.parse;
    assert.ok(t(list[0].starts) <= Date.now() && t(list[0].ends) >= Date.now() - 1000); assert.ok(t(list.at(-1).ends) - Date.now() >= 86390000);
    list.forEach((x, i) => { assert.ok(t(x.ends) >= t(x.starts)); if (i) assert.ok(Math.abs(t(x.starts) - t(list[i - 1].ends)) <= 1000, `a gap before ${x.title}`); });
    for (const i of [0, 40, 90, list.length - 1]) { const x = list[i], mid = (t(x.starts) + t(x.ends)) / 2; assert.equal(p.films[whatsOn({ ...p, zone: p.zone.hours }, mid).film].id, x.id); }
    assert.deepEqual([...new Set(list.map((x) => x.show))].sort(), SESSIONS.map((s) => s.name).sort());
    for (const f of p.films) if (!f.guide) assert.ok(told[f.id].story && told[f.id].back && told[f.id].here, f.id);
    const text = await (await fetch(home + '/schedule?hours=1')).text(); assert.match(text, /Perth time/); assert.match(text, /^  \d\d:\d\d  \S/m); assert.ok((await (await fetch(home + '/schedule.json?hours=9999')).json()).length < 6000);
  } finally { await stop(); }
});
test('a download that is cut off, stalls or is started again later carries on, and arrives whole', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'house-')), to = path.join(dir, 'film.part'), film = Buffer.from(Array.from({ length: 300000 }, (_, i) => (i * 7 + (i >> 8)) % 256)), other = Buffer.alloc(200000, 5); let way = 'cut', asked = [], ranges = true;
  const site = http.createServer((q, a) => {
    asked.push(q.headers.range ?? 'all'); if (way === 'no') { a.writeHead(403); return a.end(); } const body = way === 'other' ? other : film, m = ranges && q.headers.range?.match(/^bytes=(\d+)-$/), from = m ? Number(m[1]) : 0; if (from >= body.length) { a.writeHead(416); return a.end(); }
    a.writeHead(m ? 206 : 200, { connection: 'close', 'content-length': body.length - from, ...(m ? { 'content-range': `bytes ${from}-${body.length - 1}/${body.length}` } : {}) });
    if (way === 'whole' || way === 'other' || !ranges) a.end(body.subarray(from)); else a.write(body.subarray(from, from + 90000), () => { if (way === 'cut') setTimeout(() => a.destroy(), 30); });
  }).listen(0); await once(site, 'listening'); const at = `http://127.0.0.1:${site.address().port}/film`, get = (most) => download(at, to, most, { quiet: 250, pause: 10 }), same = (b = film) => assert.ok(fs.readFileSync(to).equals(b)), fresh = () => { asked = []; fs.rmSync(to, { force: true }); };
  try {
    await get(); same(); assert.deepEqual(asked, ['all', 'bytes=90000-', 'bytes=180000-', 'bytes=270000-']); assert.ok(!fs.existsSync(to + '.json'));
    fresh(); way = 'stall'; await get(); same(); assert.deepEqual(asked, ['all', 'bytes=90000-', 'bytes=180000-', 'bytes=270000-']);
    fresh(); fs.writeFileSync(to, film.subarray(0, 100000)); fs.writeFileSync(to + '.json', JSON.stringify({ address: at, total: 300000 })); way = 'whole'; await get(); same(); assert.deepEqual(asked, ['bytes=100000-']);
    fresh(); fs.writeFileSync(to, film.subarray(0, 100000)); fs.writeFileSync(to + '.json', JSON.stringify({ address: at, total: 300000 })); way = 'other'; await get(); same(other);
    fresh(); fs.writeFileSync(to, film.subarray(0, 100000)); fs.writeFileSync(to + '.json', JSON.stringify({ address: at, total: 300000 })); way = 'whole'; ranges = false; await get(); same(); ranges = true;
    fresh(); fs.writeFileSync(to, film.subarray(0, 100000)); fs.writeFileSync(to + '.json', JSON.stringify({ address: at, total: 300000 })); way = 'no'; await assert.rejects(get(), /said 403/); assert.equal(asked.length, 1); assert.equal(fs.statSync(to).size, 100000);
    fresh(); way = 'whole'; await assert.rejects(get(1000), /most allowed/); assert.ok(!fs.existsSync(to));
  } finally { site.closeAllConnections(); site.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
test('the test card is one still picture, for a browser and a terminal', async () => {
  await start({ DATA: path.join(os.tmpdir(), 'no-such-house') });
  try {
    const px = await (await fetch(home + '/test-card.bin')).arrayBuffer(); assert.equal(px.byteLength, 160 * 192); const r = await fetch(home + '/test-card', { headers: { 'user-agent': 'curl/8' } }), { cells, beyond } = replay(await r.text(), 80); assert.ok(cells.every(Boolean) && !beyond); assert.ok(new Set(cells).size >= 14);
    assert.match(await (await fetch(home + '/test-card')).text(), /<canvas/); assert.equal((await (await fetch(home + '/now')).json()).seats, 0);
  } finally { await stop(); }
});
test('an original film is offered once its video is there, and sent in the pieces a browser asks for', async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'house-')), file = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251)), known = async () => (await (await fetch(home + '/programme.json')).json()).films.filter((f) => f.original).map((f) => f.id), piece = async (range) => { const r = await fetch(home + '/originals/train.mp4', { headers: { range } }); return [r.status, r.headers.get('content-range'), Buffer.from(await r.arrayBuffer())]; };
  await start({ DATA: data });
  try {
    assert.deepEqual(await known(), []); assert.equal((await fetch(home + '/originals/train.mp4')).status, 404);
    fs.mkdirSync(path.join(data, 'originals')); for (const n of ['train', 'horse', 'guide-matinee']) fs.writeFileSync(path.join(data, 'originals', n + '.mp4'), file); await wait(3600); assert.deepEqual(await known(), ['train']);
    const all = await fetch(home + '/originals/train.mp4'); assert.equal(all.status, 200); assert.equal(all.headers.get('access-control-allow-origin'), '*'); assert.ok(Buffer.from(await all.arrayBuffer()).equals(file));
    for (const [range, from, to] of [['bytes=0-', 0, 4999], ['bytes=10-19', 10, 19], ['bytes=4990-9999', 4990, 4999], ['bytes=-5', 4995, 4999]]) { const [status, said, got] = await piece(range); assert.equal(status, 206); assert.equal(said, `bytes ${from}-${to}/5000`); assert.ok(got.equals(file.subarray(from, to + 1))); }
    assert.equal((await piece('bytes=5000-'))[0], 416); assert.equal((await fetch(home + '/originals/..%2f..%2fprogramme.mp4')).status, 404); assert.match(await (await fetch(home + '/film')).text(), /<canvas/); assert.ok(!JSON.stringify(await (await fetch(home + '/programme.json')).json()).includes(data));
  } finally { await stop(); fs.rmSync(data, { recursive: true, force: true }); }
});
test('a dropped film joins and leaves while the house is open, and a broken programme changes nothing', async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'house-')), at = (p) => path.join(data, p), base = new URL('../reels/', import.meta.url), ids = async () => (await (await fetch(home + '/programme.json')).json()).films.filter((f) => f.dropped).map((f) => f.id);
  const lib = (stamp, films) => { for (const l of [...LOOKS, 'sound']) { fs.mkdirSync(at('reels/' + l), { recursive: true }); const e = l === 'sound' ? 'snd' : 'reel'; for (const s of SESSIONS) fs.copyFileSync(new URL(`${l}/${s.films[0]}.${e}`, base), at(`reels/${l}/${s.films[0]}.${stamp}.${e}`)); for (const f of films) fs.copyFileSync(new URL(`${l}/robbery.${e}`, base), at(`reels/${l}/${f}.${stamp}.${e}`)); }
    fs.writeFileSync(at('next'), JSON.stringify({ stamp, films: films.map((id) => ({ id, stamp, title: '<b>Robbers 2</b>', ...(id === 'long-robbery' ? { instead: 'robbery', part: 2, parts: 3 } : {}), page: 'javascript:alert(1)', sound: { name: 'x' } })), sessions: { matinee: films } })); fs.renameSync(at('next'), at('library.json')); };
  await start({ DATA: data });
  try {
    assert.deepEqual(await ids(), []); lib('a1', ['robbers-2']); await wait(3600); assert.deepEqual(await ids(), ['robbers-2']);
    assert.equal((await (await fetch(home + '/reels/four-own/robbers-2.reel?from=0')).arrayBuffer()).byteLength > 3016 * 100, true); assert.equal((await fetch(home + '/reels/sound/robbers-2.snd')).status, 200);
    // From before the four-tone screens: they show the screen they grew from, the same picture in both turns
    for (const l of ['four-own', 'fine-four']) fs.rmSync(at('reels/' + l), { recursive: true }); fs.renameSync(at('reels/fine-cells'), at('reels/moviecart')); fs.utimesSync(at('library.json'), new Date(), new Date(Date.now() + 5000)); await wait(3600); const bytes = async (l, id = 'robbers-2') => Buffer.from(await (await fetch(`${home}/reels/${l}/${id}.reel?from=50`)).arrayBuffer());
    for (const [now, was] of [['four-own', 'two-tone'], ['fine-four', 'fine-cells']]) for (const id of ['robbers-2', 'guide-matinee']) { const a = await bytes(now, id), b = await bytes(was, id), n = SCREENS[was].size; assert.equal(a.length, b.length * 2); for (const k of [0, 7]) for (const t of [0, 1]) assert.ok(a.subarray((k * 2 + t) * n, (k * 2 + t + 1) * n).equals(b.subarray(k * n, (k + 1) * n))); }
    const page = await (await fetch(home + '/guide')).text(); assert.ok(page.includes('&lt;b&gt;Robbers 2') && !page.includes('javascript:'));
    fs.writeFileSync(at('library.json'), '{ "stamp": '); await wait(3600); assert.deepEqual(await ids(), ['robbers-2']);
    lib('a3', ['long-robbery']); await wait(3600); const p = await (await fetch(home + '/programme.json')).json(), names = p.films.map((f) => f.id); assert.ok(!names.includes('robbery') && names.includes('long-robbery')); assert.equal(p.sessions.find((s) => s.id === 'matinee').films.filter((i) => names[i] === 'long-robbery').length, 1);
    const told = await (await fetch(home + '/stories.json')).json(); assert.equal(told['long-robbery'].here, 'The whole film in 3 parts, a new one each day. Today it is part 2.'); assert.ok(told['long-robbery'].back); const longer = await (await fetch(home + '/guide')).text(); assert.ok(longer.includes('The whole film in 3 parts, a new one each day. Today it is part 2.') && !longer.includes('Also showing'));
    lib('a2', []); await wait(3600); assert.deepEqual(await ids(), []); assert.ok(replay((await curl('/', 700)).text).cells.every(Boolean));
    const r = await fetch(home + '/original', { redirect: 'manual' }); assert.equal(r.status, 302);
  } finally { await stop(); fs.rmSync(data, { recursive: true, force: true }); }
});

test('a dropped film from before the lift or a new screen is made again once, and keeps its length and its original', async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'house-')), at = (p) => path.join(data, p), lib = () => JSON.parse(fs.readFileSync(at('library.json')));
  const drop = () => { const r = spawnSync(process.execPath, ['tools/drop.mjs', 'once'], { cwd: new URL('..', import.meta.url), env: { ...process.env, DATA: data }, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr); return r.stdout; };
  try {
    fs.mkdirSync(at('matinee')); fs.mkdirSync(at('originals')); for (const f of FILMS) fs.writeFileSync(at(`originals/${f.id}.mp4`), '');      // or it would make them, if the films are here
    spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=160x112:rate=12:duration=3', '-vf', 'eq=brightness=-0.4', '-pix_fmt', 'yuv420p', at('matinee/Night (1950).mp4')]);
    drop(); const first = lib(), [f] = first.films, reel = (g) => at(`reels/two-tone/${g.id}.${g.stamp}.reel`); assert.ok(f.made); const { made, ...before } = f; fs.writeFileSync(at('library.json'), JSON.stringify({ ...first, films: [before] })); fs.writeFileSync(at(`originals/${f.id}.${f.stamp}.mp4`), 'the original');
    for (const l of ['four-own', 'fine-four']) fs.rmSync(at('reels/' + l), { recursive: true }); fs.mkdirSync(at('reels/edges')); fs.writeFileSync(at('reels/edges/old-film.a1.reel'), '');
    assert.match(drop(), /Night: ready/); const [g] = lib().films; assert.equal(g.made, made); assert.notEqual(g.stamp, f.stamp); assert.equal(fs.statSync(reel(g)).size, fs.statSync(reel(f)).size);      // the old reels stay for a server still playing them
    for (const l of LOOKS) assert.ok(fs.existsSync(at(`reels/${l}/${g.id}.${g.stamp}.reel`)), l); assert.ok(!fs.existsSync(at('reels/edges/old-film.a1.reel')), 'reels of a screen that has gone are cleared away');
    assert.equal(fs.readFileSync(at(`originals/${g.id}.${g.stamp}.mp4`), 'utf8'), 'the original'); assert.doesNotMatch(drop(), /ready/); assert.equal(lib().films[0].stamp, g.stamp);
  } finally { fs.rmSync(data, { recursive: true, force: true }); }
});
