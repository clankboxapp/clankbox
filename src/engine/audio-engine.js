import * as limits from '../core/limits.js';
import {count} from '../startup.js';
import {smooth,transitions} from './effects.js';
import {clamp,frameAt,hashOf,stepDraw,unwarp,warp,warpEnd} from '../core/math.js';
import {Project,barSize,beatSize,byId,makeChannel,performanceSettings} from '../core/project.js';
import {AudioRoute,MixerEngine} from './mixer.js';
import {busPaths,hasMacros} from './shared.js';
import {library} from '../storage/library.js';
import {Voice,notePan,tagEvent} from './voices.js';
import {instrumentFor,synthBank,synthKinds} from '../core/registry.js';
import {kitSound} from '../core/kits.js';
import {hitNote} from '../core/arp.js';
import {Drum,SilentInstrument,Synth} from './instruments.js';
import {AutomationPlayback} from './automation-playback.js';
import {clipRate,clipVersion,roundNow,scoreEvents,setRound,songScore,timeline} from '../core/clips.js';
import {loadCrusher} from './worklets.js';
import {leavePlace,setPlace} from './place.js';
import {boundInstrument} from '../plugins.js';

// Host callbacks are connected before any graph or database is opened.
let report,audioStatus,showWake,paintTransport,finishRecordings,releaseInputs,stopPreview;
function connectAudioEngine(host){
 ({report,audioStatus,showWake,paintTransport,finishRecordings,releaseInputs,stopPreview}=host);
}
function closeBus(bus){
 for(const {gain,pan,route} of busPaths(bus)){route?.dispose();gain.disconnect();pan.disconnect();}
}
// Only clock ticks cross the worker boundary. Web Audio timestamps remain on
// the device clock. A late tick widens the window and it then decays gradually.
let maxSchedulerLate=0,lateMoments=0;
// What the Browser plays to show a kit or a sound: [drum, step], and [key, step, length].
const PREVIEW_STEP=.125,KIT_BEAT=[['kick',0],['closed',2],['snare',4],['closed',6],['kick',7],['kick',8],['open',10],['snare',12]],
 TUNES={Bass:[[41,0,1.6],[41,3,.8],[48,4,1.6],[44,6,3]],Chords:[[60,0,5],[63,0,5],[67,0,5]],Lead:[[65,0,1.6],[68,2,1.6],[72,4,4]]};
