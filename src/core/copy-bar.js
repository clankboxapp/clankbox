import * as limits from './limits.js';
import {newId,newStep} from './project.js';

// Copies everything between `from` and `from + size` to the bar after it, for all channels. What
// was there is replaced, and a pattern that ends too soon grows. Null when it cannot grow so far.
export function copyBar(pattern,from,size){
 const to=from+size,end=to+size,old=pattern.length;if(end>limits.MAX_STEPS)return null;
 if(end>old){
  pattern.length=limits.PATTERN_LENGTHS.find(n=>n>=end);
  for(const track of Object.values(pattern.tracks))while(track.length<pattern.length)track.push(newStep());
  // Notes that were hidden behind the old end must not come back.
  for(const [id,list] of Object.entries(pattern.notes))pattern.notes[id]=list.filter(n=>n.start<old);
 }
 for(const track of Object.values(pattern.tracks))for(let i=0;i<size;i++)track[to+i]={...track[from+i]};
 for(const [id,list] of Object.entries(pattern.notes)){
  const copies=list.filter(n=>n.start>=from&&n.start<to).map(n=>({...n,id:newId(),start:n.start+size,length:Math.min(n.length,limits.MAX_STEPS-n.start-size)}));
  pattern.notes[id]=[...list.filter(n=>n.start<to||n.start>=end),...copies];
 }
 return {grew:pattern.length>old};
}
