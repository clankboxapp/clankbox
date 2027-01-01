import * as limits from '../core/limits.js';
import {testMode} from '../environment.js';
import {clamp,range,stepDraw,warp,warpEnd} from '../core/math.js';
import {drumKey} from '../core/midi-song.js';
import {midiBytes,midiNote,songTime,trackName} from '../core/midi-write.js';
import {loadCrusher,writePCM} from './worklets.js';
import {lookAll} from '../storage/open-plugins.js';
import {setPlace} from './place.js';
import {Project,byId,selectedPattern,stripById} from '../core/project.js';
import {AudioEngine,disposeGraph,engine} from './audio-engine.js';
import {capabilities,effectFor,instrumentFor} from '../core/registry.js';
import {hasMacros} from './shared.js';
import {stoppedParts} from './status.js';
import {notesOnly} from '../core/steps-or-notes.js';
import {readSteps,stepLength} from '../core/step-notes.js';
import {hitNote,playedIn} from '../core/arp.js';
import {scoreEvents,songLength,songScore,timeline} from '../core/clips.js';

// Export uses the same mixer, source buffers, tempo map and voice dispatcher as
// live playback. Only the clock changes. No live analyser or metronome capture.
// A message, because browsers can slow the timers of a hidden tab.
const yieldUI=()=>new Promise(resolve=>{
 const {port1,port2}=new MessageChannel();
 port1.onmessage=()=>{port1.close();resolve();};port2.postMessage(0);
});
function renderSeconds(scope){
 const [a,b]=Project.playlist.region;
 return (scope==='region'?b-a:scope==='song'?songLength():selectedPattern().length)*engine.stepSeconds;
}
function checkExport(job){
 if(job?.signal.aborted)throw new DOMException('Export cancelled','AbortError');
}
// A processor that stops leaves silence or dry sound behind. Its event can
// arrive just after the audio, so the last look waits a moment.
function checkParts(offline,lost){
 const parts=stoppedParts(offline);
 if(lost)parts.push('WAV writer');
 if(parts.length)throw Object.assign(new Error('These parts stopped while rendering: '+parts.join(', ')+'.'),{name:'PartStopped'});
}
// Chrome and Edge never free an offline context that loaded a worklet, nor
// anything it still holds: meters, voices, reverbs and wave tables, 30 to 60 MB
// a render. They do free it with its document. So each render gets a hidden
// frame, and leaving the page of that frame ends all of it.
async function offlineFrame(){
 const frame=document.createElement('iframe');frame.hidden=true;
 // Firefox replaces the first blank page, so wait for the lasting one.
 await new Promise(resolve=>{frame.onload=resolve;document.body.append(frame);});
 return frame;
}
// Seconds an effect of this song needs before it treats sound as it does live.
const settling=()=>Math.max(0,...[Project.master,...Project.mixer].flatMap(s=>s.slots.map(fx=>effectFor(fx)?.settles?.(fx.values)??0)));
// The time of an event, `lead` frames later and on the same sample as without.
// Exactly on a sample, rounding could start the sound there and its envelope one
// sample later, which clicks. So such an event comes a hair before its sample.
export const songClock=(lead,rate)=>time=>{
 if(!lead)return time;
 const sum=lead/rate+time,frame=Math.ceil(time*rate)+lead,before=frame-sum*rate,hair=2*limits.TIME_NUDGE*rate;
 return before>hair&&before<1-hair?sum:frame/rate-limits.TIME_NUDGE;
};
// The song without the time before it. The samples are not copied.
const withoutLead=(buffer,lead)=>lead?{length:buffer.length-lead,sampleRate:buffer.sampleRate,numberOfChannels:buffer.numberOfChannels,
 duration:(buffer.length-lead)/buffer.sampleRate,getChannelData:c=>buffer.getChannelData(c).subarray(lead)}:buffer;
