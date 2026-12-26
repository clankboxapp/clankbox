// Phase 23.4: saving while a value is being typed, Convert on top of a note,
// random pad layers that ignore other channels, and the new defaults.
import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project,createProject,pianoNote,toDocument} from '../core/project.js';
import {engine,maxSchedulerLate,setMaxSchedulerLate} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {scheduleOnly} from './trace.js';
import {instrumentRegistry} from '../plugins.js';
import {library} from '../storage/library.js';
import {bowedId,starter} from '../core/starter.js';
import {addAudioClip} from '../ui/playlist.js';
import {installSample} from '../ui/browser.js';
import {sampleEditor} from '../ui/sampler.js';
import {commitEdit,travelHistory} from '../ui/history.js';
import {addChannel} from '../ui/rack.js';
import {setSelected} from '../ui/dock.js';
import {settings} from '../ui/instrument.js';
import {macroEditor} from '../ui/macros.js';
import {exportPanel} from '../ui/export.js';
import {addPads,closePads,padEditor} from '../ui/pads.js';
import {playlistVisible} from '../ui/playlist.js';
import {autosave,checkDirty,needsPrompt,projectBusy,projectKey,saveProject,switchingProject,writeProjectFile} from '../ui/projects.js';
import * as piano from '../ui/piano-roll.js';

