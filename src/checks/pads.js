import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,makePattern,patternClip,pianoNote,newId,sampleRefs,toDocument} from '../core/project.js';
import {kits,makeLayer,makePad,padNames,padSamples,spreadLayers} from '../core/pads.js';
import {cycleName,cycleSamples,cycleSpectrum,factoryCycles,makeCycle} from '../core/cycles.js';
import {CYCLE,PADS,VOICES} from '../core/limits.js';
import {channelTarget,newAutomation} from '../core/automation.js';
import {AudioEngine,engine} from '../engine/audio-engine.js';
import {encodeWav,renderAudio} from '../engine/export.js';
import {library} from '../storage/library.js';
import {instrumentRegistry} from '../plugins.js';
import {addPads,closePads,padEditor} from '../ui/pads.js';
import {keyLabel,openRoll,patternHere} from '../ui/piano-roll.js';
import {renderRack,selectChannel} from '../ui/rack.js';
import {inputOff,inputOn} from '../ui/live.js';
import {flushWheel} from '../ui/controls.js';
import {travelHistory} from '../ui/history.js';
import {projectDocument} from '../ui/projects.js';
import {loadSounds} from '../ui/browser.js';
import {storePreset} from '../ui/presets.js';
import {aliasLevel,capture,difference} from './oscillators.js';
import {peakOf,rmsOf,sine,toDb,typeInto} from './dynamics.js';

