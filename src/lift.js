// Lifts the shadows of dark scenes before a film is converted. More contrast does not help there: a night
// scene nearly always has a lamp or a face in it, so its light already runs from black to white. What
// is dark is most of the picture, so what we measure is the middle light of a frame (half of it is
// darker), and what we change is the shadows, with a gamma curve that leaves the bright parts alone.
//
// A scene is measured as a whole, and evened out over some seconds, or the picture would pump. A lifted
// night stays darker than day. A film can say "lift": false, for a dark that is meant, as behind the outlaw.
const lum = (f, i) => f[i] * 0.299 + f[i + 1] * 0.587 + f[i + 2] * 0.114, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const LIFTED = 1;      // add one after any change here, and dropped films are made again with it
export const SMALL = [48, 34], DARK = 48, NIGHT = 14;      // a middle light under DARK is a dark scene; at NIGHT or less it gets the whole lift
// How strong for each look: 1 less this is the gamma at its strongest. Dots on black turn to speckle sooner than flat colours do
export const STRENGTH = { blocks: 0.4, 'two-tone': 0.42, edges: 0.5, 'colour-cells': 0.28, 'fine-cells': 0.28 };

// Small RGB frames of the whole film in, and for each: how dark its scene is, 0 to 1, and the scene's bright end.
export function measure(small, rate) {
  const [w, h] = SMALL, n = w * h, seen = small.map((f) => { const bars = new Float32Array(32), l = new Float32Array(n); let vivid = 0; for (let i = 0; i < n; i++) { l[i] = lum(f, i * 3); bars[Math.min(31, l[i] >> 3)] += 1 / n; vivid += Math.max(f[i * 3], f[i * 3 + 1], f[i * 3 + 2]) - Math.min(f[i * 3], f[i * 3 + 1], f[i * 3 + 2]); } l.sort(); return { bars, middle: l[n >> 1], high: l[Math.floor(n * 0.985)], vivid: vivid / n }; });
  // A cut: the spread of light changes at once
  const cuts = [0]; seen.forEach((s, i) => { if (i && s.bars.reduce((d, v, k) => d + Math.abs(v - seen[i - 1].bars[k]), 0) > 0.7) cuts.push(i); }); cuts.push(seen.length);
  const out = [], reach = Math.round(rate * 2.5);
  for (let c = 0; c + 1 < cuts.length; c++) { const part = seen.slice(cuts[c], cuts[c + 1]);
    for (let i = 0; i < part.length; i++) { const near = part.slice(Math.max(0, i - reach), i + reach + 1), mean = (k) => near.reduce((s, q) => s + q[k], 0) / near.length; out.push({ dark: clamp((DARK - mean('middle')) / (DARK - NIGHT), 0, 1), high: mean('high') }); } }
  // A black and white film can carry a trace of colour, which a lift would show
  const grey = seen.map((s) => s.vivid).sort((a, b) => a - b)[Math.floor(seen.length * 0.9)] < 7; return { frames: out, grey, cuts: cuts.length - 2 };
}
// One frame, w x h, with `each` bytes to a pixel (3 or 4). Returns the same frame if the scene is not dark
export function lift(f, w, h, each, { dark, high }, grey, strength) {
  if (dark < 0.02) return f; const n = w * h, l = new Float32Array(n), soft = new Float32Array(n), mid = new Float32Array(n), out = Uint8Array.from(f), gamma = 1 - dark * strength, top = clamp(high, 60, 255), reach = clamp(170 / top, 1, 1 + 0.5 * dark);
  for (let i = 0; i < n; i++) l[i] = lum(f, i * each);
  // Grain is lifted too, so in the shadows a pixel is mostly the average of its neighbours
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -2; k <= 2; k++) s += l[y * w + clamp(x + k, 0, w - 1)]; mid[y * w + x] = s / 5; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -2; k <= 2; k++) s += mid[clamp(y + k, 0, h - 1) * w + x]; soft[y * w + x] = s / 5; }
  for (let i = 0; i < n; i++) {
    const shade = clamp(1 - l[i] / 70, 0, 1) * dark * 0.7, v = l[i] + (soft[i] - l[i]) * shade, to = v >= top ? v : Math.pow(Math.max(0, v - 2) / (top - 2), gamma) * top * reach, k = to / Math.max(1, l[i]);   // the lowest two steps are black, not detail
    for (let c = 0; c < 3; c++) out[i * each + c] = clamp(grey ? to : f[i * each + c] * Math.min(k, 6), 0, 255);
  }
  return out;
}
