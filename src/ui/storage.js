import {savingRisk} from '../core/keep-note.js';
import * as limits from '../core/limits.js';
import {databaseName,testHost,testMode} from '../environment.js';
import {yieldUI} from '../engine/export.js';
import {STORAGE_GONE,buildBank,credited,library,sizeLabel} from '../storage/library.js';
import {$,btn,el,toast} from './dom.js';
import {download,friendly,importing,renderLibrary,safe,setDatabaseReady,writeFile} from './browser.js';
import {saveFailed} from '../core/journal.js';
import {pluginFiles,readList} from '../storage/open-plugins.js';
import {showReport} from './problems.js';
import {reviewItems} from '../core/sounds.js';
import {readPresets} from './presets.js';
import {onPhone} from './phone.js';
import {catchUp,saveToFile,sessionName} from './projects.js';

// Device settings live in IndexedDB. Lock handles, progress and the dirty
// baseline are session-only and never serialized into a song.
const storageState={blocked:false,free:false,taking:false,lock:'unavailable',release:null,persistent:'unknown',usage:null,quota:null,
 lastBackup:0,addedAt:0,error:'',requested:false,backupRequested:0,
 // When the backup notice was closed, and the sounds that somebody else made.
 closedAt:0,notMine:new Set()};
function storageFailure(action,error){
 saveFailed(action,error);
 storageState.error=action+' failed · '+friendly(error);
 updateStorageNotice();toast(storageState.error);
}
function backupDue(now=Date.now()){
 return library.index.size>0&&(!storageState.lastBackup||storageState.addedAt>storageState.lastBackup||
  now-storageState.lastBackup>=limits.BACKUP_INTERVAL);
}
// Closed by hand. It comes back with the next new sound, or after a week.
const resting=(now=Date.now())=>storageState.closedAt>0&&now-storageState.closedAt<limits.NOTICE_REST&&
 [...library.index.values()].every(item=>item.date<=storageState.closedAt);
