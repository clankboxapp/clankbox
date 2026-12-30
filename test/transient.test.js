// Transient shaper: the real processor in Node, on made-up hits.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {plugins} from '../src/core/registry.js';
import {workletCode} from '../src/engine/worklet-source.js';

const rate=48000,def=plugins.get('transient'),start=Object.fromEntries(Object.entries(def.params).map(([k,p])=>[k,p.default]));
const classes=new Map();new Function('globalThis','AudioWorkletProcessor','registerProcessor',workletCode(readFileSync('src/engine/processors.worklet.js','utf8'),[['transient',readFileSync('src/plugins/transient/audio.worklet.js','utf8')]]))({sampleRate:rate,currentTime:0,currentFrame:0},class{constructor(){this.port={postMessage(){}};}},(n,c)=>classes.set(n,c));
function run(x,values={}){
 const node=new (classes.get('clankerstudio-transient'))({}),out=new Float32Array(x.length),p=Object.fromEntries(Object.entries({...start,...values}).map(([k,v])=>[k,Float32Array.of(v)]));
 for(let f=0;f+128<=x.length;f+=128){const o=[new Float32Array(128),new Float32Array(128)];node.process([[x.subarray(f,f+128),x.subarray(f,f+128)]],[o],p);out.set(o[0],f);assert.deepEqual(o[0],o[1]);}return out;
}
const db=x=>20*Math.log10(Math.max(1e-12,x)),rms=(x,a,b)=>{let e=0;a=Math.round(a*rate);b=Math.round(b*rate);for(let i=a;i<b;i++)e+=x[i]*x[i];return Math.sqrt(e/(b-a));};
// A drum every half second: a tone of 190 Hz that fades by 60 dB in 0.4 s.
const drums=(gain=.5,hz=190)=>Float32Array.from({length:rate*2},(_,i)=>{const t=i/rate%.5;return gain*Math.sin(2*Math.PI*hz*t)*10**(-3*t/.4);});
const change=(a,b,from,to)=>db(rms(a,.5+from,.5+to)/rms(b,.5+from,.5+to));

test('Clankbox 1.8 · Transient shaper: with every knob in the middle the sound comes out exactly as it was',()=>{const x=drums();assert.deepEqual(run(x),x);assert.deepEqual(run(x,{length:20}),x);});
test('Clankbox 1.8 · Transient shaper: Attack moves only the start of a hit, Body only what follows, both ways and alike for loud and quiet',()=>{
 for(const gain of [.5,.02]){
  const x=drums(gain),up=run(x,{attack:1}),down=run(x,{attack:-1}),long=run(x,{body:1}),short=run(x,{body:-1}),name=`at ${gain}: `;
  assert(change(up,x,.001,.012)>4&&change(down,x,.001,.012)<-4,name+`attack ${change(up,x,.001,.012)} ${change(down,x,.001,.012)}`);assert(Math.abs(change(up,x,.12,.3))<.7,name+'Attack moves the tail by '+change(up,x,.12,.3));
  assert(change(long,x,.12,.25)>3&&change(short,x,.12,.25)<-6,name+`body ${change(long,x,.12,.25)} ${change(short,x,.12,.25)}`);assert(Math.abs(change(long,x,.001,.012))<1.5&&Math.abs(change(short,x,.001,.012))<1.5,name+`Body moves the start by ${change(long,x,.001,.012)} ${change(short,x,.001,.012)}`);
 }
});
test('Clankbox 1.8 · Transient shaper: a tone that stays is left alone, noise far down does not come up, and nothing runs away',()=>{
 for(const hz of [45,110,1000]){const x=Float32Array.from({length:rate},(_,i)=>.4*Math.sin(2*Math.PI*hz*i/rate));for(const v of [{attack:1},{attack:-1},{body:1},{body:-1}]){const y=run(x,v),off=db(rms(y,.5,.9)/rms(x,.5,.9));assert(Math.abs(off)<1.2,`${hz} Hz ${JSON.stringify(v)}: ${off} dB`);}}
 let seed=3;const quiet=drums().map(v=>v+2e-5*((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**31-1)),y=run(quiet,{body:1,length:20});assert(change(y,quiet,.47,.495)<2,'the noise comes up by '+change(y,quiet,.47,.495));
 for(const attack of [-1,1])for(const body of [-1,1])for(const length of [20,500]){const x=run(drums(1),{attack,body,length,level:0});assert(x.every(Number.isFinite)&&x.reduce((m,v)=>Math.max(m,Math.abs(v)),0)<6.5,'peak');}
 assert(run(new Float32Array(rate),{attack:1,body:1}).every(v=>v===0));
});
