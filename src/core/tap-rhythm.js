// Tap it in: from loose taps to a rhythm in the boxes. Two things are found out, how fast somebody taps and how late all of
// the taps are together. What is left of each tap is its own looseness.
export const TIDY=['Straighter','Tidy','Looser'];
// Sizes in boxes. Phones and people are rather late than early, so a tap counts for the box before it for longer.
const EARLY=-.35,LATE=.65,STEP=.05,USUAL=.12,SHIFT=.18;
// How much slower or faster than the song somebody may tap, and what it costs to think so.
const SLOW=1.6,FAST=.62,SPEEDS=61,SPEED=.2,OVER=.3;
// A place on a beat is likelier than one between two, so a doubtful tap goes there. Without a beat to go by that counts less.
const PLACE=.13,ALONE=.1,STRICT=2.5;
const offBeat=(box,beat)=>{const at=((box%beat)+beat)%beat;return !at?0:at*2===beat?.6:1;};
const misfit=(places,shift,beat,weight)=>places.reduce((sum,x)=>{const box=Math.round(x-shift);return sum+(x-shift-box)**2+weight*offBeat(box,beat);},0)/places.length;
// Along with the beat: `places` are boxes since the start, as they were heard.
export function alongBeat(places,beat,strict=false){
 let best=Infinity,shift=0;if(!places.length)return [];
 for(let s=EARLY;s<=LATE+1e-9;s+=STEP){const m=misfit(places,s,beat,PLACE*(strict?STRICT:1))+SHIFT*(s-USUAL)**2;if(m<best){best=m;shift=s;}}
 return places.map(x=>x-shift);
}
// Without a beat: `times` in seconds. The first tap is the first box, and what counts is the rhythm. So the speed that fits
// best is taken, rather one near the song's, and rather one that has room in the `room` boxes that are left.
export function onItsOwn(times,stepSeconds,beat,room=Infinity,strict=false){
 let best=Infinity,found=times.map(()=>0);if(times.length<2)return found;
 for(let k=0;k<SPEEDS;k++){
  const by=FAST*(SLOW/FAST)**(k/(SPEEDS-1)),places=times.map(t=>(t-times[0])/(stepSeconds*by)),cost=SPEED*Math.log2(by)**2+OVER*places.filter(x=>Math.round(x)>=room).length/places.length;
  // The first tap can be a little off as well, and it stays the first box all the same.
  for(const s of [-.2,-.1,0,.1,.2]){const m=misfit(places,s,beat,ALONE*(strict?STRICT:1))+SHIFT*s*s+cost;if(m<best){best=m;found=places.map(x=>x-s);}}
 }
 return found;
}
// Where the taps go. `size` is a bar on the screen, `length` the whole part. `by` moves them by whole boxes, around within the
// bars that were tapped in. Gives [{box,start}], one for each box. Looser keeps how late a tap was, an early one is put right.
export function toBoxes(places,{how=1,by=0,size,length,beat}){
 const grid=how||beat%2?1:beat>2?beat/2:beat,wrap=x=>((x%length)+length)%length,found=new Map();if(!places.length)return [];
 const all=places.map(x=>{const box=Math.round(x/grid)*grid;return {box:wrap(box),late:how===2?Math.min(.45,Math.max(0,x-box)):0};});
 const bars=all.map(q=>Math.floor(q.box/size)),low=Math.min(...bars)*size,span=Math.min(length,(Math.max(...bars)+1)*size)-low;
 for(const {box,late} of all){const to=low+(((box-low+by)%span)+span)%span;if(!found.has(to))found.set(to,{box:to,start:to+late});}
 return [...found.values()].sort((a,b)=>a.box-b.box);
}
