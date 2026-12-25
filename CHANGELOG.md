# Clankbox changelog

What changed in each build, newest first. [docs/MANUAL.md](docs/MANUAL.md) says how to use and build Clankbox.
The app was called Pulse Studio until Phase 6 and ClankerStudio until Phase 25.6.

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

- **The first release.** Until now each build was called a phase. The numbers start again here: 1.0 comes after 28.3.
- **The song format is locked.** Every later Clankbox opens the songs you save now. [docs/FORMAT.md](docs/FORMAT.md) has the promise.
- The first screen and Help say which Clankbox this is.
- **A song that uses the same sound twice opens again.** When your library held a sound under two names, the file from **Song with sounds** was refused. The sound is now in it once. Clankbox also reads every such file back before it says that it is saved, and offers **Song only** if it would not open.
- **A new pattern is in the list of the Beat Grid at once.** After New pattern or Clone pattern the list was empty, and the new pattern could not be chosen there again. The list of an open Timeline follows too. Your songs were never affected.
- **Sounds can be dropped again when Clankbox is opened as a file.** Chrome and Edge refused every one. A folder cannot be dropped there, and Clankbox now says so.
- **One click on the tempo marks the number**, so typing 100 gives 100. It gave 300 before. A second click places the caret, and dragging works as before.
- **Export** has a picture of its own. **Delete** in the Mixer says what it removed. The **L** key says whether Loop is on. If you have saved songs, Clankbox tells you at the start where they are.
- **Report a problem** says where to send the file, has the button **Where to send it**, and the guide has a chapter about it.

## Phase 28.3

- **A song with its sounds in one file.** When a song uses sounds you recorded or imported, Save to file offers **Song with sounds**, a `.clankbox` file that sounds the same on another computer. **Song only**, the JSON file, is still there. **Open file** and dropping take both kinds. A damaged file changes nothing.
- **Notes are easier to read.** The note strips in the Beat Grid are taller, with clear gaps and a thin line every four steps. Every key of the Piano Roll shows its name at every zoom, and the black keys are shorter, like on a real keyboard.
- **Help is short.** Your first beat in eight steps, what each screen is for, saving, and what to do without sound. **Full guide** opens the long version on the website.
- **Report a problem** replaces Copy diagnostics. It saves one text file with what helps to find a fault. You see all of it first, your song is only in it if you tick that, and nothing is sent by itself.
- **The keyboard reaches every button.** After Tab, Enter presses the button you are on. It used to stop the song instead.
- Sampler and Timeline say that changing the speed also changes the pitch.

## Phase 28.2

- **A jump in an automation always arrives.** When a value jumped right after a fade, it could stay where it was until the next point: a channel up to 12 dB too quiet for part of a second. It depended on tempo and on the moment you pressed Play. A macro clip at the very start of a song could be missed in the same way. Songs without such a jump sound as before.
- **The first song stands behind the welcome screen** from the start, instead of changing when you press Start.
- **A Sampler that opens right after you choose a sound** keeps its keys A to K, its moving line and its bottom row. Now and then it lost them.
- **The name on a muted Timeline clip can be read** in every theme.
- Clankbox has a licence: MIT. The licences of its two fonts lie beside it.

## Phase 28.1

- **Big songs draw smoothly.** A song with 32 channels and long patterns held the page up for about 0.1 s at every change of pattern, which could delay its sound on a slow machine. The Beat Grid, the Timeline and the Mixer now draw only what changed, and what you see comes first. Nothing looks different.
- **Night Stocker is the first song.** It opens in Song mode when you start Clankbox for the first time. If you already have saved songs or a recovery copy, it starts as before. Night Shift is still here: **Open Project → Example songs** lists both.
- **Save to file says what is not in the file.** A song file has no audio. The first time you save a song with imported or recorded sounds, Clankbox names them and offers the library backup.
- **Finisher fits the Mixer's side panel** at 1366 × 768 on every insert. It scrolled by a few pixels.
- This changelog has its own file, and the README is half as long.

## Phase 27.9

- **Seven themes.** Layout → Theme: Black Cherry, Tonic, Lime Soda, Blue Raspberry, Grape Soda, Cola and Rave Cherry. Clankbox now opens in Black Cherry. Rave Cherry is the look it had before. A theme changes at once, also while a song plays, and this browser remembers it. Songs, their colours and their sound stay the same.
- **Plugin windows are closer to their drawings.** The green edge is wider and glows, the shape buttons show one large wave, and all seven bands of Studio EQ show at 1366 × 768. The Mix bar of Triple Osc always adds up to 100%.
- **Take over saving** no longer says that another tab is open while it reads what that tab saved.
- **Space in the Timeline** plays what the Pattern and Song switch says. In Pattern mode it now tells you so.
- **Timeline, Beat Grid, Piano Roll and Mixer** show their names from a window 1,530 pixels wide.
- **A split clip that lost its left half** is named when a song opens.

## Phase 27.8

- **Every hit of a drum now starts the same way.** Kick, Snare, Tom, 808 and other drums could start at another point of their wave from hit to hit, some almost upside down. The attack and the sum with a bass changed with it. Glides, Slide in Triple Osc with HQ on, FM Duo and the metronome had the same fault. Songs from before sound a little different, once.
- **A loop region swings like the full song**, also when it starts on an odd step. Regions that start on an even step swing as before.

## Phase 27.7

- **Hats, noise and imported sounds keep their loudness at every tempo.** A closed hat could be up to 3.9 dB quieter at 122 BPM than at 120. Every sound now starts on a whole sample. Songs from before change a little, once: at most 0.23 dB in peak and 0.16 dB in overall level in the songs we compared.
- **A loop region plays like the same bars of the full song**, with the same chance and random choices, live and exported. Each later pass makes new ones, as before.
- **Hexa Synth's random amounts** no longer move in even jumps when a key repeats.
- **Your work.** A damaged saved song or recovery copy no longer hides the others. It is named and can be saved to a file. A song with a very high internal number can be saved after adding to it. A song that needs a newer Clankbox says which build saved it.
- **Export** starts on Full song when the Timeline has clips, and shows the length beside the range.
- **Panels.** On a wide window the panel buttons say their names. Solo dims the strips it silences, and each fader has a mark at 0 dB. The Piano Roll opens with the notes in the middle, also in split view. A row with steps and notes has one tall name button.
- **Notes in the Beat Grid** have a taller lane with rounded bars. Notes of a chord stand apart, loud notes are brighter, and a wash of the channel's colour marks every four steps. When the rows have too little room, the lanes get lower and the steps keep their size.

## Phase 27.5

- **A new look for every plugin window.** Each has its own size and stays whole on the page: on a small page the window is shown smaller instead of being cut off. Controls, ranges, shortcuts, sounds and saved songs are the same.
- **Hexa Synth says what its controls do.** Full words replace the short codes, such as Detune for PT and Cutoff for CUT. The tooltip begins with the full name. The grey parts that did nothing are gone. Searches in Add Channel still find the old words.
- **Triple Osc** shows its three oscillators side by side. **Drum pads** has Cut and By under Choke group. **Finisher** calls its modes Clean, Warm, Loud and Bright. They were A, B, C and D, and songs keep their sound.

