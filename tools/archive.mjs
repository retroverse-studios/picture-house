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
// Downloads into `to`. Slow is fine: the Archive often is. If it stops for a minute or is cut off, it carries on from
// where it was, and only gives up after three tries that bring nothing. What has arrived is kept for the next time,
// with a note beside it of the address and the whole size, so that a file that has changed is started again.
export async function download(address, to, most = Infinity, { quiet = 60000, pause = 10000 } = {}) {
  const note = to + '.json', have = () => fs.statSync(to, { throwIfNoEntry: false })?.size ?? 0, clear = () => { fs.rmSync(to, { force: true }); fs.rmSync(note, { force: true }); }, mb = (n) => Math.round(n / 1e6);
  let known = null; try { known = JSON.parse(fs.readFileSync(note)); } catch { /* nothing to carry on from */ } if (known?.address !== address) { clear(); known = null; }
  for (let idle = 0; ;) {
    const before = have();
    try { await piece(before); fs.rmSync(note, { force: true }); return have(); } catch (e) {
      if (e.final) { clear(); throw e; } idle = have() > before ? 0 : idle + 1; if (idle > 2 || (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429)) throw e; await new Promise((r) => setTimeout(r, pause * (idle + 1)));
    }
  }
  async function piece(from) {
    const stop = new AbortController(), wait = () => setTimeout(() => stop.abort(new Error('the download stopped arriving')), quiet); let timer = wait();
    try {
      const r = await fetch(address, { headers: { ...AGENT.headers, 'Accept-Encoding': 'identity', ...(from ? { Range: `bytes=${from}-` } : {}) }, signal: stop.signal }), too = (n) => { if (n > most) throw Object.assign(new Error(`it is ${mb(n)} MB, and the most allowed is ${mb(most)}`), { final: true }); };
      if (r.status === 416) { await r.body?.cancel(); clear(); throw new Error('the file has changed'); } if (!r.ok) { await r.body?.cancel(); throw Object.assign(new Error(`${new URL(address).host} said ${r.status}`), { status: r.status }); }
      const on = r.status === 206, [, start, all] = r.headers.get('content-range')?.match(/^bytes (\d+)-\d+\/(\d+)$/) ?? [], total = on ? Number(all) : Number(r.headers.get('content-length')) || 0;
      if (on && (Number(start) !== from || !total || (known?.total && known.total !== total))) { await r.body.cancel(); clear(); known = null; throw new Error('the file has changed'); }
      if (total > most) await r.body.cancel(); too(total); known = { address, total }; fs.writeFileSync(note, JSON.stringify(known)); let got = on ? from : 0;
      await pipeline(Readable.fromWeb(r.body), new Transform({ transform(b, _, next) { clearTimeout(timer); timer = wait(); got += b.length; try { too(got); next(null, b); } catch (e) { next(e); } } }), fs.createWriteStream(to, { flags: on ? 'a' : 'w' }));
      if (total && got !== total) throw new Error('the download was cut short');
    } catch (e) { throw stop.signal.aborted ? stop.signal.reason : e; } finally { clearTimeout(timer); }
  }
}
