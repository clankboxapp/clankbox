import {Project} from '../../core/project.js';
import {Instrument,Voice} from '../../engine/voices.js';

// Voice owns both oscillators and their decay envelopes.
export default class Chime extends Instrument{
 trigger(note,velocity,time){
  const e=this.engine,c=this.channel;
  e.limit(time);
  const hz=440*2**((note+c.pitch+Project.master.pitch-69)/12);
  const voice=new Voice(e,c,time,c.ring,e.buses.get(c.id).gain,velocity,0);
  voice.tone(hz,hz,0,c.ring,.65);
  if(hz*2.71<e.ctx.sampleRate/2)voice.tone(hz*2.71,hz*2.71,0,c.ring*.45,.21);
  return voice;
 }
}