## Phase 27.1

- **Channels no longer go silent when a song opens (W28).** In Chrome and Edge, on a busy computer, an effect could stay silent until the song was opened again. The same could happen to an effect added while the song played and to notes of Triple Osc with HQ off. Exports were not affected.
- **An 808 played by hand** is cut by the next 808 of its channel that is already scheduled. So is a note of Hexa Synth with Mono key on.

## Phase 27

- **A new look.** New colours, letters, logo and icons on every screen. Controls, shortcuts, sounds and saved songs work as before. Plugin windows have the new colours and keep their layout for now.
- **All nine channels of a new song show at 1366 × 768** in split view. The top bar fits at every window size from 1366 × 640 up, also at 125% scaling. The step graph starts closed in a top / bottom split view that has no room for it. Shift+G opens it.
- **Glow switch** under Layout. It is remembered in the browser, not in the song. The glow is always off when your system asks for reduced motion.
- **Easier to read.** Text has at least 4.5 to 1 contrast, buttons at least 3 to 1. What is on, muted, unsaved or missing shows by more than its colour.
- New channels, mixer strips, tracks and patterns take twelve new colours. **Saved songs keep theirs.**
- Add Channel and Tools are now at the top of the Beat Grid. Scale, In scale and Ghosts are at the top of the Piano Roll.

## Phase 26.3

- **Nothing on one channel changes another.** Muting, deleting, adding or moving anything on a channel no longer changes phase, noise or random amounts on other channels. **Songs with random phase or noise on steps change once with this build**: Triple Osc with Phase randomness, Hexa Synth with noise or Random, and Advanced Synth with noise. Notes sound as before, except that a Layer now gives each of its Advanced Synths its own noise.
- **Firefox exports no longer start too loud.** Every effect now matches live playback from the first moment, within 0.3 dB. Chrome exports are unchanged.
- **An open hat played by hand** is cut by a closed hat that follows it, also when that one was already scheduled.

## Phase 26.2

- **Songs are saved in format v9**, a candidate for the format that stays. [docs/FORMAT.md](docs/FORMAT.md) describes every field. Songs of formats 1–8 open and sound the same. Phase 26.1 and earlier cannot open songs saved by this build.
- A song records the build that made it, the build that last saved it, and the features it needs. A build that lacks one opens nothing and says which version is needed.
- **Fields this build does not know** are kept everywhere, saved again and named when the song opens. Before, some were refused and others kept without a word.
- **Metronome, its level, preview level, keyboard octave, velocity, Quantize and Count-in** are still saved with a song, but changing them no longer marks it as unsaved, and Undo skips them.
- Damaged files always give a plain message and leave the open song alone.

## Phase 26.1

- **Exports start as loud as they sound.** With a Classic limiter or Classic compressor the first moments of an export were too quiet, by up to 12.8 dB. They now match live playback.
- **Hats and choke groups** cut each other the same way whether they are steps or notes, live, recorded and exported.
- **Recording keeps early notes.** A key or channel button up to half a beat before the first beat counts as the first beat. Earlier in the count-in is practice. With quantize on, a note just before the loop restarts lands on its first step.
- **A second tab** says that it cannot save in the browser and offers Save to file. When the other tab closes, it offers to take over saving. A newer save from the other tab is never replaced.
- **Pattern or Song** changes only with that switch, or when you click the Timeline ruler. If the Timeline is empty in Song mode, a message offers Switch to Pattern.
- **Fixed:** saving during a take in which nobody has played yet keeps the steps. The question before converting also looks at the loop region.
- **For plugin authors:** the guide explains held notes, with an example, and the build refuses a setting named like a field of the channel.

## Phase 26

- **ClankerStudio is now called Clankbox.** Songs and library backups made under the names ClankerStudio and Pulse Studio still open, and songs, kits, presets and sounds saved in the browser are found at the same address. Saved songs and exported files carry the new name, so older builds cannot open them.
- The Channel Rack is now the **Beat Grid**, the Playlist is the **Timeline**, and PAT and SONG read **Pattern** and **Song**. Every shortcut stays the same.

## Phase 25.6

- **Effects no longer go silent (W19).** In Chrome and Edge, ten older effects could stop for good after a pause, also while bypassed, at 0% mix or on a send. Songs that lost sounds this way get them back.
- **A sound keeps its own level (W18).** A panned note or a stereo sound no longer makes the other sounds of its channel up to 3 dB louder. Channels that mixed the two get quieter, down to the level each sound has alone. All other songs sound the same.
- **Faster exports** in Chrome and Edge: more than twice as fast for dense songs, about 15% for lighter ones.
- **Classic compressor and Classic limiter** report their real delay at 44.1 kHz.

## Phase 25.5

- **Pattern MIDI:** a step on a synth is as long as it sounds. Before, it was always one step long.
- **Delay:** while Sync is on, Time is dimmed, says why and offers no automation. Automation it already has stays in the song and is marked as having no effect.
- **Kick sidechain:** after you load the preset, a line names the sounds that share the kick’s insert. Its button gives the kick an insert of its own.
- **Triple Osc:** the Pitch envelope says that it needs the Volume envelope. A Custom shape skips silence at the start of a sound.
- **Split view:** the panel that gets the keyboard is marked “Shortcuts here”, and Tab moves the mark along.
- **FX button:** the channel’s strip and its effects stay in view, in short panels too.

## Phase 25

- **Steps or notes.** A channel uses Beat Grid steps or Piano Roll notes in each pattern, and the Beat Grid shows which. A channel with notes shows them in a box in place of the buttons. Click the box to open the Piano Roll. Deleting the last note brings the buttons back.
- **Older songs that mix both on one channel play exactly as before.** Their row shows the buttons, the notes in a lane below them and “Steps + notes” inside the name. Click those words for both conversions.
- **Adding a note to a channel with steps** turns the steps into notes, in the same undo step. If a step would sound different, the app says why and asks first. Recording asks before the count-in.
- **Convert notes to steps** is new, for notes that fit the grid. For one-shot drums the way there and back loses nothing.
- **Drum pads** use notes from the start, so every pad can play. Songs with steps on pads keep them.
- **Fixed:** the automation editor starts on 1/16, Ctrl+S in the Projects dialog saves under the name typed there, and a painted note ends where the next painted one starts.

## Phase 24

Nothing you see or hear changes, and songs stay in format **v8**.

- **A smaller file.** `index.html` no longer carries the tests. They are in `test.html`, which holds the same app code, and `?test` on `index.html` says so. 1,366,762 → 877,568 bytes, 36% less. Firefox paints the first frame after 408 ms instead of 430 (medians of 7 headless runs each).
- **Plugins in folders.** A plugin can be one folder in `src/plugins/`. Gate and Sine chime have moved, see [Adding a plugin](docs/ADDING-A-PLUGIN.md).
- **Shorter test runs.** `npm run test:all` took 13 min 31 s and now takes about 6½ minutes: Edge only at a milestone, 3 checks trimmed, and the parts that do not play in real time run side by side.

