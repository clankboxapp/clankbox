import {Project} from '../core/project.js';
import {frameAt} from '../core/math.js';
import {OPS} from '../core/hexa.js';
import {hexaVoiceOptions,voiceLength} from '../core/hexa-voice.js';
import {Instrument} from './voices.js';
import {KeyboardVoice} from './instruments.js';
import {processorStopped} from './status.js';
import {STEP_HOLD} from '../core/limits.js';

const noteHz=(c,note)=>440*2**((note+c.pitch+Project.master.pitch-69)/12);

class HexaVoice extends KeyboardVoice{
 noteOff(time){
  if(this.released||this.cancelled||!this.sources.length)return;
  if(time<=this.start){this.stop(time);return;}
  this.released=true;this.releaseTime=time;
  this.releaseAmp(time);this.releaseMod?.(time);
  this.end=Math.max(time+this.release,this.start+this.once)+.003;
  for(const src of this.sources)src.stop(this.end);
 }
}
export const hexaVoiceKeys=['vol','modX','modY','f1Cut','f1Res',...Array.from({length:OPS},(_,i)=>'op'+(i+1)+'Vol')];
export class HexaSynth extends Instrument{
 stepHold(){return STEP_HOLD;}
 limits(){return this.engine.workletsReady?null:'silent';}
 previewNumber=0;lastNote=null;
 trigger(note,velocity,time,duration,live=false){
  const e=this.engine,c=this.channel;
  if(!e.workletsReady)return null;
  if(c.monoKey==='On'){
   for(const other of e.voices)if(other.channel===c&&other.note===note&&!other.cancelled&&other.start<time&&other.end>time)other.choke(time);
  }
  e.limit(time);
  const seed=((e.scheduling?e.eventSeed:++this.previewNumber)^Math.imul(c.id,0x45d9f3b)^Math.imul(note,65537))>>>0;
  const v=new HexaVoice(e,c,note,velocity,time),ctx=e.ctx;
  const options=hexaVoiceOptions(c,note,velocity,seed,ctx.sampleRate,noteHz(c,note));
  // The chorus and Global phase follow the song, so live and offline agree.
  options.start=v.start;options.song=e.scheduling?frameAt(e.eventSong,ctx.sampleRate):-1;
  const node=v.keep(new AudioWorkletNode(ctx,'clankerstudio-hexa',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],processorOptions:options}));
  node.onprocessorerror=()=>processorStopped(this,'Hexa Synth stopped processing. Reload the page.');
  const param=name=>node.parameters.get(name);
  param('frequency').value=noteHz(c,note);
  for(const key of hexaVoiceKeys)param(key).value=c[key];
  const detune=param('detune');
  if(c.porta==='On'&&this.lastNote!=null&&this.lastNote!==note){
   detune.setValueAtTime((this.lastNote-note)*100,time);detune.linearRampToValueAtTime(0,time+c.portaTime);
  }
  this.lastNote=note;
  const key=ctx.createConstantSource();key.connect(node);v.track(key);v.key=key;
  v.oscillators.push({detune});
  // Played by hand, a note may come before one on its key that is scheduled.
  if(c.monoKey==='On'&&!e.scheduling)for(const other of e.voices)if(other.channel===c&&other.note===note&&!other.cancelled&&other.start>time)v.choke(other.start);
  e.automation.attach(v,Object.fromEntries(hexaVoiceKeys.map(k=>[k,param(k)])));
  const {release,once}=voiceLength(options,c);
  v.release=release;v.once=once;
  return v.startGraph(node,null,live?Infinity:duration??this.stepHold());
 }
}
