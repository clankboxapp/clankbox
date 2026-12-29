import {patternById,patternClip} from './project.js';

// The order of the patterns in the Timeline, for the window Song order. An entry is {clip}, one that is there, or {patternId}, a new one.
const byStart=(a,b)=>a.start-b.start||a.track-b.track;
export const orderOf=clips=>clips.filter(c=>c.type==='pattern').sort(byStart).map(clip=>({clip}));
export const patternOf=entry=>entry.clip?.patternId??entry.patternId;
const sizeOf=entry=>entry.clip?.length??patternById(entry.patternId).length;
export function sameOrder(clips,entries){const now=orderOf(clips);return now.length===entries.length&&now.every(({clip},i)=>entries[i].clip===clip);}
// What a new order does to this song: whether patterns play together or leave gaps now, and by how many steps it gets longer.
export function orderChanges(clips,entries){
 let end=0,layered=false,gaps=false;
 for(const {clip} of orderOf(clips)){if(clip.start<end-1e-8)layered=true;if(clip.start>end+1e-8)gaps=true;end=Math.max(end,clip.start+clip.length);}
 return {layered,gaps,longer:entries.reduce((n,e)=>n+sizeOf(e),0)-end};
}
// One after the other from the start. A clip that stays keeps its ID, its cut and its track, and a new one goes on the track before it.
export function inOrder(clips,entries){
 let at=0,track=0;
 return clips.filter(c=>c.type!=='pattern').concat(entries.map(entry=>{
  const clip=entry.clip?{...entry.clip,start:at}:patternClip(patternById(entry.patternId),track,at);
  at+=clip.length;track=clip.track;return clip;
 }));
}
