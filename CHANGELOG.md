# Clankbox changelog

What changed in each version, newest first. [docs/MANUAL.md](docs/MANUAL.md) says how to use and build Clankbox.

## 2.0

- **Play plugins that other people made.** **Open instrument** and **Open effect** open free plugins from a file (`.wclap.tar.gz`), up to large synths with hundreds of sounds. Their sounds stand in a list with search and arrows, the most important knobs come first, and all others are one click away. They follow the tempo of your song, eight knobs of each can be automated, and an export sounds like what you hear.
- **You decide what runs.** Only you can open a plugin, from a file on your computer. A song names the plugin it needs and never brings it along. The window says who made it and shows its licence, and the plugin sees nothing of your computer. If one freezes, your song opens without it and says so.
- **A song without its plugin** opens, says which file is missing, and loses nothing. An older version of Clankbox keeps everything as it is, too. On a phone these parts are silent.
- **Plucked Strings, a new instrument.** Guitar, harp, thumb piano, muted bass and strings that nobody has built yet, without a single recording. Pull the string in the picture and let go. **Strum** lets a hand go across your chords, down on the beat and up between the beats. **Campfire**, **Steel Porch**, **Cloud Harp**, **Thumb Piano**, **Palm Bass** and four more are ready to play.
- **Grain Cloud, a new instrument.** It turns any sound, also your own voice, into a cloud you can play. Drag in the picture to choose the place, and watch each grain as it sounds. **Freeze** holds the moment. **Slow Glass**, **Frozen Bow**, **Fireflies**, **Deep Fog** and five more are ready to play. The menu of a sound has **Open in Grain Cloud**.
- **A sound gets into the Timeline without dragging.** The menu of a sound in the **Browser** has **Put in the Timeline**: at the playhead, on a track with room.
- **Clone channel** says so when the first channel has automation, which the copy does not get.
- **A new effect on the Master goes in front of the Limiter** if that is the last one. Before, it landed behind it and could push an export up to the very top again.
- **On a Mac, Cmd works everywhere.** Cmd-drag copies notes in the Piano Roll as it does clips in the Timeline, a Ctrl-click never erases anything, and the texts say Cmd.
- **Paint moves notes too.** Paint a few, then drag one of them: all move together. Notes that are not selected are painted over as before, so quick rows stay quick.
- **A clip that seems stuck** says why: **Snap** is on Bar. Hold Alt to move it freely.
- The tool that moves the view is called **Hand** now. The key is still V.
- **Two exports of a beat with kicks are the same,** down to the last sample. Before, Chrome and Edge now and then left out the very end of a kick, far below what anyone hears.
- The counter has one more word: whether the page for phones was opened.
- A library backup says that it leaves plugin files out.

## 1.8.1

- **A small counter.** On clankbox.app we count how often the studio is opened, how many beats and WAVs are made and how many links are shared. Only the number, nothing about you. The downloaded file counts nothing.

## 1.8

- **Multiband compressor, a new effect.** It evens out the lows, the middle and the highs apart from each other, and makes a finished song louder. Drag the two borders and the thresholds in the picture, and see how much each band is pressed. **Louder master**, **Tame the bass**, **Glue the drums** and **Bring the voice forward** are ready to use. **Neutral** leaves the sound exactly as it was. An older version keeps the effect in the song and lets the sound pass.
- **Vocoder, a new effect.** A synth speaks with your voice. Put it on a recording and press Play: it finds the chords of your song by itself. **Every Word** is the clearest, also with a recording from a phone. **Talking Robot**, **Choir Machine**, **Whisper Synth** and **Night Drive** are ready too, and any other insert can be the synth. The picture moves like a mouth while somebody talks.
- **Acid Bass, a new instrument.** One line that slides, squelches and screams. **New pattern** rolls a line in the key of your song, as often as you like, and Undo brings the last one back. In a longer pattern with notes it changes only the steps you see. Its window shows sixteen steps: drag a note up or down, **A** makes it loud and bright, **S** lets it slide into the next one. The same notes stand in the **Piano Roll**, where a loud note is an accent and one that reaches into the next slides. All seven knobs can be automated.
- **Transient shaper, a new effect.** **Attack** gives each hit more punch or softens it, **Body** makes what follows longer or shorter. It works the same on loud and on quiet drums. Try **Punchy drums** or **Dry and tight**.
- **A recording survives a closed page.** While you record, Clankbox writes down what you sing every second. If the page closes or the browser crashes, it asks on your next visit, and **Keep** puts the recording back where you sang it.
- **Nothing changed, nothing happens:** **Apply** in a window where you changed nothing leaves no undo step, and **Redo** still works. Choosing the same effect or the same sound again keeps its settings, and an effect that stopped starts again.
- **Undo** after **Clone pattern** or **New pattern** goes back to the pattern you came from.
- **Sampler:** **Done** also applies the zones you changed.
- **Messages stay in sight.** What a window said as it closed was gone with it, such as “Saved” or “Preset saved”. Now it stays on the page for its few seconds.
- After a new **Song order**, one button plays the song. **Export** warns when all stems together need a lot of memory.

