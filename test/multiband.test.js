// The real processor of the Multiband compressor, without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {plugins} from '../src/core/registry.js';
import {workletCode} from '../src/engine/worklet-source.js';

const rate=48000,BLOCK=128,classes=new Map(),def=plugins.get('multiband');let told=null;
// As a plain function the code runs as fast as in a browser. In a context of its own every name costs time.
new Function('globalThis','AudioWorkletProcessor','registerProcessor',workletCode(readFileSync('src/engine/processors.worklet.js','utf8'),[['multiband',readFileSync('src/plugins/multiband/audio.worklet.js','utf8')]]))({sampleRate:rate,currentTime:0,currentFrame:0},class{constructor(){this.port={postMessage:m=>{told=m;}};}},(n,c)=>classes.set(n,c));
const start=Object.fromEntries(Object.entries(def.params).map(([k,p])=>[k,p.default])),preset=name=>def.presets.find(p=>p.name===name).values,flat=preset('Neutral');
// `values` are knobs, or functions of the frame.
function run(inputs,values){
 const node=new (classes.get('clankerstudio-multiband'))({processorOptions:{}}),v={...start,...values},n=inputs[0].length,out=[0,1].map(()=>[new Float32Array(n),new Float32Array(n)]);
 const block=(f,input,output)=>node.process([input],output,Object.fromEntries(Object.entries(v).map(([k,x])=>[k,typeof x==='function'?Float32Array.from({length:BLOCK},(_,i)=>x(f+i)):Float32Array.of(typeof x==='string'?def.params[k].options.indexOf(x):x)])));
 for(let f=0;f<n;f+=BLOCK)block(f,inputs.map(x=>x.subarray(f,f+BLOCK)),out.map(o=>o.map(x=>x.subarray(f,f+BLOCK))));
 node.port.onmessage({data:'read'});block(n,inputs.map(()=>new Float32Array(BLOCK)),[0,1].map(()=>[new Float32Array(BLOCK),new Float32Array(BLOCK)]));
 return {out:out[0],dry:out[1],said:told};
}
let seed=5;const noise=(n,a=.5)=>Float32Array.from({length:n},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a*(seed/2147483648-1);}),sine=(n,hz,a=.5)=>Float32Array.from({length:n},(_,i)=>a*Math.sin(2*Math.PI*hz*i/rate));
const db=x=>20*Math.log10(Math.max(1e-12,x)),rms=(x,a=0,b=x.length)=>{let e=0;for(let i=a;i<b;i++)e+=x[i]*x[i];return Math.sqrt(e/(b-a));},late=v=>def.latency({values:{...start,...v}},rate),peak=x=>x.reduce((m,v)=>Math.max(m,Math.abs(v)),0);
const n=BLOCK*120;

