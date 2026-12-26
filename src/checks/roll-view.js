// Clankbox 1.1, stage 5: what the owner wished for the Piano Roll. An empty place moves the view up and down,
// a note that plays is a little darker, and the roll opens with the whole pattern in sight.
import {calm} from './calm.js';
import {Project,createProject,makeChannel,makePattern,pianoNote,toDocument} from '../core/project.js';
import {themeNames,useTheme} from '../theme.js';
import {engine} from '../engine/audio-engine.js';
import {$} from '../ui/dom.js';
import {dock,showDock,showPane} from '../ui/dock.js';
import {drawRoll,notesChanged,openRoll,patternHere,pitchScroll,roll,snapUnit,timeScroll,zoomRoll} from '../ui/piano-roll.js';

export async function rollViewChecks({test,assert,nap,until,loadDocument}){
 const canvas=$('pianoCanvas'),notes=()=>patternHere().notes[Project.channels[0].id],song=async(length,list=[])=>{
  const p=createProject(true),c=makeChannel('tripleOsc'),q=makePattern('Roll',[c],length);q.notes[c.id]=list.map(n=>pianoNote(...n));
  p.channels=[c];p.patterns=[q];p.pattern=q.id;p.playlist.clips=[];await loadDocument(toDocument(p,'Roll',[]));$('noteSnap').value='line';$('chord').value='Single';$('magnet').checked=false;roll.lastLength=null;
 };
 const x=t=>roll.gutter+t*roll.step-timeScroll.scrollLeft,y=k=>roll.ruler+(127.5-k)*roll.h-pitchScroll.scrollTop;
 const mouse=(type,at)=>{const r=canvas.getBoundingClientRect();canvas.dispatchEvent(new PointerEvent(type,{clientX:r.left+at[0],clientY:r.top+at[1],button:0,buttons:type==='pointerup'?0:1,pointerId:4,bubbles:true,cancelable:true}));};
 const stroke=async(from,...to)=>{const old=canvas.setPointerCapture;canvas.setPointerCapture=()=>{};try{mouse('pointerdown',from);for(const at of to)if(typeof at==='number')await nap(at);else mouse('pointermove',at);mouse('pointerup',to.findLast(Array.isArray)??from);}finally{canvas.setPointerCapture=old;}};
 const layouts=[['single','roll','rack'],['rows','rack','roll'],['cols','rack','roll']],kept={...dock},lay=([mode,first,second])=>showDock({mode,first,second,active:'roll'});
 const pixel=(c,px,py)=>[...c.getContext('2d').getImageData(Math.round(px*c.width/c.clientWidth),Math.round(py*c.height/c.clientHeight),1,1).data];
 await test('Clankbox 1.1 · in the Piano Roll a drag up or down on an empty place moves the view, and everything else is a note',async()=>{
  try{
   for(const layout of layouts){
    await song(16);lay(layout);openRoll(Project.channels[0]);$('drawNotes').click();await nap(60);const where=layout[0]+': ',at=[x(4.5),y(60)],edits=Project.history.past.length,hit=engine.hit;let heard=0;
    engine.hit=function(...a){heard++;return hit.apply(this,a);};
    try{
     let top=pitchScroll.scrollTop;await stroke(at,[at[0]+1,at[1]+8],[at[0]+4,at[1]+30],[at[0]+60,at[1]+40]);
     assert(!notes().length&&!heard&&Project.history.past.length===edits,where+'a drag down made a note');assert(Math.abs(pitchScroll.scrollTop-(top-40))<1.5,where+'the view went from '+top+' to '+pitchScroll.scrollTop);
     pitchScroll.scrollTop=top;drawRoll();
     // In doubt it is a note, and so it stays although the hand goes up afterwards.
     await stroke(at,[at[0]+6,at[1]+7],[at[0]+2.6*roll.step,at[1]-60]);assert(notes().length===1&&heard===1&&Math.abs(notes()[0].length-4)<1.01&&notes()[0].length>1&&notes()[0].key===60,where+'a drag to the side made '+JSON.stringify(notes()));assert(pitchScroll.scrollTop===top,where+'and moved the view');
     assert(Project.history.past.length===edits+1,where+(Project.history.past.length-edits)+' undo steps');
     await stroke([x(10.1),y(64)]);assert(notes().length===2&&notes()[1].start===10&&heard===2,where+'a click');
     // A press that rests is a note while the button is still down.
     const lie=[x(13.5),y(62)],old=canvas.setPointerCapture;canvas.setPointerCapture=()=>{};
     try{mouse('pointerdown',lie);assert(notes().length===2,where+'the note came at once');await until(()=>notes().length===3,where+'a press that rests',1000);mouse('pointermove',[lie[0],lie[1]+50]);mouse('pointerup',lie);}finally{canvas.setPointerCapture=old;}
     assert(pitchScroll.scrollTop===top&&notes().length===3,where+'a note that turned into a move');
     // A note that is there moves as before.
     top=pitchScroll.scrollTop;const n=notes()[1];await stroke([x(n.start)+roll.step*.3,y(64)],[x(n.start)+roll.step*.3,y(62)],[x(n.start)+roll.step*.3,y(61)]);assert(notes().some(m=>m.id===n.id&&m.key===61)&&pitchScroll.scrollTop===top,where+'an old note did not move');
    }finally{engine.hit=hit;}
   }
  }finally{showDock(kept);}
 });
 await test('Clankbox 1.1 · live · a note that plays keeps its colour and is a little darker, in every theme, in the Piano Roll and in the Beat Grid',async()=>{
  try{
   await song(16,[[60,0,16]]);showDock({mode:'rows',first:'rack',second:'roll',active:'roll'});openRoll(Project.channels[0]);Project.loop=true;await nap(60);
   const box=()=>$('row'+Project.channels[0].id).querySelector('.noteBox canvas');
   for(const theme of themeNames){
    engine.halt();useTheme(theme);await nap(60);notesChanged();await nap(40);
    const strip=()=>{const c=box();return pixel(c,c.clientWidth*.6,c.clientHeight/2);},spot=[x(12.3),y(60)],still=strip(),note=pixel(canvas,...spot),over=()=>pixel($('rollCursor'),...spot);
    assert(over()[3]===0,theme+': a dark note while nothing plays');engine.play();await until(()=>strip().join()!==still.join()&&over()[3]>0,theme+': nothing changes while the note plays',4000);
    const now=strip(),sum=c=>c[0]+c[1]+c[2],part=sum(now)/sum(still);assert(part>.5&&part<.92,theme+': the strip has '+part+' of its light');
    const o=over(),mixed=[0,1,2].map(i=>note[i]*(1-o[3]/255)+o[i]*o[3]/255),p=sum(mixed)/sum(note);assert(p>.5&&p<.92,theme+': the note in the roll has '+p+' of its light');
    const hue=([r,g,b])=>Math.atan2(Math.sqrt(3)*(g-b),2*r-g-b)*180/Math.PI,apart=(a,b)=>Math.abs((hue(a)-hue(b)+540)%360-180);assert(apart(now,still)<12&&apart(mixed,note)<12,theme+': another colour '+[apart(now,still),apart(mixed,note)]);
   }
   engine.halt();
  }finally{engine.halt();useTheme(themeNames[0]);showDock(kept);}
 });
 await test('Clankbox 1.1 · the Piano Roll opens with the whole pattern and two octaves in sight, until somebody zooms',async()=>{
  const room=()=>$('rollSurface').clientHeight-roll.ruler,wide=()=>$('rollSurface').clientWidth-roll.gutter,middle=()=>127.5-(pitchScroll.scrollTop+room()/2)/roll.h;
  try{
   for(const length of [16,32,64,256])for(const layout of layouts){
    await song(length,length===32?[]:[[48,0,2],[72,length-2,2]]);lay(layout);openRoll(Project.channels[0]);await nap(60);const where=length+' steps, '+layout[0]+': ';
    assert(roll.step*length<=wide()+1||Math.abs(roll.step-11)<.1,where+'a step is '+roll.step+' px of '+wide());assert(roll.step>=10.9,where+roll.step+' px');assert(timeScroll.scrollLeft===0,where+'not at the start');assert(snapUnit()<=1,where+'a click lands on '+snapUnit());
    assert(room()/roll.h>=23.9||roll.h===7,where+room()/roll.h+' rows');
    if(length===32)assert(Math.abs(middle()-60)<1.1,where+'the middle is '+middle());
    // A page of checks can be too low for all of them.
    else if(room()>=27*7&&roll.step*length<=wide())for(const k of [48,72])assert(y(k)-roll.h/2>=roll.ruler-1&&y(k)+roll.h/2<=roll.ruler+room()+1,where+'key '+k+' at '+y(k)+' of '+room());
   }
   // By hand it stays, through another layout as well. The next song starts afresh.
   await song(64,[[60,0,2]]);lay(layouts[0]);openRoll(Project.channels[0]);await nap(60);zoomRoll(2.5);zoomRoll(1.5,true);await nap(30);const zoom=roll.zoom,h=roll.h;
   lay(layouts[1]);await calm(60);assert(Math.abs(roll.zoom-zoom)<1e-6&&roll.h===h,'another layout changed the zoom to '+[roll.zoom,roll.h]);showPane('rack');showPane('roll');await calm(40);assert(Math.abs(roll.zoom-zoom)<1e-6,'opening it again');
   await song(64,[[60,0,2]]);lay(layouts[0]);openRoll(Project.channels[0]);await calm(60);assert(roll.step*64<=wide()+1,'the next song kept the zoom');
  }finally{showDock(kept);}
 });
}
