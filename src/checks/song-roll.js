// Clankbox 1.3: the whole song in the Piano Roll. It shows what is heard, edits nothing, and leads to the pattern.
import {calm} from './calm.js';
import {Project,createProject,makeChannel,makePattern,patternClip,pianoNote,toDocument} from '../core/project.js';
import {splitAt} from '../core/clips.js';
import {songNotes} from '../core/song-notes.js';
import {themeNames,useTheme} from '../theme.js';
import {engine} from '../engine/audio-engine.js';
import {$} from '../ui/dom.js';
import {displayed,dock,showDock} from '../ui/dock.js';
import {openRoll,patternHere,pitchScroll,roll,timeScroll} from '../ui/piano-roll.js';
import {songShown} from '../ui/song-roll.js';
import {timingOf} from '../ui/steps-or-notes.js';
import {editPlaylist} from '../ui/playlist.js';
import {bigSong} from './big-song.js';
import {busyFrames,said} from './smooth.js';

export async function songRollChecks({test,assert,nap,until,loadDocument,log}){
 const canvas=$('pianoCanvas'),kept={...dock},frame=()=>new Promise(ok=>requestAnimationFrame(()=>setTimeout(ok)));
 // Bass with notes and a kick with steps. A plays twice, the second time from its middle, B lies beside it.
 async function song(tempo=300){
  const p=createProject(true),bass=makeChannel('tripleOsc'),kick=makeChannel('kick'),a=makePattern('Verse',[bass,kick],16),b=makePattern('Break',[bass,kick],8);
  a.notes[bass.id]=[pianoNote(60,0,2),pianoNote(64,14,2),pianoNote(67,6,4),pianoNote(72,3,1)];b.notes[bass.id]=[pianoNote(48,1,3)];
  for(const i of [0,4])b.tracks[kick.id][i].on=true;
  p.channels=[bass,kick];p.patterns=[a,b];p.pattern=a.id;p.tempo=tempo;p.mode='song';p.loop=false;
  p.playlist.clips=[patternClip(a,0,0),{...patternClip(a,2,20),offset:8,length:20},{...patternClip(b,5,24),length:12}];
  const right=splitAt(p.playlist.clips[0],8,p);right.start=44;
  await loadDocument(toDocument(p,'Whole song',[]));showDock({mode:'single',first:'roll',second:'rack',active:'roll'});openRoll(Project.channels[0]);await nap(60);
  return Project.channels;
 }
 const x=t=>roll.gutter+t*roll.step-timeScroll.scrollLeft,y=k=>roll.ruler+(127.5-k)*roll.h-pitchScroll.scrollTop,middle=n=>[x(n.start+Math.min(n.length,1)/2),y(n.key)];
 const mouse=(type,at,button=0)=>{const r=canvas.getBoundingClientRect(),K=type==='dblclick'?MouseEvent:PointerEvent;canvas.dispatchEvent(new K(type,{clientX:r.left+at[0],clientY:r.top+at[1],button,buttons:type==='pointerup'?0:1,pointerId:5,bubbles:true,cancelable:true}));};
 const stroke=(from,to=from,button=0)=>{const old=canvas.setPointerCapture;canvas.setPointerCapture=()=>{};try{mouse('pointerdown',from,button);if(to!==from)mouse('pointermove',to);mouse('pointerup',to,button);}finally{canvas.setPointerCapture=old;}};
 const key=(k,more={})=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key:k,code:k===' '?'Space':k,bubbles:true,cancelable:true,...more}));
 const music=()=>JSON.stringify([Project.patterns,Project.channels,Project.playlist.clips]);
 await test('Clankbox 1.3 · live · the song view shows every note where the engine plays it, moved, split and looped',async()=>{
  try{
   const [bass,kick]=await song(240);$('rollWhole').click();const heard={[bass.id]:[],[kick.id]:[]},olds=[bass,kick].map(c=>{const inst=engine.instruments.get(c.id),own=inst.trigger;inst.trigger=function(k,v,time,length){heard[c.id].push([time,k,length]);return own.apply(this,arguments);};return [inst,own];});
   engine.play();const zero=engine.anchor;
   try{await until(()=>!engine.playing,'the song did not end',14000);}finally{for(const [inst] of olds)delete inst.trigger;for(const [inst,own] of olds)if(!inst.trigger)inst.trigger=own;}
   const notes=songNotes(timingOf).notes,step=engine.stepSeconds,sort=l=>l.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
   for(const c of [bass,kick]){
    const shown=sort(notes.get(c.id).map(n=>[n.start,n.key,n.length])),played=sort(heard[c.id].map(([t,k,l])=>[(t-zero)/step,k,l/step]));
    assert(shown.length>4===(c===bass)&&shown.length===played.length,c.name+': '+shown.length+' shown, '+played.length+' played');
    shown.forEach((n,i)=>assert(Math.abs(n[0]-played[i][0])<.05&&n[1]===played[i][1]&&(c===kick||Math.abs(n[2]-played[i][2])<.05),c.name+': shown '+n+', played '+played[i]));
   }
   assert(songShown().length===notes.get(bass.id).length,'the view has another list');
  }finally{engine.halt();showDock(kept);}
 });
 await test('Clankbox 1.3 · the song view is never opened by surprise and changes nothing in the song',async()=>{
  try{
   const [bass,kick]=await song();assert(!roll.whole&&$('rollOne').classList.contains('on')&&!$('rollWhole').classList.contains('on'),'it opened as the whole song');
   $('rollWhole').click();await calm(40);assert(roll.whole&&!$('drawNotes').offsetParent&&!$('noteLane').offsetParent&&!$('rollPattern').offsetParent,'tools that edit are still there');
   const before=music(),edits=Project.history.past.length,n=songShown().find(n=>n.key===67);
   stroke(middle(n));stroke(middle(n),[middle(n)[0]+60,middle(n)[1]+30]);stroke([x(12),y(62)]);stroke([x(12),y(62)],[x(16),y(62)]);stroke(middle(n),middle(n),2);
   for(const k of ['Delete','Backspace','q','ArrowUp','ArrowDown'])key(k);for(const k of ['a','b','c','v'])key(k,{ctrlKey:true});key('Delete');
   assert(music()===before&&Project.history.past.length===edits,'the song changed');assert(roll.whole,'a click left the view');
   // Everything that asks for a pattern shows a pattern, and so does another song.
   openRoll(kick);assert(!roll.whole,'a channel opened in the song view');$('rollWhole').click();await song();assert(!roll.whole&&roll.ruler===18,'the next song kept the view');
  }finally{engine.halt();showDock(kept);}
 });
 await test('Clankbox 1.3 · a double-click on a note of the song opens its pattern with that note chosen and in sight',async()=>{
  try{
   const [bass,kick]=await song();
   for(const [c,at] of [[bass,20+22-16],[bass,25],[bass,33],[kick,28]]){
    openRoll(c);$('rollWhole').click();await nap(50);const n=songShown().find(n=>n.start===at);assert(n,'no note at '+at+': '+songShown().map(n=>n.start));
    const [px,py]=middle(n);assert(px>roll.gutter&&py>roll.ruler&&py<canvas.clientHeight,'the note is out of sight');mouse('dblclick',[px,py]);await calm(50);
    assert(!roll.whole&&displayed===n.pattern.id&&roll.selection.size===1&&roll.selection.has(n.id),'opened '+patternHere().name+' with '+[...roll.selection]);
    const there=[x(n.at+.4),y(n.key)];assert(there[0]>roll.gutter&&there[0]<canvas.clientWidth&&there[1]>roll.ruler&&there[1]<canvas.clientHeight,'its place is out of sight');
   }
   // By keyboard: the arrows go from note to note, Enter opens. Enter without a note stops, as everywhere.
   openRoll(bass);$('rollWhole').focus();$('rollWhole').click();await nap(40);key('ArrowRight');key('ArrowRight');key('ArrowRight');key('ArrowLeft');const second=songShown()[1];key('Enter');await calm(40);
   assert(!roll.whole&&roll.selection.has(second.id),'Enter opened '+[...roll.selection]+' in place of '+second.id);
  }finally{engine.halt();showDock(kept);}
 });
 await test('Clankbox 1.3 · the song view follows the Timeline, mute, Undo and the Beat Grid at once',async()=>{
  try{
   const [bass,kick]=await song();$('rollWhole').click();await nap(40);const count=()=>songShown().length,all=count();
   editPlaylist('Mute',()=>{Project.playlist.tracks[2].mute=true;});await frame();await frame();const less=count();assert(less<all,'a muted track is still there');
   document.querySelector('[data-history="Undo"]').click();await frame();await frame();assert(count()===all,'Undo left '+count()+' of '+all);
   editPlaylist('Move',()=>{Project.playlist.clips[2].start=80;});await frame();await frame();assert(songShown().some(n=>n.start===81)&&x(81)<canvas.clientWidth,'the moved clip is not in sight');
   $('rollChannel').value=String(kick.id);$('rollChannel').dispatchEvent(new Event('change'));await frame();const hits=count();assert(hits===3,'the kick has '+hits);
   showDock({mode:'rows',first:'rack',second:'roll',active:'rack'});$('rollWhole').click();await nap(60);$('pattern').value=String(Project.patterns[1].id);$('pattern').dispatchEvent(new Event('change'));await nap(60);
   const box=$('track'+kick.id).children[2],r=box.getBoundingClientRect(),press=type=>box.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,button:0,buttons:type==='pointerup'?0:1,pointerId:1,clientX:r.left+3,clientY:r.top+3}));$('track'+kick.id).setPointerCapture=box.setPointerCapture=()=>{};press('pointerdown');press('pointerup');await frame();await frame();
   assert(roll.whole&&count()===5,'a new step does not show: '+count());
  }finally{engine.halt();showDock(kept);}
 });
 await test('Clankbox 1.3 · live · the play line of the song view goes with the song, and the page turns with it only while it is in sight',async()=>{
  try{
   await song();$('rollWhole').click();for(let i=0;i<9;i++)$('zoomIn').click();await nap(40);
   const wide=()=>canvas.clientWidth-roll.gutter,line=()=>x(engine.at(engine.ctx.currentTime));assert(roll.step*56>wide()*1.5,'not zoomed in');timeScroll.scrollLeft=0;await nap(30);
   engine.play();await until(()=>timeScroll.scrollLeft>0,'the page did not turn',9000);await calm(60);assert(line()>=roll.gutter-2&&line()<=canvas.clientWidth+2,'the line is out of sight at '+line());
   const ink=$('rollCursor').getContext('2d').getImageData(0,0,$('rollCursor').width,$('rollCursor').height).data;let drawn=0;for(let i=3;i<ink.length;i+=4)drawn+=ink[i]>0;assert(drawn>100,'no line is drawn');
   // Somebody looks at another place: the view stays there.
   timeScroll.scrollLeft=0;await nap(500);assert(timeScroll.scrollLeft===0,'the page was taken away');engine.halt();
   // The ruler plays from there, in Song.
   $('pat').click();await nap(40);const to=8;stroke([x(to)+1,8]);assert(Project.mode==='song'&&Math.abs(engine.position-to)<.01&&!engine.playing,'the ruler went to '+engine.position);
  }finally{engine.halt();showDock(kept);}
 });
 await test('Clankbox 1.3 · live · the song view stays smooth with the big song while it plays',async()=>{
  try{
   await loadDocument(toDocument(bigSong(),'Big song',[]));showDock({mode:'single',first:'roll',second:'rack',active:'roll'});openRoll(Project.channels[16]);await nap(300);
   let t=performance.now();songNotes(timingOf);const read=performance.now()-t;t=performance.now();$('rollWhole').click();const open=performance.now()-t;
   engine.play();await nap(500);const seen=new Set(),play=await busyFrames(async()=>{const end=performance.now()+5000;while(performance.now()<end){seen.add(displayed);await nap(40);}});
   const move=await busyFrames(async()=>{for(let i=0;i<6;i++)$('zoomIn').click();for(let i=0;i<40;i++){timeScroll.scrollLeft=i*60;await frame();}});
   log('1.3 the whole song: notes',[...songNotes(timingOf).notes.values()].reduce((n,l)=>n+l.length,0),'read, ms',+read.toFixed(1),'open',+open.toFixed(1),'playing',said(play),'scrolling',said(move));
   assert(seen.size>1&&engine.playing,'the pattern did not change');assert(said(play).p95<20,'playing keeps the page busy for '+said(play).p95+' ms');assert(said(move).p95<34,'scrolling keeps the page busy for '+said(move).p95+' ms');
  }finally{engine.halt();showDock(kept);}
 });
 await test('Clankbox 1.3 · clips and notes stand out from the ground of the song view in every theme',async()=>{
  try{
   await song();$('rollWhole').click();
   for(const theme of themeNames){
    useTheme(theme);await frame();await frame();const g=canvas.getContext('2d'),k=canvas.width/canvas.clientWidth,at=(px,py)=>[...g.getImageData(Math.round(px*k),Math.round(py*k),1,1).data].slice(0,3).join();
    const n=songShown()[0],there=[x(n.start+n.length*.8),y(n.key)+roll.h*.25];assert(at(...there)!==at(there[0],y(n.key+1)+roll.h*.25),theme+': a note looks like its row');
    assert(at(x(6),20)!==at(x(6),4),theme+': the clip has no colour');
   }
  }finally{useTheme(themeNames[0]);showDock(kept);}
 });
}