## Phase 23.4

- **Saving includes what you are typing.** Ctrl+S, both Save buttons, Export, New Project and Open Project first apply a number or name that is still being typed, as if you had pressed Enter. Before, the old value was saved, and in knob and fader boxes Ctrl+S did not reach the app. While a changed value is being typed the project counts as unsaved, so closing the tab asks. Autosave leaves the box alone. Escape still cancels.
- **Convert steps to notes** also asks when a note already sits in the same place as a step, because both would play.
- **Random pad layers belong to their channel.** Muting, editing, moving or deleting another channel no longer changes which layer a pad on Random or Random without repeat plays. **Songs that use Random layers will play different layers than before, once.** From then on the choices stay the same.
- **A new Blank starts with the current Limiter** on the Master instead of the Classic limiter. Sound below its ceiling of −1 dB passes unchanged, and Chrome and Firefox now sound alike. Night Shift and saved songs keep theirs.
- **The first note you draw is one step long** at every Snap and zoom. After that the last length is remembered, as before.
- **Timeline Snap** starts on Bar.
- The project format stays **v8**.

## Phase 23.3

- **Random hits belong to their channel.** A step with a probability below 100% now decides for itself. Muting, soloing, editing, converting, moving or deleting another channel no longer changes it. **Songs that already use probability below 100% will play a different, equally random choice of hits, once.** After that they repeat the same way every time, live and exported. Other songs are unchanged.
- **The warning stays after a download that nothing confirms.** The app writes a recovery copy as soon as it asks for a download. If that is not possible, for example in a second tab, opening another project or closing the tab still asks and says why.
- **Touching a note that hangs over the end** of a shortened pattern no longer makes the pattern grow. It grows only when the note reaches further than before. Humanize leaves such a note in its place.
- **Convert steps to notes asks first** when a sound would be cut at the pattern end, or when layered instruments hold a step for different lengths. Choose **Convert anyway**, **Leave those as steps** or **Cancel**.
- The project format stays **v8**.

## Phase 23.2

- **Old notes stay away in every edit.** Moving, resizing or Ctrl-dragging a note past the end, or setting it in the note dialog, now also removes the notes hidden by shortening the pattern and says how many. Undo returns them. Touching a note without reaching further removes nothing.
- The project format stays **v8**.

## Phase 23.1

- **Exports give their memory back.** Chrome and Edge used to keep 30 to 60 MB after every export, also a cancelled or failed one. Each export now renders in a hidden page of its own, which is removed at the end. The sound is the same. `node test/memory.mjs` measures it.
- **Old notes stay away.** Notes hidden by shortening a pattern no longer come back when Paste, Repeat or drawing makes it grow. They are removed in every channel and a message says how many. Undo returns them. Choosing a longer length by hand still brings them back.
- The project format stays **v8**.

## Phase 23

- **Paste** starts at the exact end of the copied notes and grows the pattern, so Ctrl+A, Ctrl+C, Ctrl+V continues a phrase. Past step 256 it refuses and changes nothing. If Timeline clips of the pattern keep their old length, a message says so.
- **Repeat** (Ctrl+B) copies the selection, or all notes, to the right. Press it again to go on. It is also in the Piano Roll tools and both Edit menus. In the Timeline it does the same as Ctrl+D.
- **Steps show in the Piano Roll** as outlines marked “step”, as long as they sound. Select, move, transpose, delete them or change their velocity there. **Edit → Convert steps to notes** makes them ordinary notes.
- **Middle C, MIDI note 60, is shown as C5.** Only names changed. Keys, tuning, MIDI and saved songs are the same. The starter sounds Bowed string · C3 and C5 are now called C4 and C6.
- **Export** fails and names the part when an effect or instrument stops while rendering. It used to write the file.
- Opening a song without AudioWorklet lists everything that will not play as set, instruments included. With the Master panel closed, a fault shows a small warning in the top bar.
- The project format stays **v8**. No sound has changed.

## Phase 22

- **Honest playback status.** The badge in the Master panel, the Mixer inspector and the Export panel read one status from the running audio graph. They list effect slots that are not processing, instruments on a substitute sound path and silent instruments. Click the badge for the list. Bypass, 0% mix and Finisher at 0% count as off, not as faults. Export still works.
- **A new Blank is dry.** Its sends start at 0. The Room return and the Master's Classic limiter are still there. Night Shift and saved songs keep their sends.
- **Drum pads** never write a beat when you add them. **Starter beat** in the panel does.
- The Mixer names the other channels on an insert when you add an effect through a channel's **FX** button.
- **Eight Triple Osc presets** (Clear octave lead, Round sub bass, Wide saw brass, Hollow square lead, Soft plucked fifth, Slow velvet pad, Metallic AM keys and Breathy flute) now use only visible controls. They play 1.6 to 4.3 dB quieter, because a hidden level boost is gone. Saved songs and your own presets keep their stored values and their sound.
- **Triple Osc** has seven Shape buttons per row and an Invert toggle. Without AudioWorklet, Phase offset now moves one side, as it does with it.
- **Search** in the plugin lists also knows other common words, such as “3 osc”, “7-band” or “sidechain”. **Held sine** and **Sine chime** moved to Advanced.
- Deleting the saved copy of the open project makes it unsaved. Deleting a library sound also warns when Undo or Redo would bring it back. After a backup that the browser cannot confirm, **The file arrived** records it.
- The project format stays **v8**.

## Phase 21

- **Sounds** are matched by content. A file with the same name and size but different audio no longer takes over a saved sound. The sound is muted, the project keeps its reference, and **Replace** lets you choose another one. The same audio under a new name still links by itself.
- Projects from before content hashes still link by name and size. The original reference stays in the file. Undo, or **Projects → Check sounds → Unlink**, goes back to it.
- **Delete sample** lists the saved projects, recovery copies, kits and presets that use the sound and asks first.
- **Recovered work** counts as unsaved unless it equals its saved copy. Earlier unsaved work is kept under **Projects → Unsaved work kept for recovery** until you save or discard it. A fresh or Blank project never replaces it. The startup button and the Projects window behave the same.
- **Save to file** and library backup say **Download requested** when the browser cannot confirm the file. The project stays unsaved, with a dashed blue Save button, and the backup reminder stays. Library backup now uses the native file picker where there is one.
- **Effect IDs** are unique across the project. A file with duplicates is repaired when opened, with automation left on the first effect. Saving duplicates is refused.
- The project format stays **v8**. Entries in `samples` may carry `original`, the reference a name and size link replaced. No sound has changed.

## Phase 20