## 1.7

This version holds what was planned as 1.6 as well. 1.6 was never published.

- **Tune your voice.** Click your recording and choose **Tune**. **Natural** puts you in key. **Hard** snaps every word flat onto its note. **Robot** puts everything on one note or on the chords of your song, also when you talk or rap. **Voice alone** and **With the beat** play it round and round while you try. What you sang stays, as a take.
- **Sing on your phone.** **Song** has a **Voice** button too. Clankbox first plays ten clicks and learns how late your phone is, so your voice sits on the beat. Then sing, tap **Done**, listen with **Voice alone** or **With the beat**, and choose **Keep** or **Again**. **Earlier** and **Later** move your voice while the song plays.
- **Sing along with your song.** The **Timeline** has a **Voice** button. The song plays after a bar of clicks, and what you sing lies in the Timeline where you sang it. Clankbox asks once about headphones: with them your voice is recorded just as it is, best with a cable. If recordings sit late on your computer, **Edit → Voice settings → Measure** corrects it.
- **Several takes.** With **Region** on, every round of the loop is a take. **Takes** plays them in the song, you choose one, and **Sing another** adds one more. After **Split** each part can use another take.
- **Quick taps on a slow phone:** when a phone was busy for a moment, a quick tap on a box could open the window of a long one. Now it stays a tap.
- **Tap it in:** a wrong number from the browser about its own delay can no longer put your taps in the wrong boxes.
- **Chop a loop.** Click a loop in the **Timeline** and choose **Chop**, or open the menu of a sound in the **Browser**. Clankbox finds the hits and cuts there, or on every 1/4, 1/8 or 1/16. **Put on pads** gives each slice a drum pad of its own and writes a pattern that plays the loop again, in the tempo of your song and at the same pitch. Then change the order in the **Piano Roll**, or tune and reverse single slices.
- **Fit any loop to your song.** Click a clip in the **Timeline** and choose **Stretch**. Clankbox knows the tempo of most loops and makes yours as long as your song needs it, at the same pitch. Drums keep their edge. **Speed** and **Pitch** go each their own way, and **One voice** keeps a voice sounding like itself when you move it up or down. You get a copy, the original stays.
- **Changed the tempo? One button** fits all stretched clips again, always from their originals.
- **Song order** leaves the song alone when you change nothing. Patterns that stay keep their cut and their track, and the window says before **Apply** when layered patterns would end up in a row.
- **Save to file** says which of your own sounds are missing, also when all of them are, and you can cancel.
- **Leaving the page while you record** now asks first, for **Voice** and for the microphone in the **Browser**.
- A copy of a pattern or channel with a very long name no longer stops a song from being saved.
- **On the phone** a hint about a recording, for example that it is silent, stands in its window and no longer lies over the buttons.

## 1.5.2

- **From your phone to your computer.** On the computer, **Open Project** has **From my phone**. It shows six letters and a QR code. On the phone, tap **Menu**, then **To my computer**, and type the letters. The song is locked on the phone, and the website passes it on without storing it. Songs with sounds of your own still go as a file.

## 1.5.1

- **A song can always be saved.** A number that rounding left a hair outside its limits could stop a whole song from being saved. Saving now puts it back inside.
- **If a song really cannot be saved, you see it at once,** also when Clankbox saves by itself. The window offers Undo and **Save to file**, and your last good copy stays as it was.

## 1.5

- **Stutter, a new effect.** It repeats, reverses, slows down, scratches or gates a sound, in time with the song. Twelve patterns in each, with a line for time and one for volume. Choose ready lines or draw your own, and let automation switch between the patterns. Six presets, from **Drum Mangler** to **Two Bar Trip**. An older version keeps the effect in the song and lets the sound pass.
- **Held keys stay in time.** With the arpeggiator on, a note under a held key could come a little late when the computer was busy for a moment. A new key is now also taken up within the notes that were already planned.

