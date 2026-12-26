import {HAIR,fitList} from './fit-line.js';
import {channelColors} from '../theme.js';
// Hexa Synth: six operators, an FM and RM matrix, unison, Filter 1 and a
// chorus. Settings are flat on the channel like the other compact synths.
// Harmonics, articulations, the matrix and the patch info are fixed-shape
// data fields: `data` marks them and checks them, and they are never automated.
export const OPS=6,HARMONICS=128,TABLE=4096,MAP_POINTS=5,ENV_POINTS=4,MAX_UNISON=9;
export const TARGETS=['Pan','Vol','Pitch','Phase'];
export const MAPS=['key','vel','mx','my','rand','uni'];
export const FILTER_TYPES=['SVF','LP','BP','Notch','HP','AP','Low shelf','Peaking','High shelf'];
export const BANDWIDTHS=['Off','x1','x2','x3'];
// 100% FM is a modulation index of 2π radians. A depth of 15.9% is index 1.
// Unison detune at PT 100% puts the outermost voices 50 cents from the centre.
export const UNISON_CENTS=50;
// Filter 1 articulation at full amount moves the cutoff by ten octaves.
export const CUT_OCTAVES=10;

// 'Detune|Unison detune' is the short label on the panel and the full name, which
// starts the tooltip and names the control everywhere else.
const named=text=>{const [label,full=label]=text.split('|');return {label,full};};
const param=(label,min,max,step,value,unit,help,scale='linear')=>
 ({...named(label),min,max,step,default:value,unit,help,scale,integer:step===1});
const choice=(label,options,help,value=options[0])=>({...named(label),options,default:value,help});
const level=(label,value,help)=>param(label,0,1,.001,value,'%',help);
const signed=(label,value,help)=>param(label,-1,1,.001,value,'%',help);
const sw=(label,help,value='Off')=>choice(label,['Off','On'],help,value);
const fixed=(n,v)=>Array.from({length:n},()=>v);
const numbers=(list,n,lo,hi)=>Array.isArray(list)&&list.length===n&&list.every(v=>Number.isFinite(v)&&v>=lo&&v<=hi);
const isBool=v=>v===true||v===false;
const data=(label,value,check,fit)=>({label,data:check,fit,default:value,hidden:true,unit:'',scale:'linear'});
const signedList=(list,put)=>fitList(list,put,-1,1);

// An articulation: an ADSR envelope with a sustain marker, an LFO with its own
// two-point envelope, and six mapping curves. Volume curves run 0 to 1, the
// other targets −1 to 1 around zero.
export function articulation(unipolar){
 const rest=unipolar?1:0;
 return {
  env:{on:false,att:.5,dec:.5,sus:.5,rel:.5,t:[0,.01,.3,.6],y:unipolar?[0,1,.8,0]:[0,.5,0,0],s:2},
  lfo:{on:false,spd:.5,tens:0,sk:0,pw:.5,t:[0,0],y:[1,1]},
  ...Object.fromEntries(MAPS.map(k=>[k,{on:false,y:fixed(MAP_POINTS,rest)}]))
 };
}
function validArticulation(a,unipolar){
 const lo=unipolar?0:-1;
 if(!a||typeof a!=='object')return false;
 const {env,lfo}=a;
 if(!env||!isBool(env.on)||!['att','dec','sus','rel'].every(k=>Number.isFinite(env[k])&&env[k]>=0&&env[k]<=1))return false;
 if(!numbers(env.t,ENV_POINTS,0,60)||env.t[0]!==0||env.t.some((t,i)=>i&&t<env.t[i-1]))return false;
 if(!numbers(env.y,ENV_POINTS,lo,1)||!Number.isInteger(env.s)||env.s<-1||env.s>=ENV_POINTS)return false;
 if(!lfo||!isBool(lfo.on)||!numbers([lfo.spd],1,0,1)||!numbers([lfo.tens,lfo.sk],2,-1,1)||!numbers([lfo.pw],1,.02,.98))return false;
 if(!numbers(lfo.t,2,0,60)||lfo.t[0]!==0||lfo.t[1]<0||!numbers(lfo.y,2,0,1))return false;
 return MAPS.every(k=>a[k]&&isBool(a[k].on)&&numbers(a[k].y,MAP_POINTS,lo,1));
}
function fitArticulation(a,put,unipolar){
 const {env,lfo}=a??{};for(const k of ['att','dec','sus','rel'])put(env,k,0,1);
 put(env,'s',-1,ENV_POINTS-1,true);
 if(Array.isArray(env?.t))for(const i of env.t.keys())put(env.t,i,i?env.t[i-1]:0,i?60:0,false,HAIR);
 fitList(env?.y,put,unipolar?0:-1,1);put(lfo,'spd',0,1);put(lfo,'tens',-1,1);put(lfo,'sk',-1,1);put(lfo,'pw',.02,.98);
 if(lfo?.t){put(lfo.t,0,0,0,false,HAIR);put(lfo.t,1,0,60);}fitList(lfo?.y,put,0,1);for(const k of MAPS)fitList(a?.[k]?.y,put,unipolar?0:-1,1);
}
const harmonicDefault=()=>({a:[1,...fixed(HARMONICS-1,0)],p:fixed(HARMONICS,0)});
const validHarmonics=h=>!!h&&numbers(h.a,HARMONICS,0,1)&&numbers(h.p,HARMONICS,0,1);
const text=(v,n)=>typeof v==='string'&&v.length<=n;