- **Hexa Synth** in **Add Channel → Synths**: six operators with FM, ring modulation and 128-harmonic shapes, unison up to nine voices, Filter 1 (SVF and eight second-order types, up to three stages) and a chorus. Fifteen presets, among them three string ensembles to shape with Mod X and Mod Y. Parts of the reference not built yet are greyed with the tooltip "Later phase".
- Preset menus now recognise patches whose settings include lists, such as harmonics and envelopes.
- The project format stays **v8**. Earlier builds keep Hexa Synth channels as silent placeholders and save their settings.

## Phase 19.3

- **Recording quantize** with Snap on Line now stops at one step (1/16) however far you zoom out. Before, it followed the grid drawn, so at a wide zoom recorded notes jumped to whole beats. A menu choice such as 1/4 or 1/8 still quantizes to that value, and None still means no quantize.
- **Startup timing**: open the page with `?debug` and the console shows the time from script start to a usable screen, each startup step, worklet loading and starter sounds made. It prints again once audio starts.
- The browser test fixtures are now kept as text and read only when tests run, so a normal launch no longer builds them. Starter sounds and worklets already waited for first use. Sound and saved files have not changed.

## Phase 19.2

- The **Triple Osc** window shows only the controls of the instrument it copies: three rows of Shape, Invert, Phase offset, Detune, Coarse, Fine, Pan and Mix level (rows 2 and 3), then AM OSC 3 and Phase randomness. The volume strip, the Advanced section and the HQ switch are gone.
- **Phase offset** (−180° to +180°) and **Detune** (−50 to +50 ct) are centred vertical sliders. The middle is off. Negative values work on the other side.
- **Channel settings** in the Triple Osc header opens the volume envelope with Hold, the filter, the cutoff and pitch envelopes, Mono and Slide. **Volume envelope** and **Filter** each have a switch. New channels start with both off: a plain raw saw that starts and stops at once. Songs and presets from before this phase open with both on and sound the same.
- The Piano roll **Snap** menu has **Line**, the new default. It snaps to the finest grid line drawn, and lines subdivide as you zoom in. Alt bypasses snap, also when dragging a note's right edge.
- **Master volume** reads as a share of full level. A new song reads 80%. Type 65%, or a level such as −6 dB. The sound and the saved value have not changed.
- The project format stays **v8**. Triple Osc is plugin version 5.

## Phase 19.1

- **Click the number** under any knob, slider or fader to type a value. Enter applies, Escape cancels. Mixer pan and width, metronome and Preview volume now show their number.
- **Master volume** has a knob in the top bar. It is the same setting as the Master fader. Master levels now read relative to a new song, so 0.0 dB is the level every new song starts at. The sound and the saved value have not changed.
- **Triple Osc** draws raw waveforms with their digital edge while **HQ** is Off, which is the setting for new channels. HQ On is the engine from Phase 19. Saved channels and presets open with HQ On and sound the same.
- Triple Osc rows 2 and 3 set their share of the mix and row 1 gets the rest, so the total stays at 100%. Old levels convert to the same sound.
- Triple Osc **Advanced** adds a cutoff envelope, a pitch envelope, Hold, Mono and Slide. There are nine new presets.
- The project format stays **v8**. Phase 19 opens these files and keeps every setting, but version 4 of Triple Osc stays silent there.

## Phase 19

- New **Drum pads** (`drumPads`) in Essentials: 32 pads in two banks, nine factory kits, choke groups, velocity layers and an Output per pad. **Add Channel → Drum pads → Play** makes a beat in three clicks.
- **Triple Osc** gains the shape **Custom**: ten built-in single-cycle shapes, or any sound loaded as one cycle and saved inside the song. Saved settings and presets upgrade from plugin version 2 to 3 and render the same.
- The Piano Roll shows pad names on its keys for a Drum pads channel.
- The project format stays **v8**. Phase 18 opens these files and keeps every setting, but Drum pads and version 3 of Triple Osc stay silent there.

## Phase 18

- New **Finisher** (`finisher`) for the Master: one Amount knob, four modes and level meters.
- **Reverb** gains **High-cut** and **Diffusion** in Advanced, and the presets **Bright plate** and **Dark hall**. Saved settings and presets upgrade from plugin version 1 to 2 and render the same.
- **Lookahead limiter** is now simply **Limiter**, the only one in Essentials, with input, reduction and output meters. The earlier limiter is called **Classic limiter** in Legacy. IDs, settings and sound are unchanged for both. New projects still start with the Classic limiter on the Master, so the starter song sounds the same.
- The project format stays **v8**. Phase 17 opens these files but treats version 2 of Reverb and the Finisher as unavailable, keeps their settings and passes the sound through unprocessed.

## Phase 17

- **Studio EQ** bands choose Off, Low-pass, Band-pass, High-pass, Notch, Low shelf, Peak or High shelf. Pass types have a 12 or 24 dB/oct slope. Edit on the graph: drag, wheel, right-click, Alt-click and Shift-click. Saved settings and presets upgrade from plugin version 1 to 2 and render the same.
- New **Compressor** (`compressor2`) with ratios from 0.4:1 to 30:1, four knee types, a sidechain from any insert that cannot cause feedback, and input, reduction and output meters. Its **Kick sidechain** preset replaces Kick ducking for new songs.
- New **Gate** with Threshold, Release, Closed level and an open lamp.
- The earlier compressor is now called **Classic compressor**. It and **Kick ducking** moved to Legacy. Their IDs, settings and sound are unchanged.
- The project format stays **v8**. Phase 16.1 opens these files but treats version 2 of Studio EQ, the new Compressor and the Gate as unavailable. It keeps their settings and passes the sound through unprocessed.

## Phase 16.1

- Reduced Triple Osc setup work by sharing noise and harmonic tables. The project format stays v8. Existing Triple Osc channels retain v1 playback. New channels use plugin revision 2. Phase 16 can preserve these newer channels but cannot play them.
- Live measurement taps wait for the audio thread. The runner can repeat fresh sessions, report failed test names and save voice timing alongside the 400-clip benchmark.

## Phase 16

- Added **Triple Osc** and **FM Duo** to Essentials with nine factory presets each. Both use native Web Audio nodes, the existing mixer and the same live and offline note dispatch.
- Format stays **v8**. The new instruments have version 1 and store their own parameters on the channel. The starter project is unchanged. A v8 build without them shows unavailable instruments, preserves their settings and leaves their automation inactive.
- Added a two-instrument song to the audio references. In-page failures now print the browser and test name.

## Phase 15

- Click or drag the Timeline ruler to seek. Shift-drag at least one beat to set a region. The transport now shows and clears the active region.
- Split browser and file saves, added typed parameter values, grouped searchable pickers, preset arrows and previews. Advanced Synth retains the original `synth` ID, controls and patches.
- Added 128 and 256 steps, a 16-bar view, automatic pattern extension, remembered lengths, Alt snap bypass, note properties and Paint. Chord stamps remain available.
- With Auto makeup Off the lookahead limiter uses the lower of Threshold and Ceiling. On retains the previous gain behavior.
- Format **v8** accepts longer patterns. Versions 1–7 migrate on open. Phase 14 and earlier cannot open v8 files.

