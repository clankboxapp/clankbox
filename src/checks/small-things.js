// Phase 25.5: MIDI step length, controls that do nothing, the kick for a
// sidechain, the pane that gets the keyboard, the FX button and Custom shapes.
import {$} from '../ui/dom.js';
import {Project,createProject,makeFx,newId,pianoNote,toDocument} from '../core/project.js';
import {effectTarget,newAutomation,targetId,targetInfo} from '../core/automation.js';
import {cycleSamples,makeCycle} from '../core/cycles.js';
import {engine} from '../engine/audio-engine.js';
import {patternMidi} from '../engine/export.js';
import {automationEditor} from '../ui/automation.js';
import {current,dockNames,paneActive,setSelected,showDock} from '../ui/dock.js';
import {channelSettings} from '../ui/oscillators.js';
import {commitEdit,travelHistory} from '../ui/history.js';
import {macroEditor} from '../ui/macros.js';
import {channelFX,mixView,mixerVisible,putEffect,renderMixer} from '../ui/mixer.js';
import {arrangement} from '../ui/playlist.js';
import {patternHere,roll} from '../ui/piano-roll.js';
import {addChannel,routeChannel} from '../ui/rack.js';

export async function smallThingsChecks({test,assert,nap,log,key,until,verify,loadDocument}){
 const close=()=>{if($('dialog').open)$('dialog').close();$('menu').hidden=true;};
 const state=()=>JSON.stringify(toDocument(Project,'State',[]).project);
 const undo=()=>travelHistory(false);
 const blank=async()=>{
  close();document.activeElement?.blur?.();
  await loadDocument(toDocument(createProject(true),'Small',[]));close();
  Project.playlist.clips=[];Project.mode='pat';Project.loop=false;engine.sync();engine.invalidateScore();commitEdit('Set up');
 };
 const pick=(input,value)=>{input.value=value;input.dispatchEvent(new Event('change',{bubbles:true}));};

 // W6 ----------------------------------------------------------------------
 // Notes of a MIDI file as [key, start, length] in ticks.
 const midiNotes=async()=>{
  const bytes=new Uint8Array(await patternMidi().arrayBuffer()),notes=[],open=new Map();
  let i=22,at=0;
  while(i<bytes.length){
   let wait=0;do wait=wait*128+(bytes[i]&127);while(bytes[i++]&128);
   at+=wait;const status=bytes[i++];
   if(status===255){i+=2+bytes[i+1];continue;}
   const id=(status&15)+' '+bytes[i];
   if(status>>4===9)open.set(id,at);else notes.push([bytes[i],open.get(id),at-open.get(id)]);
   i+=2;
  }
  return notes;
 };
 await test('Phase 25.5 · W6 a step in Pattern MIDI lasts as long as it sounds',async()=>{
  await blank();Project.tempo=120;Project.swing=0;engine.sync();
  const step=(c,i)=>{patternHere().tracks[c.id][i].on=true;};
  const alone=async(type,at=0,set={})=>{
   for(const t of Object.values(patternHere().tracks))for(const s of t)s.on=false;
   addChannel(type);close();const c=Project.channels.at(-1);Object.assign(c,set);engine.sync();step(c,at);
   const notes=await midiNotes();return notes;
  };
  for(const type of ['tripleOsc','fmDuo','hexa']){
   const [[,start,length]]=await alone(type);assert(start===0&&length===461,type+' '+length);
  }
  const [[,start,cut]]=await alone('tripleOsc',14);assert(start===1680&&cut===240,'pattern end '+cut);
  // What keeps its length: drums, samplers and the one step of the other synth.
  for(const [type,want,set] of [['kick',120],['synth',120],['sampler',300,{mode:'gate',gateSteps:2.5}]]){
   const got=await alone(type,0,set);assert(got[0][2]===want,type+' '+got[0][2]);
  }
  const osc=Project.channels.find(c=>c.type==='tripleOsc'),kick=Project.channels.find(c=>c.type==='kick');
  const layered=(await alone('layer',0,{targets:[osc.id,kick.id]})).map(n=>n[2]).sort();
  assert(String(layered)==='120,461','layer '+layered);
  // A drawn note still has the length it shows.
  for(const t of Object.values(patternHere().tracks))for(const s of t)s.on=false;
  patternHere().notes[osc.id]=[pianoNote(60,0,2)];assert((await midiNotes())[0][2]===240,'note');
 });

 // Q1 ----------------------------------------------------------------------
 await test('Phase 25.5 · Q1 a synced Delay dims Time and offers no automation for it',async()=>{
  await blank();mixerVisible(true);putEffect(3,0,'delay');
  const fx=()=>Project.mixer[2].slots[0],cell=()=>$('mixDetail').querySelector('.fxPanel [aria-label=Time]').closest('.control');
  const sync=()=>$('mixDetail').querySelector('.fxPanel select[aria-label=Sync]');
  const offered=()=>{
   cell().querySelector('[role=slider]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:9,clientY:9}));
   const yes=$('menu').textContent.includes('Create automation');$('menu').hidden=true;return yes;
  };
  const listed=()=>{
   macroEditor(Project.channels[0]);const list=[...$('content').querySelectorAll('.macroMap option')].map(o=>o.textContent);close();
   return list.filter(t=>/Delay · Time/.test(t));
  };
  try{
   const c=Project.channels[0];c.macros=[{id:newId(),name:'M',value:.5,mappings:[{target:{kind:'strip',id:1,pluginId:null,key:'volume'},min:0,max:1,invert:false}]}];
   if(!targetInfo(c.macros[0].mappings[0].target,Project))c.macros[0].mappings=[];
   assert(fx().values.sync!=='Free','starts synced');
   assert(cell().classList.contains('unused')&&/Sync/.test(cell().textContent)&&/Free/.test(cell().textContent),'reason: '+cell().textContent);
   assert(!offered(),'automation offered while synced');assert(!listed().length,'macro target offered while synced');
   sync().focus();pick(sync(),'Free');
   assert(!cell().classList.contains('unused')&&offered(),'free Time');assert(document.activeElement===sync(),'focus kept');
   // Automation made while free stays, and says when it has no effect.
   const target=effectTarget(fx(),'time'),clip=newAutomation(newId(),target,0,0,16,.5);Project.playlist.clips=[clip];
   c.macros[0].mappings=[{target:{...target},min:0,max:1,invert:false}];commitEdit('Add automation');
   assert(!targetInfo(target,Project).idle,'idle while free');
   const saved=JSON.stringify(Project.playlist.clips);pick(sync(),'1/8');
   assert(JSON.stringify(Project.playlist.clips)===saved&&/Sync/.test(targetInfo(target,Project).idle),'kept and marked');
   assert(listed().some(t=>/no effect/i.test(t)),'mapped control marked');
   automationEditor(Project.playlist.clips[0]);assert(/no effect/i.test($('dialog').textContent),'editor says so');close();
   await verify('Free again',()=>pick(sync(),'Free'));
  }finally{close();mixerVisible(false);}
 });

 // Q2 ----------------------------------------------------------------------
 await test('Phase 25.5 · Q2 Kick sidechain says what it hears and can give the kick its own insert',async()=>{
  await loadDocument(toDocument(createProject(),'Kick',[]));close();
  mixerVisible(true);
  try{
   const drums=Project.channels.filter(c=>c.route===1);assert(drums.length>1&&drums[0].type==='kick','the start song shares Insert 1');
   const strip=Project.mixer.find(s=>s.id>1&&Project.channels.some(c=>c.route===s.id)).id,slot=Project.mixer[strip-1].slots.findIndex(f=>!f);
   const line=()=>$('mixDetail').querySelector('.keyNote'),kick=()=>Project.channels.find(c=>c.type==='kick');
   putEffect(strip,slot,'compressor2');assert(!line(),'nothing before the preset');
   const presets=$('mixDetail').querySelector('.presetTools select');
   pick(presets,[...presets.options].find(o=>o.text==='Kick sidechain').value);
   const names=drums.map(c=>c.name),want='Listening to Insert 1: '+(names.length>3?names.slice(0,3).join(', ')+' and '+(names.length-3)+' more':names.slice(0,-1).join(', ')+' and '+names.at(-1))+'.';
   assert(line()?.textContent.startsWith(want),'line: '+line()?.textContent+' / '+want);
   assert(kick().route===1,'changed before the button');
   log('Phase 25.5 kick line',line().textContent);
   const before=state(),others=JSON.stringify(Project.channels.filter(c=>c!==kick()));
   line().querySelector('button').click();
   const route=kick().route,fx=Project.mixer[strip-1].slots[slot];
   assert(route>1&&Project.channels.filter(c=>c.route===route).length===1&&fx.values.sidechain==='Insert '+route,'moved to '+route);
   assert(JSON.stringify(Project.channels.filter(c=>c!==kick()))===others&&!line(),'only the kick moves');
   undo();assert(state()===before,'one undo');assert(line(),'the line returns');
  }finally{engine.halt();mixerVisible(false);}
 });

 // Q3 ----------------------------------------------------------------------
 await test('Phase 25.5 · Q3 the Pitch envelope says why it is dimmed',async()=>{
  await blank();addChannel('tripleOsc');close();const c=current();c.envelopeOn='Off';channelSettings(c);
  const view=[...$('content').querySelectorAll('.envelopeView')].find(v=>v.querySelector('h3').textContent.startsWith('Pitch')),note=()=>view.querySelector('.groupNote');
  assert(view.classList.contains('groupOff')&&!note()?.hidden&&/Volume envelope/.test(note()?.textContent),'no reason: '+note()?.textContent);
  assert(getComputedStyle(note()).opacity==='1','the reason itself is dimmed');
  pick($('content').querySelector('[data-param=envelopeOn] select'),'On');
  assert(!view.classList.contains('groupOff')&&note().hidden,'still dimmed');close();
 });

 // Q8 ----------------------------------------------------------------------
 await test('Phase 25.5 · Q8 the marked pane is the one that gets the keyboard',async()=>{
  await blank();const c=Project.channels[0];setSelected(c.id);
  const marked=()=>Object.keys(dockNames).filter(id=>{const h=$(id).querySelector('h2');return !$(id).hidden&&getComputedStyle(h,'::after').content.includes('Shortcuts');});
  // Tab moves the keyboard to a control in the other pane.
  const tabTo=node=>{document.activeElement?.blur();document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',code:'Tab',bubbles:true,cancelable:true}));node.focus();if(!document.hasFocus())node.dispatchEvent(new FocusEvent('focusin',{bubbles:true}));};
  const note=()=>pianoNote(60,0,1);
  try{
   for(const mode of ['rows','cols'])for(const [first,second] of [['rack','roll'],['roll','arrange'],['arrange','mixer'],['mixer','rack']]){
    showDock({mode,first,second,active:first});await nap(30);
    for(const [id,how] of [[second,'click'],[first,'click'],[second,'tab'],[first,'tab']]){
     patternHere().notes[c.id]=[note()];roll.selection=new Set();
     const heading=$(id).querySelector('.heading'),control=[...$(id).querySelectorAll('button')].find(b=>b.offsetWidth&&!b.disabled);
     if(how==='click')heading.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:1,button:0}));else tabTo(control);
     assert(paneActive(id)&&String(marked())===id,[mode,how,id,'active '+['rack','roll','arrange','mixer'].filter(paneActive),'marked '+marked()].join(' '));
     // Ctrl+A goes to the marked pane and to no other.
     arrangement.selected.clear();roll.selection.clear();Project.playlist.clips=[{...newAutomation(newId(),effectTarget(makeFx('delay'),'mix'),0,0,16,.5)}];
     key('a',{ctrlKey:true},document.activeElement);
     assert((arrangement.selected.size>0)===(id==='arrange')&&(roll.selection.size>0)===(id==='roll'),mode+' '+how+' '+id+' Ctrl+A');
    }
   }
   showDock({mode:'single',first:'rack',second:'roll',active:'rack'});assert(!marked().length,'one pane needs no mark');
  }finally{Project.playlist.clips=[];patternHere().notes[c.id]=[];showDock({mode:'single',first:'rack',second:'roll',active:'rack'});}
 });

 // Q9 ----------------------------------------------------------------------
 await test('Phase 25.5 · Q9 the FX button keeps the strip and its effects in view',async()=>{
  await blank();const c=Project.channels[0];
  const inside=(node,box)=>{const a=node.getBoundingClientRect(),b=box.getBoundingClientRect();return a.width>0&&a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.top+20<=b.bottom;};
  try{
   for(const mode of ['single','rows','cols'])for(const id of [1,9,16]){
    showDock({mode,first:'rack',second:'roll',active:'rack'});routeChannel(c,id);putEffect(id,0,'delay');putEffect(0,0,'eq');
    mixView.id=0;$('mixScroll').scrollLeft=0;renderMixer();
    channelFX(c);
    for(const when of ['at once','after a redraw']){
     const strip=$('mixStrip'+id),slots=$('mixDetail').querySelector('.fxSlots');
     assert(mixView.id===id&&inside(strip,$('mixScroll'))&&inside(strip,$('dock')),[mode,id,when,'strip hidden'].join(' '));
     assert(inside(slots.firstChild,$('mixDetail'))&&inside(slots.firstChild,$('dock')),[mode,id,when,'effects hidden'].join(' '));
     await nap(60);
    }
    // The same button again, after scrolling away.
    $('mixScroll').scrollLeft=id===16?0:9999;$('mixDetail').scrollTop=9999;channelFX(c);
    assert(inside($('mixStrip'+id),$('mixScroll'))&&inside($('mixDetail').querySelector('.fxSlots').firstChild,$('mixDetail')),[mode,id,'second press'].join(' '));
   }
  }finally{showDock({mode:'single',first:'rack',second:'roll',active:'rack'});}
 });

 // Q10 ---------------------------------------------------------------------
 await test('Phase 25.5 · Q10 a Custom shape skips silence at the start',async()=>{
  const wave=Float32Array.from({length:600},(_,i)=>Math.sin(i/600*2*Math.PI)+.4*Math.sin(i/200*2*Math.PI+1));
  const at=(lead,tail=0,level=1)=>{const x=new Float32Array(lead+600+tail);x.set(wave.map(v=>v*level),lead);return [x];};
  const plain=makeCycle('A',at(0));
  for(const lead of [2000,30000,200000])assert(makeCycle('A',at(lead))===plain,'after '+lead+' frames of silence');
  assert(makeCycle('A',at(30000,30000))===plain,'silence after the sound');
  const hiss=at(30000);for(let i=0;i<30000;i++)hiss[0][i]=1e-4*Math.sin(i*1.7);
  assert(makeCycle('A',hiss)===plain,'faint noise before the sound');
  // A short flat start is part of the shape.
  const pulse=Float32Array.from({length:1024},(_,i)=>i<512?0:Math.sin(i/512*2*Math.PI)),flat=cycleSamples(makeCycle('A',[pulse]));
  assert(flat.slice(20,490).every(v=>Math.abs(v)<.02)&&flat.slice(520).some(v=>v>.9),'a short flat start was cut');
  let error='';try{makeCycle('A',[new Float32Array(50000)]);}catch(e){error=e.message;}
  assert(/nothing|silent/i.test(error)&&/another/i.test(error),'message '+error);
 });
 await test('Clankbox 1.1 · a second press on the button of a menu closes it, with the mouse and with the keyboard',async()=>{
  const menu=$('menu'),down=n=>n.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,pointerId:1})),press=n=>{down(n);n.click();},names=['tools','patterns','rollActions','clipActions','libraryMenu'],wrong=[];
  for(const id of names){
   const button=$(id);menu.hidden=true;down(document.body);press(button);const opens=!menu.hidden;press(button);const closes=menu.hidden;press(button);const again=!menu.hidden;
   // A key has no press before it.
   button.click();const key=menu.hidden;button.click();const keyAgain=!menu.hidden;
   // A press on another button opens its own menu at once, and so does the first one after a press beside it.
   const other=$(names[(names.indexOf(id)+1)%names.length]);press(other);const next=!menu.hidden;down(document.body);const beside=menu.hidden;press(button);const back=!menu.hidden;
   if(![opens,closes,again,key,keyAgain,next,beside,back].every(Boolean))wrong.push(id+' '+[opens,closes,again,key,keyAgain,next,beside,back]);
   menu.hidden=true;down(document.body);
  }
  assert(!wrong.length,wrong.join(' | '));
 });
}
