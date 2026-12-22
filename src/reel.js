// A reel is a film as 2600 pictures: 40 blocks by 192 lines, two of the console's colours on
// each line. The file is "PH01", then 1,344 bytes a picture: for every line from the top, the
// paper colour, the ink colour and five bytes of dots, first dot in the high bit.
export const WIDE = 40, LINES = 192, ROW = 7, SIZE = LINES * ROW, MAGIC = 'PH01';

export function packPicture(pic) {
  const out = new Uint8Array(SIZE);
  for (let y = 0; y < LINES; y++) {
    out[y * ROW] = pic.paper[y]; out[y * ROW + 1] = pic.ink[y];
    for (let x = 0; x < WIDE; x++) if (pic.bits[y * WIDE + x]) out[y * ROW + 2 + (x >> 3)] |= 128 >> (x & 7);
  }
  return out;
}
export const colourAt = (reel, at, x, y) => reel[at + y * ROW + ((reel[at + y * ROW + 2 + (x >> 3)] >> (7 - (x & 7))) & 1)];

// What is on now. Everyone sees the same moment, because it is worked out from the clock.
export function whatsOn(films, rate, ms) {
  const all = films.reduce((n, f) => n + f.pictures, 0); let n = Math.floor((ms / 1000) * rate) % all;
  for (let i = 0; i < films.length; i++) { if (n < films[i].pictures) return { film: i, picture: n }; n -= films[i].pictures; }
}
