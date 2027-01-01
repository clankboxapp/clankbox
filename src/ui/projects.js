import * as limits from '../core/limits.js';
import {countSaved,nameSongs} from './counter.js';
import {debugScore,testMode} from '../environment.js';
import {Project,createProject,opensIn,performanceSettings,relinkSounds,reserveId,sampleRefs,soundSlots,startupChannel,
 stateMark as markOf,toDocument} from '../core/project.js';
import {missingPlugins,plugins} from '../core/registry.js';
import {lookAll,pluginsIn,whyNot} from '../storage/open-plugins.js';
import {credited,itemId,library,projectSamples,sizeLabel} from '../storage/library.js';
import {acquireStorage,libraryReady,noteLibraryChange,reviewBefore,savingBlocked,storageFailure,storagePanel,storageState,
 UNSAVEABLE,updateStorageNotice} from './storage.js';
import {AudioEngine,disposeGraph,engine,setEngine} from '../engine/audio-engine.js';
import {alignSplits,timeline} from '../core/clips.js';
import {paintTransport,setOpenedLevel,startAudio} from './transport.js';
import {$,btn,el,toast,keyNames} from './dom.js';
import {musicalSnapshot,recordEdit} from '../core/history.js';
import {historyButtons,historyQueue,setLastMusic,travelHistory,waitingForSamples} from './history.js';
import {mixView,renderMixer} from './mixer.js';
import {playbackIssues,syncMasterDisplay} from './status.js';
import {dock,setDisplayed,setHeld,setSelected,showPane} from './dock.js';
import {roll,timeScroll} from './piano-roll.js';
import {renderRack} from './rack.js';
import {arrangement,layoutPlaylist,plX,plY} from './playlist.js';
import {midiState,refreshPerformance,songToSave} from './live.js';
import {actionButton,activeDrags,confirmAction,field,flushWheel,modal,wheelBurst} from './controls.js';
import {clearDrop,download,importing,micSession,readingImports,renderLibrary,safe,setReadingImports,writeFile} from './browser.js';
import {targetInfo} from '../core/automation.js';
import {targetLabel} from './automation.js';
import {activeExport} from './export.js';
import {readDocument,validateDocument} from '../core/validation.js';
import {fitSong} from '../core/fit.js';
import {build,fileInfo,screenFields,unknownFields} from '../core/format.js';
import {closePads} from './pads.js';
import {checkSounds,soundRows,soundsNeedCheck} from './sound-links.js';
import {applyTyping,typing} from './typing.js';
import {exampleRows,examples} from './example-songs.js';
import {addSounds,buildSong,isSongFile,readSong,songSounds} from '../storage/song-file.js';
import {starter} from '../core/starter.js';
import {act,journal,saveFailed,saved} from '../core/journal.js';
import {linksWork} from '../core/song-link.js';
import {NO_LINKS,offerLink} from './song-link.js';
import {offerUnfinished} from './voice.js';
import {fromPhone,meetingsWork} from './meet.js';
import {asItCame,fileComes,keptAll,nothingYet,onPhone,saveFirst} from './phone.js';
import {keepNote,savingRisk} from '../core/keep-note.js';
import {openMidi,showMidi} from './midi-import.js';
import {isMidi} from '../core/midi-file.js';

