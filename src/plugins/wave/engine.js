import {Project} from '../../core/project.js';
import {frameAt} from '../../core/math.js';
import {STEP_HOLD} from '../../core/limits.js';
import {KeyboardVoice,makeRoom,yieldToLater} from '../../engine/instruments.js';
import {Instrument} from '../../engine/voices.js';
import {processorStopped} from '../../engine/status.js';
import {automated} from './plugin.js';
import {readTable} from './own-table.js';
import {builtTable,tableOf} from './tables.js';
import {tableId,waveOptions} from './voice.js';

// Tables that were worked out, and which of them each audio context has. A note names its table and brings nothing along.
const built=new Map(),sent=new WeakMap(),KEEP=16;
export function tableFor(id){
 let t=built.get(id);
 if(!t){t=id.startsWith('own ')?tableOf(readTable(id.slice(4)).cycles):builtTable(id);built.set(id,t);if(built.size>KEEP)built.delete(built.keys().next().value);}
 return t;
}
function send(ctx,id){
 let there=sent.get(ctx);if(!there)sent.set(ctx,there=new Set());if(there.has(id))return;
 // The oldest one makes room. Notes that play it hold on to it.
 let drop=null;if(there.size>=KEEP){drop=there.values().next().value;there.delete(drop);}
 new AudioWorkletNode(ctx,'clankerstudio-wavetable',{numberOfInputs:0,processorOptions:{id,drop,...tableFor(id)}});there.add(id);
}
class WaveNote extends KeyboardVoice{}
export default class WaveSynth extends Instrument{
 previewNumber=0;
 stepHold(){return STEP_HOLD;}
 limits(){return this.engine.workletsReady?null:'silent';}
 trigger(note,velocity,time,duration,live=false){
  const e=this.engine,c=this.channel,ctx=e.ctx,mono=c.mono==='On';if(!e.workletsReady)return null;
  const previous=mono||c.glide?makeRoom(e,c,time,mono?1:Infinity):undefined;e.limit(time);
  const seed=((e.scheduling?e.eventSeed:++this.previewNumber)^Math.imul(c.id,0x45d9f3b)^Math.imul(note,65537))>>>0;
  // The voice has a level of its own, so that Velocity to volume decides what a soft note does.
  const v=new WaveNote(e,c,note,(1-c.velVol*(1-velocity))/.42,time);
  for(const k of ['a','b'])if(c[k+'On']==='On')send(ctx,tableId(c,k));
  const options=waveOptions(c,note,velocity,seed,{quarter:4*e.stepSeconds,bar:Project.numerator*4/Project.denominator});
  // An LFO that follows the song needs its time there. By hand it follows the clock.
  options.start=v.start;options.song=e.scheduling?frameAt(e.eventSong,ctx.sampleRate):-1;
  const node=v.keep(new AudioWorkletNode(ctx,'clankerstudio-wave',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],processorOptions:options}));
  node.onprocessorerror=()=>processorStopped(this,'Wave Synth stopped processing. Reload the page.');
  const param=name=>node.parameters.get(name),bend=param('detune');
  param('frequency').value=440*2**((note+c.pitch+Project.master.pitch-69)/12);
  for(const key of automated)param(key).value=c[key];
  if(c.glide&&previous!=null&&previous!==note){bend.setValueAtTime((previous-note)*100,time);bend.linearRampToValueAtTime(0,time+c.glide);}
  const key=ctx.createConstantSource();key.connect(node);v.track(key);v.key=key;v.oscillators.push({detune:bend});
  e.automation.attach(v,Object.fromEntries(automated.map(k=>[k,param(k)])));
  v.release=c.e1R;v.startGraph(node,null,live?Infinity:duration??this.stepHold());
  if(mono)yieldToLater(e,c,v,time);
  return v;
 }
}
