// Plays the programme by the clock, so every screen, browser and terminal shows the same moment.
import { SCREENS, SOUND_RATE, pairAt, whatsOn } from './reel.js';
import { PALETTE } from './palette.js';
import { follower } from './follow.js';
const $ = (id) => document.getElementById(id), tv = $('tv'), pen = tv.getContext('2d'), title = $('title'), next = $('next'), button = $('sound');
let { rate, plain, zone, sessions, screens, films, version } = await (await fetch('/programme.json')).json(), before = Date.now(), { time } = await (await fetch('/now')).json(), after = Date.now(), ahead = time - (before + after) / 2, CARD = 4, PART = 240;
let house = { rate, zone: zone.hours, sessions, films }; const now = () => Date.now() + ahead, make = (tag, text, more = {}) => Object.assign(document.createElement(tag), { textContent: text }, more);

// Files are fetched when they are wanted, and again after a while if that fails. Reels come 20 seconds
// at a time, and old pieces are let go
const files = new Map();
function get(path) {
  if (!files.has(path)) { const f = { data: null }; files.set(path, f); if (files.size > 12) files.delete(files.keys().next().value); fetch(path).then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then((b) => { f.data = new Uint8Array(b); }).catch(() => setTimeout(() => files.delete(path), 3000)); }
  return files.get(path).data;
}
const reel = (f, n) => get(`/reels/${sharp()}/${f.id}.reel?from=${n - (n % PART)}&v=${version}`), track = (f) => get(`/reels/sound/${f.id}.snd?v=${version}`);

// The screens: each has an address, and changing over keeps the place and the sound
let look, shown = ''; const TEST = { id: 'test-card', channel: 9, name: 'Test card', about: 'Colour bars, greys and a circle, for setting up a television. An ordinary cartridge draws it, with every part of the console\'s picture chip. It is a still picture, with no sound.' }, FILM = { id: 'film', channel: 10, name: 'Original', about: 'The film itself, as ordinary video, at the same moment as the other screens. Where there is no video, as with the coming attractions, you see Fine cells.' }, all = [...screens, FILM, TEST].sort((a, b) => a.channel - b.channel), still = () => look === TEST.id;
const tape = follower(), filmed = (f) => look === FILM.id && f.original, sharp = () => (look === FILM.id ? 'fine-cells' : look), on = () => button.getAttribute('aria-pressed') === 'true';
// How far into the film we are, finer than one picture
const exactly = (picture) => (picture + (((now() % 86400000) / 1000) * rate) % 1) / rate;
const follow = () => { const { film, picture } = whatsOn(house, now()), f = films[film]; if (!filmed(f)) { tape.stop(); return false; } return tape.keep(`/originals/${f.id}.mp4?v=${version}`, exactly(picture), on() ? 0.6 : 0); }; setInterval(follow, 250);
function go() {
  const path = location.pathname === '/moviecart' ? '/fine-cells' : location.pathname;   // its name until December 2026
  look = all.find((s) => path === '/' + s.id)?.id ?? plain; const s = all.find((q) => q.id === look);
  for (const a of $('screens').children) if (a.dataset.id === look) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  $('line').textContent = `curl ${still() || look === FILM.id ? '' : '-N '}${location.host}${look === plain ? '' : '/' + look}`; document.title = look === plain ? 'The All-Day Picture House' : `${s.name}: The All-Day Picture House`;
}
for (const s of all) {
  const a = make('a', '', { href: s.id === plain ? '/' : '/' + s.id }); a.append(make('b', s.channel), ' ' + s.name); a.dataset.id = s.id;
  a.onclick = (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); if (s.id !== look) { history.pushState(null, '', a.href); go(); } };
  $('screens').append(a); $('looks').append(make('dt', `${s.channel}. ${s.name}`), make('dd', s.about));
}
addEventListener('popstate', go); go();
const list = () => { $('films').replaceChildren(); for (const f of films) if (!f.guide) { const li = document.createElement('li'), a = make(f.page ? 'a' : 'span', f.title); if (f.page) a.href = f.page; li.append(a, `${f.year ? ', ' + f.year : ''}. ${f.by ? f.by + '. ' : ''}${f.sound ? 'Sound: ' + f.sound : 'Silent'}.`); $('films').append(li); } }; list();

const name = (f) => f.title + (f.year && !f.guide ? `, ${f.year}` : '');

// What is on, and when, by the visitor's own clock
function programme() {
  const { picture, place, session, ends } = whatsOn(house, now()), list = sessions[session].films, clock = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), rows = []; let at = now() - (picture / rate) * 1000;
  for (let i = 0; i < list.length && at < ends; i++) { const f = films[list[(place + i) % list.length]]; if (!f.guide) { const tr = document.createElement('tr'); tr.append(make('td', i ? clock(at - ahead) : 'Now'), make('td', name(f))); if (!i) tr.className = 'on'; rows.push(tr); } at += (f.pictures / rate) * 1000; }
  $('guide').replaceChildren(...rows); let from = ends;
  $('sessions').replaceChildren(...sessions.map((_, i) => sessions[(session + i) % sessions.length]).map((s, i) => {
    const li = document.createElement('li'), when = i ? `from ${clock(from - ahead)}` : `on now, until ${clock(ends - ahead)}`; if (i) from += ((sessions[(sessions.indexOf(s) + 1) % sessions.length].from - s.from + 24) % 24) * 3600000;
    li.append(make('b', s.name), ` (${when}): ${s.films.map((f) => films[f]).filter((f) => !f.guide).map((f) => f.title).join(', ')}.`); return li;
  }));
}

