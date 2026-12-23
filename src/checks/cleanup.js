// Phases 23.1 and 23.2: exports give their memory back, and notes hidden past the end of
// a shortened pattern stay away when a phrase makes it grow.
import {$} from '../ui/dom.js';
import {Project,createProject,newStep,patternClip,pianoNote,toDocument} from '../core/project.js';
import {AudioEngine,engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {commitEdit} from '../ui/history.js';
import {addChannel} from '../ui/rack.js';
import * as piano from '../ui/piano-roll.js';

export async function cleanupChecks({test,assert,nap,log,key,gesture,loadDocument}){
 const {roll}=piano,canvas=$('pianoCanvas'),close=()=>{if($('dialog').open)$('dialog').close();};
 const start=async()=>{
  await loadDocument(toDocument(createProject(true),'Phrase',[]));close();
  Project.playlist.clips=[];Project.mode='pat';
  for(const type of ['tripleOsc','fmDuo'])addChannel(type);
  close();
 };
 // Browsers free an offline context for certain only with its page.
 await test('Phase 23.1 · W8 exports render in a page of their own and always close it',async()=>{
  await start();
  const c=Project.channels.at(-2),p=Project.patterns[0];
  for(let i=0;i<p.length;i+=2)p.notes[c.id].push(pianoNote(60,i,1,.8));
  engine.invalidateScore();
  const pages=()=>document.querySelectorAll('iframe').length;
  let most=0;const watch=()=>{most=Math.max(most,pages());};
  assert(!pages(),'a page was open before');
  const buffer=await renderAudio('pattern',.1,watch);
  assert(most===1,'the render had '+most+' pages');assert(!pages(),'finished: page left');
  assert(buffer.getChannelData(0).some(x=>Math.abs(x)>.001),'the audio did not outlive its page');
  for(const stage of ['Preparing mixer','Scheduling events','Rendering mix']){
   const stop=new AbortController();let name='';
   try{await renderAudio('pattern',.1,(n,label)=>{if(label===stage)stop.abort();},{signal:stop.signal,parts:[],bits:16});}
   catch(e){name=e.name;}
   assert(name==='AbortError'&&!pages(),'cancelled at '+stage+': '+name+', pages '+pages());
  }
  const dispatch=AudioEngine.prototype.dispatch;let message='';
  AudioEngine.prototype.dispatch=()=>{throw Error('forced');};
  try{await renderAudio('pattern',.1);}catch(e){message=e.message;}finally{AudioEngine.prototype.dispatch=dispatch;}
  assert(message==='forced'&&!pages(),'failed: '+message+', pages '+pages());
 });
 // -------------------------------------------------------------------------
 const p=()=>piano.patternHere(),said=()=>$('toast').hidden?'':$('toast').textContent;
 const x=t=>roll.gutter+t*roll.step-piano.timeScroll.scrollLeft;
 const y=k=>roll.ruler+(127-k+.5)*roll.h-piano.pitchScroll.scrollTop;
 let c,other;
 const at=id=>p().notes[id].map(n=>n.key+'@'+n.start).sort().join();
 const state=()=>JSON.stringify([p().length,p().notes,p().tracks]);
 const length=n=>{[...$('lengths').children].find(b=>b.textContent===String(n)).click();close();};
 // 32 steps with a phrase at the start and old notes past step 16, cut to 16.
 const shortened=async(clips=false)=>{
  await start();[c,other]=Project.channels.slice(-2);const q=Project.patterns[0];
  for(const track of Object.values(q.tracks))while(track.length<32)track.push(newStep());
  q.length=32;
  q.notes[c.id]=[pianoNote(60,0,2,.8),pianoNote(64,4,2,.8),pianoNote(72,20,1,.8)];
  q.notes[other.id]=[pianoNote(55,2,2,.8),pianoNote(50,24,1,.8),pianoNote(50,28,1,.8)];
  q.length=16;for(const track of Object.values(q.tracks))track.length=16;
  if(clips)Project.playlist.clips=[patternClip(q,0,0)];
  engine.sync();piano.openRoll(c);roll.zoom=1;piano.zoomRoll(1);commitEdit('Set up');$('toast').hidden=true;
 };
 const exact=(before,after,label)=>{
  key('z');assert(state()===before,label+': undo is not exact');
  key('y');assert(state()===after,label+': redo is not exact');
 };
 await test('Phase 23.1 · W7 paste and repeat bring no hidden notes back',async()=>{
  for(const [label,go] of [['paste',()=>{key('a');key('c');roll.caret=16;key('v');}],['repeat',()=>{key('a');for(let i=0;i<2;i++)key('b');}]]){
   await shortened(true);let before=state();
   if(label==='repeat'){key('a');key('b');before=state();$('toast').hidden=true;key('b');}
   else go();
   assert(p().length>16,label+' did not grow the pattern: '+p().length);
   assert(!at(c.id).includes('72@20'),label+': the old note is back '+at(c.id));
   assert(at(other.id)==='55@2',label+': another channel '+at(other.id));
   assert(/3 hidden notes were removed/.test(said())&&/steps long/.test(said())&&/clips keep/.test(said()),label+' said '+said());
   exact(before,state(),label);
  }
 });
 await test('Phase 23.1 · W7 drawing past the end removes them and undo returns them',async()=>{
  await shortened();const before=state();
  roll.tool='draw';gesture(canvas,[x(18)+1,y(62)],[x(18)+1,y(62)]);
  assert(p().length===32&&at(c.id)==='60@0,62@18,64@4'&&at(other.id)==='55@2','drew '+p().length+' '+at(c.id)+' / '+at(other.id));
  assert(/3 hidden notes were removed/.test(said()),'said '+said());
  exact(before,state(),'draw');key('z');
  // A hidden note may not block the brush either.
  roll.tool='paint';p().notes[c.id].find(n=>n.key===72).key=62;p().notes[c.id].find(n=>n.start===20).start=18;
  gesture(canvas,[x(18)+1,y(62)],[x(18)+1,y(62)]);roll.tool='draw';
  assert(p().length===32&&at(c.id)==='60@0,62@18,64@4','painted '+p().length+' '+at(c.id));
 });
 await test('Phase 23.1 · W7 a longer length chosen by hand still brings them back',async()=>{
  await shortened();length(32);
  assert(p().length===32&&at(c.id)==='60@0,64@4,72@20'&&at(other.id)==='50@24,50@28,55@2','by hand '+p().length+' '+at(c.id)+' / '+at(other.id));
  assert(!/removed/.test(said()),'said '+said());
  // Growth with nothing hidden says nothing about it.
  await shortened(true);for(const list of Object.values(p().notes))list.splice(0,list.length,...list.filter(n=>n.start<16));
  key('a');key('c');roll.caret=16;key('v');
  assert(p().length>16&&!/removed/.test(said())&&/clips keep/.test(said()),'said '+said());
 });
 // Phase 23.2 --------------------------------------------------------------
 const has=(want,label)=>{
  assert(p().length===32&&at(c.id)===want&&at(other.id)==='55@2',label+' '+p().length+' '+at(c.id)+' / '+at(other.id));
  assert(/3 hidden notes were removed/.test(said())&&$('toast').parentNode===document.body,label+' said '+said());
 };
 const from=t=>[x(t)+3,y(64)];
 await test('Phase 23.2 · W9 moving, resizing and Ctrl-dragging bring no hidden notes back',async()=>{
  for(const [label,go,want] of [
   ['move',()=>gesture(canvas,from(4),[x(18)+3,y(64)]),'60@0,64@18'],
   ['resize',()=>gesture(canvas,[x(6)-2,y(64)],[x(20)-2,y(64)]),'60@0,64@4'],
   ['Ctrl-drag',()=>gesture(canvas,from(4),[x(18)+3,y(64)],{ctrlKey:true}),'60@0,64@18,64@4']]){
   await shortened();roll.tool='draw';const before=state();
   go();has(want,label);exact(before,state(),label);
  }
 });
 const edit=async values=>{
  canvas.dispatchEvent(new MouseEvent('dblclick',{clientX:canvas.getBoundingClientRect().left+from(values.at??4)[0],clientY:canvas.getBoundingClientRect().top+from(4)[1],bubbles:true}));
  assert($('dialog').open,'the note dialog did not open');
  for(const [name,value] of Object.entries(values.set))$('content').querySelector('[name='+name+']').value=value;
  // The close event can come late on a busy page.
  const closed=new Promise(done=>$('dialog').addEventListener('close',done,{once:true}));
  $('dialogFoot').firstChild.click();await closed;await nap(20);
 };
 await test('Phase 23.2 · W9 the note dialog brings no hidden notes back',async()=>{
  await shortened();const before=state();
  await edit({set:{start:18}});has('60@0,64@18','dialog');exact(before,state(),'dialog');
 });
 await test('Phase 23.2 · W9 an edit that reaches no further removes nothing',async()=>{
  // This note hangs over the end since the pattern was shortened.
  for(const [label,go] of [['click',()=>gesture(canvas,from(14),from(14))],['velocity',()=>edit({at:14,set:{velocity:.5}})]]){
   await shortened();roll.tool='draw';
   const n=p().notes[c.id].find(n=>n.key===64);n.start=14;n.length=4;piano.notesChanged();commitEdit('Hang over');
   await go();
   assert(at(c.id)==='60@0,64@14,72@20'&&at(other.id)==='50@24,50@28,55@2'&&!/removed/.test(said()),label+' '+p().length+' '+at(c.id)+' / '+at(other.id)+' '+said());
   log('Phase 23.2 overhanging note · '+label,'length '+p().length);
  }
 });
 await loadDocument(toDocument(createProject(true),'Blank',[]));close();
}
