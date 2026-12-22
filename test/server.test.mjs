// Starts the real server on spare ports and watches from several seats at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { cardOf, cutsFor, named, slug } from '../tools/draft.mjs';
import { once } from 'node:events';
import { shrink, draw, across, ROWS } from '../src/terminal.js';
import { SCREENS, SOUND_RATE, packPicture, pairAt, whatsOn } from '../src/reel.js';

const LOOKS = Object.keys(SCREENS), { films: FILMS, rate: RATE, plain: PLAIN, sessions: SESSIONS } = JSON.parse(fs.readFileSync(new URL('../programme.json', import.meta.url)));
const WEB = 18606, TEL = 18607, home = `http://127.0.0.1:${WEB}`, wait = (ms) => new Promise((r) => setTimeout(r, ms));
let child;
async function start(env = {}) {
  child = spawn(process.execPath, [new URL('../src/server.mjs', import.meta.url).pathname.replaceAll('%20', ' ')], { env: { ...process.env, PORT: WEB, TELNET_PORT: TEL, ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
  await once(child.stdout, 'data');
}
const stop = async () => { const gone = once(child, 'exit'); child.kill(); await gone; };
const telnet = (ms, say) => new Promise((done) => { const c = net.connect(TEL, '127.0.0.1'), got = []; let ended = false; c.on('data', (d) => got.push(d)); c.on('error', () => {}); c.on('end', () => { ended = true; }); if (say) setTimeout(() => c.write(say), ms / 2); setTimeout(() => { c.destroy(); done({ text: Buffer.concat(got).toString(), ended }); }, ms); });
const curl = async (path, ms) => { const stopper = new AbortController(), r = await fetch(home + path, { headers: { 'user-agent': 'curl/8' }, signal: stopper.signal }); let n = '', t = setTimeout(() => stopper.abort(), ms); const d = new TextDecoder(); try { for await (const c of r.body) n += d.decode(c, { stream: true }); } catch {} clearTimeout(t); return { status: r.status, text: n }; };

// A very small terminal: enough to replay what the server sends and see what is on the screen.
function replay(text, WIDE = across(SCREENS[PLAIN])) {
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

test('a picture survives being packed, for every screen', () => {
  for (const s of Object.values(SCREENS)) {
    const rows = s.lines / s.tall, pic = { paper: Uint8Array.from({ length: rows }, (_, i) => (i * 2) & 254), ink: Uint8Array.from({ length: rows * s.inks }, (_, i) => (i * 6 + 2) & 254), bits: Uint8Array.from({ length: s.wide * s.lines }, (_, i) => (i * 7919 >> 3) & 1) }, p = packPicture(s, pic);
    for (let y = 0; y < s.lines; y++) for (let x = 0; x < s.wide; x++) { const r = Math.floor(y / s.tall), paper = s.paper ? pic.paper[r] / 2 : 0, ink = pic.ink[r * s.inks + (x >> 3) % s.inks] / 2; assert.equal(pairAt(s, p, 0, x, y), pic.bits[y * s.wide + x] ? ink * 128 + (s.half ? paper : ink) : paper * 129); }
  }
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
      const x = replay(a.text).cells, y = replay(b.text).cells, same = x.filter((v, i) => v === y[i]).length; assert.ok(same > x.length * 0.7, 'alike: ' + same);
    });
    await t.test('every screen has an address for curl and for a browser, and they keep the same time', async () => {
      const got = await Promise.all(['two-tone', 'edges', 'colour-cells'].map((l) => curl('/' + l, 1500)));
      for (const g of got) { assert.equal(g.status, 200); const r = replay(g.text, 80); assert.ok(r.cells.every(Boolean) && !r.beyond); }
      const names = got.map((g) => g.text.match(/\x1b\[2K([^\x1b]+)/g).at(-1)); assert.equal(new Set(names).size, 1);
      const last = await curl('/moviecart', 500); assert.ok(replay(last.text, 80).cells.every(Boolean));
      for (const l of ['', ...LOOKS]) assert.match(await (await fetch(`${home}/${l}`, { headers: { 'user-agent': 'Mozilla/5.0' } })).text(), /<canvas/);
    });
    await t.test('Ctrl-C and q leave by telnet; rubbish does nothing', async () => {
      const [c, q, junk] = await Promise.all([telnet(700, Buffer.from([3])), telnet(700, 'q'), telnet(700, 'hello\r\n\x00\xff'.repeat(500))]);
      assert.ok(c.ended && c.text.includes('Goodbye')); assert.ok(q.ended); assert.ok(!junk.ended);
    });
    await t.test('a browser gets a page, and the programme and reels', async () => {
      const get = (p) => fetch(home + p, { headers: { 'user-agent': 'Mozilla/5.0' } });
      assert.match(await (await get('/')).text(), /<canvas/); const { films } = await (await get('/programme.json')).json(); assert.equal(films.length, FILMS.length); assert.ok(!/"(reels|track|tune)"/.test(JSON.stringify(films)));
      const sizes = await Promise.all(films.flatMap((f) => LOOKS.map(async (l) => { const size = async (n) => (await (await get(`/reels/${l}/${f.id}.reel?from=${n}`)).arrayBuffer()).byteLength / SCREENS[l].size, last = f.pictures - 1; return (await size(0)) === Math.min(240, f.pictures) && (await size(last)) === 1 && (await get(`/reels/${l}/${f.id}.reel?from=${f.pictures}`)).status === 404; }))); assert.ok(sizes.every(Boolean));
      for (const p of ['/../package.json', '/%2e%2e/src/server.mjs', '/reels/../../README.md', '/nothing', '/reels/nothing/horse.reel', '/reels/constructor/horse.reel', '/reels/sound/train.snd', '/reels/sound/horse.reel', '/reels/blocks/horse.reel', '/reels/blocks/horse.reel?from=-1']) assert.equal((await get(p)).status, 404);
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
test('a dropped film gets a title, a card and a length from its file', () => {
  assert.deepEqual(named('late-show/The_Lost  World (1925).mp4'), { title: 'The Lost World', year: 1925 }); assert.deepEqual(named('Oddity.mkv'), { title: 'Oddity' });
  assert.equal(slug('Méliès & Co: 20,000 Leagues'), 'melies-and-co-20-000-leagues'); assert.equal(slug('???'), 'film');
  assert.deepEqual(['Gertie', 'The Lost World', 'The Phantom of the Opera', '日本', 'Supercalifragilistic'].map(cardOf), [['GERTIE'], ['THE LOST', 'WORLD'], ['PHANTOM OF', 'THE OPERA'], ['FILM'], ['SUPERCALIF']]);
  assert.deepEqual(cutsFor(400), [[0, 400]]); const c = cutsFor(6000); assert.equal(c.length, 8); assert.ok(c.every(([a, n], i) => a > 0 && a + n < 6000 && (!i || a >= c[i - 1][0] + n)));
  assert.ok(cutsFor(721).every(([a, n], i, all) => !i || a >= all[i - 1][0] + n));
});
test('a dropped film joins and leaves while the house is open, and a broken programme changes nothing', async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'house-')), at = (p) => path.join(data, p), base = new URL('../reels/', import.meta.url), ids = async () => (await (await fetch(home + '/programme.json')).json()).films.filter((f) => f.dropped).map((f) => f.id);
  const lib = (stamp, films) => { for (const l of [...LOOKS, 'sound']) { fs.mkdirSync(at('reels/' + l), { recursive: true }); const e = l === 'sound' ? 'snd' : 'reel'; for (const s of SESSIONS) fs.copyFileSync(new URL(`${l}/${s.films[0]}.${e}`, base), at(`reels/${l}/${s.films[0]}.${stamp}.${e}`)); for (const f of films) fs.copyFileSync(new URL(`${l}/robbery.${e}`, base), at(`reels/${l}/${f}.${stamp}.${e}`)); }
    fs.writeFileSync(at('next'), JSON.stringify({ stamp, films: films.map((id) => ({ id, stamp, title: '<b>Robbers 2</b>', page: 'javascript:alert(1)', sound: { name: 'x' } })), sessions: { matinee: films } })); fs.renameSync(at('next'), at('library.json')); };
  await start({ DATA: data });
  try {
    assert.deepEqual(await ids(), []); lib('a1', ['robbers-2']); await wait(3600); assert.deepEqual(await ids(), ['robbers-2']);
    assert.equal((await (await fetch(home + '/reels/edges/robbers-2.reel?from=0')).arrayBuffer()).byteLength > 1508 * 100, true); assert.equal((await fetch(home + '/reels/sound/robbers-2.snd')).status, 200);
    const page = await (await fetch(home + '/guide')).text(); assert.ok(page.includes('&lt;b&gt;Robbers 2') && !page.includes('javascript:'));
    fs.writeFileSync(at('library.json'), '{ "stamp": '); await wait(3600); assert.deepEqual(await ids(), ['robbers-2']);
    lib('a2', []); await wait(3600); assert.deepEqual(await ids(), []); assert.ok(replay((await curl('/', 700)).text).cells.every(Boolean));
    const r = await fetch(home + '/original', { redirect: 'manual' }); assert.equal(r.status, 302);
  } finally { await stop(); fs.rmSync(data, { recursive: true, force: true }); }
});
