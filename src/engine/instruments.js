import {clamp} from '../core/math.js';
import {Project,byId,sampleRateFor,samplerDefaults as samplerModel} from '../core/project.js';
import {library} from '../storage/library.js';
import {tripleGraph,duoGraph} from './oscillators.js';
import {Instrument,Voice} from './voices.js';
import {nearestZone,zoneSettings} from '../core/sounds.js';
import {capabilities,instrumentFor} from '../core/registry.js';
import {STEP_HOLD} from '../core/limits.js';

const samplerDefaults=item=>samplerModel(item,library.cache.get(item.id).normal.duration);
function reverseSample(c){
 const d=library.cache.get(c.sampleId).normal.duration;
 // Mirror the region as well as the audio, preserving the chosen source material.
 if(!c.reverse)library.reversed(c.sampleId);
 [c.start,c.end,c.loopStart,c.loopEnd]=[d-c.end,d-c.start,d-c.loopEnd,d-c.loopStart];
 c.reverse=!c.reverse;
}
class SampleVoice extends Voice{
 constructor(e,c,time,velocity,bus,buffer,rate,duration,live,host=c){
  const span=(c.end-c.start)/rate;
  const noteLength=duration??c.gateSteps*e.stepSeconds;
  const gated=c.mode==='gate';
  const held=live&&gated;
  const naturalEnd=c.loop?Infinity:span;
  // One-shot loops run for the chosen step count. Live gates can sustain
  // indefinitely, but always release on key-up, focus loss, choke or stop.
  const gateLength=held?Infinity:(gated||c.loop?noteLength:span);
  const end=Math.min(naturalEnd,gateLength+(gated?c.release:0));
  super(e,host,time,end,bus,velocity,0);
  this.rate=rate;this.offset=c.start;this.loop=c.loop;
  this.loopStart=c.loopStart;this.loopEnd=c.loopEnd;this.chokeGroup=c.choke;
  this.held=held;this.release=Math.max(.002,c.release);
  const src=this.ctx.createBufferSource();
  this.src=src;src.buffer=buffer;src.playbackRate.value=rate;
  src.loop=c.loop;
  if(c.loop){src.loopStart=c.loopStart;src.loopEnd=c.loopEnd;}
  const env=this.keep(this.ctx.createGain());
  this.envelope=env.gain;
  if(c.filter!=='off'){
   const filter=this.filter(c.filter,c.cutoff,c.resonance);
   e.automation.attach(this,{cutoff:filter.frequency,resonance:filter.Q});
   src.connect(filter).connect(env);
  }else src.connect(env);
  env.connect(this.sum);
  // Truncate ramps analytically for notes that end during attack or decay.
  // This keeps gate release continuous without cancelAndHoldAtTime.
  const releaseStart=Math.max(0,Math.min(gateLength,end-Math.min(end*.45,this.release)));
  this.attack=Math.min(Math.max(.0005,c.attack),end*.45);
  this.decay=Math.max(.001,c.decay);this.sustain=c.sustain;
  this.envelope.setValueAtTime(0,time);
  const attackEnd=Math.min(this.attack,releaseStart);
  this.envelope.linearRampToValueAtTime(this.levelAt(attackEnd),time+attackEnd);
  if(releaseStart>this.attack){
   const decayEnd=Math.min(releaseStart,this.attack+this.decay);
   this.envelope.linearRampToValueAtTime(this.levelAt(decayEnd),time+decayEnd);
  }
  if(Number.isFinite(end)){
   this.envelope.setValueAtTime(this.levelAt(releaseStart),time+releaseStart);
   this.envelope.linearRampToValueAtTime(0,this.end);
  }
  this.releaseStart=time+releaseStart;
  this.track(src);
  src.start(time,c.start);
  if(Number.isFinite(end))src.stop(this.end);
 }
 levelAt(age){
  if(age<this.attack)return clamp(age/this.attack,0,1);
  return 1+(this.sustain-1)*Math.min(1,(age-this.attack)/this.decay);
 }
 noteOff(time){
  if(!this.held||this.cancelled||!this.sources.length||time>=this.releaseStart)return;
  this.held=false;
  if(time<=this.start){this.stop(time);return;}
  this.envelope.cancelScheduledValues(time);
  this.envelope.setValueAtTime(this.levelAt(time-this.start),time);
  this.end=Math.min(this.end,time+this.release);
  this.envelope.linearRampToValueAtTime(0,this.end);
  this.src.stop(this.end);
 }
 cursor(time){
  let t=this.offset+(time-this.start)*this.rate;
  if(this.loop&&t>=this.loopEnd)t=this.loopStart+(t-this.loopStart)%(this.loopEnd-this.loopStart);
  return t;
 }
}
class Sampler extends Instrument{
 stepHold(){const c=this.channel;return c.mode==='gate'||c.loop?c.gateSteps*this.engine.stepSeconds:null;}
 trigger(note,velocity,time,duration,live=false){
  const c=this.channel,e=this.engine;
  const zone=nearestZone(c.zones,note),id=zone?.sampleId??c.sampleId;
  const entry=library.cache.get(id);
  if(!entry)return null;
  const buffer=c.reverse?library.reversed(id):entry.normal;
  if(!buffer)return null;
  const view=zoneSettings(c,zone,library.cache.get(c.sampleId)?.normal.duration??c.end,buffer.duration);
  if(c.choke){
   for(const v of e.voices){
    if(v.chokeGroup===c.choke&&!v.cancelled&&v.end>time&&v.start<=time&&!e.dueLater(v))v.choke(time);
   }
  }
  e.limit(time);
  const voice=new SampleVoice(e,view,time,velocity,e.buses.get(c.id).gain,buffer,sampleRateFor(view,note),duration,live,c);
  if(c.choke){
   // A live key press may fall before an already scheduled future group hit.
   for(const v of e.voices){
    if(v!==voice&&!v.cancelled&&(v.start>time||e.dueLater(v))&&v.chokeGroup===c.choke)voice.choke(v.start);
   }
  }
  return voice;
 }
}
class Drum extends Instrument{
 trigger(note,velocity,time,duration){
  const c=this.channel,e=this.engine, t=c.tone, d=duration??c.decay;
  const ratio=2**((note-60+c.pitch+Project.master.pitch)/12);
  const preview=c.id===-1;
  const bus=preview?e.preview:e.buses.get(c.id).gain;
  let lastBass,cut=Infinity;
  for(const v of e.voices){
   if(v.cancelled||v.end<=time||v.chokedAt<=time||(v.channel.id===-1)!==preview)continue;
   // Played by hand, an open hat may come before a closed one that is scheduled.
   if(c.type==='open'&&v.channel.type==='closed'&&(v.start>time||e.dueLater(v)))cut=Math.min(cut,Math.max(time,v.start));
   // So may an 808 come before the next one of its channel.
   if(c.type==='bass'&&!e.scheduling&&v.channel.id===c.id&&v.start>time)cut=Math.min(cut,v.start);
   if(v.start>time)continue;
   if(c.type==='closed'&&v.channel.type==='open'&&!e.dueLater(v))v.choke(time);
   if(c.type==='bass'&&v.channel.id===c.id&&v.frequency){
    lastBass=v.frequency;
    v.choke(time);
   }
  }
  e.limit(time);
  const v=new Voice(e,c,time,d,bus,velocity*(preview?c.volume:1),c.drive);
  const bright=.6+1.15*t;
  switch(c.type){
   case 'kick':{
    if(!preview&&e.buses.get(c.id)?.audible)e.mixer.kick(time);
    const f=49*ratio;
    v.tone(f*(2.5+4*t),f,.046,d,.82);
    v.tone(f*1.33,f,.14,d*.83,.2);
    v.noise('highpass',2600*bright*ratio,.6,.023,.12+.28*t);
    break;
   }
   case 'snare':
    v.tone(260*ratio,177*ratio,.037,d*.78,.46);
    v.tone(350*ratio,305*ratio,.03,d*.42,.16);
    v.noise('bandpass',2800*bright*ratio,.62,d,.87,0,.001,ratio);
    v.noise('highpass',4600*bright*ratio,.6,d*.8,.4*t);
    break;
   case 'clap':
    for(const delay of [0,.011,.023,.036]){
     v.noise('bandpass',1350*bright*ratio,1.15,delay===.036?d:.026,.94,delay,.0008,ratio);
    }
    v.noise('highpass',2400*ratio,.8,d,.24,.037);
    break;
   case 'open':case 'closed':
    v.noise('highpass',5800*bright*ratio,.72,d,.50,0,.0007,ratio);
    v.noise('bandpass',8700*ratio,1.6,d*.58,.31,0,.001,ratio*.83);
    break;
   case 'tom':
    v.tone(208*ratio,106*ratio,.069,d,.77);
    v.tone(305*ratio,205*ratio,.07,d*.56,.28*t);
    v.noise('lowpass',2400*bright*ratio,1,.034,.18);
    break;
   case 'perc':
    v.tone(711*ratio,393*ratio,.028,d,.39);
    v.tone(1194*ratio,751*ratio,.013,d*.65,.28*bright);
    v.noise('bandpass',1850*ratio,4,.05,.64);
    break;
   case 'bass':{
    const f=55*ratio;
    v.frequency=f;
    const from=lastBass&&c.glide>0?lastBass:f*1.05;
    const sweep=lastBass&&c.glide>0?c.glide:.035;
    v.tone(from,f,sweep,d,.77,'sine',v.sum,.006);
    v.tone(from*2,f*2,sweep,d*.85,.19*t,'triangle',v.sum,.008);
    break;
   }
   case 'rim':
    v.tone(496*ratio,453*ratio,.007,d,.45);
    v.tone(1720*ratio,1580*ratio,.01,d*.64,.32*bright);
    v.noise('bandpass',2530*bright*ratio,2,.038,.62);
    break;
   case 'cowbell':{
    const bell=v.filter('bandpass',940*bright*ratio,1.45);
    bell.connect(v.sum);
    for(const f of [540,800])v.tone(f*ratio,f*ratio,0,d,.31,'square',bell);
    v.noise('bandpass',1350*ratio,2,.035,.43);
    break;
   }
   case 'crash':case 'ride':{
    const ride=c.type==='ride';
    const metal=v.filter('highpass',3900*bright*ratio,.65);
    metal.connect(v.sum);
    for(const f of [311,431,573,799,1047,1439])
     v.tone(f*ratio,f*ratio,0,d,.078,'square',metal);
    v.noise('highpass',4500*bright*ratio,.65,d,ride?.21:.55,0,.005,ratio);
    if(ride)v.tone(2920*ratio,2880*ratio,.04,d*.55,.17);
    break;
   }
   case 'shaker':
    v.noise('bandpass',6700*bright*ratio,1.15,d,.67,0,.014,ratio);
    v.noise('highpass',5800*ratio,.55,d*.66,.29,.015,.012);
    break;
  }
  if(cut<Infinity)v.choke(cut);
  return v;
 }
}
// Envelope segments are also evaluated analytically at note-off. Early releases
// during either ramp therefore start at its instantaneous level.
function envelopeCurve(param,env,start,scale){
 env={...env};
 const attackEnd=start+env.attack,holdEnd=attackEnd+(env.hold||0),decayEnd=holdEnd+env.decay;
 param.setValueAtTime(0,start);
 param.linearRampToValueAtTime(scale,attackEnd);
 if(env.hold)param.setValueAtTime(scale,holdEnd);
 param.linearRampToValueAtTime(scale*env.sustain,decayEnd);
 return time=>{
  const level=time<attackEnd?(time-start)/env.attack:
   time<holdEnd?1:time<decayEnd?1-(1-env.sustain)*(time-holdEnd)/env.decay:env.sustain;
  param.cancelScheduledValues(time);
  param.linearRampToValueAtTime(scale*clamp(level,0,1),time);
  param.linearRampToValueAtTime(0,time+env.release);
 };
}
class SynthVoice extends Voice{
 constructor(engine,c,time,velocity,note,from,hold){
  const patch=c.synth;
  super(engine,c,time,Infinity,c.id===-1?engine.preview:engine.buses.get(c.id).gain,velocity*.48,0);
  this.note=note;this.release=patch.amp.release;this.oscillators=[];
  const ctx=this.ctx;
  const filter=this.filter(patch.type,patch.cutoff,patch.q);
  engine.automation.attach(this,{cutoff:filter.frequency,q:filter.Q});
  const tremolo=this.keep(ctx.createGain()),amp=this.keep(ctx.createGain());
  filter.connect(tremolo).connect(amp).connect(this.sum);
  this.releaseAmp=envelopeCurve(amp.gain,patch.amp,time,1);
  this.releaseFilter=envelopeCurve(filter.detune,patch.filter,time,patch.amount*100);
  const hz=440*2**((note+c.pitch+Project.master.pitch-69)/12),glides=from!=null&&patch.glide>0&&from!==note;
  const block=glides&&this.onBlock(),begin=glides?block.start:time,out=glides?block.into(filter):filter;
  const osc=(shape,multiplier,cents,level,pan)=>{
   const src=ctx.createOscillator();src.type=shape;
   const target=clamp(hz*multiplier,.01,ctx.sampleRate*.48);
   // Once only: after a second value Chrome may play one more sample of the first.
   const first=src.frequency.value=glides?clamp(target*2**((from-note)/12),.01,ctx.sampleRate*.48):target;
   if(glides){src.frequency.setValueAtTime(first,begin);src.frequency.exponentialRampToValueAtTime(target,begin+patch.glide);}
   src.detune.value=cents;
   const gain=this.keep(ctx.createGain());gain.gain.value=level;
   src.connect(gain);
   if(pan){
    const p=this.keep(ctx.createStereoPanner());p.pan.value=pan;gain.connect(p).connect(out);
   }else gain.connect(out);
   this.oscillators.push(src);this.track(src);src.start(begin);
  };
  for(const o of patch.oscillators){
   if(!o.level)continue;
   for(let i=0;i<patch.unison;i++){
    const position=patch.unison===1?0:i*2/(patch.unison-1)-1;
    osc(o.wave,2**(o.octave+o.semi/12),o.fine+position*patch.spread,o.level/patch.unison,position*.72);
   }
  }
  if(patch.sub)osc('sine',.5,0,patch.sub,0);
  if(patch.noise||!this.oscillators.length){
   const noise=ctx.createBufferSource(),level=this.keep(ctx.createGain());
   noise.buffer=engine.noise;noise.loop=true;level.gain.value=patch.noise;
   noise.connect(level).connect(filter);this.track(noise);noise.start(time,engine.noiseStart(c));
  }
  for(const lfo of patch.lfos){
   if(!lfo.depth)continue;
   const src=ctx.createOscillator(),depth=this.keep(ctx.createGain());
   src.type=lfo.shape;src.frequency.value=lfo.rate;src.connect(depth);
   if(lfo.target==='pitch'){
    depth.gain.value=lfo.depth*200;
    for(const o of this.oscillators)depth.connect(o.detune);
   }else if(lfo.target==='filter'){
    depth.gain.value=lfo.depth*2400;depth.connect(filter.detune);
   }else{
    // Two full-depth tremolo signals combined must never invert the polarity.
    const factor=.5/patch.lfos.filter(l=>l.depth&&l.target==='amp').length;
    depth.gain.value=lfo.depth*factor;tremolo.gain.value-=depth.gain.value;depth.connect(tremolo.gain);
   }
   this.track(src);src.start(lfo.target==='pitch'?begin:time);
  }
  if(Number.isFinite(hold))this.noteOff(time+hold);
 }
 noteOff(time){
  if(this.cancelled||this.released||!this.sources.length)return;
  if(time<=this.start){this.stop(time);return;}
  this.released=true;this.releaseTime=time;
  this.releaseAmp(time);this.releaseFilter(time);
  this.end=time+this.release+.003;
  for(const src of this.sources)src.stop(this.end);
 }
}
// Stop the voices over the limit. Returns the last sounding note.
function makeRoom(e,c,time,limit){
 const active=[...e.voices].filter(v=>v.channel===c&&!v.cancelled&&v.start<=time&&v.end>time&&!(v.chokedAt<=time));
 const previous=active.at(-1)?.note;
 // Prefer voices already in release, then the oldest held key.
 active.sort((a,b)=>Number(b.releaseTime<=time)-Number(a.releaseTime<=time)||a.start-b.start);
 while(active.length>=limit)active.shift().choke(time);
 return previous;
}
function yieldToLater(e,c,v,time){
 for(const other of e.voices)if(other.channel===c&&!other.cancelled&&other.start>time)v.choke(other.start);
}
class Synth extends Instrument{
 stepHold(){return this.engine.stepSeconds;}
 trigger(note,velocity,time,duration,live=false){
  const c=this.channel,e=this.engine,p=c.synth;
  const previous=makeRoom(e,c,time,p.mono?1:p.poly);
  e.limit(time);
  const v=new SynthVoice(e,c,time,velocity,note,previous,live?Infinity:duration??this.stepHold());
  if(p.mono)yieldToLater(e,c,v,time);
  return v;
 }
}
// A pattern uses fractional sixteenths, so step, triplet and unsnapped notes
// all share a single time-ordered queue and the same swing transform.
class Layer extends Instrument{
 holds(note){
  const c=this.channel;
  return c.targets.map(byId).filter(t=>t&&capabilities(t).layerable&&!t.mute)
   .map(t=>this.engine.instruments.get(t.id)?.stepHold(note+c.pitch)??null).filter(s=>s!==null);
 }
 varies(note){
  const c=this.channel;
  return c.targets.map(byId).some(t=>t&&!t.mute&&this.engine.instruments.get(t.id)?.varies(note+c.pitch));
 }
 // One note has one length, so targets that differ share the longest.
 stepHold(note){const list=this.holds(note);return list.length?Math.max(...list):null;}
 trigger(note,velocity,time,duration,live=false){
  const c=this.channel,e=this.engine;
  const children=[];
  const targets=c.targets.map(byId).filter(target=>target&&capabilities(target).layerable&&!target.mute);
  targets.sort((a,b)=>Number(a.type==='closed')-Number(b.type==='closed'));
  for(const target of targets){
   const span=instrumentFor(target).oneShot?undefined:duration;
   const result=e.instruments.get(target.id).trigger(note+c.pitch,velocity,time,span,live);
   if(!result)continue;
   for(const hit of result.children||[result]){
    // Route layered hits through the layer's own strip. Child tone and gain are retained.
    hit.to(e.buses.get(c.id).gain);
    hit.amp.gain.value*=target.volume;
    hit.owner=c.id;
    children.push(hit);
   }
  }
  return {children,noteOff:t=>children.forEach(v=>v.noteOff?.(t)),stop:t=>children.forEach(v=>v.stop(t))};
 }
}
class HeldSine extends Instrument{
   stepHold(){return this.engine.stepSeconds;}
   trigger(note,velocity,time,duration,live=false){
    const e=this.engine,c=this.channel;
    e.limit(time);
    const v=new Voice(e,c,time,Infinity,e.buses.get(c.id).gain,velocity,0);
    const osc=e.ctx.createOscillator(),amp=v.keep(e.ctx.createGain()),gain=amp.gain;
    osc.frequency.value=440*2**((note+c.pitch+Project.master.pitch-69)/12);
    osc.connect(amp).connect(v.sum);v.track(osc);
    gain.setValueAtTime(0,time);gain.linearRampToValueAtTime(.52,time+.004);osc.start(time);
    v.noteOff=t=>{
     if(v.cancelled||Number.isFinite(v.end))return;
     const at=Math.max(t,time+.004);
     gain.setValueAtTime(.52,at);gain.linearRampToValueAtTime(0,at+c.release);
     v.end=at+c.release;osc.stop(v.end);
    };
    if(!live)v.noteOff(time+(duration??this.stepHold()));
    return v;
   }
  }
