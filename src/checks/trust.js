// Phase 22: say what is really running, a dry Blank, honest Triple Osc presets,
// shape buttons, search words and three findings from Phase 21.
import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,makeFx,pianoNote,toDocument} from '../core/project.js';
import {factoryCycles} from '../core/cycles.js';
import {effectTypes,instrumentRegistry} from '../plugins.js';
import {engine} from '../engine/audio-engine.js';
import {loadCrusher} from '../engine/worklets.js';
import {encodeWav,renderAudio} from '../engine/export.js';
import {library} from '../storage/library.js';
import {deleteSample,installSample,setDownload} from '../ui/browser.js';
import {exportPanel} from '../ui/export.js';
import {commitEdit,travelHistory} from '../ui/history.js';
import {settings} from '../ui/instrument.js';
import {channelFX,effectMenu,mixerVisible,putEffect,selectStrip} from '../ui/mixer.js';
import {addPads,closePads} from '../ui/pads.js';
import {patternHere} from '../ui/piano-roll.js';
import {checkDirty,projectBusy,projectKey,saveProject,showProjects,switchingProject} from '../ui/projects.js';
import {addChannel} from '../ui/rack.js';
import {backupDue,backupLibrary,storageState} from '../ui/storage.js';
import {setTempo} from '../ui/transport.js';
import {capture,earlierPresets} from './oscillators.js';
import {angle} from './reference.js';
import {withBroken} from './broken.js';

