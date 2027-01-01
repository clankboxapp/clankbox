# Clankbox architecture

The app is a single offline HTML file. Edit the sources and run `npm run build`.
It writes `index.html`, which ships, and `test.html`, the same app followed by
the checks. The bundle is made once and the checks, its last block, are cut out
for `index.html`. The build substitutes named limits into `src/index.html`, bundles the browser
modules and embeds worklet source as text. No modules need fetching at runtime.

`npm run dev` and `npm run check` live in `tools/`. They bundle the same app with `tools/page.js` in memory, write
no page and never touch `index.html`. `bundlePage` in `build.mjs` is the one place both builds share.

## Module map

| Area under `src/` | Responsibility |
| --- | --- |
| `main.js`, `environment.js`, `startup.js` | Connect host callbacks, bind plugins, create the engine, install panels and start drawing. Environment holds storage names and URL flags. Startup is imported first and records the startup timing that `?debug` prints. |
| `core/` | DOM-free project data, validation and migrations, registry descriptors, presets, sample metadata, starter recipes, clip math, automation and history. `limits.js` owns shared capacities. |
| `plugins.js` | Bind trusted instrument classes, editors and effect builders to descriptor IDs at startup. |
| `plugins/` | One folder per plugin: descriptor, engine, audio code and panel. `find.js` lists the folders for the build and for Node. The build fills in `list.js` (descriptors) and `parts.js` (the rest) as plain imports. Gate and Sine chime live here. |
| `core/plugin-info.js`, `core/describe.js` | Facts about the plugins without a folder: group, description, search words, hint, latency. The registry merges them, so shared code reads descriptors only. `describe.js` has the short forms for parameters. |
| `engine/` | Audio clock, voices, instruments, mixer, effects, automation playback, rendering and file encoders. `worklet-source.js` assembles the same code for browser audio and Node comparisons. |
| `core/open-plugin.js`, `engine/open-node.js`, `storage/open-plugins.js`, `ui/open-plugin.js`, `plugins/openInstrument`, `plugins/openEffect` | Plugins that a person opens from a file. [OPEN-PLUGINS.md](OPEN-PLUGINS.md) explains them. |
| `storage/library.js` | IndexedDB transactions, hash identity, sample resolution, decoded cache and banks. |
| `storage/unfinished.js` | A recording that is still running, second by second, in a database of its own. |
| `core/short-link.js`, `ui/short-link.js` | The lock of a short link, and asking the website to keep or give one. Together with `ui/meet.js` and `ui/counter.js`, which sends one word, the only code that sends anything |
| `core/pitch.js`, `core/robot.js`, `core/chords.js` | Tune, on a whole recording: finding the pitch, choosing the notes and moving the voice, the robot voice, and the chords of the song. `ui/tune.js` is its window, `ui/round.js` its two buttons, and the result is a new recording among the takes of the clip |
| `core/meet.js`, `core/qr.js`, `ui/meet.js` | From the phone to the computer: the lock, the QR code, and the two windows |
| `core/late.js` | How late sound is, as the browser states it, up to a limit. One phone stated ten seconds. Everything that needs the output latency asks here |
| `ui/phone-voice.js` | Voice on the phone: the line while it records, its picture in the parts, and the window with Listen, Keep, Again, Earlier and Later |
| `core/stretch.js`, `core/stretched.js`, `ui/stretch.js` | Stretch: another length or pitch as a copy, what a clip remembers of its original, and making all copies again after a change of tempo |
| `ui/loop-length.js` | The choice of bars and tempo that Chop and Stretch share |
| `core/chop.js`, `ui/chop.js` | Chop: finding the hits of a loop, the cuts, the sound of each slice and the notes that play the loop again. The result is an ordinary Drum pads channel |
| `core/voice-take.js`, `ui/voice.js`, `ui/takes.js` | Recording along with the song: where the voice belongs in the Timeline, its file, the lateness of this device, the takes of a clip, and the controls |
| `core/song-link.js` | A song in an address: pack, check, unpack within a limit. No page code, so `test/link.mjs` uses it too. `core/link-parts.js` leaves out what a blank song has, against the frozen `core/link-base.js`. `ui/song-link.js` has Copy link and the song that came with the address. |
| `ui/phone.js`, `ui/phone-pages.js`, `ui/tap-in.js` | The phone, built once and shown instead of `#studio` when the first pointer is a finger and one side of the screen is under 600 px: `#phonePlayer` upright, `#phoneDesk` with the pages Drums, Melody and Song sideways or turned by CSS. Same engine, same Project, same edits through `commitEdit`. Which part repeats on the screen is only a view: `asItCame` puts back what the song said before it is saved or sent. `core/echo.js`, `core/surprise.js`, `core/tap-rhythm.js` and `core/free-name.js` hold what needs no screen, `core/scale.js` guesses the scale for the rows, and `core/keep-note.js` knows the browsers that may lose a saved song. |
| `core/midi-file.js`, `core/midi-song.js` | A MIDI file: read it strictly, then plan the song and make its channels, patterns and clips. Neither knows the page. `ui/midi-import.js` is the window. |
| `core/midi-write.js`, `songMidi` in `engine/export.js` | Writes a MIDI file. `songMidi` goes through the events of `songScore` like `dispatch` in the engine does, and steps with a chance ask the same `stepDraw`. |
| `engine/place.js` | Tells the audio code where the song is, for effects with `place:true`. One message for each Play, jump, tempo change and Stop, the same live and in an export. |
| `ui/curve.js` | The editor for a drawn line: points, bends, pointer, keyboard and what a screen reader hears. Wave Synth draws its LFOs with it, Stutter its lines. |
| `storage/song-file.js` | A song with its own sounds in one file: build, check, add. Laid out like a library backup, `pack` in `library.js` writes both. |
| `core/journal.js`, `ui/report.js`, `ui/problems.js` | Report a problem. The journal keeps errors, actions and faults in memory, at a fixed length. `report.js` makes the text: each part on its own, and a text only comes in when it stands in our own code (`known`). `problems.js` is the window and the error message. |
| `ui/help.js` | The basics, at most 600 words. Longer texts go into docs/GUIDE.md, which the website guide is made from. |
| `ui/projects.js`, `ui/sound-links.js` | Saving, opening and recovery. `work` identifies the session being edited, and `writeCheckpoint` moves unsaved work it would replace to its own key in `sessions`. `writeFile` in `ui/browser.js` returns a name only when the browser confirms the bytes. `sound-links.js` handles missing sounds and links by name. |
| `ui/` | Panel modules plus shared DOM, controls, dock, shortcuts, playhead and history integration. Projects and storage coordinate browser persistence. |
| `engine/status.js`, `ui/status.js` | One account of what the running graph does. Effects and instruments carry `fault` or answer `limits()`, and `playbackStatus` lists them. The Master badge, the Mixer inspector and the Export panel all show that list. |
| `core/step-notes.js` | Rack steps as the Piano Roll shows them. A step note reads and writes its step, so there is one record. `Instrument.stepHold` gives the length. |
| `core/steps-or-notes.js`, `ui/steps-or-notes.js`, `ui/note-box.js` | A channel uses steps or notes in a pattern. `channelState` reads which from the two lists, `channelEvents` lists what plays, for the rack, the Piano Roll, Playlist previews and MIDI. `planNotes` and `planSteps` say what a conversion would change. **Every new command that adds notes calls `gateNotes` first, and one that adds steps calls `gateSteps`.** Recording uses `gateTake` and `convertQuietly`. `note-box.js` draws the notes in the rack. |
| `core/arp.js`, `ui/arp.js`, `ui/live-arp.js` | The arpeggiator of a channel. `playedIn(pattern, channel)` is what a channel plays in one pass of a pattern: its notes, or the hits made of them. Score, MIDI files and the Piano Roll ask only there. `hitNote` gives the key of a hit, for Random by its place in the song. `ui/live-arp.js` does the same for held keys. |
| `core/song-notes.js`, `ui/song-roll.js` | The whole song in the Piano Roll. `songNotes` reads the notes from `songScore`, which also plays the song, so the view follows whatever changes there. `songParts` puts the clips into rows. `ui/song-roll.js` draws them on the canvas of the Piano Roll while `roll.whole` is on and shares its rows, scrolling and zoom. `songEdited` after an edit, or another `engine.scoreTurn`, makes it read the notes again. Drawing alone never does. |
| `core/kits.js` | Complete drum kits: decay, tone and drive for each of our drums. `useKit` changes nothing else in a song. The names are presets of each drum too. `synthKinds` in `core/registry.js` sorts the sounds of the Advanced Synth for the Browser and the phone. |
| `engine/stems.js`, `core/zip.js` | Every channel as a file. `renderAudio` with `job.only` plays the whole song but wires one channel to the mixer, builds only the effects it passes (`tracksOf`) and taps the master before its effects. For Compressors that listen elsewhere a second player with the full song runs beside it (`listenTo`). `core/zip.js` packs without shrinking. |
| `core/routing.js` | One loop check shared by strip outputs, sidechains and file validation, plus the latency sums that align a sidechain. |
| `ui/controls.js` | `parameter` builds every knob and slider. `editable` turns a shown value into a text box, for controls and for other values such as octaves. |
| `ui/example-songs.js` | The two example songs and the first one a visitor hears. |
| `ui/typing.js` | Values typed but not applied yet. `songField` marks a box that applies on `change`, `songDraft` one that applies on Enter. Saving, exporting and switching call `applyTyping` first, and `typing` makes the song count as unsaved. Mark every new box that edits the song. |
| `ui/oscillators.js`, `ui/envelope.js` | Triple Osc and FM Duo windows. Triple Osc shows its reference controls only. `channelSettings` opens the envelope, filter, pitch and note controls in the same dialog. `levelText` in `ui/controls.js` shows the Master as a percentage. `lineUnit` in `ui/piano-roll.js` gives the Line snap. |
| `ui/eq.js`, `ui/dynamics.js` | Studio EQ graph and rows. Meters for every effect with `meters`, sidechain choices and the kick preset. |
| `engine/processors.worklet.js` | Each DSP class is a plain object. `host()` registers it on the audio thread, and the Finisher runs several in a row. |
| `core/pads.js`, `engine/pads.js`, `ui/pads.js` | Drum pads: kit data and factory kits, voices with choke groups and layer choice, and the floating panel. |
| `RawOscillators` in `processors.worklet.js` | Triple Osc for every new channel (HQ is a hidden value of converted songs). A constant source opens each voice, so nodes for later notes cost nothing until then. With the Volume envelope off, its value drops to zero on the frame of the note-off and the generator fades over 2 ms. With the Filter off there is no filter node. `test/raw.mjs` runs the same code in Node. |
| `core/hexa.js`, `core/hexa-voice.js`, `engine/hexa.js`, `ui/hexa.js` | Hexa Synth. `core/hexa.js` holds the parameters (flat numbers plus `data` fields: harmonics, articulations, the matrix and the patch info, each checked by its own validator), operator tables, harmonic editor helpers and presets. `core/hexa-voice.js` turns a channel and a note into processor options (pure, runs in Node). `engine/hexa.js` starts one `clankerstudio-hexa` worklet node per note, opened by a constant source like Triple Osc. The voice preallocates everything and takes its chorus and Global phase clock from the song position, so live and offline match. `test/hexa.mjs` runs the processor in Node. Data edits replace the array or object, never change it in place, so undo snapshots stay intact. |
| `core/cycles.js` | Single-cycle shapes for Triple Osc: resampling, the text stored in a song and its harmonics. |
| `checks/` | In-page regression suite and live versus offline processor checks, only in `test.html`. `main.js` is the entry and lists the check files, `groups.js` says which checks a phase may skip. `trace.js` records every hit, and its `scheduleOnly` stops an export before the audio is rendered, for checks that only ask what would play. The app offers `testHost` in `environment.js` for the few hooks they need. The external runners and reference data live under `test/`. |

