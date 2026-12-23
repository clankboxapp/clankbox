import test from 'node:test';
import {strict as assert} from 'node:assert';
import {patch,renderHexa,RATE} from './hexa.mjs';
import {FILTER_TYPES,filterMagnitude,hexaInstrument,hexaParams,operatorTable,pasteHarmonics,toSines} from '../src/core/hexa.js';
import {hexaVoiceOptions} from '../src/core/hexa-voice.js';

// The voice scales everything by VOL × 0.3 and pans each operator at the
// centre by cos(π/4). Tests divide this out so results read as plain sines.
const SCALE=1*.3*Math.SQRT1_2;
const plain=(changes={})=>{
 const c=patch({vol:1,...changes});
 c.op1ArtVol={...c.op1ArtVol,env:{...c.op1ArtVol.env,on:false}};
 return c;
};
// Sine and cosine amplitudes of `hz` in `x`.
function dft(x,hz,from=0){
 let s=0,c=0;const n=x.length-from;
 for(let i=from;i<x.length;i++){const w=2*Math.PI*hz*i/RATE;s+=x[i]*Math.sin(w);c+=x[i]*Math.cos(w);}
 return {sin:2*s/n,cos:2*c/n,amp:2*Math.hypot(s,c)/n};
}
const rms=x=>Math.sqrt(x.reduce((s,v)=>s+v*v,0)/x.length);
const db=x=>20*Math.log10(x);

test('Hexa harmonics are an exact sum of sines, and the phase row turns each one',()=>{
 const c=plain();c.op1Harm.a[2]=1/3;c.op1Harm.p[2]=.25;
 const {left}=renderHexa(c,{frames:4800});
 let err=0;
 for(let i=0;i<4800;i++){
  const t=i/RATE,ref=Math.sin(2*Math.PI*440*t)+Math.sin(2*Math.PI*1320*t+Math.PI/2)/3;
  err=Math.max(err,Math.abs(left[i]/SCALE-ref));
 }
 console.log('Phase 20 harmonics {1:1, 3:1/3 at 90°} max error',err);
 assert(err<1e-4,'harmonics error '+err);
 // The table of the plain patch matches too, and conversion keeps the shape.
 const table=operatorTable(c,1);let tErr=0;
 for(let i=0;i<table.length;i++){const u=i/table.length;tErr=Math.max(tErr,Math.abs(table[i]-(Math.sin(2*Math.PI*u)+Math.sin(6*Math.PI*u+Math.PI/2)/3)));}
 assert(tErr<1e-4,'table '+tErr);
 const saw=plain({op1Sh:2/3}),sines=toSines(saw,1),again=plain({op1Harm:sines});
 const a=operatorTable(saw,1),b=operatorTable(again,1);let cErr=0;
 for(let i=0;i<a.length;i++)cErr=Math.max(cErr,Math.abs(a[i]-b[i]));
 assert(cErr<.02,'convert to sines '+cErr);
 const added=pasteHarmonics('Add',c.op1Harm,c.op1Harm,()=>true);
 assert.equal(added.a[0],1);assert(Math.abs(added.a[2]-2/3)<1e-12);
});

test('Hexa FM follows Bessel sidebands, negative depth flips odd ones, feedback stays finite',()=>{
 const J=[0.7651976866,0.4400505857,0.1149034849,0.0195633540];
 const fm=depth=>{const c=plain({op1Ratio:8});c.fm=c.fm.slice();c.fm[1]=depth/(2*Math.PI);return renderHexa(c,{frames:48000,note:57,hz:220}).left;};
 const up=fm(1),down=fm(-1),errors=[];
 for(let k=0;k<=3;k++)for(const sign of [1,-1]){
  const hz=1760+sign*220*k,a=dft(up,hz),b=dft(down,hz);
  errors.push(Math.abs(db(a.amp/SCALE/J[k])));
  // J_k(−β) = (−1)^k J_k(β): odd sidebands swap sign, even ones stay.
  const flip=Math.sign(a.sin)*Math.sign(b.sin);
  if(k)assert.equal(flip,k%2?-1:1,'sideband '+k+' '+sign);
 }
 console.log('Phase 20 FM sideband error dB, k=0..3 above and below',...errors.map(e=>e.toFixed(4)));
 assert(errors.every(e=>e<.5),'sidebands '+errors);
 const c=plain();c.fm=c.fm.slice();c.fm[0]=1;
 const {left}=renderHexa(c,{frames:RATE*10});
 let peak=0;for(const x of left){assert(Number.isFinite(x));peak=Math.max(peak,Math.abs(x));}
 console.log('Phase 20 full feedback for 10 s, peak',peak);
 assert(peak<8,'feedback peak '+peak);
});

