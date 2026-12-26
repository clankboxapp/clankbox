// Phase 28.1: how long a big song keeps the page busy with drawing.
import {calm} from './calm.js';
import {Project,toDocument} from '../core/project.js';
import {bigSong} from './big-song.js';
import {engine,maxSchedulerLate,setMaxSchedulerLate} from '../engine/audio-engine.js';
import {$} from '../ui/dom.js';
import {displayed,showPane} from '../ui/dock.js';
import * as rack from '../ui/rack.js';

// Runs `work` and tells how long each frame kept the page busy, from its first
// script to the end of its painting.
export async function busyFrames(work){
 const own=window.requestAnimationFrame,times=[],channel=new MessageChannel();let start=0,frame=null;
 channel.port1.onmessage=()=>times.push(performance.now()-start);
 window.requestAnimationFrame=fn=>own.call(window,now=>{if(frame!==now){frame=now;start=performance.now();channel.port2.postMessage(0);}fn(now);});
 try{await work();}finally{window.requestAnimationFrame=own;await new Promise(ok=>setTimeout(ok,60));channel.port1.close();}
 return times;
}
const at=(sorted,part)=>sorted[Math.min(sorted.length-1,Math.floor(sorted.length*part))];
export function said(times){const s=[...times].sort((a,b)=>a-b);return {frames:s.length,usual:+at(s,.5).toFixed(1),p95:+at(s,.95).toFixed(1),p99:+at(s,.99).toFixed(1),worst:+s.at(-1).toFixed(1)};}

export const screens={'Beat Grid':'rack','Piano Roll':'roll',Timeline:'arrange',Mixer:'mixer'};
const pick=id=>{$('pattern').value=String(id);$('pattern').dispatchEvent(new Event('change'));};
export async function smoothChecks({test,assert,nap,until,loadDocument,log}){
 await test('Phase 28.1 · W25 another pattern shows what a newly built Beat Grid shows',async()=>{
  const song=bigSong();song.mode='pat';
  // Velocities between two whole percentages, a longer pattern and a channel that changes from notes to steps.
  song.patterns[2].tracks[song.channels[0].id].forEach((s,i)=>{s.on=i%3>0;s.velocity=.5+i/1000;});
  song.patterns[3].notes[song.channels[20].id]=[];song.patterns[3].tracks[song.channels[20].id][5].on=true;
  await loadDocument(toDocument(song,'Big song',[]));showPane('rack');await nap(100);
  const picture=()=>$('graph').toDataURL(),grid=()=>$('rows').cloneNode(true),button=()=>$('track'+Project.channels[0].id).children[0];
  for(const p of [1,2,3,0,5]){
   const first=button();
   pick(Project.patterns[p].id);await until(()=>!rack.stepsWaiting?.(),'steps still wait');await calm(60);
   assert(displayed===Project.patterns[p].id&&button()===first,'the buttons were built again');
   const quick=[grid(),picture()];rack.renderRack();await nap(60);const built=[grid(),picture()];
   assert(quick[0].isEqualNode(built[0]),'pattern '+(p+1)+' differs from a new grid');assert(quick[1]===built[1],'the graph of pattern '+(p+1)+' differs');
   pick(Project.patterns[p?0:1].id);pick(Project.patterns[p].id);await until(()=>!rack.stepsWaiting?.(),'steps still wait');await calm(60);
   assert(grid().isEqualNode(built[0]),'two quick changes left old steps');
  }
 });
 await test('Phase 28.1 · W25 a change of pattern does not hold up a big song',async()=>{
  const song=bigSong();song.tempo=300;await loadDocument(toDocument(song,'Big song',[]));showPane('rack');await nap(300);
  const worst=[];engine.play();
  try{
   await nap(400);
   while(worst.length<3){const id=displayed;const times=await busyFrames(async()=>{await until(()=>displayed!==id,'the pattern did not change',6000);await nap(150);});worst.push(Math.max(...times));}
  }finally{engine.halt();}
  worst.sort((a,b)=>a-b);log('28.1 a change of pattern, ms',worst.map(Math.round));assert(worst[1]<50,'a change of pattern takes '+Math.round(worst[1])+' ms');
 });
 for(const [name,pane] of Object.entries(screens))await test('Phase 28.1 · W25 drawing time of a big song in the '+name,async()=>{
  const song=bigSong();await loadDocument(toDocument(song,'Big song',[]));showPane(pane);await nap(300);
  // Notes in view: the first channel with notes.
  $('row'+Project.channels[16].id).querySelector('.left').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
  const before=maxSchedulerLate,frame=()=>new Promise(ok=>requestAnimationFrame(()=>setTimeout(ok)));
  try{
   // Playing: 9 seconds hold two or three changes of pattern.
   engine.play();await nap(700);setMaxSchedulerLate(0);const seen=new Set();
   const play=await busyFrames(async()=>{const end=performance.now()+9000;while(performance.now()<end){seen.add(displayed);await nap(50);}});
   log('W25 '+name+' playing, ms',said(play),'late',+maxSchedulerLate.toFixed(1),'patterns',seen.size);
   assert(engine.playing&&seen.size>1,'the patterns did not change');
   // Another pattern, opened by hand while the song plays in Pattern mode.
   $('pat').click();await nap(300);if(!engine.playing)engine.play();setMaxSchedulerLate(0);
   const opened=[];for(const p of [1,2,3,4,5]){
    const t=performance.now();$('pattern').value=String(Project.patterns[p].id);$('pattern').dispatchEvent(new Event('change'));const own=performance.now()-t;
    opened.push(+(own+Math.max(...await busyFrames(async()=>{await frame();await frame();}))).toFixed(1));await nap(250);
   }
   log('W25 '+name+' opening a pattern, ms',opened,'late',+maxSchedulerLate.toFixed(1));setMaxSchedulerLate(0);
   // Editing: 40 moves of the pointer.
   const box=pane==='rack'?$('track'+Project.channels[0].id):pane==='roll'?$('pianoCanvas'):pane==='arrange'?$('plCanvas'):$('mixStrip3').querySelector('.fader,[role=slider]');
   const r=box.getBoundingClientRect(),x=r.left+r.width*.3,y=r.top+r.height*(pane==='rack'?.5:.45),moves=[],pointer=(type,i)=>new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:1,button:0,buttons:type==='pointerup'?0:1,clientX:x+(pane==='mixer'?0:i*4),clientY:y-(pane==='mixer'?i:0)});
   const capture=box.setPointerCapture,has=box.hasPointerCapture;box.setPointerCapture=()=>{};box.hasPointerCapture=()=>false;
   try{
    const first=pane==='rack'?box.children[Math.floor(box.children.length*.3)]:box;let t=performance.now();
    const frames=await busyFrames(async()=>{
     first.dispatchEvent(pointer('pointerdown',0));moves.push(performance.now()-t);await frame();
     for(let i=1;i<=40;i++){t=performance.now();box.dispatchEvent(pointer('pointermove',i));moves.push(performance.now()-t);await frame();}
     t=performance.now();box.dispatchEvent(pointer('pointerup',40));moves.push(performance.now()-t);await frame();await nap(100);
    });
    log('W25 '+name+' editing, ms','scripts',said(moves),'frames',said(frames),'late',+maxSchedulerLate.toFixed(1));
   }finally{delete box.setPointerCapture;delete box.hasPointerCapture;}
  }finally{engine.halt();setMaxSchedulerLate(Math.max(before,maxSchedulerLate));showPane('rack');}
 });
}
