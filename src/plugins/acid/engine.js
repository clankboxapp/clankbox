import {Project} from '../../core/project.js';
import {KeyboardVoice} from '../../engine/instruments.js';
import {Instrument} from '../../engine/voices.js';
import {processorStopped} from '../../engine/status.js';
import acid,{LOUD} from './plugin.js';

const HOLD=.6,TOUCH=.0015;let slots=0;
class AcidVoice extends KeyboardVoice{
 // The next note takes over on the sample where its key opens. When that note is taken back, its key never opens, and this one
 // goes on. The way between the two processors also makes the browser work them out in this order.
 handTo(next){this.chokedAt=next.start;next.key.connect(this.node,0,1);this.node.connect(next.node,1,1);}
}
export default class AcidBass extends Instrument{
 // Notes find the line they belong to by this number. An export has several players in one audio context.
 slot=++slots;
 stepHold(){return HOLD*this.engine.stepSeconds;}
 limits(){return this.engine.workletsReady?null:'silent';}
 trigger(note,velocity,time,duration,live=false){
  const e=this.engine,c=this.channel,{ctx}=e;if(!e.workletsReady)return null;
  const mine=[...e.voices].filter(v=>v.channel===c&&!v.cancelled&&v.node),before=mine.filter(v=>v.start<=time&&v.end>time&&!(v.chokedAt<=time)).at(-1);e.limit(time);
  const v=new AcidVoice(e,c,note,1/.42,time),loud=velocity>=LOUD,slid=!!before&&before.start<time&&!(before.releaseTime<=time+TOUCH);
  // A soft note is softer, but a loud one is an accent and has its own strength.
  const node=v.node=v.keep(new AudioWorkletNode(ctx,'clankerstudio-acid',{numberOfInputs:2,numberOfOutputs:2,outputChannelCount:[1,1],
   processorOptions:{start:v.start,slot:this.slot,loud,slid,square:c.shape==='Square',accent:c.accent,level:loud?1:.35+.65*Math.min(1,velocity/.82)}}));
  node.onprocessorerror=()=>processorStopped(this,'Acid Bass stopped processing. Reload the page.');
  const param=name=>node.parameters.get(name);param('frequency').value=440*2**((note+c.pitch+Project.master.pitch-69)/12);
  for(const key of acid.automated)param(key).value=c[key];
  const key=v.key=ctx.createConstantSource();key.connect(node);v.track(key);v.oscillators.push({detune:param('detune')});
  e.automation.attach(v,Object.fromEntries(acid.automated.map(k=>[k,param(k)])));
  v.release=.09;v.startGraph(node,null,live?Infinity:duration??this.stepHold());
  if(before)before.handTo(v);
  // Played by hand, a note may come before one that is planned already.
  const later=mine.filter(x=>x.start>time).sort((a,b)=>a.start-b.start)[0];if(later)v.handTo(later);
  return v;
 }
}
