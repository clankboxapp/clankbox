import {channelColors} from '../../theme.js';
const named=text=>{const [label,full=label]=text.split('|');return {label,full};};
const param=(label,min,max,step,value,unit,help,scale='linear')=>({...named(label),min,max,step,default:value,unit,help,scale});
const level=(label,value,help)=>param(label,0,1,.001,value,'%',help);
// From here on a note is loud, and plays with an accent.
export const LOUD=.95;
export default {
 kind:'instrument',label:'Acid Bass',group:'Synths',after:'wave',
 description:'One line that slides, squelches and screams.',words:['acid','squelch','slide','techno','bass','resonance','mono'],
 capabilities:{pitched:true,sustains:true},defaults:{color:channelColors.lime,volume:.7,route:2},
 params:{
  shape:{label:'Wave',full:'Wave',options:['Saw','Square'],default:'Saw',help:'Choose a bright or a hollow tone.'},
  cutoff:param('Cutoff',50,6000,1,420,'Hz','Set how far the filter is open. The most important knob.','log'),
  scream:level('Scream|Scream of the filter',.72,'Lift what is near the cutoff until it whistles.'),
  sweep:level('Sweep|Sweep of the filter',.5,'Set how far each note opens the filter.'),
  fall:param('Decay|Decay of the sweep',.03,2.5,.001,.3,'s','Set how long the filter takes to close again.','log'),
  accent:level('Accent|Strength of the accents',.6,'Set how much a loud note stands out.'),
  slide:param('Slide|Length of a slide',0,.5,.001,.07,'s','Set how long one note takes to reach the next.'),
  drive:level('Drive',.3,'Push it until it growls.')
 },
 automated:['cutoff','scream','sweep','fall','accent','slide','drive'],
 presets:{
  'Rubber Band':{cutoff:300,scream:.62,sweep:.42,fall:.2,accent:.5,slide:.09,drive:.15},
  'Night Bus':{cutoff:190,scream:.45,sweep:.3,fall:.45,accent:.35,slide:.12,drive:.1},
  'Angry Wasp':{cutoff:950,scream:.93,sweep:.55,fall:.22,accent:.8,slide:.05,drive:.7},
  'Hollow Walk':{shape:'Square',cutoff:360,scream:.6,sweep:.45,fall:.25,accent:.55,slide:.08,drive:.2},
  'Soda Can':{shape:'Square',cutoff:1300,scream:.88,sweep:.35,fall:.09,accent:.7,slide:.04,drive:.45},
  'Slow Bloom':{cutoff:140,scream:.8,sweep:.85,fall:1.6,accent:.6,slide:.14,drive:.35},
  'Basement':{cutoff:120,scream:.25,sweep:.25,fall:.18,accent:.4,slide:.06,drive:.5},
  'Laser Knees':{cutoff:520,scream:1,sweep:.75,fall:.14,accent:.9,slide:.1,drive:.55}
 }
};
