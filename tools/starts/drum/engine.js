// The sound of NAME. Save this file while npm run dev is running, and you hear the change.
// Everything marked with → is there to be changed.
import {Project} from '../../core/project.js';
import {Instrument,Voice} from '../../engine/voices.js';

// → How loud the tone and the click are, and how many seconds the tone takes to fall.
const TONE=.8,CLICK=.5,FALL=.07;

export default class CLASS extends Instrument{
 // Runs once for every hit. `note` is the key (60 is C5 and plays the drum as it is), `velocity` how hard it is
 // struck, from 0 to 1, and `time` when it starts, in seconds.
 trigger(note,velocity,time){
  const e=this.engine,c=this.channel;
  e.limit(time);
  const voice=new Voice(e,c,time,c.length,e.buses.get(c.id).gain,velocity,0);
  const higher=2**((note-60+c.pitch+Project.master.pitch)/12),end=c.low*higher;

  // → A tone that falls: from this pitch, to this pitch, in so many seconds, how long it rings, how loud.
  // A shape at the end changes its colour: 'triangle', 'square' or 'sawtooth'.
  voice.tone(end*c.drop,end,FALL,c.length,TONE,'sine');
  // → A click of noise: filter, its pitch in Hz, how narrow it is, how long, how loud. Make it .2 long for a snare.
  if(c.click>0)voice.noise('highpass',2500,.7,.02,CLICK*c.click);
  return voice;
 }
}
