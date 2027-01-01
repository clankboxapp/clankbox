# Plugins of the song format

Made from the code by `node test/plugin-tables.mjs`. Do not edit by hand. [FORMAT.md](FORMAT.md) says how to read it.

A channel or effect names its plugin with `pluginId` and `pluginVersion`, and `type` is the same as `pluginId`. **Every setting in a table must be in the file**, unless its row
says that it may be missing. Values outside the limits are refused. A unit of *1 = 100%* means the number 0.5 is shown as 50%. *Automation: yes* marks what an automation clip
or a macro may move. `log` settings move evenly in ratio, as [FORMAT.md](FORMAT.md#the-song-project) describes. *Step* belongs to the control on the screen: a file may hold any number between the limits.

## Instruments

| `pluginId` | Version | Name | Settings lie | A note plays |
|---|---|---|---|---|
| `tripleOsc` | 5. Versions 1–4 open and become 5 | Triple Osc | on the channel | for its length |
| `fmDuo` | 1 | FM Duo | on the channel | for its length |
| `hexa` | 1 | Hexa Synth | on the channel | for its length |
| `wave` | 1 | Wave Synth | on the channel | for its length |
| `acid` | 1 | Acid Bass | on the channel | for its length |
| `pluck` | 1 | Plucked Strings | on the channel | for its length |
| `grain` | 1 | Grain Cloud | on the channel | for its length |
| `drumPads` | 1 | Drum pads | in `kit` | to its own end, or its length on pads with `envelope` |
| `kick` | 1 | Kick | on the channel | to its own end |
| `snare` | 1 | Snare | on the channel | to its own end |
| `clap` | 1 | Clap | on the channel | to its own end |
| `closed` | 1 | Closed Hat | on the channel | to its own end |
| `open` | 1 | Open Hat | on the channel | to its own end |
| `tom` | 1 | Tom | on the channel | to its own end |
| `perc` | 1 | Perc | on the channel | to its own end |
| `bass` | 1 | 808 Bass | on the channel | to its own end |
| `rim` | 1 | Rimshot | on the channel | to its own end |
| `cowbell` | 1 | Cowbell | on the channel | to its own end |
| `crash` | 1 | Crash | on the channel | to its own end |
| `ride` | 1 | Ride | on the channel | to its own end |
| `shaker` | 1 | Shaker | on the channel | to its own end |
| `sampler` | 1 | Sampler | on the channel | to its own end, or its length with `mode` at `"gate"` |
| `synth` | 1 | Advanced Synth | in `synth` | for its length |
| `layer` | 1 | Layer / Empty | none | every channel in `targets` |
| `heldSine` | 1 | Held sine | on the channel | for its length |
| `chime` | 1 | Sine chime | on the channel | to its own end |
| `openInstrument` | 1 | Open instrument | on the channel | for its length |

### Triple Osc · `tripleOsc`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `o1Shape` | Shape | `"Sine"`, `"Triangle"`, `"Square"`, `"Saw"`, `"Rounded saw"`, `"Noise"`, `"Custom"` |  |  | `"Saw"` |  |
| `o1Cycle`, `o2Cycle`, `o3Cycle` | Custom shape | a cycle. May be missing |  |  | `""` |  |
| `o1Invert`, `o2Invert`, `o3Invert` | Invert | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `o1Phase`, `o2Phase`, `o3Phase` | Phase offset | -180 to 180, whole | degrees |  | `0` |  |
| `o1Detune`, `o2Detune`, `o3Detune` | Detune | -50 to 50, whole | cents |  | `0` |  |
| `o1Coarse`, `o2Coarse`, `o3Coarse` | Coarse | -24 to 24, whole | semitones |  | `0` |  |
| `o1Fine`, `o2Fine`, `o3Fine` | Fine | -1 to 1 | semitones |  | `0` |  |
| `o1Pan`, `o2Pan`, `o3Pan` | Pan | -1 to 1 | −1 left, 1 right |  | `0` |  |
| `o2Shape`, `o3Shape` | Shape | `"Sine"`, `"Triangle"`, `"Square"`, `"Saw"`, `"Rounded saw"`, `"Noise"`, `"Custom"` |  |  | `"Sine"` |  |
| `o2Level`, `o3Level` | Mix level | 0 to 1 | 1 = 100% |  | `0` |  |
| `am` | AM from osc 3 | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `randomize` | Phase randomness | 0 to 1 | 1 = 100% |  | `0` |  |
| `envelopeOn` | Volume envelope | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `filterOn` | Filter | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `attack` | Attack | 0.002 to 8 | s | log, step 0.001 | `0.006` |  |
| `decay` | Decay | 0.002 to 8 | s | log, step 0.001 | `0.24` |  |
| `sustain` | Sustain | 0 to 1 | 1 = 100% |  | `0.78` |  |
| `release` | Release | 0.002 to 8 | s | log, step 0.001 | `0.14` |  |
| `cutoff` | Cutoff | 20 to 20000, whole | Hz | log, step 1 | `12000` | yes |
| `q` | Resonance | 0.1 to 22 | dB |  | `1` | yes |
| `hold` | Hold | 0 to 4 | s |  | `0` |  |
| `cutAmount` | Amount | -1 to 1 | 1 = 100% |  | `0` |  |
| `cutAttack` | Attack | 0.001 to 8 | s | log, step 0.001 | `0.001` |  |
| `cutDecay` | Decay | 0.001 to 8 | s | log, step 0.001 | `0.2` |  |
| `cutSustain` | Sustain | 0 to 1 | 1 = 100% |  | `0` |  |
| `cutRelease` | Release | 0.001 to 8 | s | log, step 0.001 | `0.14` |  |
| `mono` | Mono | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `slide` | Slide | 0 to 2 | s |  | `0` |  |
| `pitchAmount` | Amount | -48 to 48, whole | semitones |  | `0` |  |
| `pitchAttack` | Attack | 0.001 to 8 | s | log, step 0.001 | `0.001` |  |
| `pitchDecay` | Decay | 0.001 to 8 | s | log, step 0.001 | `0.12` |  |
| `pitchSustain` | Sustain | 0 to 1 | 1 = 100% |  | `0` |  |
| `pitchRelease` | Release | 0.001 to 8 | s | log, step 0.001 | `0.14` |  |
| `hq` | HQ | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `trim` | Converted level | 0 to 3 |  |  | `1` |  |
| `spectrum` | Converted tables | 0 to 1, whole |  |  | `0` |  |

### FM Duo · `fmDuo`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `wave` | Wave | -24 to 12 | dB |  | `-12` | yes |
| `coarse` | Coarse | -3 to 3, whole | octaves |  | `0` |  |
| `rate` | LFO rate | 0.1 to 20 | Hz | log, step 0.01 | `5` |  |
| `vibrato` | Vibrato | 0 to 100, whole | cents |  | `0` |  |
| `attack` | Attack | 0.002 to 8 | s | log, step 0.001 | `0.006` |  |
| `decay` | Decay | 0.002 to 8 | s | log, step 0.001 | `2.8` |  |
| `release` | Release | 0.002 to 8 | s | log, step 0.001 | `0.14` |  |
| `modCoarse` | Coarse | 1 to 16, whole | factor |  | `2` |  |
| `modFine` | Fine | -0.99 to 0.99 | factor |  | `0` |  |
| `sensitivity` | Velocity sensitivity | 0 to 1 | 1 = 100% |  | `0.55` |  |
| `pass` | Pass-through | 0 to 1 | 1 = 100% |  | `0.06` |  |
| `init` | Init | 0 to 1 | 1 = 100% |  | `0.52` |  |
| `time` | Time | 0.002 to 8 | s | log, step 0.001 | `0.32` |  |
| `sustain` | Sustain | 0 to 1 | 1 = 100% |  | `0.08` |  |
| `modRelease` | Release | 0.002 to 8 | s | log, step 0.001 | `0.08` |  |

### Hexa Synth · `hexa`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `vol` | Master volume | 0 to 1 | 1 = 100% |  | `0.8` | yes |
| `lfo` | LFO depth of the whole patch | -1 to 1 | 1 = 100% |  | `1` |  |
| `masterPitch` | Master pitch | -24 to 24 | semitones |  | `0` |  |
| `gVolAtt` | Attack of all volume envelopes | -1 to 1 | 1 = 100% |  | `0` |  |
| `gFltAtt` | Attack of all filter envelopes | -1 to 1 | 1 = 100% |  | `0` |  |
| `gVolDec` | Decay of all volume envelopes | -1 to 1 | 1 = 100% |  | `0` |  |
| `gFltDec` | Decay of all filter envelopes | -1 to 1 | 1 = 100% |  | `0` |  |
| `gVolSus` | Sustain of all volume envelopes | -1 to 1 | 1 = 100% |  | `0` |  |
| `gFltSus` | Sustain of all filter envelopes | -1 to 1 | 1 = 100% |  | `0` |  |
| `gVolRel` | Release of all volume envelopes | -1 to 1 | 1 = 100% |  | `0` |  |
| `gFltRel` | Release of all filter envelopes | -1 to 1 | 1 = 100% |  | `0` |  |
| `uniOrd` | Unison voices | 1 to 9, whole |  |  | `1` |  |
| `uniPan` | Unison pan | 0 to 1 | 1 = 100% |  | `0.7` |  |
| `uniVol` | Unison volume | 0 to 1 | 1 = 100% |  | `0.3` |  |
| `uniPitch` | Unison detune | 0 to 1 | 1 = 100% |  | `0.25` |  |
| `uniSub` | Unison sub-octave | 0 to 1 | 1 = 100% |  | `0` |  |
| `uniPhase` | Unison phase | 0 to 1 | 1 = 100% |  | `0.5` |  |
| `uniEnv` | Envelope variation of the unison voices | 0 to 1 | 1 = 100% |  | `0` |  |
| `uniOsc` | Merge the unison voices | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `random` | Random | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `monoKey` | Mono key | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `globalPitch` | Global pitch | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `center` | Center | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `gibbs` | Gibbs off | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `porta` | Glide, also called portamento | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `portaTime` | Glide time | 0.001 to 2 | s | log, step 0.001 | `0.12` |  |
| `soften` | Soften | 0 to 1 | 1 = 100% |  | `0` |  |
| `modX` | Mod X | 0 to 1 | 1 = 100% |  | `0.5` | yes |
| `modY` | Mod Y | 0 to 1 | 1 = 100% |  | `0.5` | yes |
| `smooth` | Smooth | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `info` | Info | a patch note |  |  | `{"name":"","author":"","comments":""}` |  |
| `op1Harm`, `op2Harm`, `op3Harm`, `op4Harm`, `op5Harm`, `op6Harm` | Harmonics | harmonics |  |  | harmonic 1 at level 1, the others at 0, every phase 0 |  |
| `op1Sh`, `op2Sh`, `op3Sh`, `op4Sh`, `op5Sh`, `op6Sh` | Shape morph | 0 to 1 | 1 = 100% |  | `0` |  |
| `op1Tn`, `op2Tn`, `op3Tn`, `op4Tn`, `op5Tn`, `op6Tn` | Shape tension | -1 to 1 | 1 = 100% |  | `0` |  |
| `op1Sk`, `op2Sk`, `op3Sk`, `op4Sk`, `op5Sk`, `op6Sk` | Shape skew | -1 to 1 | 1 = 100% |  | `0` |  |
| `op1Sn`, `op2Sn`, `op3Sn`, `op4Sn`, `op5Sn`, `op6Sn` | Sine fold | 0 to 1 | 1 = 100% |  | `0` |  |
| `op1Fl`, `op2Fl`, `op3Fl`, `op4Fl`, `op5Fl`, `op6Fl` | Darken the shape | 0 to 1 | 1 = 100% |  | `0` |  |
| `op1Ns`, `op2Ns`, `op3Ns`, `op4Ns`, `op5Ns`, `op6Ns` | Noise level | 0 to 1 | 1 = 100% |  | `0` |  |
| `op1Half`, `op2Half`, `op3Half`, `op4Half`, `op5Half`, `op6Half` | Half of the shape | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `op1Even`, `op2Even`, `op3Even`, `op4Even`, `op5Even`, `op6Even` | Even shape | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `op1Abs`, `op2Abs`, `op3Abs`, `op4Abs`, `op5Abs`, `op6Abs` | Absolute shape | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `op1Ratio`, `op2Ratio`, `op3Ratio`, `op4Ratio`, `op5Ratio`, `op6Ratio` | Frequency ratio | 0.01 to 64 | factor | log, step 0.0001 | `1` |  |
| `op1Offset`, `op2Offset`, `op3Offset`, `op4Offset`, `op5Offset`, `op6Offset` | Frequency offset | -1000 to 1000 | Hz |  | `0` |  |
| `op1Phs`, `op2Phs`, `op3Phs`, `op4Phs`, `op5Phs`, `op6Phs` | Start phase | 0 to 1 | 1 = 100% |  | `0` |  |
| `op1Global`, `op2Global`, `op3Global`, `op4Global`, `op5Global`, `op6Global` | Global phase | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `op1Limit`, `op2Limit`, `op3Limit`, `op4Limit`, `op5Limit`, `op6Limit` | Band limit | `"Off"`, `"On"` |  |  | `"On"` |  |
| `op1Center`, `op2Center`, `op3Center`, `op4Center`, `op5Center`, `op6Center` | Center | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `op1Declick`, `op2Declick`, `op3Declick`, `op4Declick`, `op5Declick`, `op6Declick` | Declick | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `op1Vol`, `op2Vol`, `op3Vol`, `op4Vol`, `op5Vol`, `op6Vol` | Operator N volume | 0 to 1 | 1 = 100% |  | `1` | yes |
| `op1Pe`, `op2Pe`, `op3Pe`, `op4Pe`, `op5Pe`, `op6Pe` | Pitch articulation range | 0 to 48 | semitones |  | `12` |  |
| `op1ArtPan`, `op2ArtPan`, `op3ArtPan`, `op4ArtPan`, `op5ArtPan`, `op6ArtPan` | Pan | an articulation |  |  | at rest |  |
| `op1ArtVol` | Volume | an articulation |  |  | at rest, envelope on |  |
| `op1ArtPitch`, `op2ArtPitch`, `op3ArtPitch`, `op4ArtPitch`, `op5ArtPitch`, `op6ArtPitch` | Pitch | an articulation |  |  | at rest |  |
| `op1ArtPhase`, `op2ArtPhase`, `op3ArtPhase`, `op4ArtPhase`, `op5ArtPhase`, `op6ArtPhase` | Phase | an articulation |  |  | at rest |  |
| `op2ArtVol`, `op3ArtVol`, `op4ArtVol`, `op5ArtVol`, `op6ArtVol` | Volume | an articulation |  |  | at rest |  |
| `f1Type` | Type | `"SVF"`, `"LP"`, `"BP"`, `"Notch"`, `"HP"`, `"AP"`, `"Low shelf"`, `"Peaking"`, `"High shelf"` |  |  | `"SVF"` |  |
| `f1Low` | Low-pass output | 0 to 1 | 1 = 100% |  | `1` |  |
| `f1Band` | Band-pass output | 0 to 1 | 1 = 100% |  | `0` |  |
| `f1High` | High-pass output | 0 to 1 | 1 = 100% |  | `0` |  |
| `f1Bw` | Bandwidth | `"Off"`, `"x1"`, `"x2"`, `"x3"` |  |  | `"x1"` |  |
| `f1Cut` | Cutoff frequency | 20 to 20000, whole | Hz | log, step 1 | `4000` | yes |
| `f1Res` | Resonance | 0 to 1 | 1 = 100% |  | `0.2` | yes |
| `f1CutEnv` | Cutoff envelope amount | 0 to 1 | 1 = 100% |  | `0` |  |
| `f1ResEnv` | Resonance envelope amount | 0 to 1 | 1 = 100% |  | `0` |  |
| `f1ArtCut` | Cutoff | an articulation |  |  | at rest |  |
| `f1ArtRes` | Resonance | an articulation |  |  | at rest |  |
| `fxOrd` | Number of stacked flangers | 0 to 8, whole |  |  | `0` |  |
| `fxDp` | Chorus depth | 0 to 1 | 1 = 100% |  | `0.4` |  |
| `fxSp` | Chorus speed | 0 to 1 | 1 = 100% |  | `0.3` |  |
| `fxDl` | Chorus delay | 0 to 1 | 1 = 100% |  | `0.35` |  |
| `fxSr` | Spread between the stacked flangers | 0 to 1 | 1 = 100% |  | `0.5` |  |
| `fxCr` | Cross-mix between left and right | -128 to 128, whole |  |  | `0` |  |
| `fxVl` | Chorus level in the mix | 0 to 1 | 1 = 100% |  | `0.5` |  |
| `fm` | FM | 36 numbers, −1 to 1 |  |  | `[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]` |  |
| `rm` | RM | 36 numbers, −1 to 1 |  |  | `[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]` |  |
| `send` | Filter 1 | 6 numbers, −1 to 1 |  |  | `[0,0,0,0,0,0]` |  |
| `mpan` | Pan | 7 numbers, −1 to 1 |  |  | `[0,0,0,0,0,0,0]` |  |
| `mfx` | FX | 7 numbers, −1 to 1 |  |  | `[0,0,0,0,0,0,0]` |  |
| `mout` | Out | 7 numbers, −1 to 1 |  |  | `[1,0,0,0,0,0,0]` |  |

### Wave Synth · `wave`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `vol` | Volume of the patch | 0 to 1 | 1 = 100% |  | `0.7` | yes |
| `mono` | Mono | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `glide` | Glide | 0 to 2 | s |  | `0` |  |
| `velVol` | Velocity to volume | 0 to 1 | 1 = 100% |  | `0.6` |  |
| `subOn` | Sub | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `subOct` | Octave of the sub | -3 to 0, whole |  |  | `-1` |  |
| `subLevel` | Sub level | 0 to 1 | 1 = 100% |  | `0.5` |  |
| `subTo` | Where the sub goes | `"Filter 1"`, `"Filter 2"`, `"Both"`, `"No filter"` |  |  | `"No filter"` |  |
| `noiseLevel` | Noise level | 0 to 1 | 1 = 100% |  | `0` |  |
| `noiseTone` | Noise tone | 0 to 1 | 1 = 100% |  | `1` |  |
| `noiseTo` | Where the noise goes | `"Filter 1"`, `"Filter 2"`, `"Both"`, `"No filter"` |  |  | `"Filter 1"` |  |
| `order` | Order of the filters | `"In a row"`, `"Side by side"` |  |  | `"In a row"` |  |
| `links` | Connections | connections |  |  | `[]` |  |
| `aOn` | Oscillator A | `"Off"`, `"On"` |  |  | `"On"` |  |
| `aTable` | Table of oscillator A | `"Basics"`, `"Pulse"`, `"Bright to dark"`, `"Vowels"`, `"Throat"`, `"Growl"`, `"Fold"`, `"Sync"`, `"Glass"`, `"Organ"`, `"Comb"`, `"Hollow"`, `"Broken"`, `"Steps"`, `"Own"` |  |  | `"Basics"` |  |
| `aOwn` | Own table of oscillator A | an own table |  |  | `""` |  |
| `aPos` | Position of oscillator A | 0 to 1 | 1 = 100% |  | `0.66` | yes |
| `aLevel` | Level of oscillator A | 0 to 1 | 1 = 100% |  | `0.7` | yes |
| `aPan` | Pan of oscillator A | -1 to 1 | −1 left, 1 right |  | `0` |  |
| `aSemi` | Pitch of oscillator A | -36 to 36, whole | semitones |  | `0` |  |
| `aFine` | Fine tuning of oscillator A | -100 to 100 | cents |  | `0` |  |
| `aVoices` | Unison voices of oscillator A | 1 to 9, whole |  |  | `1` |  |
| `aDetune` | Unison detune of oscillator A | 0 to 1 | 1 = 100% |  | `0.2` |  |
| `aSpread` | Unison spread of oscillator A | 0 to 1 | 1 = 100% |  | `0.7` |  |
| `aPhase` | Random start of oscillator A | 0 to 1 | 1 = 100% |  | `1` |  |
| `aTo` | Where oscillator A goes | `"Filter 1"`, `"Filter 2"`, `"Both"`, `"No filter"` |  |  | `"Filter 1"` |  |
| `bOn` | Oscillator B | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `bTable` | Table of oscillator B | `"Basics"`, `"Pulse"`, `"Bright to dark"`, `"Vowels"`, `"Throat"`, `"Growl"`, `"Fold"`, `"Sync"`, `"Glass"`, `"Organ"`, `"Comb"`, `"Hollow"`, `"Broken"`, `"Steps"`, `"Own"` |  |  | `"Basics"` |  |
| `bOwn` | Own table of oscillator B | an own table |  |  | `""` |  |
| `bPos` | Position of oscillator B | 0 to 1 | 1 = 100% |  | `0.3` | yes |
| `bLevel` | Level of oscillator B | 0 to 1 | 1 = 100% |  | `0.7` | yes |
| `bPan` | Pan of oscillator B | -1 to 1 | −1 left, 1 right |  | `0` |  |
| `bSemi` | Pitch of oscillator B | -36 to 36, whole | semitones |  | `0` |  |
| `bFine` | Fine tuning of oscillator B | -100 to 100 | cents |  | `0` |  |
| `bVoices` | Unison voices of oscillator B | 1 to 9, whole |  |  | `1` |  |
| `bDetune` | Unison detune of oscillator B | 0 to 1 | 1 = 100% |  | `0.2` |  |
| `bSpread` | Unison spread of oscillator B | 0 to 1 | 1 = 100% |  | `0.7` |  |
| `bPhase` | Random start of oscillator B | 0 to 1 | 1 = 100% |  | `1` |  |
| `bTo` | Where oscillator B goes | `"Filter 1"`, `"Filter 2"`, `"Both"`, `"No filter"` |  |  | `"Filter 1"` |  |
| `f1On` | Filter 1 | `"Off"`, `"On"` |  |  | `"On"` |  |
| `f1Kind` | Kind of filter 1 | `"Low 12"`, `"Low 24"`, `"Band"`, `"High 12"`, `"Notch"` |  |  | `"Low 24"` |  |
| `f1Cut` | Cutoff of filter 1 | 20 to 20000, whole | Hz | log, step 1 | `6000` | yes |
| `f1Res`, `f2Res` | Resonance of filter 1 | 0 to 1 | 1 = 100% |  | `0.15` | yes |
| `f1Drive`, `f2Drive` | Drive of filter 1 | 0 to 1 | 1 = 100% |  | `0` |  |
| `f1Key`, `f2Key` | Key tracking of filter 1 | 0 to 1 | 1 = 100% |  | `0.3` |  |
| `f2On` | Filter 2 | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `f2Kind` | Kind of filter 2 | `"Low 12"`, `"Low 24"`, `"Band"`, `"High 12"`, `"Notch"` |  |  | `"High 12"` |  |
| `f2Cut` | Cutoff of filter 2 | 20 to 20000, whole | Hz | log, step 1 | `200` | yes |
| `e1A`, `e2A`, `e3A` | Attack of envelope 1 | 0.001 to 8 | s | log, step 0.001 | `0.004` |  |
| `e1D` | Decay of envelope 1 | 0.001 to 8 | s | log, step 0.001 | `0.4` |  |
| `e1S` | Sustain of envelope 1 | 0 to 1 | 1 = 100% |  | `0.8` |  |
| `e1R`, `e2R`, `e3R` | Release of envelope 1 | 0.001 to 8 | s | log, step 0.001 | `0.18` |  |
| `e2D`, `e3D` | Decay of envelope 2 | 0.001 to 8 | s | log, step 0.001 | `0.3` |  |
| `e2S`, `e3S` | Sustain of envelope 2 | 0 to 1 | 1 = 100% |  | `0` |  |
| `l1Shape`, `l2Shape`, `l3Shape` | Shape of LFO 1 | an LFO shape |  |  | `[[0,0,0.22],[0.25,1,-0.22],[0.5,0,0.22],[0.75,-1,-0.22]]` |  |
| `l1Sync`, `l2Sync`, `l3Sync` | LFO 1 in time | `"Off"`, `"On"` |  |  | `"On"` |  |
| `l1Rate` | Rate of LFO 1 | `"4 bars"`, `"2 bars"`, `"1 bar"`, `"1/2"`, `"1/4"`, `"1/4 T"`, `"1/8"`, `"1/8 T"`, `"1/16"`, `"1/16 T"`, `"1/32"` |  |  | `"1/4"` |  |
| `l1Hz`, `l2Hz`, `l3Hz` | Speed of LFO 1 | 0.02 to 40 | Hz | log, step 0.01 | `2` |  |
| `l1Start`, `l2Start`, `l3Start` | Start of LFO 1 | `"With song"`, `"Each note"`, `"Once"` |  |  | `"With song"` |  |
| `l2Rate` | Rate of LFO 2 | `"4 bars"`, `"2 bars"`, `"1 bar"`, `"1/2"`, `"1/4"`, `"1/4 T"`, `"1/8"`, `"1/8 T"`, `"1/16"`, `"1/16 T"`, `"1/32"` |  |  | `"1 bar"` |  |
| `l3Rate` | Rate of LFO 3 | `"4 bars"`, `"2 bars"`, `"1 bar"`, `"1/2"`, `"1/4"`, `"1/4 T"`, `"1/8"`, `"1/8 T"`, `"1/16"`, `"1/16 T"`, `"1/32"` |  |  | `"1/8"` |  |

### Acid Bass · `acid`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `shape` | Wave | `"Saw"`, `"Square"` |  |  | `"Saw"` |  |
| `cutoff` | Cutoff | 50 to 6000 | Hz | log, step 1 | `420` | yes |
| `scream` | Scream of the filter | 0 to 1 | 1 = 100% |  | `0.72` | yes |
| `sweep` | Sweep of the filter | 0 to 1 | 1 = 100% |  | `0.5` | yes |
| `fall` | Decay of the sweep | 0.03 to 2.5 | s | log, step 0.001 | `0.3` | yes |
| `accent` | Strength of the accents | 0 to 1 | 1 = 100% |  | `0.6` | yes |
| `slide` | Length of a slide | 0 to 0.5 | s |  | `0.07` | yes |
| `drive` | Drive | 0 to 1 | 1 = 100% |  | `0.3` | yes |

### Plucked Strings · `pluck`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `place` | Place of the finger | 0.02 to 0.5 | 1 = 100% |  | `0.16` |  |
| `hard` | Force of the finger | 0 to 1 | 1 = 100% |  | `0.5` |  |
| `ring` | Ring of the string | 0.08 to 14 | s | log, step 0.001 | `3.5` | yes |
| `bright` | Brightness of the string | 0 to 1 | 1 = 100% |  | `0.5` | yes |
| `metal` | Stiffness of the string | 0 to 1 | 1 = 100% |  | `0` |  |
| `body` | Body of the instrument | 0 to 1 | 1 = 100% |  | `0.6` |  |
| `size` | Size of the body | 0 to 1 | 1 = 100% |  | `0.5` |  |
| `strum` | Time between two strings | 0 to 0.12 | s |  | `0.018` |  |
| `way` | Way of the hand | `"Down"`, `"Up"`, `"In turns"` |  |  | `"Down"` |  |
| `after` | After the key | `"Stop"`, `"Ring on"` |  |  | `"Stop"` |  |

### Grain Cloud · `grain`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `spot` | Place in the sound | 0 to 1 | 1 = 100% |  | `0.35` | yes |
| `travel` | Speed of the cloud | -2 to 2 | factor |  | `0.15` | yes |
| `scatter` | Scatter of the grains | 0 to 1 | 1 = 100% |  | `0.15` | yes |
| `size` | Size of a grain | 0.008 to 0.6 | s | log, step 0.001 | `0.13` | yes |
| `density` | Density of the cloud | 1 to 200 | a second | log, step 0.1 | `38` | yes |
| `tune` | Pitch of the grains | -24 to 24 | semitones |  | `0` | yes |
| `sparkle` | Grains an octave higher | 0 to 1 | 1 = 100% |  | `0` |  |
| `back` | Grains that play backwards | 0 to 1 | 1 = 100% |  | `0` |  |
| `width` | Width of the cloud | 0 to 1 | 1 = 100% |  | `0.7` |  |
| `tone` | Brightness of the cloud | 150 to 18000 | Hz | log, step 1 | `18000` | yes |
| `rise` | Attack of the cloud | 0.003 to 6 | s | log, step 0.001 | `0.12` |  |
| `fade` | Release of the cloud | 0.02 to 10 | s | log, step 0.001 | `0.9` |  |
| `root` | Key of the sound | 0 to 127, whole | key number |  | `64` |  |
| `edge` | Shape of a grain | `"Soft"`, `"Hard"`, `"Plucked"` |  |  | `"Soft"` |  |
| `freeze` | Freeze | `"Off"`, `"On"` |  |  | `"Off"` |  |

### Sampler · `sampler`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `root` | Root | 0 to 127, whole | key number |  | `60` |  |
| `fine` | Fine | -100 to 100 | cents |  | `0` |  |
| `rate` | Speed | 0.25 to 4 | factor | log, step 0.01 | `1` |  |
| `loop` | Loop | `false`, `true` |  |  | `false` |  |
| `reverse` | Reverse | `false`, `true` |  |  | `false` |  |
| `mode` | Mode | `"oneshot"`, `"gate"` |  |  | `"oneshot"` |  |
| `gateSteps` | Gate | 1 to 256, whole | steps |  | `1` |  |
| `attack` | attack | 0.0001 to 10 | s | log, step 0.001 | `0.002` |  |
| `decay` | decay | 0.0001 to 10 | s | log, step 0.001 | `0.12` |  |
| `sustain` | sustain | 0 to 1 | 1 = 100% |  | `1` |  |
| `release` | release | 0.0001 to 10 | s | log, step 0.001 | `0.035` |  |
| `filter` | Filter | `"off"`, `"lowpass"`, `"highpass"`, `"bandpass"` |  |  | `"off"` |  |
| `cutoff` | Cutoff | 20 to 20000 | Hz | log, step 1 | `12000` | yes |
| `resonance` | Resonance | 0.1 to 18 |  |  | `0.7` | yes |
| `choke` | Choke | 0 to 16, whole |  |  | `0` |  |

### Advanced Synth · `synth`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `type` | Filter | `"lowpass"`, `"highpass"`, `"bandpass"` |  |  | `"lowpass"` |  |
| `cutoff` | Cutoff | 20 to 20000 | Hz | log, step 1 | `1150` | yes |
| `q` | Resonance | 0.1 to 22 |  |  | `1.8` | yes |
| `amount` | Envelope | -48 to 60 | semitones |  | `26` |  |
| `unison` | Unison | 1 to 5, whole |  |  | `1` |  |
| `spread` | Spread | 0 to 60 | cents |  | `14` |  |
| `sub` | Sub | 0 to 1 | 1 = 100% |  | `0` |  |
| `noise` | Noise | 0 to 1 | 1 = 100% |  | `0` |  |
| `glide` | Glide | 0 to 1 | s | log, step 0.001 | `0` |  |
| `mono` | Mono | `false`, `true` |  |  | `false` |  |
| `poly` | Polyphony | 2 to 24, whole | voices |  | `12` |  |
| `amp.attack` | attack | 0.0001 to 10 | s | log, step 0.001 | `0.005` |  |
| `amp.decay` | decay | 0.0001 to 10 | s | log, step 0.001 | `0.23` |  |
| `amp.sustain` | sustain | 0 to 1 | 1 = 100% |  | `0.32` |  |
| `amp.release` | release | 0.0001 to 10 | s | log, step 0.001 | `0.3` |  |
| `filter.attack` | attack | 0.0001 to 10 | s | log, step 0.001 | `0.004` |  |
| `filter.decay` | decay | 0.0001 to 10 | s | log, step 0.001 | `0.24` |  |
| `filter.sustain` | sustain | 0 to 1 | 1 = 100% |  | `0.04` |  |
| `filter.release` | release | 0.0001 to 10 | s | log, step 0.001 | `0.23` |  |
| `oscillators.0.wave` | Shape | `"sine"`, `"triangle"`, `"sawtooth"`, `"square"` |  |  | `"triangle"` |  |
| `oscillators.0.octave`, `oscillators.1.octave` | Octave | -3 to 3, whole | octaves |  | `0` |  |
| `oscillators.0.semi`, `oscillators.1.semi`, `oscillators.2.semi` | Semitone | -12 to 12, whole | semitones |  | `0` |  |
| `oscillators.0.fine` | Fine | -100 to 100 | cents |  | `0` |  |
| `oscillators.0.level` | Level | 0 to 1 | 1 = 100% |  | `0.92` |  |
| `oscillators.1.wave` | Shape | `"sine"`, `"triangle"`, `"sawtooth"`, `"square"` |  |  | `"sawtooth"` |  |
| `oscillators.1.fine` | Fine | -100 to 100 | cents |  | `6` |  |
| `oscillators.1.level` | Level | 0 to 1 | 1 = 100% |  | `0.32` |  |
| `oscillators.2.wave` | Shape | `"sine"`, `"triangle"`, `"sawtooth"`, `"square"` |  |  | `"sine"` |  |
| `oscillators.2.octave` | Octave | -3 to 3, whole | octaves |  | `1` |  |
| `oscillators.2.fine` | Fine | -100 to 100 | cents |  | `-5` |  |
| `oscillators.2.level` | Level | 0 to 1 | 1 = 100% |  | `0.25` |  |
| `lfos.0.shape`, `lfos.1.shape` | Shape | `"sine"`, `"triangle"`, `"sawtooth"`, `"square"` |  |  | `"sine"` |  |
| `lfos.0.target` | Target | `"pitch"`, `"filter"`, `"amp"` |  |  | `"pitch"` |  |
| `lfos.0.rate` | Rate | 0.05 to 24 | Hz | log, step 0.05 | `5` |  |
| `lfos.0.depth`, `lfos.1.depth` | Depth | 0 to 1 | 1 = 100% |  | `0` |  |
| `lfos.1.target` | Target | `"pitch"`, `"filter"`, `"amp"` |  |  | `"filter"` |  |
| `lfos.1.rate` | Rate | 0.05 to 24 | Hz | log, step 0.05 | `0.5` |  |

### Held sine · `heldSine`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `release` | Release | 0.005 to 3 | s | log, step 0.001 | `0.12` |  |

### Sine chime · `chime`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `ring` | Ring | 0.04 to 3 | s | log, step 0.001 | `0.8` |  |

### Open instrument · `openInstrument`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `plugin` | Plugin | `null`, or which plugin it is |  |  | `null` |  |
| `knobs` | Knobs | pairs of knob ID and value |  |  | `[]` |  |
| `state` | State | the plugin’s own data, base64, up to 1 MB |  |  | `""` |  |
| `moves` | Automated knobs | up to 8 automated knobs |  |  | `[]` |  |
| `move1`, `move2`, `move3`, `move4`, `move5`, `move6`, `move7`, `move8` | Automated knob 1 | 0 to 1 |  |  | `0` | yes |

### Built-in drums

| Setting | Name | Values | Unit | Scale |
|---|---|---|---|---|
| `decay` | Decay | 0.03 to 3 | s | log, step 0.001 |
| `tone` | Tone | 0 to 1 | 1 = 100% |  |
| `drive` | Drive | 0 to 1 | 1 = 100% |  |
| `glide` | Glide | 0 to 0.6 | s | log, step 0.001 |

Defaults:

| Drum | `decay` | `tone` | `drive` | `glide` |
|---|---|---|---|---|
| `kick` | 0.38 | 0.48 | 0.19 |  |
| `snare` | 0.22 | 0.58 | 0.1 |  |
| `clap` | 0.21 | 0.54 | 0.05 |  |
| `closed` | 0.065 | 0.65 | 0.03 |  |
| `open` | 0.49 | 0.58 | 0.04 |  |
| `tom` | 0.32 | 0.45 | 0.08 |  |
| `perc` | 0.14 | 0.57 | 0.1 |  |
| `bass` | 0.83 | 0.3 | 0.2 | 0.085 |
| `rim` | 0.095 | 0.6 | 0.13 |  |
| `cowbell` | 0.35 | 0.5 | 0.07 |  |
| `crash` | 1.55 | 0.62 | 0.02 |  |
| `ride` | 0.93 | 0.58 | 0.03 |  |
| `shaker` | 0.12 | 0.6 | 0.02 |  |

`glide` belongs to `bass` alone. Other drums ignore it.

### Drum pads · `drumPads`

`kit` has one field, `pads`: exactly 32 pads, A1–A16 and then B1–B16. A kit has no other settings.

A pad:

| Field | Name | Values | Unit | Scale | Default |
|---|---|---|---|---|---|
| `name` | Name | up to 1,024 characters, may be empty |  |  | `""` |
| `mute` | Mute | `true`, `false` |  |  | `false` |
| `solo` | Solo | `true`, `false` |  |  | `false` |
| `output` | Output | `null` for the strip of the channel, or strip 0 to 16 |  |  | `null` |
| `envelope` | Envelope | `true`, `false`. Off plays the whole sound |  |  | `false` |
| `random` | Choice of layer | `"Off"`, `"Cycle"`, `"Random"`, `"Random without repeat"` |  |  | `"Off"` |
| `volume` | Volume | 0 to 1.25 | factor |  | `0.8` |
| `pan` | Pan | -1 to 1 | −1 left, 1 right |  | `0` |
| `pitch` | Pitch | -12 to 12 | semitones |  | `0` |
| `key` | Play key | 0 to 127, whole |  |  | `48` |
| `cut` | Cut | 0 to 16, whole |  |  | `0` |
| `by` | By | 0 to 16, whole |  |  | `0` |
| `attack` | Attack | 0.001 to 4 | s | log, step 0.001 | `0.001` |
| `decay` | Decay | 0.002 to 8 | s | log, step 0.001 | `0.3` |
| `sustain` | Sustain | 0 to 1 | 1 = 100% |  | `0` |
| `release` | Release | 0.002 to 8 | s | log, step 0.001 | `0.08` |
| `layers` | Layers | up to 16 layers, below |  |  | `[]` |

The keys count up from 48, so pad A1 has `key` 48 and B16 has 79. A layer:

| Field | Name | Values | Unit | Scale | Default |
|---|---|---|---|---|---|
| `sampleId` | Sound | ID of an entry in `samples` |  |  | none |
| `name` | Name of the sound | up to 1,024 characters |  |  | none |
| `reverse` | Reverse | `true`, `false` |  |  | `false` |
| `volume` | Volume | 0 to 1.25 | factor |  | `1` |
| `pan` | Pan | -1 to 1 | −1 left, 1 right |  | `0` |
| `tune` | Tune | -12 to 12 | semitones |  | `0` |
| `low` | From | 0 to 100, whole | percent |  | `0` |
| `high` | To | 0 to 100, whole | percent |  | `100` |

## Effects

| `pluginId` | Version | Name | Usual `mix` |
|---|---|---|---|
| `highpass` | 1 | High-pass | 1 |
| `eq` | 1 | Parametric EQ | 1 |
| `compressor` | 1 | Classic compressor | 1 |
| `limiter` | 1 | Classic limiter | 1 |
| `reverb` | 1 | Room reverb | 0.3 |
| `delay` | 1 | Delay | 0.35 |
| `drive` | 1 | Overdrive | 0.7 |
| `crusher` | 1 | Bitcrusher | 0.8 |
| `filter` | 1 | Resonant filter | 1 |
| `chorus` | 1 | Chorus | 0.45 |
| `flanger` | 1 | Flanger | 0.45 |
| `phaser` | 1 | Phaser | 0.5 |
| `width` | 1 | Stereo widener | 1 |
| `gain` | 1 | Gain / utility | 1 |
| `duck` | 1 | Kick ducking | 1 |
| `compressor2` | 1 | Compressor | 1 |
| `multiband` | 1 | Multiband compressor | 1 |
| `eq7` | 2. Version 1 opens and becomes 2 | Studio EQ | 1 |
| `finisher` | 1 | Finisher | 1 |
| `gate` | 1 | Gate | 1 |
| `transient` | 1 | Transient shaper | 1 |
| `stutter` | 1 | Stutter | 1 |
| `vocoder` | 1 | Vocoder | 1 |
| `limiter2` | 1 | Limiter | 1 |
| `hall` | 2. Version 1 opens and becomes 2 | Reverb | 0.28 |
| `shape` | 1 | Soft clipper / shaper | 1 |
| `openEffect` | 1 | Open effect | 1 |

### High-pass · `highpass`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `cutoff` | Cutoff | 20 to 18000 | Hz | log, step 1 | `120` | yes |

### Parametric EQ · `eq`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `lowHz` | Low Hz | 30 to 650 | Hz | log, step 1 | `140` | yes |
| `low` | Low | -18 to 18 | dB |  | `0` | yes |
| `midHz` | Mid Hz | 100 to 12000 | Hz | log, step 1 | `1200` | yes |
| `mid` | Mid | -18 to 18 | dB |  | `0` | yes |
| `q` | Mid Q | 0.1 to 14 |  |  | `1` | yes |
| `highHz` | High Hz | 1500 to 19500 | Hz | log, step 1 | `7000` | yes |
| `high` | High | -18 to 18 | dB |  | `0` | yes |

### Classic compressor · `compressor`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `threshold` | Threshold | -60 to 0 | dB |  | `-22` | yes |
| `ratio` | Ratio | 1 to 20 | to 1 |  | `4` | yes |
| `knee` | Knee | 0 to 40 | dB |  | `12` | yes |
| `attack` | Attack | 0.1 to 300 | ms | log, step 0.1 | `12` | yes |
| `release` | Release | 5 to 1000 | ms | log, step 1 | `160` | yes |
| `makeup` | Makeup | -12 to 24 | dB |  | `3` | yes |

### Classic limiter · `limiter`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `threshold` | Threshold | -36 to 0 | dB |  | `-5` | yes |
| `ceiling` | Ceiling | -12 to 0 | dB |  | `-0.5` | yes |
| `release` | Release | 10 to 900 | ms | log, step 1 | `110` | yes |

### Room reverb · `reverb`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `size` | Size | 0.1 to 5 | s | log, step 0.05 | `1.65` |  |
| `decay` | Decay | 0.5 to 7 |  | log, step 0.1 | `2.8` |  |
| `damping` | Damping | 500 to 19000 | Hz | log, step 10 | `7200` | yes |
| `predelay` | Pre-delay | 0 to 250 | ms | log, step 1 | `16` | yes |

### Delay · `delay`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `sync` | Sync | `"Free"`, `"1/16"`, `"1/8 T"`, `"1/8"`, `"1/8 D"`, `"1/4"`, `"1/2"` |  |  | `"1/8 D"` |  |
| `time` | Time | 5 to 2000 | ms | log, step 1 | `340` | yes |
| `feedback` | Feedback | 0 to 0.92 | 1 = 100% |  | `0.4` | yes |
| `cutoff` | Low-pass | 150 to 19000 | Hz | log, step 10 | `7200` | yes |
| `ping` | Stereo | `"Normal"`, `"Ping-pong"` |  |  | `"Ping-pong"` |  |

### Overdrive · `drive`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `drive` | Drive | 0 to 36 | dB |  | `12` | yes |
| `tone` | Tone | 200 to 19500 | Hz | log, step 10 | `6600` | yes |
| `trim` | Output | -36 to 6 | dB |  | `-10` | yes |

### Bitcrusher · `crusher`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `bits` | Depth | 2 to 16 | bits |  | `7` | yes |
| `hold` | Hold | 1 to 64 | samples | log, step 1 | `6` | yes |
| `trim` | Output | -24 to 6 | dB |  | `-3` | yes |

### Resonant filter · `filter`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `type` | Response | `"lowpass"`, `"highpass"`, `"bandpass"` |  |  | `"lowpass"` |  |
| `cutoff` | Cutoff | 25 to 19900 | Hz | log, step 1 | `1600` | yes |
| `q` | Resonance | 0.1 to 20 |  |  | `1.5` | yes |
| `rate` | LFO rate | 0.05 to 18 | Hz | log, step 0.05 | `1.5` | yes |
| `depth` | LFO depth | 0 to 4 | octaves |  | `0` | yes |

### Chorus · `chorus`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `rate` | Rate | 0.05 to 8 | Hz | log, step 0.05 | `0.8` | yes |
| `depth` | Depth | 0.1 to 10 | ms | log, step 0.1 | `4` | yes |
| `time` | Delay | 11 to 38 | ms | log, step 0.1 | `18` | yes |
| `feedback` | Feedback | 0 to 0.79 | 1 = 100% |  | `0.09` | yes |

### Flanger · `flanger`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `rate` | Rate | 0.05 to 10 | Hz | log, step 0.05 | `0.25` | yes |
| `depth` | Depth | 0.05 to 3 | ms | log, step 0.05 | `1.6` | yes |
| `time` | Delay | 0.1 to 8 | ms | log, step 0.1 | `0.6` | yes |
| `feedback` | Feedback | -0.88 to 0.88 | 1 = 100% |  | `0.48` | yes |

### Phaser · `phaser`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `rate` | Rate | 0.05 to 12 | Hz | log, step 0.05 | `0.5` | yes |
| `depth` | Depth | 0 to 3 | octaves |  | `1.7` | yes |
| `center` | Center | 90 to 4500 | Hz | log, step 1 | `780` | yes |
| `q` | Resonance | 0.1 to 6 |  |  | `0.7` | yes |

### Stereo widener · `width`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `width` | Width | 0 to 2 | 1 = 100% |  | `1.4` | yes |
| `pan` | Pan | -1 to 1 | −1 left, 1 right |  | `0` | yes |

### Gain / utility · `gain`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `level` | Gain | -48 to 18 | dB |  | `-6` | yes |
| `phase` | Polarity | `"Normal"`, `"Invert"` |  |  | `"Normal"` |  |
| `mono` | Channels | `"Stereo"`, `"Mono"` |  |  | `"Stereo"` |  |

### Kick ducking · `duck`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `depth` | Reduction | 0 to 36 | dB |  | `10` |  |
| `attack` | Attack | 0.5 to 40 | ms | log, step 0.5 | `3` |  |
| `hold` | Hold | 0 to 180 | ms | log, step 1 | `30` |  |
| `release` | Release | 25 to 1100 | ms | log, step 1 | `220` |  |

### Compressor · `compressor2`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `threshold` | Threshold | -60 to 0 | dB |  | `-20` | yes |
| `ratio` | Ratio | 0.4 to 30 | to 1 | log, step 0.1 | `4` | yes |
| `gain` | Gain | -30 to 30 | dB |  | `0` | yes |
| `attack` | Attack | 0 to 400 | ms | log, step 0.1 | `10` | yes |
| `release` | Release | 1 to 4000 | ms | log, step 0.1 | `150` | yes |
| `knee` | Knee type | `"Hard"`, `"Medium"`, `"Vintage"`, `"Soft"` |  |  | `"Medium"` |  |
| `sidechain` | Sidechain | `"None"`, `"Insert 1"`, `"Insert 2"`, `"Insert 3"`, `"Insert 4"`, `"Insert 5"`, `"Insert 6"`, `"Insert 7"`, `"Insert 8"`, `"Insert 9"`, `"Insert 10"`, `"Insert 11"`, `"Insert 12"`, `"Insert 13"`, `"Insert 14"`, `"Insert 15"`, `"Insert 16"` |  |  | `"None"` |  |

### Multiband compressor · `multiband`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `low` | Low border | 60 to 800 | Hz | log, step 1 | `120` |  |
| `high` | High border | 800 to 12000 | Hz | log, step 1 | `2500` |  |
| `lowThreshold` | Low threshold | -60 to 0 | dB |  | `-20` | yes |
| `lowRatio` | Low ratio | 1 to 20 | to 1 | log, step 0.1 | `2` | yes |
| `lowAttack` | Low attack | 0.1 to 200 | ms | log, step 0.1 | `30` | yes |
| `lowRelease` | Low release | 5 to 1000 | ms | log, step 0.1 | `180` | yes |
| `lowGain` | Low gain | -24 to 24 | dB |  | `0` | yes |
| `lowSolo` | Low solo | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `lowMute` | Low mute | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `midThreshold` | Middle threshold | -60 to 0 | dB |  | `-20` | yes |
| `midRatio` | Middle ratio | 1 to 20 | to 1 | log, step 0.1 | `2` | yes |
| `midAttack` | Middle attack | 0.1 to 200 | ms | log, step 0.1 | `15` | yes |
| `midRelease` | Middle release | 5 to 1000 | ms | log, step 0.1 | `140` | yes |
| `midGain` | Middle gain | -24 to 24 | dB |  | `0` | yes |
| `midSolo` | Middle solo | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `midMute` | Middle mute | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `highThreshold` | High threshold | -60 to 0 | dB |  | `-26` | yes |
| `highRatio` | High ratio | 1 to 20 | to 1 | log, step 0.1 | `2` | yes |
| `highAttack` | High attack | 0.1 to 200 | ms | log, step 0.1 | `5` | yes |
| `highRelease` | High release | 5 to 1000 | ms | log, step 0.1 | `90` | yes |
| `highGain` | High gain | -24 to 24 | dB |  | `0` | yes |
| `highSolo` | High solo | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `highMute` | High mute | `"Off"`, `"On"` |  |  | `"Off"` |  |
| `loudness` | Loudness | 0 to 24 | dB |  | `4` | yes |
| `ceiling` | Ceiling | -12 to 0 | dB |  | `-0.3` | yes |

### Studio EQ · `eq7`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `b0Type` | Band 1 type | `"Off"`, `"Low-pass"`, `"Band-pass"`, `"High-pass"`, `"Notch"`, `"Low shelf"`, `"Peak"`, `"High shelf"` |  |  | `"Low shelf"` |  |
| `b0Hz` | Band 1 frequency | 20 to 20000 | Hz | log, step 1 | `80` | yes |
| `b0Gain`, `b1Gain`, `b2Gain`, `b3Gain`, `b4Gain`, `b5Gain`, `b6Gain` | Band N level | -18 to 18 | dB |  | `0` | yes |
| `b0Q`, `b6Q` | Band N width | 0.1 to 12 | Q |  | `0.71` | yes |
| `b0Slope`, `b1Slope`, `b2Slope`, `b3Slope`, `b4Slope`, `b5Slope`, `b6Slope` | Band N slope | `"12 dB/oct"`, `"24 dB/oct"` |  |  | `"12 dB/oct"` |  |
| `b1Type`, `b2Type`, `b3Type`, `b4Type`, `b5Type` | Band N type | `"Off"`, `"Low-pass"`, `"Band-pass"`, `"High-pass"`, `"Notch"`, `"Low shelf"`, `"Peak"`, `"High shelf"` |  |  | `"Peak"` |  |
| `b1Hz` | Band 2 frequency | 20 to 20000 | Hz | log, step 1 | `160` | yes |
| `b1Q`, `b2Q`, `b3Q`, `b4Q`, `b5Q` | Band N width | 0.1 to 12 | Q |  | `1` | yes |
| `b2Hz` | Band 3 frequency | 20 to 20000 | Hz | log, step 1 | `400` | yes |
| `b3Hz` | Band 4 frequency | 20 to 20000 | Hz | log, step 1 | `1000` | yes |
| `b4Hz` | Band 5 frequency | 20 to 20000 | Hz | log, step 1 | `2500` | yes |
| `b5Hz` | Band 6 frequency | 20 to 20000 | Hz | log, step 1 | `6300` | yes |
| `b6Type` | Band 7 type | `"Off"`, `"Low-pass"`, `"Band-pass"`, `"High-pass"`, `"Notch"`, `"Low shelf"`, `"Peak"`, `"High shelf"` |  |  | `"High shelf"` |  |
| `b6Hz` | Band 7 frequency | 20 to 20000 | Hz | log, step 1 | `12000` | yes |
| `solo` | Solo band | `"None"`, `"Band 1"`, `"Band 2"`, `"Band 3"`, `"Band 4"`, `"Band 5"`, `"Band 6"`, `"Band 7"` |  |  | `"None"` |  |

### Finisher · `finisher`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `amount` | Amount | 0 to 1 | 1 = 100% |  | `0.35` | yes |
| `mode` | Mode | `"A"`, `"B"`, `"C"`, `"D"` |  |  | `"A"` |  |

### Gate · `gate`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `threshold` | Threshold | -80 to 0 | dB |  | `-40` | yes |
| `release` | Release | 5 to 2000 | ms | log, step 0.1 | `120` | yes |
| `closed` | Closed level | 0 to 1 | 1 = 100% |  | `0` | yes |

### Transient shaper · `transient`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `attack` | Attack | -1 to 1 | 1 = 100% |  | `0` | yes |
| `body` | Body | -1 to 1 | 1 = 100% |  | `0` | yes |
| `length` | Length | 20 to 500 | ms | log, step 0.1 | `120` | yes |
| `level` | Level | -18 to 12 | dB |  | `0` | yes |

### Stutter · `stutter`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `pattern` | Pattern | 1 to 12, whole |  |  | `1` | yes |
| `length` | Length | `"1/4"`, `"1/2"`, `"1 bar"`, `"2 bars"` |  |  | `"1 bar"` |  |
| `smooth` | Smooth | 0.5 to 40 | ms | log, step 0.1 | `5` | yes |
| `patterns` | Patterns | 12 stutter patterns |  |  | the first is straight, the others are ready ones |  |

### Vocoder · `vocoder`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `sidechain` | Synth | `"None"`, `"Insert 1"`, `"Insert 2"`, `"Insert 3"`, `"Insert 4"`, `"Insert 5"`, `"Insert 6"`, `"Insert 7"`, `"Insert 8"`, `"Insert 9"`, `"Insert 10"`, `"Insert 11"`, `"Insert 12"`, `"Insert 13"`, `"Insert 14"`, `"Insert 15"`, `"Insert 16"` |  |  | `"None"` |  |
| `notes` | Plays | `"Chords"`, `"Roots"`, `"One note"` |  |  | `"Chords"` |  |
| `sound` | Sound | `"Saw"`, `"Pulse"`, `"Breath"` |  |  | `"Saw"` |  |
| `note` | Pitch | 24 to 84, whole |  |  | `55` | yes |
| `thick` | Thick | 0 to 1 | 1 = 100% |  | `0.35` | yes |
| `glide` | Glide | 0 to 1000 | ms | log, step 1 | `10` | yes |
| `bands` | Bands | 8 to 40, whole |  |  | `24` |  |
| `formant` | Formant | -12 to 12 | semitones |  | `0` | yes |
| `hiss` | Hiss | 0 to 1 | 1 = 100% |  | `0.6` | yes |
| `clarity` | Clarity | 0 to 1 | 1 = 100% |  | `0.7` | yes |
| `attack` | Attack | 0.5 to 100 | ms | log, step 0.1 | `1.5` | yes |
| `release` | Release | 5 to 500 | ms | log, step 0.1 | `20` | yes |
| `gate` | Gate | -80 to -10 | dB |  | `-50` | yes |
| `width` | Width | 0 to 1 | 1 = 100% |  | `0.4` | yes |
| `level` | Level | -24 to 24 | dB |  | `0` | yes |

### Limiter · `limiter2`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `threshold` | Threshold | -36 to 0 | dB |  | `-6` | yes |
| `ceiling` | Ceiling | -18 to 0 | dB |  | `-1` | yes |
| `release` | Release | 5 to 1500 | ms | log, step 0.1 | `100` | yes |
| `lookahead` | Lookahead | 0 to 10 | ms | log, step 0.1 | `4` | yes |
| `makeup` | Auto makeup | `"Off"`, `"On"` |  |  | `"Off"` |  |

### Reverb · `hall`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `size` | Size | 0.5 to 2 | 1 = 100% |  | `1` | yes |
| `decay` | Decay | 0.2 to 12 | s | log, step 0.01 | `2.4` | yes |
| `damping` | Damping | 500 to 20000 | Hz | log, step 1 | `12000` | yes |
| `predelay` | Pre-delay | 0 to 250 | ms | log, step 0.1 | `18` | yes |
| `lowcut` | Low-cut | 20 to 2000 | Hz | log, step 1 | `100` | yes |
| `highcut` | High-cut | 500 to 20000 | Hz | log, step 1 | `20000` | yes |
| `diffusion` | Diffusion | 0 to 1 | 1 = 100% |  | `0.5` | yes |
| `modulation` | Modulation | 0 to 1 | 1 = 100% |  | `0.12` | yes |
| `width` | Width | 0 to 2 | 1 = 100% |  | `1` | yes |

### Soft clipper / shaper · `shape`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `drive` | Drive | 0 to 36 | dB |  | `9` | yes |
| `curve` | Curve | `"Tanh"`, `"Soft clip"`, `"Fold"`, `"Hard"` |  |  | `"Tanh"` |  |
| `bias` | Bias | -1 to 1 |  |  | `0` | yes |
| `tone` | Tone | 200 to 20000 | Hz | log, step 1 | `16000` | yes |
| `output` | Output | -36 to 6 | dB |  | `-6` | yes |
| `oversample` | 2× oversampling | `"Off"`, `"On"` |  |  | `"On"` |  |

### Open effect · `openEffect`

| Setting | Name | Values | Unit | Scale | Default | Automation |
|---|---|---|---|---|---|---|
| `plugin` | Plugin | `null`, or which plugin it is |  |  | `null` |  |
| `knobs` | Knobs | pairs of knob ID and value |  |  | `[]` |  |
| `state` | State | the plugin’s own data, base64, up to 1 MB |  |  | `""` |  |
| `moves` | Automated knobs | up to 8 automated knobs |  |  | `[]` |  |
| `move1`, `move2`, `move3`, `move4`, `move5`, `move6`, `move7`, `move8` | Automated knob 1 | 0 to 1 |  |  | `0` | yes |