## Phase 14

- Reorganized the source, centralized shared limits and added repeatable browser, audio reference and timing checks. The interface and project format remain unchanged at v7. See the [architecture guide](docs/ARCHITECTURE.md).

## Phase 13

- Added one- and two-panel layouts with a draggable divider, Pattern looping in Piano Roll, Beat Grid FX shortcuts and a searchable effect picker. Layout preferences stay in this browser.
- Projects save as **v7**. Versions 1–6 migrate on open. **Phase 12 and earlier cannot open v7.** Keep a separate v6 copy for older installations. Migration lists duplicate or non-automatable macro mappings removed on load.
- Aligned dry and wet paths inside Lookahead limiter and Soft clipper / shaper. Added Auto makeup to the limiter. Hall smooths size and decay changes and idles after its tail. Studio EQ reuses unchanged coefficients.

## Phase 12

- Added Studio EQ, Lookahead limiter, Algorithmic reverb and Soft clipper / shaper. All 37 built-ins remain version 1.
- Added four macro knobs per channel with eight destinations each, including automation, inversion and linked macros.
- Projects now save as version 6. Versions 1–5 migrate on open. **Phase 11 and earlier cannot open v6 files.**
- Song playback reuses Beat Grid controls at equal-length pattern changes. Tests cover processor output, scheduler timing and macro behavior.

## Phase 11

- Added Timeline automation clips, a point editor, scheduled playback and WAV rendering. Mixer and instrument settings keep their saved values. The existing wet mix and crusher worklets now read automation per sample.
- Project format **5** reads v1–4. Phase 10 and earlier cannot open v5. Missing targets stay in the file with their points intact.
- Tempo remains fixed across the song. Automation adds no plugins or signal processors.

## Phase 10

- Added Browser → Sounds, sample credits, download licence review and 19 original one-shots generated at 24 kHz. Sampler now supports key zones, including a bowed string example.
- Project format **4** stores sample credits and mappings. **Phase 9 and earlier cannot open v4 files.** Older projects and library banks remain readable.
- Built-in plugins can migrate older values. The Plugins panel explains the sound pack policy.

## Phase 9

- The build combined the browser host, the DOM-free ES modules and the tests into the same standalone `index.html`. Since Phase 24 the tests are in `test.html`. Musicians can still open `index.html` directly.
- Registered all 18 instruments and 15 effects through the built-in plugin contract. Added a read-only **Plugins** list, shared preset storage and validation, and conversion of existing synth presets.
- Project format **3** records plugin IDs and versions. Versions 1 and 2 migrate on open. Unavailable instruments stay silent and unavailable effects pass dry audio. Their data survives a save. **Phase 8 and earlier cannot open version 3 files.** Keep copies before upgrading.
- Added Node core tests, a real Phase 8 fixture and browser regressions for plugin registration, preset handling, migration and missing plugins.

## Phase 8

- Added **New Project** and **Open Project** in the header, a silent template, the Night Shift demo, recent saves with dates and JSON sizes, and a file picker. The project name still opens file management. On narrow screens, the toolbar condenses to icons.
- Added Save, Discard and Cancel before replacing edited work. A failed save keeps the project open. Switching resets the session. The app blocks switching during recording, sample imports or WAV export.
- Restored **Phase 6 layer behavior**. A layer triggers only at the original note onset. Starting a region or pattern clip partway through a note skips the entire layer, including any pitched children. This avoids replaying one-shot hits.
- Added a score comparison to the 500-edit regression and an optional `?debug` check. Added tests for split links, rounding, export estimates, project switching, recovery and opening older songs.
- Integer log controls now round consistently across drag, wheel, arrows and readouts. Frequency controls with integer steps display whole Hz. Fractional time and rate controls retain their low-end precision.
- Added an export buffer estimate and a **512 MiB** warning. Updated Help and the diagnostics version. That release used project file version 2.

## Phase 7

- Renamed the interface, document title, messages, worklets, internal drag types and downloads. **Older Pulse Studio builds will not open new ClankerStudio projects or banks.** This build reads both generations. The original database name is retained.
- Added confirmation before discarding programmed steps. Linked adjacent split audio pieces across tempo changes. Made log arrows multiplicative and log values approximately three significant digits. Added multi-clip tempo edits and a visible 0.5–2× speed limit.
- Added background sample hashing with progress, a JavaScript SHA-256 fallback, duplicate detection and alias cleanup. A failed sample lookup produces a missing-sample warning.
- Replaced the export confirmation pop-up with panel controls and added a close-event safeguard. File type and version take priority over unknown-field errors. Added instrument capabilities and Held sine.
- Added storage estimates, persistence requests, an app settings store, lifecycle saves, unsaved-change protection, visible failures, a second-tab warning and backup reminders.
- Cached the live score, grouped rapid edits by frame, and added a Worker clock with adaptive lookahead. Added **Copy diagnostics**, expanded Help, embedded compatibility fixtures and a browser test report.

## Measurements of earlier phases

Taken on one Windows computer when each phase ended.

### Phase 16, opening the file

Chrome on Windows was checked by opening `index.html` directly at 1280×720, starting blank and opening both new instruments. The original Phase 15 build also opened the Phase 16 fixture as a v8 project with two missing instruments. Edge and Firefox file URLs, listening, physical MIDI and microphone checks remain untested this phase.

### Phase 19.3

The Windows verification passed 54 Node tests, 25 exact worklet hashes and 15 song references, all unchanged. Chrome, Edge and Firefox each passed 130 of 130 in-page checks in one run. The new check recorded a note at 10 pixels per step, where the edit snap is a bar: recording snapped to 1 step and the note started on step 2.

Startup was measured from outside the page in the same way for every build: a marker before the bundle, then the first frame painted after it. Each build ran headless three times per browser, alternating builds, and the table gives medians in ms from page load. No Phase 15 archive exists in this folder, so Phase 16.1 (851 KB) stands in for it. Phase 18 is 938 KB, 19.2 and 19.3 are 1,086 KB.

| First usable frame, ms | Phase 16.1 | Phase 18 | Phase 19.2 (before) | Phase 19.3 (after) |
| --- | ---: | ---: | ---: | ---: |
| Firefox | 397 | 393 | 402 | 396 |
| Chrome | 347 | 341 | 354 | 347 |
| Edge | 355 | 199 | 431 | 351 |

Firefox spends about 270 ms before the script starts, the same for every build and close to an empty page (351 ms). The app's own startup is about 130 ms in Firefox: about 60 ms parsing and running the bundle, and about 70 ms building the panels (the sound list is the largest step, 31 ms). A build without the in-page checks reached its first frame 17 ms sooner, so most of the growth since Phase 18 is parsing test code that has to ship in the one file. Chrome and Edge land in one of two modes about 150 ms apart, so their medians of three are noisy: Edge's 199 for Phase 18 is two fast runs out of three. Starter sounds are made only for thumbnails that are visible, one per frame after the first paint, and worklets load only on the first click: audio is on about 70 ms (Firefox) to 100 ms (Chrome and Edge) after it. Holding the second sound-list render until after the first paint saved under 10 ms in Chrome and was left out.

