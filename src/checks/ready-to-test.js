// Phase 27.7: very high IDs, plugins of a newer build, damaged records in the
// browser's storage, and messages that say what to do.
import {ID_LIMIT} from '../core/limits.js';
import {Project,createProject,makeFx,newId,patternClip,pianoNote,toDocument} from '../core/project.js';
import {readDocument} from '../core/validation.js';
import {library} from '../storage/library.js';
import {$} from '../ui/dom.js';
import {download,setDownload} from '../ui/browser.js';
import {commitEdit} from '../ui/history.js';
import {exportPanel} from '../ui/export.js';
import {putEffect} from '../ui/mixer.js';
import {markClean,projectDocument,projectKey,saveProject,showProjects} from '../ui/projects.js';
import {settings} from '../ui/instrument.js';
import {addChannel} from '../ui/rack.js';
import {close,songMaker} from './wrong-sound.js';

export async function readyToTestChecks({test,assert,loadDocument,until}){
 const button=(label,root=$('dialog'))=>[...root.querySelectorAll('button')].find(b=>b.textContent.trim()===label);
 const clear=()=>library.write(['projects','sessions'],s=>{s('projects').clear();s('sessions').clear();});
 const blank=()=>loadDocument(toDocument(createProject(true),'Blank',[])).then(close);
 await test('Phase 27.7 · U3 a song with the highest ID still takes a new note, channel, clip and effect, and saves',async()=>{
  const top=ID_LIMIT-1,doc=toDocument(createProject(true),'High',[]),p=doc.project,[c]=p.channels,[q]=p.patterns,was=c.id;
  for(const pattern of p.patterns){pattern.tracks[top]=pattern.tracks[was];delete pattern.tracks[was];pattern.notes[top]=pattern.notes[was];delete pattern.notes[was];}
  c.id=top;q.notes[top]=[{...pianoNote(60,0,2),id:top}];p.playlist.clips=[{...patternClip(q,0,0),id:top}];p.mixer[0].slots[0]={...makeFx('eq7'),id:top};
  const ids=()=>[Project.channels[0].id,Project.patterns[0].notes[top][0].id,Project.playlist.clips[0].id,Project.mixer[0].slots[0].id];
  await clear();await loadDocument(doc);close();assert(ids().every(x=>x===top),'opening changed an ID '+ids());
  addChannel('snare');const pattern=Project.patterns[0];
  pattern.notes[top].push(pianoNote(64,4,1));commitEdit('Add note');Project.playlist.clips.push(patternClip(pattern,1,16));commitEdit('Add clip');putEffect(1,1,'eq7');
  const added=[Project.channels.at(-1).id,pattern.notes[top][1].id,Project.playlist.clips[1].id,Project.mixer[0].slots[1].id];
  assert(new Set([top,...added]).size===5&&added.every(x=>x>0&&x<ID_LIMIT),'new IDs '+added);
  document.querySelector('[data-history="Undo"]').click();await until(()=>!Project.mixer[0].slots[1],'Undo');putEffect(1,1,'eq7');
  const saved=projectDocument('High'),key=await saveProject('High');
  await blank();await loadDocument((await library.read('projects',key)).doc,key);close();
  assert(ids().every(x=>x===top)&&JSON.stringify(projectDocument('High').project)===JSON.stringify(saved.project),'the saved song came back different');
  assert(newId()<ID_LIMIT,'the next ID');await clear();
 });
 await test('Phase 27.7 · a plugin of a newer Clankbox names the build that saved the song',async()=>{
  const doc={...toDocument(createProject(true),'Later',[]),savedBy:'31.2.0'};doc.project.channels[0].pluginVersion=99;doc.project.mixer[0].slots[0]={...makeFx('eq7'),pluginVersion:42};
  await loadDocument(doc);const said=$('content').textContent;close();
  assert(/saved by Clankbox 31\.2\.0/.test(said)&&/newer Clankbox/.test(said),said);
  const kept=projectDocument().project;assert(kept.channels[0].pluginVersion===99&&kept.mixer[0].slots[0].pluginVersion===42,'the versions changed');
  // The same where the channel is opened later.
  settings(Project.channels[0]);const later=$('content').textContent;close();assert(/Clankbox 31\.2\.0/.test(later),later);
  await blank();
 });
 await test('Phase 27.7 · U6 a damaged saved song or recovery copy does not hide the others',async()=>{
  await clear();const doc=name=>toDocument(createProject(true),name,[]),files=[],before=download;
  await library.write(['projects','sessions'],s=>{
   s('projects').put({key:'good',updated:5,size:10,doc:doc('Good song')},'good');
   s('projects').put({key:'bad',updated:9,doc:{name:'Bad song',project:null}},'bad');s('projects').put(null,'worse');
   s('projects').put({key:'half',updated:8,doc:{...doc('Half a song'),project:{tempo:120}}},'half');
   s('sessions').put({id:'x1',updated:7,doc:{name:'Bad copy'}},'x1');s('sessions').put({id:'x2',updated:6,state:'unsaved',doc:doc('Good copy')},'x2');
   s('sessions').put({updated:9,id:'x3'},'last');
  });
  setDownload((blob,name)=>files.push([blob,name]));
  try{
   for(const openOnly of [true,false]){
    await showProjects(openOnly);const text=$('content').textContent;
    for(const name of ['Good song','Bad song','Good copy','Bad copy'])assert(text.includes(name),(openOnly?'Open Project':'Projects')+' does not name '+name+': '+text);
    const raw=[...$('content').querySelectorAll('button')].filter(b=>b.textContent==='Save raw data');assert(raw.length===4,raw.length+' offers in '+text);
    if(openOnly){raw[0].click();await until(()=>files.length,'the file');assert(JSON.parse(await files[0][0].text()).doc.name==='Bad song'&&/Bad song/.test(files[0][1]),files[0][1]);}
    close();
   }
   // One that fails only when it opens stays, and offers the same.
   await showProjects(true);const row=[...$('content').querySelectorAll('.fileRow')].find(r=>r.textContent.includes('Half a song'));button('Open',row).click();
   await until(()=>button('Save raw data',[...$('content').querySelectorAll('.fileRow')].find(r=>r.textContent.includes('Half a song'))),'the offer after a failed Open');close();
   const [songs,copies]=await Promise.all([library.read('projects'),library.read('sessions')]);assert(songs.length===4&&copies.length===3,'left '+songs.length+' and '+copies.length);
   // What asks which songs use a sound goes on too.
   assert(Array.isArray(await library.usedBy('factory:1:mist')),'usedBy');
  }finally{setDownload(before);await clear();}
 });
 await test('Phase 27.7 · U7 export starts on Full song when the Timeline has clips, and shows how long the range is',async()=>{
  await songMaker(loadDocument)([{type:'kick',steps:[0]}],{size:16});
  const range=()=>$('content').querySelector('select'),length=()=>$('exportLength').textContent;
  exportPanel();assert(range().value==='pattern'&&length()==='0 min 2 s','no clips: '+range().value+' '+length());close();
  Project.tempo=60;Project.playlist.clips=Array.from({length:20},(_,i)=>patternClip(Project.patterns[0],0,i*16));
  for(const mode of ['pat','song']){
   Project.mode=mode;exportPanel();assert(range().value==='song'&&length()==='1 min 20 s',mode+': '+range().value+' '+length());
   range().value='pattern';range().dispatchEvent(new Event('change'));assert(length()==='0 min 4 s','the pattern: '+length());
   const [a,b]=[range(),$('exportLength')].map(x=>x.getBoundingClientRect());assert(b.width>0&&Math.abs((a.top+a.bottom)-(b.top+b.bottom))<12,'the length is not beside the range');close();
  }
  await blank();
 });
 await test('Phase 27.7 · U9 storage that is gone and a file nested too deeply are said in plain words',async()=>{
  await blank();const db=library.db;let said='';
  try{
   library.db={transaction(){throw new DOMException('The database connection is closing.','InvalidStateError');}};
   $('toast').textContent='';$('saveNow').click();await until(()=>said=$('toast').textContent,'a message');
   assert(/Save to file/.test(said)&&!/connection|database/i.test(said),said);
   assert(button('Save to file',$('toast')),'no button in '+said);
  }finally{library.db=db;}
  // Clearing the site's data closes the database under an open page.
  try{db.onclose?.(new Event('close'));const bar=$('storageNotice');assert(!library.db&&!bar.hidden&&/Save to file/.test(bar.textContent),'the bar says '+bar.textContent);}
  finally{library.db=db;library.warning='';}
  try{readDocument('{"format":"Clankbox","version":9,"x":'+'['.repeat(200000)+']'.repeat(200000)+'}');said='';}catch(e){said=e.message;}
  assert(said&&!/structuredClone|stack|recursion|clone/i.test(said),'a deep file says '+said);markClean();
 });
}
