// Phase 27.7: what must be right before the song format is locked. Sound first:
// random results in a loop region, and hits that start between two samples.
import {selectChannel} from '../ui/rack.js';
import {Project,makeChannel,samplerDefaults} from '../core/project.js';
import {starter} from '../core/starter.js';
import {makeLayer} from '../core/pads.js';
import {hexaVoiceOptions} from '../core/hexa-voice.js';
import {library} from '../storage/library.js';
import {AudioEngine,engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {inputOff,inputOn} from '../ui/live.js';
import {armCapture,playSteady} from './live-capture.js';
import {songMaker} from './wrong-sound.js';
import {fullRun} from './groups.js';

const db=x=>10*Math.log10(x+1e-20);
const patternClip=(id,p,start,length=16,offset=0)=>({id,type:'pattern',track:0,start,offset,length,patternId:p.patterns[0].id});
// Everything random about each hit, by listening at the instruments.
async function chosen(run){
 const real=AudioEngine.prototype.dispatch,list=[];
 AudioEngine.prototype.dispatch=function(event,start,time){
  const map=this.instruments;
  map.get=id=>{
   const inst=Map.prototype.get.call(map,id);
   return inst&&Object.create(inst,{trigger:{value:(...a)=>{list.push([Math.round((event.pos)*1e6)/1e6,id,start,this.eventPlace.join('.'),this.eventSeed,this.eventSong.toFixed(6)]);return inst.trigger(...a);}}});
  };
  try{return real.call(this,event,start,time);}finally{delete map.get;}
 };
 try{await run();return list;}finally{AudioEngine.prototype.dispatch=real;}
}

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// A song in which every kind of random choice falls in the loop region.
async function randomSong(song,tempo){
  const all=Array.from({length:16},(_,i)=>i),odd=[0,4,8,12];
  const sound=['mist','halo','thump','clack'].map(k=>'factory:1:'+k).filter(id=>starter.has(id));
  await song([{type:'kick',steps:all},{type:'synth',steps:odd},{type:'tripleOsc',steps:odd,set:{randomize:1}},{type:'hexa',steps:odd,set:{random:'On'}},
   {type:'drumPads',steps:[2,6,10,14]},{type:'synth',notes:[[60,3,2],[64,9.5,1]]}],{size:16,change:p=>{
   const [kick,synth,,hexa,pads,noted]=p.channels,q=p.patterns[0];
   for(const s of q.tracks[kick.id])s.chance=.5;for(const c of [synth,noted]){Object.assign(c.synth,{noise:.6,amount:0});c.synth.amp.release=.05;}
   hexa.op1ArtPitch={...hexa.op1ArtPitch,rand:{on:true,y:[-.5,-.2,0,.2,.5]}};
   Object.assign(pads.kit.pads[12],{key:60,random:'Random',envelope:true,decay:.08,release:.02,layers:sound.map(id=>makeLayer(starter.get(id)))});
   // Firefox moves a filter once per block, so no filter has an envelope here.
   // Every second bar is empty, so no sound rings into the region.
   p.mode='song';p.tempo=tempo;p.loop=true;p.playlist.clips=[0,32,64].map((at,i)=>patternClip(9001+i,p,at));Object.assign(p.playlist,{region:[64,80],useRegion:true});
  }});
}
// Both exports, and the choices of the region. Gives what is wrong with them.
async function regionLikeSong(rate){
  const job=()=>({rate,bits:24,parts:[],signal:new AbortController().signal});
  let full,part;const songs=await chosen(async()=>{full=await renderAudio('song',0,()=>{},job());}),region=await chosen(async()=>{part=await renderAudio('region',0,()=>{},job());});
  const bars=songs.filter(h=>h[0]>=64&&h[0]<80),strip=list=>list.map(([at,...rest])=>[at%16,...rest]);
  const chose=bars.length>16&&bars.length<33&&same(strip(bars),strip(region.map(h=>[h[0],h[1],h[2]+64,...h.slice(3)])));
  const from=Math.round(64*engine.stepSeconds*rate);let apart=0,peak=0;
  for(let c=0;c<2;c++){const a=full.getChannelData(c),b=part.getChannelData(c);for(let i=0;i<b.length;i++){apart=Math.max(apart,Math.abs(a[from+i]-b[i]));peak=Math.max(peak,Math.abs(b[i]));}}
  return {region,peak,part:apart/peak,wrong:chose?peak>.05&&apart<=.08*peak?'':'waves '+apart.toFixed(3)+' apart at a peak of '+peak.toFixed(3):'choices '+JSON.stringify([bars.slice(0,4),region.slice(0,4)])};
}

export async function readyToLockChecks({test,assert,log,loadDocument,until}){
 const song=songMaker(loadDocument);
 await test('Phase 27.8 · U1 a loop region exports what the full song has there, at every tempo and rate',async()=>{
  const wrong=[],seen=[];
  for(const tempo of [120,122,240]){
   await randomSong(song,tempo);
   for(const rate of [44100,48000]){const r=await regionLikeSong(rate);seen.push(tempo+' BPM '+rate/1000+' kHz '+(r.part*100).toFixed(2)+'%');if(r.wrong)wrong.push(tempo+' BPM '+rate/1000+' kHz '+r.wrong);}
  }
  log('Phase 27.8 U1 region and full song apart',seen.join(', '));assert(!wrong.length,wrong.join(', '));
 });
 await test('Phase 27.7 · U1 a loop region makes the choices of the same bars in the full song, live and exported',async()=>{
  await randomSong(song,240);const {region,wrong}=await regionLikeSong(engine.ctx.sampleRate);assert(!wrong,wrong);
  // Live: the first pass is the export, and the next one draws again.
  const pass=(live,n)=>[...new Set(live.filter(h=>Math.floor(h[2]/16)===n).map(h=>JSON.stringify(h)))],want=region.map(h=>JSON.stringify(h));
  const {value:live,said}=await playSteady(()=>chosen(async()=>{engine.halt();engine.position=0;await engine.play();try{await until(()=>engine.at(engine.ctx.currentTime)>=31.9,'two passes');}finally{engine.halt();}}),
   live=>{const first=pass(live,0),extra=first.filter(h=>!want.includes(h)),gone=want.filter(h=>!first.includes(h));return extra.length+gone.length?'live has also '+extra+' and not '+gone:'';},live=>pass(live,0).every(h=>want.includes(h)));
  assert(!said,said);const first=pass(live,0).map(h=>JSON.parse(h)),second=pass(live,1).map(h=>JSON.parse(h));
  assert(!same(second.map(h=>[h[0],h[1]]),first.map(h=>[h[0],h[1]])),'the second pass repeats the first');
 });

 // Eight equal hits of one sound after the other, a step apart.
 const kinds=['closed','open','shaker','sampler','drumPads'],noiseId='factory:1:mist',burst=rate=>{
  const b=engine.ctx.createBuffer(1,Math.round(rate*.05),rate),d=b.getChannelData(0);let x=7;for(let i=0;i<d.length;i++){x=(Math.imul(x,1664525)+1013904223)>>>0;d[i]=x/2147483648-1;}return b;};
 const table=rate=>{const b=engine.ctx.createBuffer(1,rate*2,rate),d=b.getChannelData(0);let x=9;for(let i=0;i<d.length;i++){x=(Math.imul(x,1664525)+1013904223)>>>0;d[i]=x/2147483648-1;}return b;};
 const equalHits=tempo=>song(kinds.map((type,k)=>({type,route:k+1,steps:Array.from({length:8},(_,i)=>k*8+i),set:type==='sampler'?{...samplerDefaults(starter.get(noiseId)),end:.05,loopEnd:.05}:type==='drumPads'?{}:{decay:.05}})),{size:64,change:p=>{
  p.tempo=tempo;p.loop=false;p.master.volume=.4;Object.assign(p.channels[4].kit.pads[12],{key:60,layers:[makeLayer(starter.get(noiseId))]});}});
 // Level of each hit in dB, over the same part of its step.
 const spread=(x,rate,k,first=0)=>{
  const step=engine.stepSeconds*rate,levels=Array.from({length:8},(_,i)=>{const from=Math.round(first+(k*8+i)*step);let sum=0;for(let n=from;n<from+Math.round(.06*rate);n++)sum+=x[n]*x[n];return db(sum);});
  return Math.min(...levels)>-40?Math.max(...levels)-Math.min(...levels):NaN;
 };
 const withNoise=async(rate,run)=>{
  const kept=library.cache.get(noiseId),noise=engine.noise;library.cache.set(noiseId,{normal:burst(rate),reverse:null});engine.noise=table(rate);
  try{return await run();}finally{engine.noise=noise;library.cache.set(noiseId,kept);}
 };
 await test('Phase 27.7 · U2 equal hits are equally loud at every tempo, in exports at 44.1 and 48 kHz',async()=>{
  const wrong=[],seen=[];
  for(const tempo of [120,122,137,140]){
   await equalHits(tempo);
   for(const rate of [44100,48000])await withNoise(rate,async()=>{
    const x=(await renderAudio('pattern',0,()=>{},{rate,bits:24,parts:[],signal:new AbortController().signal})).getChannelData(0);
    kinds.forEach((kind,k)=>{const d=spread(x,rate,k);seen.push(d);if(!(d<.2))wrong.push(kind+' '+tempo+' BPM '+rate/1000+' kHz '+d.toFixed(2)+' dB');});
   });
  }
  log('Phase 27.7 U2 exports, largest spread',Math.max(...seen).toFixed(3)+' dB');assert(!wrong.length,wrong.join(', '));
 });
 await test('Phase 27.7 · U2 equal hits are equally loud at every tempo, live',async()=>{
  const wrong=[],seen=[],rate=engine.ctx.sampleRate;
  for(const tempo of fullRun()?[122,137]:[137]){
   await equalHits(tempo);
   await withNoise(rate,async()=>{
    // The sounds together take 40 steps, plus the start.
    const frames=Math.round(rate*(40*engine.stepSeconds+.1)),taps=await Promise.all([armCapture(engine.ctx,engine.mixer.strips[0].output,frames)]);
    try{
     const [tap]=taps;let recording=tap.record();
     // Play so that step 1 falls just after the tap starts.
     await until(()=>engine.ctx.currentTime>=tap.start-.02,'the recording');engine.play();const anchor=engine.anchor;
     const data=(await recording).filter((_,n)=>!(n%2)),first=(anchor-tap.start)*rate;
     kinds.forEach((kind,k)=>{const d=spread(data,rate,k,first);seen.push(d);if(!(d<.2))wrong.push(kind+' '+tempo+' BPM '+d.toFixed(2)+' dB');});
    }finally{engine.halt();for(const t of taps)t.close();}
   });
  }
  log('Phase 27.7 U2 live, largest spread',Math.max(...seen).toFixed(3)+' dB');assert(!wrong.length,wrong.join(', '));
 });
 await test('Phase 27.7 · U2 every sound starts on a whole sample, also by hand, inside a clip and after a pause',async()=>{
  const rate=engine.ctx.sampleRate,starts=[],real=AudioBufferSourceNode.prototype.start,off=x=>Math.abs(x*rate-Math.round(x*rate));
  await equalHits(131);const c=Project.channels[1];
  // The offset counts where the source plays at its own speed.
  AudioBufferSourceNode.prototype.start=function(t,offset=0,...rest){starts.push([t,this.playbackRate.value===1?offset:0]);return real.call(this,t,offset,...rest);};
  // An export plays in a frame with classes of its own.
  const play=AudioEngine.prototype.playAudio;
  AudioEngine.prototype.playAudio=function(...a){const {ctx}=this;if(ctx!==engine.ctx)ctx.createBufferSource=()=>{const s=Object.getPrototypeOf(ctx).createBufferSource.call(ctx),go=s.start;s.start=(t,offset=0)=>{starts.push([t,offset]);go.call(s,t,offset);};return s;};
   try{return play.apply(this,a);}finally{delete ctx.createBufferSource;}};
  try{
   selectChannel(c);for(let i=0;i<5;i++){inputOn('u2-'+i,60,1,'test');inputOff('u2-'+i,true);await new Promise(ok=>setTimeout(ok,11));}
   const byHand=starts.splice(0);assert(byHand.length>=5&&byHand.every(([t])=>off(t)<.01),'by hand '+JSON.stringify(byHand.map(([t])=>off(t))));
   Project.mode='song';Project.loop=false;Project.tempo=131;
   Project.playlist.clips=[{id:9001,type:'audio',track:0,start:3.3,offset:.0123456,length:1.7,sampleId:noiseId,name:'x',syncTempo:false,sourceBpm:131}];
   Object.assign(Project.playlist,{region:[7,14],useRegion:false});engine.sync();engine.invalidateScore();
   const kept=library.cache.get(noiseId);library.cache.set(noiseId,{normal:table(rate),reverse:null});
   try{
    await renderAudio('song');await renderAudio('region');engine.position=6.1;engine.state='paused';await engine.play();engine.halt(true);await engine.play();engine.halt();
   }finally{library.cache.set(noiseId,kept);}
   assert(starts.length===4&&starts.every(([t,o])=>off(t)<.01&&off(o)<.01),'clips '+JSON.stringify(starts.map(([t,o])=>[off(t),off(o)])));
  }finally{AudioEngine.prototype.playAudio=play;AudioBufferSourceNode.prototype.start=real;Project.playlist.clips=[];Project.mode='pat';engine.position=0;}
 });
 await test('Phase 27.7 · U2 a split clip still plays through its cut',async()=>{
  await equalHits(133);const rate=engine.ctx.sampleRate,b=engine.ctx.createBuffer(1,rate*2,rate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=.5*Math.sin(2*Math.PI*220*i/rate);
  const kept=library.cache.get(noiseId);library.cache.set(noiseId,{normal:b,reverse:null});
  try{
   const clip=(id,start,offset,length,more={})=>({id,type:'audio',track:0,start,offset,length,sampleId:noiseId,name:'x',syncTempo:false,sourceBpm:133,...more});
   const hear=async clips=>{Project.mode='song';Project.playlist.clips=clips;engine.sync();engine.invalidateScore();return (await renderAudio('song')).getChannelData(0).slice();};
   const step=engine.stepSeconds,cut=.777,whole=await hear([clip(1,.7,0,1.9)]),split=await hear([clip(1,.7,0,cut),clip(2,.7+cut/step,cut,1.9-cut,{follow:1})]);
   let apart=0;for(let i=0;i<whole.length;i++)apart=Math.max(apart,Math.abs(whole[i]-split[i]));
   assert(whole.some(x=>Math.abs(x)>.1)&&apart<1e-6,'the cut is heard: '+apart);
  }finally{library.cache.set(noiseId,kept);Project.playlist.clips=[];Project.mode='pat';}
 });
 await test('Phase 27.7 · random amounts of Hexa Synth do not move in even jumps',async()=>{
  const c=makeChannel('hexa');c.random='On';c.op1ArtPitch={...c.op1ArtPitch,rand:{on:true,y:[0,.25,.5,.75,1]}};
  // The seeds of one key played again and again, a step apart.
  const value=seed=>hexaVoiceOptions(c,60,1,seed>>>0,48000,261).ops[0].art,flat=x=>JSON.stringify(x);
  const amounts=Array.from({length:12},(_,i)=>JSON.parse(flat(value(i*4096^c.id*0x45d9f3b))).map(a=>a.stat).find((v,k,l)=>v!==0&&v!==1)??0);
  const jumps=amounts.slice(1).map((v,i)=>((v-amounts[i])%1+1)%1),even=jumps.filter(j=>Math.min(Math.abs(j-jumps[0]),1-Math.abs(j-jumps[0]))<.02).length;
  assert(new Set(amounts.map(v=>v.toFixed(3))).size>10&&even<4,'amounts '+amounts.map(v=>v.toFixed(2)).join(' '));
 });
}
