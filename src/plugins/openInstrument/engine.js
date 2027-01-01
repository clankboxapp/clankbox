import {Project} from '../../core/project.js';
import {STEP_HOLD} from '../../core/limits.js';
import {clamp,frameAt} from '../../core/math.js';
import {Instrument,Voice} from '../../engine/voices.js';
import {OpenNode} from '../../engine/open-node.js';
import {whyNot} from '../../storage/open-plugins.js';

let notes=0;
// The plugin makes the sound of all notes together. So a voice only knows how long its note lasts, and tells the plugin.
class OpenNote extends Voice{
 constructor(e,c,part,key,velocity,time,hold){
  super(e,c,time,Infinity,e.buses.get(c.id).gain,1,0);this.part=part;this.key=key;this.id=++notes;this.rate=e.ctx.sampleRate;
  const clock=e.ctx.createConstantSource();clock.offset.value=0;clock.connect(this.sum);this.track(clock);clock.start(time);
  const on={id:this.id,on:true,key,velocity,frame:frameAt(time,this.rate)};
  if(hold===Infinity)part.send(on);else part.send(on,this.ends(time+hold));
 }
 // At least one sample after its start.
 ends(time){this.released=true;const frame=Math.max(frameAt(this.start,this.rate)+1,frameAt(time,this.rate));this.end=frame/this.rate;for(const s of this.sources)s.stop(this.end);return {id:this.id,on:false,key:this.key,frame};}
 noteOff(time){if(this.released||this.cancelled)return;this.part.send(this.ends(time));}
 stop(time){if(this.cancelled)return;super.stop(time);this.part.send({stop:this.id,key:this.key,frame:frameAt(time,this.rate)});}
 choke(time){if(this.cancelled||time>=this.end)return;this.part.send({stop:this.id,key:this.key,frame:frameAt(time,this.rate)});super.choke(time);}
}
export default class OpenInstrument extends Instrument{
 // Set again with every change of the song, so this is where a turned knob goes to the plugin.
 set channel(c){
  this.own=c;const e=this.engine;if(!e.workletsReady)return;
  if(this.part)this.part.update(c);else{this.part=new OpenNode(e,this,c);this.part.node.connect(e.buses.get(c.id).gain.wide);this.bindings=new Map(this.part.places.map(([key,param])=>[key,[[param]]]));this.stood={};}
  // A knob that a clip moves right now goes on moving.
  for(const [key,param] of this.part.places)if(this.stood[key]!==c[key]){this.stood[key]=c[key];if(!e.automation.nodes.has(param))param.value=c[key];}
 }
 get channel(){return this.own;}
 stepHold(){return STEP_HOLD;}
 limits(){const why=this.engine.workletsReady?whyNot(this.own.plugin):'silent';return why;}
 trigger(note,velocity,time,duration,live=false){
  if(!this.part||this.limits())return null;const e=this.engine,c=this.channel;e.limit(time);this.part.tone();
  return new OpenNote(e,c,this.part,clamp(Math.round(note+Math.round(c.pitch+Project.master.pitch)),0,127),velocity,time,live?Infinity:duration??this.stepHold());
 }
 leave(){this.part?.close();this.part=null;}
}
