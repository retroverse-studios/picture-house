// Makes the programme guide from programme.json, guide-notes.json and the reels: page/guide.html, and the
// same as page/picture-house-guide.pdf. Run it after make-reels.mjs. Needs ImageMagick and Google Chrome (or set CHROME).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SCREENS, pairAt } from '../src/reel.js';
import { PALETTE } from '../src/palette.js';

const top = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), read = (p) => JSON.parse(fs.readFileSync(path.join(top, p))), { rate, films, sessions, screens } = read('programme.json'), notes = read('guide-notes.json');
const shown = [...new Set(sessions.flatMap((s) => s.films))].map((id) => films.find((f) => f.id === id)).filter((f) => !f.guide), LOOKS = ['two-tone', 'moviecart', 'edges'];
const missing = shown.filter((f) => !notes[f.id]); if (missing.length) throw new Error('no notes for ' + missing.map((f) => f.id).join(', '));
const h = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const seconds = (f) => (fs.statSync(path.join(top, `reels/blocks/${f.id}.reel`)).size - 4) / SCREENS.blocks.size / rate, long = (s) => s < 90 ? `${Math.round(s)} seconds` : `${Math.round(s / 60)} minutes`;
const hour = (n) => `${n % 12 || 12} ${n < 12 ? 'am' : 'pm'}`;

