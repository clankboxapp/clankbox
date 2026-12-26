import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {workletCode} from '../src/engine/worklet-source.js';
import {plugins} from '../src/core/registry.js';
import {TIMES,LEVELS,PATTERNS,POINTS,lineAt,pattern,validPatterns} from '../src/plugins/stutter/curves.js';

// The real processor, without a browser. 120 BPM: a step is 6000 frames, a bar 96000.
const rate=48000,BAR=96000,classes=new Map(),def=plugins.get('stutter');
const scope={sampleRate:rate,currentTime:0,currentFrame:0,AudioWorkletProcessor:class{constructor(){this.port={postMessage(){}};}},registerProcessor:(n,c)=>classes.set(n,c)};
runInNewContext(workletCode(readFileSync('src/engine/processors.worklet.js','utf8'),[['stutter',readFileSync('src/plugins/stutter/audio.worklet.js','utf8')]]),scope);
const song={step:6000,length:0,origin:0,bar:16};let clock=0;
function run(patterns,input,{place={},values={},pick,count=f=>f}={}){
 new (classes.get('clankerstudio-place'))({processorOptions:{...song,...place,from:clock+(place.from??0),anchor:clock+(place.from??0),until:Infinity}});
 const all=Array.from({length:PATTERNS},(_,i)=>patterns[i]??pattern()),out=[new Float32Array(input.length),new Float32Array(input.length)];scope.currentFrame=clock;
 const node=new (classes.get('clankerstudio-stutter'))({processorOptions:def.data({patterns:all})});
 for(let f=0;f<input.length;f+=128){
  scope.currentFrame=clock+count(f);const o=[new Float32Array(128),new Float32Array(128)],x=input.subarray(f,f+128);
  node.process([[x,x]],[o],{pattern:pick?Float32Array.from({length:128},(_,i)=>pick(f+i)):Float32Array.of(1),length:Float32Array.of(2),smooth:Float32Array.of(5),...Object.fromEntries(Object.entries(values).map(([k,v])=>[k,Float32Array.of(v)]))});
  out[0].set(o[0],f);out[1].set(o[1],f);
 }
 clock+=input.length;return out[0];
}
const chirp=Float32Array.from({length:2*BAR},(_,i)=>Math.sin(i*i*.000001)*.5+Math.sin(i*.05)*.3),tone=Float32Array.from({length:2*BAR},(_,i)=>Math.sin(i*2*Math.PI*480/rate)),same=(a,b)=>a.every((v,i)=>v===b[i]);
const rounds=(a,from,to)=>{let n=0;for(let i=from+1;i<to;i++)if(a[i-1]<0&&a[i]>=0)n++;return n;};

test('Clankbox 1.5 · Stutter: every line of the lists and every preset is allowed, and none plays the future',()=>{
 for(const p of def.presets)assert(validPatterns(p.values.patterns),p.name);
 for(const [name,line] of Object.entries(TIMES)){assert(line.length<=POINTS,name);for(let i=0;i<=1000;i++)assert(lineAt(line,i/1000)<=i/1000+1e-9,name+' at '+i/1000);}
 for(const bad of [null,[],Array(PATTERNS).fill(null),Array(PATTERNS+1).fill(pattern())])assert(!validPatterns(bad));
 for(const time of [[[0,0,0],[.5,.6,0],[1,1,0]],[[.1,0,0],[1,1,0]],[[0,0,0],[.9,.9,0]],[[0,0,0],[.6,.2,0],[.5,.2,0],[1,1,0]],[[0,0,0],[1,1,2]],[[0,0],[1,1,0]],[[0,0,0],[1,NaN,0]]])assert(!validPatterns([{...pattern(),time},...Array(PATTERNS-1).fill(pattern())]),JSON.stringify(time));
});
test('Clankbox 1.5 · Stutter: straight is bit by bit the same, repeats are exact copies, and the speeds are right',()=>{
 assert(same(run([pattern()],chirp),chirp),'straight');
 const four=run([pattern('Repeat quarters')],chirp);
 for(const [x,from] of [[30000,6000],[50000,2000],[80000,8000],[BAR+30000,BAR+6000]])assert.equal(four[x],chirp[from],'repeat at '+x);
 assert.equal(four[23999],chirp[23999]);assert.equal(four[24241],chirp[241],'the fade is as long as Smooth');assert(four.slice(24000,24240).some((v,i)=>v!==chirp[i]),'there is a fade');
 assert(Math.abs(rounds(run([pattern('Half speed')],tone),10000,58000)-240)<=1);assert(Math.abs(rounds(run([pattern('Double time')],tone),52000,76000)-480)<=2);
 const back=run([pattern('Backwards')],chirp);for(const i of [60000,70000,90000])assert(Math.abs(back[i]-chirp[BAR-i])<1e-6,'backwards at '+i);
 const gate=run([pattern('Straight','Gate quarters')],chirp);assert.equal(Math.abs(gate[20000]),0);assert.equal(gate[25000],chirp[25000]);assert.equal(gate[11000],chirp[11000]);
});
test('Clankbox 1.5 · Stutter: no click in any line, and every volume line stays between silent and full',()=>{
 const own=2*Math.PI*480/rate;
 for(const name of Object.keys(TIMES))for(const level of ['Open','Gate sixteenths']){const a=run([pattern(name,level)],tone);let most=0;for(let i=1;i<a.length;i++)most=Math.max(most,Math.abs(a[i]-a[i-1]));assert(most<own+.15,name+' · '+level+' '+most);}
 for(const level of Object.keys(LEVELS)){const a=run([pattern('Straight',level)],tone);assert(a.every((x,i)=>Math.abs(x)<=Math.abs(tone[i])+1e-6),level);}
});
test('Clankbox 1.5 · Stutter: it switches on the bar, rests while the song stands, and sounds the same at every place in a block',()=>{
 const two=run([pattern(),pattern('Repeat eighths')],chirp,{pick:f=>f>=BAR?2:1});assert.equal(two[BAR-1],chirp[BAR-1]);assert.equal(two[BAR+13000],chirp[BAR+1000]);
 assert(same(run([pattern('Half speed')],chirp,{place:{step:0}}),chirp),'the song stands');
 run([pattern()],chirp.subarray(0,12800),{place:{step:0}});const a=run([pattern('Scratch','Plucks')],chirp);
 run([pattern()],chirp.subarray(0,12800),{place:{step:0}});const late=new Float32Array(chirp.length);late.set(chirp.subarray(0,chirp.length-77),77);const b=run([pattern('Scratch','Plucks')],late,{place:{from:77}});
 let most=0;for(let i=1000;i<a.length-77;i++)most=Math.max(most,Math.abs(a[i]-b[i+77]));assert(most<1e-6,'another place in the block '+most);
});
// Chrome's counter stands still for up to a few blocks now and then and catches up later. The sound goes on meanwhile.
test('Clankbox 1.5 · Stutter: a frame counter that stands still for some blocks changes nothing',()=>{
 const want=run([pattern('Mixed up','Rave gate')],chirp),got=run([pattern('Mixed up','Rave gate')],chirp,{count:f=>f/128%40<5?f-f/128%40*128:f});assert(same(want,got));
});
