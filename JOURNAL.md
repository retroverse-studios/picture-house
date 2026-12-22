# Journal

What was asked, what came back, what was turned down and why, in the order it happened. Newest at the bottom. "The model" is the generative AI model in the session.

The idea came up while making [2600 Goggles](https://github.com/retroverse-studios/2600-goggles), and its journal has the start of the conversation.

## 2026-12-22, session 1: a first version

**Asked.** To start on the all-day picture house. Is it like Switchbox Radio, our internet radio station, and is there similar software for video?

**Came back.** There is: ErsatzTV and Tunarr run TV channels from a folder of films. They send ordinary video, which would be heavy and would smear the blocks, and they cannot draw in a terminal. One 2600 picture is 1,344 bytes, so a small server of our own can send the pictures. Picture Cart's converter makes them.

**The first programme.** The horse, the Lumières' train, Annabelle's serpentine dance, and *A Trip to the Moon*, 123 seconds in all.

- The whole of *A Trip to the Moon* was tried first. Its painted sets are too busy for 40 blocks. The one scene everyone knows, the rocket landing in the moon's eye, reads at once.
- The first copy of it had a logo in one corner, so another was used.
- Three ways of placing dots were compared. The plain one, with no mixing of dots to fake shades, was clearest. That is close to Michael's idea of giving up detail and letting the brain add it back.
- The dance film was painted by hand, so it keeps its colours. The model had first made it all one red.
- The films' own title cards cannot be read at this size and were cut. Ours are in the letters Title Cart uses.

**The model's mistakes.** In the terminal the train's greys had green specks, because the nearest of the console's colours to a dark grey is a green. Each block now keeps to the hues that were there. The model also asked Wikimedia for too much at once and was told to wait ten minutes.

**Opening.** The house went live the same day at picture-house.retroverse.studio, on Michael's own server behind Caddy. He first pointed the address at GitHub Pages, like the other tools here. GitHub can only hand out files, and this needs a program running. `curl` is let in without https, so the line to type stays short. Telnet stays closed for now.

**Bandwidth.** He asked if it would be a problem. Nothing is sent when nobody is watching. A terminal takes about 50 KB a second, and a browser about 2 MB a visit. The limits on seats and time stay as they are.

**Next.** More films, and perhaps sound on the browser page.
