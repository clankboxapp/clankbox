import {db,ms,number,says} from '../../core/describe.js';

export default {
 kind:'effect',label:'Transient shaper',group:'Essentials',after:'gate',
 description:'Give each hit more punch, or make it shorter, longer or softer.',words:['punch','attack','sustain','drums','snap','dynamics'],
 params:{
  attack:says(number('Attack',-1,1,.01,0,'%'),'Up gives the start of each hit more punch, down softens it'),
  body:says(number('Body',-1,1,.01,0,'%'),'Up brings out what follows the start of each hit, down makes the hit short and dry'),
  length:says(ms('Length',20,500,120),'Set how long a hit is taken to be. It decides what Body works on'),
  level:says(db('Level',-18,12,0),'Raise or lower the output level')
 },
 presets:{'Punchy drums':{attack:.6,body:-.15,level:-4},'Dry and tight':{attack:.2,body:-.8,length:70},'Bigger room':{body:.6,length:200,level:-2},
  'Soft edges':{attack:-.7},'Knock knock':{attack:1,body:-.6,length:90,level:-7}},
 processor:'clankerstudio-transient',
 hint:'Attack is the start of each hit, Body what follows. It works the same on loud and on quiet sounds.'
};
