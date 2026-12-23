// Phase 27.8: a hit sounds the same wherever in a block of the audio thread it
// starts, and a loop region swings as the full song does.
import {Project,samplerDefaults} from '../core/project.js';
import {hashOf} from '../core/math.js';
import * as limits from '../core/limits.js';
import {AudioEngine,engine} from '../engine/audio-engine.js';
import {loadCrusher} from '../engine/worklets.js';
import {renderAudio} from '../engine/export.js';
import {armCapture,playSteady} from './live-capture.js';
import {songMaker} from './wrong-sound.js';
import {fullRun} from './groups.js';
import {starter} from '../core/starter.js';
import {makeLayer} from '../core/pads.js';

const drums=['kick','snare','clap','closed','open','tom','perc','bass','rim','cowbell','crash','ride','shaker'];
const {QUANTUM}=limits;
// Plays every channel and the click once at each of the 128 places in a block, or at
// every second one at the end of a phase, on an engine of its own. `before` is the key of a note that a slide starts from.
// Gives how far each sound moves from its first hit, as a part of its peak.
async function everyPlace(rate,live,{gap=.075,before=null,hold,every=fullRun()?1:2}={}){
 const names=[...Project.channels.map(c=>c.type),'click'],row=Math.ceil(gap*rate/QUANTUM)*QUANTUM,sounds=names.map(()=>[]);
 // A voice costs time from the moment it is connected, so an export takes a few hits at a time.
 const size=live?QUANTUM/every:8;
 for(let from=0;from<QUANTUM;from+=size*every){
  const host=new AudioEngine(),frames=row*size,lead=QUANTUM*64,ctx=host.ctx=live?new AudioContext({sampleRate:rate}):new OfflineAudioContext(names.length,lead+from+frames,rate);
  let tap;
  try{
   if(live&&ctx.state!=='running')await ctx.resume();
   host.noise=engine.noise;host.limit=()=>{};await loadCrusher(host);host.connectGraph();host.analyser.disconnect();
   const all=ctx.createChannelMerger(names.length);
   names.forEach((name,i)=>{const b=host.buses.get(Project.channels[i]?.id),split=ctx.createChannelSplitter(2);
    if(b){b.pan.connect(split);b.wide.pan.connect(split);}else host.click.connect(split);split.connect(all,0,i);});
   if(live)tap=await armCapture(ctx,all,frames,false,names.length);else{all.connect(ctx.destination);ctx.destination.channelInterpretation='discrete';}
   const start=live?Math.round(tap.start*rate):lead+from,data=live?tap.record():null;data?.catch(()=>{});
   host.scheduling=true;host.eventSong=0;
   for(let i=0;i<size;i++){
    const at=host.whole((start+i*(row+every))/rate);
    while(live&&at>ctx.currentTime+.25)await new Promise(ok=>setTimeout(ok,20));
    if(live&&at<ctx.currentTime+.005)throw Object.assign(Error('The computer stopped for a moment'),{late:true});
    // Every hit alone: none may choke the one before it, or slide from it.
    for(const c of [...Project.channels,null]){
     host.voices.clear();host.eventPlace=[0,0,0,c?.id,0,0];host.eventSeed=hashOf(1,c?.id??0);
     if(!c){host.tickClick(at,true);continue;}
     const inst=host.instruments.get(c.id);if('lastNote' in inst)inst.lastNote=null;
     if(before!=null)inst.trigger(before,1,at,hold);
     inst.trigger(60,1,before==null?at:host.whole(at+4*QUANTUM/rate),hold);
    }
   }
   const x=live?await data:await ctx.startRendering(),of=live?(c,i)=>x[i*names.length+c]:(c,i)=>x.getChannelData(c)[start+i];
   names.forEach((name,c)=>{for(let k=0;k<size;k++)sounds[c].push(Float32Array.from({length:row-QUANTUM},(_,i)=>of(c,k*(row+every)+i)));});
  }finally{tap?.close();if(live)await ctx.close();}
 }
 return names.map((name,c)=>{
  const [first,...rest]=sounds[c],peak=first.reduce((m,x)=>Math.max(m,Math.abs(x)),0);let apart=0,place=0;
  rest.forEach((hit,k)=>hit.forEach((x,i)=>{const d=Math.abs(x-first[i]);if(d>apart){apart=d;place=(k+1)*every;}}));
  return {name,peak,part:apart/peak,place};
 });
}
const steady=async(...a)=>{for(let left=2;;left--)try{return await everyPlace(...a);}catch(error){if(!error.late||!left)throw error;}};
const told=list=>list.map(r=>r.name+' '+(r.part*100).toFixed(1)+'%').join(', ');