## 1.4

- **Wave Synth, a new instrument.** Two oscillators move through wave tables: 14 of our own, or one of yours from a WAV file. Up to nine voices each, a sub, noise, two filters with drive, three envelopes and three LFOs that you draw yourself. **Drag a source onto a knob** and it moves by itself. A ring around the knob shows how far. LFOs follow the tempo of the song. It comes with 27 presets: basses that growl, leads, plucks, pads and a few odd ones. You find it in **Add Channel**, **Synths**. An older Clankbox opens a song with it, keeps its settings and leaves it silent.
- **An arpeggiator for every instrument.** Hold a chord and it plays note after note, in time. **Arp** in the Piano Roll opens it: the order (up, down, both ways, as played, random or as chords), the speed, up to four octaves, how long each note sounds and how much it swings. It plays the notes of a song, and the keys you hold: on the beat while the song plays, at once when it does not. The Piano Roll shows what is played, bright on top of the notes you drew. **Turn into notes** writes it all down as notes you can change, and one Undo brings the arpeggiator back. On a phone it is in the sound of each melody.
- **The Reverb needs a quarter of the computing time** it needed before, and sounds exactly the same. Songs with it play more easily on phones and older computers.
- A song in which an arpeggiator is on needs 1.4. An older version says so and where to get the newest one. All other songs open there as before.

## 1.3

- **Eight new sounds that a phone can play too:** Pavement Bass, Bouncy Bass, Growl Bass, Evening Keys, Window Stab, First Light Pad, Lantern Lead and Paper Whistle. Each was measured in full and through a small speaker. The Browser lists all sounds of the Advanced Synth under **Synth sounds**, by bass, chords and lead: click to hear one, drag it to the Beat Grid or press **+**. On a phone those that suit the voice come first. All older sounds are unchanged.
- **Two drum kits, Concrete and Moss.** One is short, hard and bright, the other long, round and soft. In the **Browser**, click one to hear it and **+** to use it for all drums of your song. Steps and names stay, and one Undo brings the old sounds back. On a phone they are in **Menu**, **Drum kit**, and in the sounds of each drum.
- **The whole song in the Piano Roll.** **Song** at its top shows one channel over the whole Timeline, as it is heard, with the name and colour of each clip above it. It is for looking and listening. Double-click a note and its pattern opens there, ready to edit.
- **Surprise me** is in the menu now and changes less: one or two hits, and never the first beat.
- **Export stems.** A zip with one WAV for each channel, all with the same start and length, for finishing a song in another program. Hats that end each other and kicks that duck the bass stay as in the song. The effects of the master are left out.
- **Look closer, on phones.** Spread two fingers, or tap **Closer**, and you see half as many boxes, twice as wide. Pinch to see the whole bar again.
- **Show me how** on a phone answers one question: how to add a note, make it longer, change a sound, look closer or send the song. Or it shows everything, step by step, as before. The music goes on.
- **Melody on a phone** has room for the names of its sounds. **Chord** is now called **3 notes at once**, and **Redo** is in the menu.
- **Tap it in** first shows for two seconds how it goes. The large button lights up in the rhythm of an example. Tap whenever you like.
- **Tap it in with Bluetooth headphones:** a tap that came just after the first ones had landed could end up a box or two late. Now it stays where you heard it.

## 1.2.1

- **Tap it in, on phones.** Choose a drum and tap a rhythm on one large button, as loosely as you like. When you stop, it stands in the boxes, tidied up. **Straighter**, **Tidy** and **Looser** say how much, and all of it can move one box earlier or later. It works along with the beat and also without one.
- **New beat leaves nothing empty behind.** A new beat on a phone is kept from your first change on. Before, one that you only looked at stayed in My songs as “My beat 1”.
- **A drum pad keeps its row on a phone** when you take out its last hit. The row was gone before, and only Undo brought it back.
- **A song stands in My songs only once.** Very rarely, **Continue** brought a new song back as a second one, such as “First beat 2”. That happened when it was first saved within a tenth of a second after its first change.
- **`npm run check`** no longer says that a good plugin never finishes when the computer is very busy.
- The guide has its part about missing sounds back. It got lost in 1.2.
- **What a first-time tester found on a phone:**
  - **+** asks what you want: **A new beat of my own**, a copy of the part in this song, or an empty part. Before, it always added a part to the song that was open.
  - The buttons below **Song** keep their places, whatever is selected. A second tap within half a second does nothing. Before, tapping **Again** twice could open the part and set a sound in it.
  - **Drums** and **Melody** open the part you worked on last, not the one the song is playing.
  - A small light shows which bar plays. When you change a bar that does not play, it comes next.
  - A tap beside a window only closes it. Before, it set a sound as well. Every window has **Done**.
  - Two fingers set nothing, also when one of them lands early.
  - A new name is saved at once.
  - During **Show me how** only the place it points at works, besides **Stop** and **Skip**.
  - The arrow takes back what was done on the page you are on. Elsewhere it is grey and says where your last change was. **Undo** in the menu works for everything and says what it takes back.
  - After **Save to file**, full screen comes back with the next tap, and the message about saving has **Not now**.
  - Messages stand at the bottom, away from the names of the parts. After **Copy link** the window no longer says that the song is stored when it could not be.