// Said once in a browser that may lose the song, after the first save there.
const noteKey='clankbox.keepNote'+(testMode?'.test':'');
function savedHere(name,quiet=false){
 const risk=savingRisk(navigator.userAgent),link=linksWork()&&projectDocument().samples.every(s=>starter.has(s.id)),said='Saved '+name+' in this browser';let told=!risk;
 if(risk)try{told=localStorage.getItem(noteKey)==='yes';localStorage.setItem(noteKey,'yes');}catch{}
 if(told){if(!quiet)toast(said);return;}
 toast(said+'. '+keepNote(risk,link),[...(link?[['Copy link',()=>$('copyLink').click()]]:[]),['Save to file',()=>$('saveFile').click()],...(onPhone()?[['Not now',()=>{}]]:[])],20000);
}
let sessionName='Night Shift',projectKey=null,sessionMark='',projectBusy=false,rendering=false;
// When the stored copy of this song was last the one open here.
let matchedAt=0;
let savingProject=false,switchingProject=false;
// The phone saves by itself. Nobody asked for that, so it refuses nothing: whoever opens or saves a song waits until it is done.
let quietSave=null;
function requireProjectIdle(){
 if(Project.record||micSession)throw new Error('Disarm recording and finish microphone capture before changing projects.');
 if(importing||readingImports)throw new Error('Wait for the sample import to finish before changing projects.');
 if(rendering||activeExport)throw new Error('Finish or cancel the export before changing projects.');
 if(projectBusy||waitingForSamples||savingProject&&!quietSave||activeDrags)throw new Error('Finish the current operation before changing projects.');
}
function showProjectName(){
 $('projectName').textContent=sessionName;$('projects').title=sessionName+' • Projects and song files';
 document.title='Clankbox • '+sessionName;
}
const stateMark=()=>markOf(asItCame(songToSave()));
const ownSounds=data=>projectSamples(data).some(s=>!starter.has(s.id));
function projectDocument(name=sessionName,source=asItCame(songToSave())){
 flushWheel();
 const doc=toDocument(source,name,projectSamples(source));fitSong(doc);return doc;
}
// A song that the format refuses although core/fit.js was there. It stays open, and the last good copy in the browser stays
// too. The window comes at once, also when Clankbox saves by itself, but only once for the same reason.
let refused='';
function saveable(doc,asked=true){
 try{validateDocument(doc);refused='';if(storageState.error===UNSAVEABLE){storageState.error='';updateStorageNotice();}}
 catch(error){
  const why=error.message.replace(/^Invalid Clankbox project • /,'').replace(/mixer strip 0\b|strip 0\b/,'the Master').replace(/\.$/,''),news=refused!==why;refused=why;
  if(storageState.error!==UNSAVEABLE){storageState.error=UNSAVEABLE;updateStorageNotice();}
  if(asked||news&&!$('dialog').open)unsaveable(why,doc);
  throw Object.assign(new Error('This song cannot be saved: '+why+'.'),{unsaveable:true,cause:error});
 }
}
function unsaveable(why,doc){
 const box=modal('This song cannot be saved');
 box.append(el('p','','Your song is still open, and what was saved before is untouched. One setting in it is broken: '+why+'.'),
  el('p','infoLine','Undo your last steps and save again. Or save it to a file now. Everything is in that file, but it has to be repaired before it opens again.'));
 $('dialogFoot').append(btn('Undo','Take back the last step',()=>{$('dialog').close();travelHistory(false);}),
  btn('Save to file','Save everything in this song to a file that can be repaired',()=>{
   download(new Blob([JSON.stringify(doc)],{type:'application/json'}),fileName(doc.name+' - needs repair')+'.json');$('dialog').close();
   toast('Download requested. Your browser’s download setting decides where the file goes.');
  },'primary'));
 $('dialogFoot').lastChild.focus();
}
function fileName(name){return name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').trim().slice(0,limits.FILE_NAME)||'Clankbox';}
// A file with sounds is read back before anything is written. One that would not open is never saved.
async function songWithSounds(doc,told){
 const blob=await buildSong(doc,told);
 try{await readSong(blob);}catch(error){throw Object.assign(new Error('The file with your sounds would not open again, so nothing was saved. Your song is still open here.'),{unopenable:true,cause:error});}
 return blob;
}
// `sounds` puts the song's own sounds into the file.
async function writeProjectFile(name,picker=window.showSaveFilePicker?.bind(window),fallback=download,sounds=false,told=null){
 while(quietSave)await quietSave;
 if(savingProject||projectBusy||rendering)throw Error('Wait for the current operation to finish.');
 applyTyping();
 const doc=projectDocument(name),mark=stateMark(),suggestedName=fileName(name)+(sounds?'.clankbox':'.json');
 try{saveable(doc);}catch(error){saveFailed('file',error);throw error;}
 savingProject=true;
 try{
  const blob=sounds?await songWithSounds(doc,told):new Blob([JSON.stringify(doc)],{type:'application/json'});
  const written=await writeFile(blob,suggestedName,sounds?'Clankbox song with sounds':'Clankbox song',picker,fallback);
  if(written){
   toast('Saved '+written);saved('file');markClean(mark);
   if(library.db&&!storageState.blocked)await library.write(['sessions'],s=>settleRecovery(s,doc,projectKey))
    .then(()=>{work.from=[];},error=>storageFailure('Recovery',error));
  }else{
   // Nothing confirms that the browser kept the file, so the work stays unsaved.
   requestedState=mark;act('File download requested');
   toast('Download requested. Your browser’s download setting decides where the file goes.');
   await autosave(true,true);
  }
  syncDirty();
 }catch(error){
  if(error.gone)throw error;
  if(error.name!=='AbortError')saveFailed('file',error);
  if(error.unopenable)throw error;
  if(error.name!=='AbortError')throw Error('Could not save to file. Check folder permissions and free space. '+error.message);
 }finally{savingProject=false;}
}
// A song with own sounds goes with them into one file, or without them.
// `told` names the missing ones that the window has spoken of.
const writeSong=(name,sounds,told=[])=>reviewBefore(projectSamples(Project),safe(()=>writeProjectFile(name,undefined,undefined,sounds,told).catch(error=>{
 if(error.gone)return saveToFile(name);
 if(!error.unopenable)throw error;
 modal('Nothing was saved').append(el('p','',error.message),el('p','infoLine','You can save the song without your own sounds. Export library backup, in the menu of the Browser, saves the sounds.'));
 $('dialogFoot').append(btn('Song only','Save the song without your own sounds',()=>{$('dialog').close();writeSong(name,false);},'primary'));
})));
const saveToFile=safe(async name=>{
 applyTyping();fileComes();
 if(!ownSounds(Project))return writeSong(name,false);
 const {here,missing,size}=await songSounds(projectDocument(name)),write=sounds=>writeSong(name,sounds,missing);
 const box=modal('Save to file'),n=here.length,all=n+missing.length;
 if(missing.length||onPhone())$('dialogFoot').append(btn(missing.length?'Cancel':'Not now','Go on without saving a file',()=>$('dialog').close()));
 if(missing.length)box.append(el('p','warning',(n?n+' of '+all+' sounds '+(n===1?'is':'are')+' in the file.':all===1?'Its own sound is not in the file.':'None of its '+all+' own sounds is in the file.')+' Missing: '+missing.join(', ')),
  el('p','infoLine','This browser no longer has '+(missing.length===1?'it, so that part':'them, so those parts')+' of the song '+(missing.length===1?'is':'are')+' silent. Cancel writes nothing.'));
 const choice=(title,description,sounds)=>{
  const button=btn('',title,()=>{$('dialog').close();write(sounds);},'projectChoice');
  button.append(el('strong','',title),el('small','',description));box.append(button);return button;
 };
 // Without all of its sounds a file cannot promise to sound the same.
 if(!n){choice('Save anyway',fileName(name)+'.json · Notes and settings, without your own sounds.',false);$('dialogFoot').lastChild.focus();return;}
 const first=choice(missing.length?'Save anyway':'Song with sounds',fileName(name)+'.clankbox · With '+(missing.length?n+' of '+all+' sounds':n===1?'your own sound':'your '+n+' own sounds')+' inside, '+sizeLabel(size)+
  (missing.length?'. The missing '+(all-n===1?'one is':'ones are')+' silent.':'. Sounds the same on another computer.'),true);
 if(missing.length)$('dialogFoot').lastChild.focus();else first.focus();
 choice('Song only',fileName(name)+'.json · Notes and settings, without your own sounds. On another computer they are silent.',false);
 box.append(el('p','infoLine',(missing.length?'In the file: ':'Your own sounds in this song: ')+here.map(s=>s.name).join(', ')));
});
function requireDB(){
 if(!library.db)throw Object.assign(new Error('Browser storage is unavailable. Use Save to file to keep a project file.'),{name:'StorageGone'});
}
// Another tab wrote in the meantime. A save here must not replace a newer song.
async function catchUp(){
 const stored=projectKey&&await library.read('projects',projectKey);
 ownsLast=null;if(!stored||stored.updated<=matchedAt)return;
 projectKey=null;savedState='';syncDirty();
 return 'The other tab saved “'+called(stored)+'” after you opened it here. Saving now makes a second project.';
}
// `quiet` is the phone, which saves by itself and says so only once.
async function saveProject(name=sessionName,asCopy=false,quiet=false){
 if(storageState.blocked)throw await savingBlocked();
 while(quietSave)await quietSave;
 if(savingProject||projectBusy||rendering)throw new Error('Wait for the current operation to finish.');
 savingProject=true;crossed=null;let over;if(quiet)quietSave=new Promise(ok=>{over=ok;});
 try{
  await applyTyping();await libraryReady;requireDB();
  const doc=projectDocument(name),mark=stateMark(),key=asCopy||!projectKey?itemId():projectKey;
  saveable(doc,!quiet);
  const size=new Blob([JSON.stringify(doc)]).size;
  await library.write(['projects','sessions'],s=>{s('projects').put({key,updated:Date.now(),size,doc},key);settleRecovery(s,doc,key);});
  while(crossed){const {state}=crossed;crossed=null;await library.write(['sessions'],s=>settleCrossed(s,doc,key,state===mark));}
  projectKey=key;countSaved();work.from=[];matchedAt=Date.now();sessionName=name;showProjectName();markClean(mark);syncDirty();savedHere(name,quiet);saved('browser');
  return key;
 }catch(error){saveFailed('browser',error);throw error;}finally{savingProject=false;if(quiet){quietSave=null;over();}}
}
// A new song has no name of its own yet. Where saving cannot work, that comes first.
const unnamed=()=>projectKey===null&&sessionName==='Untitled'&&!!library.db&&!storageState.blocked;
function nameField(box){
 const input=field(box,'Song name',el('input'));
 input.type='text';input.value=sessionName;input.maxLength=limits.PROJECT_NAME;
 return {input,value:()=>input.value.trim()||sessionName};
}
function saveNow(){
 // Over another window it saves at once, so that nothing typed there gets lost.
 if(!unnamed()||$('dialog').open||savingProject||projectBusy||rendering)return saveProject();
 applyTyping();
 const box=modal('Save in browser'),{input,value}=nameField(box);
 const save=btn('Save',keyNames('Save to this browser · Ctrl+S'),safe(async()=>{
  save.disabled=true;
  try{await saveProject(value());$('dialog').close();}finally{save.disabled=false;}
 }),'primary','save');
 // A second Ctrl+S presses it.
 save.dataset.save='';
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();save.click();}};
 $('dialogFoot').append(btn('Cancel','Go on without saving',()=>$('dialog').close()),save);
 input.focus();input.select();
}
// Recovery snapshots and explicit saves have different purposes. Only a
// confirmed save or an open establishes a clean baseline. `requestedState` is the
// state last handed to a download that the browser does not confirm. `storedState`
// is the state in the newest recovery record whose write has finished.
let savedState='',givenState=null,requestedState=null,storedState=null,requested=false,stored=false,dirty=false;
function checkDirty(){
 const mark=stateMark(),typed=typing();
 dirty=typed||mark!==savedState;requested=dirty&&!typed&&mark===requestedState;stored=mark===storedState;
 $('saveNow').classList.toggle('unsaved',dirty&&!requested);
 $('saveNow').classList.toggle('requested',requested);
 $('saveNow').title=requested?keyNames('Download requested · Check that the file arrived, or save in this browser (Ctrl+S)'):
  dirty?keyNames('Unsaved changes · Save project (Ctrl+S)'):keyNames('Save project (Ctrl+S)');
 return dirty;
}
// A download the user just asked for is not a save. Asking again would nag, but
// only a recovery copy of this very state makes it safe not to.
// Nor does it ask about a song from a link that nobody has changed. What plays and which pattern is open is no change.
const needsPrompt=()=>checkDirty()&&!keptAll()&&!(requested&&stored)&&!(givenState!==null&&!typing()&&givenState===workMark());
const workMark=()=>{const {mode,pattern,...work}=JSON.parse(stateMark());return JSON.stringify(work);};
function markClean(mark=stateMark()){savedState=mark;requestedState=givenState=null;checkDirty();}
// For a song that came from nowhere it could be opened from again.
function markUnsaved(asks=false){savedState='';requestedState=null;givenState=asks?null:workMark();syncDirty();}
function unloadGuard(e){
 if(!testMode&&needsPrompt()){e.preventDefault();e.returnValue=true;}
}
function syncDirty(){
 if(debugScore)queueMicrotask(()=>{
  // Let the normal coalesced update run first, without changing its timing.
  if(engine.pendingFrame)requestAnimationFrame(()=>engine.verifyScore());
  else engine.verifyScore();
 });
 if(!testMode){
  if(needsPrompt()){
   window.addEventListener('beforeunload',unloadGuard);
   // The first copy of a piece of work takes longer than a browser waits when the page is left. So it is written right after
   // the first edit. From then on leaving only has to write one record, and that is quick enough.
   if(ownsLast!==work.id)firstCopy||=setTimeout(()=>{firstCopy=0;if(ownsLast!==work.id&&dirty)autosave();},limits.FIRST_COPY_MS);
  }
  else window.removeEventListener('beforeunload',unloadGuard);
 }else checkDirty();
}
// Recovery records. `last` is the newest checkpoint. Unsaved work it would replace
// moves to a key of its own first, and stays until a confirmed save of that work
// or an explicit discard. `work` names the session being edited and the recovery
// records it was opened from. A record's state is unsaved, saved or discarded.
let work={id:itemId(),from:[]},ownsLast=null,firstCopy=0,crossed=null;
nameSongs(()=>[work.id,...work.from,...(projectKey?[projectKey]:[])]);
const recoveryId=record=>record.id??'earlier-'+record.updated;
const sorted=v=>Array.isArray(v)?v.map(sorted):v&&typeof v==='object'?
 Object.fromEntries(Object.keys(v).sort().map(key=>[key,sorted(v[key])])):v;
