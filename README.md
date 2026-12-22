# The All-Day Picture House

*Old films as an Atari 2600 would show them, playing round the clock.*

One programme, one clock: everyone watching sees the same moment. Watch in a browser, or in a terminal of 80 columns by 24 rows or bigger.

```
curl -N picture-house.retroverse.studio      # in a terminal. Ctrl-C to leave
```

or in a browser at <https://picture-house.retroverse.studio/>. To run it on your own computer:

```
npm start                       # needs Node, nothing to install
curl -N localhost:8606          # in a terminal
nc localhost 8607               # the same over a plain connection, for telnet
open http://localhost:8606      # in a browser
```

Add `?colour=full` to the `curl` address for exact colours, if your terminal has them.

## How it works

Each film is a *reel*: pictures of 40 blocks by 192 lines, with two of the console's 128 colours on each line, twelve a second. A picture is 1,344 bytes. A browser gets the reels and plays them by the clock. For a terminal the server makes each drawing once, sends everyone only what changed, and never acts on what a visitor types, apart from leaving.

There are limits, set in the environment: `MOST` (100 seats), `MOST_EACH` (4 for one address) and `MINUTES` (60 a visit).

| Path | What it is |
| --- | --- |
| [`programme.json`](programme.json) | The films, in order, with where each came from and how it is coloured |
| [`tools/make-reels.mjs`](tools/make-reels.mjs) | Fetches the films and makes the reels. Needs [Picture Cart](https://github.com/retroverse-studios/picture-cart) and [2600 Goggles](https://github.com/retroverse-studios/2600-goggles) beside this folder, ffmpeg and ImageMagick |
| [`tools/sheet.mjs`](tools/sheet.mjs) | One picture of moments from every reel, to look them over |
| [`src/server.mjs`](src/server.mjs), [`src/terminal.js`](src/terminal.js) | The server, and the drawing for a terminal |
| [`page/`](page/) | The browser page |
| [`JOURNAL.md`](JOURNAL.md) | What was asked, tried and decided |

`npm test` starts the real server and watches it from fifty seats.

## The films

| Film | Copy used |
| --- | --- |
| Eadweard Muybridge, *The Horse in Motion*, 1878 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:The_Horse_in_Motion_high_res.jpg) |
| Auguste and Louis Lumière, *Arrival of a Train at La Ciotat*, 1896 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Arrival_of_a_Train_at_La_Ciotat_(The_Lumi%C3%A8re_Brothers,_1895).webm) |
| William K. L. Dickson, *Annabelle Serpentine Dance*, about 1895 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Annabelle_Serpentine.ogv) |
| Georges Méliès, *A Trip to the Moon*, 1902, one scene | [Internet Archive](https://archive.org/details/Levoyagedanslalune), also on [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Le_Voyage_dans_la_Lune_(Georges_M%C3%A9li%C3%A8s,_1902).ogv) |

Wikimedia Commons marks all four as public domain. The person who put the Méliès copy on the Internet Archive ticked a Creative Commons licence there, although the film itself is old enough to be free.

The idea owes a lot to the *Star Wars* that played in text at `towel.blinkenlights.nl`.

## Who made this, and how

I have followed the Atari 2600 scene for years and I am not an expert on this machine. The people who worked out the hardware and shared what they knew are.

The code and the words here were written by generative AI models under my direction. [`AI-USE.md`](AI-USE.md) has the details.

## Licence

[MIT](LICENSE) for everything written here. This project is not made or approved by Atari.