## 1.2

- **A new Clankbox on phones.** Three pages, **Drums**, **Melody** and **Song**, with words on every button. A tap puts a sound there, another takes it away, a swipe fills, and holding offers more. A coloured field shapes each sound. Whoever is new starts with a small beat, and **Show me how** lets them do each step themselves. Songs save themselves, and Undo is always in sight. **Echo** for a single sound, **Mix** with a fader for each, and **Surprise me** for a new idea are there too, and whoever opens a friend’s link can change one thing and send it back. **My songs** opens and deletes what is saved there. Upright, Clankbox plays your song and asks you to turn the phone. All of this takes the place of the phone screen of 1.1. A song that is only looked at on a phone stays exactly as it was. Songs, files and everything on a computer are the same as before.

## 1.1

- **A song in a short link.** The chain beside **Save to file** makes a link of 54 characters. Whoever opens it sees the name of the song and clicks **Open this song**. On a phone, one tap on Play opens and plays it, and **Share** passes the link on to another app. The song is stored on clankbox.app, locked by your browser, and only the link has the key. Nothing is sent before you press the button. Without a connection you get a long link that holds the song itself.
- **Clankbox on a phone.** Upright it is a player with one large button. Sideways it is an instrument: **Beat** with all rows of a bar, **Notes** with keys in the scale of the song, and **Song** with the parts in order. Two fingers show less or more of a pattern, a swipe turns to the next bar, and one tap copies a bar to the next, or asks first if something is there. Whoever changes a pattern hears it again and again, until they choose Song. A tap on a note in Notes offers **Delete**. **Full screen** gives it more room, where the browser can do that. Upright it says that making beats on a phone is an early version, and **Try it anyway** turns the picture on phones that do not do it. Everything the phone does not show stays in the song and opens on a computer as before.
- **Safari can delete songs you don’t open for a week.** Clankbox says so there after the first save and in the list of saved songs, and offers **Copy link** and **Save to file**. The browsers inside TikTok and Instagram get a note of their own.
- **Studio, a calmer theme.** The colours of the first builds, with plain headings, small corners, hardly any glow, and classic knobs: a dark body, a thin line, and a ring that shows the value. It is in **Layout** beside the other seven. Everything stays in its place, and Black Cherry is still what a new user sees.
- **Your last song waits on the first button.** Whoever comes back sees Continue and the name of their song, on a phone and on a computer. The example is on the small button below it.
- **Moving around in the Piano Roll takes no tool.** With Draw, drag up or down on an empty place and the view moves. A click or a drag to the side still draws a note.
- **The Piano Roll opens with the whole pattern in sight,** as far as the steps stay wide enough, and with at least two octaves. Once you zoom, your view stays for this song.
- **A note that plays gets a little darker** and keeps its colour. It turned white before.
- **Open a MIDI file.** Drop it on the window or choose it under **Open Project**. A window says what is in it, with a tick for each track. Then open it as a new song, or add it to the one you are making, which one Undo takes back. Every track gets a built-in sound of its kind, drums get a channel each, and the window names whatever becomes different.
- **Export the whole song as MIDI.** **Export MIDI** follows the range in the Export window: the full song, a loop region or a pattern. The song has a track with a name for each channel, drums on channel 10, and the notes exactly as they sound, swing included. The button was called Pattern MIDI and always wrote the selected pattern.
- **Pattern as MIDI:** toms keep their height, and pads on a channel with a changed Pitch keep their key.
- **Your own plugin in five minutes.** `npm run new` makes an instrument, a drum or an effect that already works, with a note at every line to change. `npm run dev` opens Clankbox at a local address, plays each saved change at once and keeps the song. Mistakes are named in plain words with the file and the line, and the version before goes on playing. `npm run check` says whether a plugin is ready. See [Your own plugin in five minutes](docs/FIRST-PLUGIN.md).
- **A setting with a list of choices** is a list in the standard window of an instrument. Before, only effects could have one.
- **The last edit is there after you leave.** Going back to the page before, within half a minute after starting, could lose what you had just made. **Recover last session** has it now.

