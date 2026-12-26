// A channel uses rack steps or piano roll notes in each pattern. Nothing extra
// is saved: the state is read from the two lists. Songs from before this rule
// may hold both, and both play.
import * as limits from './limits.js';
import {patternRuns} from './clips.js';
import {warp,warpEnd} from './math.js';
import {instrumentFor,sustains} from './registry.js';
import {readSteps} from './step-notes.js';
import {arpOf} from './arp.js';

const EVEN=1e-7,SAME=.001;
export const inside=(p,note)=>note.start<p.length;
export function channelState(p,id){
 const steps=p.tracks[id].some((step,i)=>step.on&&i<p.length),notes=p.notes[id].some(n=>inside(p,n));
 return steps?notes?'both':'steps':notes?'notes':'empty';
}
// Notes past the end of a shortened pattern. They are saved and do not sound.
export const hiddenNotes=(p,id)=>p.notes[id].filter(n=>!inside(p,n));
// A rack step on Drum pads always plays one key, so pads use notes from the start.
export const notesOnly=c=>instrumentFor(c)?.id==='drumPads';
export function usesNotes(p,c){
 const state=channelState(p,c.id);
 return state==='notes'||state==='empty'&&notesOnly(c);
}
// Everything a channel plays in a pattern, steps first, as saved. An entry with
// a `step` is a view of that step. `timing` gives steps their real length.
export function channelEvents(p,id,timing){
 return [...readSteps(p,id,timing),...p.notes[id].filter(n=>inside(p,n))];
}

// Seconds an event lasts from `start`, with the swing of a song or pattern of `frames`,
// or of a loop region that starts at `origin`.
const seconds=(start,length,frames,{stepSeconds,swing},origin=0)=>(warpEnd(start+length,frames,swing,origin)-warp(start,frames,swing,origin))*stepSeconds;
// Does a Timeline clip, or the loop region, cut a note where the step it came
// from rings on, or let a note begun before it sound inside, which a step never does?
function clipDiffers(p,c,note,timing,runs,frames,region){
 if(note.hold==null)return false;
 for(const clip of runs){
  if(clip.type!=='pattern'||clip.patternId!==p.id)continue;
  const last=clip.start+clip.length,parts=[[clip.start,last,0,frames]];
  if(region)parts.push([Math.max(clip.start,region[0]),Math.min(last,region[1]),region[0],region[1]-region[0]]);
  for(const [from,stop,origin,span] of parts)for(let start=clip.start-clip.offset%p.length+note.start;start<stop&&from<stop;start+=p.length){
   const end=Math.min(start+note.length,stop);
   if(start<from-EVEN){if(end>from+EVEN&&sustains(c))return true;continue;}
   if(Math.abs(seconds(start-origin,end-start,span,timing,origin)-note.hold)>SAME)return true;
  }
 }
 return false;
}
// What converting these steps to notes makes, and how many of them would then
// sound different, by reason. `timing.holds(key)` lists the length each layered
// instrument holds, `timing.varies(key)` says that it picks layers at random.
// `region` is the loop region in use, or null.
export function planNotes(p,c,steps,timing,clips=[],frames=p.length,region=null){
 const changes={chance:0,between:0,end:0,clip:0,layers:0,random:0,stacked:0,arp:arpOf(c)?steps.length:0},runs=patternRuns(clips),notes=[];
 const placed=p.notes[c.id].filter(n=>inside(p,n));
 for(const step of steps){
  const room=p.length-step.start,n={step,key:step.key,start:step.start,length:Math.min(step.length,room),velocity:step.velocity,hold:timing.hold(step.key)};
  notes.push(n);
  if(step.step.chance<1)changes.chance++;
  if(!Number.isInteger(step.step.pitch))changes.between++;
  if(new Set(timing.holds(step.key)).size>1)changes.layers++;
  if(step.length>room+1e-9)changes.end++;
  else if(clipDiffers(p,c,n,timing,runs,frames,region))changes.clip++;
  if(timing.varies(step.key))changes.random++;
  if(placed.some(m=>m.key===n.key&&Math.abs(m.start-n.start)<EVEN))changes.stacked++;
 }
 return {notes,changes,exact:Object.values(changes).every(n=>!n)};
}
export const STEP_KEYS=[limits.STEP_KEY-limits.STEP_RANGE,limits.STEP_KEY+limits.STEP_RANGE];
// The way back. `misfits` counts notes that no step can hold. The other counts
// are notes that would sound longer or shorter, because a step has no length.
export function planSteps(p,c,notes,timing,clips=[],frames=p.length,region=null){
 const misfits={grid:0,shared:0,key:0,pan:0},steps=[],runs=patternRuns(clips),taken=new Set();
 let longer=0,shorter=0,random=0;
 p.tracks[c.id].forEach((step,i)=>{if(step.on&&i<p.length)taken.add(i);});
 for(const n of notes){
  const i=Math.round(n.start);
  if(Math.abs(n.start-i)>EVEN||i>=p.length)misfits.grid++;
  else if(taken.has(i))misfits.shared++;
  if(n.key<STEP_KEYS[0]||n.key>STEP_KEYS[1]||!Number.isInteger(n.key))misfits.key++;
  if(n.pan)misfits.pan++;
  taken.add(i);steps.push({index:i,pitch:n.key-limits.STEP_KEY,velocity:n.velocity});
  const holds=timing.holds(n.key),hold=timing.hold(n.key),all=holds.length?holds:hold==null?[]:[hold];
  if(all.length){
   const now=seconds(n.start,Math.min(n.length,p.length-n.start),p.length,timing);
   if(Math.max(...all)>now+SAME||Math.min(...all)>=now-SAME&&clipDiffers(p,c,{start:n.start,length:n.length,hold},timing,runs,frames,region))longer++;
   else if(Math.min(...all)<now-SAME)shorter++;
  }
  if(timing.varies(n.key))random++;
 }
 return {steps,misfits,fits:Object.values(misfits).every(n=>!n),longer,shorter,random};
}
