// A reel is a film as 2600 pictures for one of the house's screens. The file is "PH01" and then
// the pictures, one after another. Every screen's reel of a film has the same number of them.
//
// A picture is rows from the top. A row is `tall` lines that share their colours: the paper colour
// (if the screen has one, or else it is black), then `inks` ink colours, then the dots of each line,
// first dot in the high bit. Inks take turns, one for every 8 dots.
// `turns`: with 2, a picture is two such pictures one after the other, which a console shows in turn, for four tones.
// The console shows each dot in every other TV frame only, so the eye sees it half way between ink and paper, and
// with two turns the average of both. That mixture is what we show.
export const MAGIC = 'PH01';
const screen = (wide, lines, tall, paper, inks, turns = 1) => { const row = paper + inks + (tall * wide) / 8; return { wide, lines, tall, paper, inks, turns, row, size: ((row * lines) / tall) * turns }; };
export const SCREENS = {
  'two-tone': screen(96, 116, 2, 1, 1),
  'four-own': screen(96, 116, 2, 1, 1, 2),
  'fine-cells': screen(80, 96, 1, 0, 10),
  'fine-four': screen(80, 96, 1, 0, 10, 2),
};
// Sound: 16 levels, two samples to a byte, the first in the high half. As many a second as an
// ordinary cartridge can play under a picture.
export const SOUND_RATE = 3579545 / 3 / 152;

// pic: { paper: one a row, ink: `inks` a row, bits: wide x lines }, or { halves: [pic, pic] } for a screen with two turns.
// One picture on its own, such as a title card, is the same in both
export function packPicture(s, pic) {
  const out = new Uint8Array(s.size), rows = s.lines / s.tall;
  for (let t = 0; t < s.turns; t++) for (let r = 0; r < rows; r++) {
    const p = pic.halves?.[t] ?? pic, o = (t * rows + r) * s.row; if (s.paper) out[o] = p.paper[r];
    for (let k = 0; k < s.inks; k++) out[o + s.paper + k] = p.ink[r * s.inks + k];
    for (let i = 0; i < s.tall * s.wide; i++) if (p.bits[r * s.tall * s.wide + i]) out[o + s.paper + s.inks + (i >> 3)] |= 128 >> (i & 7);
  }
  return out;
}
// The four colours, 0 to 127, that a pixel is an even mixture of, seven bits each: ink and paper, for both turns.
// Where there is no dot the ink is the paper, and with one turn both pairs are the same.
export const plainly = (c) => c * 2113665;                 // one colour, four times
export function mixAt(s, reel, at, x, y) {
  let mix = 0; const down = Math.floor(y / s.tall) * s.row, i = (y % s.tall) * s.wide + x;
  for (let t = 0; t < 2; t++) {
    const o = at + (t % s.turns) * (s.size / s.turns) + down, paper = s.paper ? reel[o] >> 1 : 0, lit = (reel[o + s.paper + s.inks + (i >> 3)] >> (7 - (i & 7))) & 1;
    mix = mix * 16384 + (lit ? reel[o + s.paper + ((x >> 3) % s.inks)] >> 1 : paper) * 128 + paper;
  }
  return mix;
}
export const parts = (mix) => [mix >> 21, (mix >> 14) & 127, (mix >> 7) & 127, mix & 127];
// What an eye makes of a mixture, as red, green and blue: light adds up
export function seer(palette) {
  const light = palette.map((c) => c.map((v) => (v / 255) ** 2.2)), made = new Map();
  return (mix) => { let c = made.get(mix); if (!c) { const p = parts(mix); if (made.size > 100000) made.clear(); made.set(mix, (c = [0, 1, 2].map((k) => Math.round(255 * (p.reduce((n, q) => n + light[q][k], 0) / 4) ** (1 / 2.2))))); } return c; };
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