const tickSource="setInterval(()=>postMessage(performance.timeOrigin+performance.now()),"+limits.TICK_MS+")";
class AudioEngine{
 constructor(){
  this.voices=new Set();this.buses=new Map();this.instruments=new Map();this.retiring=new Map();
  this.automation=new AutomationPlayback(this,transitions);
  this.monitored=new WeakMap();
  this.scheduling=false;this.eventPlace=[];this.state='stopped';this.position=0;this.frames=timeline();this.lookahead=this.leastAhead=limits.LOOKAHEAD_MIN;this.latencyHint='interactive';this.lead=0;this.scoreBuilds=0;this.scoreTurn=0;
 }
 async unlock(){
  if(!this.ctx){
   const ctx=this.ctx=new AudioContext({latencyHint:this.latencyHint});
   this.noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
   // Keep the same noise table after reopening a project or rendering offline.
   const data=this.noise.getChannelData(0);
   let seed=0x51554c53;
   for(let i=0;i<data.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    data[i]=seed/2147483648-1;
   }
   if(ctx.state!=='running')ctx.resume().catch(()=>{});
   const started=performance.now();
   await loadCrusher(this);
   count('Worklets loading',performance.now()-started);
   this.connectGraph();
   ctx.onstatechange=()=>{audioStatus();if(!['running','closed'].includes(ctx.state))showWake('Audio paused by the browser. Click to resume.');};
  }
  if(this.ctx.state!=='running'){
   let timeout;
   try{
    await Promise.race([this.ctx.resume(),new Promise((_,reject)=>{
     timeout=setTimeout(()=>reject(new Error('Click to retry audio activation.')),4000);
    })]);
   }finally{clearTimeout(timeout);}
  }
  if(this.ctx.state!=='running')throw new Error('Audio is suspended. Allow sound for this page and try again.');
  audioStatus();
 }
 connectGraph(){
   const ctx=this.ctx;
   this.mixer=new MixerEngine(this);
   this.master=this.mixer.strips[0].input;
   this.preMeters=this.stereoMeters(this.mixer.strips[0].fxIn);
   this.analyser=ctx.createAnalyser();
   this.analyser.fftSize=limits.FFT_SIZE;
   this.analyser.smoothingTimeConstant=.75;
   this.mixer.strips[0].output.connect(this.analyser).connect(ctx.destination);
   this.meters=this.mixer.strips[0].meters;
   this.inserts=this.mixer.strips.slice(0,limits.FIRST_RETURN).map(strip=>strip.input);
   this.preview=ctx.createGain();this.preview.gain.value=Project.preview;this.preview.connect(this.master);
   this.click=ctx.createGain();this.click.gain.value=Project.metroVolume;this.click.connect(this.master);
   this.sync();
 }
 stereoMeters(source){
  if(this.needed)return [];
  const split=this.ctx.createChannelSplitter(2);
  source.connect(split);
  return [0,1].map(i=>{
   const analyser=this.ctx.createAnalyser();
   analyser.fftSize=limits.FFT_SIZE;split.connect(analyser,i);return analyser;
  });
 }
 releaseUnusedBuses(){
  for(const [id,b] of this.retiring){
   if([...this.voices].some(v=>(v.owner??v.channel.id)===id))continue;
   closeBus(b);this.retiring.delete(id);
  }
 }
 sync(){
  if(!this.ctx)return;
  const ctx=this.ctx,now=ctx.currentTime;
  for(const [id,b] of this.buses){
   if(byId(id))continue;
   for(const v of this.voices)if(v.channel.id===id||v.owner===id)v.stop(now);
   // Let stop ramps finish before disconnecting a deleted channel.
   const retiring=this.retiring.get(id);
   if(retiring)closeBus(retiring);
   this.retiring.set(id,b);this.buses.delete(id);this.instruments.get(id)?.leave?.();this.instruments.delete(id);
  }
  this.releaseUnusedBuses();
  const solo=Project.channels.some(c=>c.solo&&instrumentFor(c));
  const path=(c,def)=>{
   const gain=ctx.createGain(),pan=ctx.createStereoPanner();
   gain.gain.value=!def||c.mute||(solo&&!c.solo)?0:c.volume;
   pan.pan.value=c.pan;
   gain.connect(pan);
   return {gain,pan,fresh:true};
  };
  const createBus=(c,def,route)=>{
   const bus=path(c,def),wide=bus.wide=path(c,def);
   bus.gain.wide=wide.gain;bus.route=new AudioRoute(this.mixer,bus.pan,wide.pan);bus.route.set(route);return bus;
  };
  for(const c of Project.channels){
   const def=boundInstrument(c);
   if(!this.buses.has(c.id)){
    this.buses.set(c.id,{...createBus(c,def,c.route),outs:new Map()});
    const Type=def?.class??SilentInstrument;
    this.instruments.set(c.id,new Type(this,c));
   }
   const b=this.buses.get(c.id);
   b.route.set(c.route);
   this.instruments.get(c.id).channel=c;
   b.audible=!!def&&!c.mute&&(!solo||c.solo);
   for(const id of def?.outputs?.(c)??[])if(!b.outs.has(id))b.outs.set(id,createBus(c,def,id));
   for(const path of busPaths(b)){
    // A new bus already stands where it belongs. Firefox would let it glide in from full.
    if(path.fresh){path.fresh=false;continue;}
    smooth(path.gain.gain,b.audible?c.volume:0,now);smooth(path.pan.pan,c.pan,now);
   }
  }
  this.mixer.sync();
  smooth(this.preview.gain,Project.preview,now);
  smooth(this.click.gain,Project.metroVolume,now);
 }
 // Channel volume, pan and mute also apply to pads with their own insert.
 padBus(c,output){
  const b=this.buses.get(c.id);
  return (output===null||output===c.route?b:b.outs?.get(output)??b).gain;
 }
 limit(time){
  const active=[...this.voices].filter(v=>!v.cancelled&&v.end>time);
  if(active.length>=limits.VOICES)active[0].stop(time);
 }
 previewDrum(type){
  const c=makeChannel(type);c.id=-1;
  new Drum(this,c).trigger(60,1,this.soon(),c.decay);
 }
 // One preview at a time, or the end of the last one lies over the next.
 previews=[];
 stopPreviews(){for(const v of this.previews)if(!v.cancelled&&v.sources.length)v.stop(this.ctx.currentTime);this.previews=[];}
 previewKit(name){
  this.stopPreviews();const now=this.soon(),own=type=>Object.assign(makeChannel(type),{id:-1},kitSound(name,type));
  const drums={kick:own('kick'),snare:own('snare'),closed:own('closed'),open:own('open')};
  for(const [type,at] of KIT_BEAT)this.previews.push(new Drum(this,drums[type]).trigger(60,.9,now+at*PREVIEW_STEP,drums[type].decay));
 }
 previewSynth(name){
  this.stopPreviews();const c=Object.assign(makeChannel('synth'),{id:-1,synth:synthBank[name]}),now=this.soon(),voice=new Synth(this,c);
  const kind=Object.keys(synthKinds).find(k=>synthKinds[k].includes(name));
  for(const [key,at,length] of TUNES[kind])this.previews.push(voice.trigger(key,c.volume,now+at*PREVIEW_STEP,length*PREVIEW_STEP));
 }
 hit(c,velocity=1,pitch=0){
  if(!this.buses.get(c.id).audible)return;
  return this.instruments.get(c.id).trigger(60+pitch,velocity,this.soon());
 }
 tickClick(time,accent){
  this.limit(time);
  const v=new Voice(this,{id:0},time,.053,this.click,1,0);
  v.tone(accent?1510:990,1000,0,.053,accent?.59:.41);
 }
 // A sound that starts between two samples is blended from both and loses treble.
 // So it starts on one. Exactly on it, rounding could start its envelope one
 // sample later, which clicks. So it comes a hair before.
 whole(time){return Math.max(0,frameAt(time,this.ctx.sampleRate)/this.ctx.sampleRate-limits.TIME_NUDGE);}
 // For keys and clicks. The clock moves in audio blocks. At the start of one, a
 // sound whose pitch moves needs no delay, see `onBlock`, and keeps all of its lead.
 soon(){const {currentTime,sampleRate}=this.ctx,block=limits.QUANTUM/sampleRate;return this.whole(currentTime+Math.ceil(.004/block)*block);}
 get playing(){return this.state==='playing';}
 get loops(){return !!roundNow()||Project.loop;}
 get stepSeconds(){return limits.STEP_TIME/Project.tempo;}
 warp(step){return warp(step,this.frames.length,Project.swing,this.frames.origin);}
 unwarp(step){return unwarp(step,this.frames.length,Project.swing,this.frames.origin);}
 // The time of a place in straight steps. An export has its own. Whatever is planned
 // for one place has to ask here: two ways to work it out differ by rounding.
 clock(phase){return this.anchor+phase*this.stepSeconds;}
 // When an event sounds, in straight steps from the start of the frames.
 due(event,pos=event.pos){return this.warp(pos)-(event.early||0);}
 // A loop region may start inside a swung pair, and its first step comes late.
 // How long that is from the start of a pass, and what is left of it at a phase.
 waitAt(position){return position%this.frames.length?0:this.warp(position)-position;}
 waitLeft(phase){const left=this.warp(this.unwarp(phase))-phase;return left>1e-9?left:0;}
 // A loop region may start between two samples of the song. Counted from there,
 // its hits fall on the samples that they have in the full song.
 get between(){
  const start=(this.frames.origin||0)*this.stepSeconds,{sampleRate}=this.ctx;
  return start-Math.round(start*sampleRate)/sampleRate;
 }
 // Straight steps since the start.
 phaseAt(time){return Math.max(this.startPhase,(time-this.anchor)/this.stepSeconds);}
 at(time){
  if(!this.playing)return this.position;
  return this.unwarp(this.phaseAt(time));
 }
 // Where the song was at a moment that has been heard. Sound is on its way for a while, over Bluetooth for long, and the
 // song may have changed since. So this goes back before the last change, as far as the beat ran on without a gap.
 heardAt(time){
  if(!this.playing)return this.position;
  return this.unwarp(Math.max(this.heardFrom,(time-this.anchor)/this.stepSeconds));
 }
 frame(step){
  if(!this.frames.length||(!this.loops&&step>=this.frames.length))return null;
  return this.frames[Math.floor(step)%this.frames.length];
 }
 startTicker(){
  this.stopTicker();
  this.lookahead=this.leastAhead;this.lastTick=performance.now();
  const tick=sent=>{
   if(!this.playing)return;
   const now=performance.now(),late=Math.max(0,now-this.lastTick-limits.TICK_MS,sent?performance.timeOrigin+now-sent:0);
   this.lastTick=now;maxSchedulerLate=Math.max(maxSchedulerLate,late);if(late>limits.LOOKAHEAD_MIN*1000)lateMoments++;
   this.lookahead=clamp(Math.max(this.lookahead*.97,limits.LOOKAHEAD_MIN+late*.0015),this.leastAhead,limits.LOOKAHEAD_MAX);
   if(this.pendingFrame){
    if(now-this.pendingAt>30)this.flushChanges();
    return;
   }
   this.schedule();
  };
  const fallback=()=>{
   this.stopTicker();
   if(this.playing)this.timer=setInterval(tick,limits.TICK_MS);
  };
  try{
   this.tickUrl=URL.createObjectURL(new Blob([tickSource],{type:'text/javascript'}));
   this.worker=new Worker(this.tickUrl);
   this.worker.onmessage=e=>tick(e.data);
   this.worker.onerror=e=>{e.preventDefault();fallback();};
  }catch{fallback();}
 }
 stopTicker(){
  clearInterval(this.timer);this.timer=null;
  if(this.worker){this.worker.terminate();this.worker=null;}
  if(this.tickUrl){URL.revokeObjectURL(this.tickUrl);this.tickUrl=null;}
 }
 invalidateScore(){this.scoreDirty=true;this.scoreTurn++;}
 refreshFrames(){
  const key=[Project.mode,Project.pattern,Project.mode==='song'&&Project.loop&&Project.playlist.useRegion].join('/');
  if(this.scoreDirty||key!==this.frameKey){
   this.frames=timeline();this.frameKey=key;this.scoreDirty=false;
  }
 }
 flushChanges(){
  if(this.pendingFrame)cancelAnimationFrame(this.pendingFrame);
  this.pendingFrame=null;
  if(this.playing)this.change(()=>{},false,true);
 }
 cacheScore(){
  if(this.eventFrames!==this.frames){
   this.events=this.frames.clips?songScore(this.frames):scoreEvents(this.frames);
   this.eventFrames=this.frames;this.scoreBuilds++;
  }
 }
 verifyScore(){
  // Exercise the same cache that Play uses. Never invalidate it to run a check.
  if(!this.playing){this.refreshFrames();this.cacheScore();}
  const frames=timeline();
  const fresh=frames.clips?songScore(frames):scoreEvents(frames);
  // Notes, patterns and channels must reference the actual editable objects.
  // The timeline clones and joins clips, so compare those by value.
  const same=(a,b)=>a&&Object.keys(a).length===Object.keys(b).length&&
   Object.keys(b).every(k=>a[k]===b[k]||((k==='clip'||k==='audio'||k==='automation'||k==='among')&&JSON.stringify(a[k])===JSON.stringify(b[k])));
  const mismatch=frames.origin!==this.frames.origin||frames.length!==this.frames.length||
   fresh.length!==this.events.length||frames.some((f,i)=>!same(this.frames[i],f))||
   fresh.some((event,i)=>!same(this.events[i],event));
  if(mismatch)throw new Error('Score cache differs from a fresh timeline.');
 }
 begin(position,time,wait=this.waitAt(position)){
  this.startPhase=this.heardFrom=this.warp(position)-wait;
  // On a sample too, so every hit falls on the same one as in an export.
  const {sampleRate}=this.ctx;this.anchor=frameAt(time-this.startPhase*this.stepSeconds,sampleRate)/sampleRate+this.between;
  this.cacheScore();
  // The sample of the first event can be a little before `time`. What is set here comes before it.
  this.automation.chase(position,Math.min(time,this.clock(this.startPhase))-limits.FADE_GAP,false,wait);
  this.seekEvent(position,wait);
  this.resumeClips(position,time,wait);
  this.nextClick=this.firstClick(this.startPhase);setPlace(this,this.clock(this.startPhase));
  this.state='playing';
  this.schedule();
 }
 seekEvent(position,wait=0){
  this.cycle=Math.floor(position/this.frames.length)*this.frames.length;
  let lo=0,hi=this.events.length;
  while(lo<hi){
   const mid=(lo+hi)>>1;
   if(this.events[mid].pos<position-this.cycle-1e-7)lo=mid+1;
   else hi=mid;
  }
  while(this.events[lo]?.early>wait+1e-7)lo++;
  this.eventIndex=lo;this.advanceEvent();
 }
 advanceEvent(){
  if(this.eventIndex>=this.events.length){this.eventIndex=0;this.cycle+=this.frames.length;}
  this.next=this.cycle+this.events[this.eventIndex].pos;
 }
 firstClick(phase){
  const len=this.frames.length;
  const cycle=Math.floor(phase/len);
  return cycle*len+Math.min(len,Math.ceil((phase%len-1e-7)/beatSize())*beatSize());
 }
 // `counting` asks for a bar to count in, also when no notes are recorded.
 play(counting=false){
  if(this.playing)return;
  this.monitored=new WeakMap();
  this.refreshFrames();
  const start=this.ctx.currentTime+.032;
  this.runStart=start;
  const count=counting||Project.record&&!roundNow()&&performanceSettings.countIn&&this.state!=='paused'?Project.numerator:0;
  this.countRemaining=count;this.countTime=start;
  this.countEnd=count?start+count*beatSize()*this.stepSeconds:0;
  this.begin(this.position%this.frames.length,this.countEnd||start);
  if(this.playing)this.startTicker();
  paintTransport();
 }
 silence(time){
  this.mixer?.releaseDucks(time);
  for(const v of this.voices)v.stop(time);
 }
 // One clip round and round (see clips.js). Called again while it plays, it goes on at the same place with what is new.
 playRound(round){
  if(this.playing&&roundNow()){this.change(()=>{setRound({...roundNow(),...round});this.invalidateScore();},false,true);return;}
  if(this.playing)this.halt();
  setRound({...round,back:this.position});this.invalidateScore();this.position=0;this.play();
 }
 halt(paused=false,natural=false){
  if(paused&&!this.playing)return;
  // What went round is over with it, also after a pause: its places are not those of the song.
  const round=roundNow();if(round)paused=false;
  this.stopTicker();
  if(this.pendingFrame)cancelAnimationFrame(this.pendingFrame);
  this.pendingFrame=null;
  const time=this.ctx?.currentTime||0;
  if(this.playing)finishRecordings(time);
  this.countRemaining=0;this.countEnd=0;
  this.position=paused?this.at(time)%this.frames.length:round?.back??0;
  this.state=paused?'paused':'stopped';
  this.automation.reset(time);
  if(!natural){leavePlace(this,time);releaseInputs();stopPreview();this.silence(time);}
  if(round){setRound(null);this.invalidateScore();}
  paintTransport();round?.ended?.();
 }
 // Rebuild only the unsounded lookahead. Keeping an absolute clock across
 // ordinary ticks avoids accumulating callback jitter over a long session.
 // `to` turns the place that plays into the one to go on from. The beat goes on without a gap.
 change(edit,restart=false,immediate=false,to=null){
  // Apply the gesture now, then reschedule once for the whole animation frame.
  // Transport changes need the previous clock and are always handled inline.
  if(this.playing&&!restart&&!immediate){
   edit();
   if(!this.pendingFrame){
    this.pendingAt=performance.now();
    this.pendingFrame=requestAnimationFrame(()=>this.flushChanges());
   }
   return;
  }
  if(this.pendingFrame){cancelAnimationFrame(this.pendingFrame);this.pendingFrame=null;}
  if(restart)this.invalidateScore();
  const playing=this.playing,time=(this.ctx?.currentTime||0)+.006;
  if(playing&&restart){
   finishRecordings(time);this.monitored=new WeakMap();
   for(const v of this.voices)if(v.scheduled)v.stop(this.ctx.currentTime);
  }
  const phase=this.at(time),goal=to?.(phase),wait=playing?this.waitLeft(this.phaseAt(time)):0;
  const ending=playing&&!this.loops&&phase>=this.frames.length;
  let pendingStart=playing?Math.max(time,this.anchor+this.startPhase*this.stepSeconds):time;
  const countBeats=(pendingStart-time)/(beatSize()*this.stepSeconds);
  if(playing){
   this.mixer.releaseDucks(time);
   for(const v of this.voices){
    // A sound clip belongs to the Timeline, which is left here.
    if(v.scheduled&&v.start>=time||to&&v.clipId!==undefined)v.stop(time);
    else v.undoFutureChoke(time);
   }
  }
  edit();
  if(this.mixer&&this.mixer.tempo!==Project.tempo)this.mixer.sync();
  if(countBeats>0&&playing&&this.countEnd>time){
   pendingStart=time+countBeats*beatSize()*this.stepSeconds;
   this.countRemaining=Math.floor(countBeats+1e-6);
   this.countTime=pendingStart-this.countRemaining*beatSize()*this.stepSeconds;
   this.countEnd=pendingStart;
  }
  this.refreshFrames();
  if(ending&&!restart&&!this.loops){
   this.halt(false,true);return;
  }
  this.position=restart?0:to?goal:playing&&this.loops?phase:phase%this.frames.length;
  const {heardFrom}=this;
  if(playing){
   this.begin(this.position,pendingStart,restart?undefined:Math.min(wait,this.waitAt(this.position)));
   if(!restart&&!to)this.heardFrom=Math.min(heardFrom,this.startPhase);
  }
  else if(this.state==='paused'&&(this.automation.active||this.frames.clips?.some(c=>c.type==='automation'))){
   this.cacheScore();this.automation.chase(this.position,this.ctx.currentTime,true);
  }else if(this.automation.active||hasMacros())this.automation.reset(this.ctx.currentTime,true);
 }
 playAudio(event,time,elapsed=0){
  const clip=event.audio,buffer=clip.sound??library.cache.get(clip.sampleId)?.normal;
  if(!buffer)return;
  // Joined in the middle, the clip goes on with the sample it would be at. Its
  // offset is a whole sample of the sound, for the same reason as its start.
  const began=this.whole(time-elapsed);time=this.whole(time);elapsed=Math.max(0,time-began);
  const rate=clipRate(clip),offset=frameAt(event.offset+elapsed*rate,buffer.sampleRate)/buffer.sampleRate;
  const duration=Math.min((buffer.duration-offset)/rate,event.duration-elapsed);
  if(duration<=0)return;
  this.limit(time);
  const track=Project.playlist.tracks[clip.track];
  const v=new Voice(this,{id:-2},time,duration,this.only&&this.only.track!==clip.track?this.aside:this.inserts[track.route],1,0);
  v.clipId=clip.id;v.clipVersion=clipVersion(clip);
  const source=this.ctx.createBufferSource();source.buffer=buffer;source.playbackRate.value=rate;
  source.connect(v.sum);v.track(source);
  const ramp=Math.min(.003,duration/4);
  v.amp.gain.setValueAtTime(0,time);
  v.amp.gain.linearRampToValueAtTime(1,time+ramp);
  v.amp.gain.setValueAtTime(1,time+duration-ramp);
  v.amp.gain.linearRampToValueAtTime(0,time+duration);
  source.start(time,offset);source.stop(time+duration);
 }
 resumeClips(position,time,wait=0){
  if(!this.frames.clips)return;
  const phase=this.warp(position%this.frames.length)-wait;
  const ids=new Map(this.frames.clips.map(c=>[c.id,clipVersion(c)]));
  for(const v of this.voices){
   if(v.clipId&&v.clipVersion!==ids.get(v.clipId))v.stop(this.ctx.currentTime);
  }
  this.scheduling=true;
  try{
   for(const event of this.events){
    if(!event.audio)continue;
    const elapsed=(phase-this.due(event))*this.stepSeconds;
    if(elapsed<=1e-7||elapsed>=event.duration)continue;
    if([...this.voices].some(v=>v.clipId===event.audio.id&&!v.cancelled&&v.start<=time&&v.end>time))continue;
    this.playAudio(event,time,elapsed);
   }
  }finally{this.scheduling=false;}
 }
 // Tie probability and synth noise offsets to musical events, so rescheduling
 // and exporting reproduce a first pass. Later loop passes use new positions.
 // In whole samples, because the noise too loses treble between two of them.
 // A channel that a Layer plays draws by its own ID, whatever else is in it.
 noiseStart(c){
  const onSample=x=>Math.floor(x*this.noise.sampleRate)/this.noise.sampleRate;
  if(!this.scheduling)return onSample(Math.random());
  let x=(this.eventSeed^(c.id===this.eventPlace[3]?0:Math.imul(c.id,0x45d9f3b)))+0x9e3779b9>>>0;
  x=Math.imul(x^(x>>>16),0x21f0aaad);
  x=Math.imul(x^(x>>>15),0x735a2d97);
  return onSample(((x^(x>>>15))>>>0)/4294967296);
 }
 // Both the live scheduler and offline renderer call this exact dispatcher.
 dispatch(event,start,time){
  if(event.automation){this.automation.dispatch(event.automation,time,start-event.pos);return;}
  if(event.silence)return;
  if(event.audio){this.playAudio(event,time);return;}
  const {pattern,i,channel,clip}=event;
  time=this.whole(time);
  // A loop region counts from the start of the song, so its first pass is what
  // the full song has there.
  const origin=this.frames.origin||0,place=Math.round((origin+start)*4096);
  // Song time of the event, for instruments whose sound follows the song clock.
  this.eventSong=(origin+this.warp(start))*this.stepSeconds;
  // What this hit is, without anything another channel can change. Random pad
  // layers and the seeds of steps draw from it.
  const locate=(id,kind,which)=>{this.eventPlace=[place,pattern.id,clip?.id||0,id,kind,which];};
  const tag=(v,fields)=>{
   tagEvent(v,{patternId:pattern.id,...fields});
   if(clip)for(const voice of v?.children||[v])if(voice){voice.clipId=clip.id;voice.clipVersion=clipVersion(clip);}
  };
  if(event.note){
   const {note,key}=hitNote(event,origin+start),heard=this.monitored.get(note);
   // Played by hand just now, and heard already. The arpeggiator makes many hits of one note.
   if(Math.abs(heard-start)<1e-7||event.octave!==undefined&&start>=heard-1e-7&&start<heard+note.length)return;
   if(note.velocity>0&&this.buses.get(channel.id).audible){
    const span=event.span??Math.min(note.length,pattern.length-note.start);
    const duration=(warpEnd(start+span,this.frames.length,Project.swing,this.frames.origin)-this.warp(start))*this.stepSeconds;
    locate(channel.id,1,note.id);
    this.eventSeed=(place^Math.imul(pattern.id,65537)^Math.imul(clip?.id||0,32771)^note.id)>>>0;
    const v=this.instruments.get(channel.id).trigger(key,note.velocity,time,
     instrumentFor(channel).oneShot?undefined:Math.max(.001,duration));
    tag(v,{channelId:channel.id,noteId:note.id});notePan(v,note.pan);
   }
   return;
  }
  for(const c of this.orderedChannels()){
   const step=pattern.tracks[c.id][i];
   if(!this.buses.get(c.id).audible||!step.on||!step.velocity)continue;
   if(step.chance<1&&stepDraw(origin+start,pattern,clip,c,i)>=step.chance)continue;
   locate(c.id,0,i);
   // From the channel's own ID, so nothing on another channel can change it.
   this.eventSeed=hashOf(...this.eventPlace);
   const voice=this.instruments.get(c.id).trigger(60+step.pitch,step.velocity,time);
   tag(voice,{channelId:c.id,step:i});
  }
 }
 schedule(){
  if(!this.playing||this.ctx.state!=='running')return;
  const now=this.ctx.currentTime,horizon=now+this.lookahead, len=this.frames.length, dt=this.stepSeconds;
  if(!this.loops&&now>=this.anchor+len*dt){this.halt(false,true);return;}
  // Skip missed ticks after tab suspension instead of playing a burst of old hits.
  const stale=(now-.008-this.anchor)/dt;
  if(this.next<this.unwarp(stale)-1e-7){
   const phase=(now-this.anchor)/dt,position=this.unwarp(phase),wait=this.waitLeft(phase);
   this.automation.chase(position,now,false,wait);this.seekEvent(position,wait);
  }
  this.nextClick=Math.max(this.nextClick,this.firstClick(stale));
  this.scheduling=true;
  try{
   while(this.countRemaining>0&&this.countTime<horizon){
    if(this.countTime>=now-.008)this.tickClick(Math.max(now,this.countTime),this.countRemaining===Project.numerator);
    this.countRemaining--;this.countTime+=beatSize()*dt;
   }
   while(this.loops||this.next<len){
    const event=this.events[this.eventIndex],start=this.next,time=this.clock(this.due(event,start));
    if(time>=horizon)break;
    this.eventIndex++;this.advanceEvent();
    this.dispatch(event,start,Math.max(now,time));
   }
   while(this.loops||this.nextClick<len){
    const time=this.anchor+this.nextClick*dt;
    if(time>=horizon)break;
    const local=this.nextClick%len;
    if(Project.metro)this.tickClick(Math.max(time,now),local%barSize()===0);
    this.nextClick+=Math.min(beatSize(),len-local);
   }
  }catch(err){
   this.halt();report(err);
  }finally{this.scheduling=false;}
 }
 // Steps of one moment play in channel order, closed hats last. Notes reach the
 // instruments in another order, so two sounds that choke each other ask who is
 // due later. True when that is the voice, although it is here already.
 sameMoment(v){
  const a=this.scheduling?this.eventPlace:null,b=v.place;return !!a&&!!b&&a[0]===b[0]&&a[1]===b[1]&&a[2]===b[2];
 }
 dueLater(v){
  if(!this.sameMoment(v)||v.place[3]===this.eventPlace[3])return false;
  const order=this.orderedChannels().map(c=>c.id);return order.indexOf(v.place[3])>order.indexOf(this.eventPlace[3]);
 }
 orderedChannels(){
  // By ID and not by row, so that moving a channel can never change a sound.
  const list=[...Project.channels].sort((a,b)=>a.id-b.id);
  return list.filter(c=>c.type!=='closed').concat(list.filter(c=>c.type==='closed'));
 }
}
let engine;
function disposeGraph(old){
 old.analyser.disconnect();old.preview.disconnect();old.click.disconnect();
 for(const b of [...old.buses.values(),...old.retiring.values()])closeBus(b);
 for(const instrument of old.instruments.values())instrument.leave?.();
 old.buses.clear();old.retiring.clear();
 old.mixer.dispose();
}

function createEngine(){
 engine=new AudioEngine();
}
function setEngine(value){engine=value;}
function setMaxSchedulerLate(value){maxSchedulerLate=value;}
export {AudioEngine,connectAudioEngine,createEngine,disposeGraph,engine,lateMoments,maxSchedulerLate,setEngine,
 setMaxSchedulerLate};
