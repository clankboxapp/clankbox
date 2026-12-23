import * as limits from '../core/limits.js';
import {databaseName,testHost,testMode} from '../environment.js';
import {yieldUI} from '../engine/export.js';
import {STORAGE_GONE,buildBank,library,sizeLabel} from '../storage/library.js';
import {$,btn,el,toast} from './dom.js';
import {download,friendly,importing,renderLibrary,safe,setDatabaseReady,writeFile} from './browser.js';
import {saveFailed} from '../core/journal.js';
import {showReport} from './problems.js';
import {reviewItems} from '../core/sounds.js';
import {readPresets} from './presets.js';
import {catchUp,saveToFile,sessionName} from './projects.js';

// Device settings live in IndexedDB. Lock handles, progress and the dirty
// baseline are session-only and never serialized into a song.
const storageState={blocked:false,free:false,taking:false,lock:'unavailable',release:null,persistent:'unknown',usage:null,quota:null,
 lastBackup:0,addedAt:0,error:'',requested:false,backupRequested:0};
function storageFailure(action,error){
 saveFailed(action,error);
 storageState.error=action+' failed · '+friendly(error);
 updateStorageNotice();toast(storageState.error);
}
function backupDue(now=Date.now()){
 return library.index.size>0&&(!storageState.lastBackup||storageState.addedAt>storageState.lastBackup||
  now-storageState.lastBackup>=limits.BACKUP_INTERVAL);
}
const OTHER_TAB='This song is open in another tab, so this tab can’t save in the browser. Use Save to file to keep changes made here.';
const TAB_CLOSED='The other tab is closed, so this tab can save in the browser.';
// This tab holds the lock already, but first reads what the other one stored.
const TAKING='Reading what the other tab saved. This tab can save in a moment.';
const requested='Library backup · Download requested. Check that the .clankerbank file arrived.';
// The answer to Save in a tab that may not: what the bar says, and its button.
async function savingBlocked(){
 if(storageState.taking)return new Error(TAKING);
 const {held}=await navigator.locks.query();if(storageState.taking)return new Error(TAKING);
 storageState.free=!held.some(lock=>lock.name===LOCK);updateStorageNotice();
 return storageState.free?Object.assign(new Error(TAB_CLOSED),{action:['Take over saving',safe(takeOver)]}):new Error(OTHER_TAB);
}
function updateStorageNotice(){
 const notice=$('storageNotice');
 const message=storageState.taking?TAKING:storageState.blocked?storageState.free?TAB_CLOSED:OTHER_TAB:
  storageState.error||library.warning||(storageState.backupRequested>storageState.lastBackup&&storageState.backupRequested>=storageState.addedAt?requested:backupDue()?'Library backup due · New sounds or 30 days since backup. Use Browser → Library menu → Export library.':'');
 // The same message again must not take the focus from its button.
 if(message&&!notice.hidden&&notice.firstChild?.textContent===message)return;
 notice.hidden=!message;notice.textContent=message;
 if(message===OTHER_TAB||message&&message.includes(STORAGE_GONE))notice.append(' ',btn('Save to file','Save this song as a file',()=>saveToFile(sessionName)));
 if(message===TAB_CLOSED)notice.append(' ',btn('Take over saving','Save in the browser from this tab again',safe(takeOver)));
 if(message===requested)notice.append(' ',btn('The file arrived','Record this library backup',safe(async()=>{
  await recordBackup(storageState.backupRequested);toast('Library backup recorded');
 })));
 $('storageWake').textContent=storageState.blocked||storageState.error||library.warning?message:'';
 $('storageWake').hidden=!$('storageWake').textContent;
}
const LOCK='ClankerStudio-writer-'+databaseName;
let watching=false;
// Wait for the tab that saves to close. The lock goes straight back, so that a
// reload of that tab finds it free, and taking over is the user's choice.
async function watchTab(){
 if(watching)return;
 watching=true;
 try{
  while(storageState.blocked){
   if(!storageState.free&&!storageState.taking)await navigator.locks.request(LOCK,()=>{});
   await new Promise(ok=>setTimeout(ok,limits.TAB_CHECK_MS));
   // The lock that this tab holds itself is no other tab.
   if(storageState.taking)continue;
   const {held}=await navigator.locks.query();if(storageState.taking)continue;
   storageState.free=!held.some(lock=>lock.name===LOCK);
   if(storageState.blocked)updateStorageNotice();
  }
 }catch{}finally{watching=false;}
}
// What the other tab stored comes first. Only then may this one write.
async function reread(){
 if(!library.db)return;
 await library.readIndex();await readPresets();await readSettings();renderLibrary();
 const message=await catchUp();if(message)toast(message);
}
async function takeOver(){
 if(storageState.taking)return;
 await acquireStorage(true);
 if(storageState.blocked){storageState.free=false;updateStorageNotice();toast('Another tab saves in the browser again.');}
}
function acquireStorage(again=false){
 if(!navigator.locks)return Promise.resolve();
 return new Promise(ready=>{
  navigator.locks.request(LOCK,{ifAvailable:true},async lock=>{
   if(lock&&again){
    storageState.taking=true;updateStorageNotice();
    await reread().catch(e=>storageFailure('Reading storage',e));
   }
   storageState.blocked=!lock;storageState.free=storageState.taking=false;if(!lock)watchTab();storageState.lock=lock?'writer':'read-only';
   updateStorageNotice();ready();
   if(lock)return new Promise(resolve=>storageState.release=resolve);
  }).catch(()=>{storageState.lock='unavailable';ready();});
 });
}
async function storageInfo(api=navigator.storage){
 if(!api)return;
 try{
  const result=await api.estimate?.();
  storageState.usage=result?.usage??null;storageState.quota=result?.quota??null;
  if(await api.persisted?.())storageState.persistent='granted';
 }catch{storageState.usage=storageState.quota=null;}
}
async function requestPersistence(api=navigator.storage){
 storageState.requested=true;
 try{storageState.persistent=api?.persist?(await api.persist()?'granted':'denied'):'unavailable';}
 catch{storageState.persistent='denied';}
 await storageInfo(api);
 return storageState.persistent;
}
async function noteLibraryChange(){
 storageState.addedAt=Date.now();
 if(library.db)try{await library.write(['settings'],s=>s('settings').put(storageState.addedAt,'addedAt'));}
 catch(e){storageFailure('Library reminder',e);}
 updateStorageNotice();
}
function reviewBefore(items,proceed){
 const flagged=reviewItems(items);
 if(!flagged.length)return proceed();
 const dialog=el('dialog'),list=el('ul'),buttons=el('div','flex');
 dialog.id='licenceReview';dialog.setAttribute('aria-label','Review sample licences');
 for(const item of flagged){
  list.append(el('li','',[item.licence,item.name,item.author||'Unknown author',item.source||'Unknown source'].join(' · ')));
 }
 const cancel=btn('Cancel','Go back without writing a file',()=>dialog.close());
 const confirm=btn('Continue','Confirm licence review and continue',()=>{
  dialog.close();proceed();
 },'primary');
 buttons.append(cancel,confirm);
 dialog.append(el('h3','','Review sample licences'),el('p','infoLine',
  'Credit CC-BY authors and check permissions for unknown licences before sharing. Continue with this download?'),list,buttons);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.addEventListener('keydown',event=>event.stopPropagation());
 document.body.append(dialog);dialog.showModal();cancel.focus();
}
const shareBank=safe(async()=>{
 await libraryReady;
 if(importing)throw new Error('Wait for the import to complete before backing up.');
 return reviewBefore([...library.index.values()],safe(()=>backupLibrary()));
});
async function backupLibrary(picker=window.showSaveFilePicker?.bind(window)){
 const started=Date.now(),bank=await buildBank();
 const written=await writeFile(bank,'Clankbox-library-'+new Date().toISOString().slice(0,10)+'.clankerbank','Clankbox library',picker,download)
  .catch(error=>{if(error.name==='AbortError')return false;throw Error('Could not save the backup. Check folder permissions and free space. '+error.message);});
 if(written===false)return;
 if(!written){
  storageState.backupRequested=started;updateStorageNotice();
  toast('Download requested. Check that the .clankerbank file arrived.');return;
 }
 await recordBackup(started);toast('Saved '+written);
}
async function recordBackup(date){
 if(library.db&&!storageState.blocked)await library.write(['settings'],s=>s('settings').put(date,'lastBackup'));
 storageState.lastBackup=date;updateStorageNotice();
}
function storagePanel(box){
 const info=el('p','infoLine'),actions=el('div','menuActions');
 const refresh=async()=>{
  await storageInfo();
  const {usage,quota,persistent,lock}=storageState;
  info.textContent='Browser storage · '+(usage===null?'Estimate unavailable':sizeLabel(usage)+' used of '+sizeLabel(quota))+
   ' · Persistence '+persistent+' · Tab '+lock+(persistent==='denied'?' · Keep file backups.':'');
 };
 actions.append(btn('Request persistence','Ask the browser to protect stored data from eviction',async()=>{await requestPersistence();await refresh();}),
  btn('Report a problem','Save a report about what went wrong',showReport),
  btn('Back up library','Download a .clankerbank file',shareBank));
 box.append(info,actions);refresh();
}
let libraryReady;
async function readSettings(){
 const [backup,added]=await Promise.all(['lastBackup','addedAt'].map(k=>library.read('settings',k)));
 storageState.lastBackup=backup||0;storageState.addedAt=added||0;
}

function installStorage(){
 libraryReady=acquireStorage().then(()=>testMode?testHost.seed():undefined).then(()=>library.open()).then(async()=>{
  if(library.db){
   try{await readSettings();}catch(e){storageFailure('Settings',e);}
  }
  setDatabaseReady(true);renderLibrary();updateStorageNotice();
  library.background=yieldUI().then(()=>library.upgradeHashes()).catch(e=>storageFailure('Sample indexing',e));
 });
}

export {savingBlocked,acquireStorage,backupDue,backupLibrary,installStorage,storageInfo,
 libraryReady,noteLibraryChange,requestPersistence,reviewBefore,shareBank,storageFailure,
 storagePanel,storageState,updateStorageNotice};
