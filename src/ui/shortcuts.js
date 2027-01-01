import {clamp} from '../core/math.js';
import {Project} from '../core/project.js';
import {engine} from '../engine/audio-engine.js';
import {$,toast,keyNames} from './dom.js';
import {startAudio,tellPatternOnly} from './transport.js';
import {linkWaiting} from './song-link.js';
import {onPhone} from './phone.js';
import {mixView,removeEffect} from './mixer.js';
import {current,paneActive,setZoom,zoom} from './dock.js';
import {audition,drawGraph,gridSize,removeChannel} from './rack.js';
import {projectBusy,rendering,switchingProject} from './projects.js';
import {settings} from './instrument.js';
import {copyNotes,deleteNotes,moveNotesTool,pasteNotes,quantizeNotes,repeatNotes,roll,selectAllNotes,transposeNotes,zoomRoll} from './piano-roll.js';
import {lookOnly,songKey} from './song-roll.js';
import {copyClips,deleteClips,duplicateClips,moveTool,pasteClips,selectClips,zoomSong} from './playlist.js';
import {keyboardInput} from './live.js';
import {closePads} from './pads.js';


// Whether the focus moved here by keyboard. After a click on a button, Enter still
// stops the song. After Tab it presses the button, or no key ever could.
let byKeys=false;
function installShortcuts(){
 addEventListener('pointerdown',()=>{byKeys=false;},true);
 addEventListener('keydown',e=>{if(e.key==='Tab')byKeys=true;},true);
 document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){
   e.preventDefault();if(!e.repeat&&!rendering&&!projectBusy&&!switchingProject&&$('overlay').hidden)
    // The Projects dialog saves under the name typed there.
    ($('dialog').open&&$('dialog').querySelector('[data-save]')||$('saveNow')).click();
   return;
  }
  if($('dialog').open){
   if($('dialog').classList.contains('patch')){
    if(keyboardInput(e))return;
    if(e.code==='Space'&&!e.repeat&&!e.target.closest('input,select,textarea')){
     e.preventDefault();if(engine.playing)engine.halt(true);else startAudio(true);
    }
   }
   return;
  }
  if(e.altKey)return;
  if(!$('overlay').hidden){
   if([$('recover'),$('startReport'),$('openLink'),...(onPhone()||!$('goOn').hidden?[$('start')]:[])].includes(e.target)&&(e.key==='Enter'||e.code==='Space'))return;
   if(e.code==='Space'||e.key==='Enter'){e.preventDefault();if(!e.repeat)startAudio(e.code==='Space'&&!linkWaiting());}
   return;
  }
  if(e.key==='Escape'&&$('menu').hidden&&closePads())return;
  if(e.key==='Escape'){$('menu').hidden=true;e.target.blur();return;}
  if(e.target.closest('input,textarea,[contenteditable]'))return;
  if(e.target.closest('select')&&e.key==='Enter')return;
  if(byKeys&&e.key==='Enter'&&!e.ctrlKey&&!e.metaKey&&e.target.closest('button,summary'))return;
  const key=e.key.toLowerCase();
  if(e.ctrlKey||e.metaKey){
   if(paneActive('arrange')){
    const fn={a:selectClips,c:copyClips,v:pasteClips,b:duplicateClips,d:duplicateClips}[key];
    if(fn){e.preventDefault();if(!e.repeat)fn();}
    return;
   }
   if(paneActive('roll')){
    const fn=roll.whole?'abcv'.includes(key)&&lookOnly:{a:selectAllNotes,b:repeatNotes,c:copyNotes,v:pasteNotes}[key];
    if(fn){e.preventDefault();if(!e.repeat)fn();}
   }
   return;
  }
  if(keyboardInput(e))return;
  if(paneActive('arrange')){
   const fn={delete:deleteClips,backspace:deleteClips,'+':()=>zoomSong(1.25),'=':()=>zoomSong(1.25),'-':()=>zoomSong(.8)}[key];
   if(fn){e.preventDefault();fn();return;}
   if(key==='v'){e.preventDefault();if(!e.repeat)moveTool();return;}
  }
  if(paneActive('mixer')&&['delete','backspace'].includes(key)){
   e.preventDefault();if(!e.repeat){const name=removeEffect(mixView.id,mixView.slot);if(name)toast(name+keyNames(' removed. Ctrl + Z brings it back.'));}return;
  }
  if(paneActive('roll')&&!e.target.closest('[role=slider]')){
   const fn=roll.whole&&songKey(key)||{delete:deleteNotes,backspace:deleteNotes,q:quantizeNotes,
    arrowup:()=>transposeNotes(e.shiftKey?12:1),arrowdown:()=>transposeNotes(e.shiftKey?-12:-1),
    '+':()=>zoomRoll(1.25),'=':()=>zoomRoll(1.25),'-':()=>zoomRoll(.8)}[key];
   if(fn){e.preventDefault();fn();return;}
   if(key==='v'){e.preventDefault();if(!e.repeat)moveNotesTool();return;}
  }
  const commands={
   ' ':async()=>{if(engine.playing)return engine.halt(true);const timeline=paneActive('arrange')||paneActive('roll')&&roll.whole;await startAudio(true);if(timeline)tellPatternOnly();},
   enter:()=>engine.halt(),r:()=>$('record').click(),l:()=>{$('loop').click();toast(Project.loop?'Loop is on.':'Loop is off. Playing stops at the end.');},m:()=>$('metro').click(),
   f4:()=>$('viewLive').click(),f5:()=>$('viewPlaylist').click(),f6:()=>$('viewRack').click(),f7:()=>$('viewRoll').click(),f8:()=>$('viewBrowser').click(),f9:()=>$('viewMixer').click(),g:()=>$('graphBtn').click(),
   '?':()=>$('help').click(),i:()=>settings(current()),delete:()=>removeChannel(current())
  };
  let fn=commands[key];
  if(/^[1-8]$/.test(key))fn=()=>{const c=Project.channels[Number(key)-1];if(c)audition(c);};
  if(['+','=','-'].includes(key))fn=()=>{setZoom(clamp(zoom*(key==='-'?.8:1.25),.65,5));gridSize();drawGraph();};
  if(fn){e.preventDefault();if(!e.repeat)fn();}
 });
}

export {installShortcuts};
