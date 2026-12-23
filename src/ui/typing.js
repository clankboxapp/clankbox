// A value that is typed but not applied yet is part of the user's work. Saving,
// exporting and switching projects apply it first, and until then the song
// counts as unsaved. Autosave leaves it alone.
import {syncDirty} from './projects.js';

// Boxes that apply on `change`, each with the text its value in the song has.
const fields=new WeakMap();
let applied=0;
// Boxes and dialogs that apply their values together, as Enter would.
let drafts=[];
const shown=input=>input.isConnected&&(input.closest('dialog')?.open??true);
function typedField(){
 const input=document.activeElement,saved=fields.get(input);
 return saved&&shown(input)&&input.value!==String(saved())?input:null;
}
function waiting(){
 drafts=drafts.filter(d=>d.inputs.some(shown));
 return drafts.filter(d=>d.inputs.some((input,i)=>input.value!==d.start[i]));
}
function songField(input,saved){fields.set(input,saved);return input;}
function songDraft(inputs,apply){drafts.push({inputs,start:inputs.map(input=>input.value),apply});}
const typing=()=>!!typedField()||waiting().length>0;
// Applies everything typed so far. Returns a promise only when a sound has to load.
function applyTyping(){
 const input=typedField();
 if(input){
  // Leaving the box makes the browser apply it, once. Then typing can go on.
  const count=applied;input.blur();
  if(applied===count)input.dispatchEvent(new Event('change',{bubbles:true}));
  if(shown(input)){input.value=fields.get(input)();input.focus({preventScroll:true});}
 }
 const loads=[...new Set(waiting().map(d=>d.apply))].map(apply=>apply()).filter(x=>x?.then);
 return loads.length?Promise.all(loads):null;
}
const saveKey=e=>(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s';

function installTyping(){
 document.addEventListener('input',e=>{if(fields.has(e.target)||drafts.length)syncDirty();});
 document.addEventListener('change',e=>{if(fields.has(e.target))applied++;});
 document.addEventListener('focusout',e=>{if(fields.has(e.target))queueMicrotask(syncDirty);});
 // Leaving a box applies it, so Escape first puts the old value back.
 document.addEventListener('keydown',e=>{
  const input=e.key==='Escape'&&typedField();
  if(input){input.value=fields.get(input)();syncDirty();}
 },true);
 document.addEventListener('close',()=>syncDirty(),true);
}

export {applyTyping,installTyping,saveKey,songDraft,songField,typing};
