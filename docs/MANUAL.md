# Clankbox 2.0

Open `Clankbox.html` to make music. A build writes the same page as `index.html`. **Help** or **?** shows the basics, and [GUIDE.md](GUIDE.md) is the long guide. To take a song with your own sounds to another computer, use **Save to file → Song with sounds**.

For development, see [Source layout and build](#source-layout-and-build). What changed in each build is in [CHANGELOG.md](../CHANGELOG.md).

## Contents

1. [Clankbox](#s1)
2. [Quick start](#s2)
3. [Interface tour](#s3)
4. [Patterns and time](#s4)
5. [Automation clips](#s5)
6. [Mixer and effects](#s6)
7. [Samples and backups](#s7)
8. [Audio clips and tempo](#s8)
9. [Projects and files](#s9)
10. [Undo and redo](#s10)
11. [Export](#s11)
12. [Controls](#s12)
13. [Keyboard shortcuts](#s13)
14. [Architecture](#s14)
15. [Adding instruments and effects](#s15)
16. [Tests and measurements](#s16)
17. [Limits and troubleshooting](#s17)

<a id="s1"></a>
## 1. Clankbox

A desktop browser DAW for writing beats, playing instruments, arranging patterns and recordings, mixing and rendering stereo audio. One HTML file contains the UI, instruments and effects. Music stays in the browser unless you export it. There is no plug-in hosting, cloud synchronization or background audio guarantee. Large arrangements depend on available memory and audio-thread capacity.

<a id="s2"></a>
## 2. Quick start

1. Open `Clankbox.html` directly, or serve the directory with `python -m http.server 8000` and visit [localhost](http://localhost:8000/Clankbox.html). No package installation or build is needed to use the app.
2. Click **Click to start audio**. Start with your monitoring level low. The first time, **Night Stocker** opens in Song mode. Press **Space** to play it. Press **Enter** to rewind. Someone who comes back sees **Continue** with the name of the song they worked on last, saved or not, and **Start with the example** below it. **Recover last session** is there too when it would bring back something else, and says what and from when.
   To start from silence, choose **New Project → Blank Project**, then click step 1 in the kick row. **New Project → Starter Demo** restores a fresh Night Shift. Use **Open Project** for a browser save, a song file or one of the two example songs.
3. Press **F5** to open Timeline. Select **Song** for the arrangement or **Pattern** for the current pattern. **F6** shows the Beat Grid. A song opens in Song when its Timeline has clips and in Pattern when it has none, and a new blank song opens in Pattern. A Timeline with only automation counts as empty. **Recover last session** keeps what was chosen. Opening a panel or picking a pattern never changes this choice. Clicking the Timeline ruler does: it plays the song from there. If the Timeline is empty in Song mode, the app says so and offers **Switch to Pattern**.
4. Click the project name in the header, name the song and use **Save in browser**. Press **Ctrl+S** or **Cmd+S** for subsequent browser saves. **Save as new** creates another entry. Use **Save to file** for a file you can keep or send.
5. Save the songs you care about as files before clearing browser data, moving computers or changing how you launch the app. A library backup keeps all your sounds, also those no song uses.

### Make a sound from nothing

1. Enable audio and choose **New Project → Blank Project**. Open the Beat Grid with F6.
2. Choose **Add Channel → Triple Osc**. This previews a saw in two clicks from the blank Beat Grid. Start with your monitor volume low.
3. Pick a preset with the arrows or the list at the top. Try **Soft plucked fifth**. Use A–K to play the sound.
4. Click **Piano roll**. Draw three notes at different pitches and press **Space** in Pattern mode. Drag a right edge to change length. Use **Loop this pattern** while editing.

**Keep one launch address.** File URLs can have browser-specific storage rules. A different browser, profile, file path, scheme, host or port may show a different library. In particular, `localhost` and `127.0.0.1` are distinct hosts.

Without AudioWorklet, the studio processors pass dry audio and retain their settings, Triple Osc uses a substitute sound path, and Hexa Synth, Wave Synth, Acid Bass, Plucked Strings and Grain Cloud are silent. The Master badge, the Mixer and the Export panel list them. Use localhost and check **Browser → … → Plugins**. In this fallback mode, the mixer uses gain crossfades and a waveshaper for bit-depth reduction. The crusher's sample-hold control is hidden. If the live graph uses worklets but they fail to initialize offline, export reports the failure. Without `crypto.subtle`, the built-in JavaScript SHA-256 routine hashes the original bytes. Tests compared that routine against known output. A browser with Web Crypto entirely disabled was not tested.

<a id="s3"></a>
## 3. Interface tour

| Panel | First things to try |
|---|---|
| Browser · F8 | Open **… → Plugins** for the read-only list of plugin IDs, versions, kinds and availability. Preview drum sounds, **Drum kits** and **Synth sounds**, import audio, search and star samples. Drag a sample onto the Beat Grid, an existing sampler or a Timeline lane. |
| Beat Grid · F6 | Click or paint steps. Right-drag to erase. A box with bars instead of buttons means that the channel uses notes here: click it to open the Piano Roll. Use the graph for velocity, semitones and probability. Double-click an instrument name for settings. |
| Piano Roll · F7 | Draw, Paint, resize or move notes. Drag with the middle mouse button, or with the tool **Hand** (V), to move the view. Double-click a note to edit it. Select a root, scale or chord. Change the lower lane between velocity and pan. Quantize, transpose or humanize a selection. **Song** at the top shows the channel in the whole song. |
| Timeline · F5 | With **Paint**, click empty space to place the chosen pattern, drag empty space to move the view, and Ctrl-drag to paint a row. The middle mouse button moves the view with every tool, and so does **Hand** (V). The view fits when a song opens and with **Fit**, and no edit changes it. Drag a clip to move it and its right edge to change its span, or use Split. Click or drag anywhere on the ruler to seek. Shift-drag at least a beat to define a loop region. Double-click a track name for its name, color and audio output. |
| Mixer · F9 | Select a strip, route its output, adjust sends and load effects. Drag a populated slot to change effect order. |
| Master | Watch the scope, spectrum, peak holds and clip indicator. Adjust the master level and pitch. The level is also a knob in the top bar. Master pitch affects instrument pitches, while Timeline audio uses its own speed. |
| Keys · F4 | Select the receiving channel and velocity. Enable MIDI and choose a device. Arm recording with R, optionally enable a one-bar count-in and quantization, then play. |

### On a phone

When the first pointer is a finger and one side of the screen is under 600 pixels, Clankbox shows a screen of its own, on the same song with the same engine. Upright it is a player. Sideways, or after **Turn it for me**, it has three pages: **Drums**, **Melody** and **Song**. On the first two the part on the screen repeats, on the third the whole song plays. The coloured field moves settings that the sound has anyway, such as tone and drive, and a box that plays more than once holds short notes. So a song from a phone needs nothing new in the file. Songs save themselves in the browser one and a half seconds after a change. A bar with more than 20 steps is cut into equal pages, 1a and 1b, and very short bars share one. A song that is only looked at stays as it was, down to the part that was open. **My songs** lists what is saved in this browser, to open or to delete. A song from a link is saved after the first change to it. It does not add sounds or edit effects and automation. Everything it leaves out stays in the song. Tablets get the full studio. [The guide](GUIDE.md#on-a-phone) has the steps. **Echo** puts a Delay on a free insert that belongs to this sound alone and leads into the one it had before, so everything else sounds the same. The insert gets louder by as much as the Delay takes from the sound itself. At zero, the insert is free again. A song that saves itself for the first time never takes the name of another one.

### How do I hear an effect?

Choose **Layout → Left / right**, pick **Beat Grid** and **Mixer**, then apply. Press Play and click **FX** on a sounding channel. If it goes straight to Master, choose **Route to a free insert**. If other channels play on the same insert, a line above the effects names them and offers **Give this one its own track** beside **Use for all of them**. When all inserts are busy, choose a shared output in the Beat Grid. On the highlighted strip, click an empty slot, search for “echoes” and choose Delay. Adjust Mix or bypass the slot to compare. All channels on the same insert share the change, and the Mixer names them.

Use **Layout** for any two of Beat Grid, Piano Roll, Timeline and Mixer, stacked or side by side. Drag the divider or focus it and use arrows. Click a pane to direct shortcuts there. **Layout** also holds the Glow switch and the eight themes, which this browser remembers. In Pattern, **Loop this pattern** in Piano Roll mirrors transport Loop. Edit notes during playback and hear them on the next pass. Opening Timeline during playback leaves the mode alone. Layout stays in this browser when local storage is available. Choose **Single panel** to go back.

The divider ranges from 22% to 78%. At 1040 CSS pixels or narrower, Browser and Master start folded and open over the workspace. Scroll inside a crowded toolbar or panel. If storage is blocked, new sessions start with the Beat Grid alone.

<a id="s4"></a>
## 4. Patterns and time

Tempo is 40–300 integer BPM. A step is a sixteenth note and lasts `15 / BPM` seconds before swing. The numerator can be 1–16, the denominator 2, 4, 8 or 16. A bar spans `numerator × 16 / denominator` steps. Swing ranges from 0 to 100%. It delays the middle of a two-step pair by up to half a step while preserving the pair's duration. Pairs count from the start of the song, also in a loop region.

- **Beat Grid steps** have on/off, velocity, pitch and chance. Each pattern has 8, 16, 32, 64, 128 or 256 stored steps per channel. Shortening asks before dropping active or edited steps past the new end. Expanding creates blank steps. Undo can restore removed steps.
- **Piano Roll notes** store key, fractional start, length, velocity and pan for each channel and pattern. A channel uses steps or notes in a pattern. Only channels of older songs may hold both, and then both play. Shortening a pattern keeps its notes but limits playback to the active span. Snap includes **Line** (the default), quarter, eighth, sixteenth and thirty-second notes, eighth/sixteenth/thirty-second triplets and None.
- **Pattern clips** reference a shared pattern. Editing that pattern changes every occurrence. Extending a clip repeats the pattern. Clone a pattern for an independent variation.

**Piano Roll editing.** The first note is one step long. After that Draw uses the last length drawn or resized. Click an existing note or draw one to preview it even during playback. **Line** snaps to the finest grid line drawn. Bars and beats show when zoomed far out, then steps, then halves, quarters and eighths of a step. Steps have their lines from 11 pixels on, the shorter ones from 24, so zoom in for shorter notes. With Draw, a drag that begins on an empty place and goes clearly up or down moves the view instead. That is decided after 6 pixels and holds until you let go. A press that rests for a moment is a note. The roll opens with the whole pattern in width, as long as a step keeps 11 pixels, and with all its notes and about two octaves in height. A zoom by hand stays for the song while the page is open. Alt bypasses snap for drawing, moving and resizing, including the right edge. Double-click a note to enter its start (steps from zero), length, MIDI key, velocity (0–1) and pan (−1 to 1). Use **Paint** to stamp notes at grid intervals in one drag. With snap off it repeats every step. A press on a selected note moves the whole selection instead, and the notes you painted last are selected. Any other note is painted over. Choose a **Chord** and click once with Draw to stamp the intervals. Choose **Single** to return to individual notes.

Zoom out with **−** or Ctrl-wheel to see at least 16 bars even with a short pattern. The dim grid starts at the current end. Draw there to grow the pattern. The editor rounds the note end up to a bar and takes the smallest supported length that fits, capped at 256 steps. In 4/4 a note at step 36 grows a 16-step pattern to 64. One undo restores the old length and removes the note. If the pattern was shortened before, growing it by drawing, Paste, Repeat or a note edit that reaches further removes the notes hidden past its old end in every channel, and a message says how many. The same undo returns them. Existing Timeline clips keep their placement and span.

**The whole song.** The switch **Pattern | Song** at the top of the Piano Roll shows the chosen channel over the whole Timeline, as it is heard: clips that were moved, split, looped or cut included, muted tracks left out. Other channels are ghosts. Above the notes are the clips, each with the name and colour of its pattern, up to four rows for clips at the same time. A dim one is a clip in which this channel is silent. Steps are outlines, dashed when they have a probability. Song is for looking and listening. A click plays a note, a double-click opens its pattern with that note selected. Drag to move the view, scroll and zoom as in Pattern, and click the ruler to play from there, which switches playing to Song. While the song plays and the play line is in sight, the view turns its page with it. With the keyboard, **←** and **→** go from note to note and **Enter** opens the pattern. The Piano Roll always opens in Pattern.

**Paste and Repeat.** After a copy the caret sits at the exact end of the copied notes, off the grid too, and Paste starts there. Click the ruler first to paste somewhere else, also over existing notes. **Repeat** (Ctrl+B) moves its copies by the length of the phrase, from the first start to the last end, rounded up to a whole step. If that is longer than a beat, it rounds up to a whole beat. So 2.5 steps repeat after 3, and 5 steps after 8 in 4/4. Repeat leaves the copied notes on the clipboard alone. Both grow the pattern as drawing does.

**The arpeggiator.** **Arp** opens its row, and the switch **Arpeggiator** there works for the channel in all patterns. The notes stay as they are written. While they are held they play one after another. **Order** is Up, Down, Up and down, As played, Random or Chord, **Speed** goes from 1/4 to 1/32 with dotted and triplet times, **Octaves** from 1 to 4. **Gate** is how much of its time a note sounds, 5 to 100%, and **Swing** moves every second one later, up to half its time, on top of the swing of the song. The count begins with each chord. Notes that begin up to a quarter of its time late still belong to the chord, and a chord let go that much late does not reach into the next. Two notes on one key are one. Velocity and pan come from the note. Random draws from the place in the song, so it is the same in every export and new in every round. A Layer arpeggiates what it sends to its targets, and their own arpeggiators do not count there. Playback, WAV, stems, MIDI files and the Song view have what it plays. Beat Grid steps are left alone.

Keys held on the keyboard, the screen or a MIDI keyboard are arpeggiated too: on the beat while the song plays, and from the first key on when it does not. Pitch bend and the mod wheel move what sounds. A recording keeps the held notes. **Turn into notes** writes what plays into every pattern of the channel and switches the arpeggiator off, as one undo step.

**Steps in the Piano Roll.** Each enabled step of the open channel is an outline at C5 plus its pitch. A dashed outline has a probability below 100%. The length is how long the step sounds: the gate for a sampler, 0.48 seconds for Triple Osc, FM Duo, Hexa Synth and Wave Synth, one step for Advanced Synth and Held sine, 0.6 of a step for Acid Bass, the whole sound for a pad with its envelope on, and one step for one-shots, which always play to their own end. Steps move from cell to cell and never onto another enabled step. They have no pan and cannot be resized. Select all, Copy, Paste, Repeat, Quantize and Humanize act on notes only.

**Edit → Convert notes to steps** works when every note starts on a step, no two share one, the keys lie between C3 and C7 and nothing is panned. Otherwise a message counts what does not fit. A step has no length of its own, so held instruments ask first: “3 notes will sound longer, 2 shorter.” Both conversions are also in the channel’s right-click menu.

**Edit → Convert steps to notes** converts the selected steps, or all steps of the channel. It keeps key, start, velocity and sounding length at the current tempo and swing. Part of the steps can be converted only where a channel already mixes both. The same happens by itself when you add a note to a channel with steps: draw, paint, stamp, paste or record. The app asks first, and names the count, when a step has a probability below 100%, has a pitch between two keys, would be cut at the pattern end or by a Timeline clip or the loop region, plays layered instruments that hold it for different times, picks a pad layer at random, or already has a note in its place. **Convert anyway** converts them all: a chance step then always plays, a pitch moves to the nearest key, a note takes the longest time of the layered instruments. A preset with a random phase draws a new phase for each converted note, without a question, so its first moment can sound a little different. **Cancel** changes nothing. After a later tempo change a converted note keeps its length in steps, where a step would keep 0.48 seconds. With swing, a clip that starts on an odd step also ends converted notes slightly differently.

**Loop region.** A plain click or drag on either part of the ruler only seeks. With an active region, seeking stays inside it. Shift-drag at least one beat with a snap setting that leaves a beat or more between the markers. Shorter gestures leave the region alone. Use the region buttons to mark selected clips or the song and toggle the stored span. When it controls Song playback, click **Loop region on ×** in the transport to return to the whole song. Loop stays on.
- **Audio clips** reference library recordings. Their starts use song steps. Source offsets and lengths use seconds. See [clip tempo](#s8).

The Timeline has 16 tracks. Overlapping clips sound together. The first audible pattern at the cursor drives Beat Grid display and recording. When you change a step or note in Song mode, or pick a pattern, the Beat Grid and Piano Roll stay on that pattern until you press Play again. The app says so once. Put a pattern under the cursor to record into Song mode. The eight-bar starter arrangement uses three patterns at 122 BPM in 4/4.

<a id="s5"></a>
## 5. Automation clips

Right-click a control with **Right-click to automate** in its tooltip and choose **Create automation clip**. The Timeline opens with one flat bar at the playhead (the Timeline caret in Pattern mode). Switch to Song to hear it. The starting value comes from the control. The first free unmuted track is preferred. If necessary the selected track is used.

Double-click a clip in Draw or Select mode. Click to add a point, drag to move it or right-click to delete it. Choose Timeline snap, 1/16, 1/32 or Free. Hold Shift to bypass snap and move at one-tenth speed. Select the left point of a segment and click **Segment** to switch between **Linear** and **Hold**. Linear travels along the knob scale, so a frequency sweep passes through the geometric midpoint. Hold keeps the left value until the next point. The editor commits one undo entry per changed gesture.

Move, copy, erase or split the clip with the usual Timeline tools. Resizing scales the point times. Track mute and solo affect automation too. **The later start wins** during an overlap on one target. Equal starts prefer the higher clip ID. When the winner ends, any still-active earlier clip resumes at its current position. In gaps, the last value holds until another clip or Stop. Stop restores the project setting. Seeking, looping and region WAV export pick up the value at the starting step. Pattern playback and pattern export ignore these clips. MIDI export contains no automation.

| Target | Available controls |
|---|---|
| Channel | Beat Grid volume and pan, Triple Osc, Advanced Synth and Sampler filter cutoff and resonance, FM Duo Wave. Enable the sampler filter to hear it. |
| Mixer | Strip volume and pan, inserts’ four sends, master level including the header fader |
| Effect | Wet mix and continuous numeric controls on EQ, high-pass, compressor, limiter, filter, delay, drive, chorus, flanger, phaser, width and utility. Delay Time takes effect in Free mode. Reverb exposes damping and pre-delay. Crusher exposes trim, plus bits and hold when AudioWorklet is available. All seven studio processors expose their continuous controls. |

Switches, discrete menus, ducking trigger settings, impulse generation, envelope shapes and other note-start controls have no automation command. **Tempo automation is not included.** The scheduler converts song steps and audio offsets with a single BPM. Use a fixed project tempo for matching playback, seeks and export.

### Macro knobs

Right-click a Beat Grid row and choose **Macro knobs → Add macro**. Name the knob and choose **Map target**. The menu lists channel controls, mixer faders, pans and sends, master level, effect controls and other macros. Choose a destination before adjusting the ranges. Each knob stores a value from 0 to 1 and displays it as a percentage.

**Min %** and **Max %** specify the destination’s knob travel, including its logarithmic scale. A 25% macro with a 20–80% range gives 35% travel or **65% with Invert**. You can combine a rising filter cutoff and a falling send on one knob. There are four knobs per channel and eight mappings per knob. A macro can drive another macro. Each destination accepts **one** incoming macro mapping across the project. The editor rejects cycles, duplicate destinations and controls that cannot be automated, including discrete choices. When you clone a channel, its local mappings follow the copy. External mappings stay on the original channel.

Right-click the macro knob to create an automation clip. Its points expand to the mapped controls, following the same overlap rules as direct automation. Knob settings and mappings are undoable. The destination's own saved value stays intact. Stop returns to the macro’s manual value. Remove a mapping to release that control. A missing destination stays in the table with a warning and passes no control changes until it resolves again.

<a id="s6"></a>
## 6. Mixer and effects

The mixer has a master, 16 inserts and four auxiliary returns. Each strip has six slots. Beat Grid output 0 goes straight to the master. Inserts route to the master or another insert, with routing cycles rejected. An audio clip follows its Timeline track's output. A pattern follows its instruments' rack assignments. A free insert has no channel, audio clip, or other insert feeding it, no effects or sends, a direct output to Master, a nonzero fader and mute off. Search an empty slot by effect name or description. Press Enter for the first result.

- **Insert and return order** is input → slots in order → pan → width and polarity matrix → fader → output gate. Insert sends tap this post-fader output. The returns feed the master.
- **Master order** is input → fader → pan → width and polarity matrix → slots → output gate → analyser and destination.
- The starter project sends drums to Insert 1, bass to 2 and synth to 3. Drums and synth feed the Room return at 8.5% and 19%. A new Blank has the same routes with every send at 0. The Master starts with a Classic limiter in the starter project and with the Limiter, Threshold 0 dB and Ceiling −1 dB, in a new Blank. Neither guarantees a true-peak ceiling.
- Each effect has bypass and 0–100% wet mix. A 100% wet return avoids duplicating the direct sound. Kick ducking responds to scheduled kick hits before mixer mute and solo. The Compressor’s sidechain listens to another insert instead. See [where the sidechain listens](#sidechain).

### Built-in plugins and presets

Use **Browser → … → Plugins** to inspect this build. The list also shows unavailable references in the open project. It cannot load outside code. Use **Add Channel** for instruments and **Add effect** in a mixer slot for effects.

- The drum menu contains Kick, Snare, Clap, Closed Hat, Open Hat, Tom, Perc, 808 Bass, Rimshot, Cowbell, Crash, Ride and Shaker. Double-click a channel to edit decay, tone and drive. 808 Bass adds glide. **Browser → Drum kits** has complete kits (Concrete, Moss) made from these three settings: **+** gives all drum channels of the song the sounds of the kit, and a song without drums gets five. Steps, names, routes and volumes stay. Drum pads and samples are not touched. The same names are in the preset menu of each drum.
- **Sampler** uses a library recording. **Advanced Synth** has three oscillators, a filter, envelopes, modulation and 20 factory patches, which **Browser → Synth sounds** lists by bass, chords and lead. **Layer / Empty** plays the selected child instruments. **Sine chime** is a one-shot bell with Ring, while **Held sine** follows note duration and offers Release.
- **Add Channel** and the empty Mixer slot picker search names and descriptions. Essentials includes Drum pads, Triple Osc, FM Duo, Parametric EQ, Compressor, Gate, Finisher, Limiter, Reverb and Overdrive. Advanced includes Advanced Synth, Layer, Studio EQ, Soft clipper / shaper and Bitcrusher. Legacy keeps Classic compressor, Kick ducking, Classic limiter and Room reverb available.
- Use the arrows around the preset name or open its list. Patches wrap at either end. Instruments preview the new sound. Effect presets preview through a routed channel when one is available. Layer has eight level and pan choices that keep the instrument selection intact. Instrument presets include short and long sounds, and effects have at least three starting points.
- In a parameterized instrument editor or an effect’s detail panel, type a name and click **Save preset**. Choose a starred entry to recall it. Names are unique per plugin. The synth retains its factory patch picker. Other editors offer **Default**. Loading a changed preset is undoable.
- A preset holds plugin parameters. Mixer routing, slot mix, bypass, Beat Grid gain and pan stay in the project. Sampler presets keep playback settings and leave the source and trim region with the channel. A change of reverse direction mirrors the markers. Layer has no parameter preset controls.
- The browser stores presets in IndexedDB. Older synth patches are read and upgraded on writable storage. Unsupported or invalid entries are skipped with a warning. Neither the project file nor a library bank transfers the preset collection. The project does retain the currently applied settings.

### What a plugin file can reach

**Open instrument** and **Open effect** play free plugins that somebody else made, and only you can open such a file, never a song or a link. A plugin runs in a closed box: it gets the notes, the sound you send through it, the tempo of the song and a memory of its own. It can't read your files, can't see your other songs or the page, and has no way to the internet. What it can do is sound bad, get very loud, use a lot of computing power or stop answering. Clankbox ends one that doesn't answer within ten seconds and opens the song without a plugin that froze the sound, but still, only open files from people you trust.

### Drum pads

**Add Channel → Essentials → Drum pads** (`drumPads`) opens a panel that floats beside the studio, so the Browser and Play stay in reach. Drag its header to move it. Adding it never writes notes. **Starter beat** in the panel writes a beat into the current pattern while the pads have none there.

- **Pads.** Bank A plays C4–D♯5 and Bank B E5–G6. Pad 1 is at the bottom left. Click plays and selects, right-click only plays. Pads can be recorded like keys. Drum pads use notes, so the Beat Grid shows a note box. Steps in older songs play C5, which is pad A13 by default.
- **Sounds.** Drop one sound on an empty pad to load it. On a filled pad, the upper half replaces the sound and the lower half adds a layer. Several files dropped together become velocity layers. Replacing resets the pad's sound settings and keeps Play key, Cut, By, Output, Mute and Solo. Sounds use the library, its hashes and its credits like any other sample.
- **Volume** is a linear gain (0–125%, shown in dB) times the note's velocity. **Pan** uses constant power for mono sounds, which puts the center 3 dB below full left or right. Stereo sounds stay at full level in the center. **Pitch** is ±12 semitones and changes the length too.
- **Solo** silences every pad that is not soloed. A muted pad stays silent even when soloed.
- **Choke group.** A hit on a pad with **Cut** 1 stops the sounding pads with **By** 1. The same number in both makes a pad cut itself. 0 is off. Groups go to 16.
- **Output** sends a pad to its own mixer insert. The channel's volume, pan, mute and automation still apply.
- **Advanced** holds up to 16 layers per pad, each with Volume, Pan, Tune, Reverse and a velocity range (**From**, **To**). A velocity outside every range is silent. **Spread even** divides the range equally. **Random layers** (Cycle, Random, Random without repeat) picks one layer per hit and ignores the ranges. Its choices are seeded, so an export repeats them.
- **Volume envelope** is off by default and the whole sound plays. When on, it follows the note length. Hits without a length play to the end.
- **Kits.** Use the arrows or list. The nine factory kits tune and balance the generated starter sounds and leave Bank B empty. **Save kit** stores all pads in this browser. It does not copy the sounds, so keep those in the library.
- A pad whose sound is missing shows ⚠ and the sound's name. Other pads keep playing.

### Triple Osc

**Add Channel → Essentials → Triple Osc** (`tripleOsc`, v5) shows the controls of the instrument it copies and nothing else. Default is a plain raw saw on row 1. For a raw lead try **Detuned rave lead**. For a wide pad choose **Slow velvet pad**.

- Each of the three oscillators has seven **Shape** buttons (Sine, Triangle, Square, Saw, Rounded saw, Noise or Custom), an **Invert** toggle, **Phase offset** and **Detune** (sliders with their middle in the centre), **Coarse** (±24 st), **Fine** (±1 st) and **Pan**. Oscillators 2 and 3 also have **Mix level**. A bar shows the three shares of the mix. Below are **AM from osc 3** and **Phase randomness**. The header holds the preset arrows, picker, Save preset and **Channel settings**.
- **Detune** runs from −50 to +50 cents. Positive tunes the left copy down and the right copy up, negative the reverse. **Phase offset** runs from −180° to +180°. Positive starts the right side that far further into its cycle than the left, and negative does the same to the left side. The middle is off for both. Double-click returns to the middle. The ranges are not documented by the original, so they are our choice.
- **Mix level** on oscillators 2 and 3 sets their share of the mix, and oscillator 1 gets the rest. Oscillator 3 has the share m3, oscillator 2 has (1 − m3) × m2 and oscillator 1 has (1 − m3) × (1 − m2). For three equal shares set oscillator 2 to 50% and oscillator 3 to 33.3%.
- The sound comes from plain formulas of each shape, with no band-limiting, smoothing or filter. High notes alias on purpose. The first and last 2 ms of a note are faded. Older songs, from before build 19.1, keep the band-limited engine through a saved value that the window does not show.
- **Custom** offers ten built-in shapes and **Load a sound…**. The whole sound becomes one cycle, so short and steady sounds work best. Its average is removed, it is resampled to 1,024 points, normalized to full scale and rebuilt from up to 511 harmonics. The cycle is stored in the project as 16-bit data: 2,048 bytes, or about 2.7 KB of text per row. It has no link to the library.
- **AM from osc 3** sends oscillator 3 to the volume of 1 and 2, which then share the whole mix. Oscillator 3 stops sounding separately. Its Mix level sets modulation depth and its Pan distributes the modulation across the stereo field. **Phase randomness** (0–100%) adds a seeded fraction of a cycle per note and row.
- **Channel settings** opens in the same window. **Volume envelope** has a switch, Attack, Hold, Decay, Sustain and Release, and a graph with draggable points. **Pitch envelope** has an Amount (±48 st) and its own stages. **Filter** has a switch, Cutoff (20 Hz–20 kHz) and Resonance (0.1–22 dB) with a draggable curve. **Cutoff envelope** has an Amount (100% opens the filter by five octaves) and its own stages. **Mono** plays one note at a time and **Slide** glides from the last note.
- With **Volume envelope** off, notes start and stop at once apart from the 2 ms fade, and the pitch envelope rests. With **Filter** off there is no filter in the path, and the cutoff envelope rests. Their controls are dimmed. New channels start with both off. Every older channel and preset opens with both on and sounds the same.
- In those older songs, Rounded saw uses band-limited harmonics with amplitudes proportional to `1/n^1.5` and Phase offset rotates each harmonic by its harmonic number times the starting angle. That engine uses a fixed spectrum per shape and phase, with up to 2,047 harmonics, and rounds random phase to 16 positions. A note seed chooses one of four two-second noise loops per context and a starting frame. Channels saved by plugin version 1 keep their original pitch-specific tables and seeded waveforms. Tuning and phase do not pitch the noise.

### Hexa Synth

**Add Channel → Synths → Hexa Synth** (`hexa`, v1). Try **String ensemble**, **Slow bowed strings** or **Bright section strings**, then move **Mod X** (filter) and **Mod Y** (vibrato) on Main.

- **Main** — Volume, LFO (the centre turns every LFO off), Pitch (±2 octaves), offsets for every volume and filter envelope, Unison (Voices off to 9, Pan, Volume, Detune, Sub, Phase, Variation, Merge voices), switches (Random, Mono key, Global pitch, Center, Gibbs off, Glide with Glide time, Soften), the Mod X/Mod Y pad with Smooth, and the patch name, author and comments.
- **Op 1 to Op 6** — a harmonics editor (128 harmonics; drag the upper part for level, the lower for phase; right-drag draws a line; Ctrl+click locks one; Lock and Commands menus for copy, paste modes, convert to sines, smoothing and phase tools), Morph, Tension, Skew, Fold, Darken, Noise, Half, Even, Absolute, Ratio, Offset, Start phase, Global, Band limit, Center, Declick, Volume and Pitch range. Below, the Pan, Volume, Pitch and Phase articulations, each with Envelope, LFO, Key, Velocity, Mod X, Mod Y, Random and Unison.
- **Connections** — FM or RM **From** the operator of a column **Into** the operator of a row (negative inverts; self-modulation allowed), the Filter 1 row for the sends and the Pan, FX and Out columns. Nothing sounds without Out or FX. A knob at zero shows its number when you point at it.
- **Filter 1** — Type, bandwidth (OFF, x1, x2, x3), Cutoff, Resonance, Cutoff env., Res. env., Filter levels (Low, Band, High), a response graph and the Cutoff and Resonance articulations.
- **FX** — chorus Layers (off to 8), Depth, Speed, Delay, Spread, Cross (±128) and Volume.
- Automatable: Volume, Mod X, Mod Y, Cutoff, Resonance and the Volume of each operator. Every readout opens a text box when clicked, and every change can be undone.

### Wave Synth

**Add Channel → Synths → Wave Synth** (`wave`, v1). Try **Warehouse Growl**, **Glass Cutter** or **Slow Morning**. A wave table is a row of up to 32 cycles, and **Position** moves through them.

- **Oscillator A and B** — a table (Basics, Pulse, Bright to dark, Vowels, Throat, Growl, Fold, Sync, Glass, Organ, Comb, Hollow, Broken, Steps, or your own), Position, Level, Pan, Pitch (±36 st), Fine (±100 ct), Voices (1 to 9) with Detune (up to ±60 ct at 100%) and Spread, and Random, the part of a cycle within which a note begins. Drag across the picture to move through the table. **To** sends it through Filter 1, Filter 2, Both, or No filter.
- **Load table** — a WAV with 8, 16, 24, 32 or 64 bit. A file of up to 4,096 samples is one cycle. A longer one holds cycles of 2,048 samples in a row, or of the length that the file itself names. From more than 32 cycles, 32 are taken evenly. The left side of a stereo file counts. The table is kept inside the song, up to 87 KB for each oscillator, so a song with one may not fit into a long link.
- **Sub, Noise, Voice** — a sine up to three octaves below the note, stereo noise with a tone control, Volume, Glide, Velocity and **Mono**.
- **Filter 1 and 2** — Low 12, Low 24, Band, High 12 and Notch, with Cutoff, Resonance, Drive and Key tracking. Drag the curve: across for Cutoff, up for Resonance. **Order** puts them in a row or side by side.
- **Drag onto a knob** — Envelope 1 (the volume), 2 and 3, LFO 1 to 3, Velocity, Key and Random. A connection has an Amount from −100% to 100%. LFOs, Key and Random move a knob to both sides, the others to one. 100% is the whole way of a knob, 8 octaves of a cutoff, 24 semitones of Pitch, 100 cents of Fine, and for Pan the way from the middle to one side. A patch has up to 24 connections. The two lists and **Connect** do the same from the keyboard.
- **LFOs** — up to 32 points. Drag a point, or the line between two to bend it. Double-click adds or removes a point, and Shift leaves the grid. With the focus on the picture, Left and Right choose a point, Up and Down move it, Shift moves it in time, Insert adds and Delete removes. **In time** follows the tempo and the time signature, otherwise Speed is 0.02 to 40 Hz. **Start** lets it follow the song, begin with each note, or run once.
- Automatable: Volume, Position and Level of both oscillators, and Cutoff and Resonance of both filters.

### Acid Bass

**Add Channel → Synths → Acid Bass** (`acid`, v1) plays one line, one note at a time. Click **New pattern**, then turn **Cutoff**. Try **Rubber Band**, **Hollow Walk** or **Laser Knees**.

- **Sound** — Wave (Saw or Square), Cutoff (50 Hz to 6 kHz), Scream, the resonance of the filter, Sweep, how far each note opens the filter, Decay (30 ms to 2.5 s), Accent, Slide (0 to 500 ms) and Drive.
- **Slides and accents** need nothing of their own in the song. A note with a velocity of 95% or more is an accent: louder, brighter and shorter in its sweep, and it leaves the filter a little further open for the next one. A note that lasts into the next one slides there, without a new start. So any line from the **Piano Roll**, a MIDI file or a keyboard works.
- **Line** — sixteen steps of the chosen pattern at a time. Click a step to add or remove a note, drag it up or down through the scale of the song, or use the Up and Down keys, with Shift for an octave. **A** is the accent, **S** the slide. Steps from the Beat Grid show too and become notes with the first change.
- **New pattern** replaces the line of the chosen pattern with another one in the key of the song, as one step for Undo. If there are notes in a pattern of more than 16 steps, only the steps shown change.
- Automatable: all seven knobs.

### Plucked Strings

**Add Channel → Synths → Plucked Strings** (`pluck`, v1) is the model of a string: a wave that runs from end to end and loses a little each time. Pull the string in the picture and let go, or press **Chord**. Try **Campfire**, **Cloud Harp**, **Thumb Piano** or **Palm Bass**.

- **Place** — where the string is plucked, from 2% at its end to 50% in the middle. Tones that have a rest there are missing. **Force** — from a soft thumb to a hard pick. The velocity of a note adds to it.
- **Ring** (0.08 to 14 s, for the A below middle C, lower strings ring longer) and **Bright**, how long the high tones last. **Metal** makes the string stiff, up to a bar of metal as in a kalimba or a music box.
- **Body** and **Size** — how much of the wooden box is heard, and how big it is.
- **Strum** (0 to 120 ms from string to string) and **Hand**: notes that begin together are played one after the other, from the low side (**Down**), from the high side (**Up**) or **In turns**, down on each beat and up between them. The notes in the song stay where they are.
- **Then** — **Stop** puts a hand on the string when the note ends, **Ring on** lets it fade. The same key again always takes the same string.
- Automatable: Ring and Bright. The other knobs are heard from the next note on.

### Grain Cloud

**Add Channel → Synths → Grain Cloud** (`grain`, v1) is a granular synth. It plays many short pieces of one sound at once, the grains, and the keys give them their pitch. Any sound of the **Browser** works, also a recording of your voice: **Load sound** in its window, or **Open in Grain Cloud** in the menu of the sound. Press **Hear it**. Each dot in the picture is a grain that sounds.

- **Place** — where in the sound the grains are taken from. Drag it in the picture. **Travel** moves it, from twice the speed of the sound backwards to twice forwards, and at the end it begins again. **Freeze** holds it where it is, while the notes go on. **Scatter** takes the grains from around the place, at 100% from everywhere.
- **Size** (8 to 600 ms) and **Density** (1 to 200 grains a second). At most 24 grains of one note sound at once, so very long ones come less often. The cloud stays about as loud.
- **Pitch** moves all grains by up to two octaves, and the speed stays. **Root** is the key at which the sound has its own pitch. **Sparkle** lets some grains sound an octave higher, **Back** plays some backwards, **Width** spreads them to both sides.
- **Tone** takes high tones away. **Attack** and **Release** are those of the whole note. **Grains** is the shape of each one: **Soft**, **Hard** or **Plucked**.
- **Presets** bring the built-in sound they were made for. A sound of your own stays, with its root.
- Of a long recording, the first 90 seconds are used. Clankbox evens out how loud the sound is. The same song gives the same cloud each time, live and in the export.
- Automatable: Place, Travel, Scatter, Size, Density, Pitch and Tone. A note that you hold follows the knobs at once.

### FM Duo

**Add Channel → Essentials → FM Duo** (`fmDuo`, v1) has 15 controls. A modulator changes the pitch of a sine carrier. Try **Soft electric piano**, then **Copper bell**. Change the modulator Fine control to hear a more metallic ring.

- **Misc** — Wave (−24 to +12 dB) changes brightness by shelving the upper harmonics of the modulator. Coarse shifts the instrument ±3 octaves. LFO rate (0.1–20 Hz) and Vibrato (0–100 cents) set pitch movement.
- **Amplitude** — Attack, Decay and Release each span 2 ms–8 s. Held notes decay toward silence. Releasing early fades from the current level.
- **Modulator** — Coarse (1–16×) and Fine (±0.99×) add to form a frequency ratio. Velocity sensitivity gives harder strikes more modulation. Pass-through blends the modulator into the output. Init moves toward Sustain over Time. The modulator has its own Release. Time and Release span 2 ms–8 s. The four level and sensitivity controls span 0–100%.

Both instruments use the existing **Beat Grid volume and pan** controls. Right-click those, Triple Osc **Cutoff** or **Resonance** in Channel settings, or FM Duo **Wave** to create automation. These same destinations are available to macros. The other controls are set when a voice starts and are not automatable. New channels start on Insert 3. The shared engine limit is 64 voices across channels, including release tails. Advanced Synth has a separate per-channel cap of 24. Heavy patches and device load can reduce usable polyphony.

### Registry ranges

Ranges from all 26 entries in `effectTypes`. Parentheses give defaults. † indicates logarithmic scaling. Percentages are display values. Reverb decay controls the impulse envelope shape. For synced delay, T means triplet and D means dotted. Free selects milliseconds.

| Effect | Initial wet | Parameters in editor order |
|---|---|---|
| High-pass | 100% | Cutoff 20–18000 Hz (120) † |
| Parametric EQ | 100% | Low Hz 30–650 Hz (140) †<br>Low -18–18 dB (0)<br>Mid Hz 100–12000 Hz (1200) †<br>Mid -18–18 dB (0)<br>Mid Q 0.1–14 (1)<br>High Hz 1500–19500 Hz (7000) †<br>High -18–18 dB (0) |
| Classic compressor (`compressor`) | 100% | Threshold -60–0 dB (-22)<br>Ratio 1:1–20:1 (4:1)<br>Knee 0–40 dB (12)<br>Attack 0.1–300 ms (12) †<br>Release 5–1000 ms (160) †<br>Makeup -12–24 dB (3) |
| Classic limiter (`limiter`) | 100% | Threshold -36–0 dB (-5)<br>Ceiling -12–0 dB (-0.5)<br>Release 10–900 ms (110) † |
| Room reverb | 30% · 100% aux | Size 0.1–5 s (1.65) †<br>Decay 0.5–7 (2.8) †<br>Damping 500–19000 Hz (7200) †<br>Pre-delay 0–250 ms (16) † |
| Delay | 35% · 100% aux | Sync Free / 1/16 / 1/8 T / 1/8 / 1/8 D / 1/4 / 1/2 (1/8 D)<br>Time 5–2000 ms (340) †<br>Feedback 0%–92% (40%)<br>Low-pass 150–19000 Hz (7200) †<br>Stereo Normal / Ping-pong (Ping-pong) |
| Overdrive | 70% | Drive 0–36 dB (12)<br>Tone 200–19500 Hz (6600) †<br>Output -36–6 dB (-10) |
| Bitcrusher | 80% | Depth 2–16 bits (7)<br>Hold 1–64 samples (6) †<br>Output -24–6 dB (-3) |
| Resonant filter | 100% | Response lowpass / highpass / bandpass (lowpass)<br>Cutoff 25–19900 Hz (1600) †<br>Resonance 0.1–20 (1.5)<br>LFO rate 0.05–18 Hz (1.5) †<br>LFO depth 0–4 oct (0) |
| Chorus | 45% · 100% aux | Rate 0.05–8 Hz (0.8) †<br>Depth 0.1–10 ms (4) †<br>Delay 11–38 ms (18) †<br>Feedback 0%–79% (9%) |
| Flanger | 45% | Rate 0.05–10 Hz (0.25) †<br>Depth 0.05–3 ms (1.6) †<br>Delay 0.1–8 ms (0.6) †<br>Feedback -88%–88% (48%) |
| Phaser | 50% | Rate 0.05–12 Hz (0.5) †<br>Depth 0–3 oct (1.7)<br>Center 90–4500 Hz (780) †<br>Resonance 0.1–6 (0.7) |
| Stereo widener | 100% | Width 0%–200% (140%)<br>Pan -1–1 (0) |
| Gain / utility | 100% | Gain -48–18 dB (-6)<br>Polarity Normal / Invert (Normal)<br>Channels Stereo / Mono (Stereo) |
| Kick ducking | 100% | Reduction 0–36 dB (10)<br>Attack 0.5–40 ms (3) †<br>Hold 0–180 ms (30) †<br>Release 25–1100 ms (220) † |
| Studio EQ (`eq7`) | 100% | Seven bands. Each has Type Off / Low-pass / Band-pass / High-pass / Notch / Low shelf / Peak / High shelf (Low shelf, five Peak, High shelf), Frequency 20–20000 Hz † (80, 160, 400, 1000, 2500, 6300, 12000), Level −18 to +18 dB (0), Width as Q 0.1–12 (0.71 shelves, 1 peaks) and Slope 12 / 24 dB/oct (12).<br>Solo None / Band 1–7 (None) |
| Compressor (`compressor2`) | 100% | Threshold −60–0 dB (−20)<br>Ratio 0.4:1–30:1 (4:1) †<br>Gain −30 to +30 dB (0)<br>Attack 0–400 ms (10)<br>Release 1–4000 ms (150)<br>Knee type Hard / Medium / Vintage / Soft (Medium)<br>Sidechain None / Insert 1–16 (None) |
| Transient shaper (`transient`) | 100% | Attack −100 to 100% (0%)<br>Body −100 to 100% (0%)<br>Length 20–500 ms (120) †<br>Level −18 to +12 dB (0) |
| Multiband compressor (`multiband`) | 100% | Low border 60–800 Hz (120)<br>High border 800–12000 Hz (2500)<br>For each band: Threshold −60–0 dB (−20, −20, −26), Ratio 1:1–20:1 (2:1) †, Attack 0.1–200 ms (30, 15, 5) †, Release 5–1000 ms (180, 140, 90) †, Gain −24 to +24 dB (0), Solo and Mute<br>Loudness 0–24 dB (4)<br>Ceiling −12 to −0.1 dB or Off (−0.3) |
| Gate (`gate`) | 100% | Threshold −80–0 dB (−40)<br>Release 5–2000 ms (120) †<br>Closed level 0–100% (0%) |
| Stutter (`stutter`) | 100% | Pattern 1–12 (1) †<br>Length 1/4 / 1/2 / 1 bar / 2 bars (1 bar)<br>Smooth 0.5–40 ms (5) †<br>Twelve patterns, each with a line for time and one for volume |
| Vocoder (`vocoder`) | 100% | Synth None (built-in) / Insert 1–16 (None)<br>Plays Chords / Roots / One note (Chords)<br>Sound Saw / Pulse / Breath (Saw)<br>Pitch 24–84 (55)<br>Thick 0–100% (35%)<br>Glide 0–1000 ms (10)<br>Bands 8–40 (24)<br>Formant −12 to +12 st (0)<br>Hiss 0–100% (60%)<br>Clarity 0–100% (70%)<br>Attack 0.5–100 ms (1.5) †<br>Release 5–500 ms (20) †<br>Gate −80 to −10 dB (−50)<br>Width 0–100% (40%)<br>Level −24 to +24 dB (0) |
| Finisher (`finisher`) | 100% | Amount 0–100% (35%)<br>Mode Clean / Warm / Loud / Bright (Clean) |
| Limiter (`limiter2`) | 100% | Threshold −36–0 dB (−6)<br>Ceiling −18–0 dB (−1)<br>Release 5–1500 ms (100) †<br>Lookahead 0–10 ms (4) †<br>Auto makeup Off / On (Off) |
| Reverb (`hall`) | 28% · 100% aux | Size 50–200% (100%)<br>Decay 0.2–12 s (2.4) †<br>Damping 500–20000 Hz (12000) †<br>Pre-delay 0–250 ms (18) †<br>Low-cut 20–2000 Hz (100) †<br>High-cut 500–20000 Hz (20000, open) †<br>Diffusion 0–100% (50%)<br>Modulation 0–100% (12%)<br>Width 0–200% (100%) |
| Soft clipper / shaper (`shape`) | 100% | Drive 0–36 dB (9)<br>Curve Tanh / Soft clip / Fold / Hard (Tanh)<br>Bias −1 to +1 (0)<br>Tone 200–20000 Hz (16000) †<br>Output −36 to +6 dB (−6)<br>2× oversampling Off / On (On) |

### The eleven studio processors

Press **F9** and click an empty slot to add one. Select the effect name to edit it. Use the preset menu for **Default** or the variations below. Studio EQ and Reverb are at plugin version 2 and the others at version 1. Check **Browser → … → Plugins** for availability. Continuous controls and wet mix support automation and macros. Switches and curve choices change manually.

- **Studio EQ** (`eq7`) runs seven bands in series, and each band picks its own type. **On the graph:** drag a numbered token to set Frequency and Level, turn the wheel over it to set Width, right-click it for the type menu, Alt-click it to reset the band and Shift-click it to solo the band. Solo mutes the other bands while the token stays soloed. The same settings are on the controls below. Level has no effect on Low-pass, Band-pass, High-pass and Notch. **Slope** applies to Low-pass, Band-pass and High-pass. Width is shown in octaves and stored as Q. An automation lane for Width uses the Q scale, where higher is narrower. The ±24 dB graph combines the actual coefficients received from the audio thread, including automation. An Off band contributes unity. Presets include **Open top**, **Warm lows**, **Clear low end** and **Telephone**. A band recalculates its coefficients only when one of its settings changes.
- **Compressor** (`compressor2`) turns loud parts down above Threshold. Ratio sets by how much, and a ratio below 1:1 makes loud parts louder, by at most 24 dB. Gain sets the output level. Hard starts abruptly, Medium and Soft ease in over 6 and 18 dB, and Vintage eases in over 12 dB with a release that is fast at first and then slow. The meters show input, reduction and output. Presets are **Gentle vocal**, **Punchy drums**, **Glue the mix** and **Kick sidechain**.
- **Transient shaper** (`transient`) finds the start of each hit and what follows by comparing a quick and a slow follower, so the level does not matter. **Attack** moves the start by up to 12 dB both ways, **Body** the rest by up to 18 dB, and **Length** says how long a hit is taken to be. With both at 0% the sound is untouched. It adds no delay.
- **Multiband compressor** (`multiband`) splits the sound at two borders and gives each part a compressor of its own. Then **Loudness** turns the whole up and a limiter keeps it below **Ceiling**, which is off at the top of its range. The picture shows the sound that comes out, each threshold as a dashed line, the level of each band as a bar at its right edge, and what is taken away from above. Drag a border sideways or a threshold up and down, with Shift for small moves, and double-click it to reset it. **S** and **M** play one band alone or silence it. The bands are made by taking the lower part out of the sound and keeping the rest, so together they are always the sound itself: with **Neutral** nothing changes, at any border. It delays the sound by about 5 ms, up to 9 ms with the lowest borders. A song can move every knob but the borders. Presets are **Louder master**, **Tame the bass**, **Glue the drums**, **Bring the voice forward** and **Neutral**.
- **Gate** (`gate`) turns a sound down to Closed level while it stays below Threshold. A Closed level of 100% means no gating. The lamp shows when it is open. It looks 2 ms ahead so that attacks stay intact, stays open for 20 ms after the last peak and fades over Release. Try **Tight drums**, **Clean up noise** or **Gentle dip**.
- **Stutter** (`stutter`) writes down what comes in and plays it back from an earlier place, in time with the song. It has twelve patterns of two lines each. **Time** says which moment is heard: a straight line up is the sound as it is, a part that starts lower again repeats, a flat part stands still and fades out, a line downwards plays backwards, and a flatter or steeper one is slower or faster. **Volume** closes and opens the sound. Choose a ready line from the menu beside each, or draw: double-click adds or removes a point, drag moves it, and dragging the line between two points bends it. The time line cannot rise above the diagonal, because that sound has not been played yet. With the keyboard, Left and Right choose a point, Up and Down move it, Shift with Left and Right moves it in time, Insert adds and Delete removes one. Right-click a pattern to copy, paste or clear it. **Length** is how long one round lasts, and rounds begin with the bars of the Timeline. **Smooth** is the fade at each jump. Automate **Pattern** to switch by itself, for example from pattern 1, which leaves the sound alone in every preset, to a repeat at the end of every fourth bar. A preset begins with a pattern that is heard at once. It works only while the song plays. Presets: **Drum Mangler**, **Turntable**, **Gates Only**, **Slow Motion**, **Melted Robot** and **Two Bar Trip**.
- **Vocoder** (`vocoder`) lets a synth speak with the voice on its insert. Two equal banks of 8 to 40 filters lie closer together where words are told apart. The first measures how loud the voice is in each band, the second gives the synth that loudness. **Synth** is the built-in one or another insert, heard like the Compressor hears its sidechain, after its effects and before its fader. The built-in synth **Plays** the chords of the song, only their roots, or one note. The chords are those that Tune uses, found again whenever notes change. Without any it plays **Pitch**, which otherwise says around which key the chord lies. **Clarity** evens the synth out, so that every band has something to speak with. **Hiss** is how much of an S or a T is the voice itself. **Gate** closes between the words. The picture shows the bands of the voice, low ones on the left, and what hisses at the right. Presets are **Every Word**, **Talking Robot**, **Choir Machine**, **Whisper Synth** and **Night Drive**. Loading one keeps the chosen synth.
- **Finisher** (`finisher`) makes a finished mix louder with one knob. Put it last on the Master. Modes: **A** clean glue, **B** warm, **C** loud, **D** bright. It runs two tone shelves, then the Compressor, Soft clipper and Limiter code above and below, with settings that grow with Amount. At 0% the sound passes unchanged after a fixed delay of 15 frames plus 4 ms. From 5% upward no sample exceeds −0.5 dBFS. Peaks between samples can still pass 0 dBFS. Measured in five of the test songs at 50 and 100%, **C** reached up to +0.5 dB and **D** up to +0.8 dB. Lower Amount or the Master fader if a converter or encoder needs more room. Presets are **Clean glue**, **Warm record**, **Loud and close** and **Bright finish**.
- **Limiter** (`limiter2`, called Lookahead limiter in builds before 18) applies stereo-linked gain reduction using the peak between the delayed sample and the current input. With **Auto makeup Off**, the lower of Threshold and Ceiling sets the limiting level. Quiet signals below that level pass at unity after recovery. **On** scales the threshold level to the ceiling, matching v6. Release controls gain recovery. Watch the gain-reduction meter and frame count. The ceiling applies to the processed signal. Blending in dry signal or adding downstream gain can raise the final peak. Inter-sample peaks can still exceed the ceiling. **Fast guard** and **Smooth master** set different release and latency.
- **Reverb** (`hall`) shows Size, Decay, Damping and Pre-delay first. Expand Advanced for Low-cut, High-cut, Diffusion, Modulation and Width. High-cut darkens the sound going into the reverb by 12 dB per octave, and its top setting leaves the filter out. Diffusion at 50% is the original network. Lower settings separate the echoes and higher settings smear them into a dense wash. The browser remembers this preference when local storage is available. Reverb uses eight delay lines with orthogonal feedback. Size moves interpolated delay reads by at most ⅛ frame per sample. Decay changes smooth over a 5 ms time constant. Decay sets nominal RT60. Damping and modulation can shorten the measured decay. Low-cut filters the input. Width adjusts the stereo side level. No impulse or tempo sync is involved. After input, output and feedback writes remain below −90 dBFS for one full pre-delay buffer, the network idles until the next nonzero input. Try **Small room**, **Long gallery**, **Bright plate** or **Dark hall**.
- **Soft clipper / shaper** (`shape`) applies drive and bias before the selected nonlinear curve, subtracts its zero-input output, then shapes tone and output level. The 2× switch uses paired interpolation and decimation filters to reduce aliasing. Try **Soft edge** and **Bent glass**.

<a id="sidechain"></a>

**Where the sidechain listens.** The Compressor reads the chosen insert **after its effects and before its pan, fader and mute**. You can mute the kick’s insert or pull its fader down and it still controls the level. This lets a silent “ghost” kick drive the effect. Everything routed to that insert counts, including hats that share it with the kick. Give the kick its own insert for clean pumping. **Kick sidechain** selects the insert that the first Kick channel is routed to. It uses None and says so if that insert would cause feedback.

An insert cannot listen to itself or to any insert that it feeds, directly or through other routes and sidechains. The Sidechain menu leaves out such choices and the output menus disable them. A file that contains a loop is rejected with “Invalid Clankbox project • sidechain loop from Insert … on mixer strip …, slot …”.

**Sidechain timing.** Effects ahead of the listening point and ahead of the Compressor can add latency. The Compressor adds up these delays on both sides and delays the earlier signal, up to 100 ms, so the reduction lands on the hit. Playback and WAV export use the same path.

**Dry and wet paths align within the slot.** Limiter delay is lookahead rounded to whole frames, 0–10 ms, default 192 frames at 48 kHz. The shaper adds 15 frames in 2× mode (0.3125 ms at 48 kHz) and zero with 2× off. The Gate adds 2 ms. The Finisher adds 15 frames plus 4 ms, 207 frames at 48 kHz. The Compressor adds no delay of its own. With a sidechain it can hold back the sound to meet a later key. Bypass retains that delay. Separate mixer routes have no automatic latency compensation and can still comb-filter when summed. Changing lookahead while playing can shift the audio. Leave room for delayed audio and reverb in the WAV tail.

<a id="s7"></a>
## 7. Samples and backups

**Browser → Sounds** combines imported and factory sounds. Search by name or tag and filter by licence. Each row shows the author and licence. Click to audition or stop, use **+** to add a sampler, choose **Put in the Timeline** in its menu, or drag to the Beat Grid, an existing sampler to replace it, or the Timeline for an audio clip.

Use an import’s **… → Rename** and **Details, licence and tags** to set name, author, source, licence, comma-separated tags and optional MIDI root (0–127). New samplers use that root or C5 (60). Choose **CC0**, **CC-BY** (credit the creator), **own** (your work) or **unknown** (unverified). Old banks and imports without credits default to unknown. Fields travel in the project reference and bank index. Editing credits updates the library and current project. Undo restores the project copy only. Duplicate audio keeps its existing library entry.

**Royalty-free does not mean redistributable.** Only CC0 or generated sounds may be bundled. Check permissions before sharing. WAV, MIDI and song files review all referenced CC-BY and unknown items, including zones. For unknown sounds of your library Clankbox first asks **Did you make this sound yourself?** Yes sets the licence to **own**. No is remembered in this browser, and the sound stays in the review. Library backup checks the whole user collection. Downloading an original checks that sound. Read the names, authors, licences and sources, then **Continue** or **Cancel**. Browser saves and autosaves need no confirmation.

**Starter sounds.** The 19 original **own / CC0** sounds generate locally at 24 kHz. There are two kicks, snares, hats, claps and noise risers apiece, three bass notes, three pads and three bowed string notes. No recordings are bundled. Generated sounds are read-only and regenerate from stable IDs, so the user bank omits them.

**Multisamples.** Add **Bowed string · Multi** to the Beat Grid. Double-click the sampler, expand **Multisample zones**, choose a sound and enter inclusive Low, High and Root MIDI keys. Use **Add zone**, **×** to remove and **Apply zones** to commit one edit. Up to 128 rows are allowed. A gap picks the nearest range edge. Ties and overlaps prefer the closest root, then the first row. Each sound pitches relative to its root. Trim and loop positions scale proportionally from the base waveform. Remove every row and apply to restore the base sound. Replacing the source resets the mapping. Preview and Timeline use the individual C5 one-shot for Multi.

| Bowed string sound | Low | High | Root |
|---|---:|---:|---:|
| C4 | 0 | 54 | 48 |
| Multi (C5) | 55 | 66 | 60 |
| C6 | 67 | 127 | 72 |

**Recording along with the song.** **Voice** in the Timeline records the microphone while the song plays and places the result as an audio clip where it was sung (`src/ui/voice.js`, `src/core/voice-take.js`). A song that stands still starts with a bar to count in, and one that plays goes on. The clip starts at the sound of the first beat plus what the browser states for output and input latency, moved by **Move my voice**, −500 to 500 ms. **Measure** plays ten sweeps and listens for them. A stated latency above .5 s is not believed (`src/core/late.js`), the middle value of the whole recording counts, and if a place does not add up, the recording goes where it began. On a phone Measure comes before the first recording, and Android starts at −75 ms. Headphones (with a cable, Bluetooth, none) and a number for each are kept in `localStorage` under `clankbox.voice`, not in the song. With headphones echo cancellation, noise suppression and automatic gain are off, without them on. A jump, a new tempo or a pause ends the recording, and so does the end of a looped song. In a loop region every round becomes a take, at most 16 in one recording and 64 in a clip (`src/ui/takes.js`). All takes of a clip have the same beginning, and those of a loop the same length. A stretched take keeps its copy while another one plays, and a take sung to it is as long as the copy (`otherTake` in `src/core/stretched.js`). While a recording runs or is saved, the browser asks before it leaves the page, and the recovery copy is written as soon as the clip is in the song. Meanwhile every second is also stored in a small database of its own (`src/storage/unfinished.js`), for the microphone of the Browser too. It is emptied when the recording is saved or discarded. After a crash the next visit asks what to do with it, and the clip returns to its place if the same song is open. Only the chosen take plays and is exported, but a song file with sounds holds them all. Recordings are WAV files, one channel, 24 bits, up to 15 minutes, in the folder My voice. They stay out of links like every sound of your own.

**Tune.** Changes the notes of the selected recording (`src/ui/tune.js`). **Natural** and **Hard** (`src/core/pitch.js`) find the pitch every 5 ms between 62 and 1000 Hz. Each moment names up to ten pitches it could have, and the most likely way through all of them is the voice, so words, a room and its noise do not hide it. They choose the notes of **Key** and **Scale** with the whole phrase in view and move each swing of the voice without changing its colour. **Natural** leaves vibrato and slides, **Hard** lays every moment exactly on its note. **Robot** (`src/core/robot.js`) needs no pitch. A saw sounds on one note, or on the chords of the song (`src/core/chords.js`, the best major or minor chord for each half bar), and takes the colour and loudness of the voice in windows of 21 ms. An "s" stays as it was. **Voice alone** and **With the beat** play the clip round and round in whole bars through the mixer. Nothing of that is in the song or in Undo, and another way goes on at the same place. The key comes from the notes of the song, or from the voice when there are none. When less than 35 % of what is loud is a voice, the window says so. The result is a WAV of the same length among the takes, made from the sung take also the second time. A stretched clip is tuned as it is heard. It is meant for one voice: a song that is heard in the recording confuses it. A minute takes about two seconds on a desktop computer. The chords are those at the place where the clip lies, so tune it again after moving it.

**Stretch.** Another length or another pitch, each without the other (`src/ui/stretch.js`, `src/core/stretch.js`). The result is a WAV of its own, so it sounds the same live and in an export. Stretching can make peaks louder than full. Such a copy is saved with 32-bit floating point (`soundFile` in `src/core/voice-take.js`), so it is neither cut off nor quieter, and so are its slices. The sound is taken apart in windows of 4096 samples (**Chords** 8192), and the frequencies around a peak turn together with it, in both channels. From 12 ms before each hit to 80 ms after it nothing is stretched, less when hits follow quickly, and no window looks past a hit. **Pitch** stretches first and then reads the sound faster or slower. **One voice** moves the swings of the voice as **Tune** does, so its colour stays. Speeds from 50 to 200 %, up to 10 minutes, and about 4 seconds of work for a minute of sound. A clip remembers its original in `stretch` (docs/FORMAT.md). Of a split recording only the chosen pieces change, and the others keep their place, or all pieces change and stay in a row. After a change of tempo **Fit clips** makes every copy again from its original, in one step of Undo.

**Chop.** Cuts a loop into up to 32 slices (`src/ui/chop.js`, `src/core/chop.js`), from the Timeline (only the part of the clip that is heard) or from the menu of a sound in the Browser. **Hits** looks every 5 ms for a jump in the low, middle and high part of each side, at least 50 ms apart. A cut lies 1.5 ms before the hit. The other ways cut evenly. Neighbouring slices fade into each other within 1 ms, so at the tempo of the loop they are the loop again. The length is guessed from the hits and the tempo of the song. **Put on pads** saves each slice as a sound in the folder Chopped, with the credits of the original, makes a Drum pads channel on which the slices end each other (**Cut** and **By** 1), and a pattern with one note for each. All of it is one step for Undo, and the sounds stay in the library. While the window is open, Undo and Redo go through the cuts and not through the song. Songs with it need no newer version. Keys in the picture: Left and Right choose and play a slice, Shift with them moves its start by 2 ms, Enter cuts it in two, Delete joins it to the one before, Space plays it.

Use **Import**, the folder picker, a file drop, or the Browser microphone control. A whole folder can be dropped too, but not in Chrome or Edge when Clankbox was opened as a file: use the folder picker there. Decoding depends on the browser and installed codecs. WAV and MP3 are useful starting points. Microphone input requires permission. The library retains the original audio and metadata. Decoded playback buffers are cached separately.

**Identity.** SHA-256 covers the original file bytes. A rename keeps the identity. Transcoding can change it. When the same bytes are imported again, the existing entry is reused. Older entries are hashed in the background with progress in the Browser. A lookup can request a needed hash sooner.

**The length of a loop** in **Chop** and **Stretch** comes from the hits, how near its tempo is to that of the song, and where the sound ends (`guessLoop` in `src/core/chop.js`). A rest counts as a fading end when it starts at less than half the level of what came before and only gets softer. A typed tempo gives as many whole bars as hold everything else.

**Relinking.** An existing matching ID is checked first. Otherwise Clankbox looks for the hash, including a known alias, then a unique match by case-normalized name and size in bytes. Multiple name-and-size matches stay unresolved. Verify a fallback match by ear. A decoding, hashing or lookup failure leaves the affected sounds silent and the rest of the project accessible. Removing a library entry requires detaching it from the current rack and Timeline, and clears its aliases. An old file with only a lost ID and name may need manual replacement.

**Back up your library.** Use **Projects → Back up library** or the Browser menu's **Export library backup**. A `.clankerbank` bundles the library index, folder list and original files. Restore it from **Restore library backup**. The picker also accepts `.pulsebank`. A backup of the library does not contain any song. A song file saved with **Song only** does not contain your own sounds.

The reminder appears for a nonempty library with no recorded backup, new sounds or changed credits since backup, or a backup at least 30 days old. **×** closes it until you add another sound or for seven days. The date is recorded when the browser confirms the file. Where it cannot, check that the file reached your disk and press **The file arrived** in the notice. Renaming an existing item also resets the addition date.

<a id="s8"></a>
## 8. Audio clips and tempo

Select one or more audio clips and choose **Clip tempo**, or double-click an audio clip. The dialog acts on selected audio clips and ignores patterns. A mixed selection can have different original tempos. Editing Original BPM applies that value to all of them. The initial value is the project tempo at placement. Set it to the recording's true tempo.

With sync off, a recording keeps its duration and pitch in seconds. With **Sync to project tempo** enabled, playback rate is `project BPM / original BPM`, limited to **0.5–2×**. Speed changes pitch. A warning identifies how many clips hit the limit. They cannot track a tempo beyond it exactly.

For a 120 BPM loop at 140 BPM, speed is 140/120 ≈ 1.167×, duration is about 85.7% of the original, and pitch rises by `12 × log₂(140 / 120)` ≈ **2.67 semitones**. Doubling speed raises pitch one octave.

Splitting links the right piece to its predecessor's end. Tempo changes recompute that start, even between grid lines. Contiguous pieces of the same source and rate can play as a single run. Moving one side independently detaches the link. Moving or copying both together keeps it. The continuity test used 90, 120 and 140 BPM.

<a id="s9"></a>
## 9. Projects and files

**New Project** opens a choice of two templates. **Blank Project** starts at bar one in Pattern mode at 120 BPM, 4/4. Its nine channels have the demo routing with every send at 0, one empty 16-step pattern, no notes and an empty 16-track Timeline. Add a step or note for Pattern playback. Place a pattern or audio clip for Song playback. **Starter Demo** loads Night Shift with three patterns and eight arranged bars at 122 BPM.

**Open Project** shows browser saves newest first with name, local date and time, size and BPM. That size excludes audio files. **Open file** reads a song file, `.clankbox` or `.json`, and so does dropping one on the window. It also reads MIDI files, see below. **Example songs** lists Night Stocker and Night Shift. Click the current project name to manage browser saves, use **Save as new**, or **Save to file**.

**Save in browser** (Ctrl/Cmd+S) writes to the `projects` store in IndexedDB for this browser profile and page origin. Reopen from the same browser and address. Changing the host or port, switching from a file URL to localhost, or clearing site data can separate you from those saves. A value that is still being typed is applied first. The first save of a song called Untitled asks for a name, and so does **Save** in the question about unsaved changes. Enter or a second Ctrl+S saves. While another window is open, the song is saved at once under the name it has. The recovery copy never asks.

**Save to file** uses a native file picker where available. Otherwise the browser’s download settings choose a folder or ask where to save. The browser cannot confirm such a download, so the app says **Download requested**, keeps the project unsaved and keeps its recovery copy. It does not ask about unsaved changes again until you edit, as long as a recovery copy of this state was written. Otherwise it still asks. Canceling the picker keeps your edits.

If you have edits, choose a destination and then **Save** to write the current project in this browser first, **Discard** to leave its saved copy alone, or **Cancel** to keep working. If Save fails, you stay in the current project. Turn off record arm and finish microphone capture, imports and exports before switching.

Switching stops playback, rebuilds the audio graph on the same device, clears undo and redo, resets the autosave comparison and marks the loaded state clean, except for recovered work that differs from its saved copy. The sample library stays available. New templates and JSON files start without a browser key. Opening a browser save targets the selected entry for future saves. **Save as new** creates a separate entry.

A project file is JSON. [FORMAT.md](FORMAT.md) describes every field, its limits, what happens to files of older versions, and the message for each file that is refused. The song stays as it is when a file is refused.

A plugin that this build does not have is named when the song opens. An instrument is then silent and an effect lets the sound through, even on the Master, so check levels if the limiter is missing. Saving keeps its settings. Removing the placeholder drops them.

**Opening a MIDI file.** `.mid` files of type 0 and 1 open in a window with their tempo, length and tracks. **Open as a new song** and **Add to this song** make ordinary channels, patterns and clips, and the saved song does not say where they came from. One channel for each track, and for each MIDI channel in it. The program number, or else the name of the track, chooses the sound. Channel 10 becomes the drum synths, hits on the grid as steps and others as notes. Start and length are fractions of a step as in the file, strength is the MIDI value divided by 127. The tempo is rounded to a whole number from 40 to 300. A note can be 256 steps long. Limits: 4 MB, 200,000 notes, 128 tracks with notes, 32,768 steps, and about 8 MB for the finished song, so that Undo still holds steps of it. What does not fit is named in the window. Pedal, pitch bend, controllers, pressure and lyrics are left out and named. A damaged file, type 2 and film time codes end with a sentence.

**A song and its sounds.** A song of built-in sounds is saved as JSON and is complete. When a song uses imported or recorded sounds, **Save to file** asks: **Song with sounds** writes a `.clankbox` file that also holds the original sound files, **Song only** writes the JSON without them. If the browser no longer has some of these sounds, the window names them and offers **Save anyway** and **Cancel**. The sounds are looked for once more right before the file is written. Opening a `.clankbox` file checks all of it first, then adds the sounds that are not in the library yet, in the folder Projects, and opens the song. If the file is damaged, larger than 512 MB, or does not fit in the browser's storage, nothing changes and the message says why. Builds before 28.3 refuse the file.

**A song in a link.** The chain beside **Save to file** opens **Copy link**. The link is short: `https://clankbox.app/s/`, eight characters, and a key after the `#`. When you press **Copy link** in that window, or **Share** on a phone, the browser packs the song, locks it with a new key (AES-GCM, 128 bit) and sends only the locked song to clankbox.app. Browsers never send the part after the `#`, so the website cannot open what it keeps. Nothing is sent before that press. Clankbox sends a song in one other case, when you hand it to your computer, see below. Without a connection, when the website cannot store the song, or when it takes more than 100 KB, you get the long link instead, and one sentence says why: `https://clankbox.app/studio/#song=1.` and the packed song itself. Long links go on working for good. A link has no audio, so the window counts your own sounds, which would be missing, and offers **Song with sounds** instead. Opening a link shows the name of the song and **Open this song**, on the start screen or in a window when Clankbox is already open. The song opens as a new, unsaved one, unsaved work is protected as usual, and the address is empty afterwards. A link that is cut, changed, unknown or too large changes nothing. [FORMAT.md](FORMAT.md#a-song-in-a-link) has the exact packing, and `node test/link.mjs` turns a song file into a link and back. A browser without raw deflate (before Chrome 103, Firefox 113) does not show the button.

**What clankbox.app counts.** On clankbox.app we count how often the studio is opened, how many beats and WAVs are made and how many links are shared. Only the number, nothing about you. The downloaded file counts nothing. `src/ui/counter.js` is all of it: one of the words `open`, `phone`, `beat` and `wav` goes to the website, which adds one to the number of that day. `open` is the press on the start button, and the page for phones says `phone` as well. `beat` is a song that plays and has at least eight steps or notes you placed yourself, once for each song. `wav` is a finished WAV or stems export. No name, song, version or ID goes along, and a browser that asks not to be tracked sends nothing. What was counted already is remembered in your browser, not in the song.

**From the phone to the computer.** On the computer, **Open Project** has **From my phone**. It asks clankbox.app for six letters and shows them with a QR code. On the phone, **Menu** has **To my computer**, where you type them, or you point the camera at the code. The camera may open another browser than the one with your songs. That one then says so and shows the letters. The computer makes a new pair of keys for each code and sends out only the half that locks (ECDH P-256, AES-GCM, 128 bit). The phone locks the song with it, and clankbox.app passes it straight on: it stores nothing of the song and cannot open it. The QR code also holds a mark of the key, so the phone notices a wrong one. With typed letters it has to trust the website for that. The letters end after one song, after ten minutes, or when the window closes. The computer shows the name first and offers **Open this song** or **Keep for later**, and a song that arrives goes through the same checks as one from a link. A song with sounds of your own, or of more than 100 KB, goes as a file. [FORMAT.md](FORMAT.md#from-the-phone-to-the-computer) has every byte.

**Split audio links**

The right piece of a split stays linked to the left one. Its start is recalculated as the left piece’s start plus its current span in song steps. This can fall between grid lines. The right source offset and length remain independent.

| Edit | Result on the right |
|---|---|
| Trim the right edge of the left piece | The right piece slides to the new end and keeps its link. Shortening the left piece skips the removed source audio. |
| Move the left piece alone | The right piece stays at its previous song position and loses its link. Moving only the right piece also breaks the link. |
| Delete the left piece | The right piece stays in place and loses its link. |
| Move or copy both pieces together | The link survives. Copies point to the copied predecessor. Copying the right piece alone creates an independent clip. |

Alignment also removes invalid links, including a missing or non-audio predecessor, a sample or track mismatch, a self-reference or a cycle. Splitting a piece again reconnects its successor to the newly created piece.

**Recovery.** When audio is active, the app writes a first copy right after the first edit and then checks for changes every 30 seconds. It also attempts a checkpoint when the page becomes hidden or receives `pagehide`. **Recover last session** opens the last successful recovery snapshot. The line beside it names the song and the time, and says whether that work was saved. Recovered work stays unsaved until you save it, unless its saved copy is identical. If a newer version was saved in the meantime, Save makes a separate project. The `sessions` store holds the newest checkpoint under `last`. Unsaved work it would replace moves to a key of its own and stays until that work is saved or discarded. A checkpoint of an untouched project never replaces unsaved work. A browser may interrupt writes on exit or suppress the unsaved-change prompt. Manual saves and file backups remain important. A recovery snapshot does not mark an edited project as manually saved.

**Storage.** Projects shows how much space your songs and sounds use and whether another tab is saving. Where the browser may delete them when the disk gets full, **Protect my songs** asks it for persistent storage. That can reduce eviction risk. It cannot prevent manual deletion, and nothing says that it stops Safari from deleting what a site stored after seven days of use without a visit. Safari therefore gets a sentence about that after the first save and above the saved songs, and so do the browsers inside TikTok and Instagram (`src/core/keep-note.js`). In browsers with Web Locks, the first tab holds the writer lock. Another tab can read and export but cannot update shared browser storage. Without that API there is no lock. Storage and autosave errors appear in the interface.

### Older versions

Clankbox opens songs of format versions 1–9 and saves version 9. Builds 14 and earlier cannot open these files. Build 19 opens them but keeps **Triple Osc** silent. Builds without **Triple Osc** or **FM Duo** keep them as silent placeholders. Builds before 28.3 refuse a `.clankbox` file and change nothing. The numbers started again with 1.0, which came after 28.3.

Opening older files keeps the first valid macro mapping per destination and lists the ones it removed. Missing instruments stay silent and missing effects let the sound pass. Saving keeps their settings.

<a id="s10"></a>
## 10. Undo and redo

The undo and redo arrows identify the next action in their tooltips. History covers Beat Grid steps and their graph values, note edits, channels, instrument settings, tempo and swing, recording edits, mixer routing and effects, and Timeline edits. Drags commit at the end. A wheel burst commits after 360 ms of inactivity or when another action flushes it. A new edit clears redo. An edit that leaves the song as it was is none.

The musical snapshot excludes the history itself, Pattern/Song choice, selected pattern, transport loop, record arm, metronome, preview level and the settings of the on-screen keyboard. Play position and the sample library are outside this history. Undoing a channel deletion can restore its reference. It cannot recover deleted audio bytes.

The combined stacks hold at most **128 edits or 40 MiB**, whichever comes first. The estimate charges two bytes per UTF-16 code unit of snapshot and label plus 128 bytes per entry. Actual browser heap usage can differ from that estimate. Each entry contains a musical snapshot. Large songs therefore keep fewer edits. Hover the undo count for current usage.

<a id="s11"></a>
## 11. Export

Choose **Export**. WAV ranges are full song, marked loop region and current pattern. Full song is chosen at first when the Timeline has clips. The length stands beside the range. A region exports its first pass. Select stereo 16-bit or 24-bit integer PCM and extra time for effect tails: **Until silent**, **None**, 1, 3, 6 or 12 seconds. **Until silent** is chosen for the full song. It renders 12 seconds more, ends the file 0.1 seconds after the last sample above −80 dB and says how much that added. A region or a pattern starts on **None** and has its exact length. The sample rate follows the audio device. Full-song duration rounds the arrangement end up to a sixteenth. Region and pattern exports start from their selected range with a fresh mix graph. Without tail time a release or echo is cut off at the end. The export excludes the preview and metronome.

Playback stops for rendering. The panel shows progress, elapsed time and an estimate. **Cancel** discards immediately. **Esc** or the close button opens an inline choice between keeping and discarding the export. Esc again dismisses that choice and leaves the export visible. An actual dialog close also cancels an active job.

If an effect, an instrument voice or the WAV writer stops while rendering, the export fails, names the part and saves no file.

**Export stems** saves a zip with one WAV for each channel that sounds in the range, in the order of the rows, then one for each Timeline track with audio clips. Range, bit depth and extra time are as for the WAV. All files have the same start and the same length, that of the longest. Each is what the channel sends into the effects of the master: with its own effects, its sends and the volume of the master, but without the master’s effects. So all files together are the mix before those effects, except where channels share an effect that distorts or compresses them together. The rest of the song still counts although nobody hears it: a closed hat ends the open one, a kick ducks the bass, and a Compressor hears the track it listens to. A Layer has a file of its own, a muted channel has none. A file that would be louder than a WAV can hold is clipped, and the panel names it. The zip is not made smaller and holds at most 4 GB. The song is rendered once for each file, so ten channels take several times as long as the WAV.

Before rendering, the panel estimates audio buffer memory for the selected range, stereo bit depth and tail. It allows 8 bytes per stereo frame for floating-point audio plus two copies of the encoded PCM, totaling 16 bytes per frame at 16-bit or 20 at 24-bit. The estimate rounds up to whole MB, of 1,048,576 bytes each. At **512 MB or more** the panel warns and still allows export. Sample buffers, scheduled voices, effects and browser overhead can increase the actual peak. Firefox may need substantial extra memory to schedule the whole song before rendering. Try shorter loop regions if memory is tight.

**An [OfflineAudioContext](https://developer.mozilla.org/en-US/docs/Web/API/OfflineAudioContext) cannot be aborted.** Clankbox stops scheduling and encoding work, releases its graph, ignores the result and prevents the download. The browser may still finish native work. With offline suspension, roughly four-second windows share one continuous mixer. The tested Firefox path schedules in batches and renders continuously, with an AudioWorklet transferring PCM blocks when available. An incomplete stream falls back to encoding the rendered buffer. These paths still allocate the full stereo render.

**Export MIDI** follows the range. **Full song** and **Loop region** download a type 1 file at 960 ticks per quarter note: a first track with the name of the song, tempo and time signature, then one track for each channel that sounds. The notes are the events of playback, so swing, clip edges, muted tracks and channels, solo and the draws of steps with a chance are as in the WAV. Kit percussion goes to MIDI channel 10 with its General MIDI key, toms to the one of six keys that is nearest to their pitch. The other channels share the remaining 15 cyclically, each in its own track. A layer is one track that holds what its targets play. Pads keep the key that picks the pad. A pitch between two keys goes to the nearest, two equal notes at one time become one, and the window counts both.

A pattern downloads as a type 0 file at 480 ticks per quarter note with all its steps and notes. It includes muted parts, and steps with positive chance are included without random draws. MIDI cannot carry the mix, the sample audio or the instrument patches.

<a id="s12"></a>
## 12. Controls

Drag knobs up or down. Drag horizontal sliders along their track and faders vertically. **Shift** makes dragging finer. Double-click a shared control to reset. Wheel up increases, wheel down decreases. The wheel changes about 1.6% of normalized travel per notch before rounding. Shift uses one fifth of that movement and Ctrl or Alt uses five times as much. Stepped controls use whole increments.

**Click the number** of a knob, slider or fader to type a value. You can also Tab to the control and press **Enter**, or choose **Type value** in its right-click menu. Type in displayed units, including real values for log controls. For example, type `1.2k` or `1200 Hz` for cutoff, `-6 dB` for a fader, or `50%` for mix. Use a negative percentage for left pan. **Enter** or a click elsewhere applies the value and **Escape** cancels. Stepped values round. If Enter finds text it cannot read, the editor stays open and shows the allowed range. Out-of-range numbers clamp with a notice. Each changed project value is one undo step. Playback can continue.

A log control moves by a ratio along its range. On a 20–20,000 Hz cutoff the middle is about 632 Hz. Arrow keys also use that logarithmic axis. With an integer step, dragging, wheel, arrow keys and readouts use whole values. One full notch or arrow can move at least one unit until the limit. Try Bitcrusher Hold at 1 sample. Fractional log controls round to roughly three significant digits. A control whose minimum is zero uses an offset so it can reach zero. Native numeric fields obey their own limits. Dropdowns and text fields keep their browser interactions.

On the Piano Roll and Timeline, scroll normally to move vertically, Shift-scroll across time and Ctrl-scroll to zoom. On the sampler waveform, Ctrl-scroll zooms and ordinary or Shift scrolling pans the zoomed view. The Beat Grid graph accepts the wheel over individual steps.

<a id="s13"></a>
## 13. Keyboard shortcuts

Generated from the same `shortcuts` array that supplies Help. The active panel determines the target. Text entry, native selectors and focused controls can take precedence. The browser or operating system may reserve a function key.

| Action | Shortcut |
|---|---|
| Start audio from the welcome screen | Enter · Space also plays |
| Save in this browser | Ctrl / Cmd + S |
| Undo | Ctrl / Cmd + Z |
| Redo | Ctrl / Cmd + Y or Ctrl / Cmd + Shift + Z |
| Play or pause | Space |
| Stop and rewind | Enter |
| Press the button you moved to | Tab, then Enter |
| Arm recording | R |
| Toggle loop | L |
| Metronome | M |
| Play channels | 1–8 |
| Keyboard and MIDI | F4 |
| Timeline | F5 |
| Beat Grid | F6 |
| Piano Roll | F7 |
| Browser | F8 |
| Mixer | F9 |
| Step graph | Shift + G |
| Channel settings | I |
| Delete channel | Delete |
| Play selected instrument | A W S E D F T G Y H U J K |
| Lower or raise keyboard octave | Z / X |
| Play focused on-screen key | Enter |
| Zoom horizontally | + or = / − |
| Select all, copy, paste notes or clips | Ctrl / Cmd + A, C, V |
| Duplicate notes or clips, paint a row of clips | Ctrl / Cmd + drag |
| Move the view of the Timeline or Piano Roll | Middle button, or V and drag |
| Duplicate clips | Ctrl / Cmd + D |
| Repeat notes or clips to the right | Ctrl / Cmd + B |
| Toggle selection | Shift + click |
| Delete notes, clips or mixer effect | Delete / Backspace |
| Transpose notes by semitone | ↑ / ↓ |
| Transpose by octave | Shift + ↑ / ↓ |
| Quantize notes | Q |
| Set loop region | Shift + drag ruler |
| Type control value | Click its number, or Enter on the control |
| Apply / cancel typed value | Enter / Escape |
| Bypass Piano Roll snap | Hold Alt |
| Note properties | Double-click note |
| Erase steps, notes or clips | Right-click / drag |
| Reset graph value | Right-click |
| Adjust value | Wheel ↑ / ↓ |
| Fine / coarse wheel | Shift / Ctrl or Alt + wheel |
| Fine drag / reset | Shift + drag / double-click |
| Adjust focused knob or fader | Arrow keys · Home / End for limits |
| Linear arrows, ten steps | Shift + arrow |
| Log arrows, fine / coarse | Shift / Ctrl or Alt + arrow |
| Scroll across canvas | Shift + wheel |
| Zoom canvas | Ctrl + wheel |
| Apply or revert BPM | Enter / Esc |
| Close menu or dialog | Esc |
| Show export cancellation choices | Esc during export |
| Return to export | Esc again |
| Help and shortcuts | ? |

<a id="s14"></a>
## 14. Architecture

### Source layout and build

Use Node 24 and npm in the project directory. Run `npm ci`, `npm test` and `npm run build`. The only required build dependency is esbuild 0.25.12. The built `index.html` runs alone without a server, installation or network access. For the Chromium tests, install optional Playwright with `npm install --no-save playwright`. It stays outside the app.

Edit the HTML in `src/index.html`, the styles in `src/style.css` and colours, sizes and fonts in `src/theme.js`. The [architecture guide](ARCHITECTURE.md) maps the source and extension points. `src/main.js` wires startup. `src/core/` owns serializable state, shared limits and descriptors. `src/plugins.js` binds implementations. `src/engine/` handles live and offline audio. Panel installers live in `src/ui/`, IndexedDB and banks in `src/storage/`, and in-page tests in `src/checks/`. Keep `test/` with the sources. The build embeds browser fixtures and worklet text. Rebuild after changes.

`src/core/automation.js` resolves targets, checks points and compiles the active segments. `songScore` merges them with musical events. `AudioEngine.dispatch` uses `src/engine/automation-playback.js` in live and offline contexts. It schedules AudioParam changes without writing to the Project. Effects register existing audio parameters through the third argument to their setter, with an optional conversion function as the fourth argument. Positive log ramps use exponential scheduling. Shifted log axes with a zero use short linear spans.

| Area | Entry points |
|---|---|
| Project and pattern construction | `makePattern`, `createProject`, `programDemo`, `Project` |
| DSP descriptions and defaults | `effectTypes`, `instrumentRegistry` |
| Arrangement | `timeline`, `audibleClips`, `alignSplits`, `songScore`, `scoreEvents` |
| Processing | `InsertEffect`, `MixerStrip`, `MixerEngine`, `Voice`, `Instrument` |
| Samples | `hashAudio`, `sha256JS`, `LibraryStorage`, `buildBank`, `parseBank` |
| Playback | `AudioEngine`, `startTicker`, `refreshFrames`, `cacheScore`, `verifyScore`, `schedule`, `dispatch` |
| Editing | `musicalSnapshot`, `commitEdit`, `restoreMusic`, `travelHistory`, `parameter` |
| Project switching and durability | `showNewProject`, `showProjects`, `openRequested`, `loadDocument`, `saveProject`, `autosave`, `acquireStorage`, `storagePanel`, `projectMigrations`, `validateDocument` |
| Rendering | `exportMemory`, `renderAudio`, `writePCM`, `encodeWav`, `patternMidi`, `songMidi` |
| User reference and tests | `shortcuts`, `legacyFixtures`, `runChecks`, `runTestMode` |

### Rules for changes

- Keep project state serializable. Store plain data and stable IDs. Keep audio nodes, workers, promises, DOM references, device state, abort controllers and play position in runtime objects. Persist library metadata and originals separately. Backup timestamps belong in the IndexedDB `settings` store.
- The database schema is version 5. Stores include `samples`, `originals`, `folders`, `presets`, `projects`, `sessions`, `aliases` and `settings`. Project document version 9 is independent of that schema.
- `src/core/processors.js` defines the four worklet descriptors. The `processor` field names the registered processor. The host derives automation bounds, defaults and choice indices from the same parameters. The esbuild text loader embeds `src/engine/processors.worklet.js` for both kinds of audio context. `macroGraph` in `src/core/automation.js` resolves nested ranges before the final parameter axis is applied. Processors with `alignedDry` deliver a second stereo output from the same delay history as the wet output. The slot uses it as the dry input to the blend.
- Both live and offline playback use the same instrument classes, mixer graph and `AudioEngine.dispatch`. The Worker wakes the main thread about every 25 ms. Audio start times come from the audio clock. The lookahead adapts from 100 to 250 ms. If Worker startup fails, a main-thread interval provides ticks.
- Invalidate the score for structural or timing changes. Live parameter edits can reuse its references. Ordinary playback edits coalesce through an animation frame, with a late-frame fallback from the scheduler. Transport changes that need the previous clock are handled inline.
- Use `engine.change` for live musical edits and `commitEdit` once per completed gesture. Keep the validator and migration table consistent with new saved fields. Register sources and nodes for cleanup.

### Legacy identifiers

A case-insensitive scan of the application for the former name, excluding “impulse”, found exactly these four commented constants.

| Constant | Stored value | Why it remains |
|---|---|---|
| `LEGACY_DB_NAME` | `PulseStudio` | Existing samples, presets, projects and recovery data live here. |
| `LEGACY_FORMAT` | `Pulse Studio` | Accept the previous project tag in files and IndexedDB. |
| `LEGACY_BANK_SIGNATURE` | `PULSEBN1` | Recognize older bank headers. New banks use `CLANKBK1`. |
| `LEGACY_BANK_EXTENSION` | `.pulsebank` | Show older backups in the file picker. |

<a id="s15"></a>
## 15. Adding instruments and effects

Plugins that people open from a file are described in [OPEN-PLUGINS.md](OPEN-PLUGINS.md). Everything else here is compiled with the application. [Your own plugin in five minutes](FIRST-PLUGIN.md) is the quick way to one: `npm run new`, `npm run dev` and `npm run check`. Each plugin is a folder in `src/plugins/`. [Adding a plugin](ADDING-A-PLUGIN.md) has the steps, every descriptor field and the smallest working effect. The folder name becomes the unique `id`. No project can supply an implementation.

Registration supplies `kind`, `version` (defaults to 1), `params`, `presets` and `capabilities`. Each parameter specifies label, min, max, step, default, unit and a linear or log scale, or a list of options. Presets use `{pluginId, name, values}`, validated on read and write. A plugin that changes its presets raises `presetVersion`, and only then do its records carry a `version`.

An optional built-in `migrate(values, fromVersion)` receives a clone of older values and returns current values. Flat instruments receive the channel copy and write back declared keys only. Resolution advances the stored version on success. Missing hooks for older versions, thrown errors, newer versions and unknown IDs leave placeholders. Project validation checks returned parameters.

`src/plugins/chime/` is the example for an instrument: a two-partial bell that needs no changes to the engine, menus or file loader. The shared editor supplies pitch, volume and pan. A one-shot owns its decay. For held notes, see `heldSine` in `src/engine/instruments.js`. `src/plugins/gate/` is the example for an effect with its own worklet, delay and meters.

| Capability | Meaning |
|---|---|
| `sustains` | Boolean or the sampler flag `gate`. Allows a partial gate at a region or clip start. Sampler uses its gate mode. Layers set this to `false` for all target combinations. |
| `pitched` | Participates in pitched MIDI export and startup fallback selection. |
| `layerable` | Allows the instrument as a layer target. Layers themselves are excluded. |
| `refs` | Channel property names containing sample IDs. Used for reference discovery and relinking. |
| `midiDrum` | General MIDI percussion key, or null. |
| `targets` | Expand the target list during MIDI export. |
| `stepGate` | Optional name of the property giving step-trigger length for MIDI. |
| `trim` | Validate sample marker order and mirror the selection when a preset changes playback direction. |
| `startup` | Preferred initial channel. Otherwise the first pitched channel or first channel wins. |

The registry does not invent DSP, a waveform editor, custom routing or validation for arbitrary nested data. A new specialized instrument needs its own class and editor. Introduce explicit schema checks and a migration when its data goes beyond ordinary numeric parameters. Built-in drum synthesis and sampler-specific controls still have dedicated code.

An effect made of browser nodes exports a build function from `engine.js`. It connects `input` to `wet`, and `this.configure` applies saved values using the supplied setter. The host creates controls and handles smoothing, mix, bypass, routing and disposal of nodes registered through its helpers. `buildHighpass` in `src/engine/effects.js` is the shortest one.

An effect with audio code of its own can follow the song and take settings that are no knobs. `src/plugins/stutter/` is the example. A setting that has to jump on the exact sample when it is automated gets `jumps:true`. With `place:true` in its descriptor, `placeAt(frame)` in the audio code says where the song is: the frame of step 0, the frames for each step, the length of a bar and what goes round. `data(values)` in the descriptor turns settings into what the audio code needs. It arrives in the constructor, and after each change in `take(data)`. A panel that gives back `live(state)` gets what the audio code reports while its window is open.

<a id="s16"></a>
## 16. Tests and measurements

The checks lie in `src/checks/` for the page and in `test/` for Node.

### In the browser

On a loopback server open [the test page](http://127.0.0.1:8000/test.html). Add `?test=25` for the checks of one earlier build. In this chapter `?test=N` always means `test.html?test=N`. Allow audio or click the welcome button if prompted. **Tests can make sound.** The page uses a disposable test database, loads embedded songs of builds 5, 6, 8, 9 and 12, runs checks and displays its report. Open `Clankbox.html` to make music. A build writes the same page as `index.html`.

The test database starts with the preceding schema and seeded legacy records. The optional integration probe checks for designated test keys in the original database without writing to it. Ordinary projects are not test inputs. `node test/upgrade.mjs` saves with an earlier build in a browser profile of its own, then opens everything with this one.

Use `?test=9` to run only the four plugin and migration suites. Use `?test=8` for the checks of build 8 plus the 500-edit regression. For normal editing with cache validation, use `?debug`. After committed edits, `AudioEngine.verifyScore()` compares cached frames and events against a fresh timeline in the active playback mode. Mismatches raise “Score cache differs from a fresh timeline.” in the console and an on-screen error. These checks add work on the main thread. Remove `?debug` for ordinary playback. `?debug` also prints a startup report in the console once the first screen is painted and again when audio starts: `usable` is ms from script start to the first painted frame, `pageToScript` is ms from page load to script start, and `steps` and `totals` break the time down. `window.clankerStartup.report()` returns the same object at any time.

`window.__testResults` exposes `current`, `done`, `passed`, `failed`, individual `tests`, `errors`, `metrics` and completed gesture names in `edits`. Wait for `done`. A successful run has zero failures.

### Playwright

Run `npm run test:all` before a build is packed: Node tests, the shipped file, audio references and event traces, then Chrome and Firefox. It skips groups of checks that nothing touched since the previous archive and prints what it skipped and why, the ten slowest checks and the total per browser. Run `npm run test:milestone` for a release: all three browsers, no skips, speed measurements and memory. `npm run test:browser` runs just the browser suites, and `node test/ship.mjs` just the shipped file. Runs use disposable profiles and loopback HTTP. Chrome and Edge use optional Playwright. Stock Firefox uses its own headless process. Set `CHROME_BIN`, `EDGE_BIN` or `FIREFOX_BIN` for custom executable locations. The runner reports skips. Browser golden comparison needs Chrome at 48 kHz.

For focused work use `npm run test:browser -- --browser=chrome --phase=13a`. Use `npm run test:browser -- --golden-only` for audio fingerprints. Add `--only="part of a name"` for a single check. To refresh `test/perf-baseline.json`, run `npm run test:perf`. This runs the 400-clip benchmark in isolation and again within each full suite.

For a standalone Playwright check, the example below also works with an existing server. Use a separate test directory where Node can resolve the optional `playwright` package. The app itself has no Playwright dependency. Start a loopback server on port 8000. Save the example as `verify.cjs` in the test directory. Run `node verify.cjs chrome` or `node verify.cjs msedge` with the corresponding browser installed.

```js
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function verify() {
  const browser = await chromium.launch({
    channel: process.argv[2] || 'chrome',
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required']
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto('http://127.0.0.1:8000/test.html');
    await page.waitForFunction(() => window.__testResults?.done, null, {
      timeout: 360000
    });
    const report = await page.evaluate(() => window.__testResults);
    console.log(JSON.stringify(report, null, 2));
    assert.equal(report.failed, 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}

verify().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
```

<a id="s17"></a>
## 17. Limits and troubleshooting

| Symptom | What to check |
|---|---|
| No sound | Blank Project starts silent. Add a step in Pattern mode or place a clip in Song mode. Start audio, press Space, check the output device, Pattern/Song selection, loop region, master level, mute/solo and routing. Check that a pattern covers the playhead. |
| Missing sounds | Use the same browser profile and address. Restore the library backup and reopen the song. For a lost reference, reimport the same bytes or replace the sampler source or audio clip. |
| This song cannot be saved | One setting in it is broken. The window names the part. Use **Undo** until saving works again. **Save to file** there keeps everything, but that file has to be repaired before it opens. What was saved before stays as it was. |
| Storage full or denied | Use **Save to file** and back up the library first. Inspect the estimate under Projects. Free space or use **Protect my songs**. If IndexedDB is unavailable, imported sounds may be temporary. |
| Another tab owns storage | Export any changes you need, close the writer tab and reload the read-only tab. When upgrading, close older builds that might be holding the database open. |
| Export fails or memory runs low | Try a smaller loop region, a shorter tail, fewer voices or fewer simultaneous effects. Allow the browser to release a cancelled job. The renderer checks the classic WAV size limit conservatively using six bytes per stereo frame. Available memory may be the lower limit. |
| Glitches during playback | Reduce synth unison, polyphony or long reverbs. Keep the tab in the foreground. The engine limits simultaneous voices to 64 and the synth offers 2–24 voices or mono. Referenced sample buffers can exceed the 48 MiB inactive-cache eviction threshold. |
| No microphone or MIDI | Check browser support, device permissions and input selection. Try localhost. Physical MIDI controllers, real microphone capture, platform-specific codecs and non-Windows systems are untested. |
| Missing plugin | Inspect **Browser → … → Plugins**. Open the project in a build with the matching built-in ID and version. Keep a project copy before removing the placeholder. If the song names a file, open that file in the window of the channel or effect. |

| Upgrading from ClankerStudio or Pulse Studio | Save JSON and a bank from the previous app first. Keep the same origin and profile, close other tabs, then open Clankbox. A database upgrade is shared across that origin. An older HTML backup does not reverse the database upgrade. Older builds will not open newly written files. |
| Need a bug report | Choose **Help → Report a problem**, use the same button under Projects, or **Report** in an error message. The file holds the version, the computer, the state of the sound, the last 20 errors and 50 actions, and counts. Without the tick for the song it holds no names, notes, audio, file names or paths. This file is not sent by itself. |

Persistence denial and quota exhaustion were simulated. An actual forced eviction, power loss mid-write, a browser without Web Locks, the Worker failure path, and direct hardware listening were untested. Keep independent backups.
