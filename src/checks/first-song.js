// Phase 28.1: the song a new visitor hears first and the example songs. ship.mjs presses the
// real Start button, in a profile of its own.
import {calm} from './calm.js';
import {Project,createProject,makeChannel,samplerDefaults,toDocument} from '../core/project.js';
import {engine} from '../engine/audio-engine.js';
import {library} from '../storage/library.js';
import {starter} from '../core/starter.js';
import {$} from '../ui/dom.js';
import {examples,firstVisit,openFirstSong} from '../ui/example-songs.js';
import {commitEdit} from '../ui/history.js';
import {checkDirty,loadDocument as open,projectDocument,saveProject,sessionName,showProjects,writeProjectFile} from '../ui/projects.js';
import {setTempo} from '../ui/transport.js';

export async function firstSongChecks({test,assert,until,nap,loadDocument}){
 const close=()=>{if($('dialog').open)$('dialog').close();};
 // The database of the checks. What was in it returns afterwards.
 async function withRecords(records,use){
  const stores=['projects','sessions'],kept=await Promise.all(stores.map(s=>library.entries(s)));
  const fill=lists=>library.write(stores,s=>stores.forEach((name,i)=>{s(name).clear();for(const [key,value] of lists[i])s(name).put(value,key);}));
  try{await fill(stores.map(name=>Object.entries(records[name]??{})));await use();}finally{await fill(kept);}
 }
 const record=name=>({updated:Date.now(),state:'saved',doc:toDocument(createProject(true),name,[])});
 await test('Phase 28.1 · a new visitor starts with Night Stocker in Song mode, from the beginning',async()=>{
  await loadDocument(toDocument(createProject(),'Night Shift',[]));
  await withRecords({},async()=>{
   await openFirstSong();
   assert(sessionName==='Night Stocker'&&$('projectName').textContent==='Night Stocker','the song is '+sessionName);
   assert(Project.mode==='song'&&$('song').classList.contains('on')&&Project.tempo===144&&!Project.playlist.useRegion,'not in Song mode');
   assert(!engine.playing&&$('toast').hidden&&!$('dialog').open&&!checkDirty(),'it plays, talks or counts as unsaved');await calm(60);
   assert($('time').textContent.replaceAll(' ','').startsWith('001:01:01'),'it starts at '+$('time').textContent);
  });
 });
 await test('Phase 28.1 · someone with songs or a recovery copy starts as before',async()=>{
  for(const [name,records,first] of [['nothing',{},true],['a copy of the first song',{sessions:{last:record('Night Stocker')}},true],['a saved song',{projects:{a:record('Mine')}},false],
   ['a recovery copy',{sessions:{last:record('Untitled')}},false],['a damaged record',{sessions:{last:null}},false]])await withRecords(records,async()=>{
   assert(await firstVisit()===first,name+' counts as '+(first?'an old':'a new')+' visitor');
   if(first)return;await loadDocument(toDocument(createProject(),'Night Shift',[]));await openFirstSong();assert(sessionName==='Night Shift',name+' lost the song on screen');
  });
 });
 await test('Phase 28.1 · Open Project lists both example songs and asks before it leaves unsaved work',async()=>{
  try{
   const rows=()=>[...$('dialog').querySelectorAll('.fileRow button')].filter(b=>examples.some(e=>b.title==='Open '+e.name)&&b.closest('.fileRow').parentNode.textContent.startsWith('Example songs'));
   await loadDocument(toDocument(createProject(true),'Untitled',[]));
   for(const [name,mode,tempo] of [['Night Shift','song',122],['Night Stocker','song',144]]){
    setTempo(131);await showProjects(true);assert(rows().length===2,rows().length+' example songs');
    assert($('content').lastChild.textContent.startsWith('Example songs'),'saved songs come after the examples');
    rows().find(b=>b.title==='Open '+name).click();await until(()=>$('dialogTitle').textContent==='Unsaved changes','the question');assert(Project.tempo===131,'opened without asking');
    [...$('dialogFoot').children].find(b=>b.textContent==='Discard').click();await until(()=>sessionName===name&&!$('dialog').open,name);
    assert(Project.mode===mode&&Project.tempo===tempo,name+' opened in '+Project.mode+' at '+Project.tempo);
   }
   // The example itself is not changed by what someone does with it.
   Project.patterns[0].name='Mine';assert(examples[0].song().project.patterns[0].name!=='Mine','the example changed');
  }finally{close();}
 });
}