const time=(label,value,help)=>param(label,.001,2,.001,value,'s',help,'log');
const STAGES={Att:'Attack',Dec:'Decay',Sus:'Sustain',Rel:'Release'};
export const hexaParams={
 vol:level('Volume|Master volume',.8,'Set the master level of the patch.'),
 lfo:signed('LFO|LFO depth of the whole patch',1,'Scale every LFO in the patch. The centre turns all of them off. Negative turns them upside down.'),
 masterPitch:param('Pitch|Master pitch',-24,24,.01,0,'st','Shift the whole patch by up to two octaves.'),
 ...Object.fromEntries(Object.keys(STAGES).flatMap(s=>[
  ['gVol'+s,signed(STAGES[s]+'|'+STAGES[s]+' of all volume envelopes',0,'Offset the '+STAGES[s].toLowerCase()+' knob of every volume envelope that is on.')],
  ['gFlt'+s,signed(STAGES[s]+'|'+STAGES[s]+' of all filter envelopes',0,'Offset the '+STAGES[s].toLowerCase()+' knob of every cutoff and resonance envelope that is on.')]])),
 uniOrd:param('Voices|Unison voices',1,MAX_UNISON,1,1,'','Voices per note. 1 is off.'),
 uniPan:level('Pan|Unison pan',.7,'Spread the unison voices across the stereo field.'),
 uniVol:level('Volume|Unison volume',.3,'Make the outer unison voices quieter. The centre voice stays loudest.'),
 uniPitch:level('Detune|Unison detune',.25,'Detune the unison voices. 100% puts the outermost voices 50 cents from the centre.'),
 uniSub:level('Sub|Unison sub-octave',0,'Add a copy of each unison voice one octave down at this level.'),
 uniPhase:level('Phase|Unison phase',.5,'Spread the starting phase of the unison voices.'),
 uniEnv:level('Variation|Envelope variation of the unison voices',0,'Vary the attack and decay of each unison voice\'s volume, cutoff and resonance envelopes.'),
 uniOsc:sw('Merge voices|Merge the unison voices','Mix them before the filter. Saves work, but the unison is mono.'),
 random:sw('Random','Use the Random curves. Off plays every note the same.'),
 monoKey:sw('Mono key','Allow one voice per key. A repeated key cuts its own release.'),
 globalPitch:sw('Global pitch','Use the pitch articulation of operator 1 as the base for every operator.'),
 center:sw('Center','Remove DC offset from the output.'),
 gibbs:sw('Gibbs off','Soften the ringing at sharp edges of every operator shape.'),
 porta:sw('Glide|Glide, also called portamento','Glide from the last note to each new one.'),
 portaTime:time('Glide time',.12,'Set how long the glide takes.'),
 soften:level('Soften',0,'Soften the attack of notes played below velocity 100.'),
 modX:level('Mod X',.5,'Drive every Mod X curve.'),
 modY:level('Mod Y',.5,'Drive every Mod Y curve.'),
 smooth:sw('Smooth','Glide between Mod X and Mod Y changes instead of jumping.'),
 info:data('Info',{name:'',author:'',comments:''},v=>!!v&&text(v.name,60)&&text(v.author,60)&&text(v.comments,1000))
};
for(let n=1;n<=OPS;n++){
 const k='op'+n;
 Object.assign(hexaParams,{
  [k+'Harm']:data('Harmonics',harmonicDefault(),validHarmonics,(h,put)=>{fitList(h?.a,put,0,1);fitList(h?.p,put,0,1);}),
  [k+'Sh']:level('Morph|Shape morph',0,'Morph the shape from the harmonics to triangle, saw and pulse.'),
  [k+'Tn']:signed('Tension|Shape tension',0,'Bend the shape. Positive pushes it towards a square, negative towards a spike.'),
  [k+'Sk']:signed('Skew|Shape skew',0,'Skew the shape left or right.'),
  [k+'Sn']:level('Fold|Sine fold',0,'Fold the shape through a sine. Useful for bells.'),
  [k+'Fl']:level('Darken|Darken the shape',0,'Smooth it. Higher is darker.'),
  [k+'Ns']:level('Noise|Noise level',0,'Mix white noise in. The middle is half noise, the top is all noise.'),
  [k+'Half']:sw('Half|Half of the shape','Use only the first half of the shape.'),
  [k+'Even']:sw('Even|Even shape','Play the shape in the first half of each cycle and silence in the second.'),
  [k+'Abs']:sw('Absolute|Absolute shape','Fold the shape above the middle line.'),
  [k+'Ratio']:param('Ratio|Frequency ratio',.01,64,.0001,1,'×','Multiply the note frequency.','log'),
  [k+'Offset']:param('Offset|Frequency offset',-1000,1000,.01,0,'Hz','Add a fixed frequency in hertz.'),
  [k+'Phs']:level('Start phase',0,'Set the phase where each voice starts.'),
  [k+'Global']:sw('Global|Global phase','Share one phase across all voices, taken from the song clock.'),
  [k+'Limit']:sw('Band limit','Leave out harmonics above half the sample rate.','On'),
  [k+'Center']:sw('Center','Remove the DC offset of this operator.'),
  [k+'Declick']:sw('Declick','Fade this operator in over 2 ms at the start of each voice.'),
  [k+'Vol']:level('Volume|Operator '+n+' volume',1,'Set this operator\'s level. Turning it changes the FM it sends, too.'),
  [k+'Pe']:param('Pitch range|Pitch articulation range',0,48,.01,12,'st','Set how far the Pitch curves move this operator.'),
  ...Object.fromEntries(TARGETS.map(t=>[k+'Art'+t,data(t==='Vol'?'Volume':t,articulation(t==='Vol'),v=>validArticulation(v,t==='Vol'),(v,put)=>fitArticulation(v,put,t==='Vol'))]))
 });
}
Object.assign(hexaParams,{
 f1Type:choice('Type',FILTER_TYPES,'Choose the filter. SVF mixes its low, band and high outputs.'),
 f1Low:level('Low|Low-pass output',1,'Level of the SVF low-pass output.'),
 f1Band:level('Band|Band-pass output',0,'Level of the SVF band-pass output.'),
 f1High:level('High|High-pass output',0,'Level of the SVF high-pass output.'),
 f1Bw:choice('Bandwidth',BANDWIDTHS,'Off passes the sound through. x1, x2 and x3 cut 12, 24 and 36 dB per octave.','x1'),
 f1Cut:param('Cutoff|Cutoff frequency',20,20000,1,4000,'Hz','Set the cutoff frequency.','log'),
 f1Res:level('Resonance',.2,'Set the resonance. Shelves and Peaking use it as gain, from −24 dB at 0% to +24 dB at 100%.'),
 f1CutEnv:level('Cutoff env.|Cutoff envelope amount',0,'Let the Cutoff curves move the cutoff. Fully left turns it off.'),
 f1ResEnv:level('Res. env.|Resonance envelope amount',0,'Let the Resonance curves move the resonance. Fully left turns it off.'),
 f1ArtCut:data('Cutoff',articulation(false),v=>validArticulation(v,false),(v,put)=>fitArticulation(v,put,false)),
 f1ArtRes:data('Resonance',articulation(false),v=>validArticulation(v,false),(v,put)=>fitArticulation(v,put,false)),
 fxOrd:param('Layers|Number of stacked flangers',0,8,1,0,'','0 turns the chorus off.'),
 fxDp:level('Depth|Chorus depth',.4,'Set how far the chorus swings the pitch.'),
 fxSp:level('Speed|Chorus speed',.3,'Set the chorus speed.'),
 fxDl:level('Delay|Chorus delay',.35,'Set the delay of the stacked flangers.'),
 fxSr:level('Spread|Spread between the stacked flangers',.5,'Make their speed, depth and delay differ.'),
 fxCr:param('Cross|Cross-mix between left and right',-128,128,1,0,'','Mix each side of the chorus into the other. Negative mixes it inverted.'),
 fxVl:level('Volume|Chorus level in the mix',.5,'Set how loud the chorus is beside the dry sound.'),
 // Rows are targets, columns sources: fm[target*6+source].
 fm:data('FM',fixed(OPS*OPS,0),v=>numbers(v,OPS*OPS,-1,1),signedList),
 rm:data('RM',fixed(OPS*OPS,0),v=>numbers(v,OPS*OPS,-1,1),signedList),
 send:data('Filter 1',fixed(OPS,0),v=>numbers(v,OPS,-1,1),signedList),
 // Operators 1 to 6, then Filter 1.
 mpan:data('Pan',fixed(OPS+1,0),v=>numbers(v,OPS+1,-1,1),signedList),
 mfx:data('FX',fixed(OPS+1,0),v=>numbers(v,OPS+1,-1,1),signedList),
 mout:data('Out',[1,...fixed(OPS,0)],v=>numbers(v,OPS+1,-1,1),signedList)
});
// Automated per voice. The matrix is not, as in the reference.
hexaParams.op1ArtVol.default.env.on=true;
export const hexaAutomated=['vol','modX','modY','f1Cut','f1Res',...Array.from({length:OPS},(_,i)=>'op'+(i+1)+'Vol')];

