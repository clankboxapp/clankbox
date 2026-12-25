// What NAME is called, its knobs and its presets. The sound itself is made in engine.js, beside this file.
// Everything marked with → is there to be changed.
import {choice,number} from '../../core/describe.js';
import {channelColors} from '../../theme.js';

export default {
 kind:'instrument',
 // → The name on the screen. The name of this folder has to stay, because songs remember it.
 label:'NAME',
 // → One line for the list of instruments, and words that find it there.
 description:'Play a warm, buzzing note.',words:['lead','saw'],
 // → Its place in that list: Essentials, Synths or Advanced.
 group:'Synths',
 capabilities:{pitched:true,sustains:true},
 // → The colour of a new channel: fizz, coral, tangerine, lemon, lime, mint, aqua, sky, blueberry, grape, orchid
 // or cloud. And how loud it starts, from 0 to 1.
 defaults:{color:channelColors.mint,volume:.5,route:3},
 // → The knobs: name, lowest value, highest value, step, value at the start, unit. With 'log' at the end the low
 // values get more room, which suits Hz and seconds. engine.js reads a knob as c.tone, c.fade and so on.
 params:{
  wave:choice('Wave',['Sawtooth','Square','Triangle','Sine'],'Sawtooth'),
  tone:number('Tone',200,8000,1,1800,'Hz','log'),
  detune:number('Detune',0,50,.1,9,'ct'),
  fade:number('Fade',.01,3,.001,.25,'s','log')
 },
 // → Presets: a name, and the knobs that differ from the start values above.
 presets:{
  Dark:{tone:500},
  Bright:{tone:7000,detune:14},
  Hollow:{wave:'Square',tone:1200},
  Soft:{wave:'Triangle',fade:.6},
  Pure:{wave:'Sine',detune:0},
  Wide:{detune:38,tone:2600},
  Long:{fade:2,tone:1000}
 }
};
