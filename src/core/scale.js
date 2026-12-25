// The scales of the Piano Roll, and a guess which one a song uses. Nothing of it is saved.
import {range} from './math.js';
import {capabilities} from './registry.js';
import {channelEvents} from './steps-or-notes.js';

export const scales={
 Major:[0,2,4,5,7,9,11],Minor:[0,2,3,5,7,8,10],'Major pentatonic':[0,2,4,7,9],
 'Minor pentatonic':[0,3,5,7,10],Dorian:[0,2,3,5,7,9,10],Phrygian:[0,1,3,5,7,8,10],
 'Harmonic minor':[0,2,3,5,7,8,11],Mixolydian:[0,2,4,5,7,9,10],Chromatic:range(12)
};
// Major or minor, by how long each note sounds. Two of them always share their notes, so
// the root counts more, and most of all where it is the lowest note at a time.
export function guessScale(project,otherwise={root:9,mode:'Minor'}){
 const all=Array(12).fill(0),low=Array(12).fill(0);
 for(const p of project.patterns){
  const lowest=new Map();
  for(const c of project.channels){
   const {pitched,kit}=capabilities(c);if(!pitched||kit||c.type==='drumPads')continue;
   for(const n of channelEvents(p,c.id)){
    const key=Math.round((n.key??60+n.pitch)+c.pitch),long=n.length||1,at=Math.floor(n.start/4);
    all[(key%12+12)%12]+=long;if(!lowest.has(at)||key<lowest.get(at))lowest.set(at,key);
   }
  }
  for(const key of lowest.values())low[(key%12+12)%12]+=1;
 }
 const total=all.reduce((a,b)=>a+b,0),lows=low.reduce((a,b)=>a+b,0);if(!total)return otherwise;
 let best=null;
 for(const mode of ['Minor','Major'])for(let root=0;root<12;root++){
  const inside=scales[mode].reduce((sum,d)=>sum+all[(root+d)%12],0)/total,score=inside+all[root]/total*.2+low[root]/lows*.3;
  if(!best||score>best.score+1e-9)best={root,mode,score};
 }
 return {root:best.root,mode:best.mode};
}
