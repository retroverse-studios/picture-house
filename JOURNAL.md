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

## 2026-12-23, later: morning, afternoon and evening

**Asked.** Michael wondered about a whole film. Ninety minutes would bury the short ones, and most people would arrive in the middle. His answer was highlights of 5 to 10 minutes, more short films and cartoons, a guide to what is coming up, and three programmes a day, as they would not all fit on one.

**Came back.** Six more films: *Steamboat Willie*, *The Skeleton Dance*, *Fiddlesticks*, *Caminandes: Llamigos*, the Apollo 11 moonwalk, and *The General* in five minutes with story cards in our own letters. Each session opens with a guide that shows a few seconds of each film and says how soon it starts. The house keeps Perth time.

**Turned down.** *It's a Wonderful Life*, as its story and music have had owners. A copy of *Nosferatu* that the Internet Archive offers freely, as it ends with the copyright notice of a modern restoration.

**The rights.** The three old cartoons are out of copyright in the United States. Their makers died too recently for that to be sure in Australia. Michael knows this and is comfortable with it.

**Pieces.** Reels were read into memory whole, and a browser waited for a whole film. Now both work a few seconds at a time.

**The model's mistakes.** The dancing skeletons were lost in the grass behind them, so the scenery is darker there. One of the old title cards was left in *The General*. Its brown tint came out green, so it is grey now.

**A guide to keep.** Michael asked for a programme guide to download, with the story and background of each film and a link to the original. It is a page and a PDF, made from the same notes, with pictures from the reels. Where sources disagreed, such as how many drawings Gertie took, the guide leaves the number out.

## 2026-12-23, evening: a folder to drop films into

**Asked.** Michael did not want to push to GitHub every time he adds a film. He asked for a folder where the picture house runs, with one for each show, and theatre names for the shows. The films in the repo stay as a starter set.

**Came back.** The Early Show, The Matinee and The Late Show. A film dropped into a show's folder gets a title card, crop and colours worked out from the file, and joins while the house is open. A long one becomes eight pieces of 45 seconds. A button leads to the original film, and a terminal gives the address now and then.

**Finding films.** A script asks the Internet Archive for its most watched films that are marked free. The mark is only the uploader's word: a whole season of Pokémon came up as public domain. So the script makes a list and a person chooses.

**Next, perhaps.** Free-to-air television: a week's guide with set times, made-up advertisements, weather and news.

## 2026-12-23, night: a list of films, and long films in parts

**Asked.** Michael wondered why the films were so short, when only those over ten minutes were meant to be cut. He asked for a list that a program checks every day, so that adding a film means adding a line, and a fresh copy fills itself. What is on GitHub stays as the base. He agreed that a long film should be split into several short ones, and asked for a test pattern as an extra channel.

**Why they were short.** The first films came over from Film to Atari, where a clip has to fit on a cartridge and lasts about 17 seconds. Nobody had gone back to lengthen them.

**Came back.** A list, `films.txt`, with six films to start: *Duck and Cover*, *Fantasmagorie* and *Big Buck Bunny* whole, the cartoon part of *Gertie the Dinosaur*, and *The Great Train Robbery* and *A Trip to the Moon* in two parts each. A longer film takes the place of its short version. The test card is the one drawn for Switchbox.

**Gertie.** The film is nearly 14 minutes, and the first seven are live actors making a bet. The list uses the six minutes that Gertie is in.

**Speed and memory.** The converter read a whole clip into memory, which would have been about a gigabyte for each screen. It now works a picture at a time. Blocks took ten times as long as any other screen, so four workers share it. The reels came out the same, byte for byte, on the films compared.

**The original.** Michael asked for the film itself as another screen. Each film is made into a small video with the same title card and the same length as its reels, and the page keeps it to the clock.

**Next, perhaps.** One day, the 2600 screens in ordinary TV apps. It is in `TODO.md`.

**The schedule and the stories.** Switchbox kept its own copy of the film stories, matched by id, so a longer version of a film would have lost its story there. Michael's rule: the picture house keeps these, and Switchbox reads them. The picture house now gives out its schedule and its stories to any program that asks.

**The old cartoons.** *Steamboat Willie*, *The Skeleton Dance* and *Fiddlesticks* were kept off the Original screen at first, as their copyright in Australia was in doubt. Michael decided that they are fine to show here, so they are on it.

**Fine cells, and one set of channel numbers.** Michael had thought the MovieCart screen used MovieCart's code. It never did, so he asked for a name of its own, with MovieCart credited as the inspiration. It is now Fine cells, after "Fine colour cells", its name in the first demo. The old address still works, and so do films converted under the old name. The screens now have the channel numbers of the television in Switchbox, 4 to 10, in the same order.

**Dark scenes.** Michael noticed that nearly every look has trouble with dark scenes, and thought of more contrast. Measured, nearly every dark frame also has something bright in it, so its contrast is already full. What works is lifting the shadows, a scene at a time so that the picture does not pump. Daylight comes out unchanged. The outlaw, the dancer and Fantasmagorie are set to stay dark: the black behind the first two is meant, and the drawing hardly changes. The lift was off until Michael had compared the two.

**The lift is on.** Michael watched the comparison: just enough, without going over the top. All the starter films it applies to were made again, and the guides. Films already dropped in on the server would have stayed dark, as a film is only converted when its file changes, so each one now remembers which lift it was made with. When that is out of date it is made again, one film at a time, while the old version plays. Michael wondered about a car driving in the dark, hard to see even in the original. We took it to be the end of *Design for Dreaming* and tried it: the lift hardly changes it, as it is bright shapes on real black. The numbers may need changing as he watches more films. The README says how it works and where they are.

**The lift moves out.** Michael's rule: Film to Atari does all the work on the pictures, and the picture house only shows the result. The looks were already borrowed from there, but the lift was here, so it moved. The reels it makes are the same to the byte.

**Four screens, not five.** Michael compared the looks in Film to Atari and set what each project is for. Film to Atari is the place to explore, and keeps them all. This one shows the ones he thinks best: two that an ordinary cartridge can show, two that need a MovieCart's kind of hardware, the original film and the test card. So Blocks, Edges and Colour cells went, and Four-tone and Fine cells with four tones came in. A trial on four films settled it. Four tones take two pictures shown in turn, so a picture in a reel can now be two. Films dropped into the server's folder have no such reels yet, and until they are made again they show the plainer screen on the new channels.

**The idea, in Michael's words.** Pretend it is 1977, and all you have is an Atari and a television that only works on the game channel. This is how the movie would look. The page now opens with that.

**Names, not numbers.** Michael found the channel numbers on this page confusing, though they make sense on Switchbox's dial. The page now has only the names of the screens.

**Two colour films in grey.** *Caminandes: Llama Drama* and *The Peacock Spider Dance* are nearly all one colour, and the converter took that for a faded old print and made them grey. That rule is now only for films from before 1940, or with no year. A newer film keeps its own colours.

## 2026-12-24: a song

*The Same Moment*, silent-film ragtime, is on the page, with a **Listen to the song** button near the top. Generative AI models wrote the words from this project's own documents and made the music and singing, and Michael picked it by ear from three takes. It belongs to [Third Voice](https://third-voice.retroverse.studio/). It plays from Third Voice's site, and it takes turns with the films' sound.
