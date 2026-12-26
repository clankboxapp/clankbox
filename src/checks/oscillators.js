import {calm} from './calm.js';
import {fullRun} from './groups.js';
import earlierText from '../../test/fixtures/triple-osc-earlier.json';
import {NOISE_BUFFERS,PHASE_STEPS,MAX_PARTIALS} from '../core/limits.js';
import {armCapture,captureTime} from './live-capture.js';
import {AudioEngine,engine,maxSchedulerLate,setMaxSchedulerLate} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {loadCrusher} from '../engine/worklets.js';
import {instrumentRegistry} from '../plugins.js';
import {Project,createProject,makeChannel,makePattern,patternClip,pianoNote,toDocument,newId} from '../core/project.js';
import {channelTarget,newAutomation,targetInfo} from '../core/automation.js';
import {songSeek} from '../ui/playlist.js';
import {$} from '../ui/dom.js';

const ids=['tripleOsc','fmDuo'];
export function difference(a,b){
 let max=0;
 for(let i=0;i<a.length;i++)max=Math.max(max,Math.abs(a[i]-b[i]));
 return max;
}
function testSong(channels){
 const p=createProject(true),pat=makePattern('Instrument check',channels,16);
 p.channels=channels;p.patterns=[pat];p.pattern=pat.id;
 p.playlist.clips=[patternClip(pat,0,0)];
 return p;
}

// Capture the actual channel input before the mixer. A second input marks
// the start frame so device latency and the context's current time cancel.
// The first eight presets as they were before Phase 22, on the converted path.
export const earlierPresets=()=>JSON.parse(earlierText);
export async function capture(c,live=false,key=64,length=20480,steps=2,worklets=true){
 const rate=engine.ctx.sampleRate,host=new AudioEngine();
 // Give both graphs pre-roll and the same mid-block onset. A cold offline
 // graph at frame zero has different first-block initialization from a
 // running context. Keep every frame from note-on (no correlation or trim).
 const lead=8*128+64;
 const ctx=host.ctx=live?engine.ctx:new OfflineAudioContext(2,length+lead,rate);
 if(live)host.workletsReady=engine.workletsReady;else if(worklets)await loadCrusher(host);
 const bus=ctx.createGain();
 host.buses.set(c.id,{gain:bus,audible:true});
 host.instruments.set(c.id,new instrumentRegistry[c.type].class(host,c));
 let tap;
 try{
  if(live)tap=await armCapture(ctx,bus,length,true);
  else bus.connect(ctx.destination);
  const start=live?tap.start:lead/rate;
  host.scheduling=true;
  host.dispatch({channel:c,note:{id:78,key,velocity:.82,length:steps,pan:0,start:0},pattern:{id:24,length:16}},0,start);
  if(live)return await tap.record();
  const buffer=await ctx.startRendering(),result=new Float32Array(length*2);
  for(let ch=0;ch<2;ch++){
   const data=buffer.getChannelData(ch);
   for(let i=0;i<length;i++)result[i*2+ch]=data[lead+i];
  }
  return result;
 }finally{
  tap?.close();bus.disconnect();
  if(live)for(const v of host.voices)v.stop(ctx.currentTime);
 }
}

// A coherent high tone has only four possible partials below Nyquist.
// Count all residual energy, including table interpolation and roundoff,
// as an upper bound on alias power relative to the fundamental.
export function aliasLevel(data,size,bin){
 let power=0,pure=0,fundamental;
 for(let i=0;i<size;i++)power+=data[2*(size+i)]**2/size;
 for(let k=1;k*bin<size/2;k++){
  let x=0,y=0;
  for(let i=0;i<size;i++){
   const phase=2*Math.PI*k*bin*i/size,s=data[2*(size+i)];
   x+=s*Math.cos(phase);y+=s*Math.sin(phase);
  }
  const p=2*(x*x+y*y)/size**2;
  if(k===1)fundamental=p;
  pure+=p;
 }
 if(!(fundamental>1e-5&&pure>1.001*fundamental))throw Error('No harmonic test signal');
 return 10*Math.log10(Math.max(1e-15,(power-pure)/fundamental));
}

