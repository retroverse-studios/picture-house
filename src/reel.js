// A reel is a film as 2600 pictures for one of the house's screens. The file is "PH01" and then
// the pictures, one after another. Every screen's reel of a film has the same number of them.
//
// A picture is rows from the top. A row is `tall` lines that share their colours: the paper colour
// (if the screen has one, or else it is black), then `inks` ink colours, then the dots of each line,
// first dot in the high bit. Inks take turns, one for every 8 dots.
// `half`: the console shows each dot in every other TV frame only, so the eye sees it half way
// between ink and paper. That mixture is what we show.
export const MAGIC = 'PH01';
const screen = (wide, lines, tall, paper, inks, half) => { const row = paper + inks + (tall * wide) / 8; return { wide, lines, tall, paper, inks, half, row, size: (row * lines) / tall }; };
export const SCREENS = {
  blocks: screen(40, 192, 1, 1, 1, false),
  'two-tone': screen(96, 116, 2, 1, 1, true),
  edges: screen(96, 116, 2, 1, 1, true),
  'colour-cells': screen(96, 116, 2, 0, 4, true),
  'fine-cells': screen(80, 96, 1, 0, 10, true),
};
// Sound: 16 levels, two samples to a byte, the first in the high half. As many a second as an
// ordinary cartridge can play under a picture.
export const SOUND_RATE = 3579545 / 3 / 152;

// pic: { paper: one a row, ink: `inks` a row, bits: wide x lines }
export function packPicture(s, pic) {
  const out = new Uint8Array(s.size);
  for (let r = 0; r < s.lines / s.tall; r++) {
    const o = r * s.row; if (s.paper) out[o] = pic.paper[r];
    for (let k = 0; k < s.inks; k++) out[o + s.paper + k] = pic.ink[r * s.inks + k];
    for (let i = 0; i < s.tall * s.wide; i++) if (pic.bits[r * s.tall * s.wide + i]) out[o + s.paper + s.inks + (i >> 3)] |= 128 >> (i & 7);
  }
  return out;
}
// The two colours, 0 to 127, that a pixel is a mixture of: one times 128, plus the other. They
// are the same where there is no dot, and on a screen that does not flicker.
export function pairAt(s, reel, at, x, y) {
  const o = at + Math.floor(y / s.tall) * s.row, i = (y % s.tall) * s.wide + x, paper = s.paper ? reel[o] >> 1 : 0;
  if (!((reel[o + s.paper + s.inks + (i >> 3)] >> (7 - (i & 7))) & 1)) return paper * 129;
  const ink = reel[o + s.paper + ((x >> 3) % s.inks)] >> 1; return ink * 128 + (s.half ? paper : ink);
}

// What is on now. Everyone sees the same moment, because it is worked out from the clock.
// The day has sessions, each a list of films that starts at its own hour and goes round until the
// next. house: { rate, zone: hours ahead of UTC, sessions: [{ from: hour, films }], films: [{ pictures }] },
// where a session's films are places in the list of all films. The last session runs past midnight.
const DAY = 86400000, HOUR = 3600000;
export function whatsOn({ rate, zone, sessions, films }, ms) {
  const today = (((ms + zone * HOUR) % DAY) + DAY) % DAY; let session = sessions.length - 1; sessions.forEach((s, i) => { if (today >= s.from * HOUR) session = i; });
  if (today < sessions[0].from * HOUR) session = sessions.length - 1;
  const s = sessions[session], since = (today - s.from * HOUR + DAY) % DAY, ends = ms - since + ((sessions[(session + 1) % sessions.length].from - s.from + 24) % 24 || 24) * HOUR;
  const all = s.films.reduce((n, f) => n + films[f].pictures, 0), gone = Math.floor((since / 1000) * rate); let n = gone % all;
  for (let i = 0; i < s.films.length; i++) { const f = s.films[i]; if (n < films[f].pictures) return { film: f, picture: n, place: i, session, ends, next: s.films[(i + 1) % s.films.length], turn: `${session}:${gone - n}` }; n -= films[f].pictures; }
}
