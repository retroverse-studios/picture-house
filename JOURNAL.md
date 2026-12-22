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

## 2026-12-23: five screens, nine films and sound

**Asked.** For updates from Film to Atari. The new looks should be screens, and some have sound. Michael brought a plan from another session: a cinema where every screen shows the same film at the same moment in a different look, each with its own address, for browsers and for `curl`. The MovieCart screen should credit Lodef Mode and say that it needs special hardware.

**Came back.** The four screens in the plan, with the first look kept as Blocks. Four more films: *The Great Train Robbery*, *Fantasmagorie*, *Gertie the Dinosaur* and *Duck and Cover*. *Big Buck Bunny* was left out at first, as its licence asks for a credit and everything here was in the public domain. Sound belongs to a film and not to a screen, so changing screens does not interrupt it. The Lumières' train is silent.

**In a terminal.** Two-tone and Edges suit it best, as the plan guessed. The finer screens use all 80 columns, where Blocks uses pairs of them. They send 58 to 118 KB a second on average, against 41 for Blocks.

**The model's mistakes.** A blue tint made the moon patchy on the two screens with many colours, so it is grey there. Gertie's thin lines vanished in 40 blocks, so on Blocks they are thicker, and light on dark. A test counted how much was sent and failed when a title card was showing. It now checks the picture itself.

**Real sound.** Michael set out the rule: a film with sound of its own plays that, speech and music included. So *Big Buck Bunny* came in after all, with its music and a credit, beside the narrator of *Duck and Cover*. The older films were made silent. Music that others added to copies of them is left out.

**The front door.** Two-tone is now the look at the plain address. Film to Atari no longer makes Blocks, so this is its home. It is made with Picture Cart.

**Next.** More films. The README now says how to add one.
