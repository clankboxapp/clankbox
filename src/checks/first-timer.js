// Clankbox 1.0: what someone found who saw it for the first time. A real click on the tempo
// and a real drop are in test/ship.mjs, because a made-up event does neither.
import {calm} from './calm.js';
import {Project,createProject,makeFx,patternById,toDocument} from '../core/project.js';
import {library} from '../storage/library.js';
import {$} from '../ui/dom.js';
import {displayed,dock,showDock,showPane} from '../ui/dock.js';
import {openFirstSong,tellSaved} from '../ui/example-songs.js';
import {commitEdit,travelHistory} from '../ui/history.js';
import {mixView,renderMixer,selectStrip} from '../ui/mixer.js';
import {patternHere,syncEditors} from '../ui/piano-roll.js';
import {arrangement,layoutPlaylist} from '../ui/playlist.js';
import {addChannel,renderRack,routeChannel} from '../ui/rack.js';
import {setMode} from '../ui/transport.js';

export async function firstTimerChecks({test,assert,until,nap,loadDocument}){
 const close=()=>{$('menu').hidden=true;if($('dialog').open)$('dialog').close();};
 const named=(box,text)=>[...box.querySelectorAll('button')].find(b=>b.textContent.trim()===text);
 const choose=text=>named($('menu'),text).click(),apply=()=>$('dialogFoot').firstChild.click();
 const say=text=>{$('content').querySelector('input').value=text;apply();};
 const key=(key,node=document.body)=>node.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
 const load=async(name='Lists',blank=false)=>{await loadDocument(toDocument(createProject(blank),name,[]));close();$('toast').hidden=true;};
 // What stands on the screen: every list with its choice, every word, and the drawings.
 const panes={rack:'graph',arrange:'plCanvas',roll:'pianoCanvas',mixer:null};
 function screen(){
  return Object.entries(panes).filter(([id])=>$(id).getClientRects().length).flatMap(([id,canvas])=>[
   ...[...$(id).querySelectorAll('select')].map((s,i)=>[id+' list '+(s.id||s.title||i),s.value+' of '+[...s.options].map(o=>o.value+'='+o.text).join()]),
   ...[...$(id).querySelectorAll('button,strong,h2,.name')].map((n,i)=>[id+' text '+i,n.textContent+'/'+n.style.cssText+'/'+n.classList.contains('active')]),
   ...(canvas?[[id+' drawing',$(canvas).toDataURL()]]:[])]);
 }
 // An edit has to leave what a complete drawing of the song would give.
 // The clips of the Timeline draw a changed channel later. That is on the list for 1.0.1.
 function settled(what,clips=true){
  const before=screen();renderRack(displayed);layoutPlaylist();syncEditors();if(mixView.visible)renderMixer();const after=screen();
  const wrong=after.filter(([name,value],i)=>(clips||name!=='arrange drawing')&&(before[i]?.[0]!==name||before[i][1]!==value));
  assert(before.length===after.length&&!wrong.length,what+' left an old '+(wrong[0]?.[0]??'screen')+(wrong[0]&&!wrong[0][0].endsWith('drawing')?': '+before.find(b=>b[0]===wrong[0][0])?.[1].slice(0,90)+' and not '+wrong[0][1].slice(0,90):''));
 }
 function patternLists(what){
  const want=Project.patterns.map(p=>p.id+'='+p.name).join();
  for(const [pane,id,chosen] of [['rack','pattern',displayed],['arrange','clipPattern',arrangement.pattern],['roll','rollPattern',patternHere().id]]){
   if(!$(pane).getClientRects().length)continue;
   const list=$(id),has=[...list.options].map(o=>o.value+'='+o.text).join();
   assert(has===want,what+': #'+id+' shows '+has+' and the song has '+want);
   assert(list.value===String(chosen)&&list.selectedIndex>=0&&patternById(chosen),what+': #'+id+' has “'+list.value+'” chosen and not '+chosen);
  }
  settled(what);
 }
 const kept={mode:dock.mode,first:dock.first,second:dock.second,active:dock.active};
 for(const [first,second] of [['rack','arrange'],['arrange','roll'],['rack','roll']])
  await test('Clankbox 1.0 · every list of patterns shows the patterns of the song, '+first+' and '+second,async()=>{
   try{
    for(const mode of ['pat','song'])for(const menu of second==='arrange'?['patterns','clipPatterns']:[first==='arrange'?'clipPatterns':'patterns']){
     await load();showDock({mode:'cols',first,second,active:first});setMode(mode);await nap(60);patternLists('At the start');
     const at=mode+' from #'+menu+' · ',count=Project.patterns.length;let edits=0;
     const edit=async(what,run)=>{$(menu).click();choose(what);run?.();edits++;await nap(20);patternLists(at+what);};
     const shown=()=>patternById(menu==='patterns'?displayed:arrangement.pattern).name;
     await edit('New pattern',()=>say('Fresh'));assert(Project.patterns.length===count+1&&shown()==='Fresh',at+'the new pattern is not shown but '+shown());
     await edit('Clone pattern');assert(shown()==='Fresh copy',at+'the copy is not shown but '+shown());
     await edit('Rename pattern',()=>say('Other'));await edit('Recolor pattern',()=>say('#12ab9f'));
     // Away from it and back, as in the report of the tester.
     const list=$(menu==='patterns'?'pattern':'clipPattern'),id=list.value;
     for(const value of [String(Project.patterns[0].id),id]){list.value=value;list.dispatchEvent(new Event('change',{bubbles:true}));await nap(20);patternLists(at+'choosing');}
     assert(shown()==='Other',at+'it cannot be chosen again');
     await edit('Delete pattern',apply);assert(Project.patterns.length===count+1,at+'Delete');
     for(let i=0;i<edits;i++){travelHistory(false);patternLists(at+'Undo '+(i+1));}
     assert(Project.patterns.length===count,at+'Undo leaves '+Project.patterns.length);
     for(let i=0;i<edits;i++){travelHistory(true);patternLists(at+'Redo '+(i+1));}
     for(const pane of ['rack','arrange','roll']){showPane(pane);await nap(20);patternLists(at+'opening '+pane);}
    }
   }finally{close();showDock(kept);setMode('pat');}
  });
 await test('Clankbox 1.0 · no edit of a channel, a mixer strip or a Timeline track leaves an old list or name on the screen',async()=>{
  try{
   for(const [first,second] of [['rack','mixer'],['rack','arrange'],['rack','roll'],['mixer','arrange']]){
    await load();showDock({mode:'cols',first,second,active:first});await nap(60);
    const at=first+' and '+second+' · ';let edits=0;
    const edit=async(what,run)=>{const was=Project.history.past.length;await run();await calm(20);assert(Project.history.past.length>was,at+what+' changed nothing');edits+=Project.history.past.length-was;settled(at+what,false);};
    const channel=()=>Project.channels[1],menu=text=>{$('row'+channel().id).querySelector('.left').oncontextmenu(new MouseEvent('contextmenu',{clientX:90,clientY:90}));choose(text);};
    if(first==='rack'){
     await edit('Rename channel',()=>{menu('Rename');say('Renamed');});
     await edit('Clone channel',()=>menu('Clone channel'));
     await edit('Route channel',()=>routeChannel(channel(),7));
     await edit('Add channel',()=>{addChannel('tripleOsc');close();});
     await edit('Delete channel',()=>{menu('Delete channel');apply();});
    }
    if(second==='mixer'||first==='mixer'){
     selectStrip(3,true);
     await edit('Add an effect',()=>{Project.mixer.find(s=>s.id===3).slots[0]=makeFx('compressor',1);renderMixer();commitEdit('Add Compressor');});
     await edit('Rename strip',()=>{selectStrip(1,true);named($('mixer'),'Rename').click();say('Drums bus');});
    }
    if(second==='arrange')await edit('Rename track',()=>{$('trackTitles').firstChild.lastChild.click();say('First');});
    for(let i=0;i<edits;i++){travelHistory(false);settled(at+'Undo '+(i+1),false);}
    for(let i=0;i<edits;i++){travelHistory(true);settled(at+'Redo '+(i+1),false);}
   }
  }finally{close();showDock(kept);}
 });
 await test('Clankbox 1.0 · Save to file and Export have pictures of their own',async()=>{
  const all=[...document.querySelectorAll('.topbar button')].filter(b=>b.querySelector('path')&&!b.dataset.history).map(b=>[b.id,b.querySelector('path').getAttribute('d')]);
  assert(all.some(([id])=>id==='exportNow')&&all.some(([id])=>id==='saveFile'),'buttons '+all.map(a=>a[0]));
  for(const [id,picture] of all)for(const [other,same] of all)assert(id===other||picture!==same,id+' looks like '+other);
 });
 await test('Clankbox 1.0 · Delete in the Mixer says what it removed, and Ctrl + Z brings it back',async()=>{
  try{
   await load();showPane('mixer');await nap(40);selectStrip(0,true);
   const strip=Project.master??Project.mixer.find(s=>s.id===0),slots=strip.slots,at=slots.findIndex(Boolean);
   assert(at>=0,'the master has no effect');mixView.slot=at;const id=slots[at].id;$('toast').hidden=true;$('toast').textContent='';
   key('Delete');assert(!strip.slots[at],'nothing was removed');
   assert(!$('toast').hidden&&/^\S.* removed\. Ctrl \+ Z brings it back\.$/.test($('toast').textContent)&&!$('toast').textContent.includes('undefined'),'it said “'+$('toast').textContent+'”');
   travelHistory(false);assert((Project.master??Project.mixer.find(s=>s.id===0)).slots[at]?.id===id,'Undo did not bring it back');
   // An empty slot: nothing happens and nothing is said.
   mixView.slot=slots.findIndex(s=>!s);$('toast').hidden=true;key('Delete');assert($('toast').hidden,'an empty slot said '+$('toast').textContent);
  }finally{showDock(kept);}
 });
 await test('Clankbox 1.0 · the L key says whether Loop is on',async()=>{
  await load();const was=Project.loop;
  for(const on of [!was,was]){key('l');assert(Project.loop===on&&!$('toast').hidden&&$('toast').textContent.startsWith(on?'Loop is on.':'Loop is off.'),'Loop is '+Project.loop+' and it says '+$('toast').textContent);}
 });
 await test('Clankbox 1.0 · someone who comes back is told where the saved songs are',async()=>{
  const stores=['projects','sessions'],before=await Promise.all(stores.map(s=>library.entries(s)));
  const fill=lists=>library.write(stores,s=>stores.forEach((name,i)=>{s(name).clear();for(const [k,v] of lists[i])s(name).put(v,k);}));
  const mine=[['mine',{updated:Date.now(),state:'saved',doc:toDocument(createProject(true),'Mine',[])}]],copy=[['last',mine[0][1]]];
  try{
   await load();
   for(const [what,lists,told] of [['nothing kept',[[],[]],false],['only a recovery copy',[[],copy],false],['a saved song',[mine,[]],true]]){
    await fill(lists);$('toast').hidden=true;await openFirstSong();await tellSaved();assert(!$('toast').hidden===told,what+': it says '+(told?'nothing':$('toast').textContent));
   }
   assert($('toast').textContent.startsWith('Your saved songs are in Open Project.'),$('toast').textContent);
   named($('toast'),'Open Project').click();await until(()=>$('dialog').open&&$('dialog').textContent.includes('Mine'),'the saved song in Open Project');close();
   // What was said before it stays.
   $('toast').textContent='The last session is damaged.';$('toast').hidden=false;await tellSaved();assert($('toast').textContent==='The last session is damaged.','it wrote over a warning');
  }finally{close();$('toast').hidden=true;await fill(before);}
 });
}
