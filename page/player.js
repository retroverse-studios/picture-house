// Plays the programme by the clock, so a browser and a terminal show the same moment.
import { SIZE, WIDE, LINES, colourAt, whatsOn } from './reel.js';
import { PALETTE } from './palette.js';
const tv = document.getElementById('tv'), pen = tv.getContext('2d'), image = pen.createImageData(WIDE, LINES), title = document.getElementById('title'), next = document.getElementById('next');
const { rate, films } = await (await fetch('programme.json')).json(), before = Date.now(), { time } = await (await fetch('now')).json(), after = Date.now(), ahead = time - (before + after) / 2;
const reels = films.map(() => null), get = (i) => (reels[i] ??= { wait: fetch(`reels/${films[i].id}.reel`).then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then((b) => { reels[i].data = new Uint8Array(b); }).catch(() => { setTimeout(() => { reels[i] = null; }, 3000); }) });
const list = document.getElementById('films');
for (const f of films) { const li = document.createElement('li'), a = document.createElement(f.page ? 'a' : 'span'); a.textContent = f.title; if (f.page) a.href = f.page; li.append(a, `, ${f.year}. ${f.by}`); list.append(li); }
let shown = '';
(function show() {
  const { film, picture } = whatsOn(films, rate, Date.now() + ahead), f = films[film], after = (film + 1) % films.length; get(film); if (picture > f.pictures - 30 * rate) get(after);
  const key = film + ':' + picture, data = reels[film]?.data;
  if (key !== shown && data) {
    for (let y = 0, i = 0; y < LINES; y++) for (let x = 0; x < WIDE; x++, i += 4) { const c = PALETTE[colourAt(data, picture * SIZE, x, y) >> 1]; image.data[i] = c[0]; image.data[i + 1] = c[1]; image.data[i + 2] = c[2]; image.data[i + 3] = 255; }
    pen.putImageData(image, 0, 0); shown = key;
    const t = `${f.title}, ${f.year}`; if (title.textContent !== t) { title.textContent = t; tv.setAttribute('aria-label', 'Now showing: ' + t); }
    const left = Math.ceil((f.pictures - picture) / rate), n = `${f.by}. Next: ${films[after].title}, in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; if (next.textContent !== n) next.textContent = n;
  }
  requestAnimationFrame(show);
})();
