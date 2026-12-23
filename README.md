# The All-Day Picture House

*Old films as an Atari 2600 would show them, playing round the clock.*

Three shows a day, one clock, five screens. Every screen shows the same film at the same moment, each in a look of its own. Watch in a browser, with sound, or in a terminal of 80 columns by 24 rows or bigger.

```
curl -N picture-house.retroverse.studio           # in a terminal. Ctrl-C to leave
curl -N picture-house.retroverse.studio/edges     # the same moment on another screen
```

or in a browser at <https://picture-house.retroverse.studio/>. To run it on your own computer:

```
npm start                       # needs Node, nothing to install
curl -N localhost:8606          # in a terminal
nc localhost 8607               # the same over a plain connection, for telnet
open http://localhost:8606      # in a browser
```

Add `?colour=full` to the `curl` address for exact colours, if your terminal has them.

## The screens

| Channel | Screen | Address | What it shows |
| --- | --- | --- | --- |
| 4 | Two-tone | `/` or `/two-tone` | 96 dots by 116 lines, with the film's own light and dark colour on each pair of lines |
| 5 | Blocks | `/blocks` | 40 blocks by 192 lines, two colours a line. No flicker |
| 6 | Edges | `/edges` | The same size as Two-tone, only the outlines |
| 7 | Colour cells | `/colour-cells` | The same size as Two-tone, four colours on each pair of lines, shared among blocks of 8 dots |
| 8 | Fine cells | `/fine-cells` | 80 dots by 96 lines, with a colour for every 8 dots of every line |
| 9 | Test card | `/test-card` | A still picture for setting up a television, with no sound |
| 10 | Original | `/film` | The film itself, as ordinary video, at the same moment. In a browser only |

