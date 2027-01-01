import * as limits from '../core/limits.js';
import {countEdit} from './counter.js';
import {Project,byId,sampleRefs,soundSlots,selectedPattern} from '../core/project.js';
import {library,projectSamples} from '../storage/library.js';
import {engine} from '../engine/audio-engine.js';
import {capabilities,instrumentFor} from '../core/registry.js';
import {masterFader,masterKnob,paintTransport} from './transport.js';
import {heldInputs,refreshPerformance,releaseInputs} from './live.js';
import {$,toast,tint} from './dom.js';
import {advanceHistory,historyBytes,musicalSnapshot,reconcile,recordEdit} from '../core/history.js';
import {activeDrags,flushWheel,wheelWriting} from './controls.js';
import {projectBusy,rendering,syncDirty} from './projects.js';
import {drawRoll,patternHere,roll} from './piano-roll.js';
import {songEdited} from './song-roll.js';
import {paintArp} from './arp.js';
import {mixView,renderMixer} from './mixer.js';
import {syncMasterDisplay} from './status.js';
import {current,setSelected} from './dock.js';
import {drawGraph,reflectNotes,renderRack,updateMute,updateStep} from './rack.js';
import {drawPlaylist,layoutPlaylist} from './playlist.js';
import {friendly} from './browser.js';
import {act} from '../core/journal.js';
import {refreshPads} from './pads.js';

