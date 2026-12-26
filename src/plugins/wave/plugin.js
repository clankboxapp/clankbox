import {channelColors} from '../../theme.js';
import {fitLine} from '../../core/fit-line.js';
import {TABLES} from './tables.js';
import {TABLE_LEVELS,TABLE_SIZE} from './table-size.js';
import {readTable} from './own-table.js';
import {presets} from './presets.js';
// Wave Synth: two oscillators that move through wave tables, a sub, noise, two
// filters, three envelopes and three drawn LFOs. Settings are flat on the channel.
// Three kinds are records with a check of their own: own tables, LFO shapes and
// the list of connections.
export const MAX_UNISON=9,LFOS=3,ENVELOPES=3,CONNECTIONS=24,SHAPE_POINTS=32,TABLE_NAMES=[...Object.keys(TABLES),'Own'];
export const FILTER_KINDS=['Low 12','Low 24','Band','High 12','Notch'],ROUTES=['Filter 1','Filter 2','Both','No filter'];
export const RATES=['4 bars','2 bars','1 bar','1/2','1/4','1/4 T','1/8','1/8 T','1/16','1/16 T','1/32'],RATE_BARS={'4 bars':4,'2 bars':2,'1 bar':1},RATE_QUARTERS={'1/2':2,'1/4':1,'1/4 T':2/3,'1/8':.5,'1/8 T':1/3,'1/16':.25,'1/16 T':1/6,'1/32':.125};
const named=text=>{const [label,full=label]=text.split('|');return {label,full};};
const param=(label,min,max,step,value,unit,help,scale='linear')=>({...named(label),min,max,step,default:value,unit,help,scale,integer:step===1});
const choice=(label,options,help,value=options[0])=>({...named(label),options,default:value,help});
const level=(label,value,help)=>param(label,0,1,.001,value,'%',help);
const time=(label,value,help)=>param(label,.001,8,.001,value,'s',help,'log');
const sw=(label,help,value='Off')=>choice(label,['Off','On'],help,value);
const data=(label,value,check)=>({label,data:check,default:value,hidden:true,unit:'',scale:'linear'});
// The same, but the list can be longer or shorter.
const list=(label,value,check)=>({...data(label,value,check),anyLength:true});
const within=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;

// An LFO shape is a line through points: x from 0 to 1, y from −1 to 1, and how
// much the way to the next point bends. The last point leads back to the first.
export const validShape=s=>Array.isArray(s)&&s.length>0&&s.length<=SHAPE_POINTS&&s.every((p,i)=>Array.isArray(p)&&p.length===3&&within(p[0],0,1)&&within(p[1],-1,1)&&within(p[2],-1,1)&&(i?p[0]>=s[i-1][0]:p[0]===0));
export const SHAPES={Sine:[[0,0,.22],[.25,1,-.22],[.5,0,.22],[.75,-1,-.22]],Triangle:[[0,-1,0],[.5,1,0]],'Saw down':[[0,1,0],[1,-1,0]],'Saw up':[[0,-1,0],[1,1,0]],
 Square:[[0,1,0],[.5,1,0],[.5,-1,0],[1,-1,0]],Pump:[[0,-1,.6],[.6,1,0],[1,1,0]],Pluck:[[0,1,.8],[1,-1,0]],
 Steps:[[0,1,0],[.25,1,0],[.25,-.2,0],[.5,-.2,0],[.5,.5,0],[.75,.5,0],[.75,-1,0],[1,-1,0]]};
