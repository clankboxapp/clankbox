// Wave Synth without a browser: its tables, its settings and the sound of single notes.
import test from 'node:test';import assert from 'node:assert/strict';
import {RATE,patch,renderWave} from './wave.mjs';
import wave,{FILTER_KINDS,SHAPES,SOURCES,TARGETS,TABLE_NAMES,shapeAt,validShape} from '../src/plugins/wave/plugin.js';
import {OWN_SIZE,readTable,writeTable} from '../src/plugins/wave/own-table.js';
import {TABLE_FRAMES,TABLE_LEVELS,TABLE_SIZE} from '../src/plugins/wave/table-size.js';
import {cyclesOf,readWav} from '../src/plugins/wave/wav.js';
import {TABLES,builtTable} from '../src/plugins/wave/tables.js';
import {filterLevel,lfoHz,movement} from '../src/plugins/wave/voice.js';

const plain={subOn:'Off',f1On:'Off',e1A:.001,e1S:1,aPos:0,aPhase:0},rms=(d,a=0,b=d.length)=>Math.sqrt(d.subarray(a,b).reduce((s,x)=>s+x*x,0)/(b-a));
// The level of one frequency, seen through a window.
const tone=(d,hz)=>{let a=0,b=0;const n=d.length;for(let i=0;i<n;i++){const x=d[i]*(1-Math.cos(2*Math.PI*i/n));a+=x*Math.cos(2*Math.PI*hz*i/RATE);b+=x*Math.sin(2*Math.PI*hz*i/RATE);}return 2*Math.hypot(a,b)/n;};
const db=x=>20*Math.log10(x+1e-12);
test('Clankbox 1.4 · every wave table is finite, equally loud and free of DC, and loses harmonics from level to level',()=>{
 for(const name of Object.keys(TABLES)){
  const {data,frames}=builtTable(name);assert.equal(frames,TABLE_FRAMES);assert.equal(data.length,frames*TABLE_LEVELS*TABLE_SIZE);
  for(let f=0;f<frames;f++)for(const level of [0,5,10]){
   const at=(f*TABLE_LEVELS+level)*TABLE_SIZE,cycle=data.subarray(at,at+TABLE_SIZE);assert(cycle.every(Number.isFinite),name);
   assert(Math.abs(cycle.reduce((a,b)=>a+b,0)/TABLE_SIZE)<1e-6,name+' DC');
   if(!level)assert(rms(cycle)>.15&&rms(cycle)<.41,name+' '+f+' loudness '+rms(cycle));
   // The last level is a sine, or nothing.
   if(level===10)for(const h of [2,3,7]){let a=0,b=0;for(let i=0;i<TABLE_SIZE;i++){a+=cycle[i]*Math.cos(2*Math.PI*h*i/TABLE_SIZE);b+=cycle[i]*Math.sin(2*Math.PI*h*i/TABLE_SIZE);}assert(Math.hypot(a,b)/TABLE_SIZE<1e-6,name+' has harmonic '+h);}
  }
 }
});
test('Clankbox 1.4 · Wave Synth plays the right pitch, and nothing below 16 kHz that is not a harmonic',()=>{
 for(const note of [33,57,81,105]){
  const hz=440*2**((note-69)/12),d=renderWave(patch({...plain,aPos:.667}),{note,frames:20480}).left.subarray(4096);
  const main=tone(d,hz);assert(main>.05,'key '+note);
  for(let f=30;f<16000;f+=97){const near=Math.abs(f-Math.round(f/hz)*hz);if(near>18)assert(db(tone(d,f)/main)<-50,'key '+note+' has '+f+' Hz at '+db(tone(d,f)/main));}
 }
 const up=renderWave(patch({...plain,aSemi:12,aFine:0}),{note:57,frames:20480}).left.subarray(4096);assert(tone(up,440)>50*tone(up,220));
 // Above what a sample rate can hold there is silence, and no broken numbers.
 const high=renderWave(patch({subOct:0}),{note:127,hz:90000,frames:4096}).left;assert(high.every(x=>Math.abs(x)<1e-6));
});
test('Clankbox 1.4 · a note of Wave Synth starts on its frame, ends when Release is over, and is the same every time',()=>{
 const c=patch({aVoices:7,noiseLevel:.1,e1R:.1,links:[{from:'rand',to:'aPos',amount:.5},{from:'l1',to:'f1Cut',amount:.3}]}),how={on:1003,off:12000,frames:24000};
 const a=renderWave(c,how),b=renderWave(c,how),other=renderWave(c,{...how,seed:8});
 assert(a.left.subarray(0,1003).every(x=>x===0)&&a.left.subarray(1003,1100).some(x=>x!==0));assert.deepEqual(a.left,b.left);assert.deepEqual(a.right,b.right);
 assert(a.left.some((x,i)=>x!==other.left[i]),'another seed, another start');assert(rms(a.left,11000,12000)>.02);assert(a.left.subarray(12000+.1*RATE+64).every(x=>x===0));assert(a.ended>0);
});
test('Clankbox 1.4 · every connection of Wave Synth moves the sound, and none makes it break',()=>{
 const base={aPos:.4,aVoices:3,bOn:'On',bVoices:3,bPos:.3,subOn:'On',noiseLevel:.2,noiseTone:.5,f1Drive:.2,f2On:'On',f2Drive:.2,e2S:.5,e3S:.5,vol:.5},still=renderWave(patch(base),{frames:9600,note:67});
 for(const target of TARGETS)for(const amount of [-1,1]){
  const r=renderWave(patch({...base,links:[{from:'e2',to:target,amount}]}),{frames:9600,note:67});
  assert(r.left.every(x=>Number.isFinite(x)&&Math.abs(x)<4),target);let off=0;for(let i=0;i<9600;i++)off=Math.max(off,Math.abs(r.left[i]-still.left[i]),Math.abs(r.right[i]-still.right[i]));assert(off>.001,target+' '+amount+' moves nothing: '+off);
 }
 for(const from of SOURCES){const r=renderWave(patch({...base,links:[{from,to:'f1Cut',amount:-.5}]}),{frames:9600,note:67});assert(r.left.some((x,i)=>Math.abs(x-still.left[i])>.001),from+' moves nothing');}
});
test('Clankbox 1.4 · every setting of Wave Synth at both ends stays finite and within bounds',()=>{
 const base={aVoices:3,bOn:'On',subOn:'On',noiseLevel:.3,f2On:'On',f1Drive:.3,links:[{from:'l1',to:'aPos',amount:1},{from:'e2',to:'f1Cut',amount:1}]};
 for(const [k,p] of Object.entries(wave.params))for(const v of p.options??(p.data?[]:[p.min,p.max])){
  const r=renderWave(patch({...base,[k]:v}),{frames:4800,off:2400});assert(r.left.every(Number.isFinite)&&r.right.every(Number.isFinite),k+' '+v);assert(Math.max(...r.left.map(Math.abs))<4,k+' '+v+' '+Math.max(...r.left.map(Math.abs)));
 }
});
test('Clankbox 1.4 · LFO shapes and rates: the line goes through its points, a bar follows the time signature',()=>{
 for(const [name,s] of Object.entries(SHAPES)){assert(validShape(s),name);for(let i=0;i<=64;i++)assert(Math.abs(shapeAt(s,i/64))<=1.0001,name);}
 assert.equal(shapeAt(SHAPES.Triangle,.5),1);assert.equal(shapeAt(SHAPES.Triangle,.25),0);assert(Math.abs(shapeAt(SHAPES.Sine,.25)-1)<1e-9);
 for(const bad of [[],[[.1,0,0]],[[0,2,0]],[[0,0,0],[.5,0,0],[.4,0,0]],[[0,0]],Array.from({length:33},(_,i)=>[i/33,0,0]),'x',null])assert(!validShape(bad),JSON.stringify(bad));
 const c=patch({l1Rate:'1 bar'});assert.equal(lfoHz(c,1,.5,4),.5);assert.equal(lfoHz(c,1,.5,3),1/1.5);assert.equal(lfoHz(patch({l1Rate:'1/8'}),1,.5,3),4);assert.equal(lfoHz(patch({l1Sync:'Off',l1Hz:3}),1,.5,4),3);
 // With the song, the round stands where the song is. With the note it begins again.
 const at=(start,song)=>renderWave(patch({...plain,aPos:.4,l1Start:start,l1Sync:'Off',l1Hz:1,links:[{from:'l1',to:'vol',amount:.6}]}),{song,frames:4800});
 assert(rms(at('With song',12000).left)>3*rms(at('With song',36000).left));assert.deepEqual(at('Each note',12000).left,at('Each note',36000).left);
});
test('Clankbox 1.4 · a table of your own survives as text, and anything else is refused',()=>{
 const cycles=[0,1].map(f=>Float64Array.from({length:OWN_SIZE},(_,i)=>Math.sin(2*Math.PI*(f+1)*i/OWN_SIZE)*.5)),text=writeTable('My: voice',cycles),back=readTable(text);
 assert.equal(back.name,'My  voice');assert.equal(back.cycles.length,2);for(let i=0;i<OWN_SIZE;i++)assert(Math.abs(back.cycles[1][2*i]-cycles[1][i]*2)<1e-4);
 for(const bad of ['','x','x:1:abc','x:33:'+'A'.repeat(100),text.slice(0,-4),text.replace(':2:',':1:'),5,null])assert.equal(readTable(bad),null,String(bad).slice(0,20));
 const own=wave.params.aOwn;assert(own.data(''));assert(own.data(text));assert(!own.data('x'));assert(TABLE_NAMES.includes('Own'));
 const d=renderWave(patch({...plain,aTable:'Own',aOwn:text,aPos:1}),{note:57,frames:20480}).left.subarray(4096);assert(tone(d,440)>50*tone(d,220),'the second cycle is an octave up');
 assert.deepEqual(renderWave(patch({...plain,aTable:'Own'}),{frames:4800}).left,renderWave(patch({...plain,aTable:'Basics'}),{frames:4800}).left,'without a table it plays Basics');
 assert.throws(()=>writeTable('silent',[new Float64Array(OWN_SIZE)]),/audible/);
});
test('Clankbox 1.4 · the connections of a song are checked, and nothing rides along in one',()=>{
 const ok=wave.params.links.data,one={from:'e2',to:'aPos',amount:.5};assert(ok([]));assert(ok([one]));
 for(const bad of [[one,one],[{...one,to:'e1A'}],[{...one,from:'x'}],[{...one,amount:2}],[{...one,more:1}],[{from:'e2',to:'aPos'}],[{...one,to:'toString'}],[null],{},Array(25).fill(one)])assert(!ok(bad),JSON.stringify(bad)?.slice(0,60));
});
test('Clankbox 1.4 · the 27 presets of Wave Synth: all heard, none clips and none has DC',()=>{
 const list=Object.entries(wave.presets);assert.equal(list.length,27);
 for(const [name,values] of list){
  const mono=values.mono==='On'||values.aSemi===-12,notes=mono?[45]:[60,64,67],L=new Float64Array(RATE*1.5),R=L.slice();
  for(const [i,note] of notes.entries()){const r=renderWave(patch(values),{note,frames:L.length,off:RATE,seed:3+i});r.left.forEach((x,k)=>{L[k]+=x;R[k]+=r.right[k];});}
  let peak=0;for(const d of [L,R])for(const x of d)peak=Math.max(peak,Math.abs(x));assert(peak>.05&&peak<1,name+' peak '+peak);assert(Math.abs(L.reduce((a,b)=>a+b,0)/L.length)<.02,name+' DC');
 }
});
// A WAV as other programs write it. `more` goes between the head and the samples.
export function wavFile(samples,{bits=16,channels=1,more=[]}={}){
 const bytes=bits/8,data=Buffer.alloc(samples.length*bytes*channels),fmt=Buffer.alloc(16),head=(id,b)=>{const h=Buffer.alloc(8);h.write(id,0,'latin1');h.writeUInt32LE(b.length,4);return Buffer.concat([h,b,Buffer.alloc(b.length&1)]);};
 samples.forEach((x,i)=>{for(let c=0;c<channels;c++){const at=(i*channels+c)*bytes,v=c?0:x;if(bits===16)data.writeInt16LE(Math.round(v*32767),at);else if(bits===24)data.writeIntLE(Math.round(v*8388607),at,3);else data.writeFloatLE(v,at);}});
 fmt.writeUInt16LE(bits===32?3:1,0);fmt.writeUInt16LE(channels,2);fmt.writeUInt32LE(44100,4);fmt.writeUInt32LE(44100*bytes*channels,8);fmt.writeUInt16LE(bytes*channels,12);fmt.writeUInt16LE(bits,14);
 const body=Buffer.concat([head('fmt ',fmt),...more.map(([id,b])=>head(id,b)),head('data',data)]),riff=Buffer.alloc(12);riff.write('RIFF',0);riff.writeUInt32LE(body.length+4,4);riff.write('WAVE',8);const all=Buffer.concat([riff,body]);return all.buffer.slice(all.byteOffset,all.byteOffset+all.length);
}
test('Clankbox 1.4 · WAV files become tables: one cycle, cycles in a row, a file that says its own size, and nothing else',()=>{
 const wave=(n,h)=>Array.from({length:n},(_,i)=>.8*Math.sin(2*Math.PI*h*i/n)),near=(got,h,level=.8)=>got.every((x,i)=>Math.abs(x-level*Math.sin(2*Math.PI*h*i/OWN_SIZE))<2e-4),open=(...a)=>cyclesOf(readWav(wavFile(...a)));
 for(const how of [{},{bits:24},{bits:32},{channels:2}])for(const n of [600,1024,2048]){const [one,...rest]=open(wave(n,3),how);assert(near(one,3)&&!rest.length,n+' '+JSON.stringify(how));}
 let got=open([1,2,3].flatMap(h=>wave(2048,h)));assert.equal(got.length,3);got.forEach((x,i)=>assert(near(x,i+1),'cycle '+i));
 got=open([1,2,3,4].flatMap(h=>wave(256,h)),{more:[['LIST',Buffer.from('abc')],['clm ',Buffer.from('<!>256 0000')]]});assert.equal(got.length,4);got.forEach((x,i)=>assert(near(x,i+1),'said '+i));
 // More cycles than a table holds: the first, the last and those evenly between.
 got=open(Array.from({length:100},(_,k)=>wave(2048,k+1)).flat());assert.equal(got.length,32);assert(near(got[0],1)&&near(got[31],100));
 assert.throws(()=>open(wave(5000,1)),/5,000/);assert.throws(()=>open([]),/cannot|can be read/);assert.throws(()=>readWav(new ArrayBuffer(200)),/not a WAV/);
 for(const cut of [20,40])assert.throws(()=>readWav(wavFile(wave(600,1)).slice(0,cut)),/not a WAV/);
 assert.throws(()=>cyclesOf(readWav(wavFile(wave(600,1)).slice(0,60))),/This one has 8/);
});
test('Clankbox 1.4 · the ring shows where a connection takes its knob, and the picture of a filter is what it does',()=>{
 const c=patch({aPos:.5,f1Cut:632.4555});const near=(a,b)=>a.forEach((x,i)=>assert(Math.abs(x-b[i])<1e-3,a+' is not '+b));
 near(movement(c,{from:'e2',to:'aPos',amount:.3}),[.5,.8]);near(movement(c,{from:'e2',to:'aPos',amount:-.3}),[.2,.5]);near(movement(c,{from:'l1',to:'aPos',amount:-.3}),[.2,.8]);near(movement(c,{from:'e2',to:'aPos',amount:.9}),[.5,1]);
 near(movement(c,{from:'e2',to:'f1Cut',amount:.25}),[.5,.5+2/Math.log2(1000)]);near(movement(c,{from:'e2',to:'aSemi',amount:.5}),[.5,.5+12/72]);near(movement(c,{from:'l1',to:'aPan',amount:.4}),[.3,.7]);
 // A saw through each filter against the same saw without it, harmonic by harmonic.
 for(const kind of FILTER_KINDS)for(const res of [0,.5]){
  const base={...plain,aPos:.667,f1Kind:kind,f1Cut:1100,f1Res:res,f1Key:0},dry=renderWave(patch(base),{note:57,frames:20480}).left.subarray(4096),wet=renderWave(patch({...base,f1On:'On'}),{note:57,frames:20480}).left.subarray(4096);
  for(const h of [1,2,4,5,8,16]){const did=db(tone(wet,220*h)/tone(dry,220*h)),said=db(filterLevel(kind,1100,res,220*h));if(said>-40)assert(Math.abs(did-said)<.6,kind+' '+res+' at '+220*h+' Hz: '+did.toFixed(1)+' instead of '+said.toFixed(1));}
 }
});