export const hexaDefaults=()=>structuredClone(Object.fromEntries(Object.entries(hexaParams).map(([k,p])=>[k,p.default])));

// ADSR knobs: 50% leaves a segment as drawn, 0% and 100% divide and multiply
// its length by eight. SUS scales the level at the sustain marker towards 0 or 1.
export const stretch=v=>8**(2*Math.min(1,Math.max(0,v))-1);
export function sustainLevel(level,v){
 v=Math.min(1,Math.max(0,v));
 return v<.5?level*2*v:level+(Math.sign(level||1)-level)*(2*v-1);
}

// One cycle of an operator for a voice whose top harmonic is `limit`.
// Harmonic k adds a·sin(2πk·x + 2π·phase). SH crossfades the harmonic sum to
// band-limited triangle, saw and pulse. The other modifiers bend the cycle.
function shapeCoefficient(k,sh){
 const tri=k%2?8/(Math.PI*Math.PI)*((k-1)/2%2?-1:1)/(k*k):0,saw=2/Math.PI*(k%2?1:-1)/k,pulse=k%2?4/Math.PI/k:0;
 if(sh<1/3)return tri*sh*3;
 if(sh<2/3)return tri*(2-sh*3)+saw*(sh*3-1);
 return saw*(3-sh*3)+pulse*(sh*3-2);
}
export function operatorTable(c,n,limit=HARMONICS,gibbs=c.gibbs==='On'){
 const k='op'+n,{a,p}=c[k+'Harm'],sh=c[k+'Sh'],fl=c[k+'Fl'],top=Math.max(1,Math.min(HARMONICS,limit|0));
 const bandLimited=c[k+'Limit']==='On',count=bandLimited?top:HARMONICS;
 const sines=new Float64Array(count+1),cosines=new Float64Array(count+1);
 const keep=1-Math.min(1,sh*3);
 for(let h=1;h<=count;h++){
  let s=a[h-1]*keep*Math.cos(2*Math.PI*p[h-1]),co=a[h-1]*keep*Math.sin(2*Math.PI*p[h-1]);
  if(sh>0&&bandLimited)s+=shapeCoefficient(h,sh);
  let gain=1;
  if(fl>0)gain/=1+((h-1)/(128**(1-fl)))**2;
  if(gibbs&&count>1){const x=Math.PI*h/(count+1);gain*=Math.sin(x)/x;}
  sines[h]=s*gain;cosines[h]=co*gain;
 }
 const base=new Float64Array(TABLE);
 for(let h=1;h<=count;h++){
  const s=sines[h],co=cosines[h];
  if(!s&&!co)continue;
  const step=2*Math.PI*h/TABLE,cs=Math.cos(step),sn=Math.sin(step);
  let x=0,y=1;
  for(let i=0;i<TABLE;i++){
   base[i]+=s*x+co*y;
   const next=x*cs+y*sn;y=y*cs-x*sn;x=next;
  }
 }
 if(sh>0&&!bandLimited){
  for(let i=0;i<TABLE;i++){
   const ph=i/TABLE,tri=ph<.25?4*ph:ph<.75?2-4*ph:4*ph-4,saw=ph<.5?2*ph:2*ph-2,pulse=ph<.5?1:-1;
   base[i]+=sh<1/3?tri*sh*3:sh<2/3?tri*(2-sh*3)+saw*(sh*3-1):saw*(3-sh*3)+pulse*(sh*3-2);
  }
 }
 const sk=c[k+'Sk'],tn=c[k+'Tn'],sn=c[k+'Sn'],half=c[k+'Half']==='On',even=c[k+'Even']==='On',abs=c[k+'Abs']==='On';
 const plain=!sk&&!tn&&!sn&&!half&&!even&&!abs&&c[k+'Center']!=='On';
 const out=new Float32Array(TABLE);
 if(plain){for(let i=0;i<TABLE;i++)out[i]=base[i];return out;}
 const read=x=>{const f=(x-Math.floor(x))*TABLE,i=Math.floor(f),t=f-i;return base[i%TABLE]*(1-t)+base[(i+1)%TABLE]*t;};
 const middle=.5+.49*sk,power=2**(-2*tn);
 let sum=0;
 for(let i=0;i<TABLE;i++){
  let x=i/TABLE,v;
  if(even&&x>=.5){out[i]=0;continue;}
  if(even)x*=2;
  if(half)x*=.5;
  x=x<middle?.5*x/middle:.5+.5*(x-middle)/(1-middle);
  v=read(x);
  if(tn)v=Math.sign(v)*Math.abs(v)**power;
  if(sn)v=(1-sn)*v+sn*Math.sin(Math.PI*v*(1+2*sn));
  if(abs)v=Math.abs(v);
  out[i]=v;sum+=v;
 }
 if(c[k+'Center']==='On'){const mean=sum/TABLE;for(let i=0;i<TABLE;i++)out[i]-=mean;}
 return out;
}

