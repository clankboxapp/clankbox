import {workletCode} from '../src/engine/worklet-source.js';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {rawRow} from './raw.mjs';
import {hexaDefaults,hexaInstrument} from '../src/core/hexa.js';
import {hexaVoiceOptions} from '../src/core/hexa-voice.js';
import {compareTrace,compareTraces,mixedSong,readTraces} from './trace.mjs';
import {pluginAudio} from '../src/plugins/find.js';
import {patch as wavePatch} from './wave.mjs';
import {pluck} from '../src/plugins/pluck/string.js';
import {builtTable} from '../src/plugins/wave/tables.js';
import {automated as waveKnobs} from '../src/plugins/wave/plugin.js';
import {waveOptions} from '../src/plugins/wave/voice.js';
import {plugins} from '../src/core/registry.js';

export const fixtures=()=>Object.fromEntries([8,9,10,11,12,13,16,'16-eq',17,'17-effects',18,19,'19-1','19-2'].map(i=>['phase'+i,JSON.parse(readFileSync('test/fixtures/phase'+i+'.json'))]).concat([['night-stocker',JSON.parse(readFileSync('src/songs/Night Stocker.json'))]]));
// One song of every format before v9. No build that wrote format 1 is left, so
// that one is reconstructed: format 2 without what the first migration adds,
// and with the spare steps that builds of its time kept after a short pattern.
export function oldSongs(){
 const f=fixtures(),one=structuredClone(f.phase8);delete one.samples;Object.assign(one,{format:'Pulse Studio',version:1,name:'Format 1, reconstructed'});
 for(const p of one.project.patterns)for(const list of Object.values(p.tracks))while(list.length<64)list.push({on:true,velocity:1,pitch:0,chance:1});
 for(const c of one.project.playlist.clips)if(c.type==='audio'){delete c.syncTempo;delete c.sourceBpm;}
 return {'v1 phase8':one,...Object.fromEntries(Object.entries({2:'phase8',3:'phase9',4:'phase10',5:'phase11',6:'phase12',7:'phase13',8:'phase16'}).map(([v,id])=>['v'+v+' '+id,f[id]]))};
}
export async function renderSongs({base,loadDocument,projectDocument,renderAudio,traced,ready},docs,extra={},starter=true,older={}){
 if(!ready)throw Error('AudioWorklet required');
 const traces={};
 async function render(doc,id){
  await loadDocument(doc);
  const {result:buffer,rows}=await traced(()=>renderAudio('song',.5));
  if(id)traces[id]=rows;
  if(buffer.sampleRate!==48000)throw Error('Browser golden comparison requires a 48 kHz context');
  const data=new Float32Array(buffer.length*2);
  for(let c=0;c<2;c++)data.set(buffer.getChannelData(c),c*buffer.length);
  const digest=await crypto.subtle.digest('SHA-256',data);
  let peak=0,sum=0;
  for(const x of data){peak=Math.max(peak,Math.abs(x));sum+=x*x;}
  if(!(peak>0&&Number.isFinite(sum)))throw Error('Invalid render');
  return {frames:buffer.length,peak,rms:Math.sqrt(sum/data.length),
   sha256:Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')};
 }
 const songs={};
 for(const [id,doc] of Object.entries(starter?{...docs,starter:base}:docs))songs[id]=await render(doc,id);
 // Traced only. These have no audio reference.
 for(const [id,doc] of Object.entries(extra))await render(doc,id);
 // Older formats: open, save as v9, open that, and hear the same.
 for(const [id,doc] of Object.entries(older)){
  const name=id.split(' ').at(-1),first=await render(doc,id),saved=projectDocument();
  if(saved.version!==9||saved.madeBy!=='format '+doc.version)throw Error(id+' is saved as '+saved.version+', made by '+saved.madeBy);
  const again=await render(JSON.parse(JSON.stringify(saved)),id+' v9');
  for(const key of ['frames','peak','rms'])if(Math.abs(again[key]-first[key])>1e-6)throw Error(id+' sounds different as v9: '+key+' '+first[key]+' → '+again[key]);
  if(JSON.stringify(traces[id])!==JSON.stringify(traces[id+' v9']))throw Error(id+' plays other notes as v9');
  songs[id]={...first,like:name};
 }
 if(!starter)return {songs,traces};
 const altered=structuredClone(base);altered.project.master.volume*=.5;
 const control=await render(altered);
 if(control.sha256===songs.starter.sha256||control.rms>=.95*songs.starter.rms)throw Error('Golden failed to detect halved master level');
 return {songs,control,traces};
}
// The Triple Osc generator needs rows and a note instead of an input signal.
const rawRuns=['Sine','Triangle','Square','Saw','Rounded saw','Noise'].map(shape=>
 ['clankerstudio-raw '+shape,{rows:[rawRow({shape,weight:1,cents:9,offset:90,pan:-.3,start:.37})]}]);
// Hexa Synth voices play notes, so they run apart from the effects. The second
// patch covers feedback, ring modulation, Random, unison and every filter stage.
const hexaFm=()=>{
 const c={...hexaDefaults(),uniOrd:5,random:'On',f1Type:'Band pass',f1Bw:'x3',f1Res:.6,fxOrd:3};
 c.fm=c.fm.slice();c.fm[0]=.4;c.fm[1]=.3;c.rm=c.rm.slice();c.rm[2]=.5;c.op2Ratio=2.01;c.op3Ratio=.5;c.op2Sh=.8;
 c.send=[1,0,0,0,0,0];c.mout=[.3,0,0,0,0,0,1];c.mfx=[0,0,0,0,0,0,.5];
 c.op1ArtPitch={...c.op1ArtPitch,rand:{on:true,y:[-.2,-.1,0,.1,.2]}};return c;
};
const hexaRuns=[['clankerstudio-hexa strings',{...hexaDefaults(),...structuredClone(hexaInstrument.factoryPresets['String ensemble'])},60],['clankerstudio-hexa fm',hexaFm(),45]];
rawRuns.push(['clankerstudio-raw AM',{am:true,rows:[rawRow({weight:.6}),rawRow({shape:'Square',weight:.4,tune:12.07,invert:true}),rawRow({shape:'Sine',weight:.8,tune:-12})]}]);
// Wave Synth plays notes too. The second patch has every part switched on, the third the other filters and routes.
// Which preset, how long its window is, and which pattern each bar plays.
const stutterRuns=[['clankerstudio-stutter mangler','Drum Mangler',2,[2,7,12]],['clankerstudio-stutter turntable','Turntable',2,[3,9,5]],['clankerstudio-stutter two bars','Two Bar Trip',3,[4,4,11]]];
const waveRuns=[['clankerstudio-wave start',{},60],
 ['clankerstudio-wave everything',{aVoices:7,bOn:'On',bTable:'Vowels',bVoices:3,bPos:.4,subOct:0,noiseLevel:.2,noiseTone:.6,f1Kind:'Low 24',f1Drive:.4,f2On:'On',f2Cut:300,links:[{from:'l1',to:'aPos',amount:.4},{from:'l2',to:'f1Cut',amount:.3},{from:'e2',to:'bPos',amount:-.5},{from:'rand',to:'aPan',amount:.5}]},45],
 ['clankerstudio-wave beside',{aTable:'Sync',aTo:'Both',bOn:'On',bTable:'Broken',bTo:'No filter',f1Kind:'Band',f2On:'On',f2Kind:'Notch',f2Drive:.5,order:'Side by side',l1Sync:'Off',l1Hz:7,links:[{from:'l1',to:'aFine',amount:.4},{from:'e3',to:'f2Cut',amount:.5}]},72]];
// Plucked Strings: a low note, and a high one that a strum lets begin later and a hand stops. Their pitch moves a little.
const pluckRuns=[['clankerstudio-pluck wood',{}],['clankerstudio-pluck metal',plugins.get('pluck').presets.find(p=>p.name==='Music Box').values]];
// Grain Cloud: two notes out of one sound, with a place that moves and a knob that turns.
const grainRuns=[['clankerstudio-grain glass',plugins.get('grain').presets.find(p=>p.name==='Slow Glass').values],['clankerstudio-grain swarm',plugins.get('grain').presets.find(p=>p.name==='Swarm').values]];
// Acid Bass: a note, a slide into a loud one, and one that starts anew. Each has a processor of its own and they share one line.
const acidRuns=[['clankerstudio-acid saw',{}],['clankerstudio-acid square',plugins.get('acid').presets.find(p=>p.name==='Soda Can').values]];
export function renderWorklets(code){
 const rate=48000,frames=32768,output={},classes=new Map();
 class Host{
  constructor(){this.messages=[];this.port={postMessage:data=>this.messages.push(data)};}
 }
 const scope={sampleRate:rate,currentTime:0,AudioWorkletProcessor:Host,registerProcessor:(name,ctor)=>classes.set(name,ctor)};
 runInNewContext(code,scope);
 const stereo=()=>[new Float32Array(128),new Float32Array(128)];
 // Same input, other settings. These cover the modes that defaults leave off.
 // The Gate case also keeps a quiet tone after the loud half, to hear it closed.
 const raw=classes.get('clankerstudio-raw');
 const hexa=classes.get('clankerstudio-hexa');
 const wave=classes.get('clankerstudio-wave'),wavetable=classes.get('clankerstudio-wavetable');
 // The Stutter needs a song that goes on. It has runs of its own at the end.
 const stutter=classes.get('clankerstudio-stutter'),acid=classes.get('clankerstudio-acid'),place=classes.get('clankerstudio-place');
 // The microphone gives back what it hears and when, and plays nothing. It has a run of its own as well.
 // The census of the checks counts processors and makes no sound.
 // The two for a plugin from a file are nothing without that file. test/open-plugins-checks.mjs listens to them with one.
 const runs=[...classes].filter(([id,Ctor])=>Ctor!==raw&&Ctor!==hexa&&Ctor!==wave&&Ctor!==wavetable&&Ctor!==stutter&&Ctor!==acid&&!/-(pluck|grain|grainsound)$/.test(id)&&Ctor!==place&&id!=='clankerstudio-mic'&&id!=='clankerstudio-open'&&id!=='clankerstudio-openNotes'&&!id.endsWith('-test-census')).map(([id,Ctor])=>[id,id,Ctor,{},0]);
 for(const [name,id,edits,rest=0] of [
  ['clankerstudio-eq7 types','clankerstudio-eq7',{b0Type:3,b0Slope:1,b1Type:4,b2Type:2,b3Type:2,b3Slope:1,b4Type:1,b5Type:0,b6Type:1,b6Slope:1}],
  ['clankerstudio-eq7 solo','clankerstudio-eq7',{b1Gain:6,solo:4}],
  ['clankerstudio-compressor2 keyed','clankerstudio-compressor2',{sidechain:1,threshold:-40,ratio:12,knee:2,mainDelay:96}],
  ['clankerstudio-hall dense','clankerstudio-hall',{diffusion:.9,highcut:3000}],
  ['clankerstudio-hall sparse','clankerstudio-hall',{diffusion:.1}],
  ['clankerstudio-finisher loud','clankerstudio-finisher',{amount:1,mode:2}],
  ['clankerstudio-transient hits','clankerstudio-transient',{attack:.8,body:-.6,length:60},.1],
  ['clankerstudio-gate half','clankerstudio-gate',{threshold:-12,release:20,closed:.5},.1]
 ])runs.push([name,id,classes.get(id),edits,rest]);
 for(const [name,id,Ctor,edits,rest] of runs){
  const processor=new Ctor({processorOptions:{bits:24,frames}});
  // The recorder of the live checks is told at which frame of the audio clock to start.
  // The other references were made without a clock, and Hexa Synth reads it.
  const clocked=id.endsWith('-test-capture');delete scope.currentFrame;
  if(clocked){scope.currentFrame=0;processor.port.onmessage({data:0});}
  const hash=createHash('sha256'),params={};
  const values={b3Gain:8,mix:.35,threshold:-10,drive:15};
  for(const p of Ctor.parameterDescriptors||[])params[p.name]=Float32Array.of(edits[p.name]??values[p.name]??p.defaultValue);
  let peak=0,sum=0,seed=239;
  for(let frame=0;frame<frames;frame+=128){
   const input=stereo(),second=stereo(),outputs=[stereo(),stereo()];
   for(let i=0;i<128;i++){
    const t=frame+i;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    if(t<frames/2){
     input[0][i]=.78*Math.sin(2*Math.PI*997*t/rate)+.2*(seed/2**31-1);
     input[1][i]=t%1024===0?1.6:.3*Math.cos(2*Math.PI*433*t/rate);
    }
    else if(rest)input[0][i]=input[1][i]=rest*Math.sin(2*Math.PI*433*t/rate);
    second[0][i]=second[1][i]=t<128?1:-.2;
   }
   if(clocked)scope.currentFrame=frame;
   processor.process([input,second],outputs,params);
   const blocks=id.endsWith('-test-capture')?processor.messages.splice(0):outputs[0];
   // Capture reports its render quantum once. Verify that control message
   // separately so the original hash still covers every audio byte.
   if(id.endsWith('-test-capture')&&frame===0){
    const ready=blocks.shift();
    assert(ready?.ready===true&&ready.frames===128,'capture handshake');
   }
   if(id.endsWith('-pcm'))blocks.push(...processor.messages.splice(0));
   if(['clankerstudio-limiter2','clankerstudio-shape','clankerstudio-compressor2','clankerstudio-gate','clankerstudio-finisher'].includes(id))blocks.push(...outputs[1]);
   for(const block of blocks){
    hash.update(block);
    if(block.BYTES_PER_ELEMENT===4)for(const x of block){sum+=x*x;peak=Math.max(peak,Math.abs(x));}
   }
  }
  assert(peak>0&&Number.isFinite(sum),id);
  output[name]={frames,peak,sha256:hash.digest('hex')};
 }
 {
  // Two blocks before the first sound, a gap in the middle, then the end.
  const mic=new (classes.get('clankerstudio-mic'))(),hash=createHash('sha256');let peak=0,heard=0;
  for(let frame=0;frame<frames;frame+=128){const input=Float32Array.from({length:128},(_,i)=>.7*Math.sin((frame+i)*.05)*Math.cos((frame+i)*.0007)),none=frame<256||frame>=9600&&frame<10240,out=[new Float32Array(128)];scope.currentFrame=frame;mic.process([none?[]:[input]],[out]);assert(!out[0].some(Boolean),'the microphone is heard');}
  mic.port.onmessage();for(const m of mic.messages)if(m!=='end'){assert(m.from===256+heard,'a piece is missing at '+m.from);heard+=m.sound.length;hash.update(m.sound);peak=Math.max(peak,m.peak);}
  assert(heard===frames-256&&mic.messages.at(-1)==='end','the microphone gave '+heard);output['clankerstudio-mic']={frames,peak,sha256:hash.digest('hex')};
 }
 delete scope.currentFrame;
 for(const [name,processorOptions] of rawRuns){
  const processor=new raw({processorOptions}),hash=createHash('sha256');let peak=0;
  for(let frame=0;frame<frames;frame+=128){
   const out=stereo(),gate=Float32Array.from({length:128},(_,i)=>frame+i>=100&&frame+i<30000?1:0);
   const detune=Float32Array.from({length:128},(_,i)=>Math.max(0,1200-(frame+i)/4));
   processor.process([[gate]],[out],{frequency:Float32Array.of(997),detune});
   for(const block of out){hash.update(block);for(const x of block)peak=Math.max(peak,Math.abs(x));}
  }
  assert(peak>.1&&Number.isFinite(peak),name);output[name]={frames,peak,sha256:hash.digest('hex')};
 }
 for(const [name,c,note] of hexaRuns){
  const hz=440*2**((note-69)/12),processor=new hexa({processorOptions:hexaVoiceOptions(c,note,.8,1234,rate,hz)}),hash=createHash('sha256');let peak=0;
  const params={frequency:Float32Array.of(hz),detune:Float32Array.of(0)};
  for(const p of hexa.parameterDescriptors)params[p.name]??=Float32Array.of(c[p.name]);
  for(let frame=0;frame<frames;frame+=128){
   const out=stereo(),gate=Float32Array.from({length:128},(_,i)=>frame+i>=100&&frame+i<24000?1:0);
   processor.process([gate.some(Boolean)?[gate]:[]],[out],params);
   for(const block of out){hash.update(block);for(const x of block)peak=Math.max(peak,Math.abs(x));}
  }
  assert(peak>.01&&Number.isFinite(peak),name);output[name]={frames,peak,sha256:hash.digest('hex')};
 }
 scope.currentFrame=0;
 for(const [name,changes,note] of waveRuns){
  const c=wavePatch(changes),options={...waveOptions(c,note,.8,1234,{quarter:.5,bar:4}),start:0,song:24000},hash=createHash('sha256');let peak=0;
  for(const o of options.osc)if(o.on)new wavetable({processorOptions:{id:o.table,drop:null,...builtTable(o.table)}});
  const processor=new wave({processorOptions:options}),params={frequency:Float32Array.of(440*2**((note-69)/12)),detune:Float32Array.of(0)};for(const k of waveKnobs)params[k]=Float32Array.of(c[k]);
  for(let frame=0;frame<frames;frame+=128){
   const out=stereo(),gate=Float32Array.from({length:128},(_,i)=>frame+i>=100&&frame+i<24000?1:0);
   processor.process([gate.some(Boolean)?[gate]:[]],[out],params);
   for(const block of out){hash.update(block);for(const x of block)peak=Math.max(peak,Math.abs(x));}
  }
  assert(peak>.01&&Number.isFinite(peak),name);output[name]={frames,peak,sha256:hash.digest('hex')};
 }
 for(const [name,preset,length,picks] of stutterRuns){
  // A quick song: a bar is 9600 frames. The third one begins inside a block.
  const def=plugins.get('stutter'),{values}=def.presets.find(p=>p.name===preset),bar=9600,from=frames*8*stutterRuns.findIndex(r=>r[0]===name)+37,hash=createHash('sha256');let peak=0;
  new place({processorOptions:{from,anchor:from,until:Infinity,step:bar/16,length:0,origin:0,bar:16}});scope.currentFrame=from-37;const processor=new stutter({processorOptions:def.data(values)});
  for(let frame=0;frame<frames;frame+=128){
   const input=stereo(),out=stereo();scope.currentFrame=from-37+frame;
   for(let i=0;i<128;i++){const t=frame+i;input[0][i]=.6*Math.sin(2*Math.PI*331*t/rate)*(1-t%2400/2400);input[1][i]=.5*Math.sin(2*Math.PI*(200+t/40)*t/rate);}
   processor.process([input],[out],{pattern:Float32Array.of(picks[Math.min(2,Math.floor(frame/bar))]),length:Float32Array.of(length),smooth:Float32Array.of(values.smooth??5)});
   for(const block of out){hash.update(block);for(const x of block)peak=Math.max(peak,Math.abs(x));}
  }
  assert(peak>.05&&Number.isFinite(peak),name);output[name]={frames,peak,sha256:hash.digest('hex')};
 }
 for(const [name,edits] of pluckRuns){
  const def=plugins.get('pluck'),v={...Object.fromEntries(Object.entries(def.params).map(([k,p])=>[k,p.default])),...edits},hash=createHash('sha256');let peak=0;
  for(const [key,to,wait] of [[45,20000,0],[64,3000,.03]]){
   const hz=440*2**((key-69)/12),node=new (classes.get('clankerstudio-pluck'))({processorOptions:{start:0,excite:pluck({hz,rate,place:v.place,hard:v.hard,velocity:.75,body:v.body,size:v.size,key}),metal:v.metal,stops:v.after==='Stop'}});
   for(let at=0;at<frames;at+=128){const gate=Float32Array.from({length:128},(_,i)=>at+i>=100&&at+i<to?1:0),out=new Float32Array(128);node.process([[gate]],[[out]],{frequency:Float32Array.of(hz),detune:Float32Array.of(at>8000?12:0),ring:Float32Array.of(v.ring),bright:Float32Array.of(v.bright),wait:Float32Array.of(wait)});for(const x of out)peak=Math.max(peak,Math.abs(x));hash.update(out);}
  }
  assert(peak>.05&&Number.isFinite(peak),name);output[name]={frames,peak,sha256:hash.digest('hex')};
 }
 for(const [name,v] of grainRuns){
  const def=plugins.get('grain'),hash=createHash('sha256'),data=[331,497].map((hz,c)=>Float32Array.from({length:22050},(_,i)=>.5*Math.sin(2*Math.PI*hz*i/44100)*(1-i/22050)));let peak=0;
  new (classes.get('clankerstudio-grainsound'))({processorOptions:{id:name,data,rate:44100,gain:.8}});
  for(const [key,to] of [[57,30000],[69,12000]]){
   const node=new (classes.get('clankerstudio-grain'))({processorOptions:{start:0,sound:name,seed:key*77,hz:440*2**((v.root-69)/12),sparkle:v.sparkle,back:v.back,width:v.width,edge:v.edge}});
   for(let at=0;at<frames;at+=128){const gate=at>=to?[]:[Float32Array.from({length:128},(_,i)=>at+i>=100?1:0)],out=[new Float32Array(128),new Float32Array(128)];node.process([gate],[out],{frequency:Float32Array.of(440*2**((key-69)/12)),detune:Float32Array.of(at>8000?12:0),freeze:Float32Array.of(0),...Object.fromEntries(def.automated.map(k=>[k,Float32Array.of(k==='spot'?v.spot+at/frames/4:v[k])]))});for(const x of out){hash.update(x);for(const y of x)peak=Math.max(peak,Math.abs(y));}}
  }
  assert(peak>.05&&Number.isFinite(peak),name);output[name]={frames,peak,sha256:hash.digest('hex')};
 }
 for(const [name,edits] of acidRuns){
  const def=plugins.get('acid'),v={...Object.fromEntries(Object.entries(def.params).map(([k,p])=>[k,p.default])),...edits},hash=createHash('sha256');let peak=0;
  const line=[[100,7000,33],[6500,14000,45,true],[18000,24000,36]].map(([from,to,note,loud],i)=>({from,to,on:true,params:{frequency:Float32Array.of(440*2**((note-69)/12)),detune:Float32Array.of(0),...Object.fromEntries(def.automated.map(k=>[k,Float32Array.of(v[k])]))},node:new acid({processorOptions:{start:from/rate,slot:1,loud:!!loud,slid:i===1,square:v.shape==='Square',accent:v.accent,level:1}})}));
  for(let frame=0;frame<frames;frame+=128){
   const sum=new Float32Array(128),gate=x=>x?[Float32Array.from({length:128},(_,i)=>frame+i>=x.from&&frame+i<x.to?1:0)]:[];scope.currentFrame=frame;scope.currentTime=frame/rate;
   line.forEach((x,i)=>{if(!x.on)return;const out=new Float32Array(128);x.on=x.node.process([gate(x),gate(i?null:line[1])],[[out]],x.params);for(let k=0;k<128;k++)sum[k]+=out[k];});
   hash.update(sum);for(const x of sum)peak=Math.max(peak,Math.abs(x));
  }
  assert(peak>.05&&Number.isFinite(peak),name);output[name]={frames,peak,sha256:hash.digest('hex')};
 }
 scope.currentTime=0;delete scope.currentFrame;
 assert(classes.size>=13);
 return output;
}

export function compareSongs(songs,expected){
 assert.deepEqual(Object.keys(songs),Object.keys(expected.songs));
 for(const [id,s] of Object.entries(songs)){
  const ref=expected.songs[id];
  assert.equal(s.frames,ref.frames,id);
  for(const key of ['peak','rms']){
   const delta=s[key]-ref[key];
   console.log(id,key,'delta',delta);
   assert(Math.abs(delta)<=expected.tolerance[key],id+' '+key+' outside tolerance');
  }
 }
}
// Every song renders on its own, so the pages share them out. The comparison
// then sees all of them at once, in the order of the reference file.
export async function compareGolden(pages){
 const expected=JSON.parse(readFileSync('test/golden.json'));
 const old=oldSongs(),docs=fixtures(),order=[...Object.keys(docs),'starter'],last=pages.length-1;
 const parts=await Promise.all(pages.map((page,i)=>{
  const share=Object.fromEntries(Object.entries(docs).filter((_,n)=>n%last===i));
  return page.evaluate('('+renderSongs+')(window.goldenHost,'+[share,i===last?mixedSong():{},i===last,Object.fromEntries(Object.entries(old).filter((_,n)=>n%pages.length===i))].map(x=>JSON.stringify(x))+')');
 }));
 const all=Object.assign({},...parts.map(p=>p.songs)),traces=Object.assign({},...parts.map(p=>p.traces)),{control}=parts[last];
 const songs=Object.fromEntries(order.map(id=>[id,all[id]]));
 // Formats 2 to 8 are among the songs above and have their references. Format 1
 // came from the format 2 song, so it has to match that one.
 const {columns,songs:known}=readTraces();
 for(const id of Object.keys(old)){
  const like=all[id].like,ref=expected.songs[like];compareTrace(id,traces[id],known[like],columns);
  for(const key of ['peak','rms'])assert(Math.abs(all[id][key]-ref[key])<=expected.tolerance[key],id+' '+key+' outside tolerance');
  delete traces[id];delete traces[id+' v9'];
 }
 compareSongs(songs,expected);compareTraces(traces);
 console.log('Older formats: one song each of 1 to 8 opened, matched its trace, was saved as format 9 and sounds the same.');
 assert(Math.abs(control.rms-expected.songs.starter.rms)>expected.tolerance.rms);
 console.log('Golden renders: '+Object.keys(songs).length+' songs and negative control passed.');
}
export function compareWorklets(){
 const expected=JSON.parse(readFileSync('test/golden.json'));
 const code=workletCode(readFileSync('src/engine/processors.worklet.js','utf8'),pluginAudio())+readFileSync('src/checks/capture.worklet.js','utf8');
 const made=renderWorklets(code);
 // A new plugin has no reference yet. Name it, and hold every known one.
 for(const id of Object.keys(made).filter(id=>!expected.worklets[id])){
  console.log('No reference yet for '+id+': '+JSON.stringify(made[id]));delete made[id];
 }
 assert.deepEqual(made,expected.worklets);
 console.log('Golden worklets: '+Object.keys(expected.worklets).length+' exact hashes passed.');
}