## 1.0.2

- **The Timeline holds still while you work.** It fits the song when you open it and when you press Fit. Placing, moving, deleting, undoing or recording never zooms or scrolls it again.
- **Moving around in the Piano Roll.** Drag with the middle mouse button to move the view, with every tool and also from a note. **Move**, a new tool with a hand, does the same with the left button. The Timeline has it too. The key is V.
- **Echoes are no longer cut off at the end of an export.** For the full song, **Extra time for tails** now starts on **Until silent**: at most 12 seconds, and the window says how much was added. Patterns and loop regions still have their exact length.
- **The first save asks for a name.** Untitled is filled in and marked. Enter saves, and so does a second Ctrl+S.
- **An effect on one sound no longer surprises the others.** When a channel shares its insert, **FX** names the others before you add anything, and offers **Give this one its own track** beside **Use for all of them**.
- **Getting the boxes back.** When the steps of a row have become notes, the message and the row itself offer **Get the boxes back**.
- **Names on the buttons in narrow windows.** **Save in browser**, **Save to file** and **Export** keep their names at 1280 pixels. Below that, **Save in browser** and **Export** lose theirs last.
- The small notes in the clips of an open Timeline are up to date after you add, clone or delete a channel beside it.
- While a song plays, changing something during a rising or falling automation line no longer makes the control jump for a moment. Exports never had this.

## 1.0.1

- **64 steps fit on a wide screen.** At 1920 pixels the whole pattern shows without scrolling. When a pattern is longer than the window, a soft shade at the right edge says that more steps follow.
- **The F keys are back** on the panel buttons, from 1800 pixels wide.
- **A double-click on the master level** goes back to the level the song was opened with. It went to 80% before, also in a song that was made at another level.
- **Songs open the way they are meant to be heard.** A song with clips in its Timeline opens in Song, every other one in Pattern. Recover last session keeps what you had.
- **The Timeline is easier to move around in.** With Paint, a click places one clip and a drag moves the view. Ctrl and drag paints a row, as a plain drag did before. The middle mouse button moves the view with every tool.
- **The pattern you edit stays.** While a song played, the Beat Grid could change to the next pattern under your mouse, and the click landed in the wrong one. Now it stays on yours until you press Play again.
- **Clankbox asks “Did you make this sound yourself?”** instead of showing a list of licences, and remembers the answer. Sounds that need a credit keep their full notice.
- **Projects says in plain words** where your songs are and what can happen to them. **Protect my songs** asks the browser to keep them.
- **Recover last session** says which song it brings back, from when, and whether that work was saved.
- **Help has a second recipe**, “Turn your beat into a song”.
- The library backup notice can be closed. It returns when you add another sound, or after a week.

## 1.0

- **The first release.**
- **The song format is locked.** Every later Clankbox opens the songs you save now. [docs/FORMAT.md](docs/FORMAT.md) has the promise.
- The first screen and Help say which Clankbox this is.
- **A song that uses the same sound twice opens again.** When your library held a sound under two names, the file from **Song with sounds** was refused. The sound is now in it once. Clankbox also reads every such file back before it says that it is saved, and offers **Song only** if it would not open.
- **A new pattern is in the list of the Beat Grid at once.** After New pattern or Clone pattern the list was empty, and the new pattern could not be chosen there again. The list of an open Timeline follows too. Your songs were never affected.
- **Sounds can be dropped again when Clankbox is opened as a file.** Chrome and Edge refused every one. A folder cannot be dropped there, and Clankbox now says so.
- **One click on the tempo marks the number**, so typing 100 gives 100. It gave 300 before. A second click places the caret, and dragging works as before.
- **Export** has a picture of its own. **Delete** in the Mixer says what it removed. The **L** key says whether Loop is on. If you have saved songs, Clankbox tells you at the start where they are.
- **Report a problem** says where to send the file, has the button **Where to send it**, and the guide has a chapter about it.