### Phase 19.2

The Windows verification passed 54 Node tests, 25 exact worklet hashes and 15 song references, one of them new (`phase19-2`). The 14 earlier song references and all worklet hashes are unchanged. Chrome 159, Edge 159 and Firefox each passed 129 of 129 in-page checks. The first full run found four older checks that still expected the 19.1 window, version 4 and Master dB, and Firefox closed before reporting. After those four checks were updated, each browser was run again once.

| Phase 19.2 at 48 kHz | Result |
| --- | ---: |
| Detune +20 ct, left and right | 434.946 and 445.113 Hz |
| Detune −20 ct against +20 ct with the sides swapped | identical |
| Phase offset +90°, −90°, +45°: cycles the right side starts ahead | 0.250, −0.250, 0.125 |
| Groups off: largest change of a held note after the fade | 0 |
| Groups off: key release to silence | 2.0 ms |
| Filter off against the bare generator × voice gain | identical, no filter node |
| Old songs and all 18 earlier presets against the Phase 19.1 page | within 1.2 × 10⁻⁷ per sample, 7 × 10⁻⁹ dB |
| Line snap at 64 and 32 pixels per step, 1/16 note dragged back by half | 0.5 and 1 step |
| Alt drag of a note's right edge | 0.37 steps, rendered 2,220 of 2,220 frames |
| Master typed 50% against −6 dB | 0.000 dB apart |
| Starter song against the Phase 19.1 page | peak equal, RMS within 10⁻⁷ dB |

### Phase 19.1

The Windows verification passed 52 Node tests, 25 exact worklet hashes and 14 song references. Chrome 159, Edge 159 and Firefox each passed 123 of 123 in-page checks. Firefox needed a second run: headless Firefox sends no blur event, which one new check relied on. The app code did not change between the runs. The 13 earlier song references and 18 earlier worklet hashes are unchanged.

| Raw Triple Osc at 48 kHz, Chrome | Result |
| --- | ---: |
| Largest error against the formula: Sine, Triangle, Square, Saw, Rounded saw | under 3 × 10⁻⁸ |
| Saw alias level at 5,982 Hz, HQ Off and On | −6.3 and −124.5 dBc |
| Pitch error at A2, E5 and A7 | under 0.01 cents |
| Fade at note start and end | 96 frames, 2 ms |
| Largest step of a held level in a fade | 1/96 of full scale |
| Live against offline | up to 2.5 × 10⁻⁷ |
| Spread of three equal rows at 33.3%, and at exactly 33% | 0.013 and 0.130 dB |
| Change of the total as levels move | under 0.001 dB |
| Converted songs against the Phase 19 page, peak and RMS | under 0.00001 dB |
| 16 held voices, offline: Default with HQ Off and On | 19% and 6% of one core |
| 16 held voices, offline: Detuned rave lead with HQ Off and On | 23% and 16% of one core |

The generator uses only arithmetic that rounds the same way everywhere, so one hash holds in Node and all three browsers. Most of its cost is the browser's fixed price per worklet node, not the waveforms. The 16-insert song without Triple Osc rendered 1.0% slower than Phase 19 by median of three alternating runs, which is within the noise of that test.

### Phase 19

The Windows verification passed 48 Node tests, 18 exact worklet hashes and 13 song references. Chrome 159, Edge 159 and Firefox each passed 115 of 115 in-page checks in one run. The 12 earlier song references and every worklet hash are unchanged.

| Drum pads and Custom shape at 48 kHz, Chrome | Result |
| --- | ---: |
| Drop 20–40 ms after a hit in the CUT group | 101 dB |
| Overlap left when a pad cuts itself, after 20 ms | −92 dB |
| 500 Hz test tone at +12 and −12 semitones | 1000.0 and 250.0 Hz |
| Largest volume or pan error against the stated law | under 0.001 dB |
| Repeated layers in 100 hits, Random and Random without repeat | 28 and 0 |
| Pad through its own insert against the channel route | 0 difference |
| Live against offline, pads and Custom shape | 0 difference |
| Custom shape pitch error at A3, E5 and A6 | under 0.0001 cents |
| Custom shape alias level at 5,982 Hz: Pulse 25%, Soft saw, loaded ramp | −123.5, −125.5, −124.4 dBc |
| Saw alias level in the same test | −124.5 dBc |

The alias limit is the one already used for Saw: at most 3 dB above its reference. Two renders of the same song differ in the last float digit, because browsers add parallel inputs in no fixed order. This is also true of Phase 18 and earlier songs. The reload check therefore compares an exact hash of each pad alone, and the full mix with a limit of 1 × 10⁻⁵. The measured mix difference was 2.4 × 10⁻⁷. The 16-insert song without pads rendered 2.5% slower than Phase 18 by median of three alternating runs, which is within the noise of that test.

### Phase 18

The Windows verification passed 43 Node tests, 18 exact worklet hashes and 12 song references. Chrome 159, Edge 159 and Firefox each passed 101 of 101 in-page checks. One earlier full run failed a single check in all three browsers, because its updated assertion waited for a level reading in a silent project. Among the earlier references only the worklet entry `clankerstudio-gate half` changed. Its input never closed the Gate before.

| Reverb and Limiter at 48 kHz | Result |
| --- | ---: |
| High-cut at 2 kHz, change in an 8 kHz tail | −20.6 dB |
| High-cut at 2 kHz, change in a 500 Hz tail | −0.02 dB |
| Echo density at 0, 25, 50, 75 and 100% Diffusion | 0.03, 0.22, 0.28, 0.64 and 0.94 |
| Limiter reduction meter against measured reduction | 10.06 and 10.13 dB |

Echo density is the share of samples 100 to 200 ms after an impulse that lie outside one standard deviation, divided by 0.3173. Gaussian noise gives 1.

**Finisher RMS rise in dB** by Amount, on the starter pattern without its limiter, peaking at −3 dBFS, in Chrome:

| Mode | 10% | 20% | 30% | 40% | 50% | 60% | 70% | 80% | 90% | 100% | Sample peak | 4× peak |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A | 0.62 | 1.25 | 1.88 | 2.39 | 2.80 | 3.08 | 3.38 | 3.70 | 4.04 | 4.39 | −0.50 | −0.24 |
| B | 0.82 | 1.65 | 2.45 | 3.11 | 3.68 | 4.26 | 4.84 | 5.44 | 6.06 | 6.70 | −0.50 | −0.32 |
| C | 1.16 | 2.32 | 3.09 | 3.68 | 4.36 | 5.14 | 5.94 | 6.69 | 7.43 | 8.17 | −0.50 | −0.11 |
| D | 0.61 | 1.21 | 1.82 | 2.31 | 2.65 | 2.89 | 3.18 | 3.50 | 3.85 | 4.22 | −0.50 | −0.21 |

