// Phase 21: a user's work survives lost sounds, recovery, downloads and
// duplicate effect IDs.
import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,makeFx,makePattern,mixTracks,newId,patternClip,pianoNote,stripById,
 toDocument} from '../core/project.js';
import {makeLayer,makePad} from '../core/pads.js';
import {PADS} from '../core/limits.js';
import {effectTarget,newAutomation,targetInfo} from '../core/automation.js';
import {validateDocument} from '../core/validation.js';
import {engine} from '../engine/audio-engine.js';
import {encodeWav,renderAudio} from '../engine/export.js';
import {buildBank,library,parseBank} from '../storage/library.js';
import {browse,importEntries,installSample,setDownload} from '../ui/browser.js';
import {travelHistory} from '../ui/history.js';
import {moveEffect,putEffect} from '../ui/mixer.js';
import {addAudioClip} from '../ui/playlist.js';
import {storePreset} from '../ui/presets.js';
import {autosave,checkDirty,projectBusy,projectDocument,projectKey,saveProject,showProjects,switchingProject,
 writeProjectFile} from '../ui/projects.js';
import {addChannel} from '../ui/rack.js';
import {backupDue,backupLibrary,storageState} from '../ui/storage.js';
import {setTempo} from '../ui/transport.js';
import {difference} from './oscillators.js';
import {peakOf} from './dynamics.js';

