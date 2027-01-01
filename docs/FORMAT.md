# The song format · v9

Version 9 is **locked** since Clankbox 1.0. [What that promises](#the-promise) comes first.
The code is `src/core/format.js` (what a file says about itself), `src/core/validation.js` (limits, older formats) and `src/core/limits.js` (numbers).

This document and the tables in [FORMAT-PLUGINS.md](FORMAT-PLUGINS.md) are enough to write a song that opens. [FORMAT-EXAMPLE.json](FORMAT-EXAMPLE.json) is one that
was written from them.

## The promise

- Every later Clankbox opens v9 songs.
- A field never changes its meaning, its unit or its default.
- A new feature is listed in `needs`. A build without it refuses the song plainly, says which version it needs and changes nothing.
- The same holds for `.clankbox` files of version 1: every later Clankbox opens them, and a build that cannot read a newer one says so.

[After the lock](#after-the-lock) has the details. The tests keep one song that uses every field (`test/locked/v9.json`) and one song with a sound (`test/locked/song.clankbox`). Neither is ever written again.

## How to read this

A song is one JSON object. Positions and lengths count **steps**. Sixteen steps are a whole note, so 4/4 has sixteen steps in a bar. Levels are plain
factors (1 is unchanged), pan runs from −1 to 1, colours are `#rrggbb`, names have 1–1,024 characters, IDs are whole numbers from 1 to
9,007,199,253,740,990. Only the ID of a sound is text: 1–1,024 characters, and a number is refused. Switches are `true` or `false`.

**IDs** are unique in their list: channels, patterns, notes of one channel in one pattern, macros of a channel, clips. IDs of effects are unique in the whole song.
Two effects with one ID still open: the later one gets a new ID and a message names it. Any other double ID is refused. Opening never changes another ID. New items get an ID
that is free in the whole song, and stay in the lower half of the range as long as they can.

**Fields that may be missing.** Every field in this document must be in the file, except the ones listed here:

| Field | Missing counts as |
|---|---|
| `rootNote`, `size`, `hash`, `original` of a sound | not known |
| `offset` of an automation clip. When it is there it is 0 | 0 |
| `follow` of an audio clip | not the right piece of a split |
| `preset` of a channel whose settings lie on the channel | no preset |
| `o1Cycle`, `o2Cycle`, `o3Cycle` of Triple Osc | no Custom shape |

**A field that is added after the lock counts as its default when it is missing.** A v9 song without it stays a whole v9 song.

## The file

| Field | Contents |
|---|---|
| `format` | `Clankbox`. `ClankerStudio` and `Pulse Studio`, the earlier names, also open |
| `version` | `9`. Versions 1–8 open and become 9 |
| `madeBy` | The build that made the song, such as `1.0`, `1.0.1` or `28.3`. A zero in the third place is left out. Builds before 1.0 left out every zero at the end and wrote `27` for 27.0. The numbers started again with 1.0, which came after 28.3, so do not compare them to find the newer build. Songs from before v9 say `format 3`, since they never named a build. Another program writes its own name. 1–1,024 characters. Never changes |
| `savedBy` | The build that last saved it, in the same way |
| `needs` | Features the song uses that v9 does not have: up to 100 of `{feature, build}`, with the first build that has it. In 1.4 there is one, for a song in which an arpeggiator is on: `the arpeggiator (open clankbox.app for the newest version)`, build 1.4. Builds without a feature show its name, so it also says where to go |
| `name` | Name of the song. Any length, but not only spaces |
| `project` | The song itself, below |
| `samples` | One entry for each sound it uses: `id`, `name`, `author`, `source`, `licence` (`unknown`, `CC0`, `CC-BY`, `own`), `tags` (a list of texts), `rootNote` (0–127 or null), and where known `size` in bytes, `hash` (SHA-256) and `original` (`id`, `name`, `size` of a sound that a link by name replaced). `author` and `source` may be empty. The audio is not in the file. A sound that is missing in the browser is silent until it is linked |

**A build that meets a need it does not know opens nothing.** The open song stays, and the message names the version: *This song needs Clankbox 31 or
newer, because it uses tempo-map.* A file with a higher `version` is refused the same way. A plugin that is not installed is not a need: its channel
or slot stays as a placeholder with its settings. The channel is silent, the effect lets the sound through. A plugin in a version above the installed one is treated the same way,
and the message says which build saved the song and that a newer Clankbox is needed.

## The song (`project`)

| Field | Contents and limits |
|---|---|
| `tempo` | Whole number, 40–300 BPM |
| `numerator`, `denominator` | 1–16, and 2, 4, 8 or 16 |
| `swing` | 0–1. Delays every second step, at 1 by half a step. What lies between two steps moves in proportion. The pairs count from the start of the song, also in a loop region. See Swing below |
| `mode`, `loop`, `pattern` | `pat` or `song`, on or off, ID of the pattern in view |
| `channels` | At least one. The order is the order of the rows |
| `patterns` | At least one |
| `playlist` | `tracks` (exactly 16), `clips`, `region` (two whole steps, 0–1,000,000, second one later), `useRegion` |
| `master`, `mixer` | Strip 0, and exactly 20 strips in order: 1–16 are inserts, 17–20 are the returns of sends A–D. **17–20 stay the returns for good.** Strips that come later count on from 21 |
| `metro`, `metroVolume`, `preview`, `performance` | Screen choices: metronome (a switch) and its level (0–1), preview level (0–1), and `octave` (whole, −1–8), `velocity` (0.01–1), `quantize` and `countIn` (switches) |

Screen choices are saved and come back, but changing one is not a change to the song. It does not mark the song as unsaved and Undo skips it. Panel
layout and zoom belong to the browser and are not in the file.

**Channel.** `id`, `name`, `color`, `volume` (0–1.6), `pan`, `mute`, `solo`, `pitch` (−36–36 semitones), `route` (strip 0–16), `targets` (IDs a Layer
plays, a list that is empty on others), `macros` (up to 4), `preset` (the name of the last preset, any length, may be empty), `type`, `pluginId` and `pluginVersion`, then the
settings of the instrument, and `app`.
- **The plugins, their versions and every setting with its limits, unit and default are in [FORMAT-PLUGINS.md](FORMAT-PLUGINS.md).** All settings must be there. They lie directly on
  the channel, or in one object that the table names: `synth`, `kit`. In a name such as `amp.attack` or `oscillators.0.wave`, `amp` is an object and `oscillators` a list, of 3. `lfos` is a list of 2.
- A Sampler also has `sampleId`, the ID of its sound, which it must have (null or an empty text is refused), the trim points and `zones` (up to 128: `sampleId`, `low`, `high` and `root`, all keys 0–127, `low` not above `high`). `start`, `end`, `loopStart` and
  `loopEnd` are **seconds** of the sound, with 0 ≤ `start` ≤ `loopStart` < `loopEnd` ≤ `end`.
- A Triple Osc cycle is `""`, or a name of 1–60 characters without a colon, a colon, and 1,024 samples as 16-bit little-endian numbers in Base64.
- A table of Wave Synth is `""`, or a name of 1–60 characters without a colon, a colon, the number of its cycles (1–32), a colon, and 1,024 samples for each cycle as 16-bit little-endian numbers in Base64.
  `Own` without one plays the table Basics. An LFO shape is a list of 1–32 points `[x, y, bend]`: `x` from 0 to 1, never falling, the first 0, `y` and `bend` from −1 to 1. The line from one point to the next is
  `y + (next y − y) · (1 − (1 − t)^(1 + 4 · bend))`, or `t^(1 − 4 · bend)` for a negative bend, and the last point leads to the first at `x` 1. Connections are up to 24 of `{from, to, amount}`, no pair twice,
  `amount` from −1 to 1. `from` is `e1`–`e3` (envelopes), `l1`–`l3` (LFOs), `vel`, `key` or `rand`, `to` one of `aPos`, `aLevel`, `aPan`, `aFine`, `aSemi`, `aDetune`, `bPos`, `bLevel`, `bPan`, `bFine`, `bSemi`, `bDetune`, `subLevel`, `noiseLevel`, `noiseTone`, `f1Cut`, `f1Res`, `f1Drive`, `f2Cut`, `f2Res`, `f2Drive`, `vol`.
- `patterns` of the effect Stutter, since 1.5, is a list of exactly 12 patterns `{time, level}`. Both are lists of 2–72 points `[x, y, bend]` as in an LFO shape, with `y` from 0 to 1, the first `x` 0 and the last 1. In `time` no point
- `openInstrument` and `openEffect` (since 2.0) play a plugin that a person opened from a file. The song holds neither the file nor an address, so a program without that file keeps everything as it is and stays silent there (an effect lets the sound pass).
  `plugin` is `null` or has exactly: `sha` (SHA-256 of the file), `file` (its name), `size` in bytes, `id` (CLAP ID), `name`, `author`, `licence`, `late` (its delay in samples, 0–96000), `whole` (false when its own data did not fit) and `sound` (name of the chosen sound, may be empty).
  `knobs` is a list of up to 4,096 pairs `[ID, value]`. `state` is the plugin's own data in base64, up to 1 MB. A program that opens the song gives the plugin its `state` first and then the `knobs`.
  `moves` lists up to 8 automated knobs, each `null` or `[ID, name, lowest, highest, whole steps]`. `move1` to `move8` are their places from 0 to 1, and they count instead of the value in `knobs`.
  lies above the diagonal (`y` ≤ `x`): at `x` of a round the sound from `y` of the same round is heard. `level` is the volume. A round lasts `length` and begins with the bars of the Timeline.
- Hexa Synth has settings that are records. A patch note is `name` and `author` (up to 60 characters) and `comments` (up to 1,000). Harmonics are `a` and `p`, the level and the phase in turns
  of harmonics 1–128, each 0–1. `fm` and `rm` hold 6 × 6 numbers, one row for each operator that receives: `fm[target · 6 + source]`, counted from 0. `send` is operator 1–6 into the filter.
  `mpan`, `mfx` and `mout` are pan, chorus and output of operators 1–6 and then the filter.
- An articulation is `env`, `lfo` and six curves, `key`, `vel`, `mx`, `my`, `rand` and `uni`. `low` is 0 for `Vol` and −1 for the others.
  `env`: `on`, `att`, `dec`, `sus`, `rel` (0–1), `t` (4 times in seconds, 0–60, the first 0, never falling), `y` (4 levels, `low`–1), `s` (the point that is held, 0–3, or −1 for none).
  `lfo`: `on`, `spd` (0–1), `tens` and `sk` (−1–1), `pw` (0.02–0.98), `t` (2 times in seconds, the first 0), `y` (2 levels, 0–1). A curve: `on` and `y` (5 levels, `low`–1).
  At rest: every `on` is false, `env` has 0.5 four times, `t` [0, 0.01, 0.3, 0.6], `s` 2 and `y` [0, 0.5, 0, 0], or [0, 1, 0.8, 0] for `Vol`. `lfo` has `spd` 0.5, `tens` 0, `sk` 0, `pw` 0.5, `t` [0, 0]
  and `y` [1, 1]. Curves are 0 at every point, or 1 for `Vol`.
- `app` holds everything the app adds to a channel after v9, so that a new field can never clash with a setting of a plugin. Fields that were there
  before stay where they are. An untouched channel has it empty.
  `arp`, since 1.4, is the arpeggiator: `{on, mode, rate, octaves, gate, swing}`. `mode` is "Up", "Down", "Up and down", "As played", "Random" or "Chord".
  `rate` is "1/4", "1/8 D", "1/4 T", "1/8", "1/8 T", "1/16", "1/16 T" or "1/32", which is 4, 3, 8/3, 2, 4/3, 1, 2/3 or 1/2 steps. `octaves` is a whole number 1–4, `gate` 0.05–1, `swing` 0–1. The notes of the pattern
  are the ones that were written, not what it plays. It is there once somebody used it, and is a need only while a channel has `on`. `core/arp.js` is the rule for what it plays.
- A Layer (`layer`) plays every channel in `targets`. A Layer cannot be one of them.
- A macro has `id`, `name`, `value` (0–1) and up to 8 `mappings`: `target`, `min` and `max` (0–1, `min` not above `max`) and `invert`. A destination has one mapping only. Macros may move macros,
  but not in a circle.
- A `target` is `kind` (`channel`, `effect` or `strip`), `id`, `key`, and `pluginId` except on a strip. `key` is `volume` or `pan` of a channel or strip, `macro.` and the ID of a macro of a channel,
  `send0`–`send3` of an insert, `mix` of an effect, or a setting that the tables mark *yes*. Any other `key` of a channel or effect: an automation clip on it opens, moves nothing and is saved
  again, a message names it, and the setting keeps its own value. A macro on it is refused. On a strip every other `key` is refused.
- A value from 0 to 1 in a macro or an automation clip runs over the limits of its target: `min + v · (max − min)`, or for a `log` setting `min · (max / min)^v`. Where `min` is 0, a `log` setting has the
  step `s` in place of it: `s · ((max + s) / s)^v − s`. A channel and Master volume run to 1.25 here, strips to 1.6, sends and `mix` from 0 to 1.
  That a channel and Master stop at 1.25, although their `volume` goes to 1.6, is on purpose. It can be widened later, with a need.

**Pattern.** `id`, `name`, `color`, `length` (8, 16, 32, 64, 128 or 256), `tracks` and `notes`, each with one list for every channel ID.
- A step has `on`, `velocity` (0–1), `pitch` (−24–24 semitones from key 60) and `chance` (0–1). A list has exactly `length` steps. Both lists are there for every channel, also when it is silent.
- A note has `id`, `key` (0–127, 60 is middle C), `start` (0–256), `length` (0.000001–256), `velocity` (0–1) and `pan`. Fractions are allowed, except in `key`. A channel may have steps and notes, and both play.

**Clip.** `id`, `type`, `track` (0–15), `start` and `offset` from 0, and `length` from 0.000001, up to 1,000,000 steps.
- `pattern`: `patternId`. Start, length and offset are whole. A clip longer than its pattern repeats it. `offset` is where in the pattern it starts.
- `audio`: `sampleId`, `name`, `syncTempo`, `sourceBpm` (40–300) and, on the right piece of a split, `follow`, the ID of the left one. Since 1.6 also `takes`, since 1.7 also `stretch` and `timing`, see below. `length` and `offset` are
  seconds of the sound, not steps. Its start may lie between steps. With `syncTempo` it plays at `tempo` / `sourceBpm` times its speed, from half to double.
  Opening a song, and every change of tempo, sets the `start` of a clip with `follow` to the end of its left piece. A `start` in the file that differs is not used. `follow` is dropped, and `start` stays,
  when the left piece is missing, is no audio clip, has another sound that is in neither clip's `takes` (for a clip with `stretch` its sound is `from`, since 1.7), or lies on another `track`. When pieces follow each other in a circle, only one of them loses `follow` and stays: take the first clip in the list
  that is in the circle or leads into it, go from left piece to left piece, and it is the last one before the circle closes. The others are placed after it as usual. A message names the clip that lost `follow`.
  `takes` is a list of up to 64 sound IDs to choose from. The chosen one is in `sampleId`, and only that one sounds. All of them begin at the same moment, so `offset` and `length` fit each, unless `timing` says otherwise. The list changes no sound, so it has no entry in
  `needs`: an older version plays the chosen take, names the field in a message and keeps it, but its song files hold only the chosen sound. When `sampleId` is not in the list, it counts as one more take.
  `stretch` is there when `sampleId` is a copy that was made longer, shorter, higher or lower: `from`, the ID of the original sound, `speed` (0.5–2), how fast the copy is against it, `pitch` (−12–12 whole
  semitones), `way`, a word for how it was made (`beat`, `chords` or `voice`; any other is kept), and `tempo` (40–300), the tempo of the original, only when the copy is meant to fit the tempo of the song. It fits while `tempo` · `speed`
  is the `tempo` of the song. `offset` and `length` are seconds of the copy, and `speed` times as many of the original. `takes` belong to the original, which is then the chosen one. The field changes no sound, so it has no entry in `needs`: an older
  version plays the copy, names the field in a message and keeps it, but its song files do not hold the original. Whoever gives the clip another sound removes the field.
  `timing` is a list with an entry for every take that is not simply as long as a plain recording: `take`, its ID, `long` (1/64–64, 1 when it is missing), how many seconds it plays for each second of a plain one, because it was sung to a stretched
  one, and `copy` and `stretch`, only together, for a take that was stretched and does not play now: the `sampleId` and the `stretch` it gets back when it is chosen. `stretch.from` is then `take`. For the chosen take only `long` counts. To go from
  one take to another, bring `offset` and `length` to the original (`speed` times, with `stretch`), divide them by the `long` of the old take, multiply them by that of the new one, and divide them by its `speed` when it has a `copy`. `start` stays.
  The field changes no sound, so it has no entry in `needs`.
- `automation`: `target` and 2–256 `points`, each at a later step: `step` within the clip (0–`length`), `value` (0–1), `curve` (`linear` or `hold`, the way to the next point).

**Strip.** `id` (its number), `name`, `color`, `volume` (0–1.6), `pan`, `width` (0–2, 1 is unchanged), `mute`, `solo`, `invert`, `output` (0–16 for an insert, without a loop, and 0 for the
others), `sends` (exactly 4 levels, 0–1) and `slots` (exactly 6, null or an effect). Master also has `pitch` (−12–12 semitones). An effect has `id`, `type`, `pluginId`, `pluginVersion`,
`bypass`, `mix` (0–1) and `values`, an object with its settings. The key input of a Compressor may not close a loop either. A Timeline track has `name`, `color`, `mute`, `solo` and
`route` (0–16), where its audio clips play.

Data may nest 25 levels deep. The names `__proto__`, `prototype` and `constructor` are refused.

## Unknown fields

The rule is the same on the file, the project, channels, `app`, patterns, steps, notes, clips, points, tracks, strips, effects, their settings, macros,
targets, pads, sounds and the curves inside Hexa Synth settings:
1. It opens, and the field stays on its object. The app does not use it.
2. A message names each one when the song opens: *channel · swell (3×)*.
3. Every save writes it back unchanged. It leaves the song only with its object, when that is deleted or replaced by a new one. A copy of the object
   has a copy of the field.

So a field that changes the sound must come with an entry in `needs`. One that does not may be added without. Settings of a plugin that is not
installed are kept too. The message then names the plugin and not its fields.

## Swing

Steps 0 and 1 are a pair, 2 and 3 the next, and so on. The first step of a pair starts on time and lasts `1 + swing / 2` steps. The second one lasts the rest, `1 − swing / 2`.
What lies between two steps moves in proportion. Audio clips and automation do not swing.

- **A loop region keeps the pairs of the song.** One that starts on an odd step starts inside a pair, so its first step sounds `swing / 2` of a step after the start, in every pass, as it does in
  the full song. What does not swing starts at once.
- **The end cuts a pair** when a song or a region ends on an odd step, counted from the start of the song. The last step is then straight, so that everything fits before the end. A note that lasts to the end of a region ends exactly there.
- A song's hits fall on the sample nearest to their time, counted from the start of the song. A region begins on the sample where the full song has its first step, so both have the same samples.

## Random results

Everything random depends on where it is in the song and on IDs, so every playback, export and reopening gives the same. All numbers are whole and
32 bits wide. An ID or `place` above 4,294,967,295 counts by its lowest 32 bits, the remainder after dividing by 4,294,967,296. **Nothing on one channel changes a random result on another.** `place` is the start in steps × 4,096, rounded. `clip` is 0 in Pattern mode.

**Steps count from the start of the song**, also in a loop region, so the first pass of a region equals the same bars of the whole song. Later passes count on: the second pass of a region
of 32 steps from step 16 has the places from 48, so it differs, and so on. An export holds the first pass. In Pattern mode the pattern repeats in the same way from step 0.

    hashOf(a, b, …):  x = 0x9e3779b9
      for each number n:  x = (x ^ n) · 0x21f0aaad;  x ^= x >>> 15;  x = x · 0x735a2d97;  x = (x ^ x >>> 15) + 0x9e3779b9
      the result is mix(x)
    drawFor(a, b, …) = hashOf(a, b, …) / 2^32
    mix(x):  x = (x ^ x >>> 16) · 0x7feb352d;  x = (x ^ x >>> 15) · 0x846ca68b;  x ^ x >>> 16, unsigned
    next(x):  x = x · 1664525 + 1013904223;  the result is x / 2^32
    step(x):  y = x + 0x9e3779b9;  y = (y ^ y >>> 16) · 0x21f0aaad;  y = (y ^ y >>> 15) · 0x735a2d97;  the result is (y ^ y >>> 15) / 2^32

| Result | Formula |
|---|---|
| Does a step with a chance play | `drawFor(place, pattern, clip, channel, step number) < chance` |
| Which sound a pad picks | `drawFor(place, pattern, clip, channel hit, 0 for a step or 1 for a note, step number or note ID, channel of the pads, pad number)` |
| `seed` of a note | `place ^ pattern · 65537 ^ clip · 32771 ^ note ID` |
| `seed` of a step | `hashOf(place, pattern, clip, channel, 0, step number)` |
| Which layer of a pad that is, of `n` | With `Random` it is number `floor(result · n)`, from 0. With `Random without repeat` it is `floor(result · (n − 1))`, plus 1 when that is not below the last one played. The first hit goes as `Random`. `Cycle` takes them in turn. `Off` plays every layer whose range holds the velocity, rounded to whole percent |
| Start of the noise in Advanced Synth, in seconds | `step(seed)`. Where a Layer plays the channel, `step(seed ^ channel · 0x45d9f3b)`. Then down to a whole sample |
| `voice` | `seed ^ channel · 0x45d9f3b ^ key · 65537` |
| Triple Osc, start of oscillator 1, 2 or 3 in turns | `Randomize · next(mix(row))` with `row = voice ^ number · 0x9e3779b9`. With HQ on it is rounded to sixteenths. Shape Noise starts from `mix(0x6c8e9cf5 ^ row)` |
| Triple Osc, Noise with HQ on | `next` goes on after the start of the oscillator: `floor(4 · next)` picks one of 4 tables, and `floor(length · next)` the sample it starts at |
| Hexa Synth, random amounts | `next` again and again, from `mix(voice ^ 0x5bd1e995)`. One number each for Pan, Volume, Pitch and Phase of operator 1, then of 2–6, then cutoff and resonance, also where the curve is off |
| Hexa Synth, envelope variation | `next` again and again, from `mix(voice)` |
| Hexa Synth, noise of operator `o` in unison voice `v`, both from 0 | `next` from `voice ^ (6v + o + 1) · 0x9e3779b9`, or from 1 if that is 0. Each result `r` is the sample `2r − 1` |
| Wave Synth, starts and Random | `next` from `voice`, the first four results left out. Then one for each unison voice of oscillator A, then of B: it begins at `result · Random` of its cycle. The next result `r` is the source Random, `2r − 1` |
| Wave Synth, noise | From the state `s` after that: left from `s`, right from `s · 48271`, both with the lowest bit set. Each step is that of `next`, read as a signed number and divided by 2^31 |

**Tables of noise.** Each sample is `2r − 1` with the next result `r` of `next`. They are made at the sample rate that plays, so an export at another rate has other noise of the same kind.

| Table | Length | Starts from |
|---|---|---|
| Drums and Advanced Synth, one table. A drum plays it from its first sample | 2 s | `0x51554c53` |
| Triple Osc with HQ on, tables 0–3 | 2 s | `mix(0x6c8e9cf5 ^ table)` |
| Room reverb, left and then right in one run. Sample `i` of `n` is multiplied by `(1 − i/n)^Decay` | `Size` | `721983` |

**Whole samples.** A step, note or clip starts on the nearest sample, a tie on the earlier one, live and in an export. So equal hits sound equal at every tempo.

**What equal playback does not cover.** Chorus, Flanger, Phaser and the LFO of the Resonant filter run on from the moment the effect was made. Live they are at another point of their cycle than in an
export, which starts them at 0. `Cycle`, `Random without repeat`, Glide and Slide depend on the hit before, so a region starts them afresh.

Examples: drawFor(0, 1, 0, 2, 3) = 0.510413449, drawFor(65536, 1, 0, 2, 0) = 0.343286494, drawFor(4096, 56, 71, 58, 1) = 0.018726625,
drawFor(65536, 1, 0, 2, 0, 0, 2, 5) = 0.474880640. Seeds of steps: hashOf(0, 1, 0, 2, 0, 3) = 2536915680,
hashOf(65536, 1, 71, 2, 0, 15) = 1444554229. Noise: step(2536915680) = 0.071095677.

`channel` is the one that sounds. In `seed` it is the one with the step, which differs only under a Layer. Keys played by hand draw from a counter
and are not repeated. Two sounds of one moment that cut each other go by channel ID, with Closed Hat last, and not by row.

| Action | Effect on random results |
|---|---|
| Save, open, export, undo, move a channel to another row | none |
| Clone a channel, pattern or clip | the original keeps its results. The copy has new IDs, so its own results |
| Move a clip, note or step in time | new results for it, as `place` changes |
| Mute, delete, add or change anything on another channel | none |

## After the lock

| May change | May not change |
|---|---|
| New fields, in `app` for a channel. With a need if they change the sound | Meaning, unit or default of a field above |
| New plugins | A limit, to a narrower one |
| A new setting in a plugin, only with a new version of that plugin and its own `migrate`. A build with the older version then says that a newer one is needed | That strips 17–20 are the returns |
| Wider limits, with a need for songs that use them | The random formulas. Those of a plugin may change with a new version of it |
| New needs | What happens to unknown fields and unknown needs |
| A correction may change how a plugin sounds without a new version, if its settings keep their meaning. The release notes name it | |
| `version` 10, only if a need cannot express it. It must open v9 | That versions 1–9 open |

**Room for tempo changes.** `tempo`, `numerator` and `denominator` stay what they are: the values at step 0. Positions are in steps, so they mean the
same under any tempo. Each of these can come later as a need, and a v9 build then refuses the song and does not play it wrong:

    {"needs": [{"feature": "fractional-tempo", "build": "30"}], "project": {"tempo": 120.5}}
    {"needs": [{"feature": "tempo-map", "build": "31"}],
     "project": {"tempo": 120, "tempoMap": [{"step": 64, "tempo": 140, "curve": "hold"}]}}
    {"needs": [{"feature": "signatures", "build": "31"}],
     "project": {"numerator": 4, "denominator": 4, "signatures": [{"step": 64, "numerator": 3, "denominator": 4}]}}

A song that uses none of them keeps `needs` empty and opens in every v9 build. None of this is built.

## Older formats

| From | What opening it does |
|---|---|
| 1 | Cuts spare steps, adds `syncTempo` and `sourceBpm` to audio clips and an empty `samples` |
| 2 | Adds `pluginId` and `pluginVersion` |
| 3 | Adds author, source, licence, tags and root note to sounds, and `zones` to Samplers |
| 4 | Nothing. Automation clips are new |
| 5 | Adds `macros` |
| 6 | Turns Makeup on in old Limiters and drops a second mapping to one destination |
| 7 | Nothing. Patterns of 128 and 256 steps are new |
| 8 | Adds `madeBy`, `savedBy`, `needs` and `app` |

The tests open one song of each. Formats 2–8 are songs saved by the builds of their time. Format 1 is **reconstructed** from the format 2 song by undoing
the first row, because no build that wrote it is left.

A damaged file never replaces the open song. It is read and checked as a whole first, and the message says what is wrong.

## A song with its sounds (`.clankbox`)

A song file holds no audio. A `.clankbox` file is that same song together with the sounds that are not built in. The song inside is an ordinary v9 document: nothing in this
document is different for it. The code is `src/storage/song-file.js`.

| Bytes | What |
|---|---|
| 0–7 | `CLANKSG1` |
| 8–11 | Length of the index in bytes, unsigned, lowest byte first. At most 64 MiB |
| 12–75 | SHA-256 of the index, 64 small hexadecimal letters |
| from 76 | The index: JSON in UTF-8 |
| then | The sound files one after another, in the order of `items`, with nothing between or after them |

The index is `{version: 1, song, items}`. `song` is the document. Each entry of `items` has `id`, `hash`, `size`, `mime`, `name`, `author`, `source`, `licence`, `tags` and `rootNote`,
with the meaning they have in `samples`. `hash` is the SHA-256 of the file and `size` its bytes.

- Every item belongs to an entry of `samples` with the same `id` and `hash`. No ID and no hash is there twice, and a built-in sound is never there.
- Two entries of `samples` can have the same `hash`. The sound is then in `items` once, with the `id` of one of them, and both entries play it.
- Any other entry of `samples` without an item is a sound that was already missing when the song was saved. It opens as a missing sound.
- A file has at most 512 MiB, 1,024 sounds, and 2 GiB of audio once decoded.
- All of it is checked before anything changes. A sound whose hash and size are in the library already is not added again.
- Names and texts are shown as text. `mime` counts only when it begins with `audio/` or `video/`.

| Condition | Message after `Could not open this project. ` |
|---|---|
| Any length, checksum or entry that does not fit | `This file is damaged or incomplete, so nothing was opened. Ask for it again.` |
| Ends in `.clankbox` without the first eight bytes | `This file is damaged, or it is not a Clankbox song with sounds.` |
| `version` above 1 | `It was saved by a newer Clankbox. Get the newest one, then open it again.` |
| Larger than 512 MiB | `It is larger than 512.0 MB, the most a song with sounds may have.` |
| Index larger than 64 MiB | `Its description is too large.` |
| More than 1,024 items | `It holds more than 1024 sounds.` |
| Too much audio | `Its sounds are too long to open together in a browser.` |
| A sound that does not decode | `Its sound “{name}” is not audio that this browser can play, so nothing was opened.` |
| The song itself is refused | The message for that song, as below |

## A song in a link

Since 1.1 a song can travel in an address. There is a long link that holds the song, and a [short one](#a-short-link) that says where the locked song is. The long link holds a v9 document. What it has in common with a blank song is left out, and the rest is packed. The code is `src/core/song-link.js` and `src/core/link-parts.js`.
`node test/link.mjs "My song.json"` prints the link of a song file, and with a link and the name of a new file it writes the song back.

    https://clankbox.app/studio/#song=1.RyE-Tu1dW2…

Browsers never send the part after the `#` to a server. The same part works after any address of Clankbox, also that of the downloaded file. Clankbox always writes the address above.

| Part | What |
|---|---|
| `#song=` | Says that a song follows. `#song%3D` is read too, as some programs write it |
| `1.` | The version of this packing |
| the rest | Bytes in base64url: `A–Z a–z 0–9 - _`, without `=` at the end |

| Bytes | What |
|---|---|
| 0–3 | CRC-32 of all bytes that follow, as in a zip file, unsigned, highest byte first |
| from 4 | JSON in UTF-8, packed with raw deflate (RFC 1951, without a zlib or gzip header) |

- From the version on, a link has at most 200,000 characters, and its JSON at most 32 MiB, before and after the parts below are put back. A reader stops there while it works, because a few bytes can unpack to a lot.
- The checksum finds what was cut or changed on the way. It says nothing about who made the link, so the song is checked like any song file before a button offers to open it.
- A link holds no audio. The entries of `samples` are there with their names, and a sound that is not built in opens as a missing sound.
- Another packing gets another number. This one stays readable for good.

### A short link

    https://clankbox.app/s/k7x2ab9q#bIvyEzCnMeeCHpqmt32p6w

| Part | What |
|---|---|
| `k7x2ab9q` | The place on the server: eight of the characters `a–z` and `2–9` without `l` and `o` |
| after the `#` | The key: 16 random bytes in base64url, 22 characters. Browsers do not send this part |

`https://clankbox.app/api/s/k7x2ab9q` gives the packet, at most 102,400 bytes.

| Bytes | What |
|---|---|
| 0 | The version of the lock, 1 |
| 1–12 | 12 random bytes, the nonce |
| from 13 | The locked song with the 16 bytes of its mark at the end, AES-GCM with 128 bit and no further data |

Unlocked, the first byte is the version of the packing, 1, and the rest are the bytes of the long link as above, from the CRC-32 on. They go through the same checks. Each link gets a new key. The code is `src/core/short-link.js` and `server/short-links/worker.js`.

### From the phone to the computer

    https://clankbox.app/studio/#to=k7x2ab.bIvyEzCnMeeCHpqmt32p6w

This address stands in the QR code. After `to=` come the six letters, a point, and the mark of the computer's key: the first 16 bytes of the SHA-256 of its open half, in base64url. The letters have the same characters as the place of a short link.

The open half is a point on P-256, uncompressed, 65 bytes, 87 characters in base64url. `https://clankbox.app/api/m/k7x2ab` gives it as `{"lock":"…"}`. The phone sends this packet there, at most 102,400 bytes:

| Bytes | What |
|---|---|
| 0 | The version, 1 |
| 1–65 | The open half of the phone's own pair of keys, made for this one song |
| 66–77 | 12 random bytes, the nonce |
| from 78 | The locked song with the 16 bytes of its mark at the end, AES-GCM with 128 bit and no further data |

The key is HKDF with SHA-256 of the shared secret (ECDH). Its salt is the computer's open half followed by the phone's, its info the text `clankbox meeting 1`. Inside is the same as in a short link. The code is `src/core/meet.js`.

### What is left out of a link
`test/links/base.json` has the values that a link is put against. It is part of packing 1 and never changes, also not when a blank song in a later Clankbox does.

| In base.json | What |
|---|---|
| `song` | A blank v9 document |
| `channels` | A new channel for each `type`, without `id` |
| `effects` | A new effect for each `type`, without `id` |
| `clips` | What clips of a `type` have in common |
| `pattern` | A new pattern, without `id` and `name` |
| `step`, `note` | An empty step, and the `velocity` and `pan` of a note |

To get the document, put the JSON of the link against `song` with these rules.

1. **An object against an object.** Take all fields of the base. Remove the names listed in the field `-`, if there is one. Then put each other field of the link against the field of that name in the base.
2. **A name that begins with `-`** and has more characters stands for the name without its first `-`.
3. **A list** has all its items. Each one is put against the item at the same place in the list of the base, if there is one.
4. **Anything else**, and an object where the base has none, is taken as it is. Rules 1 and 2 still hold inside, against an empty object.
5. **Some items have another base**, whatever stands at their place in `song`. They are always written with their `type`.

| Items of | Base |
|---|---|
| `project.channels` | `channels[type]` |
| `slots` of `project.master` and of each strip in `project.mixer` | `effects[type]`. An empty slot is `null` |
| `project.playlist.clips` | `clips[type]` |
| `project.patterns` | `pattern` |

A type that base.json does not have is put against an empty object.

6. **`tracks` and `notes` of a pattern** have a field for the `id` of each channel of the song. One that is missing is a row of empty steps, as many as the `length` of the pattern, or an empty list of notes. Names in a field `-` get no row at all. A row that is a list is taken as it is. A row that is an object is short for this:
 - **In `tracks`**, each name is the number of a step, from 0. Its value is put against `step` with `on` set to true. All other steps are empty ones.
 - **In `notes`**, there is a field for each of `id`, `key`, `start`, `length`, `velocity` and `pan`. `id` is a list with one number for each note: the first `id`, then how much each one is higher than the one before. The other fields are a list in the same order, or one value for all notes. If `velocity` or `pan` is missing, all notes have the value of `note`.

A pattern with a kick on the first step and two notes can look like this:

    {"id":15,"name":"Pattern 1","tracks":{"1":{"0":{}}},
     "notes":{"9":{"id":[40,1],"key":[60,67],"start":[0,4],"length":2}}}

The result is checked like any song file. A field with a name such as `__proto__` is refused there, so a reader must keep it a field like any other until then. Fields have no order.

| Condition | Message |
|---|---|
| Cut, changed, or not made in this way | `This link is cut or changed, so nothing was opened. Ask for it again, or for the song as a file.` |
| A higher number before the point | `This link was made by a newer Clankbox. Get the newest one, then open the link again.` |
| More than 200,000 characters | `This link is longer than any that Clankbox makes, so nothing was opened.` |
| More than 32 MiB unpacked, or put together | `The song in this link is too large, so nothing was opened.` |
| A browser without raw deflate | `This browser is too old for songs in a link. Update it, or ask for the song as a file.` |
| The song itself is refused | The message for that song, as below |

## What a refused file says

The loader checks the format, the version and the needs before anything else, and the whole file before it touches the open song. The JSON file picker adds `Could not open this project. ` before the detail. In the following messages, braces indicate values inserted at runtime.

| Condition | Message |
|---|---|
| Wrong root type | `The project file must contain a JSON object.` |
| Wrong format | `Expected a Clankbox project file.` |
| Not JSON, or cut off | `This file is damaged or incomplete, or it is not a Clankbox song.` |
| No valid version | `This file does not say which format of Clankbox song it is. This build opens formats 1–9.` |
| Newer version | `This song is in format {version}, saved by Clankbox {build}. This build opens formats 1–9, so it needs a newer version.` |
| Unknown need | `This song needs Clankbox {build} or newer, because it uses {features}.` Since 1.4 also `Open clankbox.app for the newest version.` |
| A part of the wrong kind | `Invalid Clankbox project • a part of the file is damaged` |
| Absent or invalid project object | `Missing project object.` |
| Missing v1 collections | `Version 1 requires patterns and Timeline clips.` |
| Bad v1 pattern | `Invalid version 1 pattern length or tracks.` |
| Bad v1 array | `Invalid version 1 step count in {pattern name}.` |
| Missing migration | `No migration for project version {version}.` |
| Non-advancing migration | `Migration did not advance from version {version}.` |
| Invalid library file | `Invalid or incomplete Clankbox library backup.` |
| Backup data changed | `Sample checksum mismatch in backup.` |

Deeper schema errors use the exact prefix `Invalid Clankbox project • `. The following details identify the rejected field or location.

<details>
<summary>Validation detail reference</summary>

- General — `data nested more than 25 levels deep`, `non-finite value`, `reserved property {key}`, `missing project name`.
- Timing — `tempo must be an integer from 40 to 300 BPM`, `swing must be between 0 and 1`, `unsupported time signature`, `transport`, `keyboard`.
- Samples — `missing sample manifest`, `sample ID or name`, `duplicate sample ID {id}`, `byte size of {name}`, `SHA-256 of {name}`, `metadata for {name}`, `sample zones on {name}`.
- Automation — `automation clip {id}`, `automation target on clip {id}`, `automation points on clip {id}`.
- Macros — `macro count on {name}`, `macros`, `macros IDs`, `macro on {name}`, `mapping on {name}` and `Macro mappings cannot form a cycle.` Destination errors include the channel, macro, target kind, ID and key followed by `(duplicate destination)` or `(non-automatable destination)`. All use the same `Invalid Clankbox project • ` prefix.
- Collections — `channels`, `patterns`, `notes` or `clips`. A repeated identifier adds ` IDs` to the collection name.
- Channels — `at least one channel is required`, `selected pattern does not exist`, `plugin ID or version on channel {id}`, `instrument type on channel {id}`, `channel settings for channel {id}`, `channel {id} must route to master or Insert 1–16`, `layer targets`.
- Instruments — `preset name on {name}`, `sample reference on {name}`, `sampler trim points on {name}`.
- Plugin data — `Invalid {id} values. at {location}`, `Invalid {id} {array}. at {location}` or `Invalid {id} parameter {key}. at {location}`. The location is `channel {id}` or `strip {i}, slot {n}`.
- Patterns — `pattern`, `channel entries do not match the Beat Grid in {name}`, `expected {length} steps for channel {id} in {name}`, `step values for channel {id} in {name}`, `note values`.
- Mixer — `mixer`, `settings on mixer strip {i}`, `routing loop or missing destination on mixer strip {i}`, `plugin ID or version at strip {i}, slot {n}`, `effect type at strip {i}, slot {n}`, `effect settings at strip {i}, slot {n}`.
- Arrangement — `loop region`, `Timeline track`, `invalid track, start, offset or length for clip {id}`, `missing pattern or non-integer steps on clip {id}`, `invalid audio reference or original tempo on clip {id}`.

</details>