// A dot on a screen that flickers is seen as half of one colour and half of the other, as light adds up
const light = (v) => (v / 255) ** 2.2, mixed = [];
const seen = (pair) => (mixed[pair] ??= PALETTE[pair >> 7].map((v, c) => Math.round(255 * ((light(v) + light(PALETTE[pair & 127][c])) / 2) ** (1 / 2.2))));
let image, listed = '', card = null;
// The test card: fetched once, and drawn once
function test() {
  if (shown === TEST.id) return; card ??= fetch('/test-card.bin').then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then((b) => (card = new Uint8Array(b)), () => setTimeout(() => (card = null), 3000)); if (!(card instanceof Uint8Array)) return;
  tv.className = ''; tv.width = 160; tv.height = 192; image = pen.createImageData(160, 192); for (let i = 0; i < card.length; i++) image.data.set([...PALETTE[card[i]], 255], i * 4); pen.putImageData(image, 0, 0); shown = TEST.id; $('original').hidden = true; title.textContent = 'Test card'; next.textContent = 'The films are still playing on the other screens.'; tv.setAttribute('aria-label', 'A test card: colour bars, greys, a grid and a circle');
}
(function show() {
  if (still()) { test(); return requestAnimationFrame(show); }
  const { film, picture, next: after, turn } = whatsOn(house, now()), f = films[film], then = films[after], s = SCREENS[sharp()], real = filmed(f), data = real ? follow() : reel(f, picture), soon = picture + 8 * rate; if (soon < f.pictures) real || reel(f, soon); else if (!filmed(then)) reel(then, 0);
  if (turn !== listed) { listed = turn; programme(); }
  const key = `${look}:${film}:${picture}`;
  if (data && (real || key !== shown)) {
    if (real) { if (tv.width !== 480) { tv.width = 480; tv.height = 360; image = null; } tv.className = 'film'; pen.drawImage(tape.video, 0, 0, 480, 360); } else {
    if (image?.width !== s.wide || image.height !== s.lines) { tv.className = ''; tv.width = s.wide; tv.height = s.lines; image = pen.createImageData(s.wide, s.lines); }
    for (let y = 0, i = 0; y < s.lines; y++) for (let x = 0; x < s.wide; x++, i += 4) { const c = seen(pairAt(s, data, (picture % PART) * s.size, x, y)); image.data[i] = c[0]; image.data[i + 1] = c[1]; image.data[i + 2] = c[2]; image.data[i + 3] = 255; }
    pen.putImageData(image, 0, 0); }
    shown = key;
    const t = name(f), o = $('original'); o.hidden = !f.page; if (f.page && o.href !== f.page) o.href = f.page; if (title.textContent !== t) { title.textContent = t; tv.setAttribute('aria-label', 'Now showing: ' + t); }
    const left = Math.ceil((f.pictures - picture) / rate), n = `${f.by ? f.by + '. ' : ''}Next: ${then.title}, in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; if (next.textContent !== n) next.textContent = n;
  }
  requestAnimationFrame(show);
})();

// A film can join or leave while someone is watching
setInterval(async () => {
  try {
    if ((await (await fetch('/now')).json()).version === version) return;
    ({ sessions, films, version, zone } = await (await fetch('/programme.json')).json()); house = { rate, zone: zone.hours, sessions, films }; hush(); shown = listed = ''; list();
  } catch { /* try again in a minute */ }
}, 60000);

// Sound, by the same clock. It starts after a film's title card. Browsers want a click first
let audio = null, playing = null;                          // playing: { film, from, node }, from: when the film's sound began, in audio time
const hush = () => { if (playing) { playing.node.onended = null; playing.node.stop(); playing = null; } };
function waveOf(f, bytes) {
  if (f.wave) return f.wave; const n = Math.floor(((f.pictures / rate) - CARD) * SOUND_RATE), step = SOUND_RATE / audio.sampleRate, buffer = audio.createBuffer(1, Math.floor(n / step), audio.sampleRate), to = buffer.getChannelData(0);
  for (let i = 0; i < to.length; i++) { const k = Math.floor(i * step); to[i] = (((bytes[k >> 1] >> (k & 1 ? 0 : 4)) & 15) - 7.5) / 7.5; }
  return (f.wave = buffer);
}
function listen() {
  if (audio?.state !== 'running') return; if (still()) return hush();
  const { film, picture, next: after } = whatsOn(house, now()), f = films[film], then = films[after]; if (filmed(f)) return hush(); if (then.sound) track(then);
  const at = exactly(picture) - CARD;
  if (playing && (playing.film !== film || Math.abs(audio.currentTime - playing.from - at) > 0.12)) hush();
  const bytes = f.sound && track(f); if (playing || !bytes || at > f.pictures / rate - CARD - 0.1) return;
  const node = audio.createBufferSource(); node.buffer = waveOf(f, bytes); node.connect(audio.out); node.start(audio.currentTime + Math.max(0, -at), Math.max(0, at)); playing = { film, from: audio.currentTime - at, node };
}
button.onclick = async () => {
  const on = button.getAttribute('aria-pressed') !== 'true'; button.setAttribute('aria-pressed', on); button.textContent = on ? 'Turn the sound off' : 'Turn the sound on';
  if (!on) { hush(); await audio.suspend(); return; }
  if (!audio) { audio = new AudioContext(); const soft = audio.createBiquadFilter(); soft.frequency.value = 5000; audio.out = audio.createGain(); audio.out.gain.value = 0.4; audio.out.connect(soft).connect(audio.destination); setInterval(listen, 200); }
  await audio.resume(); listen();
};