// Harmonics editor commands.
export const LOCKS=['None','All','Odd','Even','Invert','Inactive'];
export const PASTES=['Replace','Add','Subtract','Multiply','Blend'];
export function lockedBy(mode,h,amps,locks){
 const k=h+1;
 if(mode==='All')return true;
 if(mode==='Odd')return k%2===1;
 if(mode==='Even')return k%2===0;
 if(mode==='Invert')return !locks[h];
 if(mode==='Inactive')return !(amps[h]>0);
 return !!locks[h];
}
export function pasteHarmonics(mode,into,from,editable=()=>true){
 const out={a:into.a.slice(),p:into.p.slice()};
 for(let h=0;h<HARMONICS;h++){
  if(!editable(h))continue;
  const a=into.a[h],b=from.a[h];
  out.a[h]=Math.min(1,Math.max(0,mode==='Replace'?b:mode==='Add'?a+b:mode==='Subtract'?a-b:mode==='Multiply'?a*b:(a+b)/2));
  if(mode==='Replace')out.p[h]=from.p[h];
 }
 return out;
}
// The nearest harmonic sum to the current shape, from a 4096-point analysis.
export function toSines(c,n){
 const table=operatorTable(c,n,HARMONICS,false),a=[],p=[];
 for(let h=1;h<=HARMONICS;h++){
  let s=0,co=0;
  for(let i=0;i<TABLE;i++){const w=2*Math.PI*h*i/TABLE;s+=table[i]*Math.sin(w);co+=table[i]*Math.cos(w);}
  s*=2/TABLE;co*=2/TABLE;
  const amp=Math.hypot(s,co);
  a.push(amp<1e-6?0:Math.min(1,amp));
  p.push(amp<1e-6?0:((Math.atan2(co,s)/(2*Math.PI))%1+1)%1);
 }
 return {a,p};
}
export function smoothHarmonics(h,hard,editable=()=>true){
 const a=h.a.slice(),w=hard?.5:.2;
 for(let i=0;i<HARMONICS;i++){
  if(!editable(i))continue;
  const left=h.a[i-1]??h.a[i],right=h.a[i+1]??h.a[i];
  a[i]=(1-w)*h.a[i]+w*(left+right)/2;
 }
 return {a,p:h.p.slice()};
}
export function attenuateGibbs(h){
 let top=0;h.a.forEach((v,i)=>{if(v>0)top=i+1;});
 return {a:h.a.map((v,i)=>{const x=Math.PI*(i+1)/(top+1);return v*Math.sin(x)/x;}),p:h.p.slice()};
}
export function randomPhases(h,seed){
 let x=seed>>>0||1;
 return {a:h.a.slice(),p:h.p.map((v,i)=>{if(!(h.a[i]>0))return v;x=(Math.imul(x,1664525)+1013904223)>>>0;return Math.round(x/4294967296*1000)/1000;})};
}

