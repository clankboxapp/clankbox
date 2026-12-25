// The notes of a channel in the Beat Grid: a lane in place of the buttons, or
// below them while a channel holds both.
import {blend,colors,corners,fade} from '../theme.js';
import {clamp} from '../core/math.js';
import {inside} from '../core/steps-or-notes.js';
import {$,canvas2d,el} from './dom.js';

// Height of a bar, from a dense chord to a part that plays one note at a time.
const BAR={least:3,most:9};
// Pixels between the lane's edge and the outer notes, and per semitone at most.
const EDGE=5,SEMITONE=5;
// How much darker a note is while it plays, here and in the Piano Roll.
export const PLAYED=.34;
const boxes=new Map();
let position=null;
// Distance between two steps, read once for all rows.
export function stepWidth(){
 // offsetLeft has whole pixels only, and half a pixel per step adds up over a row.
 const [a,b]=$('marks').children;return b?b.getBoundingClientRect().left-a.getBoundingClientRect().left:0;
}
export function noteView(c,p,kind){
 const canvas=el('canvas'),head=el('i','noteHead');head.hidden=true;
 canvas.repaint=()=>drawView(c.id);boxes.set(c.id,{c,p,kind,canvas,head,lit:''});return [canvas,head];
}
export const forgetView=id=>boxes.delete(id);
export function clearViews(){boxes.clear();}
// How many rows have a lane of their own, and how many have one below their steps.
export function laneRows(){let notes=0,both=0;for(const box of boxes.values())if(box.kind==='both')both++;else notes++;return {notes,both};}
const sounding=(notes,at)=>at===null?'':notes.flatMap((n,i)=>n.start<=at&&at<n.start+n.length?[i]:[]).join();
// Where each key stands in a lane of `h` pixels, and how tall the bars are: as tall
// as they can be without touching a note that sounds at the same time. A part with
// a narrow range stays together in the middle.
export function laneLayout(notes,h){
 const list=[...notes].sort((a,b)=>a.start-b.start),keys=[...new Set(notes.map(n=>n.key))].sort((a,b)=>b-a);
 // For each key the higher ones that sound together with it.
 const above=new Map(keys.map(k=>[k,new Set()])),span=keys[0]-keys.at(-1);let near=Infinity;
 for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length&&list[j].start<list[i].start+list[i].length;j++){
  const high=Math.max(list[i].key,list[j].key),low=Math.min(list[i].key,list[j].key);
  if(high!==low){above.get(low).add(high);near=Math.min(near,high-low);}
 }
 const single=near===Infinity,room=h-2*EDGE,unit=Math.min(room/(span+(single?3:near)),SEMITONE);
 const bar=single?BAR.most:clamp(near*unit-3,BAR.least,BAR.most);
 // Pitch decides the place. Where that is too close, notes of one chord move a pixel apart.
 const place=unit=>{
  const at=new Map();let last=null;
  for(const k of keys){
   let y=last===null?0:at.get(last)+(last-k)*unit;
   for(const other of above.get(k))y=Math.max(y,at.get(other)+bar+2);
   at.set(k,y);last=k;
  }
  return at;
 };
 const low=keys.at(-1);let least=0,most=single?Math.min((room-bar)/(span||1),SEMITONE):unit,at=place(most);
 if(at.get(low)>room-bar+.01)for(let i=0;i<12;i++){
  const half=(least+most)/2;at=place(half);
  if(at.get(low)>room-bar)most=half;else least=half;
 }
 at=place(at.get(low)>room-bar+.01?least:most);
 // Too many notes at once for this height: the edges give way, then the gaps.
 const tall=at.get(low),fit=Math.min(1,(h-2-bar)/(tall||1)),top=(h-tall*fit-bar)/2;
 for(const [k,y] of at)at.set(k,top+y*fit);
 return {bar,at};
}
// Everything but the notes that sound. Kept as a picture, so that playing only
// copies it and darkens the few bars that sound.
function still(box,step,w,h,list){
 const {c,p}=box,before=box.still,dpr=devicePixelRatio;
 const same=before&&before.p===p&&before.color===c.color&&before.night===colors.night&&before.step===step&&before.w===w&&before.h===h&&before.size===p.length&&before.dpr===dpr&&
  before.list.length===list.length&&before.list.every((n,i)=>{const m=list[i];return n.start===m.start&&n.length===m.length&&n.key===m.key&&n.velocity===m.velocity;});
 if(same)return before;
 const canvas=before?.canvas??document.createElement('canvas');canvas.width=box.canvas.width;canvas.height=box.canvas.height;
 const g=canvas.getContext('2d'),bars=[];g.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
 // A wash of the channel's colour, darker in every second group of four steps.
 for(let i=0;i<p.length;i+=4){
  g.fillStyle=blend(c.color,colors.night,i%8?.1:.17);
  const x=i?Math.round(i*step)-1:0;g.fillRect(x,0,Math.ceil(4*step)+1,h);
 }
 g.fillStyle=blend(c.color,colors.night,.34);for(let i=4;i<p.length;i+=4)g.fillRect(Math.round(i*step)-2,0,1,h);
 if(list.length){
  const {bar,at}=laneLayout(list,h),start=blend(colors.text,c.color,.65),fills=new Map();
  for(const n of list){
   const x=n.start*step+1,y=at.get(n.key),long=Math.max(3,Math.min(n.length*step-5,w-x-1));bars.push([x,y,long,bar]);
   // Loud notes are bright. Soft ones stay readable.
   const loud=Math.round(20*Math.min(1,n.velocity));if(!fills.has(loud))fills.set(loud,blend(c.color,colors.night,.72+.28*loud/20));
   g.fillStyle=fills.get(loud);g.beginPath();g.roundRect(x,y,long,bar,Math.min(corners.small,bar/2));g.fill();
   if(long>7){g.fillStyle=start;g.beginPath();g.roundRect(x,y,3,bar,Math.min(1.5,bar/2));g.fill();}
  }
 }
 return box.still={canvas,bars,list:list.map(({start,length,key,velocity})=>({start,length,key,velocity})),p,color:c.color,night:colors.night,step,w,h,size:p.length,dpr};
}
export function drawView(id,step=stepWidth(),pattern=null){
 const box=boxes.get(id);
 if(!box||!step)return;
 if(pattern)box.p=pattern;
 const {c,p,canvas}=box,w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const g=canvas2d(canvas,w,h),notes=p.notes[c.id].filter(n=>inside(p,n)),{canvas:picture,bars}=still(box,step,w,h,notes);
 box.lit=sounding(notes,position);g.drawImage(picture,0,0,w,h);
 if(!box.lit)return;
 g.fillStyle=fade(colors.night,PLAYED);
 for(const i of box.lit.split(',')){const [x,y,long,bar]=bars[i];g.beginPath();g.roundRect(x,y,long,bar,Math.min(corners.small,bar/2));g.fill();}
}
export function drawViews(){
 if(!boxes.size)return;
 const step=stepWidth();for(const id of boxes.keys())drawView(id,step);
}
// Every frame while a song plays. `at` is the place in the shown pattern, or null.
export function moveViews(at){
 if(at===position&&at===null||!boxes.size){position=at;return;}
 position=at;let step=null;
 for(const [id,box] of boxes){
  box.head.hidden=at===null;
  if(at!==null){step??=stepWidth();box.head.style.transform='translateX('+(at*step).toFixed(1)+'px)';}
  if(sounding(box.p.notes[box.c.id]?.filter(n=>inside(box.p,n))??[],at)!==box.lit)drawView(id,step??stepWidth());
 }
}