// One moment of a film on one screen, as a PNG in the page. Pairs of colours are averaged as light, as an eye does
function still(f, look, at) {
  const s = SCREENS[look], W = 320, H = 224, b = Buffer.alloc(s.size), fd = fs.openSync(path.join(top, `reels/${look}/${f.id}.reel`)), px = Buffer.alloc(W * H * 3);
  const got = fs.readSync(fd, b, 0, s.size, 4 + Math.round(at * rate) * s.size); fs.closeSync(fd); if (got !== s.size) throw new Error(`${f.id} has no picture at ${at} s`);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const p = pairAt(s, b, 0, Math.floor((x * s.wide) / W), Math.floor((y * s.lines) / H)), a = PALETTE[p >> 7], d = PALETTE[p & 127]; px.set(a.map((v, i) => Math.round((((v / 255) ** 2.2 + (d[i] / 255) ** 2.2) / 2) ** (1 / 2.2) * 255)), (y * W + x) * 3); }
  return 'data:image/png;base64,' + execFileSync('magick', ['-size', `${W}x${H}`, '-depth', '8', 'rgb:-', '-define', 'png:compression-level=9', 'PNG8:-'], { input: px }).toString('base64');
}
const name = (look) => screens.find((s) => s.id === look).name;
const entry = (f) => { const n = notes[f.id], on = sessions.filter((s) => s.films.includes(f.id)).map((s) => s.name.toLowerCase());
  return `<article id="${f.id}"><h3>${h(f.title.replace(/: the highlights$/, ''))}</h3><p class="by">${h(f.by)}, ${f.year}. On in the ${on.join(' and the ')}, for ${long(seconds(f))}.</p>
<div class="stills">${n.stills.map((t, i) => `<img src="${still(f, LOOKS[i], t)}" alt="A moment of the film on the ${name(LOOKS[i])} screen" width="320" height="224">`).join('')}</div>
<p>${h(n.story)}</p><p>${h(n.back)}</p><p><b>What we show:</b> ${h(n.here)}${f.sound ? ` <b>Sound:</b> ${h(f.sound.name)}.` : ' It has no sound here.'}</p>
<p class="links"><b>The original:</b> <a href="${h(f.page)}">${h(new URL(f.page).host.replace(/^www\./, ''))}</a>. <b>Read more:</b> ${n.more.map(([t, u]) => `<a href="${h(u)}">${h(t)}</a>`).join('; ')}.</p></article>`; };

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Programme guide: The All-Day Picture House</title>
<meta name="description" content="The story and background of every film at the All-Day Picture House, with links to the originals.">
<style>
  body { margin: 0; background: #faf8f1; color: #1b1b1f; font: 17px/1.55 Georgia, serif; } main { max-width: 760px; margin: 0 auto; padding: 28px 20px 50px; }
  h1, h2, h3 { font-family: ui-monospace, Menlo, Consolas, monospace; line-height: 1.2; } h1 { font-size: clamp(26px, 6vw, 40px); margin: 0 0 8px; } h2 { font-size: 23px; margin: 40px 0 8px; } h3 { font-size: 20px; margin: 0; }
  section { break-inside: avoid; } article { margin: 0 0 34px; padding-top: 16px; border-top: 2px solid #1b1b1f; break-inside: avoid; } article p { margin: 8px 0; } .by, .links { font-size: 15px; } .by { color: #55545f; }
  .stills { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 10px 0; } img { width: 100%; height: auto; display: block; image-rendering: pixelated; } a { color: #1a4f8a; overflow-wrap: anywhere; }
  table { border-collapse: collapse; width: 100%; } td { padding: 5px 12px 5px 0; vertical-align: top; border-top: 1px solid #c9c6ba; } td:first-child { white-space: nowrap; font-weight: 700; }
  @page { size: A4; margin: 15mm 16mm; } @media print { body { background: #fff; font-size: 10.5pt; line-height: 1.42; } main { max-width: none; padding: 0; } h1 { font-size: 26pt; } h2 { font-size: 15pt; margin: 18pt 0 6pt; break-after: avoid; } h3 { font-size: 13pt; } article { margin-bottom: 16pt; padding-top: 9pt; } .by, .links { font-size: 9.5pt; } .stills { max-width: 150mm; } .screen { display: none; } }
</style></head><body><main>
<h1>The All-Day Picture House</h1>
<p>Programme guide. Old films, and two newer ones, as an Atari 2600 would show them, at <a href="https://picture-house.retroverse.studio/">picture-house.retroverse.studio</a>.<span class="screen"> You can also <a href="/picture-house-guide.pdf" download>download this guide as a PDF</a>.</span></p>
<h2>The day</h2>
<table>${sessions.map((s, i) => `<tr><td>${h(s.name)}</td><td>${hour(s.from)} to ${hour(sessions[(i + 1) % sessions.length].from)}</td><td>${s.films.map((id) => films.find((f) => f.id === id)).filter((f) => !f.guide).map((f) => `<a href="#${f.id}">${h(f.title.replace(/: the highlights$/, ''))}</a>`).join(', ')}</td></tr>`).join('')}</table>
<p>These are Perth times, in Western Australia (UTC+8). The page shows them in your own. Each session opens with a short guide on the screen and then goes round and round.</p>
<p>Every film plays on five screens at the same moment, each in a look of its own. The three pictures with each film come from ${LOOKS.map(name).join(', ').replace(/, ([^,]*)$/, ' and $1')}, in that order.</p>
<h2>The films</h2>
${shown.map(entry).join('\n')}
<section><h2>Rights</h2>
<p><i>Big Buck Bunny</i> is &copy; copyright 2008, Blender Foundation / <a href="https://peach.blender.org/">www.bigbuckbunny.org</a>. <i>Caminandes: Llamigos</i> is by the <a href="https://studio.blender.org/films/caminandes-3/">Blender Institute</a>, 2016. Both are under <a href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</a>. We cut them and redrew them in the console's colours, and pictures from both are in this guide. The other films are in the public domain in the United States, as far as we can tell. Rules differ in other countries. Disney, NASA and Atari have no part in this.</p></section>
<section><h2>Who made this, and how</h2>
<p>I am Michael Borck. I have followed the Atari 2600 scene for years, and I am not an expert on the machine or on old films. The picture house and this guide were made with the help of generative AI models, under my direction. <a href="https://github.com/retroverse-studios/picture-house/blob/main/AI-USE.md">AI-USE.md</a> has the details. Most of the facts in the guide come from the pages it links to. Mistakes may remain. If you find one, please <a href="https://github.com/retroverse-studios/picture-house/issues">open an issue</a>.</p></section>
</main></body></html>
`;
const page = path.join(top, 'page/guide.html'), pdf = path.join(top, 'page/picture-house-guide.pdf'), own = fs.mkdtempSync(path.join(os.tmpdir(), 'guide-')); fs.writeFileSync(page, html);
execFileSync(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--user-data-dir=' + own, '--no-pdf-header-footer', '--print-to-pdf=' + pdf, pathToFileURL(page).href], { stdio: 'ignore', timeout: 60000 }); fs.rmSync(own, { recursive: true, force: true });
console.log(`${shown.length} films, guide.html ${(html.length / 1024).toFixed(0)} KB, PDF ${(fs.statSync(pdf).size / 1024).toFixed(0)} KB`);