// Time synchronous graph construction only, excluding teardown and rendering.
async function voiceCosts(log,assert){
 for(const [id,name] of [['tripleOsc','Breathy flute'],['tripleOsc','Slow velvet pad'],['fmDuo','Default']]){
  const def=instrumentRegistry[id],c=makeChannel(id);
  Object.assign(c,earlierPresets()[name]??def.presets.find(p=>p.name===name).values);
  const ctx=new OfflineAudioContext(2,128,48000),host=new AudioEngine();
  host.ctx=ctx;host.buses.set(c.id,{gain:ctx.createGain()});
  const inst=new def.class(host,c);
  function batch(count){
   const t=performance.now();
   for(let i=0;i<count;i++)inst.trigger(43+i,.7,0,.3);
   const elapsed=performance.now()-t;
   assert(host.voices.size===count,'voice setup '+name);
   for(const voice of host.voices){voice.stop(0);voice.dispose();}
   return elapsed;
  }
  const cold=batch(1);
  for(let i=0;i<4;i++)batch(32);
  const times=[];
  for(const count of [1,8,32]){
   const samples=[],reps=Math.ceil(16/count);
   for(let r=0;r<5;r++){
    let total=0;
    for(let i=0;i<reps;i++)total+=batch(count);
    samples.push(total/reps);
   }
   times.push(samples.sort((a,b)=>a-b)[2]);
  }
  log('Phase 16.1 voice setup ms',name,cold,times);
  await ctx.startRendering();
 }
}
export async function oscillatorChecks({test,assert,nap,log,loadDocument,until}){
 await test('Phase 16.1 · voice setup costs',()=>voiceCosts(log,assert));
 await test('Phase 16.1 · bounded seeded noise, tables and capture clock',async()=>{
  const host=new AudioEngine(),ctx=host.ctx=new OfflineAudioContext(2,128,48000);
  const c=makeChannel('tripleOsc'),inst=new instrumentRegistry.tripleOsc.class(host,c);
  Object.assign(c,{hq:'On',o1Shape:'Saw',o1Phase:13,o2Shape:'Noise',o2Level:.1,randomize:1});
  host.buses.set(c.id,{gain:ctx.createGain()});host.scheduling=true;
  const buffers=new Set(),offsets=new Set();
  let tables=0;
  const make=ctx.createPeriodicWave.bind(ctx);
  ctx.createPeriodicWave=(real,...args)=>{
   assert(real.length===MAX_PARTIALS+1,'pitch-dependent table size');
   tables++;return make(real,...args);
  };
  for(let i=0;i<96;i++){
   host.eventSeed=i;
   const v=inst.trigger(35+i%48,.6,0,.05);
   for(const [src,offset] of v.noiseOffsets){buffers.add(src.buffer);offsets.add(offset);}
   v.stop(0);v.dispose();
  }
  assert(buffers.size===NOISE_BUFFERS&&offsets.size>64,'pooled noise / offsets');
  assert(tables>1&&tables<=PHASE_STEPS,'too many phase tables '+tables);
  await ctx.startRendering();
  const clock={currentTime:7,baseLatency:.12,outputLatency:.25,sampleRate:48000};
  const at=captureTime(clock,128);
  assert(at>=7.37+256/48000&&Math.round(at*48000)%128===0,'latency guard');
  // At this clock the first candidate, frame 3840192, rounds upward.
  const near={currentTime:79.846,sampleRate:48000};
  const frame=captureTime(near,128,true)*near.sampleRate;
  assert(frame%128===64&&Number.isInteger(frame),'fractional marker frame');
 });
 await test('Phase 16 · Essentials, panel sections, controls, presets and typed units',async()=>{
  for(const id of ids){
   $('add').click();
   const menu=$('content'),button=menu.querySelector('[data-plugin="'+id+'"]');
   assert(button.dataset.group==='Essentials'&&button.compareDocumentPosition(menu.querySelector('[data-plugin=synth]'))&4,'picker order');
   const search=menu.querySelector('.fxSearch');
   search.value=id==='tripleOsc'?'three oscillators':'two-operator';search.oninput();
   menu.querySelector('.fxResults button').click();await nap(40);
   const panel=menu.querySelector('.oscPanel'),c=Project.channels.at(-1),triple=id==='tripleOsc';
   assert(c.pluginId===id&&panel.dataset.instrument===id,'search');
   const groups=[...panel.querySelectorAll('section')].map(s=>s.querySelectorAll('[data-param]').length);
   assert(groups.join()===(triple?'7,8,8,2':'4,3,8'),'layout '+groups);
   assert(panel.querySelectorAll('[data-automation]').length===(triple?0:1),'automation');
   const select=menu.querySelector('.presetTools select'),initial=select.value;
   menu.querySelector('[title="Next preset"]').click();assert(select.value!==initial,'next');
   menu.querySelector('[title="Previous preset"]').click();assert(select.value===initial,'previous');
   const key=triple?'o1Fine':'wave',knob=panel.querySelector('[data-param="'+key+'"] [role=slider]');
   knob.focus();knob.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
   const input=document.querySelector('.valueBox[open] input');input.value=triple?'.35 st':'-6 dB';
   input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
   assert(c[key]===(triple?.35:-6),'typed value');
   $('dialog').close();await nap(40);
  }
 });
 for(const id of ids)await test('Phase 16 · '+id+' deterministic offline and matched live capture',async()=>{
  const c=makeChannel(id);
  Object.assign(c,id==='tripleOsc'?earlierPresets()['Metallic AM keys']:instrumentRegistry[id].presets.find(p=>p.name==='Bright wire pluck').values);
  if(id==='tripleOsc')Object.assign(c,{o1Phase:39,o1Detune:8,o2Invert:'On',randomize:.8});
  const a=await capture(c),b=await capture(c),live=await capture(c,true);
  const delta=difference(a,live);
  log('Phase 16 comparison',id,engine.ctx.sampleRate,difference(a,b),delta);
  assert(a.some(v=>Math.abs(v)>.02)&&a.every((v,i)=>Object.is(v,b[i])),'offline mismatch or silence');
  assert(delta<1e-4,'live peak difference '+delta);
 });
 await test('Phase 16 · seeded unpitched noise and high-note spectral residuals',async()=>{
  const c=makeChannel('tripleOsc');c.hq='On';c.o1Shape='Noise';
  const a=await capture(c);c.o1Coarse=24;c.o1Detune=37;
  const b=await capture(c);
  assert(a.some(v=>Math.abs(v)>.01),'silent noise');
  assert(a.every((v,i)=>Object.is(v,b[i])),'noise changed with tuning by '+difference(a,b));
  const live=await capture(c,true);
  log('Phase 16 noise',difference(a,b),difference(a,live));assert(difference(a,live)<1e-4,'noise alignment');
  const n=8192,bin=1021,hz=engine.ctx.sampleRate*bin/n;
  for(const shape of ['Saw','Rounded saw','Square']){
   const pitch=69+12*Math.log2(hz/440);
   const data=await capture({...makeChannel('tripleOsc'),hq:'On',o1Shape:shape,attack:.002,decay:.005,sustain:1,cutoff:20000},false,pitch,2*n,4);
   const db=aliasLevel(data,n,bin);
   log('Phase 16 alias dBc',shape,hz,db);assert(db< -45,shape+' residual '+db);
   if(engine.ctx.sampleRate===48000){
    const reference={'Saw':-124.49393550335513,'Rounded saw':-127.49369478009301,'Square':-125.78876255901531};
    assert(db<=reference[shape]+3,shape+' alias regression '+db);
   }
  }
 });
 await test('Phase 16 · phase, stereo detune, AM depth and FM brightness change the sound',async()=>{
  const c={...makeChannel('tripleOsc'),hq:'On',o1Shape:'Sine'};
  const normal=await capture(c);
  const stereo=await capture({...c,o1Detune:20});
  const am=await capture({...c,am:'On',o3Coarse:12,o3Level:1});
  const inverted=await capture({...c,o1Invert:'On'});
  const shifted=await capture({...c,o1Phase:90});
  const energy=x=>x.reduce((sum,s)=>sum+s*s,0);
  assert(normal.every((x,i)=>Math.abs(x+inverted[i])<1e-6),'invert polarity');
  assert(difference(normal,shifted)>.1,'phase offset');
  assert(stereo.some((x,i)=>!(i%2)&&Math.abs(x-stereo[i+1])>.05),'stereo detune');
  const ratio=energy(am)/energy(normal);
  assert(ratio>.1&&ratio<.6,'AM energy '+ratio);
  const fm=makeChannel('fmDuo');
  const dark=await capture({...fm,wave:-24}),bright=await capture({...fm,wave:12});
  assert(difference(dark,bright)>.02,'Wave brightness');
  assert(difference(dark,await capture({...fm,wave:-24,pass:1}))>.01,'pass-through');
 });
 await test('Phase 16 · voice automation chase, stop and region export',async()=>{
  const channels=ids.map(id=>makeChannel(id)),p=testSong(channels);
  channels[0].filterOn='On';
  p.mode='song';p.playlist.region=[4,8];
  const targets=[channelTarget(channels[0],'cutoff'),channelTarget(channels[0],'q'),channelTarget(channels[1],'wave')];
  for(const [i,target] of targets.entries()){
   const clip=newAutomation(newId(),target,i+1,0,16,.2);
   clip.points[1].value=.8;p.playlist.clips.push(clip);
  }
  for(const c of channels)p.patterns[0].notes[c.id].push(pianoNote(57,0,16));
  await loadDocument(toDocument(p,'Chase test',[]));songSeek(8);
  const hits=Project.channels.map(c=>engine.hit(c));
  await nap(50);
  for(const target of targets){
   const info=targetInfo(target,Project),voice=hits.find(v=>v.channel===info.owner);
   assert(Math.abs(voice.automatable[target.key].value-info.axis.value(.5))<.01,'seek '+target.key);
  }
  engine.halt();await calm(40);
  assert(!engine.automation.active,'automation remained on stop');
  const buffer=await renderAudio('region');
  assert(buffer.getChannelData(0).some(x=>Math.abs(x)>.005),'region silent');
 });
 for(const id of [...ids,'synth'])await test('Phase 16 · scheduler lateness at 8 and 32 voices · '+id,async()=>{
  let highest=maxSchedulerLate;
  try{
   // What is on time with 32 voices is on time with 8.
   for(const count of fullRun()?[8,32]:[32]){
    const channels=[makeChannel(id),makeChannel(id)],p=testSong(channels);
    p.tempo=120;
    for(const c of channels){
     c.volume=.025;
     if(c.synth)c.synth.poly=16;
     for(let i=0;i<count/2;i++)for(const start of [0,4,8,12])
      p.patterns[0].notes[c.id].push(pianoNote(42+2*i+channels.indexOf(c),start,1.45,.42));
    }
    await loadDocument(toDocument(p,'Voices',[]));setMaxSchedulerLate(0);engine.play();
    // A chord sounds for 180 of every 500 ms. A busy page may miss the first one.
    const active=()=>{const now=engine.ctx.currentTime;return [...engine.voices].filter(v=>!v.cancelled&&v.start<=now&&v.end>now&&!v.chokedAt).length;};
    let most=0;try{await until(()=>(most=Math.max(most,active()))>=count,'voices',5000);}catch{}
    assert(most===count,id+' expected '+count+' voices, got '+most);
    // A chord starts every 500 ms, so each trial sets up a full set of voices.
    // Real slowness shows in most trials. One hiccup of the machine does not.
    const trials=[];
    for(let n=0;n<5;n++){await nap(600);trials.push(maxSchedulerLate);setMaxSchedulerLate(0);}
    const median=[...trials].sort((a,b)=>a-b)[2],worst=Math.max(...trials);highest=Math.max(highest,worst);
    log('Phase 16 scheduler ms',id,count,worst,median,trials);
    if(id!=='synth')assert(median<100&&worst<250,id+' at '+count+' voices exceeded the lookahead · median '+median+' worst '+worst);
    engine.halt();await nap(80);
   }
  }finally{setMaxSchedulerLate(Math.max(highest,maxSchedulerLate));}
 });
}
