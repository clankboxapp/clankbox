import {channelColors} from '../theme.js';
// Flat parameter names double as the preset keys in v8 channel records.
const param=(label,min,max,step,value,unit,help,scale='linear')=>
 ({label,min,max,step,default:value,unit,help,scale,integer:step===1});
const choice=(label,options,help)=>({label,options,default:options[0],help});
const pct=(label,value,help)=>param(label,0,1,.01,value,'%',help);
const time=(label,value,help)=>param(label,.002,8,.001,value,'s',help,'log');
const attack=time('Attack',.006,'Fade in each note more slowly.');
const release=time('Release',.14,'Set how long a note fades after you let go.');
const triple={};
for(let i=1;i<=3;i++){
 const id='o'+i;
 triple[id+'Shape']=choice('Shape',['Sine','Triangle','Square','Saw','Rounded saw','Noise','Custom'],'Choose the tone. Noise ignores pitch and phase. Custom plays one cycle of any sound.');
 triple[id+'Cycle']={label:'Custom shape',cycle:true,unit:'',scale:'linear',default:'',help:'Pick a built-in shape, or load a sound to repeat as one cycle.'};
 triple[id+'Invert']=choice('Invert',['Off','On'],'Flip polarity to change how this row combines with the others.');
 triple[id+'Phase']=param('Phase offset',-180,180,1,0,'°','Positive starts the right side this far further into its cycle than the left. Negative does the same to the left side. The centre is off.');
 triple[id+'Detune']=param('Detune',-50,50,1,0,'ct','Positive tunes the left copy down and the right copy up by this many cents. Negative does the reverse. The centre is off.');
 triple[id+'Coarse']=param('Coarse',-24,24,1,0,'st','Transpose this oscillator in semitones.');
 triple[id+'Fine']=param('Fine',-1,1,.01,0,'st','Tune between semitones.');
 triple[id+'Pan']=param('Pan',-1,1,.01,0,'pan','Move this row left or right.');
 // Row 1 has no level of its own. It gets what rows 2 and 3 leave.
 if(i>1)triple[id+'Level']=param('Mix level',0,1,.001,0,'%',i===3?'Share of the whole mix':'Share of what row 3 leaves');
}
triple.o1Shape.default='Saw';
const stage=(label,value,help)=>param(label,.001,8,.001,value,'s',help,'log');
Object.assign(triple,{
 am:choice('AM from osc 3',['Off','On'],'Use row 3 to pulse the volume of rows 1 and 2 instead of hearing it directly. Level 3 sets depth.'),
 randomize:pct('Phase randomness',0,'Vary the starting phase per note. The same sequence repeats on export.'),
 // Channel settings. Off means notes start and stop at once, and no filter.
 envelopeOn:choice('Volume envelope',['Off','On'],'Shape each note with the volume envelope and the pitch envelope. Off starts and stops notes at once.'),
 filterOn:choice('Filter',['Off','On'],'Pass the sound through the filter and its cutoff envelope. Off leaves the sound unfiltered.'),
 attack,decay:time('Decay',.24,'Set how long it takes to reach the held level.'),
 sustain:pct('Sustain',.78,'Set volume while a key stays down.'),release,
 cutoff:param('Cutoff',20,20000,1,12000,'Hz','Lower the cutoff for a darker tone.','log'),
 q:param('Resonance',.1,22,.1,1,'dB','Emphasize the frequencies near cutoff.'),
 hold:param('Hold',0,4,.001,0,'s','Stay at full level this long before the decay starts.'),
 cutAmount:param('Amount',-1,1,.01,0,'%','Move Cutoff with this envelope. 100% opens it by five octaves.'),
 cutAttack:stage('Attack',.001,'Set how long the cutoff takes to reach the full amount.'),
 cutDecay:stage('Decay',.2,'Set how long the cutoff takes to settle to Sustain.'),
 cutSustain:pct('Sustain',0,'Set how much of the amount stays while a key is down.'),
 cutRelease:stage('Release',.14,'Set how long the cutoff takes to return after you let go.'),
 mono:choice('Mono',['Off','On'],'Play one note at a time. A new note cuts the last one.'),
 slide:param('Slide',0,2,.001,0,'s','Glide from the last note to the new one. Works while Mono is on.'),
 pitchAmount:param('Amount',-48,48,1,0,'st','Bend the pitch with this envelope.'),
 pitchAttack:stage('Attack',.001,'Set how long the pitch takes to reach the full amount.'),
 pitchDecay:stage('Decay',.12,'Set how long the pitch takes to settle to Sustain.'),
 pitchSustain:pct('Sustain',0,'Set how much of the bend stays while a key is down.'),
 pitchRelease:stage('Release',.14,'Set how long the pitch takes to return after you let go.'),
 // Kept in the song but never shown. The overall level of a converted song,
 // and whether it used the first release's wave tables.
 hq:{label:'HQ',options:['Off','On'],default:'Off',hidden:true,help:'The smooth wave tables of a converted song.'},
 trim:{label:'Converted level',min:0,max:3,step:.000001,default:1,unit:'',scale:'linear',hidden:true,help:'The overall level of a converted song.'},
 spectrum:{label:'Converted tables',min:0,max:1,step:1,integer:true,default:0,unit:'',scale:'linear',hidden:true,help:'The wave tables of a converted song.'}
});
// Row 3 takes its share first, row 2 a share of what is left and row 1 the
// remainder, so the three always make up the whole. As the AM source row 3 is
// not heard, and rows 1 and 2 share everything. Its level is then the depth.
export function tripleMix(c){
 const am=c.am==='On',rest=am?1:1-c.o3Level;
 return [c.trim*rest*(1-c.o2Level),c.trim*rest*c.o2Level,(am?1:c.trim)*c.o3Level];
}
// Older channels had three free levels. Keep their ratios and overall level.
const tripleDefaults=Object.fromEntries(Object.entries(triple).map(([key,p])=>[key,p.default]));
export function upgradeTriple(values,from){
 const {o1Level:a,o2Level:b,o3Level:c,...rest}=values,am=values.am==='On',sum=a+b+(am?0:c);
 return {...tripleDefaults,...rest,hq:'On',spectrum:from===1?1:0,trim:sum,o2Level:a+b?b/(a+b):0,o3Level:am?c:sum?c/sum:0};
}
// Version 5 centres Phase offset and adds the two switches. Every older
// channel keeps its shaping on, so it sounds as before.
export function migrateTriple(values,from){
 const next=from<4?upgradeTriple(values,from):{...tripleDefaults,...values};
 for(let i=1;i<=3;i++){const key='o'+i+'Phase';if(next[key]>180)next[key]-=360;}
 return {...next,envelopeOn:'On',filterOn:'On'};
}
const shaped={envelopeOn:'On',filterOn:'On'};
const duo={
 wave:param('Wave',-24,12,.1,-12,'dB','Brighten the modulator by raising its upper harmonics.'),
 coarse:param('Coarse',-3,3,1,0,'oct','Shift the whole instrument by octaves.'),
 rate:param('LFO rate',.1,20,.01,5,'Hz','Set the speed of the pitch wobble.','log'),
 vibrato:param('Vibrato',0,100,1,0,'ct','Set the depth of the pitch wobble.'),
 attack,decay:time('Decay',2.8,'Set how long a held note rings before fading away.'),release,
 modCoarse:param('Coarse',1,16,1,2,'×','Multiply the played frequency to set the spacing of overtones.'),
 modFine:param('Fine',-.99,.99,.01,0,'×','Offset the multiplier to make the tone more metallic.'),
 sensitivity:{...pct('Velocity sensitivity',.55,'Make harder strikes brighter.'),caption:'Velocity'},
 pass:pct('Pass-through',.06,'Mix the modulator directly into the sound.'),
 init:pct('Init',.52,'Set the initial strength of the modulation.'),
 time:time('Time',.32,'Set how quickly the brightness settles to Sustain.'),
 sustain:pct('Sustain',.08,'Set the modulation level while the key is held.'),
 modRelease:time('Release',.08,'Fade out the modulator after the key is released.')
};
function instrument(label,color,params,bank){
 const base=Object.fromEntries(Object.entries(params).map(([key,p])=>[key,p.default]));
 const factoryPresets={Default:base};
 for(const [name,changes] of Object.entries(bank))factoryPresets[name]={...base,...changes};
 return {label,params,factoryPresets,capabilities:{pitched:true,sustains:true},
  defaults:{volume:.68,route:3,color}};
}
export const oscillatorInstruments={
 tripleOsc:{version:5,retired:['o1Level'],migrate:migrateTriple,...instrument('Triple Osc',channelColors.aqua,triple,{
  'Raw saw lead':{...shaped,o2Shape:'Saw',o2Fine:.07,o2Level:.5,attack:.002,sustain:.85,release:.1,cutoff:18000},
  'Raw square lead':{...shaped,o1Shape:'Square',o2Shape:'Square',o2Coarse:12,o2Level:.28,attack:.002,release:.1,cutoff:16000},
  'Detuned rave lead':{...shaped,o1Detune:9,o2Shape:'Saw',o2Fine:.12,o2Detune:14,o2Level:.5,o3Shape:'Saw',o3Fine:-.12,o3Detune:-14,o3Level:.33,randomize:1,attack:.002,sustain:.9,release:.16,cutoff:18000},
  'Raw pluck':{...shaped,o2Shape:'Square',o2Coarse:12,o2Level:.25,attack:.002,decay:.24,sustain:0,release:.12,cutoff:6500},
  'Old string pad':{...shaped,o1Shape:'Rounded saw',o1Detune:12,o2Shape:'Saw',o2Fine:.06,o2Phase:90,o2Detune:-9,o2Level:.45,o3Shape:'Rounded saw',o3Coarse:12,o3Level:.2,randomize:1,attack:.32,release:.9,cutoff:5200},
  'Raw bass':{...shaped,o1Shape:'Square',o1Coarse:-12,o2Shape:'Saw',o2Coarse:-12,o2Level:.42,attack:.002,decay:.3,sustain:.55,release:.08,cutoff:1500,q:4},
  'Punch lead':{...shaped,o2Shape:'Square',o2Fine:.05,o2Level:.4,attack:.002,hold:.03,decay:.2,sustain:.7,release:.1,cutoff:3400,q:3,cutAmount:.45,cutDecay:.16,cutSustain:.2,pitchAmount:12,pitchDecay:.035,mono:'On',slide:.06},
  'Rave stab':{...shaped,o1Detune:7,o2Shape:'Saw',o2Coarse:7,o2Level:.45,o3Shape:'Square',o3Coarse:12,o3Level:.25,randomize:.6,attack:.002,hold:.05,decay:.28,sustain:0,release:.14,cutoff:900,q:5,cutAmount:.8,cutDecay:.22},
  'Zap':{...shaped,o2Shape:'Square',o2Level:.35,attack:.002,decay:.22,sustain:0,release:.06,cutoff:14000,pitchAmount:48,pitchDecay:.11},
  'Clear octave lead':{...shaped,o1Shape:'Sine',o2Shape:'Rounded saw',o2Coarse:12,o2Level:.206,o3Shape:'Triangle',o3Coarse:-12,o3Level:.236,release:.19},
  'Round sub bass':{...shaped,o1Shape:'Sine',o1Coarse:-12,o2Shape:'Triangle',o2Level:.213,cutoff:560,sustain:.52},
  'Wide saw brass':{...shaped,o1Detune:7,o2Shape:'Rounded saw',o2Fine:-.08,o2Level:.342,attack:.045,cutoff:3200},
  'Hollow square lead':{...shaped,o1Shape:'Square',o2Coarse:12,o2Level:.167,cutoff:4600},
  'Soft plucked fifth':{...shaped,o1Shape:'Triangle',o2Coarse:7,o2Level:.359,decay:.36,sustain:0,release:.23},
  'Slow velvet pad':{...shaped,o1Shape:'Rounded saw',o1Detune:10,o2Shape:'Triangle',o2Coarse:12,o2Level:.333,randomize:.65,attack:.38,release:1.2,cutoff:1700},
  'Metallic AM keys':{...shaped,o1Shape:'Triangle',o2Coarse:12,o2Level:.206,o3Coarse:19,o3Level:.85,am:'On',decay:.72,sustain:.14},
  'Breathy flute':{...shaped,o1Shape:'Sine',o2Shape:'Noise',o2Level:.115,o3Coarse:12,o3Level:.117,cutoff:2100,attack:.05,release:.24}
 })},
 fmDuo:instrument('FM Duo',channelColors.grape,duo,{
  'Silver chime':{wave:-9,modCoarse:7,modFine:.13,init:.23,time:.24,sustain:.012,release:.8,decay:1.6},
  'Copper bell':{modCoarse:3,modFine:.51,time:1.1,init:.75,decay:4.6,release:1.3,modRelease:.55},
  'Soft electric piano':{wave:-20,init:.36,time:.16,sensitivity:.84,decay:3.6,sustain:.04,pass:.03},
  'Bright wire pluck':{wave:3,modCoarse:5,init:.62,time:.08,decay:.72,sustain:.01},
  'Rubber bass':{coarse:-1,modCoarse:1,init:.39,time:.12,sustain:.13,pass:.16,decay:2.2},
  'Clear glass':{modCoarse:6,modFine:.23,pass:.18,init:.29,time:.54,release:1.1,modRelease:.47},
  'Vibrato reed':{modCoarse:1,wave:2,attack:.04,init:.23,sustain:.32,rate:5.4,vibrato:14,decay:7},
  'Warm marimba':{modCoarse:4,wave:-22,init:.54,time:.045,decay:1.25,pass:.14,sustain:.02}
 })
};
