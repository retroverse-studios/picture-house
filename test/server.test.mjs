// Starts the real server on spare ports and watches from several seats at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { shrink, draw, ROWS } from '../src/terminal.js';
import { WIDE, SIZE, packPicture, colourAt, whatsOn } from '../src/reel.js';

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
function replay(text) {
  const cells = Array(WIDE * ROWS).fill(''); let row = 0, col = 0, fg = '', bg = '', beyond = false;
  for (const m of text.matchAll(/\x1b\[([\d;]*)([A-Za-z])|([^\x1b])/g)) {
    if (m[2] === 'H') [row, col] = m[1].split(';').map((v) => v - 1);
    else if (m[2] === 'm') { const p = m[1].split(';'); for (let i = 0; i < p.length;) { if (p[i] === '0') { fg = bg = ''; i++; } else { const n = p[i + 1] === '5' ? 3 : 5, c = p.slice(i + 1, i + n).join(); if (p[i] === '38') fg = c; else bg = c; i += n; } } }
    else if (m[3] === '▀') { if (row >= ROWS / 2 || col >= 80) beyond = true; else { cells[row * 2 * WIDE + (col >> 1)] = fg; cells[(row * 2 + 1) * WIDE + (col >> 1)] = bg; } col++; }
    else if (m[3]) col++;
  }
  return { cells, beyond };
}

test('a picture survives being packed', () => {
  const pic = { paper: new Uint8Array(192), ink: new Uint8Array(192), bits: new Uint8Array(192 * 40) };
  for (let i = 0; i < 192; i++) { pic.paper[i] = (i * 2) & 254; pic.ink[i] = (i * 6 + 2) & 254; } for (let i = 0; i < pic.bits.length; i++) pic.bits[i] = (i * 7919 >> 3) & 1;
  const p = packPicture(pic); for (let y = 0; y < 192; y++) for (let x = 0; x < 40; x++) assert.equal(colourAt(p, 0, x, y), pic.bits[y * 40 + x] ? pic.ink[y] : pic.paper[y]);
});
test('drawing only what changed ends with the same screen as drawing it all', () => {
  const reel = fs.readFileSync(new URL('../reels/dance.reel', import.meta.url)).subarray(4);
  for (const colours of ['256', 'full']) { let was = shrink(reel, 60 * SIZE), text = draw(null, was, 'x', colours);
    for (let n = 61; n < 160; n++) { const now = shrink(reel, n * SIZE); text += draw(was, now, null, colours); was = now; }
    const a = replay(text), b = replay(draw(null, was, 'x', colours)); assert.deepEqual(a.cells, b.cells); assert.ok(!a.beyond && b.cells.every(Boolean)); }
});
test('the clock goes round every film and back to the first', () => {
  const f = [{ pictures: 24 }, { pictures: 12 }]; assert.deepEqual([0, 1999, 2000, 2999, 3000].map((t) => { const w = whatsOn(f, 12, t); return [w.film, w.picture]; }), [[0, 0], [0, 23], [1, 0], [1, 11], [0, 0]]);
});
test('the house', async (t) => {
  await start();
  try {
    await t.test('two seats see the same screen, by curl and by telnet', async () => {
      const [a, b] = await Promise.all([curl('/', 1500), telnet(1500)]); assert.equal(a.status, 200);
      for (const s of [a.text, b.text]) { const r = replay(s); assert.ok(r.cells.every(Boolean) && !r.beyond); assert.ok(s.length < 400000); }
      const x = replay(a.text).cells, y = replay(b.text).cells, same = x.filter((v, i) => v === y[i]).length; assert.ok(same > x.length * 0.7, 'alike: ' + same);
    });
    await t.test('Ctrl-C and q leave by telnet; rubbish does nothing', async () => {
      const [c, q, junk] = await Promise.all([telnet(700, Buffer.from([3])), telnet(700, 'q'), telnet(700, 'hello\r\n\x00\xff'.repeat(500))]);
      assert.ok(c.ended && c.text.includes('Goodbye')); assert.ok(q.ended); assert.ok(!junk.ended);
    });
    await t.test('a browser gets a page, and the programme and reels', async () => {
      const get = (p) => fetch(home + p, { headers: { 'user-agent': 'Mozilla/5.0' } });
      assert.match(await (await get('/')).text(), /<canvas/); const { films } = await (await get('/programme.json')).json(); assert.equal(films.length, 4); assert.ok(!JSON.stringify(films).includes('"reel"'));
      const sizes = await Promise.all(films.map(async (f) => (await (await get(`/reels/${f.id}.reel`)).arrayBuffer()).byteLength === f.pictures * SIZE)); assert.ok(sizes.every(Boolean));
      for (const p of ['/../package.json', '/%2e%2e/src/server.mjs', '/reels/../../README.md', '/nothing']) assert.equal((await get(p)).status, 404);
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
    await t.test('fifty watch at once, one of them not reading, and time runs out', async () => {
      const lazy = net.connect(TEL, '127.0.0.1'); lazy.on('error', () => {}); lazy.pause();
      const r = await Promise.all(Array.from({ length: 49 }, () => telnet(2200))); assert.ok(r.every((s) => s.text.length > 5000)); assert.ok(r.every((s) => s.ended && s.text.includes('Time is up'))); lazy.destroy();
    });
  } finally { await stop(); }
});
