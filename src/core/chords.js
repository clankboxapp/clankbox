// The chords of a song, for a voice that is to sound on them. A chord is what fits the notes of half a bar best, so passing notes
// and a melody do not become part of it. Nothing of it is saved.
import {capabilities} from './registry.js';
import {barSize,Project} from './project.js';
import {scoreEvents} from './clips.js';
import {scoreNotes,songNotes} from './song-notes.js';

const KINDS=[[0,4,7],[0,3,7]],STAY=.12,BASS=.35;
// [{at, keys}] with `at` in steps of the song and keys from 0 to 11, the root first. Empty when nobody plays a note.
export const songChords=timingOf=>chordsIn(songNotes(timingOf));
// The chords of what plays: of the pattern alone, or of the whole song, also when only a part of it goes round. Steps count as
// one step each here, so nothing depends on the instruments and an export finds the same.
export function chordsNow(frames){
 if(frames.clips)return songChords(()=>({}));
 return chordsIn(scoreNotes(frames,scoreEvents(frames),()=>({})));
}
function chordsIn({length,notes}){
 const part=Math.max(1,barSize()/2),all=[];
 for(const c of Project.channels){const {pitched,kit}=capabilities(c);if(pitched&&!kit&&c.type!=='drumPads')for(const n of notes.get(c.id))all.push({from:n.start,to:n.start+n.length,key:Math.round(n.key+c.pitch)});}
 return chordsOf(all,length,part);
}
export function chordsOf(notes,length,part){
 const found=[];let before=null;
 for(let at=0;at<length;at+=part){
  const how=Array(12).fill(0);let total=0,low=null;
  for(const n of notes){const long=Math.min(n.to,at+part)-Math.max(n.from,at);if(long<=1e-6)continue;const k=(n.key%12+12)%12;how[k]+=long;total+=long;if(!low||n.key<low.key)low={key:n.key,k};}
  if(!total)continue;
  const used=how.filter(v=>v>total*.08).length;let best=null;
  // One note alone is no chord yet, so nothing is made up around it.
  if(used<2)best={keys:[low.k],score:1};
  else for(let root=0;root<12;root++)for(const kind of KINDS){
   const keys=kind.map(d=>(root+d)%12),same=before&&String(before.keys)===String(keys),score=keys.reduce((s,k)=>s+how[k],0)/total+.15*how[root]/total+(low.k===root?BASS:0)+(same?STAY:0)-keys.filter(k=>!how[k]).length*.1;
   if(!best||score>best.score+1e-9)best={keys,score};
  }
  if(!before||String(before.keys)!==String(best.keys))found.push(before={at,keys:best.keys});
 }
 return found;
}
// The keys as notes near `middle`, each in the octave that lies closest.
export const notesNear=(keys,middle)=>keys.map(k=>k+12*Math.round((middle-k)/12)).sort((a,b)=>a-b);
