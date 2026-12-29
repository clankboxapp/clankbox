// Phase 26.1, lost work: notes and buttons played just before the beat, the last
// notes of a loop, and saving while a take is still empty.
import {$} from '../ui/dom.js';
import {Project,performanceSettings} from '../core/project.js';
import {engine} from '../engine/audio-engine.js';
import {commitEdit} from '../ui/history.js';
import {inputOff,inputOn} from '../ui/live.js';
import {audition} from '../ui/rack.js';
import {recordUnit} from '../ui/piano-roll.js';
import {autosave,checkDirty,markClean,projectDocument,saveProject,writeProjectFile} from '../ui/projects.js';
import {readDocument} from '../core/validation.js';
import {library} from '../storage/library.js';
import {close,songMaker} from './wrong-sound.js';

export async function lostWorkChecks({test,assert,loadDocument,until,nap}){
 const song=songMaker(loadDocument),c=()=>Project.channels[0],notes=()=>Project.patterns[0].notes[c().id],steps=()=>Project.patterns[0].tracks[c().id].map((s,i)=>s.on?i:'').join('');
 const now=()=>engine.ctx.currentTime,reach=time=>until(()=>now()>=time,'the clock',6000);
 // Arm, play, do `go`, and leave everything as it was. Counts every sound the channel makes.
 const take=async(set,go)=>{
  const was={...performanceSettings},make=engine.instruments.get(c().id),trigger=make.trigger;let sounds=0;
  Object.assign(performanceSettings,{countIn:true,quantize:true},set);make.trigger=(...x)=>{sounds++;return trigger.apply(make,x);};
  try{$('record').click();$('play').click();await until(()=>engine.playing,'play');await go(()=>sounds);}
  finally{inputOff('k');if(Project.record)$('record').click();engine.halt();delete make.trigger;Object.assign(performanceSettings,was);Project.loop=false;close();}
 };

 await test('Phase 26.1 · T3 a key pressed just before the first beat is recorded at the start',async()=>{
  // Half a beat is 0.15 s here. [seconds before the beat, seconds held, kept, quantize]
  for(const [early,held,kept,quantize] of [[.1,.04,true,true],[.1,.4,true,false],[.45,.04,false,true]]){
   const label=early+' s early'+(quantize?'':', no quantize');await song([{type:'tripleOsc'}],{size:16,change:p=>{p.tempo=200;p.numerator=2;}});
   await take({quantize},async sounds=>{
    await reach(engine.countEnd-early);const pressed=now();inputOn('k',64,.8,'computer');await reach(pressed+held);inputOff('k');const length=(now()-pressed)/engine.stepSeconds;
    await reach(engine.countEnd+.1);
    assert(notes().length===(kept?1:0),label+': '+notes().length+' notes');
    if(kept)assert(notes()[0].start===0&&Math.abs(notes()[0].length-Math.max(quantize?recordUnit():0,length))<(quantize?.6*recordUnit():.2),label+' '+JSON.stringify(notes()[0])+' held '+length);
    assert(sounds()===1,label+' sounded '+sounds()+' times');
   });
  }
 });
 await test('Phase 26.1 · T7 a channel button writes in the count-in only just before the beat',async()=>{
  for(const [early,kept] of [[.4,false],[.1,true]]){
   await song([{type:'tom'}],{size:16,change:p=>{p.tempo=200;p.numerator=2;}});
   await take({},async sounds=>{
    await reach(engine.countEnd-early);audition(c());assert(steps()===(kept?'0':''),early+' s early wrote step '+steps());
    await reach(engine.countEnd+.1);assert(sounds()===1,early+' s early sounded '+sounds()+' times');
   });
  }
 });
 await test('Phase 26.1 · T6 a note played just before the loop restarts lands on its first step',async()=>{
  for(const region of [false,true]){
   await song([{type:'tripleOsc'}],{size:16,change:(p,q)=>{
    p.tempo=60;p.loop=true;if(!region)return;
    p.mode='song';p.playlist.clips=[{id:9001,type:'pattern',track:0,start:0,offset:4,length:12,patternId:q.id}];Object.assign(p.playlist,{region:[0,8],useRegion:true});
   }});
   const end=region?8:16;if(region)Project.mode='song';engine.position=end-1;engine.state='paused';
   await take({countIn:false},async sounds=>{
    await until(()=>engine.at(now())>end-.2,'the end of the loop',6000);inputOn('k',64,.8,'computer');await until(()=>engine.at(now())>end+.8,'the next round');inputOff('k');
    const [note]=notes();assert(notes().length===1&&note.start===(region?4:0)&&note.length===1,(region?'region: ':'pattern: ')+JSON.stringify(notes()));
    assert(sounds()===1,'sounded '+sounds()+' times');
   });
  }
 });
 await test('Clankbox 1.5.1 · a setting a hair outside its limits: the song saves in the browser, to a file and as a recovery copy, and opens again',async()=>{
  await song([{type:'tripleOsc'}],{size:16});const {master}=Project;master.volume=1.6000001;c().pan=-1.0000002;
  // Unsaved work of another song, left by a check before this one, would rightly keep its place there.
  await library.write(['sessions'],s=>s('sessions').clear());
  const key=await saveProject('Hair');let file=null;await writeProjectFile('Hair',null,blob=>{file=blob;});await autosave(true,true);
  const stored=(await library.read('projects',key)).doc,last=(await library.read('sessions','last')).doc;
  for(const [what,doc] of [['browser',stored],['file',JSON.parse(await file.text())],['recovery copy',last]]){readDocument(JSON.stringify(doc));assert(doc.project.master.volume===1.6&&doc.project.channels[0].pan===-1,what+' '+doc.project.master.volume);}
  assert($('storageNotice').hidden||!/cannot be saved/.test($('storageNotice').textContent),'a notice');assert(!$('dialog').open,'a window');
  await loadDocument(stored);assert(Project.master.volume===1.6,'opened '+Project.master.volume);
 });
 await test('Clankbox 1.5.1 · a song that cannot be saved says so at once, keeps the last good copy, saves to a file, and saves again after it is right',async()=>{
  await song([{type:'tripleOsc'}],{size:16});const {master}=Project,right=master.volume;c().name='Good';const key=await saveProject('Broken');await autosave(true,true);
  const good=async()=>JSON.stringify([(await library.read('projects',key)).doc,(await library.read('sessions','last')).doc]),before=await good();
  const press=text=>[...$('dialogFoot').querySelectorAll('button')].find(b=>b.textContent===text).click(),notice=()=>!$('storageNotice').hidden&&/cannot be saved right now/.test($('storageNotice').textContent);
  const create=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;let blob=null,name='';
  try{
   URL.createObjectURL=b=>{blob=b;return create.call(URL,b);};HTMLAnchorElement.prototype.click=function(){name=this.download;};
   master.volume=3;c().name='Later';
   // By itself: the window comes, once.
   await autosave(true,true);assert($('dialog').open&&/cannot be saved/.test($('dialogTitle').textContent)&&/broken: settings on the Master\./.test($('content').textContent)&&document.activeElement.textContent==='Save to file','no window by itself: '+$('content').textContent);assert(notice(),'no notice');close();
   await autosave(true,true);assert(!$('dialog').open,'the window comes again by itself');
   // By hand: each time.
   for(let i=0;i<2;i++){await saveProject().then(()=>{throw Error('saved');},error=>assert(/cannot be saved/.test(error.message),error.message));assert($('dialog').open,'no window for Save');close();}
   await writeProjectFile('Broken',null,()=>{throw Error('wrote a file');}).catch(error=>assert(/cannot be saved/.test(error.message),error.message));assert(await good()===before,'the last good copy changed');
   press('Save to file');const kept=JSON.parse(await blob.text());assert(kept.project.master.volume===3&&kept.project.channels[0].name==='Later'&&/needs repair\.json$/.test(name),'file '+name);assert(!$('dialog').open,'the window stays');
   // Undo leads back out.
   master.volume=right;commitEdit('Name');await saveProject();master.volume=3;commitEdit('Volume');await saveProject().catch(()=>{});press('Undo');await until(()=>Project.master.volume===right,'Undo');
   await saveProject();assert(!notice()&&(await library.read('projects',key)).doc.project.channels[0].name==='Later','does not save again');
  }finally{URL.createObjectURL=create;HTMLAnchorElement.prototype.click=click;Project.master.volume=right;close();await autosave(true,true);}
 });
 await test('Phase 26.1 · T10 saving during a take in which nobody has played yet saves the steps',async()=>{
  await song([{type:'tom',steps:[0,6]}],{size:16});commitEdit('Set up');
  const music=()=>JSON.stringify(projectDocument().project.patterns),before=music();
  await take({countIn:false},async()=>{
   assert(notes().length===2,'not converted');await saveProject('Take',true);assert(music()===before,'saved the notes');assert(!checkDirty(),'unsaved right after saving');
   engine.halt();assert(music()===before&&!checkDirty(),'after the take');
   $('play').click();await until(()=>engine.playing,'play');inputOn('k',64,.8,'computer');await nap(40);inputOff('k');
   assert(notes().length===3&&checkDirty()&&JSON.parse(music())[0].notes[c().id].length===3,'a played note is not in the file');
  });
  markClean();
 });
}