export async function protectChecks({test,assert,nap,log,until,loadDocument}){
 const blank=()=>loadDocument(toDocument(createProject(true),'Blank',[]));
 const wav=(hz,seconds=.5)=>encodeWav({length:48000*seconds,sampleRate:48000,numberOfChannels:2,
  getChannelData:()=>Float32Array.from({length:48000*seconds},(_,i)=>.4*Math.sin(2*Math.PI*hz*i/48000)*(1-i/48000/seconds))},16);
 const add=async(hz,name,seconds)=>library.add(await wav(hz,seconds),{name,folder:'My Samples'});
 const button=(label,root=$('dialog'))=>[...root.querySelectorAll('button')].find(b=>b.textContent===label);
 const press=(label,root)=>{const b=button(label,root);assert(b,'missing button '+label);b.click();};
 const title=()=>$('dialog').open?$('dialogTitle').textContent:'';
 const settled=()=>until(()=>!switchingProject&&!projectBusy&&!$('dialog').open,'project switch');
 const rejects=async(fn,part='')=>{try{await fn();}catch(e){assert(e.message.includes(part),'message '+e.message);return e.message;}throw Error('expected a rejection '+part);};

 // R1 ----------------------------------------------------------------------
 const clearSounds=async()=>{await blank();for(const id of [...library.index.keys()])await library.remove(id);};
 await test('Phase 21 · R1 the same name and size never takes over a known sound',async()=>{
  await clearSounds();
  const first=await add(211,'Kick.wav');await installSample(first);await addAudioClip(first.id,2,0);
  const doc=projectDocument(),hash=first.hash;assert(doc.samples.find(s=>s.id===first.id).hash===hash,'saved hash');
  await blank();await library.remove(first.id);
  const other=await add(317,'Kick.wav');
  assert(other.size===first.size&&other.hash!==hash&&other.id!==first.id,'the two files should differ only in content');
  const absent=await loadDocument(doc);
  const kept=()=>Project.channels.at(-1).sampleId===first.id&&Project.playlist.clips.at(-1).sampleId===first.id&&
   projectDocument().samples.some(s=>s.id===first.id&&s.hash===hash);
  assert(absent.join()==='Kick.wav'&&kept(),'the saved reference changed without a decision');
  assert(!library.cache.has(first.id)&&!Project.samples.some(s=>s.id===other.id),'the sound should be muted');
  // An explicit choice, with a plain warning, one undo step and no surprise.
  press('Replace…');await until(()=>$('content').querySelector('#samplePicker .pick'),'sound list');
  [...$('content').querySelectorAll('#samplePicker .pick')].find(b=>b.title==='Load Kick.wav').click();
  await until(()=>title()==='Replace sound','confirmation');
  assert($('content').textContent.includes('different recording')&&kept(),'warning');
  press('Replace sound');await until(()=>Project.channels.at(-1).sampleId===other.id,'replacement');
  assert(Project.playlist.clips.at(-1).sampleId===other.id&&library.cache.has(other.id)&&checkDirty(),'clip and dirty state');
  $('dialog').close();travelHistory(false);await calm(30);assert(kept(),'undo');
 });
 await test('Phase 21 · R1 the same audio relinks under another name, and an old reference can go back',async()=>{
  await clearSounds();
  const first=await add(223,'Before.wav');await installSample(first);const doc=projectDocument();
  await blank();await library.remove(first.id);
  const renamed=await add(223,'After.wav');
  assert(!(await loadDocument(doc)).length&&Project.channels.at(-1).sampleId===renamed.id,'same content');
  assert(!Project.history.past.length&&!projectDocument().samples.some(s=>s.original),'an exact match needs no way back');
  // Projects from before hashes: name and size still link, and say so.
  const old=structuredClone(doc),ref=old.samples.find(s=>s.id===first.id);delete ref.hash;ref.name='After.wav';
  assert(!(await loadDocument(old)).length&&Project.channels.at(-1).sampleId===renamed.id,'name and size');
  assert($('toast').textContent.includes('name and size'),'message '+$('toast').textContent);
  const record=projectDocument().samples.find(s=>s.id===renamed.id).original;
  assert(record?.id===first.id&&record.name==='After.wav'&&record.size===first.size,'original reference is not recorded');
  travelHistory(false);await calm(30);
  assert(Project.channels.at(-1).sampleId===first.id&&!projectDocument().samples.some(s=>s.hash),'undo the link');
  travelHistory(true);await calm(30);assert(Project.channels.at(-1).sampleId===renamed.id,'redo the link');
  // Still possible after saving and reopening.
  await loadDocument(JSON.parse(JSON.stringify(projectDocument())));
  await showProjects();press('Check sounds');press('Unlink');
  assert(Project.channels.at(-1).sampleId===first.id&&!library.cache.has(first.id),'unlink after reopening');
  $('dialog').close();
 });
 await test('Phase 21 · R1 deleting a sound lists what uses it',async()=>{
  await clearSounds();
  const used=await add(229,'Used.wav'),free=await add(233,'Free.wav');
  await installSample(used);const key=await saveProject('Song with Used',true);setTempo(131);await autosave(true);
  const c=makeChannel('drumPads');c.kit={pads:Array.from({length:PADS},(_,i)=>makePad(i))};c.kit.pads[3].layers=[makeLayer(used)];
  await storePreset('drumPads','Kit with Used',c.kit);
  await blank();browse('all');
  const ask=item=>{
   $('library').querySelector('[data-sample="'+item.id+'"] [title="Sample actions"]').click();press('Delete sample',$('menu'));
  };
  ask(free);await until(()=>title()==='Delete sample','simple confirmation');
  assert(!$('content').querySelector('li'),'nothing uses Free');$('dialogFoot').firstChild.click();
  await until(()=>!library.item(free.id),'one click delete');
  ask(used);await until(()=>title()==='Delete sample'&&$('content').querySelector('li'),'usage list');
  const text=$('content').textContent;
  for(const part of ['Song with Used','Kit with Used','ecovery'])assert(text.includes(part),'not listed: '+part);
  $('closeDialog').click();assert(library.item(used.id),'cancel');
  ask(used);await until(()=>button('Delete anyway'),'second list');press('Delete anyway');
  await until(()=>!library.item(used.id),'confirmed delete');
  await library.write(['projects','presets','sessions'],s=>{s('projects').delete(key);s('presets').delete(['drumPads','Kit with Used']);s('sessions').clear();});
 });
 await test('Phase 21 · R1 projects and a bank restore to the same audio',async()=>{
  await clearSounds();
  const layer=await add(241,'Reversed.wav',.4),clip=await add(251,'Clip.wav',.7);
  const c=makeChannel('drumPads');c.kit={pads:Array.from({length:PADS},(_,i)=>makePad(i))};
  c.kit.pads[0].layers=[Object.assign(makeLayer(layer),{reverse:true})];
  const p=createProject(true),pat=makePattern('Pads',[c],16);
  p.channels=[c];p.patterns=[pat];p.pattern=pat.id;p.playlist.clips=[patternClip(pat,0,0)];p.mode='song';
  pat.notes[c.id]=[0,4,9].map(start=>pianoNote(48,start,1,.9));
  await loadDocument(toDocument(p,'Restore',[]));await addAudioClip(clip.id,3,2);
  const key=await saveProject('Restore',true),doc=JSON.parse(JSON.stringify((await library.read('projects',key)).doc));
  const before=await renderAudio('song',.3),bank=await parseBank(new File([await buildBank()],'all.clankerbank'));
  await clearSounds();assert(!library.index.size,'library should be empty');
  assert((await loadDocument(doc)).length===2,'both sounds missing first');$('dialog').close();
  await importEntries(bank.entries,null,bank.folders);assert(!(await loadDocument(doc)).length,'restored');
  const after=await renderAudio('song',.3);
  const worst=Math.max(...[0,1].map(ch=>difference(before.getChannelData(ch),after.getChannelData(ch))));
  log('Phase 21 restore, peak and largest difference',peakOf(before.getChannelData(0)),worst);
  assert(peakOf(before.getChannelData(0))>.05&&worst<1e-5,'render changed '+worst);
  await library.write(['projects'],s=>s('projects').delete(key));
 });

 // R2 ----------------------------------------------------------------------
 const wipe=()=>library.write(['sessions'],s=>s('sessions').clear());
 const tempos=async()=>(await library.read('sessions')).map(r=>r.doc.project.tempo);
 const template=async()=>{$('newProject').click();await nap(20);$('content').querySelector('.projectChoice').click();await nap(20);};
 const entries={
  startup:async()=>{$('recover').click();await nap(150);},
  dialog:async()=>{await showProjects(true);press('Recover last session');await nap(20);}
 };
 for(const [entry,recover] of Object.entries(entries)){
  await test('Phase 21 · R2 a recovered edit stays protected, from the '+entry,async()=>{
   await wipe();const key=await saveProject('Take',true);setTempo(141);await autosave(true);
   await blank();await recover();await settled();
   assert(Project.tempo===141&&projectKey===key,'recovered');
   assert(checkDirty()&&$('saveNow').classList.contains('unsaved'),'recovered edits look saved');
   await autosave(true);assert((await tempos()).includes(141),'checkpoint tick');
   await template();assert(title()==='Unsaved changes','no prompt when switching');
   const write=library.write;
   try{
    library.write=async()=>{throw new DOMException('full','QuotaExceededError');};
    press('Save');await until(()=>!switchingProject,'failed save');
   }finally{library.write=write;}
   assert(Project.tempo===141&&checkDirty()&&(await tempos()).includes(141),'failed save');
   // Keep editing, then leave without saving. The recovered version is still there.
   press('Cancel');setTempo(142);await autosave(true);
   await template();press('Discard');await settled();await autosave(true);
   assert(Project.tempo===120&&(await tempos()).includes(141),'the recovered version was overwritten '+await tempos());
   // With its saved copy equal, it opens clean and nothing asks.
   await wipe();await loadDocument((await library.read('projects',key)).doc,key);setTempo(150);await saveProject('Take');
   storageState.error='';await autosave(true);await blank();await recover();await settled();
   assert(Project.tempo===150&&projectKey===key&&!checkDirty(),'an identical copy should be clean');
   await template();assert(title()!=='Unsaved changes','needless prompt');await settled();
   await library.write(['projects'],s=>s('projects').delete(key));
  });
 }
 await test('Phase 21 · R2 only a save or a discard ends a recovery record',async()=>{
  await wipe();await blank();setTempo(143);await autosave(true);
  await blank();await autosave(true);
  assert((await tempos()).join()==='143','a fresh project replaced unsaved work '+await tempos());
  setTempo(99);await autosave(true);setTempo(98);await autosave(true);
  assert((await tempos()).sort().join()==='143,98','the earlier record '+await tempos());
  await blank();setTempo(97);await autosave(true);
  assert((await tempos()).sort((a,b)=>a-b).join()==='97,98,143','a third session '+await tempos());
  const row=async tempo=>{await showProjects();return [...$('content').querySelectorAll('.fileRow.kept')].find(r=>r.textContent.includes(tempo+' BPM'));};
  press('Recover',await row(143));await nap(20);press('Discard');await settled();
  assert(Project.tempo===143&&checkDirty(),'recover an earlier record');
  const key=await saveProject('Kept',true);assert(!(await tempos()).includes(143)||!(await row(143)),'a save ends it');
  assert((await tempos()).includes(98),'saving one song dropped another');
  press('Discard',await row(98));press('Discard recovery');await until(()=>!$('dialog').open,'discard');await calm(40);
  assert(!(await tempos()).includes(98),'explicit discard');
  await library.write(['projects','sessions'],s=>{s('projects').delete(key);s('sessions').clear();});
 });
 await test('Phase 21 · R2 older unsaved work never overwrites a newer save',async()=>{
  await wipe();const key=await saveProject('Song',true);setTempo(145);await autosave(true);await nap(5);
  await loadDocument((await library.read('projects',key)).doc,key);setTempo(146);await saveProject('Song');
  await blank();await entries.dialog();await settled();
  assert(Project.tempo===145&&checkDirty()&&projectKey===null,'recovered over the newer entry');
  const other=await saveProject('Song');
  assert(other!==key&&(await library.read('projects',key)).doc.project.tempo===146,'the newer save was overwritten');
  await library.write(['projects'],s=>{s('projects').delete(key);s('projects').delete(other);});await wipe();
 });
 await test('Phase 21 · R2 a recovery record from an earlier build still opens and is kept',async()=>{
  await wipe();const doc=toDocument(createProject(true),'Older',[]);doc.project.tempo=144;
  await library.write(['sessions'],s=>s('sessions').put({updated:Date.now()-5000,doc,key:null},'last'));
  await blank();await autosave(true);setTempo(96);await autosave(true);
  assert((await tempos()).sort((a,b)=>a-b).join()==='96,144','older record '+await tempos());
  await wipe();
 });

 // R3 ----------------------------------------------------------------------
 await test('Phase 21 · R3 a requested download is not a save',async()=>{
  await wipe();setTempo(151);
  await writeProjectFile('Asked',null,()=>{});
  assert(checkDirty(),'a download that did nothing counts as saved');
  assert($('toast').textContent.includes('Download requested')&&!/^Saved/.test($('toast').textContent),'message '+$('toast').textContent);
  const state=()=>['unsaved','requested'].filter(c=>$('saveNow').classList.contains(c)).join();
  assert(state()==='requested'&&$('saveNow').title.includes('Download requested'),'third state '+state());
  // No nagging straight after a download, but the work is still recoverable.
  await template();assert(title()!=='Unsaved changes','nagging prompt');await settled();
  assert((await tempos()).includes(151),'no recovery copy');
  setTempo(152);await writeProjectFile('Asked',null,()=>{});setTempo(153);
  assert(checkDirty()&&state()==='unsaved','an edit after the download');
  await template();assert(title()==='Unsaved changes','prompt after a later edit');press('Cancel');
  await saveProject('Asked',true);assert(!checkDirty()&&state()==='','a browser save is confirmed');
  await library.write(['projects','sessions'],s=>{s('projects').delete(projectKey);s('sessions').clear();});
 });
 await test('Phase 21 · R3 cancelled, failed and blocked files leave the project unsaved',async()=>{
  await wipe();setTempo(154);let aborted=false;
  const picker=close=>async()=>({name:'x.json',createWritable:async()=>({write:async()=>{},close,abort:async()=>aborted=true})});
  const unsaved=async label=>{
   assert(checkDirty()&&$('saveNow').classList.contains('unsaved'),label+' looks saved');
   await autosave(true);assert((await tempos()).includes(154),label+' is not recoverable');
  };
  await writeProjectFile('x',async()=>{throw new DOMException('no','AbortError');});await unsaved('cancel');
  await rejects(()=>writeProjectFile('x',picker(async()=>{throw Error('disk');})),'disk');assert(aborted,'abort');await unsaved('failed close');
  await rejects(()=>writeProjectFile('x',null,()=>{throw Error('blocked');}),'blocked');await unsaved('blocked download');
  await writeProjectFile('x',picker(async()=>{}));
  assert(!checkDirty()&&$('toast').textContent.startsWith('Saved'),'normal picker save');
  await wipe();
 });
 await test('Phase 21 · R3 the backup reminder waits for a confirmed file',async()=>{
  await clearSounds();await add(257,'Backup.wav');
  storageState.lastBackup=0;await library.write(['settings'],s=>s('settings').delete('lastBackup'));
  const stored=()=>library.read('settings','lastBackup');assert(backupDue(),'due');
  setDownload(()=>{});await backupLibrary(null);
  assert(backupDue()&&!await stored(),'a requested download moved the reminder');
  assert($('toast').textContent.includes('Download requested'),'message');
  await backupLibrary(async()=>{throw new DOMException('no','AbortError');});assert(backupDue()&&!await stored(),'cancel');
  let bytes=0;
  const file=close=>async()=>({name:'all.clankerbank',createWritable:async()=>({write:async b=>bytes=b.size,close,abort:async()=>{}})});
  await rejects(()=>backupLibrary(file(async()=>{throw Error('disk');})),'disk');assert(backupDue()&&!await stored(),'failed close');
  await backupLibrary(file(async()=>{}));assert(!backupDue()&&await stored()&&bytes>1000,'confirmed write');
 });

 // R9 ----------------------------------------------------------------------
 const ids=()=>mixTracks().flatMap(s=>s.slots.filter(Boolean).map(fx=>fx.id));
 const unique=()=>new Set(ids()).size===ids().length;
 await test('Phase 21 · R9 a duplicate effect ID is repaired on load and rejected on save',async()=>{
  const p=createProject(),eq=makeFx('eq'),copy=structuredClone(eq);
  p.master.slots[2]=eq;p.mixer[0].slots[1]=copy;p.mixer[4].slots[3]=structuredClone(eq);
  const target=effectTarget(eq,'mid');p.playlist.clips.push(newAutomation(newId(),target,4,0,16,.5));
  const doc=toDocument(p,'Duplicates',[]),read=()=>JSON.stringify(ids());
  await loadDocument(doc);const first=read(),text=$('dialog').open?$('content').textContent:'';
  assert(unique(),'duplicates survived the load');
  assert(Project.master.slots[2].id===eq.id&&targetInfo(target,Project).strip===Project.master,'automation left the first effect');
  assert(/effect/i.test(text)&&text.includes('Insert')||text.includes('Drums'),'no message '+text);$('dialog').close();
  await loadDocument(doc);assert(read()===first,'the repair is not deterministic');$('dialog').close();
  await loadDocument(projectDocument());assert(!$('dialog').open&&read()===first,'said more than once');
  Project.mixer[0].slots[1].id=eq.id;
  await rejects(()=>saveProject('Bad',true),'slot');await rejects(()=>writeProjectFile('Bad',null,()=>{}),'slot');
  await loadDocument(doc);$('dialog').close();
 });
 await test('Phase 21 · R9 copies, presets, reordering and import keep IDs unique',async()=>{
  putEffect(1,1,'eq');putEffect(2,0,'eq');putEffect(2,1,'eq7');putEffect(2,2,'delay');
  const moved=stripById(2).slots[0],target=effectTarget(moved,'mid');
  moveEffect(2,0,2);assert(stripById(2).slots[2]===moved&&targetInfo(target,Project).owner===moved,'reorder');
  addChannel('hexa');$('dialog').close();const hexa=Project.channels.at(-1);
  addChannel(null,hexa);addChannel(null,Project.channels[0]);
  assert(new Set(Project.channels.map(c=>c.id)).size===Project.channels.length&&unique(),'clones');
  validateDocument(structuredClone(projectDocument()));
  await loadDocument(JSON.parse(JSON.stringify(projectDocument())));putEffect(3,0,'eq');
  assert(unique()&&targetInfo(target,Project)?.owner===stripById(2).slots[2],'after an import');
  validateDocument(structuredClone(projectDocument()));
 });
}
