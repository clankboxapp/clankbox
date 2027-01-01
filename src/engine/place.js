import {Project,barSize,mixTracks} from '../core/project.js';
import {effectFor,instrumentFor} from '../core/registry.js';
import {chordsNow} from '../core/chords.js';

// Where the song is, for effects that follow it (`place` in their description). The audio code has one list for all of them:
// from which frame on, the frame of step 0, frames for each step, the length and the first step of what goes round, and the
// length of a bar. So it finds every place by itself, on the same sample live and in an export.
// Whoever wants to know when the song starts, and on which frame.
const starts=[];
export const onStart=f=>{starts.push(f);};
const follows=what=>!what&&Project.channels.some(c=>instrumentFor(c)?.place)||mixTracks().some(s=>s.slots.some(fx=>fx&&(what?effectFor(fx)?.place===what:effectFor(fx)?.place)));
// An effect with `place:'chords'` gets the chords of the song as well. They are looked for only when notes have changed.
const found=new WeakMap();
function withChords(e,place){
 if(!place.step||!follows('chords'))return place;
 const key=Project.channels.map(c=>c.pitch).join()+'/'+barSize()+'/'+Project.swing,had=found.get(e.frames);if(had?.key===key)return {...place,chords:had.chords};
 const chords=chordsNow(e.frames);found.set(e.frames,{key,chords});return {...place,chords};
}
// The end of a song is not the end of its sound: the patterns go on for two bars more. `round` says that the song begins again.
export function setPlace(e,from,round=e.loops??Project.loop){
 const {sampleRate}=e.ctx,step=e.stepSeconds*sampleRate,anchor=Math.round(e.clock(0)*sampleRate*256)/256,{length,origin=0}=e.frames;
 e.place={from:Math.round(from*sampleRate),until:round?Infinity:anchor+(length+2*barSize())*step,anchor,step,length:round?length:0,origin,bar:barSize()};
 tellPlace(e);for(const f of starts)f(e,e.place.from);
}
export function leavePlace(e,time){if(!e.place)return;e.place=null;tellPlace(e,{from:Math.round(time*e.ctx.sampleRate),step:0});}
// The first one goes along with the node, because an export begins before a message would arrive.
export function tellPlace(e,place=e.place){
 if(!place||!e.workletsReady||!e.mixer||!e.placeNode&&!follows())return;
 const {ctx}=e;place=withChords(e,place);
 if(e.placeNode?.context===ctx)e.placeNode.port.postMessage(place);
 else e.placeNode=new AudioWorkletNode(ctx,'clankerstudio-place',{numberOfInputs:0,processorOptions:place});
}
