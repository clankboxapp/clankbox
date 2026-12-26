import {number} from '../../core/describe.js';
import {fitLine} from '../../core/fit-line.js';
import {PATTERNS,partsOf,validPatterns} from './curves.js';
import {presets,start} from './presets.js';

export const LENGTHS=['1/4','1/2','1 bar','2 bars'];
export default {
 kind:'effect',label:'Stutter',group:'Essentials',after:'gate',
 description:'Repeat, reverse, slow down or gate a sound, in time with the song.',words:['glitch','repeat','reverse','scratch','tape stop','gate','chop','half speed'],
 params:{
  pattern:{...number('Pattern',1,PATTERNS,1,1),integer:true,jumps:true},
  length:{label:'Length',options:LENGTHS,default:'1 bar'},
  smooth:number('Smooth',.5,40,.1,5,'ms','log'),
  patterns:{label:'Patterns',data:validPatterns,fit:(list,put)=>{for(const p of Array.isArray(list)?list:[]){fitLine(p?.time,put,0,1,{closed:true,under:true});fitLine(p?.level,put,0,1,{closed:true});}},anyLength:true,default:start.patterns,hidden:true,unit:'',scale:'linear'}
 },
 presets,processor:'clankerstudio-stutter',place:true,
 // What the audio code needs besides knobs.
 data:values=>({patterns:values.patterns.map(p=>({time:partsOf(p.time,true),level:partsOf(p.level,false)}))}),
 hint:'It works only while the song plays.'
};