// Presets. Each one is ours, built from the defaults by changes.
const series=(count,fn)=>({a:Array.from({length:HARMONICS},(_,i)=>i<count?Math.min(1,Math.max(0,Math.round(fn(i+1)*1e4)/1e4)):0),p:fixed(HARMONICS,0)});
const bowed=series(48,k=>k**-1.15*(k%2?1:.82));
function art(unipolar,changes={}){
 const a=articulation(unipolar);
 for(const [key,v] of Object.entries(changes))a[key]={...a[key],...v};
 return a;
}
const env=(t,y,extra={})=>({env:{on:true,att:.5,dec:.5,sus:.5,rel:.5,t,y,s:2,...extra}});
const matrix=(entries)=>{const m=fixed(OPS*OPS,0);for(const [t,s,v] of entries)m[(t-1)*OPS+s-1]=v;return m;};
const outs=(list)=>{const m=fixed(OPS+1,0);list.forEach((v,i)=>m[i]=v);return m;};
const keyTrack=lift=>({key:{on:true,y:[-lift,-lift/2,0,lift/2,lift]}});
const info=(name,comments)=>({info:{name,author:'Clankbox',comments}});
const strings=(name,changes)=>({...info(name,'Mod X opens the filter. Mod Y adds vibrato.'),
 op1Harm:bowed,op2Harm:bowed,op2Ratio:1.003,op2Vol:.8,
 op1ArtVol:art(true,env([0,.28,.9,1.6],[0,1,.9,0])),op2ArtVol:art(true,env([0,.36,.9,1.7],[0,1,.88,0])),
 op1ArtPitch:art(false,{lfo:{on:true,spd:.58,tens:0,sk:0,pw:.5,t:[0,.6],y:[0,.08]},my:{on:true,y:[0,.4,.7,.9,1]}}),
 send:[1,.9,0,0,0,0],mout:outs([0,0,0,0,0,0,.62]),mfx:outs([0,0,0,0,0,0,.5]),
 uniOrd:6,uniPan:.8,uniVol:.3,uniPitch:.3,uniPhase:1,
 f1Type:'LP',f1Bw:'x2',f1Cut:2600,f1Res:.12,f1CutEnv:.35,
 f1ArtCut:art(false,{...keyTrack(.35),mx:{on:true,y:[-.4,-.2,0,.2,.4]}}),
 fxOrd:3,fxDp:.35,fxSp:.25,fxDl:.4,fxSr:.6,fxVl:.45,vol:.36,...changes});
