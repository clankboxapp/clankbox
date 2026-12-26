// Phase 25: a channel uses steps or notes in each pattern. The rack row, the
// gate in front of every command that adds either, both conversions, recording,
// and three small fixes.
import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project,createProject,newStep,patternClip,performanceSettings,pianoNote,toDocument} from '../core/project.js';
import {channelEvents,channelState,notesOnly} from '../core/steps-or-notes.js';
import {channelTarget} from '../core/automation.js';
import {drawFor} from '../core/math.js';
import {scoreEvents,timeline} from '../core/clips.js';
import {engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {library} from '../storage/library.js';
import {starter} from '../core/starter.js';
import {installSample} from '../ui/browser.js';
import {automationEditor,createAutomation} from '../ui/automation.js';
import {commitEdit,travelHistory} from '../ui/history.js';
import {addChannel,renderRack,selectChannel} from '../ui/rack.js';
import {graphVisible,showPane} from '../ui/dock.js';
import {inputOff,inputOn} from '../ui/live.js';
import {addPads,closePads} from '../ui/pads.js';
import {showProjects,projectDocument,saveProject} from '../ui/projects.js';
import {convertNotes,convertSteps} from '../ui/steps-or-notes.js';
import {setTempo} from '../ui/transport.js';
import * as piano from '../ui/piano-roll.js';
import {scheduleOnly,traceColumns,traced} from './trace.js';
import {fullRun} from './groups.js';

export async function stepsOrNotesChecks({test,assert,nap,log,key,gesture,until,loadDocument}){
 // The rules are the same code in every browser. Chrome runs them in full, but
 // not in the run that ends a phase, which leaves out the speed measurements.
 const full=!navigator.userAgent.includes('Firefox')&&fullRun(),{roll}=piano,canvas=$('pianoCanvas'),close=()=>{if($('dialog').open)$('dialog').close();};
 const find=(label,root)=>[...root.querySelectorAll('button')].find(b=>b.textContent.includes(label));
 const press=(label,root=$('dialog'))=>{const b=find(label,root);assert(b,'missing button '+label);b.click();};
 const menu=label=>{$('rollActions').click();press(label,$('menu'));};
 const text=()=>$('dialog').open?$('content').textContent:'',said=()=>$('toast').hidden?'':$('toast').firstChild.textContent;
 const hush=()=>{$('toast').hidden=true;$('toast').textContent='';};
 const music=()=>JSON.stringify([Project.patterns,Project.channels.map(c=>c.id)]);
 const p=()=>Project.patterns[0],state=(ch=c)=>channelState(p(),ch.id);
 const row=(ch=c)=>$('row'+ch.id),box=(ch=c)=>row(ch).querySelector('.noteBox'),group=(ch=c)=>$('track'+ch.id);
 const steps=()=>p().tracks[c.id].flatMap((s,i)=>s.on?[i]:[]).join(),starts=()=>p().notes[c.id].map(n=>n.key+'@'+n.start).join();
 let c;
 const blank=async()=>{
  close();await loadDocument(toDocument(createProject(true),'Either',[]));close();
  Project.playlist.clips=[];Project.mode='pat';Project.loop=false;
 };
 const add=async type=>{
  if(type==='pads'){await addPads();closePads();}
  else if(type==='gate'||type==='sampler'){
   await installSample(starter.get('factory:1:veil'));
   Object.assign(Project.channels.at(-1),type==='gate'?{mode:'gate',gateSteps:3,release:.05}:{});
  }else addChannel(type);
  close();return Project.channels.at(-1);
 };
 // One new channel with these steps and notes, shown in the piano roll.
 const start=async(type,on=[],notes=[],{open=true,clips=[]}={})=>{
  await blank();c=type==='kick'?Project.channels[0]:await add(type);
  for(const s of on)Object.assign(p().tracks[c.id][s.i??s],{on:true,velocity:.8},typeof s==='object'?s.v:{});
  p().notes[c.id]=notes.map(n=>pianoNote(...n));
  Project.playlist.clips=clips.map(v=>({...patternClip(p(),0,0),...v}));
  engine.sync();engine.invalidateScore();renderRack();selectChannel(c);
  if(open){piano.openRoll(c);roll.zoom=1;piano.zoomRoll(1);roll.tool='draw';roll.lastLength=1;$('noteSnap').value='1';$('chord').value=$('chord').options[0].value;}
  roll.selection.clear();commitEdit('Set up');hush();
 };
 const snap=$('noteSnap').value;
 const x=t=>roll.gutter+t*roll.step-piano.timeScroll.scrollLeft,y=k=>roll.ruler+(127-k+.5)*roll.h-piano.pitchScroll.scrollTop;
 const stroke=(t,k,t2=t,k2=k,opts)=>gesture(canvas,[x(t),y(k)],[x(t2),y(k2)],opts);
 const draw=(t,k)=>stroke(t+.1,k);
 // Runs an edit that must be one undo step, and checks undo and redo.
 const once=async(label,go)=>{
  const before=music(),n=Project.history.past.length;await go();
  assert(Project.history.past.length===n+1,label+' took '+(Project.history.past.length-n)+' undo steps');
  const after=music();travelHistory(false);await nap(0);assert(music()===before,label+': undo');
  travelHistory(true);await nap(0);assert(music()===after,label+': redo');
 };
 // An edit that must ask. Cancel and Escape change nothing, not even the history.
 const asks=async(label,reason,go,then)=>{
  const before=JSON.stringify(projectDocument()),{past,future}=Project.history,marks=[past.length,future.length].join();
  for(const leave of [()=>press('Cancel'),close]){
   hush();go();assert($('dialog').open&&reason.test(text()),label+' did not ask: '+text()+said());leave();await nap(0);
   assert(JSON.stringify(projectDocument())===before&&[past.length,future.length].join()===marks&&!said(),label+': Cancel changed something');
  }
  await once(label,async()=>{go();press('Convert anyway');await nap(0);then();});
 };

 // 1 and 2: the row --------------------------------------------------------
 await test('Phase 25 · the rack row shows buttons, a note box, or both',async()=>{
  await start('tripleOsc',[],[],{open:false});showPane('rack');c.name='Glass Pluck';renderRack();
  const named=row().querySelector('.channel').clientHeight;
  const height=()=>row().getBoundingClientRect().height,plain=height(),cell=group().children[0].getBoundingClientRect().height;
  assert(group().children.length===16&&!box(),'empty row');
  p().notes[c.id].push(pianoNote(60,0,2),pianoNote(72,4,4));piano.notesChanged();
  assert(!group()&&box()&&plain===29&&height()===60,'a row with notes');
  assert(Math.abs(box().getBoundingClientRect().height-54)<1,'box height '+box().getBoundingClientRect().height+' against '+cell);
  assert(box().getAttribute('aria-label')==='Glass Pluck, 2 notes. Open the Piano Roll','name '+box().getAttribute('aria-label'));
  // One note at a time: both bars are 7 px tall, the highest 3 px from the top and the lowest 3 px from the bottom.
  const lit=(cv,color)=>{
   const g=cv.getContext('2d'),dpr=cv.width/cv.clientWidth,out=[];
   for(let py=0;py<cv.height;py++)for(let px=0;px<cv.width;px++){
    const [r,gr,b,a]=g.getImageData(px,py,1,1).data;if(a>250&&r+gr+b>(color?750:380))out.push([px/dpr,py/dpr]);
   }
   return out;
  };
  const cv=box().querySelector('canvas'),marks=lit(cv),rows=[...new Set(marks.map(m=>Math.round(m[1])))].sort((a,b)=>a-b),h=cv.clientHeight;
  assert(rows[0]>=3&&rows[0]<=6&&rows.at(-1)<=h-3&&rows.at(-1)>=h-7&&rows.length<=20&&!rows.some(y=>y>15&&y<h-15),'bars at '+rows+' of '+h);
  const half=marks.filter(m=>m[1]<h/2).map(m=>m[0]),at=i=>$('marks').children[i].getBoundingClientRect().left;
  assert(Math.abs(Math.min(...half)-at(4)+at(0))<1.5,'the high note starts at '+Math.min(...half)+' px, step 5 at '+(at(4)-at(0)));
  // Both.
  Object.assign(p().tracks[c.id][3],{on:true});piano.notesChanged();
  assert(group()&&!box()&&row().querySelector('.notePreview')&&row().querySelector('.bothTag'),'a row with both');
  const step=group().children[3].getBoundingClientRect(),view=row().querySelector('.notePreview').getBoundingClientRect();
  assert(Math.abs(step.height-cell)<1&&Math.abs(view.height-54)<.6&&Math.abs(view.top-step.bottom-3)<1,'sizes '+[step.height,view.height,view.top-step.bottom]);
  assert(row().querySelector('.channel').clientHeight>=named-1,'the name shrank');
  assert(view.bottom<=row().getBoundingClientRect().bottom,'the preview leaves the row');
  row().querySelector('.bothTag').click();const list=$('menu').textContent;$('menu').hidden=true;
  assert(/Convert steps to notes.*Convert notes to steps.*Both play/.test(list),'menu '+list);
  // Playing: the line moves with the grid, and a sounding note is a little darker.
  p().tracks[c.id][3].on=false;p().notes[c.id]=[pianoNote(60,0,16)];piano.notesChanged();Project.loop=true;
  const now=()=>box().querySelector('canvas'),head=()=>box().querySelector('.noteHead');
  const middle=()=>{const c=now();return c.getContext('2d').getImageData(c.width>>1,c.height>>1,1,1).data.slice(0,3).reduce((a,b)=>a+b);},calm=middle();
  assert(head().hidden&&calm>300,'a line while stopped');
  engine.play();await until(()=>!head().hidden&&middle()<.9*calm,'a darker note');assert(!lit(now(),true).length,'a white note');
  // Counted in drawn frames, not in time: a busy browser may draw none for 120 ms. The audio clock runs on, so three frames must move the line.
  const first=head().getBoundingClientRect().left,clock=engine.ctx.currentTime;let frames=0;
  const count=()=>{if(++frames<3)requestAnimationFrame(count);};requestAnimationFrame(count);
  await until(()=>frames>=3&&engine.ctx.currentTime-clock>.05,'three frames');assert(head().getBoundingClientRect().left!==first,'the line stands still');
  engine.halt();await until(()=>head().hidden&&middle()===calm,'the end of playback');
 });
 await test('Phase 25 · the note box opens the piano roll, and the last note brings the buttons back',async()=>{
  await start('tripleOsc',[],[[60,2,1]],{open:false});const other=Project.channels[0];
  showPane('rack');selectChannel(other);assert(box().tabIndex===0&&box().tagName==='BUTTON','keyboard');
  box().click();assert(roll.visible&&piano.patternHere()===p()&&row().classList.contains('selected'),'the box did not open the roll');
  piano.selectAllNotes();const n=Project.history.past.length;piano.deleteNotes();
  assert(group()?.children.length===16&&!box()&&Project.history.past.length===n+1,'no buttons after the last note');
  travelHistory(false);assert(box()&&!group(),'undo');travelHistory(true);assert(group()&&!box(),'redo');travelHistory(false);
  // Every tool that adds steps leaves a notes row alone and says why.
  const refuses=(label,go)=>{const before=music(),n=Project.history.past.length;hush();go();assert(music()===before&&Project.history.past.length===n&&said().includes('uses notes here'),label+' said '+said());};
  for(const tool of ['Fill every 4','Randomize'])refuses(tool,()=>{$('tools').click();press(tool,$('menu'));});
  // The step graph says so too, and does nothing.
  if(!graphVisible)$('graphBtn').click();
  const before=music();gesture($('graph'),[$('graph').clientWidth/2,20],[$('graph').clientWidth/2,50]);assert(music()===before,'the graph edited a hidden step');
 });
 await test('Phase 25 · Drum pads show the box when empty, and keep steps they already have',async()=>{
  await start('pads',[],[],{open:false});showPane('rack');
  assert(box()&&!group()&&/, 0 notes\./.test(box().title),'empty pads '+box()?.title);
  Object.assign(p().tracks[c.id][2],{on:true});renderRack();assert(group()&&!box(),'pads with a step');
  group().children[6].click();assert(steps()==='2,6','a second step');
  group().children[2].click();group().children[6].click();assert(box(),'no box after the last step');
 });
 await test('Phase 25 · a long pattern scrolls the note box with the grid',async()=>{
  await start('tripleOsc',[],[[60,0,1],[64,250,2]],{open:false});showPane('rack');
  for(const t of Object.values(p().tracks))while(t.length<256)t.push(newStep());p().length=256;renderRack();
  const scroller=$('rackScroller'),mark=$('marks').children[200],place=()=>box().getBoundingClientRect().left-mark.getBoundingClientRect().left,before=place();
  assert(scroller.scrollWidth>scroller.clientWidth*2,'nothing to scroll');
  scroller.scrollLeft=900;await calm(20);assert(Math.abs(place()-before)<.1,'the box does not follow');
  const last=group(Project.channels[0]).children[255].getBoundingClientRect();
  assert(Math.abs(box().getBoundingClientRect().right-last.right)<8,'ends '+box().getBoundingClientRect().right+' '+last.right);scroller.scrollLeft=0;
 });

 // 3: the gate -------------------------------------------------------------
 await test('Phase 25 · a note added to clean steps converts them in one undo step',async()=>{
  const ways=[['draw',()=>draw(9,64),'64@9'],['paint',()=>{roll.tool='paint';stroke(8.1,64,10.5,64);},'64@8,64@9,64@10'],
   ['chord',()=>{$('chord').selectedIndex=1;draw(9,60);},null],
   ['paste',()=>{roll.clipboard=[pianoNote(62,0,1)];roll.caret=9;key('v');},'62@9']];
  for(const [label,go,want] of ways){
   await start('tom',[0,4,8,12].slice(0,label==='paint'?2:4));const count=steps().split(',').length;
   await once(label,go);
   assert(state()==='notes'&&said()===count+' steps became notes.',label+' said '+said()+' and left '+state());
   const all=starts().split(',');assert(all.length===count+(want?want.split(',').length:p().notes[c.id].length-count)&&(!want||starts().endsWith(want)),label+' gave '+starts());
  }
  await start('tom',[3]);draw(9,64);assert(said()==='1 step became a note.','one step said '+said());
  // Held instruments convert too when nothing cuts them.
  await start('tripleOsc',[0,4]);await once('held',()=>draw(9,64));
  assert(Math.abs(p().notes[c.id][0].length-.48/engine.stepSeconds)<1e-9,'length '+p().notes[c.id][0].length);
  // Repeat, duplicates and the starter beat need notes or an empty channel.
  await start('pads',[]);assert(state()==='empty','pads');
  $('toast').hidden=true;
 });
 const early=[{type:'pattern',length:6}];
 await test('Phase 25 · each reason asks first, Cancel changes nothing, Convert anyway does it',async()=>{
  const added=n=>()=>assert(state()==='notes'&&p().notes[c.id].length===n&&starts().endsWith('64@9'),'result '+steps()+' / '+starts());
  const drawing=()=>draw(9,64);
  await start('tom',[{i:1,v:{chance:.4}},4]);await asks('probability',/1 step plays only sometimes \(probability below 100%\)/,drawing,added(3));
  await start('tom',[{i:1,v:{pitch:2.5}},4]);await asks('pitch',/1 step has a pitch between two keys/,drawing,added(3));
  await start('tripleOsc',[4,15]);await asks('pattern end',/1 step would be cut short at the pattern end/,drawing,added(3));
  assert(p().notes[c.id].find(n=>n.start===15).length===1,'the cut note');
  await start('tripleOsc',[4,8],[],{clips:early});await asks('clip',/1 step would sound different in the Timeline/,drawing,added(3));
  await blank();const lead=await add('tripleOsc'),soft=await add('synth');c=await add('layer');c.targets=[lead.id,soft.id];
  Object.assign(p().tracks[c.id][2],{on:true});engine.sync();piano.openRoll(c);roll.tool='draw';commitEdit('Set up');
  await asks('layers',/1 step plays layered instruments that hold it for different lengths/,drawing,added(2));
  // A place taken by a note is only possible in a song that mixes both. There Convert asks.
  await start('tom',[2,5],[[60,2,1]]);await asks('same place',/1 step has a note in the same place/,()=>menu('Convert steps'),()=>assert(state()==='notes'&&p().notes[c.id].length===3,'stacked '+starts()));
  // Paste asks as well, and pastes after the answer.
  await start('tripleOsc',[15]);roll.clipboard=[pianoNote(64,0,1)];roll.caret=9;
  await asks('paste',/cut short/,()=>{roll.caret=9;key('v');},added(2));
 });
 await test('Phase 25 · an old song that mixes both takes notes without a question and saves unchanged',async()=>{
  await start('tripleOsc',[{i:1,v:{chance:.4}},15],[[60,1,1]]);const doc=projectDocument(),text0=JSON.stringify(doc.project);
  await loadDocument(structuredClone(doc));close();hush();c=Project.channels.at(-1);
  for(const pane of ['rack','roll','arrange','mixer'])showPane(pane);piano.openRoll(c);renderRack();
  assert(JSON.stringify(projectDocument().project)===text0,'opening changed the song');
  await once('draw',()=>draw(9,64));assert(state()==='both'&&steps()==='1,15'&&!text()&&!said(),'asked or converted '+text()+said());
  await once('step',()=>group().children[4].click());assert(steps()==='1,4,15'&&state()==='both','a step in a mix');
 });
 await test('Phase 25 · hidden notes never return among new steps',async()=>{
  await start('tom',[],[[60,20,1]],{open:false});showPane('rack');assert(state()==='empty'&&group(),'hidden notes count');
  await once('step',()=>group().children[4].click());assert(!p().notes[c.id].length&&/1 hidden note was removed/.test(said()),'said '+said());
 });

 // 4: back to steps --------------------------------------------------------
 await test('Phase 25 · Convert notes to steps names what does not fit and changes nothing',async()=>{
  for(const [label,notes,words] of [['grid',[[60,1.5,1],[60,4,1]],/1 note does not start on a step/],['shared',[[60,2,1],[64,2,1]],/1 note shares its step/],
   ['key',[[35,1,1],[85,2,1]],/2 notes are outside C3 to C7/],['pan',[[60,1,1,.8,.3]],/1 note is panned/]]){
   await start('tom',[],notes);const before=music(),n=Project.history.past.length;menu('Convert notes');
   assert(music()===before&&Project.history.past.length===n&&!$('dialog').open&&words.test(said())&&/Nothing was changed/.test(said()),label+' said '+said());
  }
  await start('tom',[0,{i:3,v:{pitch:-24,velocity:.31}},{i:15,v:{pitch:24}}]);const before=JSON.stringify(p().tracks[c.id]);
  await once('there',()=>menu('Convert steps'));await once('back',()=>menu('Convert notes'));
  assert(!$('dialog').open&&JSON.stringify(p().tracks[c.id])===before&&!p().notes[c.id].length,'not lossless');
  await start('tripleOsc',[],[[60,0,1],[60,3,1],[62,6,2],[64,8,8],[65,12,4]].map(n=>[...n,.8]));
  await asks('lengths',/3 notes will sound longer, 2 shorter\./,()=>menu('Convert notes'),()=>assert(state()==='steps'&&steps()==='0,3,6,8,12','steps '+steps()));
  travelHistory(false);assert(starts()==='60@0,60@3,62@6,64@8,65@12','undo '+starts());
  await start('pads',[],[[60,0,1]]);const kept=music();menu('Convert notes');assert(music()===kept&&/Drum pads/.test(said()),'pads said '+said());
 });

 // Acceptance 4 -------------------------------------------------------------
 const measure=audio=>{
  const l=audio.getChannelData(0),r=audio.getChannelData(1);let peak=0,sum=0,on=0;
  for(let i=0;i<l.length;i++){peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]));sum+=l[i]**2+r[i]**2;}
  while(on<l.length&&Math.max(Math.abs(l[on]),Math.abs(r[on]))<=peak*1e-3)on++;
  return {peak,on,db:10*Math.log10(Math.max(1e-30,sum/2/l.length))};
 };
 await test('Phase 25 · converted steps render the same for six kinds of channel',async()=>{
  let worst=[0,0];
  for(const type of ['kick','gate','tripleOsc','hexa','layer','pads']){
   await start(type==='layer'?'tripleOsc':type);
   if(type==='layer'){const a=c,b=await add('hexa');c=await add('layer');c.targets=[a.id,b.id];engine.sync();piano.openRoll(c);}
   if(type==='pads'){const pad=c.kit.pads.find(x=>x.key===62);pad.layers=[{...c.kit.pads.find(x=>x.layers.length).layers[0]}];engine.sync();}
   // Half a pattern is enough: the longest step holds for 0.48 s.
   for(const t of Object.values(p().tracks))t.length=8;p().length=8;
   for(const [bpm,swing] of full?[[90,0],[90,.5],[140,0],[140,.5]]:[[90,0],[140,.5]]){
    setTempo(bpm,false);Project.swing=swing;p().notes[c.id]=[];
    const i=swing?3:2;p().tracks[c.id].forEach((s,j)=>Object.assign(s,newStep(),j===i?{on:true,velocity:.7,pitch:2}:{}));
    engine.invalidateScore();piano.notesChanged();const a=measure(await renderAudio('pattern',.5));
    convertSteps(c,p());assert(!$('dialog').open&&starts()==='62@'+i,type+' '+text()+starts());
    const b=measure(await renderAudio('pattern',.5)),where=[type,bpm,swing].join(' ');
    assert(a.peak>.005,'silent '+where);worst=[Math.max(worst[0],Math.abs(a.db-b.db)),Math.max(worst[1],Math.abs(a.on-b.on))];
    assert(Math.abs(a.db-b.db)<.1&&a.on===b.on,where+' '+JSON.stringify([a,b]));
   }
  }
  log('Phase 25 converted steps, largest difference: dB RMS, onset frames',...worst);
 });

 // Acceptance 5 -------------------------------------------------------------
 const recording=async(countIn,go)=>{
  const {countIn:was,quantize}=performanceSettings;Object.assign(performanceSettings,{countIn,quantize:true});
  try{await go();}finally{Object.assign(performanceSettings,{countIn:was,quantize});if(Project.record)$('record').click();engine.halt();Project.loop=false;close();}
 };
 const play=async(k,ms=50)=>{inputOn('t'+k,k,.8,'computer');await nap(ms);inputOff('t'+k);};
 await test('Phase 25 · recording over steps converts before the first bar, and one undo restores all',async()=>{
  for(const countIn of [false,true])await recording(countIn,async()=>{
   await start('tom',[0,6]);setTempo(200,false);commitEdit('Tempo');Project.loop=true;
   const before=music(),n=Project.history.past.length,label=countIn?'count-in':'no count-in';
   $('record').click();$('play').click();await until(()=>engine.playing,'play');
   assert(state()==='notes'&&said()==='2 steps became notes.',label+' said '+said());
   if(countIn)await until(()=>engine.ctx.currentTime>engine.countEnd+.02,'the first bar');
   await play(64);await until(()=>engine.at(engine.ctx.currentTime)>16.5,'the loop',6000);await play(67);await play(69);
   engine.halt();const keys=p().notes[c.id].map(q=>q.key).sort().join();
   assert(keys==='60,60,64,67,69'&&state()==='notes',label+' lost a note: '+keys);
   assert(Project.history.past.length===n+1,label+' made '+(Project.history.past.length-n)+' undo steps');
   const after=music();travelHistory(false);assert(music()===before,label+': undo');travelHistory(true);assert(music()===after,label+': redo');
   $('record').click();
  });
 });
 await test('Phase 25 · recording asks before it starts, Cancel does not play, and an empty take gives the steps back',async()=>{
  await recording(false,async()=>{
   await start('tom',[{i:2,v:{chance:.5}}]);const before=music(),n=Project.history.past.length;$('record').click();
   $('play').click();await until(()=>$('dialog').open,'the question');assert(/Recording writes notes.*probability/.test(text())&&!engine.playing,'text '+text());
   press('Cancel');await calm(30);assert(!engine.playing&&music()===before,'Cancel');
   $('play').click();await until(()=>$('dialog').open,'the question');press('Convert anyway');await until(()=>engine.playing,'play');
   assert(state()==='notes','not converted');engine.halt();assert(music()===before&&Project.history.past.length===n&&/steps are back/.test(said()),'an empty take said '+said());
  });
 });
 await test('Phase 25 · switching to a channel that cannot convert keeps every note and says so',async()=>{
  await recording(false,async()=>{
   await start('tom',[0]);const first=c,other=Project.channels[0];Object.assign(p().tracks[other.id][3],{on:true,chance:.5});engine.invalidateScore();commitEdit('Chance');
   Project.loop=true;const before=music(),n=Project.history.past.length;$('record').click();$('play').click();await until(()=>engine.playing,'play');
   await play(64);selectChannel(other);await play(65);await play(66);hush();engine.halt();
   assert(state(first)==='notes'&&p().notes[first.id].length===2,'first channel');
   assert(state(other)==='both'&&p().notes[other.id].map(q=>q.key).join()==='65,66'&&said().includes(other.name),'second channel, said '+said());
   assert(Project.history.past.length===n+1,'undo steps '+(Project.history.past.length-n));travelHistory(false);assert(music()===before,'undo');
  });
 });
 await test('Phase 25 · a recorded channel button writes a step or a note, whichever the channel uses',async()=>{
  await recording(false,async()=>{
   for(const [type,notes,want] of [['tom',[],'steps'],['tom',[[72,8,1]],'notes'],['pads',[],'notes']]){
    await start(type,[],notes);Project.loop=true;engine.play();Project.record=true;await nap(60);
    row().querySelector('.channel button').click();engine.halt();Project.record=false;
    const count=want==='steps'?steps().split(',').length:p().notes[c.id].length;
    assert(state()===want&&count===notes.length+1,type+' became '+state()+' with '+count);
   }
  });
 });

 // Acceptance 2 -------------------------------------------------------------
 await test('Phase 25 · seeded random edits never mix a channel, repeat an event or break undo',async()=>{
  await start('tripleOsc');setTempo(240,false);
  // One drum is enough. The other rows only cost time.
  for(const ch of Project.channels.splice(1,Project.channels.length-2))for(const q of Project.patterns){delete q.tracks[ch.id];delete q.notes[ch.id];}
  for(const type of ['pads','gate','hexa'])await add(type);
  const mixed=await add('tom');p().tracks[mixed.id][2].on=true;p().notes[mixed.id].push(pianoNote(64,3,1));
  engine.sync();engine.invalidateScore();renderRack();commitEdit('Set up');
  const was=new Set(),mark=(q,ch)=>q.id+'/'+ch.id,counts={},seeds=fullRun()?25:15;let turn=0,asked=0,hits=0;
  const spot=()=>{for(const q of Project.patterns)for(const ch of Project.channels)if(channelState(q,ch.id)==='both')was.add(mark(q,ch));};spot();
  const rnd=()=>drawFor(25,turn++),pick=list=>list[Math.floor(rnd()*list.length)];
  const here=()=>piano.patternHere();
  const edits={
   'step click':()=>{const cells=[...$('rows').querySelectorAll('.step')];if(cells.length)pick(cells.slice(0,400)).click();},
   'step drag':()=>{const g=pick([...$('rows').querySelectorAll('.steps')]),a=g&&pick([...g.children]);if(a){const dx=a.getBoundingClientRect().left-g.getBoundingClientRect().left;gesture(a,[dx+4,4],[dx+pick([-60,70,150]),4],{},g);}},
   'draw':()=>{roll.tool='draw';draw(pick([0,1,2.5,4,7,9,11.25,13]),pick([55,60,62,64,67]));},
   'paint':()=>{roll.tool='paint';const t=pick([0,2,5,9]);stroke(t+.1,60,t+pick([1,3,5]),pick([60,62]));},
   'erase':()=>{roll.tool='erase';stroke(pick([0,3,6]),60,pick([9,14]),pick([60,64]));},
   'move':()=>{const n=pick(here().notes[c.id]);if(n){roll.tool='draw';stroke(n.start+.2,n.key,n.start+pick([.2,1.2,2.2]),n.key+pick([0,1,2]));}},
   'delete':()=>{piano.selectAllNotes();piano.deleteNotes();},
   'copy and paste':()=>{piano.selectAllNotes();piano.copyNotes();roll.caret=pick([0,4,8]);if(roll.clipboard.length<20&&here().length<64)piano.pasteNotes();},
   'repeat':()=>{piano.selectAllNotes();if(roll.selection.size<12&&here().length<64)piano.repeatNotes();},
   'fill':()=>{$('tools').click();press(pick(['Fill every 2','Fill every 8','Randomize','Clear']),$('menu'));},
   'steps to notes':()=>convertSteps(c,here()),'notes to steps':()=>convertNotes(c,here()),
   'graph':()=>{showPane('rack');$('laneMode').value=pick(['velocity','chance','pitch']);const w=$('graph').clientWidth;assert(w,'no graph');gesture($('graph'),[w*.4,30],[w*.4+pick([30,200]),pick([15,45])]);piano.openRoll(c);},
   'length':()=>{pick([...$('lengths').children].slice(0,3)).click();},
   'clone':()=>{if(Project.channels.length<room)addChannel(c.type,c);piano.openRoll(c);}
  };
  const model=()=>{
   const events=scoreEvents(timeline('pattern')),want=[],got=[];
   for(const e of events){
    if(e.note)got.push('n'+e.note.id+'@'+e.pos);
    else for(const ch of Project.channels)if(e.pattern.tracks[ch.id][e.i].on)got.push('s'+ch.id+'@'+e.pos);
   }
   for(const ch of Project.channels){
    here().tracks[ch.id].forEach((s,i)=>{if(s.on&&i<here().length)want.push('s'+ch.id+'@'+i);});
    for(const n of here().notes[ch.id])if(n.start<here().length)want.push('n'+n.id+'@'+n.start);
   }
   assert(got.sort().join()===want.sort().join(),'events');
   return want.length;
  };
  let done=0,tries=0;const room=Project.channels.length+4;
  while(done<(full?1000:400)){
   assert(++tries<6000,'too few edits: '+done);
   if(rnd()<.25||!Project.channels.includes(c)){c=pick(Project.channels);piano.openRoll(c);}
   const name=pick(Object.keys(edits)),before=music(),n=Project.history.past.length,where=()=>name+' ('+done+', '+c.name+')';
   edits[name]();
   if($('dialog').open){asked++;if(rnd()<.4){close();assert(music()===before,where()+': Cancel changed the song');continue;}$('dialogFoot').lastChild.click();}
   const after=music();
   if(after===before)continue;
   done++;counts[name]=(counts[name]??0)+1;
   assert((Project.history.past.length===n+1||n>=100),where()+' made '+(Project.history.past.length-n)+' undo steps');
   for(const q of Project.patterns)for(const ch of Project.channels)if(channelState(q,ch.id)==='both'&&!was.has(mark(q,ch))){
    assert(name==='clone'&&was.has(mark(q,c))||name==='clone'&&ch.id===Project.channels.at(-1).id,where()+' mixed '+ch.name);was.add(mark(q,ch));
   }
   for(const ch of Project.channels){
    const want=channelState(here(),ch.id),shown=row(ch).dataset.kind;
    assert(shown===(want==='empty'?notesOnly(ch)?'notes':'steps':want),where()+' shows '+shown+' for '+want);
   }
   model();
   travelHistory(false);assert(music()===before,where()+': undo');model();
   travelHistory(true);assert(music()===after,where()+': redo');
   // What the engine really starts, against what the pattern holds.
   if(done%50===0){
    const {rows}=await traced(()=>scheduleOnly('pattern')),col=name=>traceColumns.indexOf(name);hits+=rows.length;
    const got=rows.map(r=>[r[col('position')],r[col('channel')],r[col('source')],r[col('key')]].join()),want=[],maybe=[];
    for(const ch of Project.channels)for(const e of channelEvents(here(),ch.id))
     (e.step&&e.step.chance<1?maybe:want).push([Math.round(e.start*1e6)/1e6,ch.id,e.step?'step':'note',e.pitch??e.key].join());
    for(const hit of want){const i=got.indexOf(hit);assert(i>=0,where()+' lost '+hit);got.splice(i,1);}
    for(const hit of got){const i=maybe.indexOf(hit);assert(i>=0,where()+' repeated '+hit);maybe.splice(i,1);}
    await nap(0);
   }
   if(here().length>64||Object.values(here().notes).flat().length>150){for(const ch of Project.channels)here().notes[ch.id]=[];engine.invalidateScore();piano.notesChanged();commitEdit('Tidy');}
  }
  log('Phase 25 random edits: made, questions, hits scheduled',done,asked,hits,JSON.stringify(counts));
 });

 // 5: small bugs ------------------------------------------------------------
 await test('Phase 25 · W14 the automation editor starts on 1/16',async()=>{
  await start('tripleOsc');const old=$('clipSnap').value,made=()=>Project.playlist.clips.find(q=>q.type==='automation');
  try{
   $('clipSnap').value=$('clipSnap').options[0].value;createAutomation(channelTarget(c,'volume'));close();
   automationEditor(made());const snap=$('content').querySelector('select[title^="Point snap"]');assert(snap.value==='1','starts on '+snap.selectedOptions[0].textContent);
   const lane=$('laneCanvas'),w=lane.clientWidth,count=made().points.length;gesture(lane,[w*3.1/made().length,30],[w*3.1/made().length,30]);
   assert(made().points.length===count+1&&made().points.some(q=>Math.abs(q.step-3)<1e-9),'points at '+made().points.map(q=>q.step));
  }finally{$('clipSnap').value=old;}
 });
 await test('Phase 25 · W15 Ctrl+S in the Projects dialog saves under the typed name',async()=>{
  await blank();await saveProject('Before',true);await showProjects();const input=$('content').querySelector('input[type=text]');
  input.value='Typed name';key('s',{ctrlKey:true},input);
  await until(()=>said().startsWith('Saved'),'the message');await until(()=>!$('dialog').open,'the dialog to close');
  const names=(await library.read('projects')).map(r=>r.doc.name);assert(names.includes('Typed name'),'saved as '+names);
 });
 await test('Phase 25 · W16 a painted note ends where the next one starts',async()=>{
  await start('tripleOsc');roll.lastLength=4;roll.tool='paint';stroke(0.1,60,6.5,60);
  const list=p().notes[c.id].slice().sort((a,b)=>a.start-b.start);assert(list.length===7,'painted '+starts());
  list.slice(0,-1).forEach((n,i)=>assert(n.start+n.length<=list[i+1].start+1e-9,'note '+i+' lasts '+n.length));
  assert(list.at(-1).length===4&&roll.lastLength===4,'the last one and the next drawn one keep their length');
 });
 $('noteSnap').value=snap;$('chord').selectedIndex=0;
}
