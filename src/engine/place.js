import {Project,barSize,mixTracks} from '../core/project.js';
import {effectFor} from '../core/registry.js';

// Where the song is, for effects that follow it (`place` in their description). The audio code has one list for all of them:
// from which frame on, the frame of step 0, frames for each step, the length and the first step of what goes round, and the
// length of a bar. So it finds every place by itself, on the same sample live and in an export.
const follows=()=>mixTracks().some(s=>s.slots.some(fx=>fx&&effectFor(fx)?.place));
// The end of a song is not the end of its sound: the patterns go on for two bars more. `round` says that the song begins again.
export function setPlace(e,from,round=e.loops??Project.loop){
 const {sampleRate}=e.ctx,step=e.stepSeconds*sampleRate,anchor=Math.round(e.clock(0)*sampleRate*256)/256,{length,origin=0}=e.frames;
 e.place={from:Math.round(from*sampleRate),until:round?Infinity:anchor+(length+2*barSize())*step,anchor,step,length:round?length:0,origin,bar:barSize()};
 tellPlace(e);
}
export function leavePlace(e,time){if(!e.place)return;e.place=null;tellPlace(e,{from:Math.round(time*e.ctx.sampleRate),step:0});}
// The first one goes along with the node, because an export begins before a message would arrive.
export function tellPlace(e,place=e.place){
 if(!place||!e.workletsReady||!e.mixer||!e.placeNode&&!follows())return;
 const {ctx}=e;
 if(e.placeNode?.context===ctx)e.placeNode.port.postMessage(place);
 else e.placeNode=new AudioWorkletNode(ctx,'clankerstudio-place',{numberOfInputs:0,processorOptions:place});
}