// Save only musical state. Each stack holds one serialized side of a change,
// never a copy of itself, an AudioNode, decoded PCM or a transport cursor.
let lastMusic=musicalSnapshot(),restoring=false,waitingForSamples=false;
const historyQueue=[];
function historyButtons(){
 // A window with steps of its own shows and takes back those.
 const {past,future}=Project.history,own=$('dialog').open&&$('dialog').editor?.steps||Project.history;
 for(const [key,stack] of [['Undo',own.past],['Redo',own.future]]){
  for(const b of document.querySelectorAll('[data-history="'+key+'"]')){
   b.disabled=!stack.length;
   b.title=stack.length?key+': '+stack.at(-1).label:key+' unavailable';
   b.setAttribute('aria-label',b.title);
  }
 }
 $('historyCount').textContent=past.length;
 $('historyCount').title=past.length+' undo · '+future.length+' redo · '+(historyBytes()/limits.MiB).toFixed(1)+' / '+limits.HISTORY_BYTES/limits.MiB+' MiB · Up to '+limits.HISTORY_COUNT+' edits';
}
// Where on a phone a change was made. Undo there only takes back what one can see.
let placeNow=null;
export const markPlaces=fn=>{placeNow=fn;},lastPlace=()=>Project.history.past.at(-1)?.place;
// What else shows the song and has to look at it again after Undo and Redo.
let restored=null;
export const onRestore=fn=>{restored=fn;};
// `take` gathers the edits of one recording into one undo step.
// `from` is the pattern that was open before the edit opened a new one. Undo goes back there.
// A colour input writes small letters. The same colour written differently is no change.
const plainColors=data=>data.replace(/"color":"#[0-9a-f]{6}"/gi,color=>color.toLowerCase());
function commitEdit(label,take=null,from=null){
 if(restoring||!label||wheelWriting)return;
 Project.samples=projectSamples(Project);
 const data=musicalSnapshot();
 if(lastMusic===data)return;
 if(lastMusic.length===data.length&&plainColors(lastMusic)===plainColors(data)){
  for(const [key,value] of Object.entries(JSON.parse(lastMusic)))Project[key]=reconcile(Project[key],value);
  syncDirty();return;
 }
 const {past,future}=Project.history;
 if(!take?.entry||past.at(-1)!==take.entry||future.length){
  recordEdit(Project.history,label,lastMusic);const place=placeNow?.();if(place)past.at(-1).place=place;if(from!==null)past.at(-1).from=from;if(take)take.entry=past.at(-1);
  // The phone sees by the last entry whether there is something to save. So a change that joins it makes it a new one.
 }else past[past.length-1]=take.entry={...take.entry};
 act('Changed',label);countEdit(label,lastMusic,engine.playing);
 lastMusic=data;historyButtons();syncDirty();syncMasterDisplay();
 // Step edits, tempo, swing and gate length all change what the roll shows. The clips of an open Timeline show notes too.
 songEdited();drawRoll();reflectNotes();drawPlaylist();
}
function restoreMusic(next,from){
 const beforeChannels=Project.channels;
 // A rapid series of edits normally changes only a few cells. Avoid replacing
 // every control (and destroying scroll/focus) when the rack layout is intact.
 const rebuild=beforeChannels.length!==next.channels.length||next.channels.some((c,i)=>{
  const old=beforeChannels[i];return old.id!==c.id||old.color!==c.color||old.name!==c.name||old.type!==c.type;
 })||next.patterns.length!==Project.patterns.length||next.patterns.some((p,i)=>{
  const old=Project.patterns[i];return p.id!==old.id||p.length!==old.length||p.name!==old.name;
 });
 const cells=[];
 if(!rebuild){
  const p=patternHere(),dest=next.patterns.find(pattern=>pattern.id===p.id);
  for(const c of beforeChannels){
   for(let i=0;i<p.length;i++){
    const a=p.tracks[c.id][i],b=dest.tracks[c.id][i];
    if(a.on!==b.on||a.pitch!==b.pitch||a.chance!==b.chance||a.velocity!==b.velocity)cells.push([c,i]);
   }
  }
 }
 const mixChanged=mixView.visible&&(JSON.stringify(next.mixer)!==JSON.stringify(Project.mixer)||
  JSON.stringify(next.master)!==JSON.stringify(Project.master));
 const removed=beforeChannels.filter(c=>!next.channels.some(q=>q.id===c.id));
 const replaced=beforeChannels.filter(c=>{
  const other=next.channels.find(q=>q.id===c.id),id=instrumentFor(c)?.id;
  if(id==='drumPads')return JSON.stringify(soundSlots(other??{})?.map(s=>s.sampleId))!==JSON.stringify(soundSlots(c).map(s=>s.sampleId));
  if(id!=='sampler')return capabilities(c).refs.some(key=>other?.[key]!==c[key]);
  return other?.sampleId!==c.sampleId||JSON.stringify(other?.zones)!==JSON.stringify(c.zones);
 });
 const now=engine.ctx?.currentTime||0;
 for(const s of heldInputs.values()){
  if(removed.includes(s.channel)||replaced.includes(s.channel))s.take=null;
 }
 releaseInputs(s=>removed.includes(s.channel)||replaced.includes(s.channel));
 for(const v of engine.voices){
  if(replaced.includes(v.channel))v.stop(now);
  if(!v.event)continue;
  const {patternId,channelId,noteId,step}=v.event;
  const p=next.patterns.find(value=>value.id===patternId);
  if(!p||(noteId?!p.notes[channelId]?.some(n=>n.id===noteId&&n.start<p.length):!p.tracks[channelId]?.[step]?.on||step>=p.length))v.stop(now);
 }
 engine.change(()=>{
  engine.invalidateScore();
  for(const [key,value] of Object.entries(next))Project[key]=reconcile(Project[key],value);
  if(!selectedPattern())Project.pattern=(Project.patterns.find(p=>p.id===from)??Project.patterns[0]).id;
  if(!current())setSelected(Project.channels[0].id);
  engine.sync();
 },false,true);
 $('menu').hidden=true;roll.selection.clear();roll.box=null;songEdited();
 $('signature').value=Project.numerator+'/'+Project.denominator;
 paintTransport();
 if(rebuild||!patternHere())renderRack();
 else{
  tint($('pattern'),patternHere().color);
  for(const [c,i] of cells)updateStep(c,i);
  for(const c of Project.channels)$('row'+c.id).querySelector('.route').value=String(c.route);
  updateMute();reflectNotes();drawGraph();drawRoll();
 }
 paintArp();restored?.();
 if($('dialog').open){
  const editor=$('dialog').editor;
  if(editor?.lane||editor?.macros||editor?.takes)editor.refresh();
  else if(!editor?.channel||byId(editor.channel.id)!==editor.channel)$('dialog').close();
  else editor.refresh();
 }
 refreshPads();
 if(mixChanged)renderMixer();
 layoutPlaylist();
 refreshPerformance();
 syncMasterDisplay();masterFader.refresh();masterKnob.refresh();
 for(const control of document.querySelectorAll('[role="slider"]'))control.refresh?.();
 for(const input of $('content').querySelectorAll('input[type=color]'))if($('dialog').editor)input.value=$('dialog').editor.channel.color;
}
function completeHistory(redo,entry,next){
 const {past,future}=Project.history,source=redo?future:past;
 if(source.at(-1)!==entry)return;
 restoring=true;
 try{
  for(const c of next.channels)if(instrumentFor(c)?.id==='sampler'&&c.reverse&&library.cache.has(c.sampleId))library.reversed(c.sampleId);
  act(redo?'Redo':'Undo',entry.label);restoreMusic(next,entry.from);
  lastMusic=advanceHistory(Project.history,redo,lastMusic);historyButtons();syncDirty();
 }finally{restoring=false;}
}
function travelHistory(redo){
 flushWheel();
 if(restoring||activeDrags||rendering||projectBusy||!$('overlay').hidden||document.querySelector('#licenceReview[open]'))return;
 const own=$('dialog').open&&$('dialog').editor?.travel;if(own){own(redo);return;}
 if(waitingForSamples){historyQueue.push(redo);return;}
 const entry=(redo?Project.history.future:Project.history.past).at(-1);
 if(!entry)return;
 const next=JSON.parse(entry.data);
 const missing=[...sampleRefs(next)].filter(id=>library.item(id)&&!library.cache.has(id));
 if(!missing.length){completeHistory(redo,entry,next);return;}
 // Only a cold, previously evicted sample needs asynchronous decoding. Queue
 // repeated shortcuts in order and never apply stale history after a new edit.
 waitingForSamples=true;
 Promise.all(missing.map(id=>library.load(id))).then(buffers=>{
  buffers.forEach((normal,i)=>library.cache.set(missing[i],{normal,reverse:null}));
  completeHistory(redo,entry,next);
 }).catch(error=>{historyQueue.length=0;toast('Cannot restore sampler. '+friendly(error));})
 .finally(()=>{
  waitingForSamples=false;
  while(!waitingForSamples&&historyQueue.length)travelHistory(historyQueue.shift());
 });
}
function bindHistoryButtons(){
 for(const b of document.querySelectorAll('[data-history]'))b.onclick=()=>travelHistory(b.dataset.history==='Redo');
 historyButtons();
}

function installHistory(){
 document.addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey)||e.altKey||e.isComposing)return;
  const key=e.key.toLowerCase();
  if(key!=='z'&&key!=='y')return;
  if(e.target.closest?.('input:not([type=checkbox]):not([type=color]):not([type=range]):not([type=number]),textarea,[contenteditable]'))return;
  e.preventDefault();e.stopImmediatePropagation();travelHistory(key==='y'||e.shiftKey);
 },true);
}
function setLastMusic(value){lastMusic=value;}
export {bindHistoryButtons,commitEdit,historyButtons,historyQueue,installHistory,setLastMusic,
 travelHistory,waitingForSamples};
