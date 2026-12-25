// The songs that come with the app, and which one a new visitor hears first.
import nightStocker from '../songs/Night Stocker.json';
import {createProject} from '../core/project.js';
import {library} from '../storage/library.js';
import {lastSong,loadDocument,openRequested,projectDocument,showSong,takeLeft} from './projects.js';
import {offerLast} from './song-link.js';
import {$,btn,el,toast} from './dom.js';
import {safe} from './browser.js';
import {firstBeat,onPhone} from './phone.js';

export const FIRST='Night Stocker';
const PHONE='First beat',firstHere=()=>examples.find(e=>e.name===(onPhone()?PHONE:FIRST));
export const examples=[
 {name:FIRST,about:'144 BPM · Drums, 808, chords and a lead in Song mode',song:()=>JSON.parse(nightStocker)},
 {name:'Night Shift',about:'122 BPM · Three patterns and an eight-bar arrangement',song:()=>projectDocument('Night Shift',createProject())},
 {name:PHONE,about:'118 BPM · Three sounds to begin with',song:firstBeat}
];
export function exampleRows(){
 const box=el('div');box.append(el('div','caps sheetLabel','Example songs'));
 for(const {name,about,song} of examples.filter(e=>onPhone()||e.name!==PHONE)){
  const row=el('div','fileRow'),details=el('div','grow');details.title=name;
  details.append(el('strong','',name),el('small','',about));
  row.append(details,btn('Open','Open '+name,safe(()=>openRequested(song))));box.append(row);
 }
 return box;
}
// Someone who has songs or a recovery copy here starts as before. A copy of the
// first song itself does not count, or a second visit would start with another one.
export async function firstVisit(){
 await takeLeft();
 if(!library.db)return true;
 const kept=await Promise.all(['projects','sessions'].map(store=>library.entries(store)));
 return kept.flat().every(([,record])=>[FIRST,PHONE].includes(record?.doc?.name));
}
// The song that Start will open stands behind the welcome screen from the first
// picture on. Which one that is takes a look into the browser's storage, so the
// studio stays empty until then, but never longer than a slow disk deserves.
export async function showFirstSong(){
 const see=how=>{for(const id of ['studio','phone'])$(id).style.visibility=how;},show=()=>see(''),limit=setTimeout(show,1500);see('hidden');
 try{
  const last=await lastSong();
  if(last&&!$('overlay').hidden){showSong(structuredClone(last.doc));offerLast(last.doc);}
  else if(await firstVisit()&&!$('overlay').hidden)showSong(firstHere().song());
 }
 catch(error){console.warn('The first song could not be shown',error);}
 finally{clearTimeout(limit);show();}
}
// "Start" waits for this. If anything fails, the song that is already there stays. Somebody who comes back goes on with the
// last song, and `example` is what the small button below it asks for. True when it was the last song.
export async function openFirstSong(example=false){
 try{
  const last=await lastSong();
  if(last&&!example){
   await loadDocument(last.doc,last.key,last.recovery,true);if(!last.recovery)$('toast').hidden=true;return true;
  }
  if(!last&&!await firstVisit())return;
  await loadDocument(firstHere().song(),null,null,true);$('toast').hidden=true;
 }catch(error){console.warn('The first song did not open',error);}
}
// Someone who comes back sees a built-in song first. Say where their own ones are.
// A message that is already there, such as a damaged session, goes first.
export async function tellSaved(){
 try{if((await library.entries('projects')).length&&$('toast').hidden)toast('Your saved songs are in Open Project.',['Open Project',()=>$('openProject').click()]);}
 catch(error){console.warn('The saved songs could not be counted',error);}
}