Peaks are in dBFS at 100%. Firefox renders the drums with other noise and reached a 4× peak of +0.55 dBFS in mode D. At 0% the output equals the delayed input sample for sample. An impulse arrives after 207 frames, as reported. Live and offline samples are identical. One Finisher takes about 56 µs per 128-frame block, 2% of the time available.

### Phase 17

The Windows verification passed 42 Node tests, 14 exact worklet hashes and 10 song references. Chrome 159, Edge 159 and Firefox each passed 95 of 95 in-page checks in two consecutive fresh sessions. The eight worklet hashes and eight song references from Phase 16.1 are unchanged. An earlier run with all three browsers at the same time failed the Phase 16 scheduler-lateness check for Triple Osc once in Firefox. Run the browsers one after another.

| Check at 48 kHz | Result |
| --- | ---: |
| Studio EQ, worst error against design at the frequency and one octave either side, all types and slopes | 0.16 dB |
| Version 1 Studio EQ song, difference from the Phase 16.1 render | peak 0, RMS below 1 × 10⁻⁹ |
| Studio EQ solo, other bands 12.2 and −17.9 dB before | 0.17 and 0.08 dB after |
| Compressor steady reduction, −10 dB tone, −30 dB threshold, 4:1 | 14.99 dB, design 15 dB |
| Pad under a muted kick insert, −30 dB threshold, 8:1 | 20.8 dB, at least 12 dB required |
| Reduction meter against measured reduction | 0.01 dB apart |
| Compressor without a sidechain against keying from the same signal | identical samples |
| Compressor and Gate, live against offline | identical samples |
| Gate below threshold at 10% and 50% closed level | −20.00 and −6.02 dB |
| Gate above threshold, level error | below 0.001 dB |
| Gate, largest sample step on a 500 Hz tone at 0.5 peak | 0.0327, bound 0.0405 |

The step bound is the steepest slope of the tone plus the steepest slope of the 2 ms opening ramp: `0.5 × (2π × 500 / 48000 + 1.5 / 96)`.

**Cost to songs without the new effects**, Phase 16.1 against Phase 17 in alternating Chrome runs of the 16-insert project. Offline render time of a four-second song rose 1.9% at the median and 4.3% at the slowest, from three runs each. Mean scheduler lateness over 70 windows each was 3.09 and 3.05 ms. The paired difference was −0.04 ± 0.17 ms (standard error). Single windows range from 1 to 6 ms, so a few runs alone cannot show a 10% change. One Studio EQ takes about 8% more processor time than before, 9.0 against 8.3 µs per 128-frame block.

### Phase 16.1

The Windows verification passed 37 Node tests. Chrome 159 and Edge 159 each passed 410/410 checks, as did Firefox. Each browser completed five consecutive clean 82-test sessions. Triple Osc and FM Duo each gave zero maximum sample difference across both the repeated offline and live comparisons at 48 kHz. The capture tap waits for its first render quantum and then reserves both device latencies, two blocks and 150 ms of lead time. It selects a sample frame that converts exactly to seconds and back, avoiding a fractional onset error reproduced on Chrome.

The original eight song references passed with a maximum absolute peak difference of 1.20 × 10⁻⁷ or less and an RMS difference below 2.10 × 10⁻⁹. All eight worklet hashes matched exactly. Worst scheduler lateness across all sessions at 8 / 32 voices was 28.7 / 13.8 ms for Triple Osc, 49.5 / 64.3 ms for FM Duo and 81 / 26.2 ms for Advanced Synth, rounded to the nearest tenth. See [the recorded runs](test/perf-baseline.json) for the individual measurements.

Run `npm run test:browser -- --repeat=5` for five fresh sessions per installed browser. The summary counts clean runs and individual check passes, names any test that failed and exits unsuccessfully even if later runs pass. A repeated identical failure stops the run. Use `npm run test:all -- --record --repeat=5` to include Node, golden comparisons, isolated timing and the full timing record. Only Triple Osc and FM Duo have the 100 ms voice benchmark limit. Advanced Synth is a reference.

Use `--browser=chrome --phase=16.1` for setup and spectral checks. The following paired measurements use Chrome 159 at 48 kHz. Each timing is total synchronous voice setup in milliseconds for a chord, excluding rendering and teardown. After four warm-up chords, the benchmark takes the median of five groups of at least 16 voices, normalizing each group to the chord size. The cold column is the first single note in a fresh context. Small timing changes can reflect browser load.

| Patch | Cold 1 before → after | Warm 1 | Warm 8 | Warm 32 |
| --- | ---: | ---: | ---: | ---: |
| Breathy flute | 4.3 → 3.5 | 1.650 → 0.188 | 13.0 → 1.5 | 48.8 → 6.5 |
| Slow velvet pad | 4.5 → 7.4 | 2.038 → 0.206 | 19.35 → 1.55 | 69.5 → 6.7 |
| FM Duo Default | 1.7 → 2.9 | 0.106 → 0.169 | 1.15 → 1.35 | 4.2 → 5.1 |

| 5982.421875 Hz residual | Before, dBc | After, dBc |
| --- | ---: | ---: |
| Saw | −124.49 | −124.49 |
| Rounded saw | −127.49 | −127.49 |
| Square | −125.79 | −125.79 |

The Phase 16 measurement method below also applies here. The reference song uses the v1 noise sequence and phase distribution. Its reference values and comparison tolerances remain unchanged.

### Phase 16

The scheduler check uses two channels per instrument, dividing 8 or 32 simultaneous voices equally. At 120 BPM each channel plays four repeated chords over about two seconds. Triple Osc and FM Duo start on Default. Advanced Synth uses Glass Pluck with polyphony set to 16 per channel. The test includes ticker startup. It measures scheduling delays, not output latency or the maximum sustainable chord size. The high-note check measures energy outside the allowed harmonic bins relative to the fundamental. This conservative alias bound includes numerical and interpolation noise.

The final Windows run passed 35/35 Node checks, 80/80 in Chrome 159.0.8154.110, 80/80 in Edge 159.0.4402.72 and 80/80 in Firefox 162.0.1. All eight worklet hashes matched. All eight song renders passed the original frame, peak and RMS criteria. Earlier reference values stayed intact. The final maximum absolute differences were 5.96 × 10⁻⁸ peak and 1.79 × 10⁻⁹ RMS.

Each new instrument and Triple Osc noise gave identical repeated offline samples. Final live versus offline maximum absolute error was zero on all three browsers at 48 kHz, measured before the mixer with 0.0001 tolerance. These numbers cover the tested patches, not arbitrary input or device configurations.

| Browser | Saw | Rounded saw | Square |
| --- | ---: | ---: | ---: |
| Chrome and Edge | −124.5 dBc | −127.5 dBc | −125.8 dBc |
| Firefox | −124.6 dBc | −127.9 dBc | −126.0 dBc |

