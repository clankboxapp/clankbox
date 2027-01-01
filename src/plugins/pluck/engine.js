import {Project} from '../../core/project.js';
import {KeyboardVoice} from '../../engine/instruments.js';
import {Instrument} from '../../engine/voices.js';
import {processorStopped} from '../../engine/status.js';
import strings from './plugin.js';
import {goesDown,pluck,strumWaits} from './string.js';

// A step has no length of its own. SLOWEST is what the last string of a strum may wait at most, DAMP how long a hand needs.
const HOLD=.9,DAMP=.16,SLOWEST=8*strings.params.strum.max,KEPT=48,TOGETHER=1e-6;
// The same key with the same settings is the same finger, so it is worked out once.
const fingers=new Map();
function finger(about){
 const name=Object.values(about).join('/');let x=fingers.get(name);
 if(x)fingers.delete(name);else x=pluck(about);
 fingers.set(name,x);if(fingers.size>KEPT)fingers.delete(fingers.keys().next().value);return x;
}
export default class PluckedStrings extends Instrument{
 stepHold(){return HOLD*this.engine.stepSeconds;}
 limits(){return this.engine.workletsReady?null:'silent';}
 trigger(note,velocity,time,duration,live=false){
  const e=this.engine,c=this.channel,{ctx}=e;if(!e.workletsReady)return null;
  e.limit(time);
  const mine=[...e.voices].filter(v=>v.channel===c&&!v.cancelled&&v.param),chord=mine.filter(v=>Math.abs(v.start-time)<TOGETHER);
  // One string has one tone at a time. A hand that plucks it again stops what still rings.
  for(const v of mine)if(v.note===note&&v.start<time&&v.end>time)v.choke(time);
  const v=new KeyboardVoice(e,c,note,1/.42,time),hz=440*2**((note+c.pitch+Project.master.pitch-69)/12);
  // Eight strengths are enough to hear. The rest is loudness.
  const strong=Math.max(1,Math.round(velocity*8))/8,excite=finger({hz,rate:ctx.sampleRate,place:c.place,hard:c.hard,velocity:strong,body:c.body,size:c.size,key:note});
  const node=v.node=v.keep(new AudioWorkletNode(ctx,'clankerstudio-pluck',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],
   processorOptions:{start:v.start,excite,metal:c.metal,stops:c.after==='Stop'}}));
  node.onprocessorerror=()=>processorStopped(this,'Plucked Strings stopped processing. Reload the page.');
  const param=v.param=name=>node.parameters.get(name);param('frequency').value=hz;param('ring').value=c.ring;param('bright').value=c.bright;
  const key=v.key=ctx.createConstantSource();key.connect(node);v.track(key);v.oscillators.push({detune:param('detune')});
  e.automation.attach(v,{ring:param('ring'),bright:param('bright')});
  // How long it can be heard, at most, after the key was let go.
  v.release=SLOWEST+(c.after==='Stop'?DAMP:Math.min(30,1.5*c.ring*Math.max(1,(hz/220)**-.35)));
  v.amp.gain.value=.25+.75*velocity;
  v.startGraph(node,null,live?Infinity:duration??this.stepHold());
  // The hand goes across all strings that begin here, so a note that joins changes the place of the others. None has begun yet.
  if(c.strum>0){
   const all=[...chord,v],down=goesDown(c.way,e.scheduling?e.eventPlace[0]/4096:null),waits=strumWaits(all.map(x=>x.note),c.strum,down);
   all.forEach((x,i)=>{x.param('wait').value=waits[i];});
  }
  return v;
 }
}
