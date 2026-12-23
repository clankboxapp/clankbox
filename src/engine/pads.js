import {clamp,drawFor} from '../core/math.js';
import {Project} from '../core/project.js';
import {anySolo,padAudible,pickLayers} from '../core/pads.js';
import {library} from '../storage/library.js';
import {Instrument,Voice} from './voices.js';
import {envelopeCurve} from './instruments.js';

// One layer of one hit. It reads a decoded library buffer and rings to the end
// of the sound. Only a pad with its envelope on follows the note length.
class PadVoice extends Voice{
 constructor(engine,c,pad,layer,index,time,velocity,bus,buffer,rate){
  super(engine,c,time,buffer.duration/rate,bus,velocity*pad.volume*layer.volume,0);
  this.pad=index;this.cut=pad.cut;this.by=pad.by;
  const src=this.ctx.createBufferSource(),pan=this.keep(this.ctx.createStereoPanner());
  src.buffer=buffer;src.playbackRate.value=rate;this.src=src;
  // Always pan, even at center. Every pad then reaches the channel as stereo,
  // so a mono sound keeps its level whatever plays beside it.
  pan.pan.value=clamp(pad.pan+layer.pan,-1,1);
  let out=src;
  if(pad.envelope){
   const env=this.keep(this.ctx.createGain()),{attack,decay,sustain,release}=pad;
   this.release=release;this.releaseAmp=envelopeCurve(env.gain,{attack,decay,sustain,release},time,1);
   out=src.connect(env);
  }
  out.connect(pan).connect(this.sum);
  this.track(src);src.start(time);
 }
 noteOff(time){
  if(!this.releaseAmp||this.released||this.cancelled||!this.sources.length||time>=this.end)return;
  if(time<=this.start){this.stop(time);return;}
  this.released=true;this.releaseAmp(time);
  if(time+this.release<this.end){this.end=time+this.release+.003;this.src.stop(this.end);}
 }
}
export class DrumPads extends Instrument{
 // Only a pad with its envelope on follows a note's length. A step plays it out.
 stepHold(note){
  const {kit,pitch}=this.channel;let longest=null;
  for(const pad of kit.pads)if(pad.key===note&&pad.envelope)for(const layer of pad.layers){
   const buffer=library.cache.get(layer.sampleId)?.normal;
   if(buffer)longest=Math.max(longest??0,buffer.duration/2**((pad.pitch+layer.tune+pitch+Project.master.pitch)/12));
  }
  return longest;
 }
 // Whether a hit on this key picks its layer at random.
 varies(note){return this.channel.kit.pads.some(pad=>pad.key===note&&pad.layers.length>1&&pad.random.startsWith('Random'));}
 previewNumber=0;
 picks=new Map();
 trigger(note,velocity,time,duration,live=false){
  const {kit}=this.channel,key=Math.round(note),solo=anySolo(kit),voices=[];
  kit.pads.forEach((pad,index)=>{
   if(pad.key===key&&padAudible(pad,solo))this.play(index,velocity,time,live?undefined:duration,voices);
  });
  if(voices.length<2)return voices[0]??null;
  return {children:voices,noteOff:t=>voices.forEach(v=>v.noteOff(t)),stop:t=>voices.forEach(v=>v.stop(t))};
 }
 // Cycle and no-repeat need the previous pick. Remember it with its time, so a
 // rescheduled lookahead replays the same choices and Play starts afresh.
 choose(index,velocity,time){
  const pad=this.channel.kit.pads[index],e=this.engine;
  if(pad.random==='Off')return pickLayers(pad,velocity);
  let list=this.picks.get(index)??[];
  const from=e.scheduling?e.runStart??0:0;
  list=list.filter(p=>p.time>=from&&(!e.scheduling||p.time<time-1e-6)).slice(-64);
  const last=list.at(-1);
  // The place names the channel that was hit, which may be a layer above this one.
  const place=e.scheduling?e.eventPlace:[++this.previewNumber];
  const picked=pickLayers(pad,velocity,drawFor(...place,this.channel.id,index),last?.pick??-1);
  if(picked.length)list.push({time,pick:picked[0]});
  this.picks.set(index,list);
  return picked;
 }
 play(index,velocity,time,duration,voices=[],only=null){
  const e=this.engine,c=this.channel,pad=c.kit.pads[index];
  const layers=(only===null?this.choose(index,velocity,time):[only]).map(i=>pad.layers[i]).filter(layer=>library.cache.has(layer.sampleId));
  if(!layers.length)return voices;
  // Of two pads that cut each other at one moment, the later pad stays. A pad
  // that only cuts always does, whichever of the two notes comes first.
  const loses=v=>!voices.includes(v)&&v.cut===pad.by&&e.sameMoment(v)&&!(pad.cut&&pad.cut===v.by&&index>=v.pad);
  if(pad.cut)for(const v of e.voices){
   if(v.channel===c&&v.by===pad.cut&&!voices.includes(v)&&!v.cancelled&&v.start<=time&&v.end>time&&!(pad.by&&loses(v)))v.choke(time);
  }
  const bus=e.padBus(c,pad.output);
  for(const layer of layers){
   const buffer=layer.reverse?library.reversed(layer.sampleId):library.cache.get(layer.sampleId).normal;
   const rate=2**((pad.pitch+layer.tune+c.pitch+Project.master.pitch)/12);
   e.limit(time);
   const voice=new PadVoice(e,c,pad,layer,index,time,velocity,bus,buffer,rate);
   // A live hit can come before a hit already waiting in the lookahead.
   if(pad.by)for(const v of e.voices)if(v.channel===c&&v.cut===pad.by&&!v.cancelled&&(v.start>time||loses(v)))voice.choke(v.start);
   if(duration!==undefined)voice.noteOff(time+duration);
   voices.push(voice);
  }
  return voices;
 }
}