export async function smallFixChecks({test,assert,nap,log,key,gesture,until,loadDocument,startPlaylistSnap}){
 const {roll}=piano,close=()=>{if($('dialog').open)$('dialog').close();};
 const button=(label,root)=>[...root.querySelectorAll('button')].find(b=>b.textContent.includes(label));
 const press=(label,root=$('dialog'))=>{const b=button(label,root);assert(b,'missing button '+label);b.click();};
 const title=()=>$('dialog').open?$('dialogTitle').textContent:'';
 const said=()=>$('toast').hidden?'':$('toast').textContent;
 const state=()=>JSON.stringify(toDocument(Project,'State',[]).project);
 const undo=()=>travelHistory(false);
 const blank=async()=>{
  close();document.activeElement?.blur?.();
  await loadDocument(toDocument(createProject(true),'Small',[]));close();
  Project.playlist.clips=[];Project.mode='pat';Project.loop=false;engine.sync();engine.invalidateScore();commitEdit('Set up');
 };

 // S1 ----------------------------------------------------------------------
 // Types like a keyboard does. Nothing is applied until Enter or a click elsewhere.
 const write=(input,text)=>{
  input.focus();input.select?.();document.execCommand('insertText',false,text);
  if(input.value!==text){input.value=text;input.dispatchEvent(new InputEvent('input',{bubbles:true}));}
  assert(document.activeElement===input&&input.value===text,'could not type '+text);return input;
 };
 const open=out=>{assert(out,'no number to click');out.click();const input=out.querySelector('input');assert(input,'no box');return input;};
 const menu=(node,label)=>{node.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:20,clientY:20}));press(label,$('menu'));};
 const first=()=>Project.channels[0],stored=async()=>library.read('projects',projectKey);
 const clean=async()=>{await blank();await saveProject('Typing',true);$('toast').hidden=true;assert(!checkDirty(),'not clean');};
 const ctrlS=async()=>{
  const {updated}=await stored();await nap(3);
  key('s',{ctrlKey:true},document.activeElement);
  for(let i=0;(await stored()).updated===updated;i++){assert(i<100,'Ctrl+S did not save');await nap(15);}
  await until(()=>said().startsWith('Saved'),'the message');await nap(0);
  return (await stored()).doc.project;
 };
 const knob=()=>{const c=Project.channels.find(c=>c.type==='tripleOsc');settings(c);return open([...$('content').querySelectorAll('.typed')].find(x=>/ level /i.test(x.title)||/Volume/.test(x.title)));};
 const addTriple=()=>{addChannel('tripleOsc');close();setSelected(first().id);};
 const triple=p=>p.channels.find(c=>c.type==='tripleOsc');
 const main={
  Tempo:{open:()=>$('tempo'),text:'144',get:p=>p.tempo,want:144},
  'the Master number':{open:()=>open($('gainRead')),text:'50%',get:p=>p.master.volume,want:.5},
  'an instrument knob':{before:addTriple,open:knob,text:'33%',get:p=>JSON.stringify(triple(p)),changed:true},
  'a channel name':{open:()=>{menu($('row'+first().id).querySelector('.left'),'Rename');return $('content').querySelector('input');},text:'Thump',get:p=>p.channels[0].name,want:'Thump'}
 };
 const start=async field=>{
  await blank();await field.before?.();await saveProject('Typing',true);$('toast').hidden=true;assert(!checkDirty(),'not clean');
  return write(field.open(),field.text);
 };
 for(const [name,field] of Object.entries(main)){
  await test('Phase 23.4 · S1 Ctrl+S saves what is being typed in '+name,async()=>{
   await blank();const input=await start(field),old=field.get(Project),before=state(),past=Project.history.past.length;
   assert(input.isConnected&&field.get((await stored()).doc.project)===old,'applied before Ctrl+S');
   const counted=needsPrompt()&&$('saveNow').classList.contains('unsaved');
   const saved=field.get(await ctrlS()),now=field.get(Project);
   assert(field.changed?saved!==old:saved===field.want,'typed '+field.text+', saved '+String(saved).slice(0,80));
   assert(counted,'a typed value did not count as unsaved');
   assert(saved===now&&!checkDirty(),'the song and the saved copy differ');
   assert(Project.history.past.length===past+1,'undo steps '+(Project.history.past.length-past));
   document.activeElement.blur();close();await nap(0);
   assert(Project.history.past.length===past+1&&field.get(Project)===now,'leaving the box changed the song again');
   undo();assert(field.get(Project)===old&&state()===before,'one Undo');
  });
  await test('Phase 23.4 · S1 Escape still cancels typing in '+name,async()=>{
   await blank();const input=await start(field),old=field.get(Project),past=Project.history.past.length;
   key('Escape',{},input);if(name==='a channel name')close();
   await until(()=>document.activeElement!==input,'the box to close');await nap(300);
   assert(field.get(Project)===old&&Project.history.past.length===past,'Escape applied '+field.get(Project));
   assert(!checkDirty()&&!$('saveNow').classList.contains('unsaved'),'still counts as unsaved');close();
   assert(field.get(await ctrlS())===old,'the cancelled value was saved');
  });
 }
 // Every other box that edits the song.
 const c0=()=>first(),valueBox=()=>document.querySelector('.valueBox[open] input');
 const note=()=>{const n=pianoNote(60,2,1,.8);Project.patterns[0].notes[c0().id].push(n);piano.openRoll(c0());piano.notesChanged();commitEdit('Set up');piano.drawRoll();};
 const x=t=>roll.gutter+t*roll.step-piano.timeScroll.scrollLeft,y=k=>roll.ruler+(127-k+.5)*roll.h-piano.pitchScroll.scrollTop;
 const editNote=()=>{const r=$('pianoCanvas').getBoundingClientRect();$('pianoCanvas').dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true,clientX:r.left+x(2.4),clientY:r.top+y(60)}));assert(title().startsWith('Note'),'note dialog '+title());return $('content').querySelector('[name=start]');};
 const withPads=async()=>{await addPads();close();closePads();commitEdit('Set up');};
 const pads=p=>p.channels.find(c=>c.type==='drumPads');
 const sampler=async()=>{await installSample(starter.get(bowedId));close();},bowed=p=>p.channels.find(c=>c.zones?.length);
 const inSampler=find=>()=>{sampleEditor(bowed(Project));for(const d of $('content').querySelectorAll('details'))d.open=true;return $('content').querySelector(find);};
 const more={
  'the root of a sampler zone':{before:sampler,open:inSampler('.zones tbody [title="MIDI root"]'),text:'49',get:p=>bowed(p).zones[0].root,want:49},
  'the gate length of a sampler':{before:async()=>{await sampler();bowed(Project).loop=true;commitEdit('Loop');},open:inSampler('[title^="Gate length"]'),text:'7',get:p=>bowed(p).gateSteps,want:7},
  'the start of a sample':{before:sampler,open:inSampler('[title$="in seconds"]'),text:'0.05',get:p=>bowed(p).start,want:.05},
  'the tempo of an audio clip':{before:async()=>{playlistVisible(true);await addAudioClip(bowedId,2,0);},open:()=>{$('clipTempo').click();return $('content').querySelector('[type=number]');},text:'95',get:p=>p.playlist.clips.find(c=>c.type==='audio').sourceBpm,want:95},
  'the name of a six-operator patch':{before:()=>{addChannel('hexa');close();},open:()=>{settings(Project.channels.find(c=>c.type==='hexa'));$('content').querySelector('[data-tab=main]').click();return $('content').querySelector('[data-info=name]');},text:'Glass',get:p=>p.channels.find(c=>c.type==='hexa').info.name,want:'Glass'},
  'the start of a note':{before:note,open:editNote,text:'5',get:p=>p.patterns[0].notes[p.channels[0].id][0].start,want:5},
  // The box left behind counts too, not only the one with the cursor.
  'the start of a note, then Tab':{before:note,open:editNote,text:'5',then:()=>$('content').querySelector('[name=length]').focus(),get:p=>p.patterns[0].notes[p.channels[0].id][0].start,want:5},
  'a pattern name':{open:()=>{$('patterns').click();press('Rename pattern',$('menu'));return $('content').querySelector('input');},text:'Verse',get:p=>p.patterns[0].name,want:'Verse'},
  'a pad name':{before:withPads,open:()=>{padEditor(pads(Project));return document.querySelector('.padName input');},text:'Boom',get:p=>pads(p).kit.pads.map(x=>x.name).join(),has:'Boom'},
  'a macro name':{before:()=>{macroEditor(c0());press('Add macro');close();},open:()=>{macroEditor(c0());return $('content').querySelector('[title="Macro name"]');},text:'Bite',get:p=>p.channels[0].macros[0].name,want:'Bite'},
  'a track name':{before:()=>playlistVisible(true),open:()=>{$('trackTitles').firstChild.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));return $('content').querySelector('input');},text:'Drums',get:p=>p.playlist.tracks[0].name,want:'Drums'},
  'the Type value box':{open:()=>{const k=$('masterFader');k.focus();k.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));return valueBox();},text:'40%',get:p=>p.master.volume,want:.4}
 };
 for(const [name,field] of Object.entries(more))await test('Phase 23.4 · S1 Ctrl+S saves '+name,async()=>{
  try{
   await start(field);field.then?.();const old=field.get(Project),counted=needsPrompt();
   const saved=field.get(await ctrlS());
   assert(field.has?saved.includes(field.has):saved===field.want,'typed '+field.text+', saved '+saved);assert(counted,'did not count as unsaved');
   valueBox()?.closest('dialog').close();close();undo();assert(field.get(Project)===old,'one Undo gives '+field.get(Project));
  }finally{valueBox()?.closest('dialog').close();close();closePads();playlistVisible(false);}
 });
 await test('Phase 23.4 · S1 every other way out applies the value first',async()=>{
  const type=async(field=main.Tempo)=>{await start(field);};
  const settled=()=>until(()=>!switchingProject&&!projectBusy&&!$('dialog').open,'project switch');
  for(const [name,field] of [['Tempo',main.Tempo],['Master',main['the Master number']]]){
   const good=p=>field.get(p)===field.want;
   await type(field);let blob;await writeProjectFile('Typed',null,b=>{blob=b;});
   assert(good(JSON.parse(await blob.text()).project),name+': Save to file');
   await type(field);$('exportNow').click();assert(good(Project),name+': Export');close();
   await type(field);exportPanel();assert(good(Project),name+': the export panel');close();
   for(const id of ['newProject','openProject','projects']){await type(field);$(id).click();await nap(0);assert(good(Project),name+': '+id);close();}
   // Then the switch asks, because the applied value is not saved.
   await type(field);$('newProject').click();press('Blank');await calm(40);
   assert(title()==='Unsaved changes',name+': switched without asking, '+title());
   const key=projectKey;press('Save');await settled();
   assert(good((await library.read('projects',key)).doc.project),name+': Save while switching');
  }
 });
 await test('Phase 23.4 · S1 autosave applies nothing while someone is typing',async()=>{
  for(const name of ['Tempo','the Master number']){
   const field=main[name],input=await start(field),old=field.get(Project);
   await library.write(['sessions'],s=>s('sessions').clear());
   await autosave(true,true);
   assert(document.activeElement===input&&input.value===field.text&&field.get(Project)===old,name+' was applied or lost');
   assert(needsPrompt()&&$('saveNow').classList.contains('unsaved'),name+' counts as saved');
   const record=await library.read('sessions','last');
   assert(field.get(record.doc.project)===old&&record.state==='saved',name+' recovery copy '+record.state);
   key('Escape',{},input);assert(!needsPrompt(),name+' after Escape');
  }
 });
 await test('Phase 23.4 · S1 an unreadable value follows the rule for Enter',async()=>{
  await start({...main.Tempo,text:'144'});$('tempo').value='';$('tempo').dispatchEvent(new InputEvent('input',{bubbles:true}));
  assert((await ctrlS()).tempo===120&&$('tempo').value==='120','Tempo '+$('tempo').value);
  const input=await start({...main['the Master number'],text:'loud'}),old=Project.master.volume;
  assert((await ctrlS()).master.volume===old&&Project.master.volume===old,'the Master number');
  assert(input.isConnected&&input.classList.contains('invalid')&&input.value==='loud','the box did not stay open');
  assert(needsPrompt(),'the open box counts as saved');key('Escape',{},input);assert(!needsPrompt(),'after Escape');
  // The library search and the name of a preset are not part of the song.
  await clean();write($('search'),'kick');assert(!needsPrompt(),'the search box counts as an edit');write($('search'),'');$('search').blur();
 });

 // S6 ----------------------------------------------------------------------
 const p=()=>Project.patterns[0],steps=()=>p().tracks[c0().id],notes=()=>p().notes[c0().id];
 const starts=()=>notes().map(n=>n.key+'@'+n.start).join(),on=()=>steps().flatMap((s,i)=>s.on?[i]:[]).join();
 const convert=()=>{$('rollActions').click();press('Convert',$('menu'));};
 const together=async(list,held)=>{
  await blank();for(const i of list)Object.assign(steps()[i],{on:true});for(const [k,t] of held)notes().push(pianoNote(k,t,1,.8));
  engine.sync();piano.openRoll(c0());roll.selection.clear();commitEdit('Set up');$('toast').hidden=true;
 };
 await test('Phase 23.4 · S6 Convert asks before it puts a note on top of another',async()=>{
  for(const [list,held,text,all] of [
   [[2,5],[[60,2]],/1 step has a note in the same place\. Both play now, so it sounds louder\./,'60@2,60@2,60@5'],
   [[2,5],[[60,2],[60,5]],/2 steps have a note in the same place\. Both play now, so they sound louder\./,'60@2,60@5,60@2,60@5']
  ]){
   await together(list,held);const before=state(),past=Project.history.past.length;
   const ask=()=>{convert();assert($('dialog').open&&text.test($('content').textContent),'did not ask: '+$('content').textContent+' '+said());};
   ask();press('Cancel');assert(!$('dialog').open&&state()===before&&Project.history.past.length===past&&!said(),'Cancel changed something');
   ask();press('Convert anyway');assert(!on()&&starts()===all,'all gave '+on()+' / '+starts());
   undo();assert(state()===before,'undo after all');
  }
  // Another key or another place is no reason to ask.
  await together([2],[[61,2],[60,2.5]]);convert();assert(!$('dialog').open&&starts()==='61@2,60@2.5,60@2','asked without a reason');
 });

 // W13 ---------------------------------------------------------------------
 const pads4=async()=>{
  await blank();song??=await (async()=>{
   await withPads();const c=pads(Project),pad=c.kit.pads.find(x=>x.key===60),sound=c.kit.pads.find(x=>x.layers.length).layers[0];
   pad.layers=[0,1,2,3].map(()=>({...sound}));pad.random='Random';
   for(let i=0;i<16;i++){Project.patterns[0].tracks[first().id][i].on=true;Object.assign(Project.patterns[0].tracks[c.id][i],{on:true,pitch:0});}
   for(let i=0;i<8;i++)Project.patterns[0].notes[c.id].push(pianoNote(60,i*2+.5,.5,.8));
   return toDocument(Project,'Pads',[]);
  })();
  await loadDocument(song);close();engine.sync();engine.invalidateScore();
 };
 let song;
 const layers=async run=>{
  const proto=instrumentRegistry.drumPads.class.prototype,real=proto.choose,got=[];
  proto.choose=function(...args){const v=real.apply(this,args);got.push([this.channel.id,v[0]]);return v;};
  try{await run();}finally{proto.choose=real;}
  return got;
 };
 const picks=async()=>{const id=pads(Project).id;return (await layers(()=>scheduleOnly('pattern'))).filter(x=>x[0]===id).map(x=>x[1]).join('');};
 await test('Phase 23.4 · W13 no other channel changes the layer a Random pad plays',async()=>{
  for(const mode of ['Random','Random without repeat']){
   const set=()=>{pads(Project).kit.pads.find(x=>x.key===60).random=mode;};
   await pads4();set();const expected=await picks(),got={};
   assert(expected.length===24&&new Set(expected).size===4,'picks '+expected);
   for(const [name,change] of Object.entries({
    muted:()=>first().mute=true,'one step off':()=>Project.patterns[0].tracks[first().id][3].on=false,
    'another channel plays':()=>{for(const s of Project.patterns[0].tracks[Project.channels[1].id])s.on=true;},
    'moved in the rack':()=>Project.channels.reverse(),
    deleted:()=>{const c=first();Project.channels=Project.channels.filter(x=>x!==c);delete Project.patterns[0].tracks[c.id];delete Project.patterns[0].notes[c.id];}
   })){await pads4();set();change();engine.sync();engine.invalidateScore();got[name]=await picks();}
   log('Phase 23.4 '+mode+' layers of 16 steps and 8 notes',expected);
   assert(Object.values(got).every(x=>x===expected),mode+' expected '+expected+', got '+JSON.stringify(got));
  }
 });
 await test('Phase 23.4 · W13 live playback picks the layers of the export, evenly',async()=>{
  await pads4();const expected=await picks(),id=pads(Project).id;
  // After a freeze longer than its look-ahead, playback skips what it missed.
  // Only then is the pattern played again.
  let live='',late=0;const worst=maxSchedulerLate;
  for(let i=0;i<3;i++){
   setMaxSchedulerLate(0);
   live=(await layers(async()=>{engine.halt();engine.position=0;engine.play();await until(()=>!engine.playing,'the end of the pattern');})).filter(x=>x[0]===id).map(x=>x[1]).join('');
   late=maxSchedulerLate;if(live===expected||late<60)break;
   log('Phase 23.4 the page froze while playing, ms',late);
  }
  setMaxSchedulerLate(Math.max(worst,late));
  assert(live===expected,'export '+expected+', live '+live);
  const pad=pads(Project).kit.pads.findIndex(x=>x.key===60),inst=engine.instruments.get(id),count=[0,0,0,0];
  engine.scheduling=true;
  try{for(let i=0;i<4000;i++){engine.eventPlace=[i*4096,1,0,id,0,i%16];count[inst.choose(pad,.8,i)[0]]++;}}finally{engine.scheduling=false;inst.picks.clear();}
  log('Phase 23.4 share of four Random layers in 4000 hits',...count.map(n=>n/4000));
  assert(count.every(n=>n>880&&n<1120),'shares '+count);
 });

 // Defaults ----------------------------------------------------------------
 await test('Phase 23.4 · a new Blank has the current Limiter, and quiet sound passes it unchanged',async()=>{
  const fresh=createProject(true),demo=createProject(),slot=fresh.master.slots[0];
  assert(slot.type==='limiter2'&&slot.values.threshold>=slot.values.ceiling,'Blank starts with '+slot.type);
  assert(demo.master.slots[0].type==='limiter','Night Shift changed');
  const render=async(off,volume)=>{
   await blank();addTriple();Project.tempo=120;const [kick]=Project.channels,lead=triple(Project),track=Project.patterns[0].tracks;
   for(const i of [0,4,8,12])track[kick.id][i].on=true;for(const i of [0,3,6,10,14])Object.assign(track[lead.id][i],{on:true,pitch:i%2?7:0});
   if(volume)Project.master.volume=volume;Project.master.slots[0].bypass=off;engine.sync();engine.invalidateScore();
   const b=await renderAudio('pattern',1);let sum=0,peak=0;const data=[0,1].map(i=>b.getChannelData(i).slice());
   for(const d of data)for(const v of d){sum+=v*v;peak=Math.max(peak,Math.abs(v));}
   return {data,rms:10*Math.log10(sum/2/b.length),peak:20*Math.log10(peak)};
  };
  const now=await render(false);
  log('Phase 23.4 Blank with a kick and a Triple Osc: dBFS RMS and peak',now.rms,now.peak);
  // Until Phase 27.8 Chrome had its own, −20.6 and −5.2, because its Kicks began at another point of their wave (W33).
  assert(Math.abs(now.rms-RMS)<.05&&Math.abs(now.peak-PEAK)<.15,'RMS '+now.rms+', peak '+now.peak);
  const quiet=await render(false,.2),dry=await render(true,.2),delay=Math.round(.004*engine.ctx.sampleRate);
  assert(quiet.peak<-1,'too loud for the check '+quiet.peak);
  let worst=1;for(let d=0;d<=delay;d+=delay){let e=0;for(let i=delay;i<dry.data[0].length-delay;i++)e=Math.max(e,Math.abs(quiet.data[0][i]-dry.data[0][i-d]));worst=Math.min(worst,e);}
  log('Phase 23.4 Limiter below its ceiling, largest difference',worst);assert(worst<1e-6,'changed the sound by '+worst);
  await loadDocument(toDocument(demo,'Kept',[]));assert(Project.master.slots[0].type==='limiter','a saved Classic limiter was replaced');
 });
 await test('Phase 23.4 · the first note is one step long at every Snap and zoom',async()=>{
  const canvas=$('pianoCanvas'),snap=$('noteSnap').value;
  const draw=(t,k=64)=>{const n=notes().length;gesture(canvas,[x(t)+2,y(k)],[x(t)+2,y(k)]);assert(notes().length===n+1,'no note at '+t);return notes().at(-1);};
  try{
   for(const [value,zoom] of [['line',.4],['line',1],['line',3],['0.25',1],['4',1],['0',1]]){
    await blank();piano.openRoll(c0());$('drawNotes').click();$('chord').value='Single';$('magnet').checked=false;
    roll.lastLength=null;roll.zoom=zoom;$('noteSnap').value=value;piano.drawRoll();await nap(20);piano.timeScroll.scrollLeft=0;piano.drawRoll();
    const n=draw(4);assert(n.length===1,'Snap '+value+' at zoom '+zoom+': '+n.length);
   }
   $('noteSnap').value='0.5';piano.drawRoll();const a=draw(8.5);assert(a.start===8.5,'the start ignores Snap '+a.start);
   notes().length=0;const n=pianoNote(64,2,1,.8);notes().push(n);piano.notesChanged();piano.drawRoll();
   gesture(canvas,[x(3)-2,y(64)],[x(3)-2+roll.step*1.5,y(64)]);assert(n.length===2.5,'resized to '+n.length);
   assert(draw(8,66).length===2.5,'the last length is not remembered');
  }finally{$('noteSnap').value=snap;roll.lastLength=null;roll.zoom=1;}
 });
 await test('Phase 23.4 · Timeline Snap starts on Bar and Piano roll Snap on Line',async()=>{
  assert(startPlaylistSnap==='bar','Timeline Snap starts on '+startPlaylistSnap);
  assert([...$('clipSnap').options].find(o=>o.defaultSelected)?.value==='bar'&&$('noteSnap').options[0].value==='line','defaults');
 });
 await blank();$('toast').hidden=true;
}
const [RMS,PEAK]=[-20.67,-5.91];