const presetBank=()=>({
 'String ensemble':strings('String ensemble',{}),
 'Slow bowed strings':strings('Slow bowed strings',{op1ArtVol:art(true,env([0,.9,1.8,3],[0,1,.92,0])),op2ArtVol:art(true,env([0,1.1,2,3.2],[0,1,.9,0])),
  uniOrd:7,uniPitch:.22,f1Cut:1700,fxOrd:4,fxVl:.55,vol:.32}),
 'Bright section strings':strings('Bright section strings',{op1ArtVol:art(true,env([0,.12,.6,.9],[0,1,.85,0])),op2Ratio:2,op2Vol:.35,
  uniOrd:5,uniPitch:.35,f1Cut:4800,f1Res:.18,fxOrd:2,fxVl:.35,vol:.38}),
 'Wide supersaw':{...info('Wide supersaw','Mod X is the detune. Mod Y is the brightness.'),op1Sh:2/3,uniOrd:7,uniPitch:.5,uniPan:1,uniVol:.2,uniPhase:1,
  op1ArtVol:art(true,env([0,0.004,0.3,0.55],[0,1,1,0])),mout:outs([0,0,0,0,0,0,.6]),send:[1,0,0,0,0,0],
  f1Type:'LP',f1Bw:'x1',f1Cut:9000,f1Res:.1,vol:1},
 'Mono glide lead':{...info('Mono glide lead','A square an octave up thickens the saw.'),op1Sh:2/3,op2Sh:1,op2Ratio:2,op2Vol:.4,monoKey:'On',porta:'On',portaTime:.09,
  op1ArtVol:art(true,env([0,0.004,0.2,0.38],[0,1,.9,0])),op2ArtVol:art(true,env([0,0.004,0.2,0.38],[0,1,.9,0])),
  send:[1,1,0,0,0,0],mout:outs([0,0,0,0,0,0,.6]),f1Type:'SVF',f1Cut:5200,f1Res:.35,uniOrd:2,uniPitch:.12,vol:.84},
 'Warm pad':{...info('Warm pad','Mod X opens the filter.'),op1Sh:2/3,op2Sh:2/3,op2Ratio:.5,op2Vol:.5,
  op1ArtVol:art(true,env([0,1.2,2.5,4.9],[0,1,.9,0])),op2ArtVol:art(true,env([0,1.4,2.5,2.6],[0,1,.9,0])),
  send:[1,1,0,0,0,0],mout:outs([0,0,0,0,0,0,.55]),mfx:outs([0,0,0,0,0,0,.6]),uniOrd:4,uniPitch:.2,uniPan:.9,
  f1Type:'LP',f1Bw:'x2',f1Cut:1400,f1Res:.2,f1CutEnv:.4,f1ArtCut:art(false,{mx:{on:true,y:[-.3,-.15,0,.15,.3]},...keyTrack(.2)}),
  fxOrd:4,fxDp:.5,fxSp:.18,fxVl:.6,vol:.45},
 'Glass pad':{...info('Glass pad','Operator 2 adds a soft FM shimmer that grows with Mod Y.'),op2Ratio:2,op3Ratio:4.01,op3Vol:.3,
  op1ArtVol:art(true,env([0,.8,2,2.2],[0,1,.85,0])),op2ArtVol:art(true,env([0,1.6,3,5.4],[0,.7,.5,0]),{my:{on:true,y:[.2,.4,.6,.8,1]}}),
  op3ArtVol:art(true,env([0,1,2,2],[0,1,.8,0])),
  fm:matrix([[1,2,.12]]),mout:outs([.5,0,.12]),mfx:outs([.5,0,.2]),uniOrd:3,uniPitch:.15,fxOrd:3,fxVl:.5,vol:.72},
 'Synth brass':{...info('Synth brass','The cutoff envelope gives the swell.'),op1Sh:2/3,op2Sh:2/3,op2Ratio:1.004,
  op1ArtVol:art(true,env([0,0.05,0.4,0.65],[0,1,.85,0])),op2ArtVol:art(true,env([0,0.05,0.4,0.65],[0,1,.85,0])),
  send:[1,1,0,0,0,0],mout:outs([0,0,0,0,0,0,.55]),f1Type:'LP',f1Bw:'x2',f1Cut:700,f1Res:.15,f1CutEnv:.45,
  f1ArtCut:art(false,{...env([0,0.12,0.5,0.85],[0,.9,.55,0]),...keyTrack(.15)}),uniOrd:2,uniPitch:.1,vol:.95},
 'Soft horns':{...info('Soft horns','Operator 2 brightens as the note swells.'),op2Ratio:1,
  op1ArtVol:art(true,env([0,0.09,0.5,0.8],[0,1,.9,0])),op2ArtVol:art(true,env([0,0.14,0.6,0.9],[0,1,.7,0])),
  fm:matrix([[1,2,.22]]),mout:outs([.62]),uniOrd:3,uniPitch:.12,uniPan:.5,vol:1},
 'Round pluck':{...info('Round pluck','A saw through a closing filter.'),op1Sh:2/3,
  op1ArtVol:art(true,env([0,0.002,0.5,0.7],[0,1,0,0],{s:-1})),send:[1,0,0,0,0,0],mout:outs([0,0,0,0,0,0,.6]),
  f1Type:'LP',f1Bw:'x2',f1Cut:300,f1Res:.2,f1CutEnv:.6,f1ArtCut:art(false,{...env([0,0.002,0.25,0.45],[0,.8,0,0]),...keyTrack(.2)}),vol:1},
 'FM bass':{...info('FM bass','Operator 2 makes the bite and dies away.'),op1Ratio:.5,op2Ratio:.5,
  op1ArtVol:art(true,env([0,0.003,0.6,0.72],[0,1,.7,0])),op2ArtVol:art(true,env([0,0.002,0.25,0.35],[0,1,.25,0])),
  fm:matrix([[1,2,.3]]),mout:outs([.7]),vol:1},
 'Clear bell':{...info('Clear bell','An inharmonic modulator rings out.'),op2Ratio:3.5,op3Ratio:1,op3Vol:.4,
  op1ArtVol:art(true,env([0,0.002,3,4.5],[0,1,0,0],{s:-1})),op2ArtVol:art(true,env([0,0.002,2,3],[0,1,0,0],{s:-1})),
  op3ArtVol:art(true,env([0,0.002,4,6],[0,1,0,0],{s:-1})),
  fm:matrix([[1,2,.25]]),mout:outs([.5,0,.25]),mfx:outs([.2,0,.1]),fxOrd:2,fxVl:.3,vol:.98},
 'Electric keys':{...info('Electric keys','A high, fast modulator gives the tine.'),op2Ratio:14,op3Ratio:1,
  op1ArtVol:art(true,env([0,0.002,1.6,1.95],[0,1,.2,0])),op2ArtVol:art(true,env([0,0.001,0.18,0.28],[0,1,0,0])),
  op3ArtVol:art(true,env([0,0.002,1.2,1.5],[0,.6,.1,0])),
  fm:matrix([[1,2,.08],[1,3,.04]]),mout:outs([.62]),mfx:outs([.3]),fxOrd:2,fxDp:.3,fxSp:.2,fxVl:.4,vol:.8},
 'Drawbar organ':{...info('Drawbar organ','Additive harmonics from one operator.'),
  op1Harm:series(16,k=>({1:1,2:.8,3:.6,4:.7,6:.4,8:.5,10:.2,12:.3,16:.25})[k]??0),
  op1ArtVol:art(true,env([0,0.004,0.1,0.15],[0,1,1,0])),mout:outs([.32]),mfx:outs([.2]),fxOrd:3,fxDp:.6,fxSp:.55,fxVl:.4,vol:.56}
});
export const hexaInstrument={
 label:'Hexa Synth',params:hexaParams,version:1,
 migrate:values=>({...hexaDefaults(),...values}),
 capabilities:{pitched:true,sustains:true},
 defaults:{volume:.68,route:3,color:channelColors.tangerine},
 // Built on first use, not at startup.
 get factoryPresets(){
  return builtPresets??=Object.fromEntries([['Default',hexaDefaults()],...Object.entries(presetBank()).map(([name,changes])=>[name,{...hexaDefaults(),...structuredClone(changes)}])]);
 }
};
let builtPresets=null;

