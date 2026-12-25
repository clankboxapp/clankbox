import * as limits from './limits.js';
import {newId,newStep} from './project.js';

// Whether a bar has a step that is on or a note that begins there, on any channel.
export function barFilled(pattern,from,size){
 const to=Math.min(from+size,pattern.length);
 return Object.values(pattern.tracks).some(track=>track.slice(from,to).some(s=>s.on))||Object.values(pattern.notes).some(list=>list.some(n=>n.start>=from&&n.start<to));
}
// Where the first bar after everything in the pattern begins. Null when a pattern cannot hold it.
export function barAfter(pattern,size){
 let to=Math.ceil(pattern.length/size)*size;while(to>0&&!barFilled(pattern,to-size,size))to-=size;
 return to+size>limits.MAX_STEPS?null:to;
}
// Copies everything between `from` and `from + size` to the bar at `to`, which is the next one, for all channels. What
// was there is replaced, and a pattern that ends too soon grows. Null when it cannot grow so far.
export function copyBar(pattern,from,size,to=from+size){
 const end=to+size,old=pattern.length;if(end>limits.MAX_STEPS)return null;
 if(end>old){
  pattern.length=limits.PATTERN_LENGTHS.find(n=>n>=end);
  for(const track of Object.values(pattern.tracks))while(track.length<pattern.length)track.push(newStep());
  // Notes that were hidden behind the old end must not come back.
  for(const [id,list] of Object.entries(pattern.notes))pattern.notes[id]=list.filter(n=>n.start<old);
 }
 for(const track of Object.values(pattern.tracks))for(let i=0;i<size;i++)track[to+i]={...track[from+i]};
 for(const [id,list] of Object.entries(pattern.notes)){
  const copies=list.filter(n=>n.start>=from&&n.start<from+size).map(n=>({...n,id:newId(),start:n.start+to-from,length:Math.min(n.length,limits.MAX_STEPS-n.start-to+from)}));
  pattern.notes[id]=[...list.filter(n=>n.start<to||n.start>=end),...copies];
 }
 return {grew:pattern.length>old};
}