## From edits to audio

1. Panels edit the serializable `Project` from `core/project.js`. Commit one
   musical gesture through `ui/history.js`. Keep nodes, decoded audio, layout
   and transport position out of saved songs. Loading validates a copy and
   builds a fresh graph against the unlocked context.
2. `core/clips.js` builds the timeline and score. `core/automation.js` resolves
   stable targets, macro routes and lane segments. Structural edits invalidate
   the cached score. The worker wakes the scheduler, while the audio clock
   determines event times.
3. Live playback and `engine/export.js` share `AudioEngine.dispatch`.
   Instruments trigger voices into channel buses. Inserts feed routed strips,
   sends and Master. `automation-playback.js` schedules parameter changes.
   Offline rendering uses a separate context and the same graph before PCM
   encoding. A pattern as MIDI reads its events directly, a song reads `songScore`.

## Where to extend

- **Plugin** — Add a folder in `plugins/`, see
  [ADDING-A-PLUGIN.md](ADDING-A-PLUGIN.md). Plugins without a folder are
  declared in `core/registry.js` and `core/processors.js`, described in
  `core/plugin-info.js`, bound in `plugins.js` and built in `engine/`.
- **Look** — Colours, sizes, corners and fonts are named in `theme.js` under
  `src/`. The build turns them into the variables that `style.css` uses, and
  canvases import them. Fonts, their licences and the logo are in `brand/`.
  Any other colour code or font size fails `test/look.test.js`.
