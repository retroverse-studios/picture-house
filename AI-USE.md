# How AI is used to make the All-Day Picture House

Some people in the Atari 2600 scene would rather not use or support things made with AI. This page is here so they can decide with the facts in front of them. It will be updated as the work goes on.

## What generative AI models did

- **Plan.** Suggested sending 2600 pictures and not video, and one programme run by the clock.
- **Code.** Wrote the server, the browser page, the program that makes the reels, and the tests.
- **Films.** Searched for them, checked how each copy is marked, chose the cuts, and set how each is coloured.
- **Text.** Wrote the page's words, the README, the journal and this file.

## What I did

I asked for it: a film playing all day from my own server, for anyone who connects, in the way I remembered *Star Wars* playing over telnet, but as an Atari 2600 would show it. I suggested giving up detail and letting the viewer's brain fill in the rest. [`JOURNAL.md`](JOURNAL.md) records the decisions as they happen.

## What AI did not make

The films, which are the work of Eadweard Muybridge, the Lumière brothers, William K. L. Dickson, Annabelle Whitford, who dances, and Georges Méliès. The programs it uses: Node, ffmpeg and ImageMagick.

## How the work is checked

I check the work by watching it. That is the plan for each stage. I do not review the code line by line; the automated checks below do that job.

`npm test` starts the real server and replays what it sends on a small pretend terminal. It checks that sending only what changed gives the same screen as sending it all, that `curl` and a plain connection show the same thing, that the limits on seats and time hold, that fifty can watch at once while one of them stops reading, and that rubbish typed at it does nothing.

Mistakes may remain. If you find one, please [open an issue](https://github.com/retroverse-studios/picture-house/issues) or send a pull request.

## The project history

Commits a model helped with carry a co-author line, from the first one on. Treat the whole project as made with AI help.

More of this kind of work is at [2600.retroverse.studio](https://2600.retroverse.studio/) and [worlds.retroverse.studio](https://worlds.retroverse.studio/), and the way of working is the subject of the book [*Design the Game, Direct the AI*](https://michael-borck.github.io/design-the-game-direct-ai/).
