import {clamp,frameAt} from '../core/math.js';
import {QUANTUM} from '../core/limits.js';
import {saturation} from './effects.js';

class Instrument{
 constructor(engine,channel){this.engine=engine;this.channel=channel;}
 // How long a step holds this sound in seconds. Null plays it to its own end.
 stepHold(){return null;}
 // Every length one step can have, and whether a hit picks its sound at random.
 holds(note){const s=this.stepHold(note);return s==null?[]:[s];}
 varies(){return false;}
 trigger(note,velocity,time,duration){throw new Error('No voice registered for '+this.channel.type);}
}
// Whether a node makes its output stereo: a pan, a merger or a processor.
const widens=node=>!!node.pan||!!node.port||node.constructor.name==='ChannelMergerNode';
// Each hit owns a finite source list. A separate gate allows interruption without
// changing scheduled oscillator envelopes or jumping abruptly to zero.
class Voice{
 constructor(engine,channel,time,duration,bus,velocity,drive){
  this.engine=engine;this.ctx=engine.ctx;this.channel=channel;
  this.start=time;this.end=time+duration;this.sources=[];this.nodes=[];
  this.scheduled=engine.scheduling;this.cancelled=false;this.place=engine.scheduling?engine.eventPlace:null;
  this.sum=this.keep(this.ctx.createGain());
  this.gate=this.keep(this.ctx.createGain());
  this.amp=this.keep(this.ctx.createGain());
  this.amp.gain.value=velocity;
  let out=this.sum;
  if(drive>0){
   const shaper=this.keep(this.ctx.createWaveShaper());
   shaper.curve=saturation(drive);
   out=out.connect(shaper);
  }
  out.connect(this.amp).connect(this.gate);this.to(bus);
  engine.voices.add(this);
 }
 // Panning a mono sound is quieter than panning a stereo one, and a channel that
 // carries both would pan them all as stereo. So a stereo voice takes the path
 // beside the channel's own, and no sound changes the level of another.
 to(bus){
  this.bus=bus;this.gate.disconnect();this.gate.connect(this.stereo&&bus.wide||bus);
 }
 widen(){if(!this.stereo){this.stereo=true;this.to(this.bus);}}
 keep(node){this.nodes.push(node);if(widens(node))this.widen();return node;}
 filter(type,hz,q=.7){
  const f=this.keep(this.ctx.createBiquadFilter());
  f.type=type;f.frequency.value=clamp(hz,20,this.ctx.sampleRate*.47);f.Q.value=q;
  return f;
 }
 source(src,target,t,length,level,attack=.0015,early=0){
  const env=this.keep(this.ctx.createGain());
  // Fade in from zero, then decay by 60 dB. Exponential ramps cannot end at zero.
  env.gain.setValueAtTime(0,t);
  env.gain.linearRampToValueAtTime(level,t+Math.min(length*.2,attack));
  env.gain.exponentialRampToValueAtTime(Math.max(.000001,level*.001),t+length);
  env.gain.linearRampToValueAtTime(0,t+length+.002);
  src.connect(env).connect(target);
  this.track(src);
  src.start(t);
  // With `early` the sound goes through a delay. Until that is empty the source must run, or Chrome now and then leaves out the last samples.
  src.stop(t+length+.004+early);
  this.end=Math.max(this.end,t+early+length+.004);
 }
 track(src){
  this.sources.push(src);if(src.buffer?.numberOfChannels>1)this.widen();
  src.onended=()=>{
   src.onended=null;
   this.sources.splice(this.sources.indexOf(src),1);
   src.disconnect();
   if(!this.sources.length)this.dispose();
  };
 }
 // Chrome reads the pitch of an oscillator that starts inside an audio block from
 // the start of that block. So one whose pitch moves starts with the block, and a
 // delay makes up the rest. Gives that start, how much earlier it is, and the way
 // into the next node.
 onBlock(){
  const {sampleRate}=this.ctx,frame=frameAt(this.start,sampleRate),early=frame%QUANTUM/sampleRate;
  if(!early)return {start:this.start,early,into:node=>node};
  const wait=this.keep(this.ctx.createDelay(QUANTUM/sampleRate));
  wait.delayTime.value=early;
  return {start:this.engine.whole(this.start-early),early,into:node=>{wait.connect(node);return wait;}};
 }
 // A pitch is always also the plain value, or a note would begin at 440 Hz.
 tone(freq,endFreq,sweep,length,level,type='sine',target=this.sum,attack=.0015){
  const osc=this.ctx.createOscillator();let {start}=this,early=0;
  osc.type=type;osc.frequency.value=freq;
  if(sweep>0){
   const block=this.onBlock();({start,early}=block);target=block.into(target);
   osc.frequency.setValueAtTime(freq,start);osc.frequency.exponentialRampToValueAtTime(endFreq,start+sweep);
  }
  this.source(osc,target,start,length,level,attack,early);
 }
 noise(filter,hz,q,length,level,delay=0,attack=.0015,rate=1){
  const src=this.ctx.createBufferSource();
  src.buffer=this.engine.noise;src.loop=true;src.playbackRate.value=rate;
  const f=this.filter(filter,hz,q);
  f.connect(this.sum);
  this.source(src,f,delay?this.engine.whole(this.start+delay):this.start,length,level,attack);
 }
 choke(time){
  if(this.cancelled||time>=this.end||this.chokedAt<=time)return;
  this.chokedAt=time;
  this.gate.gain.setTargetAtTime(0,time,.002);
 }
 undoFutureChoke(time){
  if(this.chokedAt>=time){
   this.gate.gain.cancelScheduledValues(time);
   this.chokedAt=undefined;
  }
 }
 stop(time){
  if(this.cancelled)return;
  this.cancelled=true;
  const future=this.start>=time;
  this.gate.gain.cancelScheduledValues(time);
  this.gate.gain.setTargetAtTime(0,time,.0018);
  for(const src of this.sources)src.stop(future?time:time+.013);
 }
 dispose(){
  if(this.wheel){this.wheel.mod.stop();this.wheel.mod.disconnect();}
  for(const n of this.nodes)n.disconnect();
  this.nodes.length=0;
  this.engine.voices.delete(this);
  this.engine.releaseUnusedBuses();
 }
}
function notePan(voice,amount){
 if(!amount||!voice)return;
 if(voice.children){for(const child of voice.children)notePan(child,amount);return;}
 const node=voice.keep(voice.ctx.createStereoPanner());node.pan.value=amount;
 voice.amp.disconnect();voice.amp.connect(node).connect(voice.gate);
}
function tagEvent(voice,event){
 for(const v of voice?.children||[voice])if(v)v.event=event;
}

export {Instrument,Voice,notePan,tagEvent};
