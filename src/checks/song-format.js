// Phase 26.2: the song format. Which build saved a song, what it needs, fields
// no build knows, and files that are damaged.
import {readDocument} from '../core/validation.js';
import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,newId,toDocument} from '../core/project.js';
import {unknownFields} from '../core/format.js';
import {musicalSnapshot} from '../core/history.js';
import {engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {damagedFiles,strangeEverywhere} from './damage.js';
import {checkDirty,markClean,projectDocument} from '../ui/projects.js';
import {commitEdit} from '../ui/history.js';
import {addChannel} from '../ui/rack.js';
import {traced} from './trace.js';
import {playSteady} from './live-capture.js';
import {close,songMaker} from './wrong-sound.js';

export async function songFormatChecks({test,assert,loadDocument,until}){
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),sorted=x=>Array.isArray(x)?x.map(sorted):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,sorted(x[k])])):x;
 // As the file picker does it. Returns what the app says, or nothing when it asks what to do with the open song.
 const pick=async text=>{
  const input=$('loadProjectFile'),files=new DataTransfer();files.items.add(new File([text],'song.json'));input.files=files.files;
  $('toast').textContent='';close();await input.onchange({target:input});const said=$('toast').textContent,asked=$('dialog').open;close();return asked?'':said;
 };
 await test('Phase 26.2 · a save names the build that made the song and the one that saved it',async()=>{
  const fresh=toDocument(createProject(true),'New');assert(fresh.version===9&&fresh.madeBy===CLANKER_VERSION&&fresh.savedBy===CLANKER_VERSION&&same(fresh.needs,[]),JSON.stringify({...fresh,project:0}));
  await loadDocument({...fresh,madeBy:'31.4.0',savedBy:'31.5.0'});close();
  const saved=projectDocument();assert(saved.madeBy==='31.4.0'&&saved.savedBy===CLANKER_VERSION,saved.madeBy+' '+saved.savedBy);
  await loadDocument(fresh);close();assert(projectDocument().madeBy===CLANKER_VERSION,'the next song kept '+projectDocument().madeBy);
 });
 await test('Phase 26.2 · fields no build knows are named, saved again and survive edits and undo',async()=>{
  await songMaker(loadDocument)([{type:'synth'},{type:'drumPads'},{type:'sampler',set:{sampleId:'factory:1:mist',start:0,end:1,loopStart:0,loopEnd:1,zones:[]},notes:[[60,0,1]]}],{slots:{1:{...structuredClone(createProject().master.slots[0]),id:newId()}}});
  const {doc,places}=strangeEverywhere(projectDocument());
  await loadDocument(doc);const said=$('content').textContent;close();
  for(const place of places)assert(said.includes(place+' · strange'),place+' is not named: '+said);
  // Where two songs differ, for the message.
  const where=(a,b,at='')=>{if(same(a,b))return '';if(a&&b&&typeof a==='object'&&typeof b==='object')for(const k of new Set([...Object.keys(a),...Object.keys(b)])){const w=where(a[k],b[k],at+'.'+k);if(w)return w;}return at+' '+JSON.stringify(a)+' instead of '+JSON.stringify(b);};
  const kept=what=>{const w=where(sorted({...projectDocument(),name:doc.name}),sorted(doc));assert(!w,what+' changed '+w.slice(0,300));};kept('a save');
  const before=musicalSnapshot();Project.channels[0].volume=.5;commitEdit('Volume');document.querySelector('[data-history="Undo"]').click();await until(()=>musicalSnapshot()===before);
  kept('an edit and Undo');
  await loadDocument(toDocument(createProject(true),'Next'));close();assert(!JSON.stringify(projectDocument()).includes('strange'),'the next song has them');
 });
 await test('Phase 26.2 · choices of the screen are saved but are no change to the song',async()=>{
  await loadDocument(toDocument(createProject(true),'Screen'));close();markClean();
  const past=Project.history.past.length,was=projectDocument().project;
  try{
   $('metro').click();$('preRoll').click();$('recordSnap').click();$('keyUp').click();Project.metroVolume=.5;Project.preview=.4;commitEdit('Screen');
   assert(!checkDirty()&&Project.history.past.length===past,'dirty '+checkDirty()+', undo '+(Project.history.past.length-past));
   const p=projectDocument().project;
   assert(p.metro!==was.metro&&p.performance.countIn!==was.performance.countIn&&p.performance.quantize!==was.performance.quantize&&p.performance.octave===was.performance.octave+1&&p.metroVolume===.5&&p.preview===.4,'not saved '+JSON.stringify(p.performance));
   Project.channels[0].volume=.33;commitEdit('Volume');assert(checkDirty(),'a volume is no change');
   document.querySelector('[data-history="Undo"]').click();await until(()=>Project.channels[0].volume!==.33);assert(projectDocument().project.performance.octave===was.performance.octave+1&&!checkDirty(),'Undo moved the octave');
  }finally{await loadDocument(toDocument(createProject(true),'Screen'));close();}
 });
 await test('Phase 26.2 · random phases and noise follow the formulas of docs/FORMAT.md',async()=>{
  // Written from the document and not from the engine.
  const u=x=>x>>>0,mul=Math.imul,hash=(...list)=>{let x=0x9e3779b9;for(const n of list){x=mul(x^n,0x21f0aaad);x^=x>>>15;x=mul(x,0x735a2d97);x=(x^x>>>15)+0x9e3779b9|0;}return mix(x);},mix=x=>{x=mul(x^x>>>16,0x7feb352d);x=mul(x^x>>>15,0x846ca68b);return u(x^x>>>16);};
  const next=x=>u(mul(x,1664525)+1013904223)/2**32,step=s=>{s.x=u(s.x+0x9e3779b9);let y=mul(s.x^s.x>>>16,0x21f0aaad);y=mul(y^y>>>15,0x735a2d97);return u(y^y>>>15)/2**32;};
  const p=await songMaker(loadDocument)([{type:'tripleOsc',steps:[2],notes:[[64,5,1]],set:{randomize:1,hq:'Off',o2Level:.5}},{type:'synth',steps:[2],notes:[[67,3,1]]},{type:'layer',steps:[2]}],{size:8,change:p=>{p.channels[1].synth.noise=.5;p.channels[2].targets=[p.channels[1].id];}});
  const [osc,synth,layer]=Project.channels,q=Project.patterns[0],place=at=>Math.round(at*4096)^mul(q.id,65537),phases=[],draws=[],heard=[];
  const Real=window.AudioWorkletNode,random=engine.constructor.prototype.noiseStart;
  try{
   window.AudioWorkletNode=class extends Real{constructor(ctx,name,options){super(ctx,name,options);if(name==='clankerstudio-raw')phases.push(options.processorOptions.rows.slice(0,2).map(r=>r.start));}};
   engine.constructor.prototype.noiseStart=function(c){const x=random.call(this,c);draws.push(x);return x;};
   await renderAudio('pattern');
   heard.push([draws.splice(0),phases.splice(0)]);
   // Live playback runs the same formulas.
   Project.loop=false;
   const live=async()=>{draws.length=phases.length=0;engine.position=0;await engine.play();await until(()=>!engine.playing,'the end of the pattern');return [draws.slice(),phases.slice()];};
   const first=heard[0],part=(some,all)=>some.every(x=>all.some(y=>same(x,y)));
   // Skipped hits are missing, and those that sound must still be right.
   const {value}=await playSteady(live,x=>same(x,first)?'':'live differs',x=>x.every((list,i)=>part(list,first[i])));heard.push(value);
  }finally{window.AudioWorkletNode=Real;engine.constructor.prototype.noiseStart=random;}
  const starts=(seed,key)=>[1,2].map(n=>next(mix(seed^mul(osc.id,0x45d9f3b)^mul(key,65537)^mul(n,0x9e3779b9))));
  // Step 3 has both channels and the Layer, which plays the Advanced Synth again. Then come the two notes.
  const whole=x=>Math.floor(x*engine.ctx.sampleRate)/engine.ctx.sampleRate,seed=c=>hash(2*4096,q.id,0,c.id,0,2),want=[step({x:seed(synth)}),step({x:u(seed(layer)^mul(synth.id,0x45d9f3b))}),step({x:u(place(3)^q.notes[synth.id][0].id)})].map(whole),first=starts(seed(osc),60);
  const last=starts(place(5)^q.notes[osc.id][0].id,64);assert(same(heard,[[want,[first,last]],[want,[first,last]]]),JSON.stringify([heard,[want,[first,last]]]));
 });
 await test('Phase 26.2 · moving a channel to another row and cloning one leave every sound as it was',async()=>{
  await songMaker(loadDocument)(['tripleOsc','synth','closed','synth','open'].map((type,i)=>({type,steps:[2,4,6],set:{volume:.8-i*.15}})),{size:8,change:p=>{for(const c of p.channels)if(c.synth)c.synth.noise=.5;}});
  const heard=async()=>{engine.sync();engine.invalidateScore();const {result,rows}=await traced(()=>renderAudio('pattern'));return {rows,data:result.getChannelData(0).slice()};};
  const first=await heard(),apart=x=>x.data.reduce((m,v,i)=>Math.max(m,Math.abs(v-first.data[i])),0);
  Project.channels.reverse();let now=await heard();assert(same(now.rows,first.rows)&&apart(now)<1e-6,'another row: '+apart(now));
  Project.channels.reverse();
  // The copy triggers too, but is not heard.
  addChannel('synth',Project.channels[1]);Project.channels.at(-1).volume=0;now=await heard();
  assert(now.rows.length===first.rows.length+3&&apart(now)<1e-6,'a clone: '+apart(now));
  // An older file with its channels in another order sounds the same too.
  const doc=projectDocument();doc.project.channels.reverse();for(const c of doc.project.channels)delete c.app;
  Object.assign(doc,{version:8});for(const key of ['madeBy','savedBy','needs'])delete doc[key];
  await loadDocument(doc);close();assert(Project.channels.every(c=>same(c.app,{})),'app '+JSON.stringify(Project.channels.map(c=>c.app)));
  const old=await heard();assert(same(old.rows,now.rows)&&apart(old)<1e-6,'the older file: '+apart(old));
 });
 await test('Phase 26.2 · 300 damaged files, a newer song and an unknown need leave the open song alone',async()=>{
  await loadDocument(toDocument(createProject(),'Open song'));close();
  const start=projectDocument(),text=JSON.stringify(start),state=JSON.stringify(start);let graph=engine,refused=0;
  const kept=what=>assert(engine===graph&&JSON.stringify(projectDocument())===state,what+' changed the open song');
  for(const {kind,text:damaged} of damagedFiles([text],300,7)){
   // Some are still whole songs with another value. Those open, and the next file meets the first song again.
   const said=await pick(damaged);let whole=true;try{readDocument(damaged);}catch{whole=false;}
   if(!whole){assert(said,kind+' was not refused');refused++;kept(kind);}else{await loadDocument(structuredClone(start));close();graph=engine;kept('opening it again');}
   assert(whole||said.startsWith('Could not open this project. ')&&said.length>45&&!/undefined|\[object|Cannot read|JSON/.test(said),kind+' says '+said);
  }
  assert(refused>200,'only '+refused+' refused');
  const need=await pick(JSON.stringify({...start,needs:[{feature:'tempo-map',build:'31'}]}));kept('a need');assert(need.includes('needs Clankbox 31 or newer, because it uses tempo-map'),need);
  const newer=await pick(JSON.stringify({...start,version:10,savedBy:'40.0.0'}));kept('format 10');assert(newer.includes('saved by Clankbox 40.0.0'),newer);
  // The same answer where a song comes from this browser and not from a file.
  let said='';try{await loadDocument({...start,needs:[{feature:'tempo-map',build:'31'}]});}catch(e){said=e.message;}kept('a saved song');assert(said.includes('Clankbox 31'),said);
 });
}
