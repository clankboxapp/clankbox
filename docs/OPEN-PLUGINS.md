# Open plugins

Two plugin kinds, **Open instrument** and **Open effect**, play free plugins that a person opens from a file (`.wclap.tar.gz`, the CLAP interface as WebAssembly).
The rules: only the person loads one, from a file. A song names it and never brings it along, and nothing fetches one. The window is ours, the plugin's own page never runs.
No plugin of others is packed into Clankbox, and we recommend none.

## Where things are
- `src/core/open-plugin.js` – what a song says about a plugin: name, author, licence, CLAP ID, size and SHA-256 of the file, knob values, state as text (1 MB at most). Never the file, never an address.
- `src/plugins/openInstrument/audio.worklet.js` – the host, and the two processors of the sound thread. It gives a plugin its own memory and nothing else: no files, no network, no page.
- `src/engine/open-node.js` – one node for each plugin. Everything reaches it together with a small node of its own (see the comment there).
- `src/storage/open-plugins.js` – unpacks a file, tries it in a worker (10 seconds at most), keeps it in the browser's storage, and the "on trial" note.
- `src/ui/open-plugin.js` – the window. The plugin's own page is never shown.
- `src/checks/open-plugins.js`, `test/open-plugins-checks.mjs`, `test/open-plugins-real.mjs` – the checks. The plugin files stay outside the project:
  `PLUGINS="folder with openrb-bass.wclap.tar.gz and basics.wclap.tar.gz" node test/open-plugins-checks.mjs chrome,edge,firefox`

  With `BIG="a large plugin file" SOUNDS="a.fxp|b.fxp"` and "Clankbox large plugin" as second argument it also tries a large one. `BIG=… node test/open-plugins-real.mjs chrome big` does so on the page itself.

## The same at every start
A plugin with chance or waves of its own would sound different at every Play. So the host answers its question for chance the same way
every time, keeps a copy of the plugin's memory from right after loading, and puts it back when the song starts, with the knobs of now
(`mark`, `renew`). Live and in an export the plugin then stands still until the song's first frame. This costs about 7 ms at Play for a
plugin of 42 MB. All plugins of one kind share the copy of the first moment, and each keeps only the pieces its own sound changed (`mark`).
WebAssembly memory can grow but never shrink, and a plugin that is put back forgets what it had grown by. So it gets 16 MB to spare
before the copy is made. Without that, its memory grows with every Play.

## The sounds of a plugin file
FXP files in the archive are the plugin's sounds. What stands behind their first 60 bytes is its state. `readSounds` collects them and takes
their folders as categories, they are kept packed beside the plugin, and `src/ui/open-sounds.js` is the list. A chosen sound goes into the song as state.
Only one of nine sounds of the large plugin names its quick knobs (M1 to M8). For the others the window shows the usual ones, cutoff to volume.
Those eight knobs report a wrong place and the right number in words, see `knobs()` in the host.

## Tempo and automation
`song()` in the host fills the CLAP transport from the same places that Stutter follows. A knob that gets an automation clip takes one of eight
places, `move1` to `move8`. These are ordinary parameters from 0 to 1, so clips, macros and Undo need nothing new, and `moves` says which knob
each one is. The values are read every 128 samples counted from the start of the song, and so they are the same live and in an export.

## Licence and notices
`readTexts` collects the licence, notices and third-party texts of the file and keeps them beside the plugin. Pages become plain text and nothing in them runs.
The button "Licence" shows them. Where a file brings none along, the window says so.

## Several plugins in one song (28 December 2026, Ryzen 5 3600, Chrome)
Chords of four notes, eight sounds of the large plugin in turn. Share of the time that the sound thread has:

| What plays | Share |
|---|---|
| One of them, by sound | 1 to 10% |
| 2, 4, 8, 16 together | 10%, 17%, 42 to 45%, 107 to 109% |
| Four of our Hexa Synth, Wave Synth, Advanced Synth, Triple Osc | 16%, 10%, 8%, 6% |

Live, 12 play without falling behind, also with Chrome on one core. At 14 the sound starts to fall behind on one core, at 16 everywhere. So **about four should play on a
computer three times slower**. That is calculated, not tried on one. Eight need about 2 GB of memory with the browser. From file to list takes 1 s, on one core 1.2 s, far from the limit of 10 s.

A closed plugin must drop its memory by itself (`take('close')`). The browser kept closed nodes, so every opening of a song with four large plugins left 270 MB, and after a
while the page crashed. `test/open-plugin.test.js` looks after that.

## Pitch between two keys
There is no way that all plugins understand: of two that we tried, one ignored tuned notes and bends, the other only took bends, by a range that each of its sounds sets for itself. So whole keys go to the plugin with
the note, and for the rest it calculates at a sample rate that is a little off (`tune` in the host) and is heard at the real one. That is exact in any plugin. Its own times get up to 3% longer or shorter by it, and the song's clock
is set against it, so everything that follows the tempo stays in time. `tone()` in `open-node.js` asks for the pitch with every note. A Layer hands its pitch on with the note, and there it is rounded.

## Plugins that play or change notes
`onlyNotes` in `src/core/open-plugin.js` knows them by their kind (`note-effect`), or because they send no sound out. A file that has nothing else is refused and not kept.

## What is missing
- Plugins that read files of their own (presets, wavetables). The host says "no such file".
- A knob that changes other knobs inside the plugin: the window does not hear of it.
- A real slow computer (above is an estimate), and Safari on a computer.
- Phones play no plugins from a file. A song that has some says "Needs your computer" there, keeps them as they are, and plays the rest (`src/ui/projects.js`).
- The library backup leaves plugins out and says so.
- Automation of knobs that are lists. They have no menu.
- The author is who the plugin itself names. Nobody checks that.