export async function trustChecks({test,assert,nap,log,key,until,loadDocument}){
 const rate=engine.ctx.sampleRate,triple=instrumentRegistry.tripleOsc;
 const blank=()=>loadDocument(toDocument(createProject(true),'Blank',[]));
 const button=(label,root=$('dialog'))=>[...root.querySelectorAll('button')].find(b=>b.textContent===label);
 const press=(label,root)=>{const b=button(label,root);assert(b,'missing button '+label);b.click();};
 const title=()=>$('dialog').open?$('dialogTitle').textContent:'';
 const close=()=>{if($('dialog').open)$('dialog').close();};
 const issues=root=>[...root.querySelectorAll('.playbackIssues li')].map(x=>x.textContent);
 // The badge opens its list, the inspector and the export panel show theirs.
 const places=()=>{
  $('limiter').click();const badge=issues($('content'));close();
  exportPanel();const out=issues($('content'));close();
  return [badge,issues($('mixDetail')),out];
 };
 // R4 ----------------------------------------------------------------------
 await test('Phase 22 · R4 without worklets the badge, inspector and export list the same faults',async()=>{
  const p=createProject(true);
  p.master.slots[0]=makeFx('limiter2');p.mixer[2].slots[1]=makeFx('gate');p.mixer[2].slots[2]=makeFx('eq');
  p.mixer[3].slots[0]={...makeFx('eq7'),bypass:true};p.mixer[3].slots[1]={...makeFx('eq7'),mix:0};
  const idle=makeFx('finisher');idle.values.amount=0;p.mixer[4].slots[0]=idle;
  const lead={...makeChannel('tripleOsc'),name:'Lead'},ops={...makeChannel('hexa'),name:'Ops'};
  const old={...makeChannel('tripleOsc'),name:'Converted',hq:'On'};
  p.channels.push(lead,ops,old);for(const c of [lead,ops,old])Object.assign(p.patterns[0].tracks,{[c.id]:structuredClone(p.patterns[0].tracks[p.channels[0].id])}),p.patterns[0].notes[c.id]=[];
  const doc=toDocument(p,'Status',[]),ready=engine.workletsReady;
  assert(ready,'AudioWorklet required');mixerVisible(true);
  try{
   engine.workletsReady=false;await loadDocument(doc);close();selectStrip(3);
   const [badge,inspector,out]=places();log('Phase 22 faults without worklets',...badge);
   assert(badge.length===4,'four faults, got '+badge.length+' '+badge);
   assert(JSON.stringify(badge)===JSON.stringify(inspector)&&JSON.stringify(badge)===JSON.stringify(out),'lists differ '+JSON.stringify([badge,inspector,out]));
   for(const part of ['Master · slot 1 · Limiter','Insert 3 · slot 2 · Gate','Lead','Ops'])assert(badge.some(x=>x.includes(part)),'missing '+part);
   assert(badge.find(x=>x.includes('Ops')).includes('silent')&&badge.find(x=>x.includes('Lead')).includes('substitute'),'instrument wording');
   assert(!$('limiter').textContent.includes('Limiter active'),'badge claims '+$('limiter').textContent);
   const bad={ctx:{audioWorklet:{addModule:()=>Promise.reject(Error('blocked here'))}}};await loadCrusher(bad);
   assert(bad.workletsReady===false&&bad.workletError?.message==='blocked here','load error');
  }finally{engine.workletsReady=ready;await loadDocument(doc);close();}
  selectStrip(3);const now=places();
  assert(now.every(list=>!list.length)&&$('limiter').textContent.includes('Limiter active'),'warnings with worklets '+JSON.stringify(now));
  mixerVisible(false);
 });
 await test('Phase 22 · R4 off by choice is not a fault, and a processor that stops is one',async()=>{
  const p=createProject(true),fx=makeFx('finisher');fx.values.amount=0;p.master.slots[0]=fx;
  const c={...makeChannel('tripleOsc'),name:'Lead'};p.channels.push(c);p.patterns[0].notes[c.id]=[];p.patterns[0].tracks[c.id]=structuredClone(p.patterns[0].tracks[p.channels[0].id]);
  mixerVisible(true);await loadDocument(toDocument(p,'Choice',[]));selectStrip(0);
  assert($('limiter').textContent.includes('Limiter off')&&places().every(x=>!x.length),'Amount 0 reads '+$('limiter').textContent);
  putEffect(0,0,'limiter2');assert($('limiter').textContent.includes('Limiter active'),'running limiter');
  // A processor that really throws. Browsers differ on events a page sends itself.
  putEffect(0,0,'limiter');await withBroken(effectTypes.limiter2.processor,()=>putEffect(0,0,'limiter2'));
  await until(()=>engine.mixer.strips[0].path.effects[0].fault,'the limiter to stop');
  let lists=places();
  assert(lists.every(x=>x.length===1&&x[0].includes('Limiter')&&x[0].includes('stopped')),'stopped limiter '+JSON.stringify(lists));
  assert(!$('limiter').textContent.includes('Limiter active'),'badge after the stop');
  // The same effect again starts it, with its settings and without an undo step.
  const slot=Project.master.slots[0],was=JSON.stringify(slot),before=Project.history.past.length;
  putEffect(0,0,'limiter2');assert($('limiter').textContent.includes('Limiter active')&&places().every(x=>!x.length),'started again');
  assert(Project.master.slots[0]===slot&&JSON.stringify(slot)===was&&Project.history.past.length===before,'starting it again changed the song');await nap(300);assert(!engine.mixer.strips[0].path.effects[0].fault,'it stopped again');
  putEffect(0,0,'limiter');assert($('limiter').textContent.includes('Limiter active')&&places().every(x=>!x.length),'replaced');
  // A voice of an instrument can stop too.
  const lead=Project.channels.at(-1);await withBroken('clankerstudio-raw',()=>engine.hit(lead));
  await until(()=>engine.instruments.get(lead.id).fault,'the voice to stop');
  lists=places();assert(lists.every(x=>x.length===1&&x[0].includes('Lead')),'stopped voice '+JSON.stringify(lists));
  mixerVisible(false);
 });
 // R7 ----------------------------------------------------------------------
 await test('Phase 22 · R7 a new Blank is dry and the demo keeps its sends',async()=>{
  await blank();addChannel('tripleOsc');const c=Project.channels.at(-1);close();
  patternHere().notes[c.id].push(pianoNote(60,0,1));engine.invalidateScore();commitEdit('Note');Project.mode='pat';engine.sync();
  const audio=await renderAudio('pattern',1),from=Math.round(.35*rate),to=Math.round(rate);
  let power=0,peak=0;
  for(let ch=0;ch<2;ch++){const d=audio.getChannelData(ch);for(let i=0;i<d.length;i++){peak=Math.max(peak,Math.abs(d[i]));if(i>=from&&i<to)power+=d[i]**2;}}
  const level=10*Math.log10(Math.max(1e-30,power/2/(to-from)));
  log('Phase 22 Blank, one Triple Osc step: peak, and dBFS RMS from 350 to 1000 ms',peak,level);
  const fresh=createProject(true),demo=createProject();
  assert(peak>.05&&level<-90,'tail '+level+' dBFS');
  assert(fresh.mixer.every(s=>s.sends.every(v=>v===0)),'Blank sends');
  assert(fresh.master.slots[0].type==='limiter2'&&fresh.mixer.some(s=>s.name==='Room'&&s.slots[0].type==='reverb'),'Room and limiter');
  assert(demo.mixer[0].sends[0]===.085&&demo.mixer[2].sends[0]===.19,'demo sends');
  fresh.mixer[0].sends[0]=.085;await loadDocument(toDocument(fresh,'Saved',[]));assert(Project.mixer[0].sends[0]===.085,'a saved mixer was rewritten');
 });
 await test('Phase 22 · R7 adding Drum pads writes no beat',async()=>{
  await blank();await addPads();const c=Project.channels.at(-1),offer=$('padPanel').querySelector('.starterBeat');
  assert(!patternHere().notes[c.id].length&&!offer.hidden,'notes '+patternHere().notes[c.id].length);
  offer.click();assert(patternHere().notes[c.id].length>12,'Starter beat');closePads();
 });
 await test('Phase 22 · R7 an effect added through FX names the other channels on that insert',async()=>{
  await blank();mixerVisible(true);addChannel('tripleOsc');const c=Project.channels.at(-1);close();
  assert(c.route===3,'route');const line=()=>$('mixDetail').querySelector('.sharedInsert')?.textContent;
  channelFX(c);assert(!line(),'line before adding');putEffect(3,0,'eq');
  assert(line()==='Insert 3 also carries: '+Project.channels.find(x=>x!==c&&x.route===3).name,'line '+line());
  selectStrip(1);selectStrip(3);assert(!line(),'line stays');putEffect(3,1,'eq');assert(!line(),'only through FX');
  c.route=9;engine.sync();channelFX(c);putEffect(9,0,'eq');assert(!line(),'nothing shared');mixerVisible(false);
 });
 // R8 ----------------------------------------------------------------------
 const hidden=['hq','trim','spectrum'];
 await test('Phase 22 · R8 Triple Osc presets hide nothing, and saved values stay',async()=>{
  const off=triple.presets.filter(p=>hidden.some(k=>p.values[k]!==triple.params[k].default)).map(p=>p.name);
  assert(!off.length,'hidden settings in '+off.join(', '));
  const wrong=[];
  for(const p of triple.presets){
   const c={...makeChannel('tripleOsc'),id:700},plain={...c,name:c.name};
   Object.assign(c,p.values);for(const [k,v] of Object.entries(p.values))if(!hidden.includes(k))plain[k]=v;
   const a=await capture(c,false,60,9600),b=await capture(plain,false,60,9600);
   if(!a.some(x=>Math.abs(x)>.01)||a.some((x,i)=>!Object.is(x,b[i])))wrong.push(p.name);
  }
  assert(!wrong.length,'different sound from visible values: '+wrong.join(', '));
  const project=createProject(true),old=earlierPresets();assert(Object.keys(old).length===8,'fixtures');
  const c=project.channels[8];const made={...makeChannel('tripleOsc'),...old['Clear octave lead']};
  project.channels[8]={...made,id:c.id};await loadDocument(toDocument(project,'Old values',[]));
  assert(Object.entries(old['Clear octave lead']).every(([k,v])=>Project.channels[8][k]===v),'a saved song changed');
 });
 await test('Phase 22 · R8 Phase offset at ±90° on all four paths',async()=>{
  const base={...makeChannel('tripleOsc')},side=(x,ch)=>Float32Array.from({length:x.length/2},(_,i)=>x[2*i+ch]);
  const paths={raw:[{},true],converted:[{hq:'On'},true],custom:[{o1Shape:'Custom',o1Cycle:factoryCycles()[1]},true],fallback:[{},false]};
  const leads={};
  for(const [name,[changes,worklets]] of Object.entries(paths)){
   leads[name]=[];
   for(const o1Phase of [90,-90]){
    const x=await capture({...base,...changes,o1Phase},false,69,16384,8,worklets);
    let turn=(angle(side(x,0),4096,8192,440,rate)-angle(side(x,1),4096,8192,440,rate))/(2*Math.PI);
    turn-=Math.floor(turn);leads[name].push(turn>.5?turn-1:turn);
   }
  }
  log('Phase 22 Phase offset +90°, −90°: cycles the right side leads',JSON.stringify(leads));
  for(const name of ['raw','custom','fallback'])assert(Math.abs(leads[name][0]-.25)<1e-3&&Math.abs(leads[name][1]+.25)<1e-3,name+' '+leads[name]);
  assert(leads.converted.every(x=>Math.abs(x)<1e-3),'converted '+leads.converted);
 });
 // Shape buttons --------------------------------------------------------------
 await test('Phase 22 · shape buttons, the Invert toggle, aligned rows and Mix hints',async()=>{
  await blank();addChannel('tripleOsc');const c=Project.channels.at(-1);close();settings(c);await nap(40);
  const q=s=>$('content').querySelector(s),shapes=row=>[...$('content').querySelectorAll('[data-param=o'+row+'Shape] [role=radio]')];
  assert(!q('[data-param$=Shape] select')&&!q('[data-param$=Invert] select'),'dropdowns remain');
  for(const row of [1,2,3]){
   const list=shapes(row);
   assert(list.map(b=>b.getAttribute('aria-label')).join()==='Sine,Triangle,Square,Saw,Rounded saw,Noise,Custom','names '+list.map(b=>b.getAttribute('aria-label')));
   assert(list.every(b=>b.querySelector('svg')&&b.title)&&list.filter(b=>b.tabIndex===0).length===1,'glyphs and one tab stop');
  }
  const lit=row=>shapes(row).find(b=>b.getAttribute('aria-checked')==='true').getAttribute('aria-label');
  assert(lit(1)==='Saw'&&q('[data-param=o1Shape] [role=radiogroup]').getAttribute('aria-label').includes('Shape'),'first shape');
  shapes(1)[2].click();assert(c.o1Shape==='Square'&&lit(1)==='Square','click');
  shapes(1)[2].focus();key('ArrowRight',{},shapes(1)[2]);assert(c.o1Shape==='Saw'&&document.activeElement===shapes(1)[3],'arrow right');
  key('ArrowLeft',{},document.activeElement);key('ArrowLeft',{},document.activeElement);assert(c.o1Shape==='Triangle'&&lit(1)==='Triangle','arrow left');
  travelHistory(false);assert(c.o1Shape==='Square'&&lit(1)==='Square'&&$('dialog').open,'undo');
  shapes(1)[0].focus();key('ArrowLeft',{},shapes(1)[0]);
  const invert=q('[data-param=o2Invert] button');
  assert(invert.getAttribute('aria-pressed')==='false'&&invert.getAttribute('aria-label'),'toggle');
  invert.click();assert(c.o2Invert==='On'&&invert.getAttribute('aria-pressed')==='true','invert on');
  travelHistory(false);assert(c.o2Invert==='Off'&&invert.getAttribute('aria-pressed')==='false','invert undo');
  shapes(2)[6].click();await calm(30);
  assert(c.o2Shape==='Custom'&&c.o2Cycle&&[...$('content').querySelectorAll('.cycleCell')].filter(x=>x.checkVisibility()).length===(c.o1Shape==='Custom'?2:1),'custom picker');
  const at=(row,name)=>q('[data-param=o'+row+name+']').getBoundingClientRect();
  // The three oscillators stand side by side. The same control is at the same height
  // and place in each. Oscillator 1 has no Mix level, so its knobs sit wider apart.
  const home=row=>q('[data-param=o'+row+'Shape]').closest('.oscSource').getBoundingClientRect().left;
  for(const name of ['Shape','Invert','Phase','Detune','Coarse','Fine','Pan']){
   const y=[1,2,3].map(row=>at(row,name).top),x=(/Coarse|Fine|Pan/.test(name)?[2,3]:[1,2,3]).map(row=>at(row,name).left-home(row));
   assert(Math.max(...y)-Math.min(...y)<1&&Math.max(...x)-Math.min(...x)<1,name+' heights '+y+' places '+x);
  }
  assert(at(1,'Pan').right<at(2,'Shape').left&&at(2,'Level').right<at(3,'Shape').left,'the oscillators overlap');
  const dialog=$('dialog').getBoundingClientRect(),content=$('content').querySelector('.windowBody');
  log('Phase 22 Triple Osc window',innerWidth,innerHeight,dialog.width,dialog.height,content.scrollWidth-content.clientWidth);
  assert(content.scrollWidth<=content.clientWidth&&dialog.right<=innerWidth&&dialog.width<=1366,'sideways scrolling');
  const hint=row=>q('[data-param=o'+row+'Level] [role=slider]').title;
  assert(hint(2).includes('Share of what row 3 leaves')&&!hint(2).includes('Row 1')&&hint(3).includes('Share of the whole mix'),'hints '+hint(2)+' | '+hint(3));
  // A preset repaints both controls.
  const select=q('.presetTools select');const option=[...select.options].find(o=>o.textContent.includes('Raw square lead'));
  select.value=option.value;select.onchange();await calm(20);assert(lit(1)==='Square'&&lit(2)==='Square','preset refresh');
  close();
 });
 // Finding things ---------------------------------------------------------------
 await test('Phase 22 · picker words, groups and the Master label',async()=>{
  await blank();
  const found=text=>{const s=$('content').querySelector('.fxSearch');s.value=text;s.oninput();return [...$('content').querySelectorAll('[data-plugin]')].map(b=>b.dataset.plugin);};
  $('add').click();
  for(const [text,id] of [['three oscillator','tripleOsc'],['osc','tripleOsc'],['3 osc','tripleOsc'],['strings','hexa'],['fm','hexa'],['six operator','hexa']])assert(found(text).includes(id),text+' finds '+found(text));
  found('');
  for(const id of ['heldSine','chime'])assert($('content').querySelector('[data-plugin='+id+']').dataset.group==='Advanced',id+' group');
  assert(!$('content').textContent.includes('3 osc'),'aliases are shown');close();
  effectMenu(null,1,0);
  for(const [text,id] of [['7-band','eq7'],['3-band','eq'],['sidechain','compressor2'],['duck','compressor2']])assert(found(text).includes(id),text+' finds '+found(text));
  close();
  const knob=$('masterLevel').querySelector('[role=slider]');
  assert(knob.title.startsWith('Master volume · affects export')&&knob.getAttribute('aria-label').startsWith('Master volume · affects export'),'label '+knob.getAttribute('aria-label')+' | '+knob.title);
  assert($('masterLevel').querySelector('.caps').textContent==='Master','visible label');
 });
 // W1 to W3 --------------------------------------------------------------------
 const wav=()=>encodeWav({length:24000,sampleRate:48000,numberOfChannels:2,getChannelData:()=>Float32Array.from({length:24000},(_,i)=>.4*Math.sin(i*.041))},16);
 await test('Phase 22 · W1 deleting the saved copy of the open project makes it unsaved',async()=>{
  await blank();setTempo(141);await saveProject();const saved=projectKey;assert(saved!=null&&!checkDirty(),'saved');
  await showProjects();await until(()=>button('Delete',$('content')),'project list');
  const row=[...$('content').querySelectorAll('.fileRow')].find(r=>r.textContent.includes('141 BPM'));assert(row,'row');
  press('Delete',row);press('Delete saved project');await until(()=>projectKey===null,'deletion');await calm(30);
  assert(checkDirty()&&$('saveNow').classList.contains('unsaved'),'still marked saved');close();
  $('newProject').click();await until(()=>title()==='New Project','new project');$('content').querySelector('.projectChoice').click();
  await until(()=>title()==='Unsaved changes','prompt');press('Cancel');await until(()=>!projectBusy&&!switchingProject&&!title(),'cancel');
  assert(Project.tempo===141,'the song was replaced');await saveProject();assert(!checkDirty()&&projectKey!=null,'save again');
 });
 await test('Phase 22 · W2 the usage list names this project\'s undo history',async()=>{
  await blank();const item=await library.add(await wav(),{name:'Undo me.wav',folder:'My Samples'});
  await installSample(item);travelHistory(false);await calm(30);assert(!Project.channels.some(c=>c.sampleId===item.id),'undo');
  const depth=Project.history.future.length;
  await deleteSample(item);
  assert([...$('content').querySelectorAll('li')].some(x=>x.textContent==='This project’s undo history'),'list '+$('content').textContent);
  assert(Project.history.future.length===depth,'history changed');close();
  await blank();await deleteSample(item);assert(!$('content').querySelector('li'),'a new project has no history');close();await library.remove(item.id);
 });
 await test('Phase 22 · W3 a requested backup is dated only when the user says the file arrived',async()=>{
  const item=await library.add(await wav(),{name:'Bank.wav',folder:'My Samples'}),notice=$('storageNotice');
  storageState.lastBackup=0;let sent=0;const before=storageState.lastBackup,arrived=()=>button('The file arrived',notice);
  setDownload(()=>sent++);
  try{
   assert(!arrived(),'button before a backup');await backupLibrary(null);
   assert(sent===1&&storageState.lastBackup===before&&backupDue()&&arrived(),'requested backup');
   arrived().click();await until(()=>storageState.lastBackup>0,'date');
   assert(!backupDue()&&!arrived()&&notice.hidden,'recorded');
   assert((await library.read('settings','lastBackup'))===storageState.lastBackup,'stored date');
  }finally{setDownload(null);await library.remove(item.id);}
 });
}