- **Panel** — Add markup to `index.html` under `src/`, a module under `ui/`
  and an installer call in `main.js`. Register dock and shortcut behavior in
  `ui/dock.js`, `ui/shortcuts.js` and `ui/help.js`. Defer cross-panel work
  until installation to avoid reading uninitialized module bindings.
- **Automation target** — Define the ID, admissible keys and axis in
  `core/automation.js`. Attach the target to its control, check macro choices
  and connect the parameter in `engine/automation-playback.js` or the effect
  builder. Verify seek, stop and an offline region starting inside the lane.

Two hooks help instruments that hold sounds or several outputs. A descriptor's
`sounds(c)` lists every sample slot, which `sampleRefs`, relinking, credits and
the cache use. `outputs(c)` lists extra mixer strips. The engine gives each one
a bus that follows the channel's volume, pan, mute and automation.

Keep existing project keys compatible. See [MANUAL.md](MANUAL.md) for complete plugin
examples, limits, test commands and browser behavior.

## Old names that stay on purpose

The app was called Pulse Studio, then ClankerStudio, and is called Clankbox
since Phase 26. These names were not changed. Do not tidy them up.

| Name | Where | Why it stays |
| --- | --- | --- |
| `PulseStudio` | Browser database | A new name would open an empty database and hide saved songs |
| `ClankerStudio-writer-…` | Web lock | Keeps a tab of an older build and one of this build from writing at once |
| `clankerstudio.dock`, `clankerstudio.dock.glow`, `clankerstudio.dock.theme`, `ClankerStudio.hallAdvanced`, `ClankerStudio.padsAdvanced` | Browser settings | The choice would be lost |
| `clankbox.keepNote` | Browser setting, new in 1.1 | The note about lost songs would come a second time |
| `clankbox.phone.left` | Browser setting, new in 1.2 | The song as it was when somebody left the page on a phone, until the database has it. Throwing it away could lose the last edit |
| `ClankerStudio`, `Pulse Studio` as `format` | `core/format.js` | Older songs must open |
| `CLANKSG1` | `environment.js` | Saved `.clankbox` files begin with it |
| Backup signatures and `.clankerbank` | `environment.js`, `storage/library.js` | Older backups must open, and older builds read new ones |
| `clankerstudio-…`, `ClankerStudioCrusher` | Audio processors | The locked hashes cover them |
| `application/x-clankerstudio-…` | Drag types | Never shown |
| `rack`, `arrange`, `playlist`, `pat`, `song` | IDs, modules and the saved keys `playlist` and `mode` | `playlist` and `mode` are in every saved song. The rest is never shown |
| Author “ClankerStudio” on starter sounds and presets | Songs saved earlier | Saved text is never rewritten |
