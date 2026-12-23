// Phase 25.6: effects that went silent after a pause, mono and stereo sounds on
// one channel, and exports that schedule a little at a time.
import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,makeFx,pianoNote,toDocument} from '../core/project.js';
import {plugins} from '../core/registry.js';
import {engine} from '../engine/audio-engine.js';
import {InsertEffect} from '../engine/effects.js';
import {renderAudio} from '../engine/export.js';
import {loadCrusher} from '../engine/worklets.js';
import {delayOf} from './every-plugin.js';
import {library} from '../storage/library.js';
import {installSample} from '../ui/browser.js';

const top=(x,from,to)=>{let m=0;for(let i=from;i<to;i++)m=Math.max(m,Math.abs(x[i]));return m;};
export async function soundFixChecks({test,assert,log,loadDocument}){
 const close=()=>{if($('dialog').open)$('dialog').close();};
 const render=async(channels,{size=16,slots={},samples=[],tempo=120}={})=>{
  const p=createProject(true),pattern=p.patterns[0];
  p.samples=samples;p.playlist.clips=[];p.mode='pat';p.tempo=tempo;p.master.slots.fill(null);p.channels=channels.map(c=>c.channel);
  pattern.length=size;pattern.tracks={};pattern.notes={};
  for(const {channel,notes=[]} of channels){
   pattern.tracks[channel.id]=Array.from({length:size},()=>({on:false,velocity:.8,pitch:0,chance:1}));
   pattern.notes[channel.id]=notes.map(([key,start,length,pan=0])=>Object.assign(pianoNote(key,start,length,1),{pan}));
  }
  for(const [id,fx] of Object.entries(slots))p.mixer[id-1].slots[0]=fx;
  await loadDocument(toDocument(p,'Sound',[]));close();engine.sync();engine.invalidateScore();
  return renderAudio('pattern');
 };

 // W19 ---------------------------------------------------------------------
 await test('Phase 25.6 · W19 every effect still plays after a pause, also bypassed or at 0% mix',async()=>{
  const rate=44100,quantum=128,pause=2*rate-2*rate%quantum,frames=pause+rate/2,hit=rate/10,silent=[];
  const states=[['',{}],[' bypassed',{bypass:true}],[' at 0% mix',{mix:0}]];
  await Promise.all(states.map(async([state,extra])=>{
  const cases=[...plugins.values()].filter(d=>d.kind==='effect').map(d=>[d.id+state,{...makeFx(d.id),...extra}]);
  // One render, one output channel for each effect.
  const host={ctx:new OfflineAudioContext(cases.length,frames,rate)},ctx=host.ctx;await loadCrusher(host);
  const join=ctx.createChannelMerger(cases.length);join.connect(ctx.destination);
  const effects=cases.map(([,slot],i)=>{
   const fx=new InsertEffect({ctx,engine:host},slot),split=ctx.createChannelSplitter(2);
   fx.output.connect(split);split.connect(join,0,i);return fx;
  });
  const play=time=>{
   for(const fx of effects){
    const osc=ctx.createOscillator(),level=ctx.createGain();osc.frequency.value=440;level.gain.value=.5;
    osc.connect(level).connect(fx.input);osc.start(time);osc.stop(time+hit/rate);osc.onended=()=>{osc.disconnect();level.disconnect();};
   }
  };
  play(0);
  // The second hit reaches the graph when it is due, as in live playback.
  if(ctx.suspend)ctx.suspend(pause/rate).then(()=>{play(pause/rate);return ctx.resume();});else play(pause/rate);
  const result=await ctx.startRendering();
  cases.forEach(([name],i)=>{
   const x=result.getChannelData(i),first=top(x,0,frames/8|0),again=top(x,pause,frames);
   if(!(first>.01))silent.push(name+' makes no sound');else if(!(again>first*.6))silent.push(name+' '+first.toFixed(3)+' then '+again.toFixed(3));
  });
  for(const fx of effects)fx.dispose();
  }));
  assert(!silent.length,silent.length+' go silent: '+silent.join(' | '));
  // The song it was found with: a kick at steps 1 and 51 through Parametric EQ.
  const channel=Object.assign(makeChannel('kick'),{route:3});
  const song=(await render([{channel,notes:[[60,0,1],[60,50,1]]}],{size:64,slots:{3:makeFx('eq')}})).getChannelData(0),step=Math.round(.125*engine.ctx.sampleRate);
  const hits=[0,50].map(s=>top(song,s*step,(s+6)*step));log('Kick at steps 1 and 51 through Parametric EQ',...hits.map(v=>v.toFixed(3)));
  assert(hits[1]>hits[0]*.7,'the second kick peaks at '+hits[1]);
 });

 // W20 ---------------------------------------------------------------------
 await test('Phase 25.6 · W20 every effect reports its real delay at every sample rate',async()=>{
  const problems=[],rates=[44100,48000,88200,96000],effects=[...plugins.values()].filter(d=>d.kind==='effect');
  await Promise.all(effects.map(async def=>{
   for(const rate of rates){
    const fx=makeFx(def.id);if(def.alignedDry)fx.mix=0;
    const [found,told]=await delayOf(fx,rate);if(found!==told)problems.push(def.id+' at '+rate+' Hz: '+found+' frames, reports '+told);
   }
  }));
  assert(!problems.length,problems.join(' | '));
 });

 // W18 ---------------------------------------------------------------------
 await test('Phase 25.6 · W18 a sound keeps its level whatever plays beside it on the channel',async()=>{
  const rate=engine.ctx.sampleRate,problems=[],levels=[];
  const dB=x=>20*Math.log10(x);
  // A sampler that plays a mono sound up to C5 and a stereo one above it.
  const wav=(sides,hz)=>{
   const frames=9600,data=new DataView(new ArrayBuffer(44+frames*sides*2)),text=(at,s)=>[...s].forEach((c,i)=>data.setUint8(at+i,c.charCodeAt(0)));
   text(0,'RIFF');data.setUint32(4,data.byteLength-8,true);text(8,'WAVEfmt ');data.setUint32(16,16,true);data.setUint16(20,1,true);data.setUint16(22,sides,true);
   data.setUint32(24,48000,true);data.setUint32(28,96000*sides,true);data.setUint16(32,sides*2,true);data.setUint16(34,16,true);text(36,'data');data.setUint32(40,frames*sides*2,true);
   for(let i=0;i<frames*sides;i++)data.setInt16(44+i*2,9000*Math.sin(Math.floor(i/sides)*2*Math.PI*hz/48000),true);
   return new Blob([data.buffer],{type:'audio/wav'});
  };
  const mono=await library.add(wav(1,262),{name:'Phase 25.6 mono',folder:'Imported'}),wide=await library.add(wav(2,311),{name:'Phase 25.6 stereo',folder:'Imported'});
  await loadDocument(toDocument(createProject(true),'Sound',[]));close();
  await installSample(mono);await installSample(wide);close();
  const sampler=structuredClone(Project.channels.at(-2)),samples=structuredClone(Project.samples);
  assert(sampler.type==='sampler'&&library.cache.get(mono.id).normal.numberOfChannels===1&&library.cache.get(wide.id).normal.numberOfChannels===2,'sampler set up');
  sampler.zones=[{sampleId:mono.id,root:60,low:0,high:60},{sampleId:wide.id,root:67,low:61,high:127}];
  // Automation of the channel's pan and volume reaches both paths.
  {
   const [c]=Project.channels,bus=engine.buses.get(c.id),now=engine.ctx.currentTime;
   for(const key of ['pan','volume'])engine.automation.dispatch({target:{kind:'channel',pluginId:c.pluginId,id:c.id,key},step:0,end:0,from:.5,to:.5},now);
   assert([bus.pan.pan,bus.wide.pan.pan,bus.gain.gain,bus.wide.gain.gain].every(p=>engine.automation.nodes.has(p)),'automation reaches one path only');
   engine.automation.reset(now);
  }
  const kinds={
   heldSine:()=>makeChannel('heldSine'),kick:()=>makeChannel('kick'),fmDuo:()=>makeChannel('fmDuo'),
   synth:()=>{const c=makeChannel('synth');c.synth.unison=1;return c;},
   sampler:()=>structuredClone(sampler),layer:()=>makeChannel('layer')
  };
  try{
  const first=async(make,pan,beside)=>{
   const channel=make();channel.volume=.8;channel.pan=pan;
   const child=channel.targets?makeChannel('heldSine'):null;if(child)channel.targets=[child.id];
   // The second note starts after the part that is measured, but in the same
   // block of the export. The stereo zone is stereo without a panned note.
   const next=channel.zones?.length?0:.3;
   const x=await render([{channel,notes:[[60,0,1],...(beside?[[67,1,2,next]]:[])]},...(child?[{channel:child}]:[])],{samples,tempo:200,size:8});
   return [0,1].map(ch=>top(x.getChannelData(ch),0,Math.round(.07*rate)));
  };
  // A panned channel shows a wrong level and a wrong side. One kind plays at the centre too.
  for(const [name,make] of Object.entries(kinds))for(const pan of name==='heldSine'?[0,-.5]:[-.5]){
   const alone=await first(make,pan,false),beside=await first(make,pan,true);
   if(!pan)levels.push(name+' '+dB(alone[0]).toFixed(1));
   for(const ch of [0,1])if(!(alone[ch]>.001)||Math.abs(dB(beside[ch]/alone[ch]))>.1)problems.push(name+' at pan '+pan+': '+dB(alone[ch]).toFixed(2)+' dB alone, '+dB(beside[ch]).toFixed(2)+' beside a panned note');
  }
  log('First note alone, dB',...levels);
  }finally{
   await loadDocument(toDocument(createProject(true),'Sound',[]));close();
   for(const item of [mono,wide])await library.remove(item.id);
  }
  assert(!problems.length,problems.join(' | '));
 });
}
