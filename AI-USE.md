# How AI is used to make the All-Day Picture House

Some people in the Atari 2600 scene would rather not use or support things made with AI. This page is here so they can decide with the facts in front of them. It will be updated as the work goes on.

## What generative AI models did

- **Plan.** Suggested sending 2600 pictures and not video, one programme run by the clock, and a screen for each look with all of them in step.
- **Code.** Wrote the server, the browser page, the programs that download films and make the reels, and the tests.
- **Looks.** Wrote the programs behind Two-tone, Four-tone and the two kinds of Fine cells, in our project [Film to Atari](https://github.com/retroverse-studios/film-to-atari).
- **Dark scenes.** Measured the films, and wrote the program that lifts the shadows of dark scenes. It is now part of Film to Atari.
- **Films.** Searched for them, checked how each copy is marked, chose the cuts, and set how each is coloured. Chose the highlights of *The General* and wrote its story cards. Looked up the films and wrote the programme guide. For a film dropped into a folder, or one on the download list, a program sets the parts and the colours. Chose the first six films on that list from the ones already here, and found a whole copy of *The Great Train Robbery*.
- **Test card.** Drew it, in assembly language, for our project [Switchbox](https://github.com/retroverse-studios/switchbox).
- **Sound.** Wrote the programs that play the piano, the hoofbeats and the gunshots, and chose the tunes.
- **Text.** Wrote the page's words, the README, the journal and this file.

## What I did

I asked for it: a film playing all day from my own server, for anyone who connects, in the way I remembered *Star Wars* playing over telnet, but as an Atari 2600 would show it. I suggested giving up detail and letting the viewer's brain fill in the rest. I asked for the looks from Film to Atari to be screens here, some with sound. The programme guide, highlights in place of whole films, more cartoons, the morning, afternoon and evening programmes, and the programme guide to download were my ideas. So were the list of films that is checked every day, showing a long film in parts, a test card, and the original film as a screen of its own. I noticed that dark scenes were hard to see on nearly every screen, watched films with and without the lift side by side, and chose to turn it on. I compared the looks side by side and chose the four that are shown here. [`JOURNAL.md`](JOURNAL.md) records the decisions as they happen.

## The song

*The Same Moment*, the song on this project's page, is one to listen to. Generative AI models wrote its words, from the project's README, and made its music and singing. Michael Borck picked it by ear from three takes. [How the song was made](https://third-voice.retroverse.studio/making-of.html) is told in the Third Voice project, which keeps our songs.

## What AI did not make

The films, which are the work of Eadweard Muybridge, the Lumière brothers, William K. L. Dickson, Annabelle Whitford, who dances, Georges Méliès, Edwin S. Porter, Émile Cohl, Winsor McCay, Buster Keaton, Clyde Bruckman, Walt Disney, Ub Iwerks, Archer Productions, NASA and the Blender Foundation. The sound of the films that were made with sound, with music by Carl Stalling and Jan Morgenstern among others. The old songs the piano plays. MovieCart, by Lodef Mode, whose layout two screens follow; none of its code is here. The [methods the looks use](https://github.com/retroverse-studios/film-to-atari/blob/main/METHODS.md), which other people published. The programs it uses: Node, ffmpeg and ImageMagick.

## How the work is checked

I check the work by watching it. That is the plan for each stage. I do not review the code line by line; the automated checks below do that job.

`npm test` starts the real server and replays what it sends on a small pretend terminal. It checks that sending only what changed gives the same screen as sending it all, on every screen, that `curl` and a plain connection show the same thing, that every film and its sound are equally long on every screen, that the screens keep the same time, that each session starts at its hour, that the limits on seats and time hold, that fifty can watch at once while one of them stops reading, that a dropped film from before a change to the lift or the screens is made again, and is shown until then, that a long film is split with nothing lost between its parts, that the film list is read and its mistakes are named, that the test card is complete, that an original film is sent in the pieces a browser asks for, and that rubbish typed at it does nothing.

Mistakes may remain. If you find one, please [open an issue](https://github.com/retroverse-studios/picture-house/issues) or send a pull request.

## The project history

Commits a model helped with carry a co-author line, from the first one on. Treat the whole project as made with AI help.

More of this kind of work is at [2600.retroverse.studio](https://2600.retroverse.studio/) and [worlds.retroverse.studio](https://worlds.retroverse.studio/), and the way of working is the subject of the book [*Design the Game, Direct the AI*](https://michael-borck.github.io/design-the-game-direct-ai/).