// The tracks that this channel passes on its way to the master. Only they need their effects. A send that is off
// may be turned up by automation or a macro.
function tracksOf(only){
 const c=byId(only.channel),moves=Project.playlist.clips.some(x=>x.type==='automation')||hasMacros(),seen=new Set(),next=c?[c.route,...instrumentFor(c)?.outputs?.(c)??[]]:[Project.playlist.tracks[only.track].route];
 while(next.length){
  const id=next.pop();if(!id||seen.has(id))continue;
  seen.add(id);const strip=stripById(id);next.push(strip.output);
  if(id<=limits.LAST_INSERT)strip.sends.forEach((send,i)=>{if(send>0||moves)next.push(i+limits.FIRST_RETURN);});
 }
 return seen;
}
// Only one channel, or one track with audio clips, reaches the mixer. The file is what goes into the effects of the
// master, so that all files together are that. A second player with the whole song is only there for Compressors
// that listen to another track.
function leaveOnly(offline,only){
 const {ctx,mixer}=offline,master=mixer.strips[0];
 offline.aside=ctx.createGain();
 for(const [id,bus] of offline.buses)if(id!==only.channel)for(const {route} of [bus,...bus.outs.values()])for(const edge of route.edges)edge.gain.disconnect();
 master.output.disconnect(offline.analyser);master.fxIn.connect(offline.analyser);
 // Chrome puts a track to sleep that nothing plays into, and an automation that falls into that time is lost.
 const awake=ctx.createConstantSource();awake.offset.value=0;for(const strip of mixer.strips)awake.connect(strip.input);awake.start();
 if(![...mixer.keys].length)return null;
 const full=new AudioEngine();full.ctx=ctx;full.noise=offline.noise;full.lead=offline.lead;full.workletsReady=offline.workletsReady;full.frames=offline.frames;
 full.needed=new Set(mixer.strips.map(s=>s.id).filter(Boolean));
 full.connectGraph();full.analyser.disconnect();mixer.listenTo(full.mixer);return full;
}
async function renderAudio(scope,tail=0,progress=()=>{},job=null){
 const rate=testMode&&job?.rate?job.rate:engine.ctx.sampleRate,length=Math.round((renderSeconds(scope)+tail)*rate);
 if(!Number.isSafeInteger(length)||length<1||length*6>0xffffffff-36)
  throw new Error('This selection exceeds the WAV size limit. Choose a shorter loop region.');
 // Whole blocks, so that the song is scheduled in the same pieces with it and without.
 const piece=Math.floor(limits.RENDER_SECONDS*rate/limits.QUANTUM)*limits.QUANTUM,lead=Math.ceil(settling()*rate/piece)*piece;
 const offline=new AudioEngine();offline.lead=lead/rate;
 let timer,writer,run,paused,abort,frame,full=null,lost=false;
 const cancelled=new Promise(resolve=>{abort=()=>resolve('cancelled');});
 job?.signal.addEventListener('abort',abort,{once:true});
 try{
  progress(.01,'Preparing mixer');await yieldUI();checkExport(job);
  frame=await offlineFrame();checkExport(job);
  const ctx=offline.ctx=new frame.contentWindow.OfflineAudioContext(2,lead+length,rate);
  offline.noise=engine.noise;
  if(engine.workletsReady){
   await lookAll(Project);await loadCrusher(offline);checkExport(job);
   if(!offline.workletsReady)throw new Error('Offline audio processing is unavailable. Try reopening Clankbox on localhost.');
  }
  offline.frames=timeline(scope);offline.only=job?.only??null;if(offline.only)offline.needed=tracksOf(offline.only);offline.connectGraph();
  if(offline.only)full=leaveOnly(offline,offline.only);
  const players=full?[offline,full]:[offline];
  const score=offline.frames.clips?songScore(offline.frames):scoreEvents(offline.frames);
  const canPause=typeof ctx.suspend==='function'&&typeof ctx.resume==='function';
  // Every connected voice costs time from the start of its block, sounding or
  // not. So a block is short, and holds little more than what sounds in it.
  const block=testMode&&job?.block?Math.floor(job.block*rate/limits.QUANTUM)*limits.QUANTUM:piece;
  if(job&&!canPause&&offline.workletsReady&&length>block){
   writer=new AudioWorkletNode(ctx,'clankerstudio-pcm',{outputChannelCount:[2],channelCount:2,channelCountMode:'explicit',
    processorOptions:{bits:job.bits,frames:length}});
   writer.onprocessorerror=()=>{lost=true;};
   writer.port.onmessage=({data})=>{
    if(job.signal.aborted)return;
    job.parts.push(data);
    if(testMode&&job.rate)report(.17+.67*Math.min(1,job.parts.length*limits.PCM_FRAMES/length),'Rendering mix');
   };
   offline.analyser.disconnect();offline.analyser.connect(writer).connect(ctx.destination);
  }
  let index=0,last=performance.now(),stage='Scheduling events',fraction=.025;
  const report=(n,label)=>{fraction=Math.max(fraction,Math.min(n,.84));progress(fraction,label);};
  const rendered=()=>.17+.67*clamp((ctx.currentTime*rate-lead)/length,0,1);
  timer=setInterval(()=>report(run?rendered():fraction,stage),100);
  for(const p of players)p.scheduling=true;
  // From the sample where the full song has the first step of this range.
  const clock=songClock(lead,rate),{between}=offline,at=time=>clock(Math.max(0,time+between));
  for(const p of players)p.clock=phase=>at(phase*offline.stepSeconds);
  setPlace(offline,offline.clock(0),false);
  // Keep the same graph between windows. Compressor, convolution, feedback,
  // modulation and sustained voices must not reset at a chunk boundary.
  const total=lead+length;
  for(let first=0;first<length;first+=block){
   const end=Math.min(total,lead+first+block);
   stage='Scheduling events';
   if(!first){report(.025,stage);await yieldUI();checkExport(job);}
   while(index<score.length){
    const event=score[index],time=offline.clock(offline.due(event));
    // Allow for a suspend point rounded down to a render quantum.
    if(end<total&&time*rate>=end+limits.RENDER_MARGIN)break;
    for(const p of players){
     for(const v of p.voices)if(v.cancelled||v.end<=time||v.chokedAt+.016<=time)p.voices.delete(v);
     p.dispatch(event,event.pos,time);
    }
    index++;
    if(performance.now()-last>=12){
     if(!run)report(.025+.14*(canPause?Math.min(1,time*rate/end):index/score.length),stage);
     await yieldUI();checkExport(job);last=performance.now();
    }
   }
   if(!canPause&&end<total){
    await yieldUI();checkExport(job);continue;
   }
   stage='Rendering mix';report(rendered(),stage);checkExport(job);
   // suspend() must be armed before starting or resuming the offline clock.
   paused=end<total-limits.RENDER_MARGIN?ctx.suspend(end/rate):null;
   if(!run)run=ctx.startRendering();
   else await ctx.resume();
   const result=await Promise.race(paused?[run,paused,cancelled]:[run,cancelled]);
   checkExport(job);
   // Every export of the app has a job. The checks render hundreds of times without one.
   if(result&&(job||!testMode))await new Promise(resolve=>setTimeout(resolve,limits.FAULT_WAIT));
   checkExport(job);for(const p of players)checkParts(p,lost);
   if(result){
    report(.84,'Preparing PCM');return withoutLead(result,lead);
   }
   paused=null;
   await yieldUI();checkExport(job);
  }
  throw new Error('The offline audio device stopped unexpectedly.');
 }finally{
  clearInterval(timer);job?.signal.removeEventListener('abort',abort);
  offline.scheduling=false;
  if(writer){writer.port.onmessage=null;writer.port.close();writer.disconnect();}
  if(offline.mixer)disposeGraph(offline);
  if(full?.mixer)disposeGraph(full);
  // There is no stopRendering(). Release any pending suspension after
  // disconnecting the graph. The discarded promise cannot start a download.
  if(run){
   run.catch(()=>{});
   const resume=()=>{if(offline.ctx.state==='suspended')offline.ctx.resume().catch(()=>{});};
   if(paused)paused.then(resume,()=>{});else resume();
  }
  frame?.remove();
 }
}
// The render up to a moment after its last audible sample. All of it counts, so the pause
// between two echoes ends nothing. Without a sound after the song it is exactly the song.
function lastSound(buffer,seconds){
 const rate=buffer.sampleRate,song=Math.round(seconds*rate),sides=[0,1].map(c=>buffer.getChannelData(c));
 let last=buffer.length;
 while(last>song&&sides.every(s=>Math.abs(s[last-1])<limits.TAIL_SILENCE))last--;
 return last>song?Math.min(buffer.length,last+Math.round(limits.TAIL_MOMENT*rate)):song;
}
function untilSilent(buffer,seconds){
 const rate=buffer.sampleRate,sides=[0,1].map(c=>buffer.getChannelData(c)),length=lastSound(buffer,seconds);
 return {length,sampleRate:rate,numberOfChannels:2,duration:length/rate,getChannelData:c=>sides[c].subarray(0,length)};
}
function wavHeader(frames,rate,bits){
 const align=bits/4,count=frames*align,header=new DataView(new ArrayBuffer(44));
 const ascii=(at,s)=>{for(let i=0;i<s.length;i++)header.setUint8(at+i,s.charCodeAt(i));};
 const u32=(at,x)=>header.setUint32(at,x,true),u16=(at,x)=>header.setUint16(at,x,true);
 ascii(0,'RIFF');u32(4,count+36);ascii(8,'WAVE');ascii(12,'fmt ');u32(16,16);
 u16(20,1);u16(22,2);u32(24,rate);u32(28,rate*align);u16(32,align);u16(34,bits);
 ascii(36,'data');u32(40,count);return header.buffer;
}
async function encodeWav(buffer,bits,progress=()=>{},job=null){
 checkExport(job);
 if(![16,24].includes(bits)||buffer.numberOfChannels!==2)throw new Error('Expected stereo audio at 16 or 24 bits.');
 const bytes=bits/8,align=2*bytes,count=buffer.length*align,rate=buffer.sampleRate;
 if(!count||count>0xffffffff-36)throw new Error('Invalid WAV length.');
 const header=wavHeader(buffer.length,rate,bits);
 // Interleaved little-endian signed PCM. Keep the mix level, saturating
 // only values outside full scale. 24-bit samples occupy exactly 3 bytes.
 const parts=[header];
 // On engines without offline suspension, completed PCM chunks may already
 // be waiting here. Only consume a complete stream, otherwise encode the buffer.
 if(job&&bits===job.bits&&job.parts.reduce((n,x)=>n+x.byteLength,0)===count){
  for(const chunk of job.parts)parts.push(chunk);
 }else{
  if(job)job.parts.length=0;
  const channels=[buffer.getChannelData(0),buffer.getChannelData(1)],chunk=limits.PCM_FRAMES;
  let last=performance.now();
  for(let start=0;start<buffer.length;start+=chunk){
   const end=Math.min(buffer.length,start+chunk),data=new Uint8Array((end-start)*align);
   writePCM(data,0,channels,start,end,bits);parts.push(data);
   if(performance.now()-last>=12){
    progress(.84+.15*end/buffer.length,'Encoding '+bits+'-bit WAV');await yieldUI();checkExport(job);last=performance.now();
   }
  }
 }
 progress(.99,'Finishing WAV');await yieldUI();checkExport(job);
 return new Blob(parts,{type:'audio/wav'});
}
// The key a MIDI file gets for what a channel plays. Drums have one key each, toms one for each height. The
// key of a pad only picks the pad. `exact` is false where the file has no such pitch.
function midiKey(c,pitch){
 const {midiDrum}=capabilities(c),tuned=pitch+c.pitch+Project.master.pitch;
 if(midiDrum!==null){const height=tuned-limits.STEP_KEY,{key,exact}=drumKey(c.type,midiDrum,height);return {drum:true,key,exact};}
 const wanted=notesOnly(c)?pitch:tuned,key=clamp(Math.round(wanted),0,limits.MIDI_MAX);
 return {drum:false,key,exact:key===wanted};
}
const strength=velocity=>clamp(Math.round(velocity*limits.MIDI_MAX),1,limits.MIDI_MAX);
const DRUMS=9,PITCHED=range(16).filter(n=>n!==DRUMS);
// The selected pattern in one track, with 480 ticks to a quarter note. Muted parts are in it.
function patternMidi(){
 const pattern=selectedPattern(),frames=timeline('pattern');
 const clock=new AudioEngine();clock.frames=frames;
 const tick=x=>Math.round(clock.warp(x)*120),end=tick(pattern.length);
 const parts=new Map(),events=songTime(Project);
 // `step` marks a rack step. A held instrument plays it for a time of its own.
 function emit(c,pitch,start,span,velocity,step=false){
  if(!velocity)return;
  const {targets,midiDrum,pitched,sustains}=capabilities(c);
  if(targets){
   for(const id of c.targets){const t=byId(id);if(t&&capabilities(t).layerable)emit(t,pitch+c.pitch,start,span,velocity,step);}
   return;
  }
  if(!pitched&&midiDrum===null)return;
  if(step&&sustains===true)span=stepLength(start,pitch,pattern,{hold:key=>engine.instruments.get(c.id)?.stepHold(key)??null,
   stepSeconds:engine.stepSeconds,swing:Project.swing});
  const {drum,key}=midiKey(c,pitch);
  if(!drum&&!parts.has(c))parts.set(c,PITCHED[parts.size%PITCHED.length]);
  const a=Math.min(end-1,tick(start)),b=clamp(tick(Math.min(pattern.length,start+span)),a+1,end);
  events.push(...midiNote(drum?DRUMS:parts.get(c),key,a,b,strength(velocity)));
 }
 for(const c of Project.channels){
  const gate=capabilities(c).stepGate;
  for(const n of readSteps(pattern,c.id)){
   if(n.step.chance>0)emit(c,n.pitch,n.start,gate?c[gate]:1,n.velocity,true);
  }
  for(const hit of playedIn(pattern,c)){
   const {note,key}=hitNote({...hit,pattern,channel:c},hit.start);if(hit.start<pattern.length)emit(c,key,hit.start,hit.length,note.velocity);
  }
 }
 return new Blob([midiBytes([events],{type:0,division:480,end})],{type:'audio/midi'});
}
// What the Timeline plays, one track for each channel: the same events as playback, the same draws for steps with
// a chance, and nothing that is muted. `moved`, `tuned` and `merged` tell where the file has to differ.
function songMidi(name,scope='song'){
 const frames=timeline(scope),{swing}=Project,origin=frames.origin,length=frames.length,TICKS=limits.MIDI_TICKS/4;
 const time=pos=>warp(pos,length,swing,origin),tick=x=>Math.max(0,Math.round(x*TICKS));
 const tracks=new Map(Project.channels.filter(c=>engine.buses.get(c.id)?.audible).map(c=>[c,new Map()]));
 const tuned=new Set();let moved=0,merged=0;
 // `stop` is where a note ends, in straight steps. A Beat Grid step has none: `stop` is null.
 function emit(owner,c,pitch,velocity,pos,stop){
  const {targets,stepGate}=capabilities(c),start=time(pos);
  if(targets){
   for(const t of c.targets.map(byId))if(t&&capabilities(t).layerable&&!t.mute)emit(owner,t,pitch+c.pitch,velocity,pos,stop);
   return;
  }
  if(stop===null){
   const hold=engine.instruments.get(c.id)?.stepHold(pitch)??null;
   stop=hold===null?warpEnd(pos+(stepGate?c[stepGate]:1),length,swing,origin):start+hold/engine.stepSeconds;
  }
  const {drum,key,exact}=midiKey(c,pitch),at=tick(start),end=Math.max(at+1,tick(stop)),notes=tracks.get(owner),place=[drum,key,at].join('/'),there=notes.get(place);
  if(!exact){if(drum)tuned.add(c.name);else moved++;}
  if(there){merged++;there.end=Math.max(there.end,end);there.velocity=Math.max(there.velocity,strength(velocity));}
  else notes.set(place,{drum,key,at,end,velocity:strength(velocity)});
 }
 for(const event of songScore(frames)){
  const {pos,pattern,i,channel,clip,span}=event;
  if(!pattern)continue;
  if(event.note){
   const {note,key}=hitNote(event,origin+pos);
   if(note.velocity>0&&tracks.has(channel))emit(channel,channel,key,note.velocity,pos,warpEnd(pos+span,length,swing,origin));
   continue;
  }
  for(const c of tracks.keys()){
   const step=pattern.tracks[c.id][i];
   if(step.on&&step.velocity&&!(step.chance<1&&stepDraw(origin+pos,pattern,clip,c,i)>=step.chance))emit(c,c,limits.STEP_KEY+step.pitch,step.velocity,pos,null);
  }
 }
 const played=[...tracks].filter(([,notes])=>notes.size);let pitched=0;
 const written=played.map(([c,notes])=>{
  const all=[...notes.values()],channel=all.some(n=>!n.drum)?PITCHED[pitched++%PITCHED.length]:DRUMS;
  return [[0,trackName(c.name)],...all.flatMap(n=>midiNote(n.drum?DRUMS:channel,n.key,n.at,n.end,n.velocity))];
 });
 const file=midiBytes([[[0,trackName(name)],...songTime(Project)],...written],{type:1,division:limits.MIDI_TICKS,end:tick(length)});
 return {blob:new Blob([file],{type:'audio/midi'}),tracks:played.length,notes:played.reduce((n,[,notes])=>n+notes.size,0),moved,merged,tuned:[...tuned]};
}

export {checkExport,encodeWav,lastSound,patternMidi,renderAudio,renderSeconds,songMidi,untilSilent,wavHeader,yieldUI};
