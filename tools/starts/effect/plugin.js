// What NAME is called, its knobs and its presets. The sound itself is made in audio.worklet.js, beside this file.
// Everything marked with → is there to be changed.
import {hz,number} from '../../core/describe.js';

export default {
 kind:'effect',
 // → The name on the screen. The name of this folder has to stay, because songs remember it.
 label:'NAME',
 // → One line for the list of effects, and words that find it there.
 description:'Make a sound pulse louder and quieter.',words:['tremolo','pulse'],
 // → Its place in that list: Essentials or Advanced.
 group:'Essentials',
 // → The knobs: name, lowest value, highest value, step, value at the start, unit. With 'log' at the end the low
 // values get more room, which suits Hz. audio.worklet.js reads a knob as at(p.speed,i), at(p.depth,i) and so on.
 params:{
  speed:number('Speed',.1,20,.1,4,'Hz','log'),
  depth:number('Depth',0,1,.01,.7,'%'),
  spread:number('Spread',0,1,.01,0,'%')
 },
 // → Presets: a name, and the knobs that differ from the start values above.
 presets:{
  Slow:{speed:.6,depth:.5},
  Chopper:{speed:9,depth:1},
  'Left and right':{speed:2,depth:.9,spread:1}
 },
 // The name of the code in audio.worklet.js. Both have to be the same.
 processor:'ID'
};
