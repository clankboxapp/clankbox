import {channelColors} from '../../theme.js';
const named=text=>{const [label,full=label]=text.split('|');return {label,full};};
const param=(label,min,max,step,value,unit,help,scale='linear')=>({...named(label),min,max,step,default:value,unit,help,scale});
const level=(label,value,help)=>param(label,0,1,.001,value,'%',help);
const pick=(label,options,value,help)=>({...named(label),options,default:value,help});
export default {
 kind:'instrument',label:'Plucked Strings',group:'Synths',after:'acid',
 description:'Pluck a guitar, a harp or a string that nobody has built yet.',words:['guitar','harp','kalimba','bass','pluck','strum','banjo','ukulele','koto','music box','acoustic'],
 capabilities:{pitched:true,sustains:true},defaults:{color:channelColors.tangerine,volume:.7,route:3},
 params:{
  place:param('Place|Place of the finger',.02,.5,.001,.16,'%','Set where the string is plucked. Near its end it sounds thin and sharp, in the middle round and hollow.'),
  hard:level('Force|Force of the finger',.5,'Set how hard it is plucked. A soft thumb on the left, a hard pick on the right.'),
  ring:param('Ring|Ring of the string',.08,14,.001,3.5,'s','Set how long the string rings.','log'),
  bright:level('Bright|Brightness of the string',.5,'Set how long the high tones last. New strings on the right, old ones on the left.'),
  metal:level('Metal|Stiffness of the string',0,'Make the string stiff, until it rings like a bar of metal.'),
  body:level('Body|Body of the instrument',.6,'Set how much of the wooden box you hear.'),
  size:level('Size|Size of the body',.5,'Set how big the box is, from a toy to a double bass.'),
  strum:param('Strum|Time between two strings',0,.12,.001,.018,'s','Set how slowly the hand goes across a chord. At 0 all notes begin together.'),
  way:pick('Hand|Way of the hand',['Down','Up','In turns'],'Down','Choose where a chord begins. In turns goes down on each beat and up between them.'),
  after:pick('Then|After the key',['Stop','Ring on'],'Stop','Choose what happens when the note ends: a hand stops the string, or it rings on.')
 },
 automated:['ring','bright'],
 presets:{
  'Campfire':{place:.18,hard:.52,ring:4.2,bright:.52,body:.62,size:.55,strum:.022},
  'Steel Porch':{place:.09,hard:.78,ring:6,bright:.72,body:.45,size:.52,strum:.022,way:'In turns'},
  'Cloud Harp':{place:.36,hard:.3,ring:8,bright:.5,body:.35,size:.75,strum:.045,after:'Ring on'},
  'Thumb Piano':{place:.42,hard:.35,ring:.9,bright:.16,metal:.55,body:.75,size:.3,strum:.012,after:'Ring on'},
  'Palm Bass':{place:.2,hard:.42,ring:.42,bright:.18,body:.5,size:.75,strum:0},
  'Tiny Island':{place:.24,hard:.45,ring:1.1,bright:.38,body:.8,size:.15,strum:.02,way:'In turns'},
  'Silk Garden':{place:.05,hard:.62,ring:2.6,bright:.56,body:.3,size:.35,strum:.03,after:'Ring on'},
  'Music Box':{place:.5,hard:.7,ring:2.4,bright:.62,metal:.95,body:.15,size:.08,strum:.008,after:'Ring on'},
  'Rusty Wire':{place:.04,hard:.82,ring:1.8,bright:.8,metal:.35,body:.7,size:.38,strum:.012,way:'In turns'}
 }
};
