# Adding a plugin

**New here?** Start with [Your own plugin in five minutes](FIRST-PLUGIN.md). `npm run new` makes a folder that already works,
`npm run dev` plays every change at once, and `npm run check` says whether it is ready. This page has the details.

A plugin is one folder in `src/plugins/`. The folder name is the plugin ID: it starts with a small letter, has only
letters and digits after it, is saved in every song and never changes later. `npm run build` finds the folder. Nothing outside it needs an edit. Only plugins in this folder
at build time exist: songs cannot bring code, and nothing is loaded from the network.

| File | Needed for | Content |
|---|---|---|
| `plugin.js` | always | The descriptor. Plain data and small functions, no DOM and no audio nodes: Node reads it too |
| `audio.worklet.js` | effects with their own DSP | A class and one `host(name, Class)` line |
| `engine.js` | instruments, effects made of browser nodes | `export default` a class (instrument) or a build function (effect) |
| `panel.js` | only if the standard panel is not enough | `export default` a function that draws the panel |

## Smallest working effect

`src/plugins/halver/plugin.js`

```js
import {number} from '../../core/describe.js';

export default {
 kind:'effect',label:'Halver',group:'Advanced',
 description:'Turn a sound down by a share of its level.',words:['quieter'],
 params:{amount:number('Amount',0,1,.01,.5,'%')},
 presets:{Gentle:{amount:.25},Whisper:{amount:.9}},
 processor:'clankerstudio-halver'
};
```

`src/plugins/halver/audio.worklet.js`

```js
class Halver extends StereoProcessor{
 process([input],[out],p){
  for(let c=0;c<2;c++)for(let i=0;i<out[c].length;i++)out[c][i]=(input[c]?.[i]??0)*(1-at(p.amount,i));
  return !this.closed;
 }
}
host('clankerstudio-halver',Halver);
```

`at(p.name,i)` reads a parameter at one frame. `src/plugins/gate/` is an effect with delay, meters and a lamp.

## Smallest instrument with held notes

`src/plugins/reed/plugin.js`

```js
import {number} from '../../core/describe.js';
import {channelColors} from '../../theme.js';

export default {
 kind:'instrument',label:'Reed',group:'Advanced',
 description:'Hold a thin, buzzing tone.',words:['organ'],
 capabilities:{pitched:true,sustains:true},
 defaults:{color:channelColors.lemon,volume:.5,route:3},
 params:{tone:number('Tone',200,8000,1,1800,'Hz','log'),fade:number('Fade',.01,1,.001,.08,'s','log')},
 presets:{Dark:{tone:500},Dim:{tone:900},Open:{tone:3600},Bright:{tone:7000},Long:{fade:.6},Soft:{tone:700,fade:.3}}
};
```

`src/plugins/reed/engine.js`

```js
import {Project} from '../../core/project.js';
import {Instrument,Voice} from '../../engine/voices.js';

const LEVEL=.4,RISE=.005;
export default class Reed extends Instrument{
 // A step has no length of its own, so it holds the sound for one step.
 stepHold(){return this.engine.stepSeconds;}
 trigger(note,velocity,time,duration,live=false){
  const e=this.engine,c=this.channel,ctx=e.ctx;
  e.limit(time);
  const voice=new Voice(e,c,time,Infinity,e.buses.get(c.id).gain,velocity,0);
  const osc=ctx.createOscillator(),amp=voice.keep(ctx.createGain());
  osc.type='sawtooth';osc.frequency.value=440*2**((note+c.pitch+Project.master.pitch-69)/12);
  osc.connect(voice.filter('lowpass',c.tone)).connect(amp).connect(voice.sum);
  voice.track(osc);osc.start(time);
  amp.gain.setValueAtTime(0,time);amp.gain.linearRampToValueAtTime(LEVEL,time+RISE);
  voice.noteOff=at=>{
   if(voice.cancelled||Number.isFinite(voice.end))return;
   const from=Math.max(at,time+RISE);
   voice.end=from+c.fade;
   amp.gain.setValueAtTime(LEVEL,from);amp.gain.linearRampToValueAtTime(0,voice.end);
   osc.stop(voice.end);
  };
  if(!live)voice.noteOff(time+(duration??this.stepHold()));
  return voice;
 }
}
```

### How an instrument is played

The app calls `trigger(note,velocity,time,duration,live)` for every hit and expects the voice back, or nothing if
the hit is silent.

| Argument | Meaning |
|---|---|
| `note` | MIDI key, 60 is C5. A step with a pitch can be between two keys |
| `velocity` | Above 0, up to 1 |
| `time` | Start in seconds on the clock of `this.engine.ctx`. It is in the future. Schedule everything from it and never read the current time: an export runs the same code |
| `duration` | Seconds a note is held. Undefined for a step, for a live key, and always with `oneShot:true` |
| `live` | True for a key somebody holds now. Its end is not known yet |