export async function sameStartChecks({test,assert,log,loadDocument,until}){
 const song=songMaker(loadDocument);
 for(const live of [false,true])await test('Phase 27.8 · W33 a hit of every drum is the same at each place in a block, '+(live?'live':'exported'),async()=>{
  const sound=starter.get('factory:1:mist');
  await song([...drums.map(type=>({type,set:{decay:.035}})),{type:'sampler',set:{...samplerDefaults(sound),end:.05,loopEnd:.05}},{type:'drumPads'}],
   {change:p=>{Object.assign(p.channels.at(-1).kit.pads[12],{key:60,envelope:true,decay:.03,sustain:0,release:.01,layers:[makeLayer(sound)]});}});
  const wrong=[];
  for(const rate of live&&!fullRun()?[44100]:[44100,48000]){
   const list=await steady(rate,live);log('Phase 27.8 W33 '+(live?'live':'exported')+' '+rate,told(list));
   for(const r of list)if(!(r.peak>.02&&r.part<=.02))wrong.push(r.name+' '+rate/1000+' kHz differs by '+(r.part*100).toFixed(1)+'% at '+r.place+' of its peak '+r.peak.toFixed(3));
  }
  assert(!wrong.length,wrong.join(', '));
 });
 await test('Phase 27.8 · W33 a drum played by hand starts with a block and keeps its lead of 4 ms',async()=>{
  await song([{type:'kick'}]);const {ctx}=engine,wrong=[];
  for(let i=0;i<8;i++){
   await new Promise(ok=>setTimeout(ok,7+i));const now=ctx.currentTime,{start}=engine.hit(Project.channels[0]),frame=Math.round(start*ctx.sampleRate);
   if(frame%QUANTUM||start-now<.004-1e-6)wrong.push(frame%QUANTUM+' frames into a block, '+((start-now)*1000).toFixed(2)+' ms ahead');
  }
  assert(!wrong.length,wrong.join(', '));
 });
 await test('Phase 27.8 · W33 glides and slides start the same at each place in a block',async()=>{
  const release=.01,mono={release,mono:'On',slide:.05};
  await song([{type:'synth'},{type:'tripleOsc',set:{...mono,hq:'On'}},{type:'tripleOsc',set:{...mono,hq:'Off'}},{type:'fmDuo',set:{release,modRelease:release}},{type:'hexa',set:{porta:'On',portaTime:.05}},{type:'heldSine',set:{release}}],
   {change:p=>{const s=p.channels[0].synth;// Firefox moves a filter once per block, so its envelope stays out of this.
    Object.assign(s,{mono:true,glide:.05,amount:0});s.amp.release=release;Object.assign(p.channels[4].op1ArtVol.env,{t:[0,.01,.05,.06]});}});
  const wrong=[];
  for(const rate of [44100,48000]){
   const list=await everyPlace(rate,false,{before:48,hold:.03,gap:.15});log('Phase 27.8 W33 slides '+rate,told(list));
   for(const r of list)if(!(r.peak>.02&&r.part<=.02))wrong.push(r.name+' '+rate/1000+' kHz '+(r.part*100).toFixed(1)+'% at '+r.place);
  }
  assert(!wrong.length,wrong.join(', '));
 });
 // A song that swings, with a region from `left` to `right`. Everything starts there.
 const swinging=(left,right,tempo=122)=>song([{type:'kick',steps:[0,1,2,3,5,8,11]},{type:'closed',steps:[0,2,4,7]},{type:'heldSine',notes:[[60,0,1],[67,1.5,2.25],[64,6,.5]]}],{size:16,change:p=>{
  const [kick,,sine]=p.channels,q=p.patterns[0],common={track:0,offset:0};
  p.mode='song';p.tempo=tempo;p.swing=.8;p.loop=true;Object.assign(p.playlist,{region:[left,right],useRegion:true});kick.decay=.05;sine.release=.01;
  p.playlist.clips=[{...common,id:9001,type:'pattern',start:left,length:12,patternId:q.id},
   {...common,id:9002,track:1,type:'audio',start:left,length:.12,sampleId:'factory:1:mist',name:'x',syncTempo:false,sourceBpm:tempo},
   {...common,id:9003,track:2,type:'automation',start:left,length:12,name:'x',target:{kind:'channel',id:sine.id,pluginId:sine.pluginId,key:'volume'},points:[{step:0,value:.9,curve:'linear'},{step:.3,value:.3,curve:'linear'},{step:12,value:.8,curve:'linear'}]}];
 }});
 // Which sound starts when, in straight steps of the song from `left` on.
 const starts=async run=>{
  const list=[],real=AudioEngine.prototype.dispatch;
  AudioEngine.prototype.dispatch=function(event,start,time){
   const what=event.audio?'clip':event.automation?'lane '+event.automation.step:event.note?'note '+event.note.key:event.silence?'':'step '+event.i;
   if(what)list.push([what,(event.audio||event.automation?0:start),time,this]);
   return real.call(this,event,start,time);
  };
  try{await run();}finally{AudioEngine.prototype.dispatch=real;}
  return list;
 };
 await test('Phase 27.8 · W32 a loop region that starts on an odd step swings as the full song does, live and exported',async()=>{
  const wrong=[],seen=[];
  for(const [left,right] of [[17,29],[17,30],[16,28]])for(const rate of [44100,48000]){
   await swinging(left,right);
   const job=()=>({rate,bits:24,parts:[],signal:new AbortController().signal}),full=(await renderAudio('song',0,()=>{},job())).getChannelData(0),part=(await renderAudio('region',0,()=>{},job())).getChannelData(0);
   const from=Math.round(left*engine.stepSeconds*rate),many=Math.round(12*engine.stepSeconds*rate);let apart=0,peak=0;
   for(let i=0;i<many;i++){apart=Math.max(apart,Math.abs(full[from+i]-part[i]));peak=Math.max(peak,Math.abs(part[i]));}
   seen.push(left+'–'+right+' '+(apart/peak*100).toFixed(2)+'%');if(!(peak>.05&&apart<=.08*peak))wrong.push('export of '+left+' to '+right+' at '+rate/1000+' kHz is '+(apart/peak*100).toFixed(1)+'% apart');
  }
  // Live, for two passes and with an edit every few steps, also while the first
  // step of a pass still waits. Each sound has one time in every pass.
  await swinging(17,29,150);const step=engine.stepSeconds,length=12,edits=[.1,.3,5,length+.05,length+.2,length+7];
  const {value,said}=await playSteady(async()=>{
   let zero;engine.halt();engine.position=0;
   const list=await starts(async()=>{await engine.play();zero=engine.anchor;
    for(const at of edits){await until(()=>engine.ctx.currentTime>=zero+at*step,'an edit');engine.change(()=>{},false,true);}
    await until(()=>engine.at(engine.ctx.currentTime)>=2*length-.2,'two passes');});
   const moved=Math.abs(engine.anchor-zero);engine.halt();return {list,zero,moved};
  },({list,zero,moved})=>{
   const bad=moved>1.5/engine.ctx.sampleRate?['the clock moved by '+moved]:[];
   for(const [what,start,time] of list){
    const [kind,n]=what.split(' '),at=(time-zero)/step,pass=Math.floor((at+.01)/length);
    const x=kind==='clip'?0:kind==='lane'?+n:start%length,odd=(x+1)%2,due=pass*length+(kind==='clip'||kind==='lane'?x:x-odd+(odd<=1?odd*1.4:1.4+(odd-1)*.6));
    // Whatever an edit finds under way goes on from there.
    if(Math.abs(at-due)*step>.001&&!edits.some(e=>Math.abs(e*step+.006-(time-zero))<.02))bad.push(what+' at '+at.toFixed(3)+', not '+due.toFixed(3));
   }
   for(const what of ['clip','lane 0','step 0','note 60'])for(const pass of [0,1])if(!list.some(([w,,time])=>w===what&&Math.floor((time-zero)/step/length+.001)===pass))bad.push('no '+what+' in pass '+(pass+1));
   return bad.join(', ');
  },()=>true);
  log('Phase 27.8 W32 exports apart from the full song',seen.join(', '),'live events',value.list.length);if(said)wrong.push('live: '+said);
  assert(!wrong.length,wrong.join('; '));
 });
}
