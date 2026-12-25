// The sound of NAME. Save this file while npm run dev is running, and you hear the change.
// Everything marked with → is there to be changed.
import {Project} from '../../core/project.js';
import {Instrument,Voice} from '../../engine/voices.js';

// → How loud a note is, and how many seconds it takes to get there. Try .3 for a slow start.
const LEVEL=.3,RISE=.005;

export default class CLASS extends Instrument{
 // → A box in the Beat Grid has no length of its own. This is how long it holds the note, here one step.
 stepHold(){return this.engine.stepSeconds;}

 // Runs once for every note. `note` is the key (60 is C5), `velocity` how hard it is struck, from 0 to 1,
 // `time` when it starts, and `duration` how long it is held. Time is in seconds.
 trigger(note,velocity,time,duration,live=false){
  const e=this.engine,c=this.channel;
  e.limit(time);
  const voice=new Voice(e,c,time,Infinity,e.buses.get(c.id).gain,velocity,0);
  const hz=440*2**((note+c.pitch+Project.master.pitch-69)/12);

  // The way of the sound: two oscillators → filter → volume → out.
  const volume=voice.keep(e.ctx.createGain());
  // → 'lowpass' lets low sounds through. Try 'highpass' or 'bandpass'. A number at the end makes it whistle: 8.
  const filter=voice.filter('lowpass',c.tone,1);
  filter.connect(volume).connect(voice.sum);
  // → One line for each oscillator: its pitch, and how far it is out of tune. Try hz/2 or hz*1.5 in a third one.
  const sources=[
   this.wave(voice,filter,hz,-c.detune),
   this.wave(voice,filter,hz,c.detune)
  ];
  for(const source of sources)source.start(time);

  volume.gain.setValueAtTime(0,time);
  volume.gain.linearRampToValueAtTime(LEVEL,time+RISE);
  // The key is let go: fade out, then stop.
  voice.noteOff=at=>{
   if(voice.cancelled||Number.isFinite(voice.end))return;
   const from=Math.max(at,time+RISE);
   voice.end=from+c.fade;
   volume.gain.setValueAtTime(LEVEL,from);
   volume.gain.linearRampToValueAtTime(0,voice.end);
   for(const source of sources)source.stop(voice.end);
  };
  if(!live)voice.noteOff(time+(duration??this.stepHold()));
  return voice;
 }

 wave(voice,to,hz,cents){
  const source=this.engine.ctx.createOscillator();
  source.type=this.channel.wave.toLowerCase();
  source.frequency.value=hz;source.detune.value=cents;
  source.connect(to);voice.track(source);
  return source;
 }
}