- **A note ends** in one of three ways. With `duration` the instrument plans the end itself, inside `trigger`. A step
  brings no `duration` and holds for `stepHold()` seconds. A `oneShot` instrument ignores both and fades by itself, as
  `src/plugins/chime/` does.
- **A key release arrives** as one call of `voice.noteOff(time)` on the voice that `trigger` returned with `live` true.
  Start the fade at that time and stop the sources after it. It can come before the attack has ended, or twice.
- **`Voice` does the rest.** Pass every source to `voice.track` and every other node to `voice.keep`. When the last
  source has stopped, the voice disconnects them. Stop, choke groups and the voice limit fade `voice.gate`, so keep your
  own envelope on another node. `voice.end` is the time the sound is over: set it as soon as it is known.
- **Settings are fields of the channel:** `c.tone`, `c.fade`. So a setting cannot have the name of a field every channel
  has, such as `pitch`, `pan` or `color`. The build stops and names it. The list is `channelFields` in
  `src/core/describe.js`. `says(param, 'one sentence')` gives a knob its own help text. Do that whenever its name
  means something else in your plugin than in `src/ui/control-help.js`, which speaks for all others.
- `e.limit(time)` keeps the number of voices in bounds. Call it before making one.

## What the descriptor can say

| Field | Meaning | If left out |
|---|---|---|
| `kind`, `label`, `params` | `'effect'` or `'instrument'`, the name shown, the controls with range and default | required |
| `description`, `words`, `group`, `after` | Picker text, extra search words, `Essentials`, `Synths`, `Advanced` or `Legacy`, and the plugin it follows | label, none, Essentials, last |
| `presets` | Name and changed values. `Default` is made from the parameters. Give an effect two or more, an instrument seven or more | the tests of the team fail, `npm run check` does not |
| `mix`, `sendMix` | Wet mix of a new slot, and on a send | 1, same as `mix` |
| `processor`, `constants` | Worklet name, and constants its code can use | none |
| `latency(slot,rate)` | Whole frames the slot is delayed | 0 |
| `alignedDry` | The processor sends its delayed dry signal on a second output. Set it whenever there is latency | false |
| `meters`, `meterHint(stats,silent)`, `lamp` | Input, reduction and output meters, the line below them, a light. The processor must answer `report` | none |
| `limits` | Counts as a limiter in the Master badge. A function of the values if it does not always limit | false |
| `place` | `true`: the audio code can ask `placeAt(frame)` where the song is. `'chords'`: it gets the chords of the song with it, see `src/plugins/vocoder/` | none |
| `keyed` | A second input, the insert chosen in the parameter `sidechain`. Needs `internal:['mainDelay','keyDelay']` and `alignedDry` | false |
| `keeps` | Parameters of an effect that loading a preset leaves as they are | none |
| `hint` | A line under the controls. Longer texts go into `docs/GUIDE.md` | none |
| `automated` | Parameters that can be automated | all of an effect's numbers, none of an instrument's |
| `capabilities`, `defaults`, `oneShot` | Instruments: `pitched`, `sustains`, and the color (one of `channelColors` in `src/theme.js`), volume and route of a new channel | see `core/registry.js` |
| `capabilities.refs`, `withSound(item)`, `soundMenu` | Instruments that play a sound of the library: the fields that hold its ID, with a built-in one in `defaults`. The song then brings it along. `withSound` gives the settings for a sound that somebody opens from its menu, `soundMenu` is the line there, see `src/plugins/grain/` | none |
| `version`, `migrate(values,from)` | Raise when saved songs need other values | 1 |
| `presetVersion`, `migratePreset(values,from)` | The same for presets a user saved | 1 |

## Steps

1. Make the folder with `npm run new`, or by hand. While you work, `npm run dev` shows every saved change, and `npm run check -- its-name` asks
   the basic questions in plain words. Then run `npm run build`.
2. Browser checks need Playwright once: `npm install --no-save playwright`. It uses the Chrome you have installed.
3. Run `npm run test:browser -- --browser=chrome --only="every plugin"`. It asks every plugin whether it opens, has a Default
   preset, sounds, is silent when it should be, ends after a key release, saves and reopens exactly, and reports its real delay.
4. Listen to it live and in an export.
5. The Clankbox team does this and the next step when a plugin is accepted. Before it ships, add its worklet hash to `test/golden.json`. `node test/browser.mjs --golden-only` prints it as "No
   reference yet". Add new entries only and never change an old one.
6. Run `node test/plugin-tables.mjs`, which adds it to docs/FORMAT-PLUGINS.md. Add it to the plugin tables in docs/MANUAL.md and put new checks of its own sound in `src/checks/`.