function sameDocument(a,b){
 const text=doc=>{
  // Which build saved it and the choices of the screen do not make another song.
  // Opening a song chooses Pattern or Song, so that does not either.
  const {madeBy,savedBy,...rest}=validateDocument(structuredClone(doc),[],[]);for(const key of [...screenFields,'mode'])delete rest.project[key];
  // Nor does the answer to who made a sound.
  if(rest.samples)rest.samples=rest.samples.map(credited);
  return JSON.stringify(sorted(rest));
 };
 try{return text(a)===text(b);}catch{return false;}
}
async function writeCheckpoint(record){
 let written=true;
 await library.write(['sessions','projects'],s=>{
  const sessions=s('sessions');
  // Leaving the page may cut a read short. Skip it once `last` is known to be ours.
  // It is ended here as well. Otherwise the browser ends it later, and drops it when the page is gone by then.
  if(ownsLast===record.id){sessions.put(record,'last');sessions.transaction.commit?.();return;}
  const read=sessions.get('last');
  read.onsuccess=()=>{
   const old=read.result;
   const decide=saved=>{
    const open=old&&recoveryId(old)!==record.id&&(old.state?old.state!=='saved':!saved);
    if(open&&record.state==='saved'){written=false;return;}
    if(open&&(old.state!=='discarded'||record.from.includes(recoveryId(old)))){
     const id=recoveryId(old);sessions.put({...old,id,state:old.state??'unsaved'},id);
    }
    sessions.put(record,'last');
   };
   // Earlier builds stored no state. Compare with the saved copy instead.
   if(old&&!old.state&&old.key!=null){
    const copy=s('projects').get(old.key);
    copy.onsuccess=()=>decide(!!copy.result&&sameDocument(copy.result.doc,old.doc));
   }else decide(false);
  };
 });
 if(written)ownsLast=record.id;
 return written;
}
// Part of a save. Only this work and the records it came from are finished.
function settleRecovery(s,doc,key){
 const sessions=s('sessions'),done=[work.id,...work.from],{id}=work,read=sessions.get('last');
 for(const old of done)sessions.delete(old);
 read.onsuccess=()=>{
  if(read.result&&done.includes(recoveryId(read.result)))
   sessions.put({updated:Date.now(),doc,key,id,from:[],state:'saved'},'last');
 };
}
// A recovery copy that was written while a new song was being saved does not know yet where the song is. Without its place
// Continue would bring it back as another song, and it would stand in My songs twice. What it holds stays.
function settleCrossed(s,doc,key,same){
 const sessions=s('sessions'),read=sessions.get('last'),{id}=work;
 read.onsuccess=()=>{const old=read.result;if(old?.id===id&&old.state==='unsaved')sessions.put({...old,doc:{...old.doc,name:doc.name},key,state:same?'saved':'unsaved'},'last');};
}
async function discardWork(id){
 if(!library.db||storageState.blocked)return;
 try{
  await library.write(['sessions'],s=>{
   const read=s('sessions').get('last');
   read.onsuccess=()=>{if(read.result?.id===id&&read.result.state==='unsaved')s('sessions').put({...read.result,state:'discarded'},'last');};
  });
 }catch(error){storageFailure('Recovery',error);}
}
// The startup button and the Projects dialog both come through here.
const openRecovery=record=>openRequested(record.doc,record.key??null,record);
// `again` writes even a state that a record should already hold.
async function autosave(force=false,again=false){
 if(nothingYet()||!library.db||storageState.blocked||projectBusy||!$('overlay').hidden||waitingForSamples||
   (!force&&(rendering||importing||activeDrags||wheelBurst)))return;
 try{
  const owner=engine,doc=projectDocument(),mark=JSON.stringify([projectKey,doc]),state=stateMark();
  if(mark===sessionMark&&!again)return;
  saveable(doc,false);
  if(savingProject)crossed={state};
  const written=await writeCheckpoint({updated:Date.now(),doc,key:projectKey,id:work.id,from:work.from,state:state===savedState&&(!onPhone()||keptAll())?'saved':'unsaved'});
  if(written)journal.saved={what:'recovery copy',at:Date.now()};
  if(owner===engine){sessionMark=mark;if(written)storedState=state;}
  if(storageState.error.startsWith('Autosave')){storageState.error='';updateStorageNotice();}
 }catch(e){if(e.unsaveable)saveFailed('recovery copy',e);else storageFailure('Autosave',e);}
}
function checkpoint(){
 if(testMode||projectBusy||!$('overlay').hidden)return;
 // On a phone the song may be saving itself at this moment. Then the browser drops what comes after it when the page goes. So
 // there is a second copy, made at once, until the first one is written.
 let copy='';
 if(onPhone()&&!storageState.blocked&&(needsPrompt()||!keptAll()))try{const doc=projectDocument();validateDocument(doc);copy=JSON.stringify({updated:Date.now(),doc,key:projectKey,id:work.id,from:work.from,state:'unsaved'});localStorage.setItem(leftKey,copy);}catch{copy='';}
 const written=autosave(true);
 if(copy)written.then(()=>{if(storedState===stateMark()&&localStorage.getItem(leftKey)===copy)localStorage.removeItem(leftKey);}).catch(()=>{});
 return written;
}
const leftKey='clankbox.phone.left';let taken=null;
// What the last visit left there becomes the recovery copy, unless something newer is stored already.
export const takeLeft=()=>taken??=(async()=>{
 await libraryReady;if(testMode||!library.db||storageState.blocked)return;
 try{
  const text=localStorage.getItem(leftKey);if(!text)return;
  const left=JSON.parse(text),last=await library.read('sessions','last');
  if(listable(left)&&!(last?.updated>=left.updated)){if(last&&recoveryId(last)===left.id)left.key??=last.key??null;await writeCheckpoint(left);ownsLast=null;}
  localStorage.removeItem(leftKey);
 }catch(error){console.warn('The copy from leaving the page could not be read',error);}
})();
// What somebody worked on last in this browser, for the first screen: the newest song that is saved here or was left
// unsaved. Not an example that nobody changed, and not what somebody chose to throw away.
async function findLastSong(){
 await takeLeft();if(!library.db)return null;
 const [songs,sessions]=await Promise.all(['projects','sessions'].map(store=>library.entries(store))),recent=sessions.find(([key])=>key==='last')?.[1];
 const found=songs.filter(([,r])=>listable(r)).map(([key,{doc,updated}])=>({doc,updated,key,recovery:null}));
 if(listable(recent)&&recent.state!=='discarded'){
  const stored=recent.state==='saved'&&found.find(f=>f.key===recent.key),example=recent.key==null&&recent.state!=='unsaved'&&examples.some(e=>e.name===recent.doc.name);
  if(stored){stored.updated=Math.max(stored.updated,recent.updated);stored.copy=recent;}
  else if(!example)found.push({doc:recent.doc,updated:recent.updated,key:recent.key??null,recovery:recent,copy:recent});
 }
 return found.sort((a,b)=>b.updated-a.updated)[0]??null;
}
let lastFound=null;
export const lastSong=()=>testMode?Promise.resolve(null):lastFound??=findLastSong().catch(error=>{console.warn('The last song could not be found',error);return null;});
// What Recover last session brings back, and from when. A copy of saved work says so.
const recoveryNote=({updated,state,doc})=>{
 const from='“'+doc.name+'”, from '+new Date(updated).toLocaleString([],{dateStyle:'medium',timeStyle:'short'});
 return state==='saved'?'Opens '+from+'. It was saved.':state==='discarded'?'Brings back changes you chose not to save: '+from+'.':'Brings back work that was not saved: '+from+'.';
};
// What the page remembers about the song before it, after `Project` holds another one.
function adoptSong(doc,key){
 act('Song opened');
 (function trackIds(value){
  if(!value||typeof value!=='object')return;
  reserveId(value.id);
  for(const v of Object.values(value))trackIds(v);
 })(doc.project);
 projectKey=key;matchedAt=Date.now();sessionName=doc.name;showProjectName();
 setSelected(startupChannel());
 setHeld(false);setOpenedLevel(Project.master.volume);
 setDisplayed(Project.pattern);roll.selection.clear();roll.focus=null;roll.clipboard=[];roll.caret=0;timeScroll.scrollLeft=0;
 arrangement.selected.clear();arrangement.clipboard=[];arrangement.pattern=Project.pattern;
 arrangement.caret=0;arrangement.track=0;arrangement.fit=true;plX.scrollLeft=0;plY.scrollTop=0;
 mixView.id=0;mixView.slot=0;mixView.drag=mixView.via=mixView.shared=mixView.ask=null;
 historyQueue.length=0;setLastMusic(musicalSnapshot());
}
function drawSong(){
 historyButtons();
 $('signature').value=Project.numerator+'/'+Project.denominator;
 $('clip').click();refreshPerformance();paintTransport();renderRack();layoutPlaylist();renderMixer();syncMasterDisplay();
 for(const control of $('studio').querySelectorAll('[role=slider]'))control.refresh?.();
}
// Shows a built-in song behind the welcome screen, before there is any sound.
// Start opens the same song with `loadDocument`.
export function showSong(documentData){
 const doc=validateDocument(documentData);doc.project.mode=opensIn(doc.project);
 for(const prop of Object.keys(Project))if(Object.hasOwn(doc.project,prop)&&prop!=='performance')Project[prop]=doc.project[prop];
 engine.invalidateScore();engine.refreshFrames();adoptSong(doc,null);drawSong();markClean();
}
// `opened` by someone, and not put back: then the Timeline decides between Pattern and Song.
async function loadDocument(documentData,key=null,recovery=null,opened=false){
 requireProjectIdle();
 while(quietSave){await quietSave;requireProjectIdle();}
 const dropped=[],repaired=[],doc=validateDocument(structuredClone(documentData),dropped,repaired),next=doc.project,info=fileInfo(doc),strange=unknownFields(doc);
 if(opened&&!recovery)next.mode=opensIn(next);
 projectBusy=true;
 try{
  flushWheel();await libraryReady;
  if(!engine.ctx)await engine.unlock();
  // Recovered work is clean only when a saved copy holds the same thing.
  const saved=recovery&&key!=null?await library.read('projects',key):null;
  const clean=!recovery||(key!=null?!!saved&&sameDocument(saved.doc,recovery.doc):recovery.state==='saved');
  // Older unsaved work must not overwrite a version saved after it.
  const separate=!clean&&saved?.updated>recovery.updated;
  if(separate)key=null;
  const manifest=new Map(doc.samples.map(item=>[item.id,item]));
  const absent=new Map(),buffers=new Map(),links=new Map(),named=new Map(),relinked=[];
  const sources=[...next.channels.flatMap(c=>[c,...soundSlots(c)]),...next.playlist.clips];
  for(const id of sampleRefs(next)){
   const ref=manifest.get(id)||{id,name:sources.find(c=>c.sampleId===id)?.name||id};
   try{
    const {item,method}=await library.resolve(ref);
    if(!item?.hash){absent.set(id,ref.name);continue;}
    const normal=await library.load(item.id);
    const reversed=next.channels.some(c=>c.sampleId===id&&c.reverse||soundSlots(c).some(s=>s.sampleId===id&&s.reverse));
    const reverse=reversed?library.reversed(item.id):buffers.get(item.id)?.reverse||null;
    buffers.set(item.id,{normal,reverse});
    (method==='name and size'?named:links).set(id,item.id);
    if(method)relinked.push(ref.name+' → '+item.name+' ('+method+')');
   }catch{absent.set(id,ref.name);}
  }
  // Matching content can link silently. A match by name and size is a guess, so
  // the file's own reference stays in the manifest and in the first undo step.
  const manifestFor=map=>refs=>refs.map(ref=>{
   const id=map.get(ref.id);
   if(!id||id===ref.id)return ref;
   const item=library.item(id),{id:was,name,size}=ref;
   // Unlink moves every use of a sound, so it needs this link to be the only one.
   const alone=refs.filter(r=>(map.get(r.id)??r.id)===id).length===1;
   return {...ref,id,hash:item.hash,size:item.size,...(map===named&&alone?{original:{id:was,name,size}}:{})};
  });
  relinkSounds(next,links);
  const refs=manifestFor(links)(doc.samples);
  next.samples=projectSamples(next,refs);
  const unlinked=named.size?structuredClone(next):null;
  relinkSounds(next,named);
  next.samples=projectSamples(next,manifestFor(named)(refs));
  const old=engine,backup={...Project},previousPerformance={...performanceSettings};
  old.halt();midiState.clear();
  if($('dialog').open)$('dialog').close();
  closePads();$('menu').hidden=true;
  for(const [id,entry] of buffers)library.cache.set(id,entry);
  for(const id of absent.keys())library.cache.delete(id);
  // Reuse the unlocked device, but build a fresh set of channel and mixer
  // nodes. Two projects may reuse the same IDs for different instruments.
  let loose=[];
  const fresh=new AudioEngine();fresh.ctx=old.ctx;fresh.noise=old.noise;fresh.workletsReady=old.workletsReady;fresh.workletError=old.workletError;
  try{
   for(const key of Object.keys(performanceSettings))delete performanceSettings[key];
   Object.assign(performanceSettings,next.performance);
   for(const prop of Object.keys(backup))if(Object.hasOwn(next,prop))Project[prop]=next[prop];
   Project.file=info;Project.performance=performanceSettings;Project.record=false;Project.history={past:[],future:[]};
   loose=alignSplits();fresh.frames=timeline();fresh.connectGraph();
  }catch(error){
   Object.assign(performanceSettings,previousPerformance);Object.assign(Project,backup);
   fresh.mixer?.dispose();throw error;
  }
  setEngine(fresh);disposeGraph(old);
  adoptSong(doc,key);
  if(unlinked){
   const before=Object.fromEntries(Object.keys(Project).filter(key=>Object.hasOwn(unlinked,key)).map(key=>[key,unlinked[key]]));
   recordEdit(Project.history,'Link sounds by name and size',musicalSnapshot({...before,performance:performanceSettings}));
  }
  drawSong();
  library.evict();sessionMark='';storedState=null;markClean();
  work={id:itemId(),from:recovery?[...new Set([...(recovery.from??[]),recoveryId(recovery)])]:[]};ownsLast=null;
  if(!clean){
   // The record it came from already holds this state. Wait for an edit.
   savedState='';sessionMark=JSON.stringify([projectKey,projectDocument()]);
  }
  syncDirty();
  const unavailable=missingPlugins(Project);
  // Plugins that somebody opened from a file elsewhere, and whose file is not here.
  const opened=pluginsIn(Project);if(opened.length)await lookAll(Project);
  const lacking=[...new Map(opened.filter(p=>whyNot(p)?.startsWith('needs')).map(p=>[p.sha+p.id,p])).values()],away=lacking.length&&onPhone();
  const faults=engine.workletsReady?null:playbackIssues();
  const missingLanes=Project.playlist.clips.filter(c=>c.type==='automation'&&!targetInfo(c.target,Project));
  const missingMaps=Project.channels.flatMap(c=>c.macros.flatMap(m=>m.mappings.filter(link=>!targetInfo(link.target,Project))
   .map(link=>c.name+' · '+m.name+' → '+targetLabel(link.target))));
  if(strange.length||dropped.length||repaired.length||absent.size||unavailable.length||lacking.length||missingLanes.length||missingMaps.length||loose.length||faults){
   const box=modal(dropped.length?'Project migration':repaired.length?'Project repaired':missingLanes.length||missingMaps.length?'Missing project targets':away?'Needs your computer':unavailable.length||lacking.length?(absent.size?'Missing plugins and samples':'Missing plugins'):absent.size?'Missing samples':faults?'Playback status':strange.length?'Unknown parts':'Split clips');
   if(strange.length)box.append(el('p','warning','This build does not know these parts of the song and does not play them · '+strange.join(', ')),
    el('p','infoLine','They stay in the song and are saved again. A newer Clankbox may use them.'));
   if(dropped.length){
    box.append(el('p','warning','Removed macro mappings during migration. The first valid mapping to each destination was kept.'));
    for(const reason of dropped)box.append(el('p','infoLine',reason));
   }
   if(repaired.length)box.append(el('p','warning','Effects shared an ID. Each now has its own · '+repaired.join(', ')),
    el('p','infoLine','Automation and macros stay on the first one, as before. Settings and sound are unchanged. Save to keep the repair.'));
   if(loose.length)box.append(el('p','warning','Split clips that no longer join their left half · '+loose.map(c=>c.name+' on '+Project.playlist.tracks[c.track].name).join(', ')),
    el('p','infoLine','The left half is gone, of another sound or on another track. These clips stay where they are and no longer move with it when the tempo changes.'));
   if(missingMaps.length)box.append(el('p','warning','Inactive macro mappings are preserved · '+missingMaps.join(', ')));
   if(missingLanes.length)box.append(el('p','warning','Inactive automation · '+missingLanes.map(c=>targetLabel(c.target)).join(', ')),
    el('p','infoLine','These clip targets are missing or unavailable. Points will be preserved when saving.'));
   if(unavailable.length){
    for(const p of unavailable)box.append(el('p','warning',p.location+' · '+p.id+' v'+p.version+' · '+p.status));
    if(unavailable.some(p=>p.version>(plugins.get(p.id)?.version??Infinity)))box.append(el('p','warning',newerPlugin()));
    box.append(el('p','infoLine','Unavailable instruments are silent. Unavailable effects pass dry audio. Saving keeps their settings.'));
   }
   if(away)box.append(el('p','warning','This song uses plugins that play only on a computer · '+lacking.map(p=>p.name).join(', ')),
    el('p','infoLine','Those parts are silent here, and everything else plays. Nothing in the song is lost.'));
   else if(lacking.length)box.append(el('p','warning','These plugins come from a file that is not on this computer · '+lacking.map(p=>p.name+' ('+p.file+')').join(', ')),
    el('p','infoLine','Open the file in the window of its channel or effect. Until then these instruments are silent, and these effects let the sound pass. Nothing in the song is lost.'));
   if(absent.size)box.append(el('p','infoLine','These sounds are muted. Other tracks will play. Restore the matching .clankerbank backup and reopen the project, or replace the missing sounds. The project keeps its references until you do.'));
   if(absent.size)soundRows(box);
   if(faults)box.append(faults,el('p','infoLine','This page could not load its sound processors. Open Clankbox on localhost or in an up-to-date browser.'));
   actionButton('Continue',()=>{});
  }else if(relinked.length)toast('Relinked '+relinked.length+' · '+relinked.slice(0,2).join(' · ')+(named.size?' · Undo or Projects → Check sounds goes back':''));
  else toast(clean?'Opened '+doc.name:'Recovered '+doc.name+' · Not saved yet'+(separate?'. A newer version is saved, so Save makes a separate project.':''));
  return [...absent.values()];
 }finally{projectBusy=false;}
}
// Said of a plugin whose version this build does not have yet.
const newerPlugin=()=>'This song was saved by Clankbox '+Project.file.savedBy+' and needs a newer Clankbox than this one, '+build+', to sound complete.';
// A song file of either kind. All of it is checked before anything changes.
async function openFile(file){
 requireProjectIdle();act('Song file chosen');
 const dialog=$('dialog'),was=dialog.open,origin=$('content').firstChild;
 let song,midi;
 setReadingImports(readingImports+1);
 try{
  await libraryReady;
  // By its first bytes too: some systems leave the end of the name away.
  if(/\.midi?$/i.test(file.name)||isMidi(new Uint8Array(await file.slice(0,4).arrayBuffer()))){midi=null;midi=await openMidi(file);}
  else if(await isSongFile(file)){toast('Checking the song and its sounds…');song=await readSong(file);}
  else if(/\.clankbox$/i.test(file.name))throw new Error('This file is damaged, or it is not a Clankbox song with sounds.');
  else if(file.size>limits.MANIFEST_BYTES)throw new Error('It is too large for a song.');
  else song={doc:readDocument(await file.text()),sounds:[]};
 }catch(error){throw midi===null?error:new Error('Could not open this project. '+error.message);}
 finally{setReadingImports(readingImports-1);}
 // The window it was asked from is gone: another choice was made meanwhile.
 if(dialog.open===was&&(!was||origin===$('content').firstChild))return midi?showMidi(midi,file):openRequested(song.doc,null,null,song.sounds);
}
// Resolve the destination first. No transport, IDs, history or recovery state
// change while the chooser is open. A failed save must never run the switch.
// `opened` runs once the song is there.
function openRequested(target,key=null,recovery=null,sounds=[],opened=()=>{},kept=false){
 requireProjectIdle();applyTyping();
 // A phone saves by itself, so it does that first. It only asks when that did not work.
 if(onPhone()&&!kept&&needsPrompt())return saveFirst().then(()=>openRequested(target,key,recovery,sounds,opened,true));
 const fresh=typeof target==='function';
 if(!fresh)validateDocument(structuredClone(target),[],[]);
 const dialog=$('dialog');
 let name=null;
 const proceed=safe(async(save,discard=false)=>{
  if(switchingProject)return;
  requireProjectIdle();
  switchingProject=true;dialog.inert=true;
  try{
   const leaving=work.id;
   if(save)await saveProject(name?.value());
   // Not prompted after a download, so make sure a recovery copy exists.
   else if(!discard&&checkDirty())await autosave(true);
   // If we just saved over the selected row, its displayed copy is stale.
   const doc=fresh?target():save&&key===projectKey&&!recovery?projectDocument():target;
   // The sounds of a song file come first. If the song then fails, they go again.
   const undo=await addSounds(sounds);
   try{await loadDocument(doc,key,recovery,true);}catch(error){await undo();throw error;}
   if(undo.count){renderLibrary();await noteLibraryChange();}
   opened();
   if(discard)await discardWork(leaving);
   if(fresh){
    if(dock.mode==='single')showPane('rack');
    $('rackScroller').scrollTop=0;
   }
  }finally{switchingProject=false;dialog.inert=false;}
 });
 if(!needsPrompt())return proceed(false);
 const box=modal('Unsaved changes');
 box.append(el('p','','Save changes to “'+sessionName+'” before switching projects?'),
  ...(requested?[el('p','warning','The download is not confirmed and no recovery copy exists.')]:[]),
  el('p','infoLine','Save writes to this browser. Discard leaves your last saved copy unchanged.'));
 if(unnamed())name=nameField(box);
 const cancel=btn('Cancel','Keep working on the current project',()=>dialog.close());
 $('dialogFoot').append(cancel,
  btn('Discard','Continue without saving these edits',()=>proceed(false,true),'danger'),
  btn('Save','Save this project before continuing',()=>proceed(true),'primary','save'));
 cancel.focus();
}
function showNewProject(){
 requireProjectIdle();applyTyping();
 const box=modal('New Project'),phone=onPhone();
 if(!phone)box.append(el('p','infoLine','Both projects use the default Beat Grid. The demo adds reverb sends. Your sample library stays available.'));
 function choice(title,description,blank,song=()=>projectDocument(blank?'Untitled':'Night Shift',createProject(blank))){
  const button=btn('',title,safe(()=>openRequested(song)),'projectChoice');
  button.append(el('strong','',title),el('small','',description));box.append(button);
 }
 if(phone){choice('Empty beat','Start from nothing.',true);choice('Example song','Listen to one and change it.',false,examples[0].song);return;}
 choice('Blank Project','120 BPM · 4/4 · One empty pattern and an empty Timeline',true);
 choice('Starter Demo','Night Shift · 122 BPM · Three patterns and an eight-bar arrangement',false);
}
// A record of the browser's storage may be damaged. It is named and kept, and
// what is left of it can be saved.
const called=record=>typeof record?.doc?.name==='string'&&record.doc.name.trim()?record.doc.name:'No name';
const listable=r=>typeof r?.doc?.name==='string'&&typeof r.doc.project?.tempo==='number';
function damagedRow(record,name,...buttons){
 const row=el('div','fileRow'),details=el('div','grow');details.title=name;
 details.append(el('strong','',name),el('small','warning','Damaged, so it cannot be opened. It stays here until you delete it.'));
 row.append(details,btn('Save raw data','Save what is left of this song to a file',()=>
  download(new Blob([JSON.stringify(record,null,1)??'null'],{type:'application/json'}),fileName(name+' - raw data')+'.json')),...buttons);
 return row;
}
// Opens a record, or shows in its row that it is damaged.
const openOr=(row,record,open,...buttons)=>safe(async()=>{
 try{await open();}catch(error){if(/^Invalid Clankbox project/.test(error.message))row.replaceWith(damagedRow(record,called(record),...buttons));throw error;}
});
async function showProjects(openOnly=false){
 if(openOnly)requireProjectIdle();
 applyTyping();
 const phone=openOnly&&onPhone(),box=modal(phone?'My songs':openOnly?'Open Project':'Projects');$('dialog').classList.add('files');
 $('dialog').addEventListener('close',()=>$('dialog').classList.remove('files'),{once:true});
 const actions=el('div','menuActions');
 if(!openOnly){
  const name=field(box,'Project name',el('input'));
  name.type='text';name.value=sessionName;name.maxLength=limits.PROJECT_NAME;
  const value=()=>name.value.trim()||sessionName;
  const save=btn('Save',keyNames('Save to this browser · Ctrl+S'),safe(async()=>{await saveProject(value());$('dialog').close();}),'primary','save');
  save.dataset.save='';
  actions.append(save,
   btn('Save as new','Save a separate copy',safe(async()=>{await saveProject(value(),true);$('dialog').close();})),
   btn('Save to file','Save the song as a file',()=>saveToFile(value()),'','download'));
 }
 actions.append(btn('Open file','Open a song file · .clankbox, .json or a MIDI file',safe(()=>{requireProjectIdle();$('loadProjectFile').value='';$('loadProjectFile').click();}),openOnly?'primary':'','folder'));
 if(openOnly&&!phone&&meetingsWork())actions.append(btn('From my phone','Bring a song over from your phone',safe(fromPhone)));
 // A phone has no mouse to drop a file with, and there the songs come first.
 if(phone){const list=el('div');box.append(list);$('dialogFoot').append(actions);try{await listProjects(box,list,openOnly);}finally{if(list.isConnected)box.append(exampleRows());}return;}
 if(!openOnly&&soundsNeedCheck())actions.append(btn('Check sounds','Review missing sounds and sounds linked by name',checkSounds));
 box.append(actions,...(linksWork()?[]:[el('p','infoLine',NO_LINKS)]),el('p','infoLine','You can also drop a song file or a MIDI file on this window. Save to file can put your own sounds into the file.'),
  el('div','caps sheetLabel','Saved in this browser'));
 const list=el('div');box.append(list);
 // Last, so that no row moves under the pointer when the saved songs have been read.
 try{await listProjects(box,list,openOnly);}finally{if(openOnly&&list.isConnected)box.append(exampleRows());}
}
async function listProjects(box,list,openOnly){
 await libraryReady;
 if(!list.isConnected)return;
 if(!openOnly)storagePanel(box);
 if(!library.db){list.append(el('p','warning','Local storage unavailable. Use song files instead.'));return;}
 const [songs,sessions]=await Promise.all(['projects','sessions'].map(store=>library.entries(store)));
 const note=keepNote(savingRisk(navigator.userAgent),linksWork());if(note)list.append(el('p','infoLine',note));
 const newest=(a,b)=>(b[1]?.updated||0)-(a[1]?.updated||0),recent=sessions.find(([key])=>key==='last')?.[1];
 if(!list.isConnected)return;
 if(!songs.length)list.append(el('p','infoLine',onPhone()?'Nothing saved here yet.':keyNames('No saved projects yet. Press Ctrl+S to save this session.')));
 for(const [key,r] of songs.sort(newest)){
  const remove=openOnly&&!onPhone()?[]:[btn('Delete','Delete this saved copy',()=>confirmAction(onPhone()?'Delete this song':'Delete saved project',onPhone()?'“'+called(r)+'” is gone from this phone afterwards.':'Remove “'+called(r)+'” from this browser? Your samples are kept.',safe(async()=>{
    await library.write(['projects'],s=>s('projects').delete(key));
    // Nothing holds this song any more, not even a download asked for earlier.
    if(projectKey===key){projectKey=null;savedState='';requestedState=null;syncDirty();checkDirty();await autosave(true);}
    toast(onPhone()?'Deleted.':'Saved copy deleted');
   })))];
  if(!listable(r)){list.append(damagedRow(r,called(r),...remove));continue;}
  const row=el('div','fileRow'),details=el('div','grow');
  const size=r.size??new Blob([JSON.stringify(r.doc)]).size;
  details.title=r.doc.name;
  details.append(el('strong','',r.doc.name),el('small','',new Date(r.updated).toLocaleString()+(onPhone()?'':' · '+sizeLabel(size)+' JSON')+' · '+r.doc.project.tempo+' BPM'));
  row.append(details,btn('Open','Open '+r.doc.name,openOr(row,r,()=>openRequested(r.doc,key),...remove)),...remove);
  list.append(row);
 }
 // On a phone every song saves itself. So this is only for work that is saved nowhere else.
 if(listable(recent)&&!(onPhone()&&recent.state==='saved')){
  const row=el('div','recoverRow'),details=el('div','grow');details.append(el('small','',recoveryNote(recent)));
  row.append(details,btn('Recover last session',recoveryNote(recent),safe(()=>openRecovery(recent))));list.append(row);
 }
 // A damaged one is listed too, wherever it lies.
 const kept=sessions.filter(([key,r])=>key==='last'?!listable(r):!listable(r)||r.id!==recent?.id).sort(newest);
 if(!kept.length)return;
 list.append(el('div','caps sheetLabel','Unsaved work kept for recovery'));
 for(const [key,r] of kept){
  const when=r?.updated?new Date(r.updated).toLocaleString():'an unknown time';
  const discard=btn('Discard','Remove this recovery copy',()=>confirmAction('Discard recovery','Remove the unsaved copy of “'+called(r)+'” from '+when+'? This cannot be undone.',safe(async()=>{
   await library.write(['sessions'],s=>s('sessions').delete(key));if(r?.id===work.id)storedState=null;toast('Recovery copy discarded');
  })));
  if(!listable(r)){list.append(damagedRow(r,called(r),discard));continue;}
  const row=el('div','fileRow kept'),details=el('div','grow');
  details.title=r.doc.name;
  details.append(el('strong','',r.doc.name),el('small','',when+' · '+r.doc.project.tempo+' BPM'));
  row.append(details,btn('Recover','Open this unsaved work',openOr(row,r,()=>openRecovery(r),discard)),discard);
  list.append(row);
 }
}

