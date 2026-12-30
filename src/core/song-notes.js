// The notes of a whole song, for looking at. They come from the score that plays the song, so a clip that was
// moved, split, looped or cut shows what is heard. Muted tracks are left out there already.
import {STEP_KEY} from './limits.js';
import {Project} from './project.js';
import {clipSpan,songScore,timeline} from './clips.js';
import {stepLength} from './step-notes.js';
import {hitNote} from './arp.js';

// Every channel's notes, sorted by their start. `id` is the note's own in its pattern, as the Piano Roll knows it.
// `timingOf(channel)` tells how long its steps ring.
export function songNotes(timingOf){const frames=timeline('song');frames.clips=frames.clips.filter(c=>c.type==='pattern');return scoreNotes(frames,songScore(frames),timingOf);}
// The same for any score: that of the song or of one pattern.
export function scoreNotes(frames,score,timingOf){
 const {length}=frames,lists=new Map(Project.channels.map(c=>[c.id,[]]));
 const lasts=new Map(),timings=new Map();
 // A step rings as long at every place, except for the swing. That repeats every second step.
 function ring(c,key,pos){
  const place=c.id+'/'+key+'/'+(pos>=length-2?pos:pos%2);
  if(!lasts.has(place)){if(!timings.has(c.id))timings.set(c.id,timingOf(c));lasts.set(place,stepLength(pos,key,{length},timings.get(c.id)));}
  return lasts.get(place);
 }
 for(const event of score){
  const {pos,pattern,i,channel,clip,span}=event;
  if(!pattern)continue;
  if(event.note){const {note,key}=hitNote(event,pos);if(note.velocity>0)lists.get(channel.id).push({start:pos,length:span??note.length,key,velocity:note.velocity,id:note.id,at:note.start,pattern,clip});continue;}
  for(const c of Project.channels){
   const step=pattern.tracks[c.id][i];
   // Chance is drawn anew in every round of the song, so a step that can play is there, with its `chance`.
   if(!step.on||!step.velocity||!step.chance)continue;
   const key=STEP_KEY+Math.round(step.pitch);
   lists.get(c.id).push({start:pos,length:ring(c,key,pos),key,velocity:step.velocity,id:'step'+i,at:i,step:true,chance:step.chance,pattern,clip});
  }
 }
 return {length,notes:lists};
}
// The clips in which these notes sound, from left to right, each with a row so that clips at the same time lie
// under each other. A split clip is two clips here. What has no row left shares the last one. Other clips fill
// the places between them as `quiet`, so that a bar without a note still says where in the song it is.
export function songParts(notes,rows){
 const {clips,tracks}=Project.playlist,solo=tracks.some(t=>t.solo),runs=new Map(),free=[],parts=[],others=[];
 const place=c=>c.track+'/'+c.patternId;
 for(const n of notes){const key=place(n.clip);if(!runs.has(key))runs.set(key,[]);runs.get(key).push(n);}
 for(const clip of clips.toSorted((a,b)=>a.start-b.start||a.track-b.track)){
  if(clip.type!=='pattern'||tracks[clip.track].mute||solo&&!tracks[clip.track].solo)continue;
  const end=clip.start+clipSpan(clip),near=n=>n.start<end-1e-9&&n.start+(n.step?1e-6:n.length)>clip.start+1e-9;
  if(!runs.get(place(clip))?.some(near)){others.push({clip,start:clip.start,end,quiet:true});continue;}
  let row=free.findIndex(t=>t<=clip.start+1e-9);if(row<0)row=Math.min(free.length,rows-1);
  free[row]=Math.max(free[row]??0,end);parts.push({clip,start:clip.start,end,row});
 }
 const heard=parts.length,count=Math.max(1,free.length),taken=Array.from({length:count},(_,row)=>parts.filter(p=>p.row===row));
 for(const part of others){
  const row=taken.findIndex(list=>!list.some(p=>p.start<part.end-1e-9&&p.end>part.start+1e-9));
  if(row>=0){part.row=row;taken[row].push(part);parts.push(part);}
 }
 return {parts,heard,rows:parts.length?count:0};
}