export function shapeAt(s,x){
 let i=s.length-1;while(i&&s[i][0]>x)i--;
 const [x0,y0,bend]=s[i],[x1,y1]=i+1<s.length?s[i+1]:[1,s[0][1]],w=x1-x0;if(w<=0)return y0;
 const t=Math.min(1,(x-x0)/w);return y0+(y1-y0)*(bend>=0?1-(1-t)**(1+4*bend):t**(1-4*bend));
}
export const waveParams={
 vol:level('Volume|Volume of the patch',.7,'Set how loud the patch is.'),
 mono:sw('Mono','Play one note at a time.'),
 glide:param('Glide',0,2,.001,0,'s','Slide from the last note to the new one.'),
 velVol:level('Velocity|Velocity to volume',.6,'Set how much softer a soft note is.'),
 subOn:sw('Sub','Add a deep sine under the note.'),
 subOct:param('Octave|Octave of the sub',-3,0,1,-1,'','Set how many octaves below the note it plays.'),
 subLevel:level('Level|Sub level',.5,'Set how loud the sub is.'),
 subTo:choice('To|Where the sub goes',ROUTES,'Choose which filter it goes through.','No filter'),
 noiseLevel:level('Level|Noise level',0,'Add noise.'),
 noiseTone:level('Tone|Noise tone',1,'Lower it for a darker noise.'),
 noiseTo:choice('To|Where the noise goes',ROUTES,'Choose which filter it goes through.'),
 order:choice('Order|Order of the filters',['In a row','Side by side'],'Send filter 1 into filter 2, or hear both beside each other.'),
 links:{fit:(m,put)=>{for(const c of Array.isArray(m)?m:[])put(c,'amount',-1,1);},...list('Connections',[],m=>Array.isArray(m)&&m.length<=CONNECTIONS&&m.every(c=>c&&Object.keys(c).length===3&&SOURCES.includes(c.from)&&TARGETS.includes(c.to)&&within(c.amount,-1,1))&&new Set(m.map(c=>c.from+'>'+c.to)).size===m.length)}
};
for(const [k,name,on] of [['a','A','On'],['b','B','Off']])Object.assign(waveParams,{
 [k+'On']:sw(name+'|Oscillator '+name,'Switch this oscillator on or off.',on),
 [k+'Table']:choice('Table|Table of oscillator '+name,TABLE_NAMES,'Choose what this oscillator moves through.'),
 [k+'Own']:data('Own table of oscillator '+name,'',v=>v===''||!!readTable(v)),
 [k+'Pos']:level('Position|Position of oscillator '+name,k==='a'?.66:.3,'Move through the table.'),
 [k+'Level']:level('Level|Level of oscillator '+name,.7,'Set how loud it is.'),
 [k+'Pan']:param('Pan|Pan of oscillator '+name,-1,1,.01,0,'pan','Move it left or right.'),
 [k+'Semi']:param('Pitch|Pitch of oscillator '+name,-36,36,1,0,'st','Tune it in semitones.'),
 [k+'Fine']:param('Fine|Fine tuning of oscillator '+name,-100,100,.1,0,'ct','Tune it in cents.'),
 [k+'Voices']:param('Voices|Unison voices of oscillator '+name,1,MAX_UNISON,1,1,'','Play several copies at once. 1 is off.'),
 [k+'Detune']:level('Detune|Unison detune of oscillator '+name,.2,'Set how far the copies are apart in pitch.'),
 [k+'Spread']:level('Spread|Unison spread of oscillator '+name,.7,'Set how far the copies are apart left and right.'),
 [k+'Phase']:level('Random|Random start of oscillator '+name,1,'Let every note begin at another place of the cycle.'),
 [k+'To']:choice('To|Where oscillator '+name+' goes',ROUTES,'Choose which filter it goes through.')
});
for(let n=1;n<=2;n++)Object.assign(waveParams,{
 ['f'+n+'On']:sw('Filter '+n,'Switch this filter on or off.',n===1?'On':'Off'),
 ['f'+n+'Kind']:choice('Kind|Kind of filter '+n,FILTER_KINDS,'Choose what it cuts away.',n===1?'Low 24':'High 12'),
 ['f'+n+'Cut']:param('Cutoff|Cutoff of filter '+n,20,20000,1,n===1?6000:200,'Hz','Set where it begins to cut.','log'),
 ['f'+n+'Res']:level('Resonance|Resonance of filter '+n,.15,'Lift what is near the cutoff.'),
 ['f'+n+'Drive']:level('Drive|Drive of filter '+n,0,'Push the sound into the filter until it growls.'),
 ['f'+n+'Key']:level('Key|Key tracking of filter '+n,.3,'Open the filter further for high notes.')
});
for(let n=1;n<=ENVELOPES;n++)Object.assign(waveParams,{
 ['e'+n+'A']:time('Attack|Attack of envelope '+n,.004,'Set how long it takes to rise.'),
 ['e'+n+'D']:time('Decay|Decay of envelope '+n,n===1?.4:.3,'Set how long it takes to fall to Sustain.'),
 ['e'+n+'S']:level('Sustain|Sustain of envelope '+n,n===1?.8:0,'Set the level while a key is down.'),
 ['e'+n+'R']:time('Release|Release of envelope '+n,.18,'Set how long it takes to end after you let go.')
});
for(let n=1;n<=LFOS;n++)Object.assign(waveParams,{
 ['l'+n+'Shape']:{...list('Shape of LFO '+n,SHAPES.Sine,validShape),fit:(line,put)=>fitLine(line,put,-1,1)},
 ['l'+n+'Sync']:sw('In time|LFO '+n+' in time','Follow the tempo of the song.','On'),
 ['l'+n+'Rate']:choice('Rate|Rate of LFO '+n,RATES,'Set how long one round takes.',['1/4','1 bar','1/8'][n-1]),
 ['l'+n+'Hz']:param('Speed|Speed of LFO '+n,.02,40,.01,2,'Hz','Set how many rounds it makes in a second.','log'),
 ['l'+n+'Start']:choice('Start|Start of LFO '+n,['With song','Each note','Once'],'Follow the song, begin again with every note, or run only once.')
});
// What can move, and what it can move.
export const SOURCES=['e2','e3','l1','l2','l3','vel','key','rand','e1'];
export const SOURCE_NAMES={e1:'Envelope 1',e2:'Envelope 2',e3:'Envelope 3',l1:'LFO 1',l2:'LFO 2',l3:'LFO 3',vel:'Velocity',key:'Key',rand:'Random'};
export const TARGETS=['aPos','aLevel','aPan','aFine','aSemi','aDetune','bPos','bLevel','bPan','bFine','bSemi','bDetune','subLevel','noiseLevel','noiseTone','f1Cut','f1Res','f1Drive','f2Cut','f2Res','f2Drive','vol'];
// What swings to both sides of a knob.
export const BOTH_SIDES=['l1','l2','l3','key','rand'];
// How far a full connection moves something: semitones, cents and octaves. Pan goes from the middle to one side, everything else
// from end to end.
export const REACH={aSemi:24,bSemi:24,aFine:100,bFine:100,f1Cut:8,f2Cut:8};
export const automated=['vol','aPos','bPos','aLevel','bLevel','f1Cut','f1Res','f2Cut','f2Res'];
export default {
 kind:'instrument',label:'Wave Synth',group:'Synths',after:'hexa',
 description:'Move through wave tables with two filters, drawn LFOs and a sub.',words:['wavetable','growl','supersaw','unison','lfo','pad','pluck','lead','reese'],
 capabilities:{pitched:true,sustains:true},defaults:{color:channelColors.aqua,volume:.65,route:3},
 params:waveParams,automated,presets,constants:{TABLE_SIZE,TABLE_LEVELS,TARGETS}
};