function installProjects(){
 document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint();});
 window.addEventListener('pagehide',()=>{
  const pending=checkpoint();
  if(storageState.release){
   const release=storageState.release;storageState.release=null;
   Promise.resolve(pending).finally(release);
  }
 });
 // Another tab may have written while this page was frozen.
 window.addEventListener('pageshow',e=>{ownsLast=null;if(e.persisted&&!testMode)acquireStorage(true);});
 $('newProject').onclick=safe(showNewProject);
 $('openProject').onclick=safe(()=>showProjects(true));
 $('projects').onclick=safe(()=>showProjects());
 $('saveFile').onclick=()=>saveToFile(sessionName);
 $('saveNow').onclick=safe(saveNow);
 $('loadProjectFile').onchange=safe(async e=>{
  const file=e.target.files[0];if(file)await openFile(file);
 });
 // Before the browser panel, which would take a song file for a sound.
 window.addEventListener('drop',safe(async e=>{
  const files=[...e.dataTransfer?.files??[]],song=files.find(f=>/\.(clankbox|json|midi?)$/i.test(f.name));
  if(!song)return;
  e.preventDefault();e.stopImmediatePropagation();clearDrop();
  if(!$('overlay').hidden)throw new Error('Start audio first, then drop your song.');
  if(files.length>1)throw new Error('Drop one song file at a time.');
  if($('dialog').open&&!$('dialog').classList.contains('files'))throw new Error('Close the editor before dropping files.');
  await openFile(song);
 }),true);
 takeLeft().then(safe(async()=>{
  if(!library.db)return;
  const recent=await library.read('sessions','last').catch(e=>storageFailure('Recovery read',e));
  if(!recent)return;
  // The list under Projects names a damaged one.
  if(!listable(recent)){toast('The last session is damaged. Projects shows it and can save its raw data.');return;}
  // The large button already opens this one.
  const last=await lastSong();if(last?.copy&&recoveryId(last.copy)===recoveryId(recent))return;
  const button=$('recover');
  button.hidden=$('recoverNote').hidden=false;button.title=$('recoverNote').textContent=recoveryNote(recent);
  button.onclick=safe(async e=>{
   e.stopPropagation();await startAudio(false,true);
   const record=await library.read('sessions','last');
   if($('overlay').hidden&&record)await openRecovery(record);
   offerLink();await offerUnfinished();
  });
 }));
 if(!testMode)setInterval(()=>{autosave();updateStorageNotice();},limits.AUTOSAVE_MS);
}
function setRendering(value){rendering=value;}
function setSessionName(value){sessionName=value;}
export {markUnsaved,savingProject,openFile,newerPlugin,autosave,catchUp,saveToFile,checkDirty,needsPrompt,showNewProject,fileName,installProjects,loadDocument,markClean,openRequested,projectBusy,
 writeProjectFile,writeSong,projectDocument,projectKey,rendering,requireDB,saveProject,savedState,sessionMark,sessionName,
 requireProjectIdle,setRendering,setSessionName,showProjectName,showProjects,switchingProject,syncDirty};