test('Clankbox 1.8 · Multiband compressor: Neutral gives the sound back exactly, at every border, also above full scale, and says how late it is',()=>{
 for(const low of [60,97,120,800])for(const high of [800,2500,12000])for(const loud of [.5,3]){
  const x=noise(n,loud),y=noise(n,loud),{out,dry,said}=run([x,y],{...flat,low,high}),d=late({low,high});let wrong=0,off=0;
  for(let i=d;i<n;i++){wrong=Math.max(wrong,Math.abs(out[0][i]-x[i-d]),Math.abs(out[1][i]-y[i-d]));off=Math.max(off,Math.abs(dry[0][i]-x[i-d]),Math.abs(dry[1][i]-y[i-d]));}
  assert(db(wrong/loud)<-120,`borders ${low} and ${high}: ${db(wrong/loud)} dB`);assert.equal(off,0,'the dry sound');assert.equal(said.frames,d);assert.equal(Math.abs(said.limit),0);
 }
});
test('Clankbox 1.8 · Multiband compressor: the three bands part at their borders, and heard one by one they add up to the whole',()=>{
 const level=(k,hz)=>db(rms(run([sine(n,hz),sine(n,hz)],{...flat,[k+'Solo']:'On'}).out[0],n/2)/(.5/Math.SQRT2));
 for(const [k,hz,least,most] of [['low',60,-.5,.5],['low',120,-3.6,-2.4],['low',480,-99,-40],['mid',30,-99,-40],['mid',800,-.5,.5],['mid',2500,-3.6,-2.4],['high',1250,-99,-20],['high',10000,-.5,.5]]){const v=level(k,hz);assert(v>least&&v<most,`${k} at ${hz} Hz: ${v} dB`);}
 const x=noise(n),d=late({}),parts=['low','mid','high'].map(k=>run([x,x],{...flat,[k+'Solo']:'On'}).out[0]),pairs=['low','mid','high'].map(k=>run([x,x],{...flat,[k+'Mute']:'On'}).out[0]);
 for(let i=d+1000;i<n;i++){assert(Math.abs(parts[0][i]+parts[1][i]+parts[2][i]-x[i-d])<2e-6,'the bands do not add up');assert(Math.abs(pairs[0][i]+parts[0][i]-x[i-d])<2e-6,'Mute and Solo differ');}
});
test('Clankbox 1.8 · Multiband compressor: moving a border or switching Solo while it plays makes no click',()=>{
 const x=sine(n,300),most=y=>{let s=0;for(let i=3000;i<n;i++)s=Math.max(s,Math.abs(y[i]-2*y[i-1]+y[i-2]));return s;},still=most(run([x,x],flat).out[0]);
 const moved=most(run([x,x],{...flat,low:f=>f<4000?100:700}).out[0]),solo=most(run([x,x],{...flat,midSolo:f=>f<4000?0:1}).out[0]);
 assert(moved<still*2.5,`a border: ${moved}, a plain tone ${still}`);assert(solo<still*2.5,`Solo: ${solo}, a plain tone ${still}`);
});
test('Clankbox 1.8 · Multiband compressor: one band is pressed and the others are not touched, and nothing passes the ceiling',()=>{
 const low=sine(n,50,.4),high=sine(n,6000,.1),x=low.map((v,i)=>v+high[i]),v={...flat,lowThreshold:-30,lowRatio:8,lowAttack:5},{out,said}=run([x,x],v);
 const at=(y,hz)=>{let c=0,s=0;const a=n/2;for(let i=a;i<n;i++){c+=y[i]*Math.cos(2*Math.PI*hz*i/rate);s+=y[i]*Math.sin(2*Math.PI*hz*i/rate);}return 2*Math.hypot(c,s)/(n-a);};
 assert(db(at(out[0],50)/.4)<-12,'the lows '+db(at(out[0],50)/.4));assert(Math.abs(db(at(out[0],6000)/.1))<.1,'the highs '+db(at(out[0],6000)/.1));assert(said.cut[0]>12&&said.cut[1]<.1&&said.cut[2]===0,'the picture says '+[...said.cut]);
 for(const ceiling of [-.1,-1,-12]){const y=run([noise(n),noise(n)],{loudness:20,ceiling}).out;assert(Math.max(peak(y[0]),peak(y[1]))<=10**(ceiling/20),'over '+ceiling);}
});
// Kick and bass, a chord, a hat and a loud and a soft half.
function mix(){
 const m=BLOCK*1500,out=new Float32Array(m),hiss=noise(m,1);for(let i=0;i<m;i++){
  const t=i/rate,beat=t%.5,half=t%2<1?1:.45,hat=(t+.25)%.5;
  out[i]=.55*Math.sin(2*Math.PI*(50*beat+12*(1-Math.exp(-beat*30))/6))*Math.exp(-beat*9)+.22*half*Math.sin(2*Math.PI*62*t)+half*.07*[220,277,330].reduce((s,f)=>s+Math.sin(2*Math.PI*f*t)+.4*Math.sin(4*Math.PI*f*t),0)+.12*hiss[i]*Math.exp(-hat*50);
 }return out;
}
test('Clankbox 1.8 · Multiband compressor: every preset does what its name says, and Default stays about as loud',()=>{
 const x=mix(),m=x.length,heard=(name,k)=>run([x,x],{...preset(name),...k?{[k+'Solo']:'On',loudness:0,ceiling:0}:{}}).out[0],plain=k=>run([x,x],{...flat,low:150,...k?{[k+'Solo']:'On'}:{}}).out[0],near=y=>db(rms(y,m/8)/rms(x,m/8));
 assert(Math.abs(near(heard('Default')))<2.5,'Default '+near(heard('Default')));assert(near(heard('Louder master'))>1.5&&peak(heard('Louder master'))<=10**(-1/20),'Louder master '+near(heard('Louder master')));
 // The loud second against the soft one.
 const range=y=>db(rms(y,2.1*rate,2.95*rate)/rms(y,3.1*rate,3.95*rate));
 const bass=heard('Tame the bass','low'),was=plain('low');assert(range(bass)<range(was)-.4,'the bass is as uneven as before: '+range(was)+' and '+range(bass));
 const mid=heard('Tame the bass','mid'),before=plain('mid');assert(Math.abs(db(rms(mid,m/8)/rms(before,m/8)))<.1,'Tame the bass touches the middle');
 const share=y=>db(rms(run([y,y],{...flat,low:160,high:5000,midSolo:'On'}).out[0],m/8)/rms(run([y,y],{...flat,low:160,high:5000,lowSolo:'On'}).out[0],m/8));assert(share(heard('Bring the voice forward'))>share(x)+4,'the middle does not come forward');
 const glued=run([x,x],preset('Glue the drums')).said;assert(glued.cut.every(v=>v>1),'Glue the drums presses '+[...glued.cut]);
});