test('Hexa ring modulation multiplies carrier by modulator',()=>{
 const c=plain({op2Ratio:.25});c.rm=c.rm.slice();c.rm[1]=1;
 const {left}=renderHexa(c,{frames:4800});let err=0;
 for(let i=0;i<4800;i++){const t=i/RATE;err=Math.max(err,Math.abs(left[i]/SCALE-Math.sin(2*Math.PI*440*t)*Math.sin(2*Math.PI*110*t)));}
 console.log('Phase 20 RM max error',err);
 assert(err<1e-5,'rm '+err);
});

test('Hexa unison keeps its level, PT 0 gives identical voices, OSC is mono, PN is symmetric',()=>{
 const saw={op1Sh:2/3};
 const level=changes=>{const {left,right}=renderHexa(plain({...saw,...changes}),{frames:RATE});return db(Math.hypot(rms(left),rms(right)));};
 const levels=Array.from({length:9},(_,i)=>level({uniOrd:i+1})),spread=Math.max(...levels)-Math.min(...levels);
 console.log('Phase 20 unison RMS dB, ORD 1 to 9',...levels.map(v=>v.toFixed(2)),'spread',spread.toFixed(2));
 assert(spread<1.5,'unison spread '+spread);
 const same={...saw,uniPitch:0,uniPhase:0,uniPan:0,uniVol:0};
 const one=renderHexa(plain(same),{frames:9600}).left,nine=renderHexa(plain({...same,uniOrd:9}),{frames:9600}).left;
 let k=0,err=0;for(let i=0;i<one.length;i++)if(Math.abs(one[i])>.05){k=nine[i]/one[i];break;}
 for(let i=0;i<one.length;i++)err=Math.max(err,Math.abs(nine[i]-k*one[i]));
 console.log('Phase 20 unison PT 0, nine voices against one: gain',k.toFixed(4),'error',err);
 assert(err<1e-5&&Math.abs(k-3)<1e-3,'identical voices '+k+' '+err);
 const mono=renderHexa(plain({...saw,uniOrd:9,uniPan:1,uniOsc:'On'}),{frames:9600});
 assert(mono.left.every((x,i)=>x===mono.right[i]),'OSC is not mono');
 for(const ord of [2,9]){
  const wide=renderHexa(plain({...saw,uniOrd:ord,uniPan:1,uniPitch:0,uniPhase:0}),{frames:9600});
  assert(wide.left.every((x,i)=>Math.abs(x-wide.right[i])<1e-6),'PN not symmetric at ORD '+ord);
  const real=renderHexa(plain({...saw,uniOrd:ord,uniPan:1}),{frames:RATE}),d=Math.abs(db(rms(real.left)/rms(real.right)));
  assert(d<.5,'PN balance '+d);
 }
});

