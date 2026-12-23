// The Internet Archive: looks things up, picks the best copy of a film, and downloads. Shared by find-films.mjs and fetch-films.mjs.
import fs from 'node:fs';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
export const AGENT = { headers: { 'User-Agent': 'generic-client/1.0' } };
export const json = async (u) => { for (let i = 0; ; i++) try { const r = await fetch(u, { ...AGENT, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`${new URL(u).host} said ${r.status}`); return await r.json(); } catch (e) { if (i === 2) throw e; await new Promise((r) => setTimeout(r, 2000)); } };
export const one = (v) => String(Array.isArray(v) ? v[0] : v ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const secs = (l) => /:/.test(l ?? '') ? String(l).split(':').reduce((n, v) => n * 60 + Number(v), 0) : Number(l) || 0;
// The smallest copy that is still bigger than the screen
export async function copyOf(id) {
  const m = await json('https://archive.org/metadata/' + encodeURIComponent(id)), vids = (m.files ?? []).filter((f) => /\.(mp4|m4v|ogv|avi|mpe?g)$/i.test(f.name) && Number(f.size) > 0 && f.private !== 'true'), long = Math.max(0, ...vids.map((f) => secs(f.length)));
  const whole = vids.filter((f) => secs(f.length) > long * 0.95), big = whole.filter((f) => !f.height || Number(f.height) >= 200), f = (big.length ? big : whole).sort((a, b) => (/\.(mp4|m4v)$/i.test(b.name) - /\.(mp4|m4v)$/i.test(a.name)) || a.size - b.size)[0]; if (!f || long < 20) return null;
  const creator = one(m.metadata.director ?? m.metadata.creator);
  return { file: f.name, size: Number(f.size), long, title: one(m.metadata.title), year: Number(one(m.metadata.year ?? m.metadata.date).match(/\d{4}/)?.[0]) || undefined, by: creator && creator.length < 60 ? creator : undefined };
}
export const addressOf = (id, file) => `https://archive.org/download/${encodeURIComponent(id)}/${file.split('/').map(encodeURIComponent).join('/')}`;
// Gives up after a minute with nothing arriving. Slow is fine: the Archive often is
export async function download(address, to, most = Infinity, quiet = 60000) {
  const stop = new AbortController(), wait = () => setTimeout(() => stop.abort(new Error('the download stopped arriving')), quiet); let timer = wait();
  try { return await arrive(); } finally { clearTimeout(timer); }
  async function arrive() {
  const r = await fetch(address, { ...AGENT, signal: stop.signal }); if (!r.ok) throw new Error(`${new URL(address).host} said ${r.status}`); const size = r.headers.get('content-encoding') ? 0 : Number(r.headers.get('content-length')); if (size > most) { await r.body.cancel(); throw new Error(`it is ${Math.round(size / 1e6)} MB, and the most allowed is ${Math.round(most / 1e6)}`); }
  let got = 0; const count = new Transform({ transform(b, _, next) { clearTimeout(timer); timer = wait(); got += b.length; next(got > most ? new Error(`it is more than ${Math.round(most / 1e6)} MB`) : null, b); } });
  try { await pipeline(Readable.fromWeb(r.body), count, fs.createWriteStream(to)); if (size && got !== size) throw new Error('the download was cut short'); } catch (e) { fs.rmSync(to, { force: true }); throw e; } return got;
  }
}
