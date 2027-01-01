import {Project} from '../../core/project.js';
import {STEP_HOLD} from '../../core/limits.js';
import {library} from '../../storage/library.js';
import {KeyboardVoice} from '../../engine/instruments.js';
import {Instrument} from '../../engine/voices.js';
import {processorStopped} from '../../engine/status.js';
import {levelOf} from './loud.js';
import grain from './plugin.js';

// LONGEST: what a cloud takes of a long recording, in seconds. KEEP: how many sounds one audio context holds at most.
export const LONGEST=90;
const KEEP=8,sent=new WeakMap(),sounds=new WeakMap();let number=0;
function soundFor(buffer){
 let s=sounds.get(buffer);
 if(!s){const n=Math.min(buffer.length,Math.ceil(LONGEST*buffer.sampleRate)),data=Array.from({length:Math.min(2,buffer.numberOfChannels)},(_,i)=>buffer.getChannelData(i).subarray(0,n));sounds.set(buffer,s={id:++number,rate:buffer.sampleRate,gain:levelOf(data),data});}
 return s;
}
function send(ctx,buffer){
 const s=soundFor(buffer);let there=sent.get(ctx);if(!there)sent.set(ctx,there=new Set());
 if(!there.has(s.id)){
  // The oldest one makes room. Notes that play it hold on to it.
  let drop=null;if(there.size>=KEEP){drop=there.values().next().value;there.delete(drop);}
  new AudioWorkletNode(ctx,'clankerstudio-grainsound',{numberOfInputs:0,processorOptions:{id:s.id,drop,rate:s.rate,gain:s.gain,data:s.data.map(d=>d.slice())}});
 }else there.delete(s.id);
 there.add(s.id);return s.id;
}
const hertz=key=>440*2**((key-69)/12);
// The window that is open looks at the grains of its channel: {id, see(voice, {head, grains})}.
export const picture={id:null,see(){}};
export default class GrainCloud extends Instrument{
 previewNumber=0;
 stepHold(){return STEP_HOLD;}
 limits(){return this.engine.workletsReady?null:'silent';}
 trigger(note,velocity,time,duration,live=false){
  const e=this.engine,c=this.channel,{ctx}=e,buffer=library.cache.get(c.sampleId)?.normal;if(!e.workletsReady||!buffer)return null;
  e.limit(time);
  const seed=((e.scheduling?e.eventSeed:++this.previewNumber)^Math.imul(c.id,0x45d9f3b)^Math.imul(note,65537))>>>0,watch=picture.id===c.id&&!(ctx instanceof OfflineAudioContext);
  const v=new KeyboardVoice(e,c,note,(.2+.8*velocity)*.62/.42,time);v.release=c.fade;
  const node=v.node=v.keep(new AudioWorkletNode(ctx,'clankerstudio-grain',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],
   processorOptions:{start:v.start,sound:send(ctx,buffer),seed,hz:hertz(c.root),sparkle:c.sparkle,back:c.back,width:c.width,edge:c.edge,watch}}));
  node.onprocessorerror=()=>processorStopped(this,'Grain Cloud stopped processing. Reload the page.');
  if(watch)node.port.onmessage=({data})=>{if(!v.cancelled)picture.see(v,data);};
  const param=v.param=name=>node.parameters.get(name);param('frequency').value=hertz(note+c.pitch+Project.master.pitch);param('freeze').value=c.freeze==='On'?1:0;
  for(const key of grain.automated)param(key).value=c[key];
  const key=v.key=ctx.createConstantSource();key.connect(node);v.track(key);v.oscillators.push({detune:param('detune')});
  e.automation.attach(v,Object.fromEntries(grain.automated.map(k=>[k,param(k)])));
  return v.startGraph(node,{attack:c.rise,decay:.001,sustain:1,release:c.fade},live?Infinity:duration??this.stepHold());
 }
}