test('Hexa Filter 1 matches the direct filter computation, and slopes stack',()=>{
 const settings=[[400,.1],[2000,.5],[7000,.85]],worst={};
 const response=(type,cut,res,bw,hz)=>{
  const c=plain({f1Type:type,f1Cut:cut,f1Res:res,f1Bw:bw,f1Low:type==='SVF'?.8:1,f1Band:type==='SVF'?.4:0,f1High:type==='SVF'?.2:0});
  c.send=[1,0,0,0,0,0];c.mout=[0,0,0,0,0,0,1];
  const note=69+12*Math.log2(hz/440),{left}=renderHexa(c,{frames:14400,note,hz});
  return dft(left,hz,4800).amp/SCALE;
 };
 for(const type of FILTER_TYPES){
  const index=FILTER_TYPES.indexOf(type);
  for(const [cut,res] of settings)for(const hz of [cut/2,cut,cut*1.6]){
   const f={type:index,stages:1,low:type==='SVF'?.8:1,band:type==='SVF'?.4:0,high:type==='SVF'?.2:0,cut,res};
   const got=response(type,cut,res,'x1',hz),want=filterMagnitude(f,hz,RATE);
   if(want<.02)continue;
   worst[type]=Math.max(worst[type]??0,Math.abs(db(got/want)));
  }
 }
 console.log('Phase 20 filter worst error dB',JSON.stringify(Object.fromEntries(Object.entries(worst).map(([k,v])=>[k,+v.toFixed(3)]))));
 assert(Object.values(worst).every(v=>v<.3),'filters '+JSON.stringify(worst));
 // Far enough above the cut for the asymptote, far enough below Nyquist to
 // keep the bilinear warp out of it.
 const slopes=['x1','x2','x3'].map(bw=>db(response('LP',150,0,bw,1200)/response('LP',150,0,bw,2400)));
 console.log('Phase 20 LP slope dB per octave, x1 x2 x3',...slopes.map(s=>s.toFixed(2)));
 assert(Math.abs(slopes[1]-24)<2&&Math.abs(slopes[2]-36)<2,'slopes '+slopes);
});

test('Hexa chorus off is an exact bypass, and level 0 is dry',()=>{
 const dry=plain({op1Sh:.5}),wet=plain({op1Sh:.5});
 wet.mout=[0,0,0,0,0,0,0];wet.mfx=[1,0,0,0,0,0,0];
 const a=renderHexa(dry,{frames:9600}),b=renderHexa({...wet,fxOrd:0},{frames:9600}),z=renderHexa({...wet,fxOrd:4,fxVl:0},{frames:9600});
 assert(a.left.every((x,i)=>x===b.left[i]&&a.right[i]===b.right[i]),'ORD off is not a bypass');
 assert(a.left.every((x,i)=>x===z.left[i]&&a.right[i]===z.right[i]),'level 0 is not dry');
 const on=renderHexa({...wet,fxOrd:4,fxVl:1,fxCr:64},{frames:9600});
 assert(on.left.some((x,i)=>Math.abs(x-a.left[i])>1e-3),'chorus does nothing');
});

test('Hexa Random repeats per note, and every preset is valid and clean',()=>{
 const c=plain({random:'On',uniOrd:3,uniEnv:.6});
 c.op1ArtPitch={...c.op1ArtPitch,rand:{on:true,y:[-.3,-.1,0,.1,.3]}};
 const a=renderHexa(c,{seed:77}).left,b=renderHexa(c,{seed:77}).left,d=renderHexa(c,{seed:78}).left;
 assert(a.every((x,i)=>x===b[i]),'same seed differs');
 assert(a.some((x,i)=>x!==d[i]),'Random ignores the seed');
 const presets=Object.entries(hexaInstrument.factoryPresets);
 assert(presets.length>=15,'presets '+presets.length);
 for(const [name,values] of presets){
  for(const [key,p] of Object.entries(hexaParams))if(p.data)assert(p.data(values[key]??p.default),name+' '+key);
  const {left,right}=renderHexa(patch(values),{note:60,frames:RATE,off:RATE/2});
  let peak=0,sum=0;for(let i=0;i<left.length;i++){assert(Number.isFinite(left[i]+right[i]),name);peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));sum+=left[i]+right[i];}
  assert(peak>1e-3,name+' is silent');assert(Math.abs(sum/left.length/2)<.01,name+' DC');
 }
 // No voice option refers to anything the processor cannot hold.
 const options=hexaVoiceOptions(patch(),60,.8,1,RATE,261.6);
 assert.equal(options.ops.length,6);
});