The channel numbers are the ones on the television in [Switchbox](https://switchbox.retroverse.studio/), where 2/3 is the games console. If one changes, change the other: `channel` in [`programme.json`](programme.json) here, and `CHANNELS` in Switchbox's `src/tv.js`. Fine cells was called MovieCart until December 2026, and `/moviecart` still works.

Two-tone and Edges suit a terminal best. `plain` in [`programme.json`](programme.json) says which screen the plain address shows.

An ordinary cartridge can show channels 4 to 7. Fine cells is inspired by [MovieCart](https://github.com/lodefmode/moviecart), by Lodef Mode, a cartridge with a processor and a memory card inside, and would need hardware like it. MovieCart came first, does far more, and inspired Colour cells too. We lay the pictures out as it does, with a program of our own and none of its code.

On a console every screen but Blocks flickers, as each dot is lit in every other TV frame. We show the average. The five film screens play 12 pictures a second here.

The test card is the picture that a real 4K cartridge draws. The cartridge is part of [Switchbox](https://github.com/retroverse-studios/switchbox), and `node tools/make-card.mjs` copies its picture here.

The looks, the piano and most of the new films come from [Film to Atari](https://github.com/retroverse-studios/film-to-atari), which makes real cartridges. It also says [whose methods the looks use](https://github.com/retroverse-studios/film-to-atari/blob/main/METHODS.md).

## How it works

The day has three shows, in Perth time: The Early Show from 6, The Matinee from 12, and The Late Show from 18 until morning. Each opens with a guide to what is coming up, then goes round its films until the next show starts. A film that is on when the show ends is cut short.

Each film is converted once, in advance, into a *reel* for each screen, twelve pictures a second. A picture is 1,344 to 1,920 bytes. All the reels of a film have the same number of pictures, so the screens cannot drift apart. The server reads reels from the disk a piece at a time. A browser gets the reels of the screen it is on, 20 seconds at a time, and plays them by the clock. For a terminal the server makes each drawing once for each screen that has someone watching, sends everyone only what changed, and never acts on what a visitor types, apart from leaving.

No Atari takes part in the conversion, real or emulated. Ordinary JavaScript programs do it, on the processor of whatever computer makes the reels: ours for the starter films, the server for dropped ones. Your browser then draws the dots, and for a terminal the server does. The picture sizes and the limits on colours are ones a 2600 could keep to. Its 6507 processor could not work the pictures out from a film, but it can show ones already made, and that is how the cartridges from Film to Atari work. The test card is the exception: its picture came from running a real cartridge in an emulator.

Every starter film but one has sound, in the browser only: 16 levels, 7,850 times a second, which is what an ordinary cartridge can play under a picture.

Other programs can read these, from any site:

| Address | What it gives |
| --- | --- |
| `/schedule` | What is on and when for the next day, as text, in Perth time. `?hours=6` for less, up to 48 |
| `/schedule.json` | The same as data, with each start and end in UTC |
| `/stories.json` | The story of each film, its background and links, by the film's id |
| `/programme.json` | The shows, and their films in order, with lengths |
| `/now` | The house's clock, and a code that changes when the programme does |

There are limits, set in the environment: `MOST` (100 seats), `MOST_EACH` (4 for one address) and `MINUTES` (60 a visit).

| Path | What it is |
| --- | --- |
| [`programme.json`](programme.json) | The sessions, and the films, with where each came from and how it is coloured |
| [`tools/make-reels.mjs`](tools/make-reels.mjs) | Fetches the films and makes the reels and the sound. Needs [Picture Cart](https://github.com/retroverse-studios/picture-cart), [2600 Goggles](https://github.com/retroverse-studios/2600-goggles) and [Film to Atari](https://github.com/retroverse-studios/film-to-atari) beside this folder, ffmpeg and ImageMagick |
| [`films.txt`](films.txt), [`tools/fetch-films.mjs`](tools/fetch-films.mjs) | The list of films to download, and the program that follows it |
| [`tools/drop.mjs`](tools/drop.mjs), [`tools/draft.mjs`](tools/draft.mjs) | Watch the drop folders, and work out how to show a film nobody has set up |
| [`tools/find-films.mjs`](tools/find-films.mjs) | Finds films in the Internet Archive and lists them to choose from |
| [`tools/archive.mjs`](tools/archive.mjs) | Looks things up at the Internet Archive and downloads them |
| [`src/lift.js`](src/lift.js), [`tools/compare-lift.mjs`](tools/compare-lift.mjs) | The lift for dark scenes, and a page to compare films with and without it |
| [`tools/make-card.mjs`](tools/make-card.mjs) | Copies the test card from Switchbox |
| [`tools/sheet.mjs`](tools/sheet.mjs) | One picture of moments from every film on one screen, to look them over |
| [`src/follow.js`](src/follow.js) | Keeps the original film in step with the clock |
| [`src/server.mjs`](src/server.mjs), [`src/terminal.js`](src/terminal.js) | The server, and the drawing for a terminal |
| [`page/`](page/) | The browser page |
| [`JOURNAL.md`](JOURNAL.md) | What was asked, tried and decided |
| [`TODO.md`](TODO.md) | What may come next |

`npm test` starts the real server and watches it from fifty seats.

## The list of films

The reels in this repo are a starter set, so a fresh copy has something to show at once. [`films.txt`](films.txt) lists more films to download, one to a line:

```
matinee | https://archive.org/details/TheGreatTrainRobbery1903_201307 | instead of robbery
```

`npm run films` downloads what is new on the list and converts it. That takes ffmpeg, ImageMagick and the projects named above beside this folder. With Docker, the command under "Dropping in a film" starts everything, and a program looks at the list once a day and within a minute of a change. New films join the programme and its guide as they become ready.

For films that only your own picture house shows, write the same kind of lines in `data/films.txt`. Take a line out and the film leaves the programme. Its file goes to `data/removed/` and is not deleted. If a line has a mistake, or a download fails, `data/problems-list.txt` says why, nothing is taken away, and it is tried again within the hour. A download that is cut off carries on from where it stopped, even after a restart. If a site refuses, or you would rather not wait, put the file in the show's folder yourself, named with the title and year on its line. The program uses your copy and adds the credits.

`instead of robbery` puts the film in place of that starter film, with the same colours and music. The top of [`films.txt`](films.txt) explains the other things a line can say.

A film of up to ten minutes plays whole. A longer one is shown in parts, a new one each day from 6 in the morning, Perth time, and then starts again. The parts are of nearly equal length, and each ends where the picture changes most near that point. Only today's part and tomorrow's are kept as reels.

The Original screen needs a video of each film, about 3 MB a minute, kept in `data/originals/`. They are too big for this repo, so the same two programs download the starter films and make them. `node tools/make-reels.mjs original` makes them by hand. `"original": false` in a film's settings keeps it off that screen. Until a film has a video, and for those, the guides and the horse, the Original screen shows Fine cells.

## Dropping in a film

You can also put a film file straight into a folder where the picture house runs. No commit is needed, and nothing goes to GitHub.

| Folder | Show |
| --- | --- |
| `data/early-show/` | The Early Show |
| `data/matinee/` | The Matinee |
| `data/late-show/` | The Late Show |

Name the file `Some Film (1931).mp4`. The title card, crop, colours and sound are worked out from it, and it joins the programme when its reels are ready. Put the same file in two folders to have it in two shows. Take it away and it leaves. A film longer than ten minutes is shown in parts, one a day. One that cannot be used is left out, and `data/problems.txt` says why.

`node tools/drop.mjs` watches the folders. With Docker, `docker compose -f docker-compose.yml -f docker-compose.drop.yml up --build` runs it beside the picture house, with nothing else to install. It must be able to write in `data/`: if `id -u` does not say 1000, put your own numbers in `.env`, as `WHO=1001:1001`.

To say more about a film, put `Some Film (1931).json` beside it. All of it is optional:

```json
{
  "by": "Who made it", "about": "A line for the programme guide.", "page": "https://where.the/original/is",
  "keep": [60, 400], "card": ["SOME", "FILM"], "sound": "own"
}
```

`keep` is the stretch of the film to use, in seconds. For pieces from several places, use `"cuts": [[60, 90], [400, 120]]` in its place: where each piece starts, and how long it lasts. `page` gives the film its "Watch the original film" button. `sound` is `"own"`, `"piano"` or `"none"`. A film from before 1929 gets the piano unless you say otherwise, as music on a silent film was added later and may belong to someone. Everything under "Adding a starter film" works here too, `scenes` included.

`node tools/find-films.mjs list` finds the most watched films in the [Internet Archive](https://archive.org/details/movies) that are marked as free to use, and `get 3 late-show` downloads number 3 into a show, with its notes. The mark is only what the uploader says, and some are wrong. Check before you show one.

## Adding a starter film

This changes the repo, so it takes a commit and a deploy.

1. Pick a film you may show, and a short part of it with bold shapes. Copy an entry in [`programme.json`](programme.json) and change it:
   - `id`, `title`, `year`, `by`, `page`: a short name, and what the page says. `card` is one or two lines of up to 10 letters for the title screen, and `look` its colours.
   - `from`: the address of the video. For one on your own computer use `file`, such as `films/my-film.mp4`.
   - `cuts`: which seconds, as `[[start, length]]`. `crop`: which part of the frame, as `width:height:left:top`. Leave it out for the middle.
   - `ink`: the colours of Edges. `tint`: a colour for a black and white film. `hue`: the colour on Blocks, 0 to 15, or `"all"`.
   - `sound`: `{ "name": "...", "voice": true }` for the film's own speech, `"music": true` for its own music, or a `tune` for the piano. Leave it out for a silent film.
   - `scenes`, in place of `cuts`, tells a long film in parts: `[{ "say": ["HE GIVES", "CHASE"], "cut": [start, length] }]`. `say` is a card in our lettering, and may be left out.
   - Then add its `id` to one or more of the `sessions`, which are the shows.
2. `node tools/make-reels.mjs my-film` makes all five reels and the sound, and the guides again.
   - Write its story and background in `guide-notes.json`, then run `node tools/make-guide.mjs`, which makes the programme guide as a page (`/guide`) and a PDF. It needs ImageMagick and Google Chrome.
3. `node tools/sheet.mjs out.png two-tone my-film` makes a picture to look over. Then `npm start` and watch it.
4. `npm test`, and commit the reels with the entry. Say in this file and on the page where the film is from.
5. On the server: `git pull`, then `docker compose -f docker-compose.yml -f docker-compose.vps.yml up -d --build`.

### Dark scenes

Night scenes used to come out as a few dots on black. Before a film is converted, [`src/lift.js`](src/lift.js) now lifts the shadows of its dark scenes. `"lift": true` in [`programme.json`](programme.json) turns this on.

1. **Find the dark.** Each picture is made small, and its middle light is taken: half the picture is darker than that, half is lighter. On a scale of 0 to 255, a scene under 48 counts as dark, and one at 14 or less gets the whole lift. In between it gets a part of it.
2. **Go by the scene.** The film is split where the picture changes at once, and the light is averaged over about five seconds inside each scene. Without that the picture would pump.
3. **Lift the shadows.** A gamma curve brightens the dark parts and leaves the brightest as they are. A dark scene whose brightest parts are dim too is also made up to half as bright again. More contrast would not help: a night scene nearly always has a lamp or a face in it, so it already runs from black to white.
4. **Keep the grain down.** In the shadows a dot is mostly the average of its neighbours, or film grain would be lifted into speckle. A black and white film stays grey.
5. **Suit the look.** `STRENGTH` sets how much each look gets. Edges gets the most, then Two-tone and Blocks. The two looks made of cells get the least, as they speckle soonest.

Scenes that are not dark are left exactly as they were. It cannot find detail that the film does not have: bright shapes on real black, like the night drive in *Design for Dreaming*, hardly change.

A film with `"lift": false` stays as dark as it is, in `programme.json` or in the `.json` file beside a dropped film. The outlaw in *The Great Train Robbery*, the *Serpentine Dance* and *Fantasmagorie* are set so, and a film shown `instead of` one of them follows it. The horse and Gertie, which are made in ways of their own, are not lifted either.

To change the lift, edit the numbers in `src/lift.js` and add one to `LIFTED`. Dropped films are then made again by themselves, one at a time, and each plays as it was until its new reels are ready. Starter films are made again with `node tools/make-reels.mjs`. To compare first, before the starter films are made again:

```sh
REELS=data/lifted LIFT=1 node tools/make-reels.mjs moonwalk llamigos no-guides
node tools/compare-lift.mjs moonwalk llamigos      # then open data/lifted/index.html
```

The looks and the piano are borrowed from Film to Atari, and Blocks from Picture Cart, when reels are made. The server uses only what is in this repo.

## The films

| Film | Copy used |
| --- | --- |
| Eadweard Muybridge, *The Horse in Motion*, 1878 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:The_Horse_in_Motion_high_res.jpg) |
| Auguste and Louis Lumière, *Arrival of a Train at La Ciotat*, 1896 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Arrival_of_a_Train_at_La_Ciotat_(The_Lumi%C3%A8re_Brothers,_1895).webm) |
| William K. L. Dickson, *Annabelle Serpentine Dance*, about 1895 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Annabelle_Serpentine.ogv) |
| Georges Méliès, *A Trip to the Moon*, 1902, one scene | [Internet Archive](https://archive.org/details/Levoyagedanslalune), also on [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Le_Voyage_dans_la_Lune_(Georges_M%C3%A9li%C3%A8s,_1902).ogv) |
| Edwin S. Porter, *The Great Train Robbery*, 1903, the last scene | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Edwin_Stanton_Porter_The_Great_Train_Robbery_(1903)_-_Final_Scene.webm) |
| Émile Cohl, *Fantasmagorie*, 1908, two parts | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Fantasmagorie1908FirstCartoonEver-swh448fld1g.ogv) |
| Winsor McCay, *Gertie the Dinosaur*, 1914, her dance | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Gertie_the_Dinosaur.ogv) |
| Archer Productions, *Duck and Cover*, 1951, one part | [Internet Archive](https://archive.org/details/DuckandC1951) |
| Blender Foundation, *Big Buck Bunny*, 2008, eight seconds | [Blender](https://peach.blender.org/) |
| Buster Keaton and Clyde Bruckman, *The General*, 1926, five minutes of highlights | [Internet Archive](https://archive.org/details/The_General_Buster_Keaton) |
| Walt Disney and Ub Iwerks, *Steamboat Willie*, 1928 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Steamboat_Willie_(Oswald_2007_DVD_version).webm) |
| Walt Disney and Ub Iwerks, *The Skeleton Dance*, 1929 | [Internet Archive](https://archive.org/details/videoplayback-5_20260207) |
| Ub Iwerks, *Fiddlesticks*, 1930 | [Internet Archive](https://archive.org/details/Fiddlesticks1930UbIwerks) |
| NASA, the Apollo 11 moonwalk, 1969, three parts | [NASA](https://images.nasa.gov/details/KSC-20090716-MH-NAS01-0001-Apollo_11_Restored_Moonwalk-HM_795) |
| Blender Institute, *Caminandes: Llamigos*, 2016 | [Blender Studio](https://studio.blender.org/films/caminandes-3/) |

Wikimedia Commons marks its films as public domain, and the Internet Archive marks *Duck and Cover*, *The General*, *The Skeleton Dance* and *Fiddlesticks* so. Those marks are about the United States, and other countries' rules differ. *Steamboat Willie*, *The Skeleton Dance* and *Fiddlesticks* are out of copyright there by age. Disney still holds trademarks, and has no part in this. NASA says its material is generally not under copyright, and has no part in this either. The person who put the Méliès copy on the Internet Archive ticked a Creative Commons licence there, although the film itself is old enough to be free.

The piano tunes are old songs, out of copyright; [`programme.json`](programme.json) names them. Any sound added to the silent films' copies was left out. The films made with sound keep their own.

*Big Buck Bunny* is (c) copyright 2008, Blender Foundation / www.bigbuckbunny.org, under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The music is by Jan Morgenstern. We cut out eight seconds and redrew them in the console's colours. *Caminandes: Llamigos* is by the Blender Institute, 2016, under the same licence. We cut its credits and redrew it.

The idea owes a lot to the *Star Wars* that played in text at `towel.blinkenlights.nl`.

## Who made this, and how

I have followed the Atari 2600 scene for years and I am not an expert on this machine. The people who worked out the hardware and shared what they knew are.

The code and the words here were written by generative AI models under my direction. [`AI-USE.md`](AI-USE.md) has the details.

## Licence

[MIT](LICENSE) for everything written here, except the *Big Buck Bunny* and *Llamigos* reels and sound in `reels/`, which are [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). This project is not made or approved by Atari.