// Filter 1 response, computed the way the voice computes it. Used by the
// response graph and by the tests that measure the voice.
export const filterQ=res=>.7071067811865476*32**res;
export function biquad(type,cut,res,sampleRate){
 const hz=Math.min(.45*sampleRate,Math.max(20,cut)),q=filterQ(res);
 const w=2*Math.PI*hz/sampleRate,cs=Math.cos(w),sn=Math.sin(w);
 const A=10**((res*2-1)*24/40),shelf=type===6||type===8;
 const alpha=shelf?sn/2*Math.SQRT2:type===7?sn/(2*1.4142135623730951):sn/(2*q);
 let b0,b1,b2,a0,a1,a2;
 if(type===1){b0=(1-cs)/2;b1=1-cs;b2=b0;a0=1+alpha;a1=-2*cs;a2=1-alpha;}
 else if(type===2){b0=alpha;b1=0;b2=-alpha;a0=1+alpha;a1=-2*cs;a2=1-alpha;}
 else if(type===3){b0=1;b1=-2*cs;b2=1;a0=1+alpha;a1=-2*cs;a2=1-alpha;}
 else if(type===4){b0=(1+cs)/2;b1=-(1+cs);b2=b0;a0=1+alpha;a1=-2*cs;a2=1-alpha;}
 else if(type===5){b0=1-alpha;b1=-2*cs;b2=1+alpha;a0=1+alpha;a1=-2*cs;a2=1-alpha;}
 else if(type===7){b0=1+alpha*A;b1=-2*cs;b2=1-alpha*A;a0=1+alpha/A;a1=-2*cs;a2=1-alpha/A;}
 else{
  const r=2*Math.sqrt(A)*alpha,s=type===6?1:-1;
  b0=A*((A+1)-s*(A-1)*cs+r);b1=2*s*A*((A-1)-s*(A+1)*cs);b2=A*((A+1)-s*(A-1)*cs-r);
  a0=(A+1)+s*(A-1)*cs+r;a1=-2*s*((A-1)+s*(A+1)*cs);a2=(A+1)+s*(A-1)*cs-r;
 }
 return [b0/a0,b1/a0,b2/a0,a1/a0,a2/a0];
}
// Magnitude at `hz` for {type, stages, low, band, high, cut, res}.
export function filterMagnitude(f,hz,sampleRate){
 if(!f.stages)return 1;
 const w=2*Math.PI*hz/sampleRate;
 let re,im;
 if(f.type===0){
  const fc=Math.min(.45*sampleRate,Math.max(20,f.cut)),g=Math.tan(Math.PI*fc/sampleRate),k=1/filterQ(f.res);
  const s=Math.tan(w/2)/g,dr=1-s*s,di=k*s,nr=f.low-f.high*s*s,ni=f.band*s,d=dr*dr+di*di;
  re=(nr*dr+ni*di)/d;im=(ni*dr-nr*di)/d;
 }else{
  const [b0,b1,b2,a1,a2]=biquad(f.type,f.cut,f.res,sampleRate),c1=Math.cos(w),s1=Math.sin(w),c2=Math.cos(2*w),s2=Math.sin(2*w);
  const nr=b0+b1*c1+b2*c2,ni=-(b1*s1+b2*s2),dr=1+a1*c1+a2*c2,di=-(a1*s1+a2*s2),d=dr*dr+di*di;
  re=(nr*dr+ni*di)/d;im=(ni*dr-nr*di)/d;
 }
 return Math.hypot(re,im)**f.stages;
}
