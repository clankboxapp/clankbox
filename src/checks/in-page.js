import {calm} from './calm.js';
import phase8Text from '../../test/fixtures/phase8.json';
import {QUANTUM,SETTLE_SECONDS} from '../core/limits.js';
import phase9Text from '../../test/fixtures/phase9.json';
import phase12Text from '../../test/fixtures/phase12.json';
import {BANK_SIGNATURE,LEGACY_BANK_EXTENSION,LEGACY_BANK_SIGNATURE,LEGACY_DB_NAME,databaseName,
 testMode} from '../environment.js';
import {clamp,range} from '../core/math.js';
import {Project,barSize,byId,createProject,idCounter,makeChannel,makeFx,makePattern,mixTracks,newId,
 newStep,patternById,patternClip,pianoNote,selectedPattern,stripById,toDocument} from '../core/project.js';
import {builtins,effectTypes,instrumentRegistry} from '../plugins.js';
import {folders} from '../plugins/list.js';
import {InsertEffect} from '../engine/effects.js';
import {encodeWav,patternMidi,renderAudio,renderSeconds,songClock,yieldUI} from '../engine/export.js';
import {buildBank,library,parseBank,sampleDescriptor,sha256JS} from '../storage/library.js';
import {metadata} from '../core/sounds.js';
import {capabilities,defaultsFor,missingPlugins,sustains} from '../core/registry.js';
import {bowedId,starter} from '../core/starter.js';
import {collect} from '../ui/report.js';
import {backupDue,backupLibrary,libraryReady,requestPersistence,shareBank,storageState} from '../ui/storage.js';
import {AudioEngine,disposeGraph,engine,maxSchedulerLate,setMaxSchedulerLate} from '../engine/audio-engine.js';
import {commitEdit,travelHistory,waitingForSamples} from '../ui/history.js';
import {sampleEditor} from '../ui/sampler.js';
import {synthEditor} from '../ui/synth.js';
import {clipRate,clipSpan,placeAudio,songScore,timeline} from '../core/clips.js';
import {loadCrusher} from '../engine/worklets.js';
import {browse,download,importEntries,importFiles,installSample,previewId,previewVoice,sampleDetails,
 setDownload,setImporting,setMicSession,setReadingImports,stopPreview} from '../ui/browser.js';
import {$,el} from '../ui/dom.js';
import {masterFader,setTempo,startAudio} from '../ui/transport.js';
import {historyByteLimit,historyBytes,musicalSnapshot} from '../core/history.js';
import {effectMenu,freeInsert,mixView,mixerVisible,moveEffect,putEffect,renderInspector,response,
 selectStrip} from '../ui/mixer.js';
import {current,defaultDock,displayed,dockNames,readDock,selected,showDock,showPane,views} from '../ui/dock.js';
import {notesChanged,openRoll,pitchScroll,roll,timeScroll} from '../ui/piano-roll.js';
import {flushWheel,wheelBurst} from '../ui/controls.js';
import {autosave,checkDirty,loadDocument,projectBusy,projectDocument,projectKey,rendering,saveProject,
 savedState,sessionMark,sessionName,setRendering,setSessionName,showProjects,switchingProject} from '../ui/projects.js';
import {addAudioClip,arrangement,deleteClips,editPlaylist,plTool,plX,plY,playlistVisible,selectClips,
 setRegion,songCanvas,songSeek,songX,songY,splitClip,trackDialog} from '../ui/playlist.js';
import {channelTarget,effectTarget,macroTarget,mapUnit,newAutomation,stripTarget,targetInfo} from '../core/automation.js';
import {validateDocument} from '../core/validation.js';
import {FORMAT,FORMATS,projectVersion} from '../core/format.js';
import {addChannel,graphGeometry,insertChannel,routeChannel,selectChannel} from '../ui/rack.js';
import {samplerDefaults} from '../engine/instruments.js';
import {settings} from '../ui/instrument.js';
import {macroEditor} from '../ui/macros.js';
import {presetsReady,storePreset} from '../ui/presets.js';
import {activeExport,exportPanel} from '../ui/export.js';
import {validatePreset} from '../core/params.js';
import {armCapture,computerStall} from './live-capture.js';
import {fullRun,groupOf,partOf,phaseFilter} from './groups.js';
import {processorTests} from './processor-tests.js';

