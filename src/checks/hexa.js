import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,makePattern,patternClip,pianoNote,toDocument} from '../core/project.js';
import {hexaInstrument} from '../core/hexa.js';
import {plugins} from '../core/registry.js';
import {validateDocument} from '../core/validation.js';
import {AudioEngine,engine} from '../engine/audio-engine.js';
import {loadCrusher} from '../engine/worklets.js';
import {renderAudio} from '../engine/export.js';
import {instrumentRegistry} from '../plugins.js';
import {settings} from '../ui/instrument.js';
import {addChannel} from '../ui/rack.js';
import {projectDocument} from '../ui/projects.js';
import {travelHistory} from '../ui/history.js';
import {capture,difference} from './oscillators.js';
import {peakOf,toDb} from './dynamics.js';

// Read on use: building the presets at import would slow every launch.
const presetNames=()=>Object.keys(hexaInstrument.factoryPresets);
const hexa=(name='Default',changes={})=>({...makeChannel('hexa'),...structuredClone(hexaInstrument.factoryPresets[name]),...changes});
const chord=[48,52,55,59,60,64,67,71];
// One pattern of `channels`, each playing `notes` for `steps`, with nothing
// on the master so the peak is the instruments and their mixer tracks.
function chordSong(channels,notes=chord,steps=12){
 const p=createProject(true),pattern=makePattern('Hexa',channels,16);
 p.channels=channels;p.patterns=[pattern];p.pattern=pattern.id;p.tempo=120;
 p.playlist.clips=[patternClip(pattern,0,0)];p.master.volume=1;p.master.slots.fill(null);
 for(const strip of p.mixer)strip.slots?.fill(null);
 for(const c of channels)pattern.notes[c.id]=notes.map(key=>pianoNote(key,0,steps,100/127));
 return p;
}
// Seconds of audio rendered per second of work, for `count` voices of `c`.
async function speed(c,count,seconds){
 const rate=48000,host=new AudioEngine();
 host.ctx=new OfflineAudioContext(2,rate*seconds,rate);await loadCrusher(host);
 const bus=host.ctx.createGain();bus.connect(host.ctx.destination);
 host.buses.set(c.id,{gain:bus,audible:true});host.instruments.set(c.id,new instrumentRegistry.hexa.class(host,c));
 host.scheduling=true;
 for(let i=0;i<count;i++)host.dispatch({channel:c,note:{id:900+i,key:36+i*3,velocity:.787,length:64,pan:0,start:0},pattern:{id:31,length:64}},0,.01);
 const t=performance.now(),buffer=await host.ctx.startRendering(),ms=performance.now()-t;
 assert(peakOf(buffer.getChannelData(0))>.001,'performance render is silent');
 return ms/1000/seconds;
 function assert(ok,message){if(!ok)throw Error(message);}
}
export async function hexaChecks({test,assert,nap,log,key,loadDocument}){
 await test('Phase 20 · live equals offline, and Random repeats across exports',async()=>{
  const random=hexa('String ensemble',{random:'On'});
  random.op1ArtPitch={...random.op1ArtPitch,rand:{on:true,y:[-.2,-.1,0,.1,.2]}};
  const deltas=[];
  for(const c of [hexa('String ensemble'),hexa('FM bass'),random]){
   const a=await capture(c),b=await capture(c),live=await capture(c,true);
   assert(peakOf(a)>.01&&a.every((x,i)=>Object.is(x,b[i])),'offline repeat');deltas.push(difference(a,live));
  }
  log('Phase 20 Hexa live versus offline',...deltas);assert(deltas.every(x=>x<1e-4),'live '+deltas);
  await loadDocument(toDocument(chordSong([random],[60,64,67]),'Random'));
  const one=(await renderAudio('pattern')).getChannelData(0).slice(),two=(await renderAudio('pattern')).getChannelData(0);
  // Whole-song renders move in the last float digit (inputs sum in no fixed
  // order), so two exports agree to rounding rather than bit for bit.
  const apart=difference(one,two);log('Phase 20 Random export twice, max difference',apart);
  assert(peakOf(one)>.01&&apart<1e-5,'Random export differs '+apart);
 });
 await test('Phase 20 · three instances save, load and play, and the menu lists it under Synths',async()=>{
  const channels=['String ensemble','Wide supersaw','Clear bell'].map(name=>hexa(name));
  channels[1].op2Harm={a:channels[1].op2Harm.a.map((v,i)=>i===4?.25:v),p:channels[1].op2Harm.p.slice()};
  const p=chordSong(channels,[57,64]);
  const doc=JSON.parse(JSON.stringify(toDocument(p,'Three')));validateDocument(doc);
  await loadDocument(doc);
  const saved=projectDocument();
  assert(saved.version===9,'format '+saved.version);
  for(const [i,c] of channels.entries()){
   const back=Project.channels.find(x=>x.id===c.id);
   for(const k of Object.keys(plugins.get('hexa').params))assert(JSON.stringify(back[k])===JSON.stringify(c[k]),'round trip '+i+' '+k);
  }
  const mix=(await renderAudio('pattern')).getChannelData(0);assert(peakOf(mix)>.02,'three instances silent');
  $('add').click();await nap(30);
  const item=$('dialog').querySelector('[data-plugin=hexa]');
  assert(item?.dataset.group==='Synths'&&item.textContent.startsWith('Hexa Synth'),'Synths group');
  item.click();await calm(30);assert(Project.channels.at(-1).type==='hexa','inserted');
  $('dialog').close();
 });
 await test('Phase 20 · the window: tabs, typed values and undo',async()=>{
  await loadDocument(toDocument(createProject(),'Hexa window',[]));
  addChannel('hexa');const c=Project.channels.at(-1);settings(c);await nap(40);
  const dialog=$('dialog'),tabs=[...dialog.querySelectorAll('.hexaTab')];
  assert(tabs.map(t=>t.textContent).join()==='Main,Op 1,Op 2,Op 3,Op 4,Op 5,Op 6,Filter 1,FX'&&!tabs.some(t=>t.disabled),'tabs');
  let count=0;const failed=[];
  for(const tab of tabs){
   tab.click();await nap(20);
   for(const out of dialog.querySelectorAll('output')){
    if(!out.checkVisibility())continue;
    count++;out.click();const input=out.querySelector('input');
    if(!input||document.activeElement!==input){failed.push(tab.textContent+' · '+out.closest('.control')?.textContent.slice(0,30));continue;}
    key('Escape',{},input);
   }
  }
  log('Phase 20 Hexa readouts found, not clickable',count,failed.length);
  assert(count>200&&!failed.length,'Not clickable: '+failed.join(' | '));
  const type=(out,text)=>{out.click();const input=out.querySelector('input');input.value=text;key('Enter',{},input);};
  dialog.querySelector('[data-tab=f1]').click();await nap(20);
  type(dialog.querySelector('[data-param=f1Cut] output'),'1.2k');
  assert(Math.abs(c.f1Cut-1200)<1,'typed cut '+c.f1Cut);
  type(dialog.querySelector('[data-cell="fm:0:1"] output'),'25');
  assert(Math.abs(c.fm[1]-.25)<1e-6,'typed FM '+c.fm[1]);
  dialog.querySelector('[data-tab=op2]').click();await nap(20);
  dialog.querySelector('[data-param=op2Limit] button').click();
  assert(c.op2Limit==='Off','switch');
  travelHistory(false);assert(c.op2Limit==='On','undo switch');
  travelHistory(false);assert(c.fm[1]===0,'undo FM');
  travelHistory(false);assert(c.f1Cut===4000,'undo cut');
  travelHistory(true);assert(Math.abs(c.f1Cut-1200)<1,'redo cut');
  dialog.close();
 });
 await test('Phase 20 · every preset: chord peak at most −1 dBFS, no DC, no NaN',async()=>{
  const rows=[];
  for(const name of presetNames()){
   await loadDocument(toDocument(chordSong([hexa(name)]),name));
   const audio=await renderAudio('pattern');let peak=0,dc=0,nan=0;
   for(let ch=0;ch<2;ch++){
    const data=audio.getChannelData(ch);let sum=0;
    for(const x of data){if(!Number.isFinite(x))nan++;else{peak=Math.max(peak,Math.abs(x));sum+=x;}}
    dc=Math.max(dc,Math.abs(sum/data.length));
   }
   rows.push(name+' '+toDb(peak).toFixed(1));
   assert(!nan&&peak>.003&&toDb(peak)<=-1&&dc<.01,name+' peak '+toDb(peak)+' dc '+dc+' nan '+nan);
  }
  log('Phase 20 preset chord peaks dBFS',rows.join(' · '));
 });
 await test('Phase 20 · process time against real time',async()=>{
  const c=hexa('String ensemble',{uniOrd:9});
  const eight=await speed(c,8,4),sixteen=await speed(c,16,4);
  log('Phase 20 Hexa render time per audio second, 8 and 16 notes at ORD 9 with filter and chorus',eight.toFixed(3),sixteen.toFixed(3));
  assert(Number.isFinite(eight)&&Number.isFinite(sixteen),'timing');
 });
}
