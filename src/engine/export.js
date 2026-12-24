import * as limits from '../core/limits.js';
import {testMode} from '../environment.js';
import {clamp} from '../core/math.js';
import {loadCrusher,writePCM} from './worklets.js';
import {Project,byId,selectedPattern} from '../core/project.js';
import {AudioEngine,disposeGraph,engine} from './audio-engine.js';
import {capabilities,effectFor} from '../core/registry.js';
import {stoppedParts} from './status.js';
import {channelEvents} from '../core/steps-or-notes.js';
import {stepLength} from '../core/step-notes.js';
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
async function renderAudio(scope,tail=0,progress=()=>{},job=null){
 const rate=testMode&&job?.rate?job.rate:engine.ctx.sampleRate,length=Math.round((renderSeconds(scope)+tail)*rate);
 if(!Number.isSafeInteger(length)||length<1||length*6>0xffffffff-36)
  throw new Error('This selection exceeds the WAV size limit. Choose a shorter loop region.');
 // Whole blocks, so that the song is scheduled in the same pieces with it and without.
 const piece=Math.floor(limits.RENDER_SECONDS*rate/limits.QUANTUM)*limits.QUANTUM,lead=Math.ceil(settling()*rate/piece)*piece;
 const offline=new AudioEngine();offline.lead=lead/rate;
 let timer,writer,run,paused,abort,frame,lost=false;
 const cancelled=new Promise(resolve=>{abort=()=>resolve('cancelled');});
 job?.signal.addEventListener('abort',abort,{once:true});
 try{
  progress(.01,'Preparing mixer');await yieldUI();checkExport(job);
  frame=await offlineFrame();checkExport(job);
  const ctx=offline.ctx=new frame.contentWindow.OfflineAudioContext(2,lead+length,rate);
  offline.noise=engine.noise;
  if(engine.workletsReady){
   await loadCrusher(offline);checkExport(job);
   if(!offline.workletsReady)throw new Error('Offline audio processing is unavailable. Try reopening Clankbox on localhost.');
  }
  offline.frames=timeline(scope);offline.connectGraph();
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
  offline.scheduling=true;
  // From the sample where the full song has the first step of this range.
  const clock=songClock(lead,rate),{between}=offline,at=time=>clock(Math.max(0,time+between));
  offline.clock=phase=>at(phase*offline.stepSeconds);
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
    for(const v of offline.voices)if(v.cancelled||v.end<=time||v.chokedAt+.016<=time)offline.voices.delete(v);
    offline.dispatch(event,event.pos,time);index++;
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
   checkExport(job);checkParts(offline,lost);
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
function untilSilent(buffer,seconds){
 const rate=buffer.sampleRate,song=Math.round(seconds*rate),sides=[0,1].map(c=>buffer.getChannelData(c));
 let last=buffer.length;
 while(last>song&&sides.every(s=>Math.abs(s[last-1])<limits.TAIL_SILENCE))last--;
 const length=last>song?Math.min(buffer.length,last+Math.round(limits.TAIL_MOMENT*rate)):song;
 return {length,sampleRate:rate,numberOfChannels:2,duration:length/rate,getChannelData:c=>sides[c].subarray(0,length)};
}
async function encodeWav(buffer,bits,progress=()=>{},job=null){
 checkExport(job);
 if(![16,24].includes(bits)||buffer.numberOfChannels!==2)throw new Error('Expected stereo audio at 16 or 24 bits.');
 const bytes=bits/8,align=2*bytes,count=buffer.length*align,rate=buffer.sampleRate;
 if(!count||count>0xffffffff-36)throw new Error('Invalid WAV length.');
 const header=new DataView(new ArrayBuffer(44));
 const ascii=(at,s)=>{for(let i=0;i<s.length;i++)header.setUint8(at+i,s.charCodeAt(i));};
 const u32=(at,x)=>header.setUint32(at,x,true),u16=(at,x)=>header.setUint16(at,x,true);
 ascii(0,'RIFF');u32(4,count+36);ascii(8,'WAVE');ascii(12,'fmt ');u32(16,16);
 u16(20,1);u16(22,2);u32(24,rate);u32(28,rate*align);u16(32,align);u16(34,bits);
 ascii(36,'data');u32(40,count);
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
// Standard MIDI file, format 0. Quarter notes use 480 ticks. The drum kit
// maps to General MIDI percussion on channel 10, with separate pitched parts.
function patternMidi(){
 const pattern=selectedPattern(),frames=timeline('pattern');
 const clock=new AudioEngine();clock.frames=frames;
 const tick=x=>Math.round(clock.warp(x)*120),end=tick(pattern.length);
 const parts=new Map(),events=[],track=[];
 const channels=[0,1,2,3,4,5,6,7,8,10,11,12,13,14,15];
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
  if(midiDrum===null&&!parts.has(c))parts.set(c,channels[parts.size%channels.length]);
  const part=midiDrum!==null?9:parts.get(c),note=midiDrum??clamp(Math.round(pitch+c.pitch+Project.master.pitch),0,limits.MIDI_MAX);
  const a=Math.min(end-1,tick(start)),b=clamp(tick(Math.min(pattern.length,start+span)),a+1,end);
  events.push([a,0x90|part,note,clamp(Math.round(velocity*limits.MIDI_MAX),1,limits.MIDI_MAX)],[b,0x80|part,note,0]);
 }
 for(const c of Project.channels){
  const gate=capabilities(c).stepGate;
  for(const n of channelEvents(pattern,c.id)){
   if(!n.step)emit(c,n.key,n.start,n.length,n.velocity);
   else if(n.step.chance>0)emit(c,n.pitch,n.start,gate?c[gate]:1,n.velocity,true);
  }
 }
 const tempo=Math.round(60000000/Project.tempo);
 track.push(0,255,81,3,tempo>>16,tempo>>8,tempo,0,255,88,4,Project.numerator,Math.log2(Project.denominator),24,8);
 let previous=0;
 function delta(at){
  let n=at-previous;previous=at;
  const bytes=[n&127];while((n>>>=7)>0)bytes.unshift(128|(n&127));
  track.push(...bytes);
 }
 events.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 for(const [at,status,note,velocity] of events){delta(at);track.push(status,note,velocity);}
 delta(end);track.push(255,47,0);
 const n=track.length;
 const header=[77,84,104,100,0,0,0,6,0,0,0,1,1,224,77,84,114,107,n>>>24,n>>>16,n>>>8,n];
 return new Blob([new Uint8Array(header),new Uint8Array(track)],{type:'audio/midi'});
}

export {checkExport,encodeWav,patternMidi,renderAudio,renderSeconds,untilSilent,yieldUI};
