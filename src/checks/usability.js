import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project} from '../core/project.js';
import {engine} from '../engine/audio-engine.js';
import {settings} from '../ui/instrument.js';
import {masterFader} from '../ui/transport.js';
import {writeProjectFile} from '../ui/projects.js';
import {effectMenu,mixerVisible,putEffect} from '../ui/mixer.js';
import {playlistVisible,songCanvas,songX,plX} from '../ui/playlist.js';
import {current} from '../ui/dock.js';
import {openRoll,patternHere,pitchScroll,roll,timeScroll,zoomRoll} from '../ui/piano-roll.js';

export async function usabilityChecks({test,nap,gesture,key,assert,verify}){
 await test('Phase 15 · ruler seeks, rejects short drags and clears the active region',async()=>{
  playlistVisible(true);await nap(80);$('clipSnap').value='1';plX.scrollLeft=0;
  const state=()=>JSON.stringify([Project.loop,Project.playlist.useRegion,Project.playlist.region]);
  const ruler=(l,r,y,shiftKey=false)=>gesture(songCanvas,[songX(l),y],[songX(r),y],{shiftKey});
  const initial=state();
  ruler(2,2,4);ruler(2,13,7);ruler(6,12,23);ruler(4,6,4,true);
  assert(state()===initial&&Math.abs(engine.position-12)<.1,'seek changed loop or failed to seek');
  ruler(4,16,8,true);assert(!$('clearRegion').hidden,'no active indicator');
  const active=state();ruler(20,20,5);ruler(8,14,24);ruler(8,10,6,true);
  assert(active===state(),'active region changed');
  $('clearRegion').click();assert(Project.loop&&!Project.playlist.useRegion&&$('clearRegion').hidden,'clear region');
 });
 await test('Phase 15 · browser save label and both portable file paths',async()=>{
  assert(/browser/i.test($('saveNow').textContent)&&$('saveFile').onclick,'save buttons');
  let saved,closed=false;
  await writeProjectFile('Picker',async({suggestedName})=>({name:suggestedName,createWritable:async()=>({
   write:async b=>saved=JSON.parse(await b.text()),close:async()=>closed=true
  })}));
  assert(closed&&saved.version===9&&saved.name==='Picker','picker write');
  let file;
  await writeProjectFile('Fallback',null,(blob,name)=>file={blob,name});
  assert(file.name.endsWith('.json')&&JSON.parse(await file.blob.text()).version===9&&$('toast').textContent.includes('download setting'),'download');
 });
 const enter=(node,text)=>{
  node.focus();key('Enter',{},node);
  const input=document.querySelector('.valueBox[open] input');
  assert(input&&input===document.activeElement,'keyboard focus');
  input.value=text;key('Enter',{},input);return input;
 };
 await test('Phase 15 · typed values via keyboard or menu, errors, clamp and single undo',async()=>{
  const before=Project.master.volume;
  const invalid=enter(masterFader,'six');
  assert(invalid.closest('dialog').open&&invalid.nextSibling.textContent.includes(' to '),'no rejection range');
  key('Escape',{},invalid);assert(Project.master.volume===before,'cancel');
  await verify('Type level',()=>enter(masterFader,'-6 dB'));
  assert(Math.abs(Project.master.volume-10**(-6/20))<.003,'dB conversion');
  const preview=$('previewBox').querySelector('[role=slider]');
  preview.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
  $('menu').lastElementChild.click();const box=document.querySelector('.valueBox[open] input');
  box.value='120%';key('Enter',{},box);
  assert(Project.preview===1&&$('toast').textContent.includes('Clamped'),'slider clamp');
  const c=Project.channels.find(c=>c.type==='synth');settings(c);engine.play();
  enter($('patchGrid').querySelector('[aria-label=Cutoff]'),'1.2k');
  enter($('patchGrid').querySelector('[aria-label=Octave]'),'1.6');
  assert(c.synth.cutoff===1200&&c.synth.oscillators[0].octave===2&&engine.playing,'log or stepped entry during playback');
 });
 await test('Phase 15 · grouped pickers, descriptions, first sound and cycling presets',async()=>{
  const group=(id,name)=>assert($('content').querySelector('[data-plugin="'+id+'"]')?.dataset.group===name,'group '+id);
  const cycle=selector=>{
   const bar=()=>document.querySelector(selector),picker=()=>bar().querySelector('select');
   const first=picker().value;
   bar().querySelector('[title="Next preset"]').click();assert(first!==picker().value,'next '+selector);
   bar().querySelector('[title="Previous preset"]').click();assert(first===picker().value,'previous '+selector);
  };
  $('add').click();group('synth','Advanced');group('kick','Essentials');
  const search=$('content').querySelector('.fxSearch');search.value='advanced synth';search.oninput();
  assert($('content').querySelectorAll('.fxResults button').length===1,'instrument search');
  const voices=engine.voices.size;
  $('content').querySelector('.fxResults button').click();
  assert(Project.channels.at(-1).type==='synth'&&engine.voices.size>voices,'first sound');
  await calm(60);assert($('dialog').classList.contains('patch'),'lost instrument editor');
  cycle('#patchBar');$('dialog').close();await nap(40);
  settings(Project.channels[0]);cycle('#content .presetTools');$('dialog').close();await nap(40);
  mixerVisible(true);effectMenu(null,1,0);group('eq','Essentials');group('eq7','Advanced');group('reverb','Legacy');
  $('dialog').close();putEffect(1,0,'highpass');cycle('#mixDetail .presetTools');mixerVisible(false);
 });
 const canvas=$('pianoCanvas');
 const pos=(t,k=60)=>[roll.gutter+t*roll.step-timeScroll.scrollLeft,roll.ruler+(127.5-k)*roll.h-pitchScroll.scrollTop];
 async function setup(){
  roll.lastLength=null;roll.zoom=1;roll.center=60;
  $('chord').value='Single';$('noteSnap').value='1';$('magnet').checked=false;
  openRoll(Project.channels[0]);$('drawNotes').click();await nap(80);timeScroll.scrollLeft=0;
 }
 const notes=()=>patternHere().notes[Project.channels[0].id];
 await test('Phase 15 · sixteen bars, dim grid, automatic extension and undo',async()=>{
  await setup();zoomRoll(.001);
  assert(roll.step*256<=canvas.clientWidth-roll.gutter+1,'cannot fit 16 bars');
  const g=canvas.getContext('2d'),light=t=>{
   const [x,y]=pos(t);return g.getImageData(x*canvas.width/canvas.clientWidth,y*canvas.height/canvas.clientHeight,1,1).data[1];
  };
  assert(light(6.5)>light(38.5),'undimmed extension');
  const clips=JSON.stringify(Project.playlist.clips);
  await verify('Draw and extend',()=>gesture(canvas,pos(36.4),pos(36.4)));
  assert(patternHere().length===64&&JSON.stringify(Project.playlist.clips)===clips,'auto extension or clip length');
  for(const size of [128,256]){
   [...$('lengths').children].find(b=>Number(b.textContent)===size).click();
   assert(patternHere().length===size&&Object.values(patternHere().tracks).every(row=>row.length===size),'rack length '+size);
  }
 });
 await test('Phase 15 · remembered length, Alt, previews, properties, Paint and chord',async()=>{
  await setup();
  // The first note drawn turns the steps of this channel into notes.
  const first=notes().length+patternHere().tracks[current().id].filter(s=>s.on).length,hit=engine.hit;
  let previews=0;
  engine.hit=function(...args){previews++;return hit.apply(this,args);};
  try{
   gesture(canvas,pos(1.2),pos(3.8));gesture(canvas,pos(5.2),pos(5.2));
   assert(notes().at(-1).length===3,'draw length');
   gesture(canvas,pos(7.98),pos(8.98));
   gesture(canvas,pos(9.37),pos(9.37),{altKey:true});
   const note=notes().at(-1);assert(note.start>9.25&&note.start<9.5&&note.length===4,'Alt or resize length');
   engine.play();gesture(canvas,pos(10),pos(10));engine.halt();
   assert(previews===5,'preview count '+previews);
   const rect=canvas.getBoundingClientRect(),[x,y]=pos(10);
   canvas.dispatchEvent(new MouseEvent('dblclick',{clientX:rect.left+x,clientY:rect.top+y}));
   const values={key:64,pan:-.3,start:10,length:2,velocity:.66};
   for(const [name,value] of Object.entries(values))$('content').querySelector('[name="'+name+'"]').value=value;
   $('dialogFoot').firstChild.click();
   assert(Object.keys(values).every(k=>note[k]===values[k]),'note properties');
   $('paintNotes').click();
   await verify('Paint gesture',()=>gesture(canvas,pos(1.25,59),pos(6.25,59)));
   assert(notes().length===first+9,'paint count');
   $('drawNotes').click();$('chord').value='Maj';gesture(canvas,pos(2.25,61),pos(2.25,61));
   assert(notes().slice(-3).map(n=>n.key).join(',')==='61,65,68','chord stamp');
  }finally{engine.hit=hit;$('chord').value='Single';$('drawNotes').click();roll.lastLength=null;}
 });
}
