// Phase 23: paste and repeat phrases, steps in the piano roll, note names,
// and two findings about processors that stop.
import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,makeFx,patternClip,pianoNote,toDocument} from '../core/project.js';
import {engine,maxSchedulerLate,setMaxSchedulerLate} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {library,noteName} from '../storage/library.js';
import {factoryPCM,starter} from '../core/starter.js';
import {download,installSample,setDownload} from '../ui/browser.js';
import {exportPanel} from '../ui/export.js';
import {commitEdit} from '../ui/history.js';
import {mixerVisible} from '../ui/mixer.js';
import {addPads,closePads} from '../ui/pads.js';
import {arrangement} from '../ui/playlist.js';
import {addChannel} from '../ui/rack.js';
import {projectDocument} from '../ui/projects.js';
import {setTempo} from '../ui/transport.js';
import {views} from '../ui/dock.js';
import * as piano from '../ui/piano-roll.js';
import {withBroken} from './broken.js';

export async function repeatChecks({test,assert,nap,log,key,gesture,until,loadDocument}){
 const {roll}=piano,rate=engine.ctx.sampleRate,canvas=$('pianoCanvas');
 const close=()=>{if($('dialog').open)$('dialog').close();};
 const press=(label,root=$('dialog'))=>{
  const b=[...root.querySelectorAll('button')].find(b=>b.textContent.includes(label));
  assert(b,'missing button '+label);b.click();
 };
 const said=()=>$('toast').hidden?'':$('toast').textContent;
 const hush=()=>{$('toast').hidden=true;$('toast').textContent='';};
 const p=()=>piano.patternHere();
 let c;
 const notes=()=>p().notes[c.id],steps=()=>p().tracks[c.id];
 const start=async(type='tripleOsc',clips=false)=>{
  await loadDocument(toDocument(createProject(true),'Phrase',[]));close();
  Project.playlist.clips=clips?[patternClip(Project.patterns[0],0,0)]:[];
  Project.mode='pat';
  if(type==='pads'){await addPads();closePads();close();}
  else if(type==='gate'){
   await installSample(starter.get('factory:1:veil'));close();
   Object.assign(Project.channels.at(-1),{mode:'gate',gateSteps:3,release:.05});
  }else addChannel(type);
  close();c=Project.channels.at(-1);engine.sync();piano.openRoll(c);roll.zoom=1;piano.zoomRoll(1);
  commitEdit('Set up');hush();
 };
 const put=list=>{
  notes().push(...list.map(([k,at,length])=>pianoNote(k,at,length,.8)));piano.notesChanged();commitEdit('Put notes');
 };
 const step=(i,values={})=>{Object.assign(steps()[i],{on:true,velocity:.8,pitch:0,chance:1},values);piano.notesChanged();commitEdit('Put step');};
 const shape=()=>JSON.stringify([p().length,notes().map(n=>[n.key,n.start,n.length]),steps().map(s=>s.on?[s.pitch,s.velocity,s.chance]:0)]);
 const undoes=async(label,before,fn)=>{
  const n=Project.history.past.length;await fn();
  assert(Project.history.past.length===n+1,label+' took '+(Project.history.past.length-n)+' undo steps');
  const after=shape();key('z');await calm(30);assert(shape()===before,label+' undo '+shape());
  key('y');await calm(30);assert(shape()===after,label+' redo');
 };
 const x=t=>roll.gutter+t*roll.step-piano.timeScroll.scrollLeft;
 const y=k=>roll.ruler+(127-k+.5)*roll.h-piano.pitchScroll.scrollTop;
 const stroke=(t,k,t2,k2,opts)=>gesture(canvas,[x(t),y(k)],[x(t2),y(k2)],opts);
 const menu=(label,button='rollActions')=>{$(button).click();press(label,$('menu'));};
 // Since Phase 23.3 Convert asks before it changes how long a step sounds.
 const convertAll=()=>{menu('Convert');press('Convert anyway');};
 const menuText=button=>{$(button).click();const text=$('menu').textContent;$('menu').hidden=true;return text;};
 const eight=()=>put(Array.from({length:8},(_,i)=>[60+i%5,2*i,2]));

 // W5 ----------------------------------------------------------------------
 await test('Phase 23 · W5 a part that stops during an export fails it and writes no file',async()=>{
  const keep=download,files=[];
  const run=async name=>{
   exportPanel();const scope=$('content').querySelector('select');scope.value='pattern';scope.dispatchEvent(new Event('change'));
   const seen=[],watch=new MutationObserver(()=>seen.push($('content').textContent));
   watch.observe($('content'),{childList:true,subtree:true,characterData:true});
   await withBroken(name,async()=>{
    press('Export WAV');const cancel=$('cancelExport');
    await until(()=>!cancel.hidden,'export start');await until(()=>cancel.hidden,'export end',30000);
   });
   await nap(20);watch.disconnect();const text=$('content').textContent;close();
   return {text,ready:seen.some(s=>s.includes('WAV ready'))||text.includes('WAV ready')};
  };
  const project=createProject(true);project.mixer[2].slots[1]=makeFx('gate');project.mixer[3].slots[0]=makeFx('crusher');
  const track=structuredClone(project.patterns[0].tracks[project.channels[0].id]);
  for(const [type,name] of [['tripleOsc','Lead'],['hexa','Ops']]){
   const made={...makeChannel(type),name};project.channels.push(made);
   project.patterns[0].tracks[made.id]=structuredClone(track);project.patterns[0].notes[made.id]=[pianoNote(60,2,2)];
  }
  setDownload(blob=>files.push(blob));
  try{
   await loadDocument(toDocument(project,'Stops',[]));close();Project.mode='pat';
   let r=await run('none');assert(r.ready&&files.length===1,'a healthy export '+r.text.slice(-120));files.length=0;
   for(const [name,part] of [['clankerstudio-gate','Insert 3 · slot 2'],['clankerstudio-crusher','Insert 4 · slot 1'],['clankerstudio-blend','Insert 3 · slot 2'],
    ['clankerstudio-raw','Lead'],['clankerstudio-hexa','Ops']]){
    r=await run(name);
    assert(!files.length&&!r.ready,name+' wrote a file');
    assert(r.text.includes('Export failed')&&r.text.includes(part),name+' message '+r.text.slice(-200));
   }
   assert($('limiter').textContent.includes('fault')===false,'the live badge took over an export fault');
  }finally{setDownload(keep);close();hush();}
 });
 // W4 ----------------------------------------------------------------------
 await test('Phase 23 · W4 a song without worklets lists every part, and the top bar warns when Master is closed',async()=>{
  const project=createProject(true),ready=engine.workletsReady;project.master.slots[0]=makeFx('limiter2');
  const track=structuredClone(project.patterns[0].tracks[project.channels[0].id]);
  for(const [type,name] of [['tripleOsc','Lead'],['hexa','Ops']]){
   const made={...makeChannel(type),name};project.channels.push(made);project.patterns[0].tracks[made.id]=structuredClone(track);project.patterns[0].notes[made.id]=[];
  }
  const doc=toDocument(project,'Quiet',[]),shown=views.Master;
  const master=on=>{if(views.Master!==on)$('viewMaster').click();};
  const visible=()=>{const b=$('faults');return !!b&&!b.hidden&&b.getBoundingClientRect().width>0;};
  try{
   await loadDocument(doc);close();master(false);assert(!visible(),'a warning without a fault');
   engine.workletsReady=false;await loadDocument(doc);
   assert($('dialog').open,'no message on opening');
   for(const part of ['Master · slot 1','Lead','Ops'])assert($('content').textContent.includes(part),'the message leaves out '+part);
   close();master(false);assert(visible(),'no warning in the top bar');
   $('faults').click();assert($('dialogTitle').textContent==='Playback status'&&$('content').querySelectorAll('.playbackIssues li').length===3,'top bar list');close();
   master(true);assert(!visible(),'two warnings at once');master(false);
   hush();addChannel('hexa');await calm(50);
   assert(said().includes('Hexa')&&said().includes('silent'),'adding said '+said());
   hush();engine.hit(Project.channels.at(-1));addChannel('kick');await calm(50);assert(!said(),'said again: '+said());
  }finally{engine.workletsReady=ready;await loadDocument(doc);close();master(shown);}
 });
 // R5 ----------------------------------------------------------------------
 await test('Phase 23 · R5 pasting a full phrase appends it and grows the pattern',async()=>{
  await start();eight();const before=shape(),first=notes().map(n=>[n.key,n.start,n.length]);
  await undoes('Paste',before,()=>{key('a');key('c');key('v');});
  assert(notes().length===16&&p().length===32,'got '+notes().length+' notes in '+p().length);
  assert(notes().slice(8).every((n,i)=>n.key===first[i][0]&&n.start===first[i][1]+16&&n.length===first[i][2]),'second half');
  assert(!said(),'toast without clips: '+said());
  // Pasting over existing notes is a choice: click the caret there first.
  key('a');key('c');gesture(canvas,[x(0)+1,8],[x(0)+1,8]);key('v');
  assert(notes().slice(16).every((n,i)=>n.start===notes()[i].start)&&p().length===32,'paste at the clicked caret');
 });
 await test('Phase 23 · R5 off-grid ends, triplets and a transposed copy keep their timing',async()=>{
  await start();$('noteSnap').value='line';put([[60,0,3.2],[64,4.1,9.27]]);for(let i=0;i<20;i++)piano.zoomRoll(.6);
  assert(piano.snapUnit()>1,'zoomed out snap '+piano.snapUnit());
  key('a');key('c');key('v');
  assert(Math.abs(notes()[2].start-13.37)<1e-12&&Math.abs(notes()[3].start-17.47)<1e-12&&p().length===32,'off grid '+shape().slice(0,160));
  await start();put(Array.from({length:12},(_,i)=>[60,i*4/3,4/3]));key('a');key('c');key('v');
  assert(notes().slice(12).every((n,i)=>Math.abs(n.start-16-i*4/3)<1e-9)&&p().length===32,'triplets');
  await start();eight();key('a');key('c');key('v');key('ArrowUp',{});
  assert(notes().every((n,i)=>n.key===60+i%8%5+(i>7?1:0)),'transposed copy');
  key('c');key('v');assert(p().length===64&&notes().slice(16).every((n,i)=>n.key===61+i%5&&n.start===32+2*i),'the transposed copy continues');
 });
 await test('Phase 23 · R5 step 256 refuses, and clips that keep their length are named',async()=>{
  await start();for(const t of Object.values(p().tracks))while(t.length<256)t.push({...t[0],on:false});p().length=256;
  put([[60,200,56]]);key('a');key('c');const before=shape(),n=Project.history.past.length;hush();key('v');
  assert(shape()===before&&Project.history.past.length===n&&said().includes('256'),'refusal '+said());
  hush();key('b');assert(shape()===before&&Project.history.past.length===n&&said().includes('256'),'repeat refusal '+said());
  await start('tripleOsc',true);
  eight();const clips=JSON.stringify(Project.playlist.clips);key('a');key('c');hush();key('v');
  assert(said().includes('32')&&said().includes('Timeline'),'clip toast '+said());
  assert(JSON.stringify(Project.playlist.clips)===clips,'clips changed');
  hush();key('v');assert(p().length===64&&said().includes('64'),'second growth');
 });
 // Repeat ------------------------------------------------------------------
 await test('Phase 23 · Repeat copies a phrase to the right by whole steps or beats',async()=>{
  for(const [end,distance] of [[2.5,3],[3.5,4],[4,4],[5,8],[13.37,16]]){
   await start();put([[60,0,1],[62,end-1,1]]);const e=key('b');
   assert(e.defaultPrevented,'the browser would also act on Ctrl+B');
   assert(notes().length===4&&Math.abs(notes()[2].start-distance)<1e-12,'a phrase of '+end+' moved '+notes()[2]?.start);
  }
  await start();eight();key('a');key('c');const held=JSON.stringify(roll.clipboard);roll.selection.clear();
  const before=shape();await undoes('Repeat',before,()=>key('b'));
  key('z');await nap(30);key('b');key('b');
  assert(notes().length===24&&p().length===64&&notes().slice(16).every((n,i)=>n.start===32+2*i),'pressed twice '+notes().length);
  assert(roll.selection.size===8&&notes().slice(16).every(n=>roll.selection.has(n.id)),'copies are selected');
  assert(JSON.stringify(roll.clipboard)===held,'clipboard changed');
  key('v');assert(notes().slice(24).every((n,i)=>n.start===48+2*i),'a paste after Repeat landed on the copies');
  $('repeatNotes').click();assert(notes().length===40,'tool button');
  assert(menuText('rollActions').includes('Repeat'),'piano roll menu');
 });
 await test('Phase 23 · Repeat works on Timeline clips like Ctrl+D, and Help lists it',async()=>{
  await start('tripleOsc',true);key('F5',{});await nap(50);
  const added=k=>{
   const clips=Project.playlist.clips;arrangement.selected=new Set([clips[0].id]);const n=clips.length,e=key(k);
   assert(e.defaultPrevented&&clips.length===n+1,k+' added '+(clips.length-n));
   const made=clips.at(-1),out=[made.start-clips[0].start,made.track-clips[0].track,made.length];clips.pop();return JSON.stringify(out);
  };
  assert(added('d')===added('b'),'Ctrl+B differs from Ctrl+D');
  assert(menuText('clipActions').includes('Repeat'),'playlist menu');
  $('help').click();const help=$('content').textContent;close();
  assert(/Repeat[^·]*Ctrl \/ Cmd \+ B/.test(help),'Help shortcut');
  key('F7',{});
 });
 // R6 ----------------------------------------------------------------------
 const drawn=()=>{piano.drawRoll();return canvas.toDataURL();};
 await test('Phase 23 · R6 steps are drawn with their real length and edited from the roll',async()=>{
  await start();const blank=drawn();step(2,{velocity:.6,pitch:3});const one=drawn();assert(one!==blank,'a step is not drawn');
  steps()[2].chance=.5;assert(drawn()!==one,'probability is not drawn');steps()[2].chance=1;
  const list=piano.stepNotes();
  assert(list.length===1&&list[0].key===63&&list[0].start===2&&Math.abs(list[0].length-.48/engine.stepSeconds)<1e-9,'step note '+JSON.stringify(list));
  // A roll note on the same key and start does not hide it.
  put([[63,2,list[0].length]]);const both=drawn();steps()[2].on=false;assert(drawn()!==both,'the step is hidden by a note');steps()[2].on=true;
  key('z');await nap(30);
  // Up two semitones, then one step right, then against another step.
  stroke(2.5,63,2.5,65);assert(steps()[2].pitch===5&&steps()[2].velocity===.6,'drag up '+steps()[2].pitch);
  assert($('track'+c.id).children[2].title.includes('5'),'rack title '+$('track'+c.id).children[2].title);
  stroke(2.5,65,3.5,65);assert(!steps()[2].on&&steps()[3].on&&steps()[3].pitch===5,'drag right');
  assert(!$('track'+c.id).children[2].classList.contains('active')&&$('track'+c.id).children[3].classList.contains('active'),'rack cells');
  step(5,{velocity:.33,pitch:-7});const guarded=JSON.stringify(steps()[5]);
  stroke(3.5,65,5.5,65);assert(JSON.stringify(steps()[5])===guarded&&steps()[4].on&&!steps()[3].on,'an enabled step was overwritten');
  // No resize at the right edge.
  const end=4+.48/engine.stepSeconds;stroke(Math.min(15.5,end)-.05,65,Math.min(15.5,end)-.05,66);assert(steps()[4].on&&steps()[4].pitch===6,'the right edge moves too');
  key('ArrowDown',{});assert(steps()[4].pitch===5,'arrow down');key('ArrowUp',{shiftKey:true});assert(steps()[4].pitch===17,'octave');
  key('ArrowUp',{shiftKey:true});assert(steps()[4].pitch===24,'range');
  const lane=$('noteLane'),h=lane.clientHeight,at=x(4)-60+5;gesture(lane,[at,h*.75],[at,h*.75]);
  assert(steps()[4].velocity>.05&&steps()[4].velocity<.5,'velocity lane '+steps()[4].velocity);
  key('Delete',{});assert(!steps()[4].on&&steps()[5].on,'delete');
  stroke(5.3,53,5.3,53,{button:2});assert(!steps()[5].on,'erase');
  // The rack edits show in the roll at once.
  const none=drawn();$('track'+c.id).children[7].click();assert(steps()[7].on&&canvas.toDataURL()!==none,'a rack click does not redraw the roll');
 });
 await test('Phase 23 · R6 clipboard commands leave steps alone and point to Convert',async()=>{
  await start();step(1);step(4);roll.clipboard=[];
  for(const k of ['a','c','v','b']){hush();const before=shape();key(k);assert(shape()===before&&said().includes('Convert'),'Ctrl+'+k+' said '+said());}
  hush();key('q',{});assert(said().includes('Convert'),'quantize said '+said());
  put([[60,8,1]]);key('a');assert(roll.selection.size===1,'Ctrl+A took steps');
  key('c');key('v');assert(notes().length===2&&steps().filter(s=>s.on).length===2,'paste touched steps');
  // Gate for a sampler, one step for a one-shot, pad names for pads.
  await start('gate');step(2);assert(Math.abs(piano.stepNotes()[0].length-3)<1e-9,'gate '+piano.stepNotes()[0].length);
  await start('tom');step(2);assert(piano.stepNotes()[0].length===1,'one-shot');
  await start('synth');step(2);assert(Math.abs(piano.stepNotes()[0].length-1)<1e-9,'the Advanced Synth holds a step for one step');
  await start('pads');step(2);assert(piano.stepNotes()[0].key===60&&piano.keyLabel(60)!==noteName(60),'pad name '+piano.keyLabel(60));
 });
 const measure=audio=>{
  const l=audio.getChannelData(0),r=audio.getChannelData(1);let peak=0,sum=0,on=-1,off=0;
  for(let i=0;i<l.length;i++)peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]));
  for(let i=0;i<l.length;i++){
   const v=Math.max(Math.abs(l[i]),Math.abs(r[i]));sum+=l[i]**2+r[i]**2;
   if(v>peak*1e-3){if(on<0)on=i;off=i;}
  }
  return {peak,on,off,db:10*Math.log10(Math.max(1e-30,sum/2/l.length))};
 };
 await test('Phase 23 · R6 a converted step sounds the same at 90 and 140 BPM, straight and swung',async()=>{
  let worst=[0,0,0];
  for(const type of ['fmDuo','synth']){ // The others: Phase 25, at four tempo and swing pairs.
   await start(type);
   // Half a pattern is enough: the longest step holds for 0.48 s.
   const p=Project.patterns[0];for(const t of Object.values(p.tracks))t.length=8;p.length=8;engine.invalidateScore();
   for(const [bpm,swing,i] of [[90,0,2],[140,.5,3]]){
    setTempo(bpm,false);Project.swing=swing;for(const s of steps())s.on=false;notes().length=0;
    Object.assign(steps()[i],{on:true,velocity:.7,pitch:2,chance:1});piano.notesChanged();
    const a=measure(await renderAudio('pattern',.5));menu('Convert');
    assert(!steps()[i].on&&notes().length===1&&notes()[0].key===62&&notes()[0].start===i&&notes()[0].velocity===.7,type+' converted '+shape().slice(0,120));
    const b=measure(await renderAudio('pattern',.5)),where=[type,bpm,swing,i].join(' ');
    assert(a.peak>.01,'silent '+where);
    const held=type!=='tom',release=Math.abs(a.off-b.off)/rate*1000;
    worst=[Math.max(worst[0],Math.abs(a.db-b.db)),Math.max(worst[1],Math.abs(a.on-b.on)),Math.max(worst[2],held?release:0)];
    assert(Math.abs(a.db-b.db)<.1&&a.on===b.on&&(!held||release<1),where+' '+JSON.stringify([a,b]));
   }
  }
  log('Phase 23 converted step against step: dB, onset frames, release ms',...worst);
 });
 await test('Phase 23 · R6 enveloped pads and layers convert without a shorter sound',async()=>{
  const same=async label=>{
   for(const s of steps())s.on=false;notes().length=0;Object.assign(steps()[2],{on:true,velocity:.7,pitch:0,chance:1});piano.notesChanged();hush();
   const a=measure(await renderAudio('pattern',2));menu('Convert');const text=said(),b=measure(await renderAudio('pattern',2));
   assert(a.peak>.01&&Math.abs(a.db-b.db)<.1&&a.on===b.on&&Math.abs(a.off-b.off)<rate/1000,label+' '+JSON.stringify([a,b]));return text;
  };
  await start('pads');const pad=c.kit.pads.find(x=>x.key===60);
  pad.layers=[{...c.kit.pads.find(x=>x.layers.length).layers[0]}];Object.assign(pad,{envelope:true,attack:.002,decay:.1,sustain:.8,release:.02});
  await same('enveloped pad');
  await start('tripleOsc');const triple=c;addChannel('hexa');close();const ops=Project.channels.at(-1);addChannel('layer');close();
  c=Project.channels.at(-1);c.targets=[triple.id,ops.id];engine.sync();piano.openRoll(c);
  assert(!(await same('even layer')).includes('longest'),'even layer message');
  await start('tripleOsc');const lead=c;addChannel('synth');close();const soft=Project.channels.at(-1);addChannel('layer');close();
  c=Project.channels.at(-1);c.targets=[lead.id,soft.id];engine.sync();piano.openRoll(c);step(2);hush();menu('Convert');
  const why=$('content').textContent;press('Convert anyway');
  assert(why.includes('longest')&&Math.abs(notes()[0].length-.48/engine.stepSeconds)<1e-9,'uneven layer said '+why);
 });
 await test('Phase 23 · R6 Convert names chance steps and a cut at the end, and undoes once',async()=>{
  await start();step(3,{pitch:4,velocity:.5});step(6,{chance:.4});step(15);const before=shape();hush();
  await undoes('Convert',before,convertAll);
  assert(p().length===16&&notes().length===3&&!steps().some(s=>s.on),'result '+shape());
  const cut=notes().find(n=>n.start===15);assert(cut.length===1,'end length '+cut.length);
  key('z');await nap(30);menu('Convert');const text=$('content').textContent;close();
  assert(/\b1\b.*probability/.test(text)&&/pattern end/.test(text),'message '+text);
  // Only the selected steps, where an older song mixes both.
  put([[70,9,1]]);roll.selection.clear();stroke(3.3,64,3.3,64);menu('Convert selected');
  assert(notes().length===2&&notes()[1].start===3&&steps()[15].on,'selected only');
 });
 await test('Phase 23 · R6 every event fires exactly once after edits from both views',async()=>{
  await start();setTempo(200,false);Project.loop=false;for(const i of [1,9,12])step(i);put([[72,10,1]]);
  const watch=()=>{
   const hits=[],inst=engine.instruments.get(c.id),real=inst.trigger;
   inst.trigger=function(...args){const v=real.apply(this,args);if(engine.scheduling)hits.push([args[0],args[2],v]);return v;};
   return {hits,done:()=>{delete inst.trigger;}};
  };
  const pass=async(edit,expected)=>{
   const {hits,done}=watch(),worst=maxSchedulerLate;let from,late;
   // After a freeze longer than its look-ahead, playback skips what it missed. Then the pattern starts anew, before anything is edited.
   for(let i=0;i<4;i++){
    // In Firefox the clock of the sound stands still while the page works. After the work above it would jump over the first notes, so it gets a turn first.
    engine.halt();await nap(40);hits.length=0;setMaxSchedulerLate(0);engine.play();from=engine.anchor;await nap(180);late=maxSchedulerLate;setMaxSchedulerLate(Math.max(worst,late));
    if(late<60)break;log('Phase 23 R6 the page froze while playing, ms',late);
   }
   edit();
   await until(()=>!engine.playing,'end of the pattern');done();
   const kept=hits.filter(([,time,v])=>v&&!(v.cancelled&&v.gateStopped)).filter(([,,v])=>!v.cancelled)
    .map(([k,time])=>k+'@'+Math.round((time-from)/engine.stepSeconds)).sort().join(' ');
   assert(kept===[...expected].sort().join(' '),'fired '+kept+', expected '+expected);
  };
  await pass(()=>stroke(9.3,60,9.3,62),['60@1','62@9','60@12','72@10']);
  await pass(()=>$('track'+c.id).children[13].click(),['60@1','62@9','60@12','72@10','60@13']);
  await pass(()=>{roll.selection.clear();convertAll();},['60@1','62@9','60@12','72@10','60@13']);
  await pass(()=>{},['60@1','62@9','60@12','72@10','60@13']);
  Project.loop=true;
 });
 // Names -------------------------------------------------------------------
 await test('Phase 23 · MIDI 60 reads C5 everywhere and saved values stay',async()=>{
  assert(noteName(60)==='C5'&&noteName(0)==='C0'&&noteName(127)==='G10'&&noteName(69)==='A5','names');
  assert($('scaleRoot').options.length===12&&$('scaleRoot').options[0].textContent==='C'&&$('scaleRoot').options[1].textContent==='C♯','scale roots');
  const low=starter.get('factory:1:bow48'),high=starter.get('factory:1:bow72');
  assert(low.name==='Bowed string · C4'&&high.name==='Bowed string · C6'&&low.rootNote===48&&high.rootNote===72,'starter names '+low.name+', '+high.name);
  assert(factoryPCM(low).length===60000,'starter audio');
  // A project from before the new names, with its hashes and without.
  await start();await installSample(low);close();await installSample(high);close();
  const doc=JSON.parse(JSON.stringify(projectDocument()).replaceAll('Bowed string · C4','Bowed string · C3').replaceAll('Bowed string · C6','Bowed string · C5'));
  assert(doc.samples.length===2&&doc.samples.every(s=>/C[35]$/.test(s.name)),'old names '+JSON.stringify(doc.samples.map(s=>s.name)));
  for(const strip of [false,true]){
   if(strip)for(const s of doc.samples)delete s.hash;
   const missing=await loadDocument(doc);close();
   assert(!missing.length&&Project.channels.slice(-2).map(x=>x.sampleId).join()===[low.id,high.id].join(),'an old project lost '+missing);
  }
  await start('gate');const saved=JSON.stringify(projectDocument().project.performance.octave);
  assert($('octave').textContent==='C'+(Project.performance.octave+1),'keyboard octave '+$('octave').textContent);
  assert($('liveKeys').innerHTML===''||$('liveKeys').querySelector('[title="Play C5"],[aria-label="Play C5"]'),'live keys');
  assert(JSON.stringify(projectDocument().project.performance.octave)===saved,'saved octave');
  mixerVisible(false);await loadDocument(toDocument(createProject(true),'Blank',[]));close();
 });
}
