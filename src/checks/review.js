// Phase 23.3: findings of an independent review. Random hits of one channel,
// the warning after a download, clicks on a hanging note, and Convert.
import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project,byId,createProject,newStep,patternClip,pianoNote,toDocument} from '../core/project.js';
import {songScore,timeline} from '../core/clips.js';
import {engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {library} from '../storage/library.js';
import {commitEdit} from '../ui/history.js';
import {addChannel} from '../ui/rack.js';
import {autosave,checkDirty,needsPrompt,projectBusy,saveProject,showNewProject,switchingProject,writeProjectFile} from '../ui/projects.js';
import {storageState} from '../ui/storage.js';
import {setTempo} from '../ui/transport.js';
import * as piano from '../ui/piano-roll.js';
import {scheduleOnly,traceColumns,traced} from './trace.js';
import {playSteady} from './live-capture.js';

export async function reviewChecks({test,assert,nap,log,key,gesture,until,loadDocument}){
 const {roll}=piano,canvas=$('pianoCanvas'),close=()=>{if($('dialog').open)$('dialog').close();};
 const press=(label,root=$('dialog'))=>{
  const b=[...root.querySelectorAll('button')].find(b=>b.textContent.includes(label));
  assert(b,'missing button '+label);b.click();
 };
 const title=()=>$('dialog').open?$('dialogTitle').textContent:'';
 const said=()=>$('toast').hidden?'':$('toast').textContent;
 const at=name=>traceColumns.indexOf(name);
 const blank=async()=>{
  await loadDocument(toDocument(createProject(true),'Review',[]));close();
  Project.playlist.clips=[];Project.mode='pat';Project.loop=false;
 };
 const events=async(scope='pattern')=>(await traced(()=>scope==='pattern'?scheduleOnly(scope):renderAudio(scope,0))).rows;

 // N4 ----------------------------------------------------------------------
 // Sixteen steps at 50% behind a channel at 100%, as the review rendered them.
 // Every case opens the same song, since the choices belong to its IDs.
 let first,second,pattern,song;
 const pair=async()=>{
  await blank();song??=toDocument(Project,'Pair',[]);await loadDocument(song);close();[first,second]=Project.channels;pattern=Project.patterns[0];
  for(let i=0;i<16;i++){
   Object.assign(pattern.tracks[first.id][i],{on:true});Object.assign(pattern.tracks[second.id][i],{on:true,chance:.5});
  }
  engine.sync();engine.invalidateScore();
 };
 const played=(rows,id)=>{
  const hits=new Set(rows.filter(r=>r[at('channel')]===id).map(r=>r[at('position')]));
  return Array.from({length:16},(_,i)=>hits.has(i)?'X':'.').join('');
 };
 await test('Phase 23.3 · N4 no other channel changes the random hits of this one',async()=>{
  await pair();const id=second.id,expected=played(await events(),id),got={};
  const cases={
   muted:()=>first.mute=true,
   'soloed out':()=>second.solo=true,
   'one step off':()=>pattern.tracks[first.id][3].on=false,
   'steps edited':()=>pattern.tracks[first.id].forEach((s,i)=>Object.assign(s,{velocity:i%3?.4:0,pitch:i%5,chance:i%2?.3:1})),
   converted:()=>{for(const [i,s] of pattern.tracks[first.id].entries()){s.on=false;pattern.notes[first.id].push(pianoNote(60,i,1,.8));}},
   'moved in the rack':()=>Project.channels.reverse(),
   'joined by synths':()=>{for(const c of Project.channels.filter(c=>c.type==='synth'||c.type==='tom'))for(const s of pattern.tracks[c.id])s.on=true;},
   deleted:()=>{Project.channels=Project.channels.filter(c=>c!==first);delete pattern.tracks[first.id];delete pattern.notes[first.id];}};
  for(const [name,change] of Object.entries(cases)){
   await pair();change();engine.sync();engine.invalidateScore();got[name]=played(await events(),second.id);
  }
  log('Phase 23.3 random hits',expected);
  assert(/X/.test(expected)&&/\./.test(expected),'no choice in '+expected);
  assert(Object.values(got).every(x=>x===expected),'expected '+expected+', got '+JSON.stringify(got));
 });
 await test('Phase 23.3 · N4 live playback makes the choices of the export, and Play repeats them',async()=>{
  await pair();setTempo(240,false);const expected=played(await events(),second.id),runs=[];
  for(let i=0;i<2;i++){
   const live=async()=>played((await traced(async()=>{engine.halt();engine.position=0;engine.play();await until(()=>!engine.playing,'the end of the pattern');})).rows,second.id);
   // A hit skipped by a stalled computer is a dot. An X where the export has none is a wrong choice.
   const {said}=await playSteady(live,x=>x===expected?'':x,x=>[...x].every((hit,k)=>hit===expected[k]||hit==='.'));if(said)runs.push(said);
  }
  assert(!runs.length,'export '+expected+', live '+runs);
 });
 await test('Phase 23.3 · N4 0, 50 and 100% keep their odds and channels are independent',async()=>{
  await blank();const [a,b,never,always]=Project.channels,p=Project.patterns[0],size=256;
  for(const list of Object.values(p.tracks))while(list.length<size)list.push(newStep());
  p.length=size;
  for(const [c,chance] of [[a,.5],[b,.5],[never,0],[always,1]])for(const s of p.tracks[c.id])Object.assign(s,{on:true,chance});
  Project.playlist.clips=Array.from({length:16},(_,i)=>patternClip(p,0,i*size));
  engine.sync();
  // The real dispatcher with silent instruments. 4096 voices would only add time.
  const hits=new Map(Project.channels.map(c=>[c.id,new Set()])),map=engine.instruments,score=songScore(timeline('song'));let now=0;
  map.get=id=>({trigger(){hits.get(id).add(now);return null;}});engine.scheduling=true;
  try{for(const event of score){now=event.pos;engine.dispatch(event,event.pos,0);}}finally{delete map.get;engine.scheduling=false;}
  const total=16*size,share=c=>hits.get(c.id).size/total;
  assert(hits.get(never.id).size===0&&hits.get(always.id).size===total,'0% played '+hits.get(never.id).size+', 100% played '+hits.get(always.id).size);
  const pairUp=(x,y,shift=0)=>{let n=0;for(let i=0;i<total;i++)n+=(hits.get(x.id).has(i)?1:-1)*(hits.get(y.id).has((i+shift)%total)?1:-1);return n/total;};
  const links=[pairUp(a,b),pairUp(a,b,1),pairUp(b,a,1),pairUp(a,a,1),pairUp(a,a,16),pairUp(a,a,size)];
  log('Phase 23.3 50% over 4096 steps, then links between and within channels',share(a),share(b),...links);
  assert([a,b].every(c=>share(c)>.47&&share(c)<.53),'shares '+share(a)+' '+share(b));
  assert(links.every(x=>Math.abs(x)<.06),'links '+links);
 });

 // N1 ----------------------------------------------------------------------
 const settled=()=>until(()=>!switchingProject&&!projectBusy&&!$('dialog').open,'project switch');
 const clear=()=>library.write(['projects','sessions'],s=>{s('projects').clear();s('sessions').clear();});
 const fresh=async bpm=>{await blank();await clear();await blank();setTempo(bpm);};
 const toBlank=()=>{showNewProject();press('Blank');};
 const lost=()=>writeProjectFile('Asked',null,()=>{});
 const warned=async label=>{
  assert(checkDirty()&&needsPrompt(),label+': closing the tab would not ask');
  toBlank();await calm(60);
  assert(title()==='Unsaved changes'&&/not confirmed/.test($('content').textContent)&&/no recovery copy/i.test($('content').textContent),
   label+': no warning, '+title()+' '+$('content').textContent);
  press('Cancel');close();
 };
 await test('Phase 23.3 · N1 a download without a recovery copy still asks',async()=>{
  await fresh(171);storageState.blocked=true;
  try{await lost();await warned('read-only tab');}finally{storageState.blocked=false;}
  assert(Project.tempo===171,'the song was replaced');
  const db=library.db;library.db=null;
  try{await lost();await warned('no storage');}finally{library.db=db;}
  await fresh(172);library.write=()=>Promise.reject(Error('disk full'));
  try{await lost();await warned('rejected write');}finally{delete library.write;}
  storageState.error='';
  // The write has to finish. Asking for it is not enough.
  await fresh(173);let let_go;library.write=()=>new Promise((_,no)=>let_go=no);
  const asked=lost();await until(()=>let_go,'the recovery write');
  assert(needsPrompt(),'a recovery write in progress counts as stored');
  let_go(Error('stopped'));delete library.write;await asked;assert(needsPrompt(),'a stopped write counts as stored');storageState.error='';
 });
 await test('Phase 23.3 · N1 with a recovery copy there is no prompt until the next edit',async()=>{
  await fresh(174);assert(needsPrompt(),'an edit without a download');
  await lost();assert(checkDirty()&&!needsPrompt(),'asks although a recovery copy exists');
  assert((await library.read('sessions','last'))?.doc.project.tempo===174,'the recovery copy is not there yet');
  // An edit that is not stored asks again, and so does one that only autosave holds.
  setTempo(175);assert(needsPrompt(),'an edit after the download');await autosave(true);assert(needsPrompt(),'autosave alone');
  // The state was stored before the download was asked for.
  await lost();assert(!needsPrompt(),'nags about a stored state');
  toBlank();await settled();assert(Project.tempo===120,'the switch');
  setTempo(176);await saveProject('Kept',true);assert(!needsPrompt(),'a browser save');await blank();await clear();
 });

 // N2 ----------------------------------------------------------------------
 let c,other;
 const x=t=>roll.gutter+t*roll.step-piano.timeScroll.scrollLeft,y=k=>roll.ruler+(127-k+.5)*roll.h-piano.pitchScroll.scrollTop;
 const p=()=>Project.patterns[0];
 // 16 steps cut from 32: one note hangs over the end and others are hidden.
 const hanging=async()=>{
  await blank();for(const type of ['tripleOsc','fmDuo'])addChannel(type);
  close();[c,other]=Project.channels.slice(-2);
  p().notes[c.id]=[pianoNote(60,0,2,.8),pianoNote(64,14,4,.8,.1),pianoNote(72,20,1,.8)];
  p().notes[other.id]=[pianoNote(55,2,2,.8),pianoNote(50,24,1,.8)];
  Object.assign(p().tracks[Project.channels[0].id][4],{on:true});
  engine.sync();piano.openRoll(c);roll.zoom=1;piano.zoomRoll(1);roll.tool='draw';commitEdit('Set up');$('toast').hidden=true;
 };
 const dialog=async set=>{
  const box=canvas.getBoundingClientRect();
  canvas.dispatchEvent(new MouseEvent('dblclick',{clientX:box.left+x(14)+3,clientY:box.top+y(64),bubbles:true}));
  assert($('dialog').open,'the note dialog did not open');
  for(const [name,value] of Object.entries(set))$('content').querySelector('[name='+name+']').value=value;
  const closed=new Promise(done=>$('dialog').addEventListener('close',done,{once:true}));
  $('dialogFoot').firstChild.click();await closed;
 };
 const hang=()=>p().notes[c.id].find(n=>n.length===4||n.start>=13&&n.start<16);
 await test('Phase 23.3 · N2 no edit of a hanging note grows the pattern or changes other hits',async()=>{
  const here=()=>[x(14)+3,y(64)],pick=()=>{roll.selection=new Set([hang().id]);};
  for(const [label,go,free] of [
   ['click',()=>gesture(canvas,here(),here()),[]],
   ['pitch by dragging',()=>gesture(canvas,here(),[x(14)+3,y(66)]),['key']],
   ['pitch in the dialog',()=>dialog({key:67}),['key','sounds']],
   ['velocity',()=>dialog({velocity:.5}),['velocity']],
   ['pan',()=>dialog({pan:-.5}),['pan']],
   ['transpose',()=>{pick();piano.transposeNotes(2);},['key']],
   ['quantize',()=>{pick();piano.quantizeNotes();},[]],
   ['humanize',()=>{pick();$('human').click();},['position','seconds','velocity','duration','sounds']]]){
   await hanging();const before=await events(),notes=JSON.stringify(p().notes[other.id]);
   await go();
   const after=await events(),mine=r=>r[at('channel')]===c.id&&r[at('position')]>13;
   const plain=rows=>JSON.stringify(rows.map(r=>mine(r)?r.filter((_,i)=>!free.includes(traceColumns[i])):r));
   assert(p().length===16,label+' changed the length to '+p().length);
   assert(plain(after)===plain(before),label+' changed the hits '+plain(before)+' to '+plain(after));
   if(label==='humanize')assert(Math.abs(hang().start-14)<=.085+1e-9,'humanize moved the note to '+hang().start);
   assert(hang().length===(label==='quantize'?2:4)&&JSON.stringify(p().notes[other.id])===notes&&p().notes[c.id].length===3,label+' changed the notes');
  }
 });
 await test('Phase 23.3 · N2 reaching further than before still grows the pattern',async()=>{
  for(const [label,go] of [['moved',()=>gesture(canvas,[x(14)+3,y(64)],[x(15)+4,y(64)])],['longer',()=>dialog({length:5})],
   ['past the end',()=>dialog({start:17,length:1})]]){
   await hanging();await go();
   assert(p().length===32,label+' gave '+p().length);
   assert(!p().notes[c.id].some(n=>n.key===72)&&p().notes[other.id].length===1,label+': hidden notes came back');
  }
 });

 // N3 ----------------------------------------------------------------------
 const convert=()=>{$('rollActions').click();press('Convert',$('menu'));};
 const state=()=>JSON.stringify([p().tracks,p().notes]);
 const steps=async(list,type='tripleOsc')=>{
  await blank();addChannel(type);close();c=Project.channels.at(-1);
  for(const i of list)Object.assign(p().tracks[c.id][i],{on:true,velocity:.8});
  engine.sync();piano.openRoll(c);roll.selection.clear();commitEdit('Set up');$('toast').hidden=true;
 };
 const on=()=>p().tracks[c.id].flatMap((s,i)=>s.on?i:[]).join(),starts=()=>p().notes[c.id].map(n=>n.start).join();
 const once=async(before,past,label)=>{
  const after=state();assert(Project.history.past.length===past+1,label+' took '+(Project.history.past.length-past)+' undo steps');
  key('z');await calm(30);assert(state()===before,label+': undo');key('y');await calm(30);assert(state()===after,label+': redo');
 };
 const choices=async(ask,all,label)=>{
  const before=state(),past=Project.history.past.length,later=Project.history.future.length;
  const open=()=>{convert();assert($('dialog').open&&ask.test($('content').textContent),label+' did not ask: '+title()+' '+$('content').textContent+' '+said());};
  for(const leave of [()=>press('Cancel'),close]){
   open();leave();assert(!$('dialog').open&&state()===before&&Project.history.past.length===past&&Project.history.future.length===later&&!said(),label+': Cancel changed something');
  }
  // Since Phase 25 there is no way to convert only some of them. That would mix both.
  open();press('Convert anyway');assert(on()===all[0]&&starts()===all[1],label+': all gave '+on()+' / '+starts());
  await once(before,past,label+' all');
 };
 await test('Phase 23.3 · N3 Convert asks before it cuts a sound at the pattern end',async()=>{
  await steps([2,13,15]);await choices(/2 steps would be cut short at the pattern end\./,['','2,13,15'],'cut');
  await steps([15]);await choices(/1 step would be cut short at the pattern end\./,['','15'],'only one');
  await steps([2,5]);convert();assert(!$('dialog').open&&starts()==='2,5'&&!on(),'asked without a reason');
  await steps([15],'tom');convert();assert(!$('dialog').open&&starts()==='15','asked about a drum');
 });
 await test('Phase 23.3 · N3 Convert asks when layered instruments hold a step differently',async()=>{
  const layer=async list=>{
   await steps([],'tripleOsc');const lead=c;addChannel('synth');close();const soft=Project.channels.at(-1);addChannel('layer');close();
   c=Project.channels.at(-1);c.targets=[lead.id,soft.id];for(const i of list)Object.assign(p().tracks[c.id][i],{on:true});
   engine.sync();piano.openRoll(c);roll.selection.clear();commitEdit('Set up layer');$('toast').hidden=true;
  };
  await layer([2,15]);
  await choices(/2 steps play layered instruments that hold them for different lengths/,['','2,15'],'uneven');
  assert(byId(c.id)===c,'layer');
 });
 await blank();
}
