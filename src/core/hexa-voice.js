// What one Hexa Synth note needs from the channel, worked out on the main
// thread: operator cycles, routing, envelopes after their knobs and the
// mappings that stay fixed for the note.
import {mixSeed} from './math.js';
import {CUT_OCTAVES,HARMONICS,OPS,TARGETS,UNISON_CENTS,operatorTable,stretch,sustainLevel} from './hexa.js';

const TAIL=.06;
const curve=(y,x)=>{const f=Math.min(4,Math.max(0,x*4)),i=Math.min(3,Math.floor(f));return y[i]+(y[i+1]-y[i])*(f-i);};
// Operator cycles cost a few milliseconds each, so keep recent ones.
const tables=new Map();
function cachedTable(c,n,limit){
 const k='op'+n,fields=['Harm','Sh','Tn','Sk','Sn','Fl','Half','Even','Abs','Limit','Center'].map(f=>c[k+f]);
 const key=JSON.stringify([fields,c[k+'Limit']==='On'?limit:0,c.gibbs]);
 let table=tables.get(key);
 if(!table){
  table=operatorTable(c,n,limit);tables.set(key,table);
  if(tables.size>96)tables.delete(tables.keys().next().value);
 }
 return table;
}
// Which operators are heard, and which feed one that is.
export function hexaRouting(c){
 const filterHeard=!!(c.mout[OPS]||c.mfx[OPS]);
 const audible=[],active=new Set();
 for(let o=0;o<OPS;o++)if(c.mout[o]||c.mfx[o]||(c.send[o]&&filterHeard)){audible.push(o);active.add(o);}
 for(let changed=true;changed;){
  changed=false;
  for(const t of [...active])for(let j=0;j<OPS;j++){
   if((c.fm[t*OPS+j]||c.rm[t*OPS+j])&&!active.has(j)){active.add(j);changed=true;}
  }
 }
 return {audible,active};
}
// An articulation becomes the envelope after its knobs, the LFO in hertz, and
// the mappings that are fixed for the whole note folded into one value.
function compileArticulation(a,unipolar,{note,velocity,random,offsets,ev}){
 let stat=unipolar?1:0;
 const fold=(key,x)=>{if(!a[key].on)return;const m=curve(a[key].y,x);stat=unipolar?stat*m:stat+m;};
 fold('key',note/127);fold('vel',velocity);
 if(random)fold('rand',random());
 const g=offsets??[0,0,0,0];
 let env=null;
 if(a.env.on){
  const {t,y,s}=a.env,att=stretch(a.env.att+g[0]),dec=stretch(a.env.dec+g[1]),rel=stretch(a.env.rel+g[3]);
  const times=[0];
  for(let k=0;k<3;k++)times.push(times[k]+(t[k+1]-t[k])*(k===0?att:s>=0&&k>=s?rel:dec));
  const levels=y.slice();
  if(s>=0)levels[s]=sustainLevel(y[s],a.env.sus+g[2]);
  env={t:times,y:levels,s};
 }
 const lfo=a.lfo.on?{hz:.05*400**a.lfo.spd,tens:a.lfo.tens,sk:a.lfo.sk,pw:a.lfo.pw,t1:a.lfo.t[1],y0:a.lfo.y[0],y1:a.lfo.y[1]}:null;
 const map=key=>a[key].on?a[key].y.slice():null;
 return {unipolar,stat,env,lfo,uni:map('uni'),mx:map('mx'),my:map('my'),ev};
}
function randomStream(seed){
 let x=mixSeed(seed);
 return ()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};
}
export function hexaVoiceOptions(c,note,velocity,seed,sampleRate,hz){
 const {audible,active}=hexaRouting(c),random=c.random==='On'?randomStream(seed^0x5bd1e995):null;
 const context=(offsets,ev)=>({note,velocity,random,offsets,ev});
 const gVol=[c.gVolAtt,c.gVolDec,c.gVolSus,c.gVolRel],gFlt=[c.gFltAtt,c.gFltDec,c.gFltSus,c.gFltRel];
 const ops=[];
 for(let o=0;o<OPS;o++){
  const k='op'+(o+1),base=hz*2**(c.masterPitch/12)*c[k+'Ratio']+c[k+'Offset'];
  const limit=Math.max(1,Math.min(HARMONICS,Math.floor(.45*sampleRate/Math.max(1,Math.abs(base)))));
  ops.push({active:active.has(o),table:active.has(o)?cachedTable(c,o+1,limit):null,ratio:c[k+'Ratio'],offset:c[k+'Offset'],
   phs:c[k+'Phs'],global:c[k+'Global']==='On',declick:c[k+'Declick']==='On',ns:c[k+'Ns'],pe:c[k+'Pe'],baseHz:base,
   art:TARGETS.map(t=>compileArticulation(c[k+'Art'+t],t==='Vol',context(t==='Vol'?gVol:null,t==='Vol')))});
 }
 return {seed,spread:mixSeed(seed),velocity,ops,audible,pitch:c.masterPitch,lfo:c.lfo,globalPitch:c.globalPitch==='On',center:c.center==='On',
  smooth:c.smooth==='On',soften:Math.max(0,c.soften*(1-velocity/.787)),unisonCents:UNISON_CENTS,
  fm:c.fm.slice(),rm:c.rm.slice(),send:c.send.slice(),mpan:c.mpan.slice(),mfx:c.mfx.slice(),mout:c.mout.slice(),
  uni:{ord:c.uniOrd,pan:c.uniPan,vol:c.uniVol,pitch:c.uniPitch,sub:c.uniSub,phase:c.uniPhase,env:c.uniEnv,osc:c.uniOsc==='On'},
  filter:{type:['SVF','LP','BP','Notch','HP','AP','Low shelf','Peaking','High shelf'].indexOf(c.f1Type),
   low:c.f1Low,band:c.f1Band,high:c.f1High,stages:['Off','x1','x2','x3'].indexOf(c.f1Bw),cutEnv:c.f1CutEnv,resEnv:c.f1ResEnv,octaves:CUT_OCTAVES,
   cut:compileArticulation(c.f1ArtCut,false,context(gFlt,true)),res:compileArticulation(c.f1ArtRes,false,context(gFlt,true))},
  fx:{ord:c.fxOrd,rate:.05*2**(c.fxSp*7),depth:c.fxDp*.004,delay:.002+c.fxDl*.028,sr:c.fxSr,cr:c.fxCr/128,vl:c.fxVl}};
}
// How long a voice can sound after its key is released, and how long its
// one-shot envelopes last from the start.
export function voiceLength(options,c){
 let release=0,once=0;
 const ev=2**(c.uniEnv*.5);
 for(const o of options.audible){
  const env=options.ops[o].art[1].env;
  if(!env){release=Math.max(release,.002);continue;}
  if(env.s<0)once=Math.max(once,env.t[3]*ev);
  else release=Math.max(release,env.t[3]-env.t[env.s]);
 }
 return {release:release+TAIL,once:once?once+TAIL:0};
}