// Test mode owns a disposable database. Embedded gzip payloads are exact JSON
// downloads made by the Phase 5 and Phase 6 applications, including their tags.
async function legacyFixtures(){
 const decode=async base64=>{
  const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
 };
 return Promise.all([
  decode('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'),
  decode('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')
 ]);
}
// Optional integration check in an isolated Playwright profile. Read only the
// test keys. Never write test data to an existing musician's library.
async function existingTestRecords(){
 if(!indexedDB.databases||!(await indexedDB.databases()).some(db=>db.name===LEGACY_DB_NAME))return null;
 const db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open(LEGACY_DB_NAME);
  req.onupgradeneeded=()=>req.transaction.abort();
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
 try{
  if(!db.objectStoreNames.contains('projects')||!db.objectStoreNames.contains('sessions'))return null;
  const read=(store,key)=>new Promise((resolve,reject)=>{
   const req=db.transaction(store).objectStore(store).get(key);
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  const [five,six]=await Promise.all(['fixture-5','fixture-6'].map(key=>read('projects',key)));
  if(!five?.testRecord||!six?.testRecord)return null;
  const recent=await read('sessions','last');
  if(!recent?.testRecord)throw new Error('Expected a test recovery record.');
  return [five,six,recent];
 }finally{db.close();}
}
// The fixtures are text in the page and are read only when the checks run,
// so a normal launch does not build them.
let phase8Fixture,phase9Fixture,phase12Fixture;
function readFixtures(){
 phase8Fixture??=JSON.parse(phase8Text);phase9Fixture??=JSON.parse(phase9Text);phase12Fixture??=JSON.parse(phase12Text);
}
async function seedTestStorage(){
 readFixtures();
 if(!testMode||databaseName===LEGACY_DB_NAME)throw new Error('Test database must be isolated.');
 const [five,six]=await legacyFixtures();
 await new Promise((resolve,reject)=>{
  const req=indexedDB.open(databaseName,4);
  req.onupgradeneeded=()=>{
   const db=req.result;
   for(const name of ['samples','originals','folders','aliases'])db.createObjectStore(name);
   db.createObjectStore('presets').put({name:'Earlier synth',patch:phase8Fixture.project.channels.at(-1).synth},'Earlier synth');
   const projects=db.createObjectStore('projects');
   for(const [key,doc] of [['five',five],['six',six]])projects.put({key,updated:Date.now(),doc},key);
   db.createObjectStore('sessions').put({doc:six,key:'six',updated:Date.now()},'last');
  };
  req.onsuccess=()=>{req.result.close();resolve();};
  req.onerror=()=>reject(req.error);
 });
}
async function runChecks(results,suites){
 readFixtures();
 const query=new URLSearchParams(location.search),chosen=phaseFilter(query.get('test')),only=query.get('only')??'';
 const skip=new Set(query.get('skip')?.split(',')??[]),part=query.get('part')?.split(',');
 const nap=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const assert=(ok,message)=>{if(!ok)throw Error(message);};
 const log=(...values)=>results.metrics.push(values);
 const until=async(pred,label,ms=8000)=>{
  const started=performance.now();
  while(!pred()){
   assert(performance.now()-started<ms,'Timed out · '+label);await nap(20);
  }
 };
 // Before any test changes it: the snap a new session starts with.
 const startSnap=$('noteSnap').value,startPlaylistSnap=$('clipSnap').value;
 await libraryReady;await library.background;
 await startAudio();
 if(!$('overlay').hidden)await until(()=>$('overlay').hidden,'Click to start audio',120000);
 const base=projectDocument();
 const originalDownload=download;
 const buffer=engine.ctx.createBuffer(2,72000,48000);
 for(const ch of [0,1]){
  const data=buffer.getChannelData(ch);
  for(let i=0;i<data.length;i++)data[i]=.2*Math.sin(i*2*Math.PI*440/48000);
 }
 const tone=await encodeWav(buffer,16);
 // A message that is still on when a window closes has to go on in the page. This looks at every window that any check closes.
 // An event that is not trusted comes from modal(), which opens the window again at once.
 const unseen=[];$('dialog').addEventListener('close',e=>{const t=$('toast');if(e.isTrusted&&!$('dialog').open&&!t.hidden&&t.textContent&&!t.getClientRects().length)unseen.push(t.textContent);});
 async function test(name,fn){
  if(!chosen(name)||!name.includes(only)||part&&!part.includes(partOf(name)))return;
  if(skip.has(groupOf(name))){results.skipped.push(name);return;}
  results.current=name;unseen.length=0;
  $('storageNotice').hidden=false;$('storageNotice').textContent='Test · '+name;
  const t=performance.now();
  try{
   await loadDocument(base);await nap(30);
   await fn();await nap(0);assert(!unseen.length,'a message nobody can see: '+unseen);
   results.tests.push({name,ok:true,ms:Math.round(performance.now()-t)});
  }catch(e){
   results.tests.push({name,ok:false,ms:Math.round(performance.now()-t),error:e.message,stack:e.stack});
  }finally{
   setDownload(originalDownload);activeExport?.abort();
   if($('dialog').open)$('dialog').close();
   engine.halt();await until(()=>!rendering,'release renderer');await nap(40);
  }
 }
 const gesture=(canvas,from,to,opts={},owner=canvas)=>{
  const old=owner.setPointerCapture;owner.setPointerCapture=()=>{};
  const rect=owner.getBoundingClientRect();
  const pos=t=>[from[0]+(to[0]-from[0])*t,from[1]+(to[1]-from[1])*t];
  for(const [type,pt] of [['pointerdown',from],...range(7).map(i=>['pointermove',pos((i+1)/7)]),['pointerup',to]]){
   (type==='pointerdown'?canvas:owner).dispatchEvent(new PointerEvent(type,{clientX:pt[0]+rect.left,clientY:pt[1]+rect.top,button:0,pointerId:4,bubbles:true,cancelable:true,...opts}));
  }
  owner.setPointerCapture=old;
 };
 const key=(k,props={ctrlKey:true},node=document.body)=>{
  const ev=new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true,...props});node.dispatchEvent(ev);return ev;
 };
 const dragKnob=(k,dy=-35)=>gesture(k,[10,20],[10,20+dy]);
 const change=(node,v)=>{node.value=v;node.dispatchEvent(new Event('change',{bubbles:true}));};
 const recorded=[];
 async function verify(name,action){
  const before=musicalSnapshot(),n=Project.history.past.length;
  await action();const after=musicalSnapshot();
  assert(before!==after,name+' did not edit');
  assert(Project.history.past.length===n+1,name+' expected 1 action, got '+(Project.history.past.length-n));
  assert(!$('historyCount').previousElementSibling.disabled,'Undo disabled');
  assert(!Project.history.future.length,'redo branch should clear '+name);
  key('z');await until(()=>!waitingForSamples,'restore');
  const undone=musicalSnapshot();
  if(undone!==before){
   let i=0;while(undone[i]===before[i]&&i<before.length)i++;
   throw Error(name+' undo mismatch '+i+' '+undone.slice(i-30,i+90)+' vs '+before.slice(i-30,i+90));
  }
  if(n%3===0)key('z',{metaKey:true,shiftKey:true});else if(n%3===1)key('Z',{ctrlKey:true,shiftKey:true});else key('y');
  await until(()=>!waitingForSamples,'redo');
  assert(musicalSnapshot()===after,name+' redo mismatch');
  assert(!results.errors.length,name+' '+JSON.stringify(results.errors));
  recorded.push(name);
 }

 await test('Legacy files, saved projects, automatic recovery and schema rejection',async()=>{
  const fixtures=await legacyFixtures();
  const integration=await existingTestRecords();
  if(integration){
   for(const {doc,key} of integration){
    assert(FORMATS.includes(doc.format),'stored format');
    await loadDocument(doc,key);assert(projectKey===key&&Project.tempo===doc.project.tempo,'existing browser data');
   }
   await log('Existing database integration',integration.length);
  }
  for(const [i,doc] of fixtures.entries()){
   assert(doc.format==='Pulse Studio'&&doc.version===i+1,'fixture metadata');
   await loadDocument(doc);
   const modern=projectDocument();
   assert(modern.format===FORMAT&&FORMAT==='Clankbox'&&modern.version===projectVersion,'write tag');
   assert(modern.project.patterns.every(p=>Object.values(p.tracks).every(t=>t.length===p.length)),'compact tracks');
   assert(modern.project.channels.length===doc.project.channels.length&&modern.project.master.slots[0].type==='limiter','registry migration');
   const saved=await library.read('projects',i?'six':'five');
   await loadDocument(saved.doc,saved.key);assert(projectKey===saved.key,'stored legacy project');
  }
  await until(()=>!$('recover').hidden,'recovery prompt');
  // The startup button asks before it replaces edits, like the Projects dialog.
  setTempo(299);$('recover').click();
  await until(()=>$('dialog').open,'recovery asks about unsaved edits');
  [...$('dialogFoot').children].find(b=>b.textContent==='Discard').click();
  await until(()=>!projectBusy&&Project.tempo===fixtures[1].project.tempo,'legacy recovery');
  assert(!Project.history.past.length,'clean recovery');
  for(const [change,part] of [[d=>{d.format='Other';d.extra=1;},'Expected'],[d=>{d.version=300;d.other=1;},'format 300'],
   [d=>d.project.tempo=399,'tempo'],[d=>d.project.mixer[0].output=1,'routing loop'],
   [d=>d.project.patterns[0].tracks[1].push(newStep()),'16 steps'],
   [d=>d.samples=[{name:'bad',id:'1',hash:'bad'}],'SHA-256']]){
   const bad=structuredClone(base);change(bad);let error='';
   try{await loadDocument(bad);}catch(e){error=e.message;}
   assert(error.includes(part),'rejection '+part);
  }
  // Since format 9 an unknown field opens and is saved again. One that is named
  // like a part of the running app must not reach it.
  const odd=structuredClone(base);odd.unexpected=1;Object.assign(odd.project,{extra:3,history:{},record:true,samples:'none',file:7});
  await loadDocument(odd);const again=projectDocument();
  assert(Array.isArray(Project.history.past)&&Project.record===false&&Array.isArray(Project.samples)&&Project.file.madeBy===base.madeBy,'a strange field reached the app');
  assert(again.unexpected===1&&['extra','history','record','samples','file'].every(k=>JSON.stringify(again.project[k])===JSON.stringify(odd.project[k])),'a strange field was lost');
 });
 await test('Legacy bank, hash migration, deduplication, alias deletion and relinking',async()=>{
  const id='a'.repeat(32),meta={id,name:'Tone.wav',folder:'Loops',size:tone.size,mime:tone.type,date:Date.now(),tags:[]};
  const json=new TextEncoder().encode(JSON.stringify({version:1,items:[meta],folders:['Loops']}));
  const head=new DataView(new ArrayBuffer(4));head.setUint32(0,json.length,true);
  const bank=new File([LEGACY_BANK_SIGNATURE,head,json,tone],'test'+LEGACY_BANK_EXTENSION);
  const parsed=await parseBank(bank);await importEntries(parsed.entries,null,parsed.folders);
  assert(parsed.entries[0].info.licence==='unknown','legacy bank assigned rights');
  const item=library.index.get(id);assert(item?.hash?.length===64,'old bank import');
  const updated=await buildBank();assert(await updated.slice(0,8).text()===BANK_SIGNATURE,'new bank');
  assert((await parseBank(updated)).entries.length===1,'bank round trip');
  assert((await library.add(tone,{...meta,id:'b'.repeat(32)})).id===id&&library.index.size===1,'duplicate');
  const ascii=new TextEncoder().encode('abc');
  assert(await sha256JS(ascii)==='ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad','fallback SHA');
  assert(await sha256JS(new Uint8Array(await tone.arrayBuffer()))===item.hash,'multi-block SHA');
  delete item.hash;
  const pending=library.upgradeHashes();assert(library.hashStatus,'hash progress');await pending;
  await installSample(library.index.get(id));const c=current();c.reverse=true;c.loop=true;c.loopStart=.1;c.loopEnd=.8;library.reversed(id);
  await addAudioClip(id,3,9);putEffect(1,1,'eq');stripById(1).slots[1].values.midHz=3400;
  const doc=projectDocument();await loadDocument(base);await library.remove(id);
  assert(!await library.read('aliases',id)&&!await library.read('aliases','b'.repeat(32)),'stale alias');
  const replacement=await library.add(tone,{name:'Renamed.wav',folder:'Loops'});
  await loadDocument(doc);
  assert(Project.channels.at(-1).sampleId===replacement.id&&Project.playlist.clips.at(-1).sampleId===replacement.id&&library.cache.get(replacement.id).reverse,'hash relink');
  assert(Project.channels.at(-1).loopStart===.1&&Project.mixer[0].slots[1].values.midHz===3400,'settings');
  const fallback=structuredClone(doc);delete fallback.samples[0].hash;fallback.samples[0].name=replacement.name;
  await loadDocument(fallback);assert(Project.channels.at(-1).sampleId===replacement.id,'name and size');
  library.index.set('duplicate',{...replacement,id:'duplicate'});
  try{assert((await loadDocument(fallback)).length===1,'ambiguous sample');}finally{library.index.delete('duplicate');}
  const resolve=library.resolve;
  try{
   library.resolve=async()=>{throw Error('unreadable');};
   assert((await loadDocument(doc)).length===1&&$('dialog').open,'missing sample');
  }finally{library.resolve=resolve;}
  await loadDocument(doc);
 });
 await test('Pattern shortening only drops edits with confirmation',async()=>{
  const p=selectedPattern(),track=p.tracks[Project.channels[0].id];
  track[15].on=true;commitEdit('fixture step');
  $('lengths').firstChild.click();assert($('dialog').open&&p.length===16,'confirmation');
  $('closeDialog').click();assert(p.length===16,'cancelled shrink');
  $('lengths').firstChild.click();$('dialogFoot').firstChild.click();
  assert(p.length===8&&track.length===8,'trim');key('z');assert(track.length===16&&track[15].on,'restore step');
 });
 await test('Registry, log scale, compact tracks, history budget and examples',async()=>{


 const original=projectDocument();
 for(const [key,d] of Object.entries(instrumentRegistry)){
  const c=makeChannel(key);
  assert(d.class&&d.editor&&d.label&&d.defaults,'registry '+key);
  assert(c.type===key&&c.name,'channel '+key);
 }
 for(const t of Object.keys(effectTypes)){
  const def=effectTypes[t],fx=makeFx(t);
  assert(!Array.isArray(def)&&def.label&&typeof def.build==='function','fx schema '+t);
  for(const [key,p] of Object.entries(def.params)){
   assert(p.label&&(p.data?JSON.stringify(fx.values[key])===JSON.stringify(p.default):fx.values[key]===p.default)&&!Array.isArray(p),'definition '+key);
   if(['Hz','s','ms'].includes(p.unit))assert(p.scale==='log','scale '+key);
  }
 }
 const knob=$('swing').querySelector('[role=slider]');
 assert(knob.wheelSpec.scale==='linear','linear swing');
 synthEditor(Project.channels.at(-1));const cutoff=$('patchGrid').querySelector('[aria-label=Cutoff]'),s=cutoff.wheelSpec;
 assert(s.scale==='log','cutoff log');
 s.update(20);commitEdit('minimum');
 await verify('log drag half',()=>dragKnob(cutoff,-75));
 assert(Math.abs(s.get()-Math.sqrt(20*20000))<1,'geometric midpoint '+s.get());
 const v=s.get();
 await verify('log scroll',()=>{$('patchGrid').querySelector('[aria-label=Cutoff]').dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:-100}));flushWheel();});
 assert(Math.abs(s.get()-v*Math.pow(1000,.016))<1,'log wheel');
 await log('log',v,s.get());
 const low=$('patchGrid').querySelector('[aria-label=Attack]');
 low.wheelSpec.update(.001);commitEdit('low');key('ArrowUp',{},low);
 assert(low.wheelSpec.get()>.001&&low.wheelSpec.get()<.002,'log arrow low-end precision');
 const ratio=low.wheelSpec.get()/.001;
 low.wheelSpec.update(.1);key('ArrowUp',{},low);
 assert(Math.abs(low.wheelSpec.get()/.1-ratio)<.01,'multiplicative arrow');$('dialog').close();await nap(60);
 addChannel('chime');const ch=current();settings(ch);
 assert($('content').querySelector('[aria-label=Ring]').wheelSpec.scale==='log','basic editor');
 $('dialog').close();await nap(60);
 for(const c of Project.channels)c.solo=c===ch;
 Project.patterns[0].tracks[ch.id][0].on=true;putEffect(3,1,'highpass');engine.sync();commitEdit('bell');
 const saved=projectDocument();await loadDocument(JSON.parse(JSON.stringify(saved)));
 const b=await renderAudio('pattern');assert(b.getChannelData(0).some(v=>v>.003),'render chime');
 await loadDocument(original);
 for(const n of [32,64,8,16]){
  const el=[...$('lengths').children].find(x=>+x.textContent===n);
  await verify('resize '+n,()=>{el.click();if($('dialog').open)$('dialogFoot').firstChild.click();});
  assert(selectedPattern().length===n&&Object.values(selectedPattern().tracks).every(t=>t.length===n),'resize array '+n);
 }
 const big=structuredClone(original);
 while(big.project.patterns.length<28){
  const p=structuredClone(big.project.patterns[0]);p.id=100000+big.project.patterns.length;big.project.patterns.push(p);
 }
 await loadDocument(big);
 const changes=110;
 for(let i=0;i<changes;i++)setTempo(155+i);
 const n=Project.history.past.length;
 await log('budget',historyBytes(),n,historyByteLimit);
 assert(n<changes&&n>=10&&historyBytes()<=historyByteLimit,'memory cap');
 for(let i=0;i<5;i++){key('z');assert(historyBytes()<=historyByteLimit,'undo memory');}
 for(let i=0;i<5;i++)key('y');
 assert(Project.tempo===264&&historyBytes()<=historyByteLimit,'redo memory '+Project.tempo);
 });
 await test('Sustained registry example, partial gate, layering and MIDI',async()=>{
  addChannel('heldSine');const c=current(),p=selectedPattern();
  assert(capabilities(c).pitched&&sustains(c)&&capabilities(c).layerable&&capabilities(c).midiDrum===null,'capabilities');
  p.notes[c.id]=[pianoNote(65,0,8)];Project.playlist.region=[4,8];
  const frames=timeline('region'),e=new AudioEngine();e.frames=frames;
  const held=songScore(frames,e).find(x=>x.channel===c);
  assert(held.pos===0&&held.span===4,'missing held gate');
  Project.channels.forEach(t=>t.solo=t===c);engine.sync();
  const audio=await renderAudio('region');
  assert(audio.getChannelData(0).some(v=>v>.01),'gate sound');
  const midi=new Uint8Array(await patternMidi().arrayBuffer());
  assert(midi.some((x,i)=>x>=144&&x<160&&x!==153&&midi[i+1]===65),'MIDI mapping');
  const voice=engine.instruments.get(c.id).trigger(65,.7,engine.ctx.currentTime+.01,undefined,true);
  assert(!Number.isFinite(voice.end),'sustain');voice.noteOff(engine.ctx.currentTime+.02);assert(Number.isFinite(voice.end),'release');
 });
 // The imported tone, also when a check runs alone or in a part of the run without the import checks.
 const firstSound=async()=>{if(!library.index.size)await importFiles([new File([tone],'tone.wav')]);return [...library.index.values()][0];};
 await test('Clip tempo, seeking, split playback and PCM',async()=>{


 const original=projectDocument();
 const item=await firstSound();
 Project.playlist.clips=[];setTempo(100);$('song').click();playlistVisible(true);await addAudioClip(item.id,4,0);
 const get=()=>Project.playlist.clips[0];
 const clip=get(),span=clipSpan(clip);
 assert(span===10&&clip.sourceBpm===100,'span '+span);
 setTempo(200);assert(clipSpan(clip)===20&&clipRate(clip)===1,'free tempo');
 const free=await renderAudio('song');
 function crossings(audio){
  const arr=audio.getChannelData(0);let n=0;
  for(let i=2401;i<21600;i++)if(arr[i-1]<0&&arr[i]>=0)n++;
  return n;
 }
 $('clipTempo').click();
 const sync=$('content').querySelector('input[type=checkbox]');
 await verify('clip sync toggle',()=>sync.click());
 assert(clipRate(get())===2&&clipSpan(get())===10,'sync rate');
 const up=await renderAudio('song');
 assert(Math.abs(2*up.duration-free.duration)<.001&&Math.abs(crossings(up)-crossings(free)*2)<=3,'pitched audio');
 await log('free / sync',free.duration,up.duration,crossings(free),crossings(up));
 engine.play();await nap(125);
 const currentSource=()=>[...engine.voices].find(v=>v.clipId===clip.id&&!v.cancelled)?.sources[0];
 assert(currentSource()?.playbackRate.value===2,'live rate');
 setTempo(150);await calm(100);
 assert(currentSource()?.playbackRate.value===1.5,'tempo change live');
 engine.halt();splitClip(get(),4);
 assert(Math.abs(get().length-.6)<1e-9&&Math.abs(Project.playlist.clips[1].offset-.6)<1e-9,'synced split');
 setRegion(6,10);
 const event=songScore(engine.frames,engine).find(e=>e.audio);
 assert(Math.abs(event.offset-.9)<.0001&&Math.abs(event.duration-.4)<.0001,'region offset');
 const doc=projectDocument();await loadDocument(JSON.parse(JSON.stringify(doc)));
 assert(get().syncTempo&&get().sourceBpm===100&&clipRate(get())===1.5,'tempo persisted');
 await loadDocument(original);
 const ctrl=new AbortController();
 const job={bits:24,signal:ctrl.signal,parts:[]};
 const buffer=await renderAudio('region',0,()=>{},job);
 const encoded=await encodeWav(buffer,24,()=>{},job);
 const ref=await encodeWav(buffer,24);
 const bytes=new Uint8Array(await ref.arrayBuffer()),data=new Uint8Array(await encoded.arrayBuffer());
 await log('render blocks',job.parts.length,bytes.length,data.length);
 assert(bytes.length===data.length&&data.every((v,i)=>bytes[i]===v),'PCM stream mismatch');
 const c=new AbortController();
 let discard=false;
 try{await encodeWav(buffer,16,()=>c.abort(),{signal:c.signal,parts:[],bits:16});}catch(e){discard=e.name==='AbortError';}
 assert(discard,'no PCM cancel');
 });
 await test('Unsynced splits at 90, 120 and 140 BPM, group sync and limits',async()=>{
  Project.playlist.clips=[];setTempo(120);$('song').click();playlistVisible(true);
  await addAudioClip((await firstSound()).id,2,0);splitClip(Project.playlist.clips[0],5);
  const [a,b]=Project.playlist.clips;
  for(const bpm of [90,120,140]){
   setTempo(bpm);const events=songScore(engine.frames,engine).filter(x=>x.audio);
   assert(Math.abs(a.start+clipSpan(a)-b.start)<1e-8&&events.length===1&&Math.abs(events[0].duration-1.5)<1e-6,'gap at '+bpm);
  }
  selectClips();$('clipTempo').click();const sync=$('content').querySelector('input[type=checkbox]'),bpm=$('content').querySelector('input[type=number]');
  sync.click();change(bpm,40);
  assert([a,b].every(c=>c.syncTempo&&clipRate(c)===2)&&!$('content').querySelector('.warning').hidden,'upper bound');
  change(bpm,300);assert([a,b].every(c=>clipRate(c)===.5),'lower bound');
  $('dialog').close();
 });
 await test('Wheel modifiers, trackpad, graph, mixer, velocity and sampler',async()=>{
  playlistVisible(false);


 const wheel=(el,dy,opts={})=>{
  assert(el,'missing wheel element');
  const e=new WheelEvent('wheel',{bubbles:true,cancelable:true,clientX:460,clientY:260,deltaY:dy,...opts});
  el.dispatchEvent(e);return e.defaultPrevented;
 };
 const get=el=>el.wheelSpec?el.wheelSpec.get():el.valueAsNumber;
 const check=async(name,query,direction=1)=>{
  await verify(name,async()=>{
   const el=typeof query==='string'?document.querySelector(query):query;
   assert(el,'no control '+query);
   const x=get(el);for(let i=0;i<3;i++)assert(wheel(el,-100*direction),'not handled '+name);
   assert((get(el)-x)*direction>0,'direction '+name+' '+get(el)+' '+x);
   assert(!$('tip').hidden,'tooltip');
   flushWheel();
  });
 };
 const bpm=$('tempo');
 await verify('BPM burst',async()=>{
  const n=Project.history.past.length;
  for(let i=0;i<5;i++){assert(wheel(bpm,-100),'bpm prevent');await nap(24);}
  assert(Project.tempo===142&&Project.history.past.length===n,'premature or wrong');
  await nap(475);assert(!wheelBurst,'no commit');
 });
 wheel(bpm,-100,{shiftKey:true});assert(Project.tempo===143,'fine');
 wheel(bpm,100,{ctrlKey:true});assert(Project.tempo===122,'coarse');
 wheel(bpm,-3,{deltaMode:1,altKey:true});assert(Project.tempo===143,'line');
 for(let i=0;i<8;i++)wheel(bpm,-100,{ctrlKey:true});
 assert(Project.tempo===300,'upper');
 for(let i=0;i<14;i++)wheel(bpm,100,{ctrlKey:true});
 assert(Project.tempo===40,'lower');
 flushWheel();key('z');assert(Project.tempo===142,'undo limit');
 for(let i=0;i<20;i++)wheel(bpm,-5);
 assert(Project.tempo===146,'smooth '+Project.tempo);flushWheel();
 assert(!wheel($('search'),-100)&&!wheel($('signature'),-100)&&!wheel(document.body,-100),'scroll kidnapped');
 await check('Swing','#swing [role=slider]');
 // These belong to the screen since format 9. They move and are no edit.
 for(const [name,el] of [['Preview',document.querySelector('#previewBox [role=slider]')],['Velocity',document.querySelector('#noteVelocity [role=slider]')],['Keyboard range',$('octave')]]){
  const was=[get(el),musicalSnapshot(),Project.history.past.length];
  assert(wheel(el,-100)&&get(el)>was[0],name+' did not move');flushWheel();
  assert(musicalSnapshot()===was[1]&&Project.history.past.length===was[2],name+' became an edit');
 }
 await check('Master',masterFader);
 // The step graph belongs to a channel that uses steps.
 selectChannel(Project.channels[0]);
 for(const mode of ['velocity','pitch','chance']){
   $('laneMode').value=mode;
   const {spacing,start}=graphGeometry(),x=$('graph').getBoundingClientRect().left+start+spacing*.5;
   await verify('Graph '+mode,async()=>{
    for(let i=0;i<3;i++)assert(wheel($('graph'),100,{clientX:x}),'graph wheel');
    flushWheel();
   });
 }
 await check('Channel',document.querySelector('[id^=row] [role=slider]'));
 synthEditor(Project.channels.at(-1));
 await check('Octave','#patchGrid [aria-label="Octave"]');
 await check('Cutoff','#patchGrid [aria-label="Cutoff"]',-1);
 await check('Envelope','#patchGrid [aria-label="Attack"]');
 $('dialog').close();await nap(60);
 mixerVisible(true);selectStrip(1);putEffect(1,0,'eq');
 await check('Mixer fader','#mixStrip1 .vertical');
 await check('Mixer pan','#mixStrip1 [aria-label="Pan"]');
 await check('Send','#mixDetail .sendBank [role=slider]');
 await check('EQ',[...$('mixDetail').querySelectorAll('[role=slider]')].find(el=>el.wheelSpec.label.includes('Mid')));
 mixerVisible(false);openRoll();await nap(60);
 const z=roll.zoom,top=pitchScroll.scrollTop;wheel($('pianoCanvas'),-100,{ctrlKey:true});
 assert(roll.zoom>z,'roll zoom');
 wheel($('noteLane'),100);assert(top!==pitchScroll.scrollTop,'roll scroll');
 wheel($('pianoCanvas'),100,{shiftKey:true});assert(timeScroll.scrollLeft>0,'roll horizontal');
 playlistVisible(true);await nap(60);
 const px=arrangement.px;wheel(songCanvas,-100,{ctrlKey:true});assert(arrangement.px>px,'playlist zoom');
 wheel(songCanvas,50);assert(plY.scrollTop,'playlist scroll');
 wheel(songCanvas,30,{shiftKey:true});assert(plX.scrollLeft,'playlist horizontal');
 await importFiles([new File([tone],'tone.wav')]);
 const item=[...library.index.values()][0];await library.load(item.id);
 const c=Object.assign(makeChannel('sampler'),samplerDefaults(item),{name:item.name,color:'#68deca',route:1});
 insertChannel(c);sampleEditor(c);
 await check('Trim start','#content input[type=number]');
 await check('Sample root or pitch','#content [aria-label="Cutoff"]',-1);
 const samplerOctave=document.querySelector('#content [data-wheel]');assert(wheel(samplerOctave,100),'sample octave');flushWheel();
 const waveform=$('waveEditor');
 assert(wheel(waveform,-100,{ctrlKey:true})&&wheel(waveform,100,{shiftKey:true}),'wave scroll');
 validateDocument(projectDocument());
 assert([...document.querySelectorAll('[role=slider]')].every(a=>a.wheelSpec),'uncovered slider');
 });
 await test('Timeline gestures, shortcuts, editing during playback and audio drop',async()=>{
  playlistVisible(false);


 $('song').click();key('F5',{});await calm(100);
 assert(arrangement.visible&&Project.mode==='song'&&timeline().length===128,'F5');
 const pl=()=>Project.playlist,clips=()=>pl().clips;
 const a=arrangement,point=(x,y)=>[songX(x),songY(y)+20],dragClip=(x,y,x2,y2,opt)=>gesture(songCanvas,point(x,y),point(x2,y2),opt);
 // These gestures land on single steps. A new session starts on Bar.
 $('clipSnap').value='1';
 await verify('Paint',()=>dragClip(1.4,3,35,3,{ctrlKey:true}));
 assert(clips().length===11,'paint count');
 a.selected.clear();
 await verify('Move',()=>dragClip(2,3,5,4));
 await verify('Resize',()=>dragClip(19.8,4,17,4));
 await verify('Ctrl copy',()=>dragClip(7,4,26,4,{ctrlKey:true}));
 await verify('Paste',()=>{key('c');key('v');});
 await verify('Delete',()=>{a.selected=new Set([clips().at(-1).id]);key('Delete',{});});
 $('clipSplit').click();await verify('Split',()=>dragClip(8,4,8,4));
 assert(clips().at(-1).offset===4,'split offset');
 $('clipDraw').click();await verify('Erase',()=>dragClip(9,4,9,4,{button:2}));
 await verify('Region',()=>gesture(songCanvas,[songX(16),8],[songX(44),8],{shiftKey:true}));
 assert(timeline().length===28&&timeline().origin===16,'loop region');
 gesture(songCanvas,[songX(22),24],[songX(22),24]);
 assert(engine.position===6,'seek '+engine.position);
 engine.play();await nap(100);
 await verify('Mute',()=>$('trackTitles').querySelector('.mute').click());
 await verify('Solo',()=>$('trackTitles').querySelector('.solo').click());
 assert(engine.playing,'lost playback');
 engine.halt();
 await verify('Edit track',()=>{trackDialog(4);$('content').querySelector('input').value='test';$('content').querySelector('input[type=color]').value='#ee1199';$('content').querySelector('select').value=4;$('dialogFoot').firstChild.click();});
 const menu=label=>{$('clipPatterns').click();[...$('menu').querySelectorAll('button')].find(b=>b.textContent.includes(label)).click();};
 const apply=()=>{[...$('dialogFoot').querySelectorAll('button')].at(-1).click();};
 await verify('Clone pattern',()=>menu('Clone'));
 await verify('Rename pattern',()=>{menu('Rename');$('content').querySelector('input').value='Verse';apply();});
 await verify('Color pattern',()=>{menu('Recolor');$('content').querySelector('input').value='#5522ff';apply();});
 await verify('New pattern',()=>{menu('New');apply();});
 await verify('Delete pattern',()=>{menu('Delete');apply();});
 await importFiles([new File([tone],'tone.wav')]);
 const item=[...library.index.values()][0];
 await verify('Drop audio',async()=>{
  const dt=new DataTransfer();dt.setData('application/x-clankerstudio-sample',item.id);const rect=songCanvas.getBoundingClientRect();
  songCanvas.dispatchEvent(new DragEvent('drop',{clientX:rect.left+songX(16),clientY:rect.top+songY(4)+20,dataTransfer:dt,bubbles:true,cancelable:true}));
  await until(()=>clips().at(-1).sampleId===item.id,'sample drop');
 });
 await verify('Split audio',()=>splitClip(clips().at(-1),20));
 await verify('Solo audio',()=>editPlaylist('Only audio',()=>pl().tracks.forEach((t,i)=>t.solo=i===4)));
 songSeek(21);engine.play();await nap(175);
 const playing=[...engine.voices].filter(v=>v.channel.id===-2);
 assert(playing.length,'mid audio resume');
 engine.halt();
 const audio=await renderAudio('region'),pcm=audio.getChannelData(0);
 const peak=x=>x.reduce((a,b)=>Math.max(a,Math.abs(b)),0);
 assert(peak(pcm)>.005&&peak(pcm.subarray(2*audio.sampleRate))<.0002,'audio timing');
 await log('song audio',audio.duration,peak(pcm),a.px);
 validateDocument(projectDocument());
 });
 await test('The starter song plays without clipping, as loud as its export allows',async()=>{
  playlistVisible(false);const peak=a=>a.reduce((p,v)=>Math.max(p,Math.abs(v)),0),start=performance.now();Project.loop=false;engine.play();
  const arr=new Float32Array(2048);let level=0;
  while(engine.playing&&performance.now()-start<7500){engine.analyser.getFloatTimeDomainData(arr);level=Math.max(level,peak(arr));await nap(8);}
  await log('Live peak',level);assert(level>.01&&level<=1.01,'silent or clipped live mix');
  engine.halt();Project.loop=true;
 });
 await test('PCM headers, all effects, MIDI and master mute',async()=>{
  playlistVisible(false);


 const initial=projectDocument();
 const rate=engine.ctx.sampleRate;const peak=a=>a.reduce((p,v)=>Math.max(p,Math.abs(v)),0);
 const loud=b=>Math.max(peak(b.getChannelData(0)),peak(b.getChannelData(1)));
 const progress=[];
 const pat=await renderAudio('pattern',0,(x,label)=>progress.push([x,label]));
 const value=loud(pat);assert(value>.05&&value<=1.01,'silent or clipped '+value);
 await log('Rendered peak',value);
 for(const scope of ['pattern','region','song']){
  const result=scope==='pattern'?pat:await renderAudio(scope);
  assert(result.length===Math.round(rate*15/Project.tempo*({pattern:16,region:64,song:128})[scope]),'duration '+scope);
  const bits=scope==='region'?24:16;
  const blob=await encodeWav(result,bits);
  const dv=new DataView(await blob.arrayBuffer());
  const size=dv.byteLength;
  assert(size===44+result.length*bits/4&&dv.getUint32(4,true)===size-8&&dv.getUint16(34,true)===bits&&dv.getUint32(24,true)===rate&&dv.getUint32(40,true)===size-44,'wav header');
  let max=0;
  for(let ch=0;ch<2;ch++){
   const data=result.getChannelData(ch);
   for(let i=0;i<result.length;i++){
    const off=44+(i*2+ch)*bits/8;
    const n=bits===16?dv.getInt16(off,true):dv.getUint8(off)+256*dv.getInt16(off+1,true);
    const v=n/(2**(bits-1)-(n>=0?1:0));
    max=Math.max(max,Math.abs(v-clamp(data[i],-1,1)));
   }
  }
  assert(max<1/2**(bits-1),'PCM accuracy '+max);
  await log('WAV',scope,bits,size,result.duration,loud(result),max);
 }
 const midi=new DataView(await patternMidi().arrayBuffer());
 assert(midi.getUint32(0)===0x4d546864&&midi.getUint32(14)===0x4d54726b&&midi.getUint32(18)+22===midi.byteLength&&midi.getUint16(12)===480,'MIDI');
 await log('MIDI bytes',midi.byteLength);
 const types=Object.keys(effectTypes);
 types.forEach((t,i)=>putEffect(1+Math.floor(i/6),i%6,t));
 validateDocument(projectDocument());
 const wet=await renderAudio('pattern',1);assert(loud(wet)>.002&&Math.abs(loud(wet)-value)>.0001,'effect chain');
 await log('wet peak',loud(wet));
 const master=Project.master;master.mute=true;const silent=await renderAudio('pattern');assert(!loud(silent),'mute failed');
 await loadDocument(initial);$('exportNow').click();assert($('dialog').open,'export panel');
 let files=[];setDownload((blob,name)=>files.push([blob.size,name]));
 // Stems have checks of their own in stems.js.
 for(const b of $('dialogFoot').querySelectorAll('button'))if(b.textContent!=='Export stems')b.click();
 // This only says when to give up. How fast an export is has a check of its own in export-speed.js.
 await until(()=>!rendering,'export dialog',60000);
 assert(files.length===2,'export menu '+$('content').textContent);
 await log('downloads',files.length);$('dialog').close();
 });
 await test('500 reproducible random edits, undo and redo',async()=>{
  Project.mode='song';engine.verifyScore();
  let seed=1776;
  const next=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
  for(let i=0,all=fullRun()?500:250;i<all;i++){
   const p=Project.patterns[next(3)],c=Project.channels[next(Project.channels.length)],step=p.tracks[c.id][next(16)];
   const before=musicalSnapshot();
   switch(next(8)){
    case 0:step.on=!step.on;break;
    case 1:step.velocity=step.velocity>.5?.3:.8;break;
    case 2:c.pan=c.pan>0?-.35:.65;break;
    case 3:Project.mixer[next(16)].mute=!Project.mixer[0].mute;step.pitch=step.pitch===4?2:4;break;
    case 4:p.notes[c.id].push(pianoNote(36+next(48),next(12),1));notesChanged();break;
    case 5:$('swing').querySelector('[role=slider]').wheelSpec.update(Project.swing>.5?.12:.85);break;
    case 6:editPlaylist('Move clip',()=>Project.playlist.clips[next(8)].start++);break;
    case 7:c.solo=!c.solo;break;
   }
   commitEdit('Random edit');const after=musicalSnapshot();
   engine.verifyScore();
   assert(before!==after,'edit '+i);travelHistory(false);assert(musicalSnapshot()===before,'undo '+i);
   travelHistory(true);assert(musicalSnapshot()===after,'redo '+i);
   // Prime the restored cache, so the next edit actually tests reuse.
   engine.verifyScore();
   if(i%8===0)await yieldUI();
  }
  assert(Project.history.past.length===128&&historyBytes()<=historyByteLimit,'budget');
  travelHistory(false);setTempo(212);assert(!Project.history.future.length,'new branch');
 });
 await test('Persistence denial, quota failure, backup date and anonymous diagnostics',async()=>{
  const api={persist:async()=>false,estimate:async()=>({usage:128,quota:256})};
  assert(await requestPersistence(api)==='denied'&&storageState.quota===256,'persist result');
  const write=library.write;
  try{
   setTempo(127);library.write=async()=>{throw new DOMException('full','QuotaExceededError');};
   await autosave(true);assert(storageState.error.includes('Autosave')&&storageState.error.includes('full')&&!$('storageNotice').hidden,'quota error');
  }finally{library.write=write;}
  await autosave(true);assert(!storageState.error,'retry');
  setSessionName('PRIVATE SONG');Project.channels[0].name='PRIVATE CHANNEL';
  const d=JSON.stringify(await collect());
  assert(!d.includes('PRIVATE')&&!d.includes('Renamed.wav')&&!d.includes(Project.patterns[0].name),'content leaked');
  assert(backupDue(),'added reminder');
  await backupLibrary(async()=>({name:'backup',createWritable:async()=>({write:async()=>{},close:async()=>{}})}));
  assert(!backupDue()&&backupDue(Date.now()+31*86400000),'backup reminder');
  assert(await library.read('settings','lastBackup')&&!Object.hasOwn(projectDocument().project,'lastBackup'),'settings scope');
 });
 await test('400 clips, scheduler cache and Worker',async()=>{
  Project.mode='song';Project.playlist.clips=range(400).map(i=>patternClip(Project.patterns[i%3],i%16,i*16));
  engine.invalidateScore();engine.change(()=>{});commitEdit('Arrange');await saveProject('Test 400');
  const record=await library.read('projects',projectKey);await loadDocument(record.doc,record.key);playlistVisible(true);
  await verify('move',()=>editPlaylist('Move clip',()=>Project.playlist.clips[301].track=9));
  songSeek(399*16);engine.play();await calm(140);
  assert(engine.playing&&engine.voices.size&&engine.lookahead>=.1&&engine.lookahead<=.25,'seek and ticks');
  const n=engine.scoreBuilds;
  for(let i=0;i<50;i++)engine.change(()=>Project.channels[0].tone=.4+i*.002);
  await calm(80);assert(engine.scoreBuilds===n,'tone rebuilt score');
  for(let i=0;i<50;i++){Project.patterns[0].notes[Project.channels.at(-1).id][0].start=i*.001;notesChanged();}
  await calm(120);assert(engine.scoreBuilds===n+1,'multiple score builds');
  await log('ticker',engine.worker?'worker':'fallback');engine.halt();
 });
 await test('400 overlapping clips, chunked versus continuous render',async()=>{


 const rate=engine.ctx.sampleRate;
 Project.mode='song';Project.swing=.36;Project.tempo=300;
 const p=makePattern('Tick',Project.channels,8);Project.patterns.push(p);
 const k=Project.channels[0].id;
 p.tracks[k][0].on=true;p.tracks[k][0].velocity=.042;
 Project.playlist.clips=range(400).map(i=>patternClip(p,i%16,Math.floor(i/16)*8));
 engine.change(()=>{});putEffect(1,1,'delay');commitEdit('400 clips');
 $('song').click();playlistVisible(true);await nap(100);const doc=projectDocument();
 await saveProject('400');await loadDocument(doc);
 let ticks=0;
 const timer=setInterval(()=>ticks++,15);
 const controller=new AbortController(),job={bits:24,signal:controller.signal,parts:[]};
 const buf=await renderAudio('song',0,()=>{},job);
 const blob=await encodeWav(buf,24,()=>{},job);clearInterval(timer);
 assert(blob.size===rate*60+44&&ticks>2,'400 export size or responsiveness');
 const row=buf.getChannelData(0),peak=(a)=>a.reduce((p,v)=>Math.max(p,Math.abs(v)),0);
 for(let i=0;i<25;i++){
  const start=Math.round(rate*.4*i);
  assert(peak(row.subarray(start,start+rate*.1))>.05,'missing hits '+i);
 }
 await log('400 clips rendered',ticks,blob.size,buf.duration,job.parts.length);
 // The Classic limiter on Master settles before the song, here as in the export.
 const e=new AudioEngine(),lead=Math.ceil(SETTLE_SECONDS*rate/QUANTUM)*QUANTUM;e.lead=lead/rate;
 const at=songClock(lead,rate);
 e.ctx=new OfflineAudioContext(2,lead+buf.length,rate);e.noise=engine.noise;await loadCrusher(e);
 e.frames=timeline('song');e.connectGraph();e.scheduling=true;
 for(const event of songScore(e.frames,e))e.dispatch(event,event.pos,at(e.warp(event.pos)*e.stepSeconds));
 const ref=await e.ctx.startRendering();disposeGraph(e);
 let diff=0;const row2=ref.getChannelData(0).subarray(lead);
 for(let i=0;i<row.length;i++)diff=Math.max(diff,Math.abs(row[i]-row2[i]));
 await log('continuous and chunked max difference',diff);
 assert(diff<.00002,'overlap error '+diff);
 });
 await test('WAV cancellation, inline confirmation, two Esc events and successful retry',async()=>{
  let downloads=0;
  setDownload(()=>downloads++);
  for(const mode of ['schedule','render','keep','discard','close']){
   exportPanel();const button=$('dialogFoot').lastChild;button.click();
   const phase=mode==='schedule'?'Scheduling events':'Rendering mix';
   // Scheduling can finish between two UI polls. Observe the actual label transition.
   await new Promise((resolve,reject)=>{
    const observer=new MutationObserver(()=>{
     if(!rendering||$('content').textContent.includes(phase)){
      observer.disconnect();clearTimeout(deadline);resolve();
     }
    });
    const deadline=setTimeout(()=>{observer.disconnect();reject(Error('Timed out · '+phase));},12000);
    observer.observe($('content'),{childList:true,subtree:true});
   });
   assert(rendering,'export ended before '+mode+' · '+$('content').textContent.slice(-90));
   const esc=()=>$('dialog').dispatchEvent(new Event('cancel',{cancelable:true}));
   if(mode==='keep'){
    esc();assert(!$('cancelStrip').hidden,'inline prompt');
    esc();assert($('dialog').open&&$('cancelStrip').hidden,'second Esc');
    $('cancelExport').click();
   }else if(mode==='discard'){
    $('closeDialog').click();$('cancelStrip').lastChild.click();
   }else if(mode==='close')$('dialog').close();
   else $('cancelExport').click();
   await until(()=>!rendering,'cancel release');
   assert(!downloads&&!button.disabled&&!activeExport,'leaked output or UI lock');
   $('dialog').close();await nap(32);
  }
  exportPanel();$('dialogFoot').lastChild.click();await until(()=>!rendering,'retry',30000);
  assert(downloads===1,'retry download');$('dialog').close();
 });
 await test('Cancel ten-minute WAV at 50%',async()=>{
  const target=.5;
  const p=makePattern('Tick',Project.channels,16);
  p.tracks[Project.channels[0].id][0].on=true;Project.patterns.push(p);
  Project.tempo=120;Project.playlist.clips=range(300).map(i=>patternClip(p,0,i*16));
  assert(renderSeconds('song')===600,'duration');
  const ctrl=new AbortController(),job={signal:ctrl.signal,bits:16,parts:[],rate:8000};
  let at=0,aborted=false;
  try{
   await renderAudio('song',0,(n,label)=>{
    if(label!=='Rendering mix'||ctrl.signal.aborted)return;
    const ratio=(n-.17)/.67;
    if(ratio+1e-9>=target){at=ratio;ctrl.abort();}
   },job);
  }catch(e){if(e.name!=='AbortError')throw e;aborted=true;}
  await log('600s render cancelled',target,at);job.parts.length=0;
  assert(aborted&&at>=target-.00001&&at<1,'cancelled outside render');
 });
 await test('Phase 8 · Layers start only on an onset',async()=>{
  const c=insertChannel(makeChannel('layer'));
  c.targets=[Project.channels[0].id,Project.channels.at(-2).id];
  selectedPattern().notes[c.id]=[pianoNote(60,0,8)];
  for(const start of [0,4]){
   Project.playlist.region=[start,8];
   const events=songScore(timeline('region'),engine).filter(e=>e.channel===c);
   assert(events.length===(start===0?1:0),'layer onset at '+start);
  }
 });
 await test('Phase 8 · Detect stale cached events',async()=>{
  Project.mode='song';engine.verifyScore();
  const event=engine.events.find(e=>e.note);
  event.pos+=.125;
  let rejected=false;
  try{engine.verifyScore();}catch(e){rejected=e.message.includes('Score cache');}
  assert(rejected,'stale event accepted');
  engine.invalidateScore();engine.verifyScore();
 });
 for(const action of ['trim','move','delete'])await test('Phase 8 · Split follow after left '+action,async()=>{
  setTempo(120);playlistVisible(true);plTool('Draw');$('clipSnap').value='1';
  const left=placeAudio({id:'split-source',name:'Split',duration:2},3,0);
  splitClip(left,8);
  const right=Project.playlist.clips.at(-1),offset=right.offset;
  assert(right.follow===left.id&&right.start===8,'initial link');
  arrangement.selected=new Set([left.id]);
  const at=x=>[songX(x),songY(3)+20];
  if(action==='trim')gesture(songCanvas,at(7.9),at(5));
  if(action==='move')gesture(songCanvas,at(2),at(4));
  if(action==='delete')deleteClips();
  assert(right.offset===offset&&right.length===1,'right source changed');
  if(action==='trim')assert(left.length===.625&&right.follow===left.id&&right.start===5,'trim anchor');
  else{
   assert(action==='move'?left.start===2:!Project.playlist.clips.includes(left),'left edit');
   assert(!right.follow&&right.start===8,'detach');
  }
  setTempo(144);assert(right.start===(action==='trim'?6:8),'post-edit tempo');
  playlistVisible(false);
 });
 await test('Phase 8 · Integer log drag, wheel, keyboard and readout',async()=>{
  mixerVisible(true);selectStrip(1);putEffect(1,0,'crusher');
  const knob=$('mixDetail').querySelector('[aria-label="Hold"]'),s=knob.wheelSpec;
  function whole(previous){
   assert(s.get()>previous&&Number.isInteger(s.get())&&knob.readout.textContent===s.get()+' samples','integer Hold '+s.get());
   return s.get();
  }
  const initial=s.get();dragKnob(knob,-21);
  const dragged=whole(initial);
  knob.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:-100}));flushWheel();
  whole(dragged);
  key('Home',{},knob);key('ArrowUp',{},knob);whole(1);
  mixerVisible(false);
 });
 await test('Phase 8 · WAV memory estimate and warning before rendering',async()=>{
  Project.playlist.region=[0,30000];exportPanel();
  const [scope,depth]=$('content').querySelectorAll('select');
  change(scope,'region');
  const line=$('exportMemory');
  assert(line.classList.contains('warning')&&line.textContent.includes('512 MB')&&!rendering,'large region warning');
  const high=line.textContent;change(depth,16);assert(high!==line.textContent,'bit depth estimate');
  change(scope,'pattern');assert(/ MB,/.test(line.textContent)&&!line.classList.contains('warning'),'short selection');
 });
 const chooseNew=blank=>{
  $('newProject').click();
  const choices=$('content').querySelectorAll('.projectChoice');
  assert(choices.length===2,'missing templates');choices[blank?0:1].click();
 };
 const switched=()=>until(()=>!switchingProject&&!projectBusy&&!$('dialog').open,'project switch');
 const decision=label=>{
  const button=[...$('dialogFoot').children].find(b=>b.textContent===label);
  assert(button&&$('dialogTitle').textContent==='Unsaved changes','missing '+label);
  button.click();
 };
 const openRow=async name=>{
  await showProjects(true);
  const row=[...$('content').querySelectorAll('.fileRow')].find(r=>r.querySelector('strong').textContent===name);
  assert(row&&row.querySelector('small').textContent.includes(' JSON'),'missing browser save size');
  row.querySelector('button').click();
 };
 await test('Phase 8 · Blank project is silent and editable',async()=>{
  const items=[...library.index.keys()];
  chooseNew(true);await switched();
  const p=selectedPattern();
  assert(Project.tempo===120&&barSize()===16&&Project.numerator===4&&engine.position===0&&!engine.playing,'blank clock');
  assert(!Project.playlist.clips.length&&Project.patterns.length===1&&Project.channels.length===base.project.channels.length,'blank structure');
  assert(Project.channels.every((c,i)=>!p.tracks[c.id].some(s=>s.on)&&!p.notes[c.id].length&&c.route===base.project.channels[i].route),'rack');
  assert(JSON.stringify([...library.index.keys()])===JSON.stringify(items),'library changed');
  for(const scope of ['pattern','song']){
   const mix=await renderAudio(scope);
   for(let i=0;i<2;i++)assert(mix.getChannelData(i).every(x=>x===0),'blank peak above zero · '+scope);
  }
  $('track'+Project.channels[0].id).firstChild.click();
  assert(p.tracks[Project.channels[0].id][0].on&&checkDirty(),'first edit');
  assert((await renderAudio('pattern')).getChannelData(0).some(x=>Math.abs(x)>.001),'silent after edit');
 });
 await test('Phase 8 · Cancel preserves session for New and Open',async()=>{
  await saveProject('Keep current');setTempo(133);await autosave(true);
  engine.position=3;
  const snapshot=()=>JSON.stringify([Project,projectKey,sessionName,savedState,sessionMark,engine.position,idCounter,selected]);
  const old=engine,before=snapshot();
  chooseNew(true);decision('Cancel');
  assert(engine===old&&before===snapshot()&&checkDirty(),'cancel New');
  await openRow('Keep current');decision('Cancel');
  assert(engine===old&&before===snapshot()&&checkDirty(),'cancel Open');
 });
 await test('Phase 8 · Discard, empty history, new key and demo defaults',async()=>{
  const prior=await saveProject('Discard test');
  setTempo(170);setTempo(180);travelHistory(false);await autosave(true);
  assert(Project.history.past.length&&Project.history.future.length,'history setup');
  chooseNew(false);decision('Discard');await switched();
  assert(sessionName==='Night Shift'&&Project.tempo===122&&Project.patterns.length===3&&Project.playlist.clips.length===8,'demo');
  assert(!checkDirty()&&!sessionMark&&projectKey===null&&!Project.history.past.length&&!Project.history.future.length,'new reset');
  assert((await library.read('projects',prior)).doc.project.tempo===122,'discard wrote edits');
 });
 await test('Phase 8 · Save before Open and round-trip through recent saves',async()=>{
  const first=await saveProject('Target');
  const second=await saveProject('Source',true);setTempo(153);
  // Since 1.0.1 a song with clips opens in Song.
  const expected=JSON.stringify({...projectDocument(),project:{...projectDocument().project,mode:'song'}});
  await openRow('Target');decision('Save');await switched();
  assert(projectKey===first&&Project.tempo===122&&!checkDirty()&&!sessionMark&&!Project.history.past.length,'open reset');
  await openRow('Source');await switched();
  assert(projectKey===second&&JSON.stringify(projectDocument())===expected,'saved source');
  setTempo(161);await openRow('Source');decision('Save');await switched();
  assert(Project.tempo===161,'stale same-key row');
 });
 await test('Phase 8 · Save failure keeps unsaved edits',async()=>{
  const old=engine,write=library.write;
  setTempo(141);chooseNew(true);
  try{
   library.write=async()=>{throw new DOMException('full','QuotaExceededError');};
   decision('Save');await until(()=>!switchingProject,'failed save');
   assert(engine===old&&Project.tempo===141&&checkDirty()&&$('dialog').open,'lost changes');
   decision('Cancel');
  }finally{library.write=write;}
 });
 await test('Phase 8 · Project actions blocked during import, record or render',async()=>{
  for(const flag of [v=>setImporting(v),v=>setReadingImports(Number(v)),v=>Project.record=v,v=>setRendering(v),v=>setMicSession(v?{}:null)]){
   flag(true);
   try{
    for(const id of ['newProject','openProject']){
     await $(id).onclick();assert(!$('dialog').open,id+' allowed while busy');
    }
   }finally{flag(false);}
  }
 });
 await test('Phase 8 · Recover a new project after a switch',async()=>{
  chooseNew(true);await switched();setTempo(114);await autosave(true);
  chooseNew(false);decision('Discard');await switched();
  await showProjects(true);
  const recover=[...$('content').querySelectorAll('button')].find(b=>b.textContent==='Recover last session');
  recover.click();await switched();
  assert(Project.tempo===114&&Project.patterns.length===1&&!Project.playlist.clips.length&&checkDirty(),'recovered blank');
 });
 await test('Phase 8 · Open and render older projects through the chooser',async()=>{
  for(const id of ['five','six']){
   const {doc}=await library.read('projects',id);
   await showProjects(true);
   const records=(await library.read('projects')).sort((a,b)=>b.updated-a.updated);
   $('content').querySelectorAll('.fileRow')[records.findIndex(r=>r.key===id)].querySelector('button').click();
   await switched();
   assert(projectKey===id&&Project.tempo===doc.project.tempo,'legacy selection');
   assert((await renderAudio('pattern')).getChannelData(0).some(v=>Math.abs(v)>.001),'silent legacy '+id);
  }
 });
 await test('Phase 9 · Built-in contract, presets and Plugins panel',async()=>{
  await presetsReady;
  for(const [id,d] of builtins){
   assert(id===d.id&&d.version===({tripleOsc:5,eq7:2,hall:2}[id]??folders[id]?.version??1)&&d.label&&d.capabilities,'metadata '+id);
   assert(d.kind==='effect'?typeof d.build==='function':d.kind==='instrument'&&typeof d.class==='function'&&typeof d.editor==='function','host '+id);
   for(const [key,p] of Object.entries(d.params)){
    if(p.cycle){assert(p.default===''&&p.label&&p.help,'shape '+key);continue;}
    if(p.data){assert(p.hidden&&p.label&&p.data(p.default),'data '+id+' '+key);continue;}
    const value=p.options?p.options.indexOf(p.default):p.default;
    assert(p.min<=value&&value<=p.max&&p.step>0&&['linear','log'].includes(p.scale),'parameter '+id+' '+key);
   }
   for(const preset of d.presets)validatePreset(JSON.parse(JSON.stringify(preset)));
   const saved=await storePreset(id,'Round trip',defaultsFor(d));
   const read=await library.read('presets',[id,'Round trip']);
   assert(JSON.stringify(validatePreset(read))===JSON.stringify(saved),'preset '+id);
  }
  $('libraryMenu').click();
  [...$('menu').querySelectorAll('button')].find(b=>b.textContent==='Plugins').click();
  const table=$('content').querySelector('.pluginList');
  assert(table.rows.length===builtins.size+1&&!table.querySelector('button,input,select'),'plugin list');
 });
 await test('Phase 9 · Legacy preset upgrade and editor save/load',async()=>{
  await presetsReady;
  const old=await library.read('presets','Earlier synth');
  assert(old.pluginId==='synth'&&old.values.oscillators.length===3&&!('patch' in old),'stored patch upgrade');
  let bad=false;
  try{await storePreset('highpass','Out of range',{cutoff:20001});}catch{bad=true;}
  assert(bad&&!await library.read('presets',['highpass','Out of range']),'invalid preset persisted');
  async function exercise(parent,get,edit){
   const controls=parent.querySelector('.presetTools');
   const picker=controls.querySelector('select'),save=controls.querySelector('.savePreset');
   controls.querySelector('input').value='Editor value';
   const original=get();save.click();await until(()=>!save.disabled,'save preset');
   edit();assert(get()!==original,'editor value unchanged');
   change(picker,'user:Editor value');
   assert(get()===original,'preset restore');
  }
  const kick=Project.channels[0];
  settings(kick);await exercise($('content'),()=>kick.decay,()=>kick.decay=.76);
  $('dialog').close();await nap(30);
  mixerVisible(true);putEffect(1,0,'highpass');
  const fx=stripById(1).slots[0];
  await exercise($('mixDetail'),()=>fx.values.cutoff,()=>fx.values.cutoff=640);
  mixerVisible(false);
 });
 await test('Phase 9 · Phase 8 browser project migrates through v3',async()=>{
  assert(phase8Fixture.version===2,'wrong fixture version');
  await loadDocument(phase8Fixture);
  const doc=projectDocument();
  assert(doc.version===projectVersion&&!missingPlugins(doc.project).length,'migration failed');
  const items=[...Project.channels,...mixTracks().flatMap(strip=>strip.slots.filter(Boolean))];
  assert(items.every(x=>x.pluginId===x.type&&x.pluginVersion===1),'missing version tags');
  assert((await renderAudio('pattern')).getChannelData(0).some(x=>Math.abs(x)>.01),'silent migration');
 });
 await test('Phase 9 · Unavailable instrument and effect survive save and reopen',async()=>{
  const doc=structuredClone(base),p=doc.project;
  const instrument=p.channels[0],future=p.channels.at(-1),effect=p.master.slots[0],slot=p.mixer[16].slots[0];
  instrument.pluginId='absent.drum';instrument.params={vector:[1,2,3]};instrument.solo=true;
  future.pluginVersion=17;future.synth={futureData:'preserved'};
  effect.pluginVersion=2;effect.values={newField:{v:'opaque'}};
  slot.pluginId='absent.room';slot.values={nested:[null,'keep',true]};
  const expected=JSON.stringify([instrument,future,effect,slot]);
  const verifyMissing=async()=>{
   assert($('dialog').open&&$('content').textContent.includes('absent.drum')&&$('content').textContent.includes('limiter v2'),'load warning');
   $('dialog').close();
   assert(missingPlugins(Project).length===4&&!engine.buses.get(instrument.id).audible,'placeholder status');
   assert(!engine.mixer.strips[0].path.effects[0],'unavailable effect ran');
   mixerVisible(true);selectStrip(0);assert($('mixDetail').textContent.includes('Unavailable'),'effect display');
   mixerVisible(false);
   const audio=await renderAudio('pattern');
   assert(audio.getChannelData(0).some(x=>Math.abs(x)>.001),'unaffected instruments muted');
   const saved=projectDocument().project;
   assert(JSON.stringify([saved.channels[0],saved.channels.at(-1),saved.master.slots[0],saved.mixer[16].slots[0]])===expected,'placeholder data changed');
  };
  await loadDocument(doc);await verifyMissing();
  const key=await saveProject('Plugin round trip');
  await loadDocument((await library.read('projects',key)).doc,key);await verifyMissing();
 });
 await test('Phase 10 · Phase 9 sample references migrate to v4 with unknown rights',async()=>{
  assert(phase9Fixture.version===3,'wrong source fixture');
  await loadDocument(phase9Fixture);
  const doc=projectDocument();
  assert(doc.version===projectVersion&&doc.samples[0].licence==='unknown'&&doc.project.channels.at(-1).zones.length===0,'legacy metadata');
  validateDocument(doc);
 });
 await test('Phase 10 · Sound details survive browser save, JSON and bank restore',async()=>{
  const original=await library.add(await encodeWav(buffer,24),{name:'Credits.wav',folder:'Loops'});
  assert(original.licence==='unknown','new import rights');
  await installSample(original);
  sampleDetails(original);
  const control=title=>$('content').querySelector('[title="'+title+'"]');
  control('Author').value='Test author';control('Source').value='Session A';
  control('Licence').value='CC-BY';control('Tags').value='studio, strings';control('Root note').value='55';
  await $('dialogFoot').lastChild.onclick();
  const item=library.item(original.id),expected=JSON.stringify(metadata(item));
  assert(item.rootNote===55&&item.author==='Test author'&&item.licence==='CC-BY'&&item.tags.length===2,'editor fields');
  const key=await saveProject('Sound metadata');
  await loadDocument(JSON.parse(JSON.stringify((await library.read('projects',key)).doc)));
  assert(JSON.stringify(metadata(projectDocument().samples[0]))===expected,'project lost credits');
  const bank=await parseBank(await buildBank());
  await loadDocument(base);await library.remove(item.id);
  await importEntries(bank.entries,null,bank.folders);
  assert(JSON.stringify(metadata(await library.read('samples',item.id)))===expected,'bank lost credits');
  await installSample(library.item(item.id));assert(current().root===55,'root not applied');
 });
 await test('Phase 10 · Sounds search, licence filter, preview, rack, replacement and Timeline',async()=>{
  $('soundsTab').click();
  const filter=$('licenceFilter'),search=$('search'),rows=()=>$('library').querySelectorAll('.sampleItem');
  filter.value='CC0';filter.onchange();search.value='bowed';search.oninput();
  assert(rows().length===3&&rows()[0].textContent.includes('Clankbox'),'factory credits');
  search.value='sub';search.oninput();
  assert(rows().length===1,'tag match');
  const row=rows()[0],id=row.dataset.sample;
  row.querySelector('.sampleName').click();
  await until(()=>previewId===id&&previewVoice?.src,'preview');stopPreview();
  const drop=(from,to,coords={})=>{
   const dt=new DataTransfer();from.ondragstart({dataTransfer:dt});
   to.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true,...coords}));
  };
  drop(row,$('rack'));await until(()=>current().sampleId===id,'rack placement');
  const target=current();
  search.value='Veil';search.oninput();const next=rows()[0];
  drop(next,$('rack').querySelector('.row[data-id="'+target.id+'"]'));
  await until(()=>target.sampleId===next.dataset.sample,'replace');
  playlistVisible(true);await nap(80);
  const rect=songCanvas.getBoundingClientRect();
  drop(row,songCanvas,{clientX:rect.left+songX(16),clientY:rect.top+songY(4)+20});
  await until(()=>Project.playlist.clips.at(-1).sampleId===id,'playlist placement');
  playlistVisible(false);
  filter.value='unknown';filter.onchange();assert(!rows().length,'licence filter');
  filter.value='';browse('drums');
 });
 await test('Phase 10 · Licence review precedes export and bank writing, cancel and continue',async()=>{
  const item=await library.add(tone,{name:'Review.wav',folder:'Loops'});
  await library.edit(item.id,{licence:'CC-BY',author:'Composer'});
  await installSample(library.item(item.id));
  const downloads=[];setDownload((_,name)=>downloads.push(name));window.showSaveFilePicker=undefined;
  exportPanel();$('dialogFoot').lastChild.click();
  const prompt=()=>document.querySelector('#licenceReview[open]');
  assert(prompt()?.textContent.includes('Composer')&&!rendering&&!downloads.length,'WAV review');
  prompt().querySelector('button').click();assert(!rendering&&!downloads.length,'cancel wrote file');
  $('dialogFoot').children[1].click();prompt().querySelector('.primary').click();
  assert(downloads[0]?.endsWith('.mid'),'MIDI confirmation');
  $('dialog').close();await nap(30);
  await library.edit(item.id,{licence:'unknown'});await shareBank();
  // Since 1.0.1 the question comes first, and the notice after No.
  assert(/^Did you make/.test(prompt()?.textContent)&&prompt().textContent.includes(library.item(item.id).name)&&downloads.length===1,'bank question · '+prompt()?.textContent);
  prompt().querySelectorAll('button')[1].click();if(prompt().querySelector('input'))prompt().querySelector('.primary').click();
  assert(prompt()?.textContent.includes('unknown')&&downloads.length===1,'bank review');
  prompt().querySelector('.primary').click();
  await until(()=>downloads[1]?.endsWith('.clankerbank'),'bank confirmation');
 });
 await test('Phase 10 · Bowed zones select real buffers, pitch, edit, undo and reopen',async()=>{
  await installSample(starter.get(bowedId));const c=current();
  assert(c.zones.length===3&&Project.samples.length===3,'missing zone references');
  for(const zone of c.zones){
   const v=engine.instruments.get(c.id).trigger(zone.root+1,.6,engine.ctx.currentTime+.01);
   assert(v.channel===c&&v.src.buffer===library.cache.get(zone.sampleId).normal,'zone buffer');
   assert(Math.abs(v.rate-2**(1/12))<1e-6,'root pitch');
   v.stop(engine.ctx.currentTime);
  }
  sampleEditor(c);const panel=$('content').querySelector('.zones');panel.open=true;
  panel.querySelector('tbody [title="MIDI root"]').value='49';
  await panel.querySelector('.primary').onclick();
  assert(c.zones[0].root===49,'table mapping');
  $('dialog').close();await nap(30);
  travelHistory(false);assert(byId(c.id).zones[0].root===48,'undo map');
  travelHistory(true);assert(byId(c.id).zones[0].root===49,'redo map');
  const doc=projectDocument();await loadDocument(base);library.cache.clear();
  const missing=await loadDocument(doc);
  assert(!missing.length&&byId(c.id).zones[0].root===49&&doc.samples.every(s=>library.cache.has(s.id)),'reload zones');
  const channel=byId(c.id);channel.solo=true;selectedPattern().tracks[channel.id][0].on=true;
  const audio=await renderAudio('pattern');
  assert(audio.getChannelData(0).some(x=>Math.abs(x)>.01),'silent offline mapping');
 });
 async function sweepProject(){
  const item=await library.add(tone,{name:'Sweep input.wav',folder:'Loops'});
  const p=createProject(true);p.mode='song';p.loop=false;p.tempo=120;p.swing=0;
  p.master.slots.fill(null);p.mixer[0].sends.fill(0);
  p.playlist.tracks[0].route=1;placeAudio(item,0,0,p);
  const fx=makeFx('filter',1);p.mixer[0].slots[0]=fx;
  const clip=newAutomation(newId(),effectTarget(fx,'cutoff'),1,0,12,0);
  clip.points[1].value=1;p.playlist.clips.push(clip);p.playlist.region=[6,12];
  await loadDocument(toDocument(p,'Automation test',[sampleDescriptor(item)]));
  return Project.playlist.clips.at(-1);
 }
 function windowRms(buffer,from,to){
  const data=buffer.getChannelData(0).subarray(Math.floor(buffer.sampleRate*from),Math.floor(buffer.sampleRate*to));
  return Math.sqrt(data.reduce((s,x)=>s+x*x,0)/data.length);
 }
 await test('Phase 11 · Log cutoff sweep and export from within the ramp',async()=>{
  const clip=await sweepProject();
  const song=await renderAudio('song'),region=await renderAudio('region');
  const low=windowRms(song,.06,.14),high=windowRms(song,1.27,1.36);
  const middle=windowRms(song,.79,.84),chased=windowRms(region,.04,.09);
  log('Automation RMS',low,high,middle,chased);
  assert(high>.02&&low<high*.08,'cutoff did not sweep '+low+' / '+high);
  assert(Math.abs(region.duration-.75)<.001&&chased>.02&&Math.abs(chased-middle)<.003,'region chase');
  Project.playlist.tracks[clip.track].mute=true;
  const dry=await renderAudio('song');assert(windowRms(dry,.06,.14)>high*.7,'muted lane still active');
  const pat=await renderAudio('pattern');assert(windowRms(pat,0,.3)===0,'pattern includes song material');
 });
 await test('Phase 11 · Mid-clip seek, overlapping target, loop, hold and stop',async()=>{
  const clip=await sweepProject(),fx=Project.mixer[0].slots[0];
  const cutoff=engine.mixer.strips[1].path.effects[0].bindings.get('cutoff')[0][0];
  const near=async v=>until(()=>Math.abs(cutoff.value-v)<1,'expected frequency '+v+' got '+cutoff.value,1200);
  songSeek(6);await near(Math.sqrt(25*19900));
  const later=newAutomation(newId(),clip.target,2,4,4,.2);
  editPlaylist('Overlap',()=>Project.playlist.clips.push(later));
  const axis=targetInfo(clip.target,Project).axis;
  songSeek(6);await near(axis.value(.2));
  songSeek(9);await near(axis.value(.75));
  Project.loop=true;Project.playlist.useRegion=true;Project.playlist.region=[5,7];
  engine.invalidateScore();songSeek(5);engine.play();await nap(380);
  assert(engine.playing,'loop ended');await near(axis.value(.2));engine.halt();
  await near(fx.values.cutoff);
  assert(fx.values.cutoff===1600,'project value changed');
 });
 await test('Phase 11 · Create by context menu, draw, toggle, move and undo lane points',async()=>{
  Project.mode='song';engine.invalidateScore();songSeek(4);
  masterFader.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:150,clientY:96}));
  const button=$('menu').querySelector('button');
  assert(button.textContent==='Create automation clip','missing context action');button.click();
  const lane=()=>Project.playlist.clips.at(-1);
  assert(lane().type==='automation'&&lane().start===4&&lane().length===barSize()&&lane().points[0].value===Project.master.volume/1.25,'flat at head');
  await nap(60);
  const rect=songCanvas.getBoundingClientRect();
  songCanvas.dispatchEvent(new MouseEvent('dblclick',{clientX:rect.left+songX(6),clientY:rect.top+songY(lane().track)+22}));
  const canvas=$('laneCanvas'),w=canvas.clientWidth,h=canvas.clientHeight,n=Project.history.past.length;
  gesture(canvas,[w/2,h/2],[w/2,h/2]);
  assert(lane().points.length===3&&Project.history.past.length===n+1,'add gesture');
  $('laneCurve').click();assert(lane().points[1].curve==='hold','curve toggle');
  gesture(canvas,[w/2,h/2],[w/2,32]);
  assert(lane().points[1].value>.7&&Project.history.past.length===n+3,'drag gesture');
  travelHistory(false);assert(Math.abs(lane().points[1].value-.5)<.01,'drag undo');
  gesture(canvas,[w/2,h/2],[w/2,h/2],{button:2});
  assert(lane().points.length===2,'delete point');travelHistory(false);
  assert(lane().points.length===3,'undo deletion');travelHistory(true);
  assert(lane().points.length===2,'redo deletion');$('dialog').close();playlistVisible(false);
 });
 await test('Phase 11 · Absent effect and channel references stay inert and round-trip',async()=>{
  const doc=structuredClone(base),p=doc.project;
  const lanes=[effectTarget({id:99001,pluginId:'absent'},'cutoff'),channelTarget({id:99002,pluginId:'synth'},'q')]
   .map((t,i)=>newAutomation(newId(),t,i+2,0,16,.3));
  p.playlist.clips.push(...lanes);await loadDocument(doc);
  assert($('dialog').open&&$('content').textContent.includes('Inactive automation'),'missing warning');
  $('dialog').close();
  const saved=projectDocument();await loadDocument(saved);
  assert(JSON.stringify(projectDocument().project.playlist.clips.slice(-2))===JSON.stringify(lanes),'missing target data lost');
  const audio=await renderAudio('region');assert(windowRms(audio,.03,.2)>.001,'other tracks muted');
 });
 await test('Phase 11 · Channel, voice, mixer, send and reordered effect targets',async()=>{
  const p=createProject(),c=p.channels.find(c=>c.pluginId==='synth'),strip=p.mixer[0];
  p.mode='song';p.loop=false;
  const fx=makeFx('highpass');strip.slots[4]=fx;
  const targets=[channelTarget(c,'pan'),channelTarget(c,'cutoff'),stripTarget(1,'volume'),
   stripTarget(1,'pan'),stripTarget(1,'send2'),stripTarget(0,'volume'),effectTarget(fx,'cutoff')];
  targets.forEach((target,i)=>p.playlist.clips.push(newAutomation(newId(),target,i+2,0,8,.25)));
  await loadDocument(toDocument(p,'Targets'));
  moveEffect(1,4,3);songSeek(3);
  const hit=engine.hit(byId(c.id),.7),bus=engine.mixer.strips[1];
  const params=[engine.buses.get(c.id).pan.pan,hit.automatable.cutoff,bus.fader.gain,bus.pan.pan,
   bus.sends[2].gain,engine.mixer.strips[0].fader.gain,bus.path.effects[3].bindings.get('cutoff')[0][0]];
  for(const [i,param] of params.entries()){
   const expected=targetInfo(targets[i],Project).axis.value(.25);
   await until(()=>Math.abs(param.value-expected)<.002,'target '+i+' expected '+expected,1200);
  }
  engine.halt();
 });
 await test('Phase 11 · 400 mixed clips keep cached score within minimum lookahead',async()=>{
  Project.mode='song';Project.loop=true;
  Project.playlist.clips=range(400).map(i=>{
   if(i%2===0)return patternClip(Project.patterns[0],0,i*8);
   const lane=newAutomation(newId(),stripTarget(1,'pan'),1,(i-1)*8,16,.2);
   lane.points[1].value=.8;return lane;
  });
  const times=[];
  for(let i=0;i<8;i++){
   const start=performance.now();engine.invalidateScore();engine.refreshFrames();engine.cacheScore();
   if(i)times.push(performance.now()-start);
  }
  const median=times.sort((a,b)=>a-b)[3];log('400 mixed clips median ms',median);
  assert(median<100&&engine.events.filter(e=>e.automation).length===200,'score budget or event count');
  songSeek(3184);engine.play();await nap(90);
  const count=engine.scoreBuilds,point=Project.playlist.clips.at(-1).points[0];
  for(let i=0;i<50;i++)engine.change(()=>{point.value=i/100;engine.invalidateScore();});
  await calm(150);
  assert(engine.playing&&engine.scoreBuilds===count+1&&engine.lookahead<=.25,'coalescing or playback');
  engine.verifyScore();engine.halt();
 });
 await test('Phase 13B · v6 migration notice, UI conflicts and safe channel clones',async()=>{
  await loadDocument(phase12Fixture);
  const warning=$('content').textContent;
  assert($('dialog').open&&warning.includes('First → effect')&&warning.includes('Second → strip'),'migration notice');
  $('dialog').close();
  const c=Project.channels[0];
  macroEditor(c);
  const [first,second]=$('content').querySelectorAll('.macroMap select');
  const prior=second.value;
  second.value=[...second.options].find(o=>o.text===first.selectedOptions[0].text).value;second.onchange();
  assert(second.value===prior&&$('content').querySelector('.mapWarning')?.textContent.includes('duplicate destination'),'UI conflict');
  $('dialog').close();addChannel(c.type,c);validateDocument(projectDocument());
  assert(current().macros.every(m=>!m.mappings.length),'shared routes cloned');
 });
 await processorTests({test,assert,log,engine,makeFx,InsertEffect,loadCrusher});
 await test('Phase 12 · Studio EQ curve follows automated coefficients and limiter reports latency',async()=>{
  const p=createProject(),eq=makeFx('eq7'),limiter=makeFx('limiter2');
  p.mixer[0].slots[0]=eq;p.mixer[0].slots[1]=limiter;p.mode='song';
  p.playlist.clips.push(newAutomation(newId(),effectTarget(eq,'b3Gain'),2,0,16,.75));
  await loadDocument(toDocument(p,'Meter test'));mixerVisible(true);
  try{
   mixView.id=1;mixView.slot=0;renderInspector();songSeek(4);
   const effects=engine.mixer.strips[1].path.effects;
   await until(()=>effects[0].telemetry?.bands.length===7&&Math.max(...response)>8.5,'EQ response',3000);
   assert(Math.abs(Math.max(...response)-9)<.5,'automated bell curve');
   assert($('mixDetail').querySelectorAll('.seven [data-automation]').length===21,'band controls');
   mixView.slot=1;renderInspector();
   await until(()=>$('dynInText').textContent==='silent'&&$('dynHint').textContent.includes('Nothing is playing'),'limiter meters',3000);
   assert(effects[1].telemetry.frames===Math.round(engine.ctx.sampleRate*.004),'wrong delay');
  }finally{mixerVisible(false);}
 });
 await test('Phase 12 · Macro editor, automation, graph reset, undo and missing mappings',async()=>{
  const c=Project.channels[0];macroEditor(c);
  const click=title=>$('content').querySelector('[title="'+title+'"]').click();
  click('Add a macro to this channel');click('Add a destination to this macro');
  const m=c.macros[0],link=m.mappings[0],pan=engine.buses.get(c.id).pan.pan;
  change($('content').querySelector('[title="Mapping min (%)"]'),20);
  change($('content').querySelector('[title="Mapping max (%)"]'),80);
  const invert=$('content').querySelector('input[type=checkbox]');invert.click();
  const knob=$('content').querySelector('[data-automation]');
  knob.wheelSpec.update(.25);commitEdit('Test knob');
  assert(m.value===.25&&link.invert&&Math.abs(mapUnit(link,m.value)-.65)<1e-6,'editor mapping');
  await until(()=>Math.abs(pan.value-.3)<.001,'manual macro pan',1200);
  travelHistory(false);await until(()=>Math.abs(pan.value)<.001,'undo macro pan',1200);
  travelHistory(true);await until(()=>Math.abs(pan.value-.3)<.001,'redo macro pan',1200);
  $('dialog').close();
  const clip=newAutomation(newId(),macroTarget(c,m),2,0,16,0);clip.points[1].value=1;
  editPlaylist('Macro sweep',()=>Project.playlist.clips.push(clip));songSeek(12);
  await until(()=>Math.abs(pan.value+.3)<.001,'automated pan',1200);
  engine.halt();await until(()=>Math.abs(pan.value-.3)<.001,'restore macro',1200);
  const doc=projectDocument(),map=doc.project.channels[0].macros[0].mappings[0];
  map.target.id=900001;
  await loadDocument(doc);assert($('content').textContent.includes('Inactive macro mappings'),'warning');
  assert(JSON.stringify(projectDocument().project.channels[0].macros[0].mappings[0])===JSON.stringify(map),'lost mapping');
 });
 await test('Phase 12 · 16 active inserts and 400 clips scheduler lateness',async()=>{
  const p=createProject();p.mode='song';p.loop=true;
  p.playlist.clips=range(400).map(i=>patternClip(p.patterns[i%3],i%16,i*16));
  p.channels.forEach((c,i)=>c.route=1+i%8);
  for(let i=0;i<8;i++)p.mixer[i].output=i+9;
  for(let i=0;i<16;i++){
   const type=['eq7','limiter2','shape','hall'][(i+(i>=8?1:0))%4],fx=makeFx(type);
   if(type==='eq7')for(let b=0;b<7;b++)fx.values['b'+b+'Gain']=b%2?1:-1;
   p.mixer[i].slots[0]=fx;
  }
  await loadDocument(toDocument(p,'Timing'));engine.play();await nap(1000);
  const before=maxSchedulerLate;let peaks;
  // Again only when the computer itself stopped meanwhile. A page that is late alone fails at once.
  for(let left=2;;left--){
   peaks=[];const {wait}=await computerStall(async()=>{for(let n=0;n<(fullRun()?5:3);n++){setMaxSchedulerLate(0);await nap(1500);peaks.push(maxSchedulerLate);}});
   if(Math.max(...peaks)<100||wait<70||!left)break;log('16 inserts again, the computer stopped for ms',wait,peaks);
  }
  const median=[...peaks].sort((a,b)=>a-b)[peaks.length>>1],worst=Math.max(...peaks);
  setMaxSchedulerLate(Math.max(before,worst));
  log('16 inserts peak ms',peaks,median,worst);
  assert(engine.playing&&engine.mixer.strips.slice(1,17).every(s=>s.path.effects[0]?.processor),'inactive inserts');
  const shown=patternById(displayed);
  // A channel that holds notes in this pattern shows a box and no steps.
  for(const c of Project.channels)if($('track'+c.id)||!shown.notes[c.id].length)shown.tracks[c.id].forEach((step,i)=>{
   assert($('track'+c.id).children[i].classList.contains('active')===step.on,'stale pattern display');
  });
  assert(worst<100,'scheduler exceeded minimum lookahead');
 });
 await test('Phase 13A · dock pairs, sizing, storage fallback and single view',async()=>{
  try{
   for(const mode of ['rows','cols'])for(const first of Object.keys(dockNames))for(const second of Object.keys(dockNames)){
    if(first===second)continue;
    showDock({mode,first,second,ratio:.42,active:first});
    const a=$(first).getBoundingClientRect(),b=$(second).getBoundingClientRect();
    assert(Math.min(a.width,a.height,b.width,b.height)>30&&(mode==='rows'?a.bottom<b.top:a.right<b.left),mode+' '+first+' '+second);
    assert(document.documentElement.scrollWidth<=innerWidth,'horizontal page overflow');
   }
   $('dockDivider').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}));
   assert(readDock().ratio===.445,'divider persistence');
   assert(readDock(()=>{throw Error('denied');}).mode==='single'&&readDock(()=>'{').mode==='single','blocked storage');
  }finally{showDock(defaultDock);}
  assert(views.Rack&&!roll.visible&&!mixView.visible&&!arrangement.visible,'single view');
 });
 await test('Phase 13A · FX jump, free routing, search and occupied inserts',async()=>{
  try{
   showDock({...defaultDock,mode:'cols'});
   const c=Project.channels[0],jump=()=>$('row'+c.id).querySelector('.fxJump').click();
   jump();assert(views.Rack&&mixView.visible&&mixView.id===c.route,'FX jump');
   routeChannel(c,0);const free=freeInsert().id;
   jump();$('dialogFoot').querySelector('button').click();
   assert(c.route===free&&mixView.id===free&&$('mixDetail').querySelector('.routeHint'),'route');
   effectMenu(null,free,0);
   const search=$('content').querySelector('.fxSearch');
   assert($('content').querySelectorAll('small').length===Object.keys(effectTypes).length,'descriptions');
   search.value='plate or hall';search.oninput();$('content').querySelector('.fxResults button').click();
   assert(stripById(free).slots[0].type==='hall','search');
   routeChannel(c,0);for(const s of Project.mixer.slice(1,17))s.sends[0]=.1;
   jump();assert($('content').textContent.includes('No insert is free'),'exhausted');
  }finally{showDock(defaultDock);}
 });
 await test('Phase 13A · continuous master output during layout changes and a Pattern edit on next loop',async()=>{
  const blank=createProject(true);blank.tempo=300;blank.loop=false;
  await loadDocument(toDocument(blank,'Layout test'));addChannel('heldSine');
  const c=current(),ctx=engine.ctx,rate=ctx.sampleRate;
  let tap;
  try{
   showDock({...defaultDock,mode:'rows'});$('loopPattern').click();assert(Project.loop,'Pattern switch');
   tap=await armCapture(ctx,engine.analyser,Math.round(rate*1.4));
   engine.play();const start=engine.anchor;
   // Measure uninterrupted playback, not the attack and compressor latency.
   // Preserve the original 90 ms of held sine before the layout marker.
   engine.instruments.get(c.id).trigger(69,.4,tap.start-.09,undefined,true);
   const captured=tap.record();
   await until(()=>ctx.currentTime>=tap.start+.08,'layout pre-roll');
   const n=pianoNote(74,0,6);selectedPattern().notes[c.id].push(n);notesChanged();commitEdit('Add note');
   showDock({mode:'cols'});await nap(100);showPane('mixer');await nap(100);playlistVisible(true);
   await until(()=>[...engine.voices].some(v=>v.event?.noteId===n.id&&ctx.currentTime>=v.start),'next pass',1800);
   assert(engine.playing&&Project.mode==='pat'&&Math.abs(start-engine.anchor)<.005,'clock restarted');
   showDock(defaultDock);const data=await captured;
   let longest=0,run=0;
   for(let i=0;i<data.length;i+=2){
    run=Math.abs(data[i])<1e-5?run+1:0;longest=Math.max(longest,run);
   }
   log('Layout gap ms',1000*longest/rate);assert(longest<=rate*.002,'gap > 2 ms');
  }finally{
   tap?.close();showDock(defaultDock);
  }
 });
 for(const suite of suites)await suite({test,assert,nap,log,key,gesture,until,change,verify,loadDocument,startSnap,startPlaylistSnap,
  edit:edit=>{engine.change(edit);}});
 results.edits=recorded;
}
async function runTestMode(suites){
 const results=window.__testResults={done:false,passed:0,failed:0,tests:[],skipped:[],errors:[],metrics:[],current:'Starting'};
 const onerror=e=>results.errors.push(String(e.message||e.reason));
 window.addEventListener('error',onerror);window.addEventListener('unhandledrejection',onerror);
 try{await runChecks(results,suites);}
 catch(e){results.errors.push(e.stack||String(e));}
 finally{
  activeExport?.abort();engine.halt();await yieldUI();
  results.passed=results.tests.filter(t=>t.ok).length;
  results.failed=results.tests.length-results.passed+results.errors.length;
  results.done=true;results.current='Finished';
  library.db?.close();library.db=null;indexedDB.deleteDatabase(databaseName);
  const display=el('pre','',JSON.stringify(results,null,2));
  display.style.cssText='position:fixed;inset:0;z-index:9999;background:#161a21;padding:24px;margin:0;white-space:pre-wrap;overflow:auto';
  if($('dialog').open)$('dialog').close();document.body.append(display);
  document.title='Clankbox · '+results.passed+' passed · '+results.failed+' failed';
 }
}

export {runTestMode,seedTestStorage};