// Frequency from the first and last rising zero crossing, interpolated.
function frequency(d,rate,from,to){
 let first=0,last=0,count=-1;
 for(let i=from;i<to;i++)if(d[i-1]<0&&d[i]>=0){last=i-d[i]/(d[i]-d[i-1]);if(++count===0)first=last;}
 return count>0?count*rate/(last-first):0;
}
const digest=async (...parts)=>{
 const data=new Float32Array(parts.reduce((n,d)=>n+d.length,0));
 let at=0;for(const d of parts){data.set(d,at);at+=d.length;}
 const hash=await crypto.subtle.digest('SHA-256',data);
 return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
};
export async function padChecks({test,assert,nap,log,key,until,edit:change,loadDocument}){
 const rate=engine.ctx.sampleRate,enter=typeInto(key),added=[];
 // Test tones go straight into the decoded cache. The library never sees them.
 function tone(id,fn,seconds=1.2,channels=1){
  const buffer=engine.ctx.createBuffer(channels,Math.round(rate*seconds),rate);
  for(let ch=0;ch<channels;ch++){const d=buffer.getChannelData(ch);for(let i=0;i<d.length;i++)d[i]=fn(i,ch);}
  library.cache.set(id,{normal:buffer,reverse:null});added.push(id);
  return makeLayer({id,name:id});
 }
 const blank=()=>{const c=makeChannel('drumPads');c.kit={pads:Array.from({length:PADS},(_,i)=>makePad(i))};return c;};
 // Play notes on one channel, without the mixer. A hit is [key, time, velocity].
 async function hits(c,list,seconds=1.2){
  const host=new AudioEngine(),ctx=host.ctx=new OfflineAudioContext(2,Math.round(rate*seconds),rate),bus=ctx.createGain();
  host.buses.set(c.id,{gain:bus,audible:true});host.scheduling=true;bus.connect(ctx.destination);
  const inst=new instrumentRegistry.drumPads.class(host,c),voices=[];
  list.forEach(([note,time,velocity=1],i)=>{host.eventSeed=Math.imul(i+1,7919);voices.push(inst.trigger(note,velocity,time));});
  const result=await ctx.startRendering();
  return {left:result.getChannelData(0),right:result.getChannelData(1),voices,host};
 }
 const at=s=>Math.round(rate*s);
 function song(channel,notes,extra=[]){
  const p=createProject(true),pat=makePattern('Pads',[channel,...extra],16);
  p.channels=[channel,...extra];p.patterns=[pat];p.pattern=pat.id;p.playlist.clips=[patternClip(pat,0,0)];p.mode='song';
  pat.notes[channel.id]=notes.map(([note,start,velocity=.9,length=1])=>pianoNote(note,start,length,velocity));
  return p;
 }
 const full=()=>{
  const c=makeChannel('drumPads');c.kit=structuredClone(kits['Live hands']);
  Object.assign(c.kit.pads[1],{output:5});Object.assign(c.kit.pads[4],{output:2,pan:-.4,pitch:-3});
  return c;
 };
 const groove=[...Array.from({length:16},(_,i)=>[50,i,.4+.03*i]),[48,0],[48,6,.6],[48,10],[49,4,.3],[49,12,.95],[54,4],[54,8],[54,12],[51,14],[52,2],[52,9],[55,3]];

 await test('Phase 19 · CUT and BY silence the right pads',async()=>{
  const c=blank(),p=c.kit.pads;
  Object.assign(p[0],{layers:[tone('open',sine(440,.8,rate))],by:1});
  Object.assign(p[1],{layers:[tone('silence',()=>0)],cut:1});
  Object.assign(p[2],{layers:[tone('other',sine(660,.8,rate))],by:2});
  const {left}=await hits(c,[[48,0],[49,.4]],.6);
  const before=rmsOf(left,at(.38),at(.4)),after=rmsOf(left,at(.42),at(.44));
  log('Phase 19 choke drop dB in 20 ms',toDb(before)-toDb(after));
  assert(toDb(before)-toDb(after)>=40,'tail '+(toDb(before)-toDb(after)));
  const apart=await hits(c,[[50,0],[49,.4]],.6);
  assert(Math.abs(toDb(rmsOf(apart.left,at(.45),at(.5)))-toDb(rmsOf(apart.left,at(.3),at(.35))))<.01,'another group was cut');
  // The same number in both: a retrigger never overlaps itself. Compare the
  // second hit with a lone hit, once the 20 ms fade has passed.
  Object.assign(p[0],{cut:1});
  const twice=await hits(c,[[48,0],[48,.4]],.8),alone=await hits(c,[[48,.4]],.8);
  let worst=0;for(let i=at(.42);i<at(.8);i++)worst=Math.max(worst,Math.abs(twice.left[i]-alone.left[i]));
  log('Phase 19 retrigger overlap dB',toDb(worst/.8));assert(worst/.8<.01,'overlap '+worst);
  Object.assign(p[0],{cut:0,by:0});
  assert(peakOf((await hits(c,[[48,0],[48,.4]],.8)).left,at(.42),at(.8))>1.1*peakOf(alone.left,at(.42),at(.8)),'no group should overlap');
 });
 await test('Phase 19 · Pitch, Volume and Pan follow their stated laws',async()=>{
  const c=blank(),pad=c.kit.pads[0];pad.volume=1;pad.layers=[tone('mono',sine(500,.5,rate))];
  const measure=async edits=>{Object.assign(pad,edits);const r=await hits(c,[[48,0]],.55);
   return {hz:frequency(r.left,rate,at(.05),at(.5)),l:rmsOf(r.left,at(.05),at(.45)),r:rmsOf(r.right,at(.05),at(.45))};};
  const flat=await measure({}),up=await measure({pitch:12}),down=await measure({pitch:-12});
  log('Phase 19 pitch Hz at 0, +12, −12',flat.hz,up.hz,down.hz);
  assert(Math.abs(up.hz/flat.hz/2-1)<.005&&Math.abs(down.hz/flat.hz*2-1)<.005,'octaves');
  const layered=await measure({pitch:5});pad.layers[0].tune=7;const both=await measure({pitch:5});pad.layers[0].tune=0;
  assert(Math.abs(both.hz/flat.hz/2-1)<.005&&layered.hz<both.hz,'layer Tune adds to Pitch');
  const errors=[];
  for(const volume of [.25,.5,.8,1.25]){const m=await measure({pitch:0,volume});errors.push(toDb(m.l/flat.l)-toDb(volume));}
  pad.volume=1;
  // Mono sounds use constant power. Center is −3 dB on each side.
  for(const pan of [-1,-.5,0,.3,1]){
   const m=await measure({pan}),x=(pan+1)*Math.PI/4,peak=.5*Math.SQRT1_2;
   if(pan>-1)errors.push(toDb(m.r/peak)-toDb(Math.sin(x)));if(pan<1)errors.push(toDb(m.l/peak)-toDb(Math.cos(x)));
  }
  pad.layers=[tone('stereo',(i,ch)=>sine(ch?700:500,.5,rate)(i),1.2,2)];
  // Stereo sounds stay at unity in the center and fold the far side over.
  for(const pan of [0,.5]){
   const m=await measure({pan}),x=pan*Math.PI/2,peak=.5*Math.SQRT1_2;
   errors.push(toDb(m.l/peak)-toDb(Math.cos(x)),toDb(m.r/peak)-toDb(Math.hypot(1,Math.sin(x))));
  }
  const worst=Math.max(...errors.map(Math.abs));log('Phase 19 volume and pan worst error dB',worst);assert(worst<.1,'law '+errors);
 });
 await test('Phase 19 · Mute, Solo and 32 separate Play keys',async()=>{
  const c=blank();c.kit.pads.forEach((pad,i)=>pad.layers=[tone('n'+i,sine(200+40*i,.5,rate),.1)]);
  const keys=c.kit.pads.map(pad=>pad.key);
  assert(new Set(keys).size===32&&keys[0]===48&&keys[16]===64&&keys[31]===79,'default keys '+keys);
  const {voices}=await hits(c,keys.map((note,i)=>[note,i*.01]),.5);
  assert(voices.every((v,i)=>v.pad===i),'each key plays its own pad');
  const {host}=await hits(c,[],.1),inst=new instrumentRegistry.drumPads.class(host,c);
  const plays=()=>keys.map(note=>inst.trigger(note,1,0)).map((v,i)=>v?i:-1).filter(i=>i>=0).join();
  c.kit.pads[3].mute=true;const heard=plays();
  assert(!heard.split(',').includes('3')&&heard.split(',').length===31,'mute '+heard);
  c.kit.pads[7].solo=c.kit.pads[3].solo=true;assert(plays()==='7','solo and mute');
  c.kit.pads[3].mute=false;assert(plays()==='3,7','two solos');
  assert(inst.trigger(20,1,0)===null&&inst.trigger(80,1,0)===null,'unmapped keys are silent');
 });
 await test('Phase 19 · 64-voice limit and shared buffers',async()=>{
  const c=blank();c.kit.pads[0].layers=[tone('long',sine(200,.01,rate),1)];
  const decode=engine.ctx.decodeAudioData;let decodes=0;engine.ctx.decodeAudioData=function(...a){decodes++;return decode.apply(this,a);};
  try{
   const {voices,host}=await hits(c,Array.from({length:90},(_,i)=>[48,i*.001]),.3);
   assert(new Set(voices.map(v=>v.src?.buffer)).size===1&&decodes===0,'one decoded buffer');
   assert(voices.filter(v=>!v.cancelled).length===VOICES&&voices.slice(0,26).every(v=>v.cancelled),'oldest hits make room');
   assert(host,'host');
  }finally{engine.ctx.decodeAudioData=decode;}
 });
 await test('Phase 19 · velocity layers, Cycle and Random without repeat',async()=>{
  const c=blank(),pad=c.kit.pads[0];
  pad.layers=spreadLayers([0,1,2,3].map(i=>tone('v'+i,sine(300,.1,rate),.05)));
  const {host}=await hits(c,[],.1),inst=new instrumentRegistry.drumPads.class(host,c);
  const picked=(velocity,time=0)=>{const v=inst.trigger(48,velocity,time);return v?(v.children??[v]).map(x=>[0,1,2,3].find(i=>library.cache.get('v'+i).normal===x.src.buffer)):[];};
  for(let v=1;v<=100;v++){
   const got=picked(v/100),want=pad.layers.flatMap((l,i)=>v>=l.low&&v<=l.high?[i]:[]);
   assert(got.join()===want.join()&&want.length===1,'velocity '+v+' → '+got);
  }
  Object.assign(pad.layers[2],{low:0,high:100});assert(picked(.1).join()==='0,2','overlapping ranges play together');
  host.scheduling=true;
  const run=mode=>{pad.random=mode;inst.picks.clear();return Array.from({length:101},(_,i)=>{host.eventPlace=[i*4096,1,0,c.id,0,i%16];return picked(.5,i*.01)[0];});};
  assert(run('Cycle').every((x,i)=>x===i%4),'cycle');
  const free=run('Random'),clean=run('Random without repeat');
  const repeats=list=>list.filter((x,i)=>i&&x===list[i-1]).length;
  log('Phase 19 repeats in 100 hits, Random and Random without repeat',repeats(free),repeats(clean));
  assert(repeats(clean)===0&&new Set(clean).size===4&&repeats(free)>5,'repeats');
  assert(run('Random without repeat').join()===clean.join(),'the same events make the same choices');
  // Rescheduling the lookahead repeats the pick, it does not advance it.
  pad.random='Cycle';inst.picks.clear();
  const first=[picked(1,1),picked(1,2),picked(1,3)].flat(),again=[picked(1,2),picked(1,3)].flat();
  assert(first.join()==='0,1,2'&&again.join()==='1,2','reschedule '+first+' / '+again);
  host.scheduling=false;pad.random='Random without repeat';
  const live=Array.from({length:101},(_,i)=>picked(.5,5+i*.01)[0]);assert(repeats(live)===0,'live repeats');
 });
 await test('Phase 19 · Volume envelope follows the note, off plays the whole sound',async()=>{
  const c=blank(),pad=c.kit.pads[0];pad.volume=1;pad.layers=[tone('flat',sine(1000,.5,rate))];
  const play=async duration=>{
   const host=new AudioEngine(),ctx=host.ctx=new OfflineAudioContext(2,at(1),rate),bus=ctx.createGain();
   host.buses.set(c.id,{gain:bus,audible:true});bus.connect(ctx.destination);
   new instrumentRegistry.drumPads.class(host,c).trigger(48,1,0,duration);
   return (await ctx.startRendering()).getChannelData(0);
  };
  const level=(d,s)=>toDb(rmsOf(d,at(s),at(s+.02)));
  const whole=await play(.1);assert(Math.abs(level(whole,.9)-level(whole,.05))<.01,'a one-shot ignores the note length');
  Object.assign(pad,{envelope:true,attack:.05,decay:.1,sustain:.5,release:.1});
  const held=await play(.5),free=await play(undefined);
  assert(Math.abs(level(held,.3)-level(whole,.3)+6.02)<.1,'Sustain '+level(held,.3));
  assert(level(held,.02)<level(whole,.02)-3&&level(held,.65)<-100,'Attack and Release');
  assert(Math.abs(level(free,.9)-level(whole,.9)+6.02)<.1,'a hit with no length plays through');
 });
 await test('Phase 19 · Output sends a pad to its own insert, with channel volume, pan and automation',async()=>{
  await library.load('factory:1:thump');
  const c=makeChannel('drumPads'),pad=c.kit.pads[0];pad.output=5;c.volume=.5;c.pan=-.3;
  const p=song(c,[[48,0]]);
  p.master.slots.fill(null);p.mixer.forEach(s=>s.sends.fill(0));p.mixer[0].mute=true;
  await loadDocument(toDocument(p,'Pad output',[]));
  const alone=await renderAudio('song');assert(peakOf(alone.getChannelData(0))>.05,'Insert 5 is silent');
  change(()=>{Project.channels[0].kit.pads[0].output=null;engine.sync();});
  assert(peakOf((await renderAudio('song')).getChannelData(0))<1e-6,'a muted channel route should be silent');
  // The same sound through either strip must match, and follow automation.
  const lane=newAutomation(newId(),channelTarget(Project.channels[0],'volume'),1,0,16,.2);lane.points[1].value=.9;
  change(()=>{Project.mixer[0].mute=false;Project.playlist.clips.push(lane);engine.sync();});
  const routed=await renderAudio('song');
  change(()=>{Project.channels[0].kit.pads[0].output=5;engine.sync();});
  const sent=await renderAudio('song');
  let worst=0;for(let ch=0;ch<2;ch++){const a=routed.getChannelData(ch),b=sent.getChannelData(ch);for(let i=0;i<a.length;i++)worst=Math.max(worst,Math.abs(a[i]-b[i]));}
  log('Phase 19 own insert versus channel route, largest difference',worst);assert(worst<1e-6,'route '+worst);
 });
 await test('Phase 19 · live playback matches the export',async()=>{
  await loadSounds(padSamples(kits['Live hands']).map(l=>l.sampleId));
  const c=makeChannel('drumPads');c.kit=structuredClone(kits['Live hands']);
  for(const note of [48,49,50,56]){
   const a=await capture(c,false,note),live=await capture(c,true,note),delta=difference(a,live);
   log('Phase 19 live versus offline, key '+note,delta);assert(a.some(x=>Math.abs(x)>.02)&&delta<1e-4,'key '+note+' '+delta);
  }
 });
 await test('Phase 19 · save, reload and missing sounds',async()=>{
  const c=full(),p=song(c,groove);
  await loadDocument(toDocument(p,'Pads round trip',[]));
  // Browsers add parallel inputs in no fixed order, so the last float digit of
  // a full mix varies between any two renders. Each pad alone is bit exact.
  const each=async()=>{const parts=[];for(const pad of Project.channels[0].kit.pads.slice(0,16)){const r=await hits(Project.channels[0],[[pad.key,0,.9]],.5);parts.push(r.left,r.right);}return digest(...parts);};
  const first=await each(),mix=await renderAudio('song',.5),saved=JSON.parse(JSON.stringify(projectDocument()));
  assert(saved.version===9&&saved.samples.length===sampleRefs(Project).size&&saved.samples.every(s=>s.hash&&s.licence),'sample manifest');
  await loadDocument(createDemo());await loadDocument(saved);
  assert(JSON.stringify(Project.channels[0].kit)===JSON.stringify(c.kit),'kit changed');
  const second=await each(),again=await renderAudio('song',.5);let worst=0;
  for(let ch=0;ch<2;ch++)worst=Math.max(worst,difference(mix.getChannelData(ch),again.getChannelData(ch)));
  log('Phase 19 reload, pad render hashes and largest mix difference',first.slice(0,16),second.slice(0,16),worst);
  assert(first===second&&worst<1e-5,'render changed after reload '+worst);
  const lost=structuredClone(saved),layer=lost.project.channels[0].kit.pads[0].layers[0],ref=lost.samples.find(s=>s.id===layer.sampleId);
  for(const pad of lost.project.channels[0].kit.pads)for(const l of pad.layers)if(l.sampleId===ref.id)Object.assign(l,{sampleId:'gone',name:'My lost kick.wav'});
  Object.assign(ref,{id:'gone',name:'My lost kick.wav',hash:'0'.repeat(64),size:12345});
  const absent=await loadDocument(lost);assert(absent.join()==='My lost kick.wav','reported '+absent);$('dialog').close();
  assert($('row'+Project.channels[0].id).querySelector('.channel').title.includes('Missing'),'rack row');
  padEditor(Project.channels[0]);
  const button=$('padPanel').querySelector('.pad.missing'),side=$('padPanel').querySelector('.padSide');
  assert(button.textContent.includes('My lost kick.wav')&&side.querySelector('.warning').textContent.includes('My lost kick.wav'),'placeholder');
  assert(peakOf((await renderAudio('song',.5)).getChannelData(0))>.01,'other pads still play');
  assert(JSON.stringify(projectDocument().samples).includes('My lost kick.wav'),'reference kept');closePads();
 });
 function createDemo(){return toDocument(createProject(true),'Between',[]);}

 await test('Phase 19 · add Drum pads, starter beat, banks, gestures and undo',async()=>{
  await loadDocument(createDemo());
  $('add').click();const entry=$('content').querySelector('[data-plugin=drumPads]');
  assert(entry.dataset.group==='Essentials','picker group');entry.click();
  await until(()=>$('padPanel'));await nap(60);
  const c=Project.channels.at(-1),panel=$('padPanel'),q=s=>panel.querySelector(s),notes=()=>patternHere().notes[c.id];
  assert(c.pluginId==='drumPads'&&!notes().length&&!$('dialog').open,'adding wrote '+notes().length+' notes');
  q('.starterBeat').click();assert(notes().length>12&&q('.starterBeat').hidden,'starter beat '+notes().length);
  engine.play();await nap(500);
  const lit=()=>engine.voices.size>0&&[...engine.voices].some(v=>v.channel===c&&v.scheduled);assert(lit(),'the beat plays');engine.halt();await nap(40);
  // Default view stays within twelve controls. Pad 1 sits at the bottom left.
  const side=q('.padSide'),shown=[...side.querySelectorAll('input,select,button,[role=slider]')].filter(n=>!n.closest('details'));
  assert(shown.length===12,'controls '+shown.length);
  const boxes=[...panel.querySelectorAll('.pad')],first=boxes.find(b=>b.dataset.pad==='0').getBoundingClientRect(),last=boxes.find(b=>b.dataset.pad==='15').getBoundingClientRect();
  assert(boxes.length===16&&first.top>last.top&&first.left<last.left,'pad order');
  assert(boxes.every(b=>b.querySelector('canvas')&&b.title)&&[...panel.querySelectorAll('button,select,input')].every(n=>n.title||n.getAttribute('aria-label')||n.textContent),'tooltips');
  const pad=()=>c.kit.pads[0],control=k=>q('.padSide [data-param="'+k+'"] [role=slider]');
  await enter(control('pitch'),'-3 st');assert(pad().pitch===-3,'typed '+pad().pitch);
  const wheel=k=>{control(k).dispatchEvent(new WheelEvent('wheel',{deltaY:-100,bubbles:true,cancelable:true}));flushWheel();};
  wheel('cut');assert(pad().cut===1,'wheel '+pad().cut);control('cut').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));assert(pad().cut===0,'reset');
  travelHistory(false);travelHistory(false);travelHistory(false);assert(pad().pitch===0&&$('padPanel'),'undo keeps the panel');
  const select=q('[aria-label="Play key"]');select.value='72';select.onchange();
  assert(pad().key===72&&padNames(c).get(72)==='Kick'&&!padNames(c).has(48),'Play key');
  selectChannel(c);openRoll(c);assert(keyLabel(72)==='Kick'&&keyLabel(48)==='C4','piano roll names '+keyLabel(72)+' '+keyLabel(48));
  travelHistory(false);assert(keyLabel(48)==='Kick','undo restores the key name');
  // Right-click plays without selecting. Left-click plays and selects.
  const press=(i,button)=>{const b=panel.querySelector('.pad[data-pad="'+i+'"]');b.setPointerCapture=()=>{};
   b.dispatchEvent(new PointerEvent('pointerdown',{button,pointerId:1,bubbles:true,cancelable:true}));};
  const before=JSON.stringify(c);press(1,2);await calm(20);
  assert(q('.pad.selected').dataset.pad==='0'&&[...engine.voices].some(v=>v.pad===1),'right-click');
  press(2,0);await calm(20);assert(q('.pad.selected').dataset.pad==='2'&&[...engine.voices].some(v=>v.pad===2),'left-click');
  assert(JSON.stringify(c)===before,'playing a pad changed the project');
  q('.padBanks').lastChild.click();assert(q('.pad.selected').dataset.pad==='18'&&q('.padSide').textContent.includes('This pad is empty'),'Bank B empty state');
  closePads();assert(!$('padPanel'),'closed');
  // A pattern that already plays keeps its groove. The panel offers the beat.
  await addPads();const second=Project.channels.at(-1);
  assert(second!==c&&!patternHere().notes[second.id].length&&!$('padPanel').querySelector('.starterBeat').hidden,'no beat over a groove');
  $('padPanel').querySelector('.starterBeat').click();assert(patternHere().notes[second.id].length>12&&$('padPanel').querySelector('.starterBeat').hidden,'offered beat');
  closePads();
 });
 await test('Phase 19 · dropped sounds, layers, kits and recording',async()=>{
  await loadDocument(createDemo());await addPads();
  const c=Project.channels.at(-1),panel=$('padPanel'),pads=()=>c.kit.pads;
  const drop=async(index,part,data)=>{
   const node=panel.querySelector('.pad[data-pad="'+index+'"]'),r=node.getBoundingClientRect(),point={clientX:r.left+9,clientY:r.top+r.height*part,bubbles:true,cancelable:true};
   const transfer=new DataTransfer();data(transfer);
   node.dispatchEvent(new DragEvent('dragover',{...point,dataTransfer:transfer}));const label=node.dataset.drop;
   node.dispatchEvent(new DragEvent('drop',{...point,dataTransfer:transfer}));await nap(120);return label;
  };
  const sound=id=>t=>t.setData('application/x-clankerstudio-sample',id);
  const wired=pads()[2].key;
  assert(await drop(2,.2,sound('factory:1:crowd'))==='Replace','replace label');await until(()=>pads()[2].name==='Crowd');
  assert(pads()[2].layers.length===1&&pads()[2].key===wired&&pads()[2].cut===1&&pads()[2].pan===0,'replace keeps the wiring');
  assert(await drop(2,.8,sound('factory:1:hands'))==='Add layer','layer label');await until(()=>pads()[2].layers.length===2);
  assert(pads()[2].layers[0].high===50&&pads()[2].layers[1].low===51,'layers share the velocity range');
  // Two files dropped together become two layers, imported like any sound.
  const wav=async hz=>{const d=Float32Array.from({length:4800},(_,i)=>.4*Math.sin(2*Math.PI*hz*i/48000));
   return encodeWav({length:d.length,sampleRate:48000,numberOfChannels:2,getChannelData:()=>d},16);};
  const files=[new File([await wav(211)],'Pad one.wav',{type:'audio/wav'}),new File([await wav(317)],'Pad two.wav',{type:'audio/wav'})];
  panel.querySelector('.padBanks').lastChild.click();
  await drop(20,.5,t=>files.forEach(f=>t.items.add(f)));await until(()=>pads()[20].layers.length===2);
  assert(pads()[20].name==='Pad one'&&Project.samples.some(s=>s.name==='Pad two.wav'&&s.hash&&s.licence==='unknown'),'files and credits');
  const id=pads()[20].layers[0].sampleId;
  let kept=false;try{await library.remove(id);}catch{kept=true;}assert(kept&&library.item(id),'a used sound cannot be deleted');
  // Kits: arrows, sound choice and saving.
  const picker=panel.querySelector('.presetTools select');
  assert(picker.value===''&&instrumentRegistry.drumPads.presets.length>=8,'edited kit');
  await storePreset('drumPads','Phase 19 kit',c.kit);panel.querySelector('.presetTools').refresh();assert(picker.value==='user:Phase 19 kit','saved kit');
  picker.value='factory:3';picker.onchange();await until(()=>c.kit.pads[2].name==='Closed hat');
  assert(JSON.stringify(c.kit)===JSON.stringify(instrumentRegistry.drumPads.presets[3].values),'factory kit');
  picker.value='user:Phase 19 kit';picker.onchange();await until(()=>c.kit.pads[20].layers.length===2);
  assert(library.cache.has(id),'kit sound loaded');
  travelHistory(false);await until(()=>!c.kit.pads[20].layers.length);assert(panel.isConnected,'undo a kit');
  // A pad click while recording writes its key.
  const count=patternHere().notes[c.id].length;
  Project.record=true;engine.play();await nap(200);
  inputOn('pad0',48,.9,'pad');await nap(80);inputOff('pad0');engine.halt();Project.record=false;await calm(40);
  assert(patternHere().notes[c.id].length===count+1,'recorded pad');closePads();renderRack();
 });
 await test('Phase 19 · every factory kit has sound, headroom and a balanced beat',async()=>{
  await loadSounds(Object.values(kits).flatMap(kit=>padSamples(kit).map(l=>l.sampleId)));
  for(const [name,kit] of Object.entries(kits)){
   const c=makeChannel('drumPads');c.kit=structuredClone(kit);
   const loud=[];
   for(const [i,pad] of kit.pads.slice(0,16).entries()){const {left}=await hits(c,[[pad.key,0,.9]],2);loud.push(peakOf(left));assert(peakOf(left)>.02,name+' pad '+(i+1)+' silent');}
   const beat=(await hits(c,groove.map(([note,step,v=.9])=>[note,step*.125,v]),2.4)).left;
   log('Phase 19 kit '+name+', peak and RMS dB',toDb(peakOf(beat)),toDb(rmsOf(beat,0,at(2))));
   assert(peakOf(beat)<2.2&&Math.max(...loud)<1.05,name+' too loud '+Math.max(...loud));
  }
 });

 await test('Phase 19 · Custom shape pitch, alias level, phase and song data',async()=>{
  const n=600,source=[Float32Array.from({length:n},(_,i)=>{const w=2*Math.PI*i/n;return .1+.3*Math.sin(w)+.2*Math.cos(3*w)+.1*Math.sin(5*w+.4);})];
  const cycle=makeCycle('Test: one.wav',source),data=cycleSamples(cycle);
  assert(cycleName(cycle)==='Test  one.wav'&&data.length===CYCLE&&Math.abs(peakOf(data)-1)<1e-4,'normalized');
  log('Phase 19 custom shape stored characters and audio bytes',cycle.length,CYCLE*2);
  const {a,b}=cycleSpectrum(cycle),size=k=>Math.hypot(a[k],b[k]);
  assert(Math.abs(size(3)/size(1)-2/3)<1e-3&&Math.abs(size(5)/size(1)-1/3)<1e-3&&size(2)/size(1)<1e-3&&Math.abs(a[0])<1e-6,'harmonics');
  const steady={attack:.002,decay:.005,sustain:1,cutoff:20000};
  const c={...makeChannel('tripleOsc'),...steady,hq:'On',o1Shape:'Custom',o1Cycle:cycle},cents=[];
  const plain={...makeChannel('tripleOsc'),...steady,hq:'On',o1Shape:'Custom',o1Cycle:factoryCycles()[0]};
  for(const note of [45,64,81]){
   const d=await capture(c,false,note,40960,8),left=Float32Array.from({length:d.length/2},(_,i)=>d[2*i]);
   // The tone has its strongest partial at the note, so correlate over whole
   // windows and compare the phase advance with the expected frequency.
   const hz=440*2**((note-69)/12),phase=from=>{let x=0,y=0;const len=8192;for(let i=0;i<len;i++){const w=2*Math.PI*hz*i/rate,win=.5-.5*Math.cos(2*Math.PI*i/len);x+=left[from+i]*Math.cos(w)*win;y+=left[from+i]*Math.sin(w)*win;}return Math.atan2(y,x);};
   const span=16384,turn=2*Math.PI*hz*span/rate;let drift=phase(4096+span)-phase(4096)+turn;drift-=2*Math.PI*Math.round(drift/(2*Math.PI));
   cents.push(1200*Math.log2(1+drift/turn));
  }
  log('Phase 19 custom shape pitch error cents at 45, 64, 81',...cents);assert(cents.every(x=>Math.abs(x)<1),'pitch '+cents);
  const size2=8192,bin=1021,hz=rate*bin/size2,pitch=69+12*Math.log2(hz/440);
  for(const text of [factoryCycles().find(x=>cycleName(x)==='Pulse 25%'),factoryCycles().find(x=>cycleName(x)==='Soft saw'),
   makeCycle('Ramp',[Float32Array.from({length:600},(_,i)=>1-2*i/600)])]){
   const db=aliasLevel(await capture({...c,o1Cycle:text},false,pitch,2*size2,4),size2,bin);
   log('Phase 19 custom alias dBc',cycleName(text),hz,db);assert(db< -45,cycleName(text)+' '+db);
   if(rate===48000)assert(db<=-124.49393550335513+3,cycleName(text)+' above the Saw bound '+db);
  }
  // Half a turn of phase flips the odd harmonics and leaves the even ones.
  const straight=await capture(plain,false,57),turned=await capture({...plain,o1Phase:180},false,57);
  assert(difference(straight,turned)>.1,'phase');
  const live=await capture(plain,true,57),delta=difference(straight,live);
  log('Phase 19 custom live versus offline',delta);assert(delta<1e-4,'live '+delta);
  // The shape travels inside the song, with no library reference.
  const p=song({...makeChannel('tripleOsc'),o1Shape:'Custom',o1Cycle:cycle},[[60,0,.8,4]]);
  await loadDocument(toDocument(p,'Portable',[]));
  assert(projectDocument().samples.length===0&&projectDocument().project.channels[0].o1Cycle===cycle,'stored in the song');
 });
 await test('Phase 19 · Custom shape in the Triple Osc panel',async()=>{
  await loadDocument(createDemo());
  $('add').click();$('content').querySelector('[data-plugin=tripleOsc]').click();await nap(40);
  const c=Project.channels.at(-1),q=s=>$('content').querySelector(s),shapes=[...q('[data-param=o1Shape]').querySelectorAll('button')];
  assert(shapes.at(-1).title==='Custom'&&shapes.at(-2).title==='Noise'&&q('.cycleCell').hidden,'Custom comes after Noise');
  shapes.at(-1).click();
  const picker=q('.cycleCell select');
  assert(!q('.cycleCell').hidden&&cycleName(c.o1Cycle)==='Organ'&&picker.options.length>=9,'ten built-in shapes '+picker.options.length);
  picker.value='2';picker.onchange();assert(cycleName(c.o1Cycle)==='Vowel A','built-in shape');
  travelHistory(false);assert(cycleName(c.o1Cycle)==='Organ'&&$('dialog').open,'undo');
  picker.value='load';picker.onchange();
  const pick=$('content').querySelector('#samplePicker .pick');assert(pick,'sound list');pick.click();
  await until(()=>!['Organ',''].includes(cycleName(c.o1Cycle))&&$('dialog').classList.contains('oscEditor'));await nap(60);
  const shown=$('content').querySelector('.cycleCell select');
  assert(shown.value==='loaded'&&shown.selectedOptions[0].textContent.includes(cycleName(c.o1Cycle)),'loaded shape is named');
  assert(!Project.samples.length&&peakOf(cycleSamples(c.o1Cycle))>.99,'no library reference');
  $('dialog').close();await nap(40);
  $('add').click();$('content').querySelector('[data-plugin=synth]').click();await calm(40);
  assert(!$('content').textContent.includes('Custom shape'),'Advanced Synth has no Custom');$('dialog').close();
 });
 closePads();for(const id of added)library.cache.delete(id);
}