The coherent tone was 5982.421875 Hz. These bounds are relative to the fundamental at that pitch. High modulation indices in FM Duo and audio-rate AM can produce additional sidebands.

**Worst scheduler lateness in ms** across development and full runs, including earlier failed suites. Each pair is 8 voices / 32 voices.

| Browser | Triple Osc | FM Duo | Advanced Synth |
| --- | ---: | ---: | ---: |
| Chrome | 40.5 / 62.3 | 14.7 / 16.7 | 43.9 / 16.3 |
| Edge | 13.8 / 63.9 | 55.7 / 11.2 | 13.3 / 23.7 |
| Firefox | 37 / 5 | 6 / 9 | 11 / 61 |

The highest delay was 63.9 ms against a minimum 100 ms lookahead. This is a short scheduler check, not a guarantee of glitch-free audio. The final run alone peaked at 55.7 ms.

**Retries.** Firefox initially timed out in both instrument capture tests and failed the seeded noise / spectral test. Filling the timing and noise buffers before assigning them to sources fixed those failures. Chrome passed initially but later showed a Triple Osc attack difference of 0.000597. The capture harness now gives both graphs pre-roll and the same mid-block onset. All samples from note-on are compared. The test tolerance was unchanged.

### Phase 15

Phase 15 passed 32 of 32 Node tests on Node 24.24.0 and 71 of 71 in-page checks in each of Chrome 159.0.8154.110, Edge 159.0.4402.72 and Firefox 162.0.1 on Windows. All used fresh profiles on loopback HTTP. The −1 dB threshold, −6 dB ceiling burst with Auto makeup Off measured 0.3125% of steady samples within 0.000001 of the cap in each browser (limit 1%).

All eight worklet hashes matched. The seven Chrome song renders matched the reference frame counts. Maximum absolute differences were 5.96 × 10⁻⁸ peak and 2.02 × 10⁻⁹ RMS, within 0.000002 and 0.0000001 respectively. No project needed an exception for the limiter. The table below records Phase 13’s processor measurements.

| Measurement | Result in all three browsers |
|---|---|
| Studio EQ, 1 kHz bell at +9 dB | +9.00 dB |
| Limiter, +12 dBFS sine and noise bursts, −2 dBFS ceiling | −2.0000009 dBFS sample peak at 0, 4 and 10 ms. Delays measured 0, 192 and 480 frames. |
| Hall, 1.2 s decay, damping 20 kHz, zero modulation and pre-delay | 1.102 s estimated RT60 from ten RMS windows |
| Shaper, driven hard curve, 853/4096 of sample rate | Folded third harmonic fell 35.44 dB relative to the fundamental with 2× enabled |
| 50% wet limiter, 4 ms lookahead | First notch depth fell from 144.49 dB to effectively 0 dB |
| 50% wet shaper, 2× mode | First notch depth fell from 60.35 dB to 0.01 dB |
| Limiter below threshold, default settings | Off gave 0 dB gain. On gave +5 dB |
| Hall size sweep and hold jump with decay changes | Maximum adjacent sample change 0.00652, below 0.025 full scale |
| Studio EQ coefficient builds | Seven at startup, zero repeats while static, one after changing one band |
| Pattern playback while editing and switching layouts | Longest near-silent interval 1 sample (0.021 ms), below 2 ms |

The notch test renders a 0.125 impulse twice through the same insert, first with the direct dry route from v6 and then with the aligned route. It scans ±10% around the first expected cancellation frequency relative to DC. Limiter threshold and ceiling are both −1 dB. Shaper uses Hard, unity drive and output, and 20 kHz tone. The Hall test drives a 220 Hz sine of peak 0.2, sweeps Size from 50% to 200%, jumps to 60% and checks both channels. The layout test captures the left master channel during a held sine and counts consecutive samples below 0.00001 in absolute value. These measurements cover the selected signals and settings.

**Scheduler timing.** The 400-clip project routes eight instrument buses through eight more inserts. Phases 12 and 13 use four copies of each studio processor with all EQ bands active. The unmodified Phase 11 Chrome baseline uses the same routing without the processors. After one second of warm-up, each of five 1.5-second windows records the worst scheduler tick lateness. These values measure main-thread timing, separate from audio latency.

| Run | Median of window peaks | Worst tick |
|---|---:|---:|
| Chrome Phase 11 isolated baseline | 3.6 ms | 9.0 ms |
| Chrome Phase 12 isolated, before rack optimization | 3.5 ms | 12.6 ms |
| Chrome Phase 12 isolated, final rack optimization | 2.8 ms | 6.0 ms |
| Chrome Phase 12 full suite | 2.5 ms | 26.5 ms |
| Edge Phase 12 full suite | 5.1 ms | 21.5 ms |
| Firefox Phase 12 full suite | 5.0 ms | 7.0 ms |
| Chrome Phase 13 isolated | 1.8 ms | 3.3 ms |
| Chrome Phase 13 full suite | 3.4 ms | 7.1 ms |
| Edge Phase 13 full suite | 4.0 ms | 13.6 ms |
| Firefox Phase 13 full suite | 5.0 ms | 5.0 ms |
| Chrome Phase 14 isolated | 3.7 ms | 4.5 ms |
| Chrome Phase 14 full suite | 2.9 ms | 5.2 ms |
| Edge Phase 14 isolated | 2.7 ms | 3.0 ms |
| Edge Phase 14 full suite | 3.2 ms | 4.5 ms |
| Firefox Phase 14 isolated | 4.0 ms | 6.0 ms |
| Firefox Phase 14 full suite | 4.0 ms | 5.0 ms |

The worst isolated tick fell from 6.0 ms in Phase 12 to 3.3 ms in Phase 13. Full-suite runs had longer spikes. The figures measure scheduler lateness against a 25 ms tick. They do not measure display frame duration. The test checks the 100 ms minimum audio lookahead. Results vary with machine load. See [the raw timing windows](test/perf-baseline.json) for Phase 14.

### Phase 7, before and after

Chrome 159.0.8154.110, Windows, headless. Each run played 400 sequential 16-step clips spread across 16 tracks, rotating through the three starter patterns. Each burst applied 50 changes in a single turn. The values below are medians of seven bursts after one warm-up, in milliseconds of measured call time plus deferred scheduling work. Idle waits between frames are excluded.

| Burst | Phase 6 | Phase 7 | Score builds per burst |
|---|---:|---:|---:|
| Change channel tone 50 times | 79.0 ms | 0.6 ms | 50 → 0 |
| Move a Piano Roll note 50 times | 99.6 ms | 4.2 ms | 50 → 1 |

These are machine-specific edit measurements. Audio-device latency is separate. The offline comparison used a different 400-clip arrangement with 16 simultaneous tracks, 25 groups of eight steps, a delay and a ten-second output. Maximum absolute sample difference between the windowed and continuous versions was below 0.000001 on these runs.
