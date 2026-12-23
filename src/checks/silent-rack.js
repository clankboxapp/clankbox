// Phase 26.1, the silent Beat Grid: only the Pattern and Song switch decides what
// plays, and an empty Timeline says so.
import {$} from '../ui/dom.js';
import {Project,patternClip} from '../core/project.js';
import {engine} from '../engine/audio-engine.js';
import {showDock} from '../ui/dock.js';
import {close,songMaker} from './wrong-sound.js';

export async function silentRackChecks({test,assert,loadDocument,until,change}){
 const song=songMaker(loadDocument),toast=()=>$('toast').hidden?'':$('toast').textContent;
 await test('Phase 26.1 · T5 opening a panel or picking a pattern keeps Pattern or Song',async()=>{
  await song([{type:'tom',steps:[0]}],{size:16});showDock({mode:'single'});
  for(const mode of ['pat','song','pat']){
   $(mode).click();
   for(const view of ['viewPlaylist','viewRack','viewMixer','viewRoll','viewPlaylist','viewRack']){$(view).click();assert(Project.mode===mode,view+' switched '+mode+' to '+Project.mode);}
   change($('pattern'),$('pattern').value);assert(Project.mode===mode,'picking a pattern switched '+mode);
  }
 });
 await test('Phase 26.1 · T5 an empty Timeline says why nothing is heard and offers Pattern',async()=>{
  const said='The Timeline is empty. Switch to Pattern to hear Pattern 1';
  await song([{type:'tom',steps:[0]}],{size:16});
  for(const record of [false,true]){
   $('song').click();$('toast').hidden=true;if(record)$('record').click();
   $('play').click();await until(()=>engine.playing,'play');
   assert(toast().startsWith(said),(record?'record':'play')+' said '+toast());
   const button=$('toast').querySelector('button');assert(getComputedStyle(button).pointerEvents==='auto','the button cannot be clicked');
   button.click();assert(Project.mode==='pat'&&engine.playing&&$('toast').hidden,'the button');
   await until(()=>[...engine.voices].some(v=>v.scheduled),'the sound of the pattern');engine.halt();if(record)$('record').click();
  }
  // Something to hear: no message.
  Project.playlist.clips.push(patternClip(Project.patterns[0],0,0));engine.invalidateScore();$('song').click();$('toast').hidden=true;
  $('play').click();await until(()=>engine.playing,'play');const quiet=toast();engine.halt();$('pat').click();close();assert(!quiet,'said '+quiet);
 });
}
