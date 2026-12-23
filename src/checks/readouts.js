import {$} from '../ui/dom.js';
import {Project,createProject,toDocument,newId} from '../core/project.js';
import {channelTarget,newAutomation,stripTarget} from '../core/automation.js';
import {MASTER_LEVEL} from '../core/limits.js';
import {effectTypes,plugins} from '../core/registry.js';
import {engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {settings} from '../ui/instrument.js';
import {automationEditor} from '../ui/automation.js';
import {macroEditor} from '../ui/macros.js';
import {addChannel} from '../ui/rack.js';
import {addPads,closePads} from '../ui/pads.js';
import {mixerVisible,putEffect,selectStrip} from '../ui/mixer.js';
import {installSample} from '../ui/browser.js';
import {library} from '../storage/library.js';
import {playlistVisible} from '../ui/playlist.js';
import {openRoll} from '../ui/piano-roll.js';
import {masterFader,masterKnob} from '../ui/transport.js';
import {channelSettings} from '../ui/oscillators.js';
import {travelHistory} from '../ui/history.js';
import {flushWheel} from '../ui/controls.js';
import {peakOf,rmsOf,toDb} from './dynamics.js';

// Displays that only report the sound or the position. No control sets them.
const passive='.mixPeak,.dynMeter,#songDuration,#clip,#latency,#position,#dynLamp,#toast,#tip,#status,.sampleTransport,select,button,canvas,[title^="Drag or scroll to change tempo"]';
const valueText=/^(Center|[+−-]?(\d+(\.\d+)?|∞)\s?(dB|%( [LR])?|k?Hz|m?s|st|ct|oct|°|×|BPM|bits?))$/;
export async function readoutChecks({test,assert,nap,log,key,loadDocument}){
 const click=(out,text,how='Enter')=>{
  out.click();const input=out.querySelector('input');
  assert(input&&input===document.activeElement,'no text box');
  if(text!==undefined)input.value=text;
  key(how,{},input);return input;
 };
 const demo=()=>loadDocument(toDocument(createProject(),'Readouts',[]));
 await test('Phase 19.1 · every visible number opens a text box',async()=>{
  await demo();
  const failed=new Set(),seen=new Set();let count=0;
  const walk=place=>{
   const found=[...document.querySelectorAll('output')].filter(o=>!o.querySelector('output'));
   for(const node of document.querySelectorAll('body *'))
    if(!node.children.length&&!node.closest('output')&&valueText.test(node.textContent.trim()))found.push(node);
   for(const out of found){
    if(!out.checkVisibility()||out.closest(passive)||out.closest('dialog')===null&&$('dialog').open)continue;
    count++;
    const label=place+' · '+(out.closest('.control,.mixDial,.mixStrip')?.textContent||out.textContent).trim().slice(0,40);
    if(seen.has(label))continue;
    seen.add(label);out.click();
    const input=out.querySelector('input');
    if(!input||document.activeElement!==input){failed.add(label);continue;}
    key('Escape',{},input);if(out.isConnected&&out.querySelector('input'))failed.add(label+' (Escape)');
   }
  };
  if($('livePanel').hidden)$('viewLive').click();
  walk('Studio');
  mixerVisible(true);await nap(40);walk('Mixer');
  for(const type of Object.keys(effectTypes)){selectStrip(1);putEffect(1,0,type);await nap(20);walk(effectTypes[type].label);}
  mixerVisible(false);
  for(const def of [...plugins.values()].filter(d=>d.kind==='instrument')){
   if(['sampler','drumPads'].includes(def.id))continue;
   addChannel(def.id);settings(Project.channels.at(-1));await nap(30);
   for(const box of $('dialog').querySelectorAll('details'))box.open=true;
   walk(def.label);
   if(def.id==='tripleOsc'){channelSettings(Project.channels.at(-1));await nap(30);walk('Channel settings');}
   $('dialog').close();
  }
  await installSample(library.item('factory:1:thump'));settings(Project.channels.at(-1));await nap(60);walk('Sampler');$('dialog').close();
  await addPads();for(const box of $('padPanel').querySelectorAll('details'))box.open=true;
  walk('Drum pads');closePads();
  const c=Project.channels.at(-1);c.macros.push({id:newId(),name:'Macro',value:.5,mappings:[]});
  macroEditor(c);await nap(30);walk('Macros');$('dialog').close();
  const lane=newAutomation(newId(),channelTarget(c,'volume'),1,0,16,.5);Project.playlist.clips.push(lane);
  automationEditor(lane);await nap(30);walk('Automation');
  click($('laneValue').querySelector('output'),'0.25');assert(Math.abs(lane.points[0].value-.2)<.001,'typed point '+lane.points[0].value);
  $('dialog').close();
  playlistVisible(true);await nap(40);walk('Timeline');playlistVisible(false);openRoll();await nap(40);walk('Piano Roll');
  $('viewLive').click();
  if(count<150)failed.add('only '+count+' readouts found');
  log('Phase 19.1 readouts found, distinct, not clickable',count,seen.size,failed.size);
  assert(!failed.size,'Not clickable: '+[...failed].join(' | '));
 });
 await test('Phase 19.1 · click a number to type, clamp, cancel and undo',async()=>{
  await demo();
  const out=$('masterLevel').querySelector('output');
  // Since Phase 19.2 the Master reads as a share of full level.
  click(out,'−6 dB');assert(out.textContent==='50%'&&Math.abs(Project.master.volume-.501)<.003,'Master '+Project.master.volume);
  travelHistory(false);assert(Project.master.volume===MASTER_LEVEL&&out.textContent==='80%','one undo step');
  click(out,'-20','Escape');assert(Project.master.volume===MASTER_LEVEL,'Escape keeps the value');
  const bad=click(out,'loud');assert(bad.isConnected&&bad.classList.contains('invalid')&&$('toast').textContent.includes(' to '),'range message');key('Escape',{},bad);
  click(out,'40 dB');assert(Project.master.volume===1.25&&$('toast').textContent.includes('Clamped'),'clamp');
  out.click();const input=out.querySelector('input');input.value='65';input.blur();
  // Headless Firefox never has the window focus, and then sends no blur event.
  if(!document.hasFocus())input.dispatchEvent(new FocusEvent('blur'));
  assert(out.textContent==='65%','a click elsewhere applies '+out.textContent);
  addChannel('tripleOsc');const c=Project.channels.at(-1);settings(c);await nap(40);
  click($('content').querySelector('[data-param=o1Fine] output'),'.35 st');
  channelSettings(c);await nap(40);click($('content').querySelector('[data-param=cutoff] output'),'1.2k');
  assert(c.o1Fine===.35&&c.cutoff===1200&&$('dialog').open,'Triple Osc knobs');$('dialog').close();
 });
 await test('Phase 19.1 · one Master level in the top bar, the Master panel and the Mixer',async()=>{
  await demo();mixerVisible(true);await nap(40);
  const strip=()=>document.querySelector('#mixStrip0 .vertical'),mixDb=()=>document.querySelector('#mixStrip0 .mixDb').textContent;
  const reads=()=>[$('masterLevel').querySelector('output').textContent,$('gainRead').textContent,mixDb()].join();
  assert(reads()==='80%,80%,80%'&&masterKnob.dataset.automation==='volume','default '+reads());
  masterKnob.wheelSpec.update(.4);assert(reads()==='40%,40%,40%','knob to faders '+reads());
  strip().wheelSpec.update(1);assert(reads()==='100%,100%,100%','fader to knob '+reads());
  masterFader.wheelSpec.update(.2);assert(reads()==='20%,20%,20%','panel to knob '+reads());
  masterKnob.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));assert(Project.master.volume===MASTER_LEVEL,'reset');flushWheel();
  mixerVisible(false);
  const level=async()=>{const b=await renderAudio('pattern',.3),d=b.getChannelData(0);return [toDb(rmsOf(d,0,d.length)),toDb(peakOf(d))];};
  // The level comes before the Master effects, so a working limiter gives some of it back.
  const measure=async()=>{
   Project.master.volume=MASTER_LEVEL;engine.sync();const full=await level();
   Project.master.volume=MASTER_LEVEL*10**(-6/20);engine.sync();const low=await level();return full.map((x,i)=>x-low[i]);
  };
  const limited=await measure();Project.master.slots.fill(null);const drop=await measure();
  log('Phase 19.1 Master at −6 dB, RMS and peak drop',...drop,'through the starter limiter',...limited);
  assert(drop.every(x=>Math.abs(x-6)<.05),'drop '+drop);
  assert(stripTarget(0,'volume').key==='volume','target');
 });
}