// The two compact instruments use the same gate, choke and release lifecycle.
class KeyboardVoice extends Voice{
 constructor(e,c,note,velocity,time){
  super(e,c,time,Infinity,e.buses.get(c.id).gain,velocity*.42,0);
  this.note=note;this.oscillators=[];this.release=c.release;
 }
 // Without an envelope the raw generator's own 2 ms fade starts and ends the
 // note. Its key closes on the exact frame of the note-off.
 startGraph(output,env,hold){
  const start=this.block?.start??this.start;
  if(env){
   const level=this.keep(this.ctx.createGain());
   output.connect(this.block?.into(level)??level);level.connect(this.sum);
   this.releaseAmp=envelopeCurve(level.gain,env,this.start,1);
  }else{
   output.connect(this.sum);
   this.releaseAmp=time=>this.key.offset.setValueAtTime(0,time);
  }
  for(const src of this.sources){
   const offset=this.noiseOffsets?.get(src);
   if(offset===undefined)src.start(start);else src.start(start,offset);
  }
  if(Number.isFinite(hold))this.noteOff(this.start+hold);
  return this;
 }
 noteOff(time){
  if(this.released||this.cancelled||!this.sources.length)return;
  if(time<=this.start){this.stop(time);return;}
  this.released=true;this.releaseTime=time;
  this.releaseAmp(time);this.releaseMod?.(time-(this.block?.early??0));
  this.end=time+this.release+.003;
  for(const src of this.sources)src.stop(this.end);
 }
}
const stages=(c,key)=>({attack:c[key+'Attack'],decay:c[key+'Decay'],sustain:c[key+'Sustain'],release:c[key+'Release']});
class TripleOsc extends Instrument{
 stepHold(){return STEP_HOLD;}
 limits(){return this.channel.hq==='Off'&&!this.engine.workletsReady?'substitute sound path':null;}
 previewNumber=0;
 trigger(note,velocity,time,duration,live=false){
  const e=this.engine,c=this.channel,mono=c.mono==='On';
  const previous=mono?makeRoom(e,c,time,1):undefined;
  e.limit(time);
  const seed=(e.scheduling?e.eventSeed:++this.previewNumber)^Math.imul(c.id,0x45d9f3b)^Math.imul(note,65537);
  const v=new KeyboardVoice(e,c,note,velocity,time),shaped=c.envelopeOn==='On',slides=c.slide&&previous!=null&&previous!==note;
  // The raw generator reads its own pitch, at the right time.
  if((slides||shaped&&c.pitchAmount)&&(c.hq!=='Off'||!e.workletsReady))v.block=v.onBlock();
  const filter=tripleGraph(v,c,note,seed),releases=[],start=v.block?.start??time;
  if(c.filterOn==='On'&&c.cutAmount)releases.push(envelopeCurve(filter.detune,stages(c,'cut'),start,c.cutAmount*6000));
  // Offsets in cents for every oscillator of this voice.
  const bend=(first=0)=>{
   const src=e.ctx.createConstantSource();src.offset.value=first;v.track(src);
   for(const o of v.oscillators)src.connect(o.detune);
   return src.offset;
  };
  if(shaped&&c.pitchAmount)releases.push(envelopeCurve(bend(),stages(c,'pitch'),start,c.pitchAmount*100));
  if(slides){
   const from=(previous-note)*100,offset=bend(from);offset.setValueAtTime(from,start);offset.linearRampToValueAtTime(0,start+c.slide);
  }
  v.releaseMod=at=>{for(const release of releases)release(at);};
  // Envelope off: HQ, or a browser without the worklet, fades over 2 ms too.
  if(!shaped)v.release=.002;
  const env=shaped?{attack:c.attack,hold:c.hold,decay:c.decay,sustain:c.sustain,release:c.release}:
   v.key?null:{attack:.002,decay:.001,sustain:1,release:.002};
  v.startGraph(filter,env,live?Infinity:duration??this.stepHold());
  if(mono)yieldToLater(e,c,v,time);
  return v;
 }
}
class FMDuo extends Instrument{
 stepHold(){return STEP_HOLD;}
 trigger(note,velocity,time,duration,live=false){
  const e=this.engine,c=this.channel;
  e.limit(time);
  const v=new KeyboardVoice(e,c,note,velocity,time);
  const patch={...c};v.block=v.onBlock();
  return v.startGraph(duoGraph(v,patch,note,velocity),{...patch,sustain:0},live?Infinity:duration??this.stepHold());
 }
}
class SilentInstrument extends Instrument{
 limits(){return 'unavailable · silent';}
 trigger(){return null;}
}

export {envelopeCurve,KeyboardVoice,makeRoom,yieldToLater,Drum,TripleOsc,FMDuo,HeldSine,Layer,SampleVoice,Sampler,SilentInstrument,Synth,reverseSample,
 samplerDefaults};