// A phone has neither the Browser nor this menu, so it is not told.
const DUE='Library backup due · New sounds or 30 days since backup. Use Browser → Library menu → Export library.';
const keep=(key,value)=>library.db&&!storageState.blocked?library.write(['settings'],s=>s('settings').put(value,key)).catch(e=>storageFailure('Settings',e)):null;
const OTHER_TAB='This song is open in another tab, so this tab can’t save in the browser. Use Save to file to keep changes made here.';
// For a song that the format refuses. Its button leads to the same window as Save.
export const UNSAVEABLE='This song cannot be saved right now, because one setting in it is broken. It is still open here.';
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
  storageState.error||library.warning||(storageState.backupRequested>storageState.lastBackup&&storageState.backupRequested>=storageState.addedAt?requested:backupDue()&&!resting()&&!onPhone()?DUE:'');
 // The same message again must not take the focus from its button.
 if(message&&!notice.hidden&&notice.firstChild?.textContent===message)return;
 notice.hidden=!message;notice.textContent=message;
 if([OTHER_TAB,UNSAVEABLE].includes(message)||message&&message.includes(STORAGE_GONE))notice.append(' ',btn('Save to file','Save this song as a file',()=>saveToFile(sessionName)));
 if(message===TAB_CLOSED)notice.append(' ',btn('Take over saving','Save in the browser from this tab again',safe(takeOver)));
 if(message===requested)notice.append(' ',btn('The file arrived','Record this library backup',safe(async()=>{
  await recordBackup(storageState.backupRequested);toast('Library backup recorded');
 })));
 if(message===DUE)notice.append(el('span','grow'),btn('','Close this notice. It comes back when you add sounds, or in a week',()=>{storageState.closedAt=Date.now();keep('noticeClosed',storageState.closedAt);updateStorageNotice();},'icon','close'));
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
const soundKey=item=>item.hash??item.id;
// Only the person at the screen knows whether a sound is their own, so it is asked once.
function reviewBefore(items,proceed){
 const flagged=reviewItems(items.map(credited));
 if(!flagged.length)return proceed();
 const open=flagged.filter(item=>item.licence==='unknown'&&library.item(item.id)&&!storageState.notMine.has(soundKey(item)));
 const dialog=el('dialog'),several=open.length>1,buttons=el('div','flex');
 const cancel=btn('Cancel','Go back without writing a file',()=>dialog.close());
 dialog.id='licenceReview';
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.addEventListener('keydown',event=>event.stopPropagation());
 // What was answered is not asked again. The rest gets the full notice.
 const answer=mine=>{
  for(const item of open)if(!mine.includes(item))storageState.notMine.add(soundKey(item));
  if(mine.length<open.length)keep('notMine',[...storageState.notMine]);
  if(mine.length){library.own(mine.map(item=>item.id)).catch(e=>storageFailure('Settings',e));renderLibrary();}
  const rest=flagged.filter(item=>!mine.includes(item));
  if(rest.length)creditNotice(dialog,rest,cancel,proceed);else{dialog.close();proceed();}
 };
 document.body.append(dialog);
 if(!open.length)creditNotice(dialog,flagged,cancel,proceed);
 else{
  const title=several?'Did you make these sounds yourself?':'Did you make this sound yourself?',list=el('ul');
  for(const item of open)list.append(el('li','',item.name));
  const some=()=>{
   const boxes=open.map(item=>{const box=el('input');box.type='checkbox';return [item,box];});
   list.replaceChildren(...boxes.map(([item,box])=>{const line=el('li'),row=el('label','switch');row.append(box,item.name);line.append(row);return line;}));hint.textContent='Click the sounds you made yourself.';
   buttons.replaceChildren(cancel,btn('Continue','Keep these answers and continue',()=>answer(boxes.filter(([,box])=>box.checked).map(([item])=>item)),'primary'));boxes[0][1].focus();
  };
  const hint=el('p','infoLine','Recorded, sung, played or built by you counts. Clankbox remembers your answer.');
  buttons.append(cancel,several?btn('Not all of them','Choose which ones are yours',some):btn('No','Somebody else made it',()=>answer([])),
   btn(several?'Yes, all of them':'Yes, I made it','Use it as your own work',()=>answer(open),'primary'));
  dialog.setAttribute('aria-label',title);dialog.append(el('h3','',title),hint,list,buttons);
 }
 dialog.showModal();cancel.focus();
}
function creditNotice(dialog,flagged,cancel,proceed){
 const list=el('ul'),buttons=el('div','flex');dialog.setAttribute('aria-label','Review sample licences');
 for(const item of flagged){
  list.append(el('li','',[item.licence,item.name,item.author||'Unknown author',item.source||'Unknown source'].join(' · ')));
 }
 const confirm=btn('Continue','Confirm licence review and continue',()=>{
  dialog.close();proceed();
 },'primary');
 buttons.append(cancel,confirm);
 dialog.replaceChildren(el('h3','','Review sample licences'),el('p','infoLine',
  'Credit CC-BY authors and check permissions for unknown licences before sharing. Continue with this download?'),list,buttons);cancel.focus();
}
const LEFT_OUT='Plugins that you opened from a file are not in it, so keep their files.';
const shareBank=safe(async()=>{
 await libraryReady;
 if(importing)throw new Error('Wait for the import to complete before backing up.');
 await readList();
 return reviewBefore([...library.index.values()],safe(()=>backupLibrary()));
});
async function backupLibrary(picker=window.showSaveFilePicker?.bind(window)){
 const started=Date.now(),bank=await buildBank();
 const written=await writeFile(bank,'Clankbox-library-'+new Date().toISOString().slice(0,10)+'.clankerbank','Clankbox library',picker,download)
  .catch(error=>{if(error.name==='AbortError')return false;throw Error('Could not save the backup. Check folder permissions and free space. '+error.message);});
 if(written===false)return;
 if(!written){
  storageState.backupRequested=started;updateStorageNotice();
  toast('Download requested. Check that the .clankerbank file arrived.'+(pluginFiles().length?' '+LEFT_OUT:''));return;
 }
 await recordBackup(started);toast('Saved '+written+(pluginFiles().length?'. '+LEFT_OUT:''));
}
async function recordBackup(date){
 if(library.db&&!storageState.blocked)await library.write(['settings'],s=>s('settings').put(date,'lastBackup'));
 storageState.lastBackup=date;updateStorageNotice();
}
function storagePanel(box){
 const info=el('p','infoLine'),actions=el('div','menuActions');
 const refresh=async()=>{
  await Promise.all([storageInfo(),readList()]);
  const {usage,quota,persistent,blocked}=storageState,safe=persistent==='granted';
  info.textContent=(blocked?'This song is open in another tab, and only that tab can save in the browser. ':'')+'Your songs and sounds are kept in this browser, on this computer. '+
   (savingRisk(navigator.userAgent)?'':safe?'The browser keeps them until you delete them or its site data.':'If the disk gets full, the browser may delete them. Save the songs you care about to a file.')+
   (usage===null||!quota?'':' They use '+sizeLabel(usage)+' of the '+sizeLabel(quota)+' the browser allows.')+(pluginFiles().length?' A library backup holds your sounds. '+LEFT_OUT:'');
  protect.hidden=safe;
 };
 const protect=btn('Protect my songs','Ask the browser not to delete your songs and sounds when the disk gets full',async()=>{
  const said=await requestPersistence();await refresh();
  toast(said==='granted'&&savingRisk(navigator.userAgent)==='safari'?'Safari said yes, but it may still delete songs you don’t open for a week.':said==='granted'?'The browser now keeps your songs and sounds.':'The browser said no. Save the songs you care about to a file.');
 });
 actions.append(protect,
  btn('Report a problem','Save a report about what went wrong',showReport),
  btn('Back up library','Download a .clankerbank file',shareBank));
 box.append(info,actions);refresh();
}
let libraryReady;
async function readSettings(){
 const [backup,added,closed,others]=await Promise.all(['lastBackup','addedAt','noticeClosed','notMine'].map(k=>library.read('settings',k)));
 storageState.lastBackup=backup||0;storageState.addedAt=added||0;storageState.closedAt=closed||0;storageState.notMine=new Set(Array.isArray(others)?others:[]);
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
