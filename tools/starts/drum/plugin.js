// What NAME is called, its knobs and its presets. The sound itself is made in engine.js, beside this file.
// Everything marked with → is there to be changed.
import {number} from '../../core/describe.js';
import {channelColors} from '../../theme.js';

export default {
 kind:'instrument',
 // → The name on the screen. The name of this folder has to stay, because songs remember it.
 label:'NAME',
 // → One line for the list of instruments, and words that find it there.
 description:'Hit a deep drum with a click.',words:['drum','kick','tom'],
 // → Its place in that list: Essentials, Synths or Advanced.
 group:'Essentials',
 // oneShot: every hit plays to its own end, however long the note is.
 capabilities:{pitched:true},oneShot:true,
 // → The colour of a new channel: fizz, coral, tangerine, lemon, lime, mint, aqua, sky, blueberry, grape, orchid
 // or cloud. And how loud it starts, from 0 to 1.
 defaults:{color:channelColors.tangerine,volume:.7,route:1},
 // → The knobs: name, lowest value, highest value, step, value at the start, unit. With 'log' at the end the low
 // values get more room, which suits Hz and seconds. engine.js reads a knob as c.low, c.length and so on.
 params:{
  low:number('Pitch at the end',30,400,1,62,'Hz','log'),
  drop:number('Drop',1,12,.1,5,'×'),
  length:number('Length',.03,2,.001,.4,'s','log'),
  click:number('Click',0,1,.01,.35,'%')
 },
 // → Presets: a name, and the knobs that differ from the start values above.
 presets:{
  Deep:{low:42,length:.8},
  Short:{length:.12},
  Tom:{low:130,drop:2,length:.35,click:.15},
  Wood:{low:320,drop:1.4,length:.06,click:.6},
  Boom:{low:36,drop:8,length:1.6,click:.1},
  Laser:{low:90,drop:12,length:.25,click:0},
  Tap:{low:220,drop:1,length:.05,click:.2}
 }
};
