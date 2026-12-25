// The app as npm run dev shows it, with two things more: the song stays when the page is made anew, and a new
// plugin opens in a small song of its own. index.html is built without this file.
import '../src/main.js';
import {Project,createProject,makeChannel,makeFx,makePattern,pianoNote,toDocument} from '../src/core/project.js';
import {defaultsFor,plugins} from '../src/core/registry.js';
import {engine} from '../src/engine/audio-engine.js';
import {library} from '../src/storage/library.js';
import {folders} from '../src/plugins/list.js';
import {$,toast} from '../src/ui/dom.js';
import {current,setHeld,setSelected,showPane} from '../src/ui/dock.js';
import {settings} from '../src/ui/instrument.js';
import {startPlaying} from '../src/ui/live.js';
import {mixView,renderInspector,selectStrip} from '../src/ui/mixer.js';
import {autosave,checkDirty,loadDocument,markClean,markUnsaved,projectBusy,projectDocument,projectKey,rendering,showSong,syncDirty} from '../src/ui/projects.js';
import {renderRack} from '../src/ui/rack.js';
import {startAudio} from '../src/ui/transport.js';
import {checkPlugin} from './page-check.js';

const facts=window.clankboxFacts,STORE='clankbox-dev',SONG='/kept-song',wait=ms=>new Promise(ok=>setTimeout(ok,ms));
const label=id=>folders[id].label,testName=id=>label(id)+' test';

// Two bars of a beat and a few notes, with the new plugin in the middle of it.
export function testSong(id){
 const p=createProject(true),drums=['kick','clap','closed'].map(makeChannel),[kick,clap,hat]=drums,effect=folders[id].kind==='effect',mine=makeChannel(effect?'synth':id);
 const pattern=makePattern('Pattern 1',[mine,...drums],16),step=(c,...at)=>{for(const i of at)pattern.tracks[c.id][i].on=true;};
 p.channels=[mine,...drums];p.patterns=[pattern];p.pattern=pattern.id;p.playlist.clips=[];p.tempo=108;p.mode='pat';p.loop=true;
 if(folders[id].oneShot){step(mine,0,3,6,8,11,14);step(clap,4,12);}
 else{
  step(kick,0,4,8,12);step(clap,4,12);
  pattern.notes[mine.id]=effect?[60,63,67].flatMap(key=>[pianoNote(key,0,8),pianoNote(key-(key===67?0:2),8,8)]):
   [[60,0,2],[63,3,1],[67,4,2],[70,7,1],[72,8,3],[67,12,2],[63,14,2]].map(n=>pianoNote(...n));
 }
 step(hat,2,6,10,14);for(const c of [kick,clap,hat])c.volume*=.6;
 if(effect){mine.route=1;for(const c of drums)c.route=2;p.mixer[0].slots[0]=makeFx(id);}
 return toDocument(p,testName(id),[]);
}
function lookAt(id){
 if(folders[id].kind==='effect'){showPane('mixer');selectStrip(1);mixView.slot=0;renderInspector();}
 else{showPane('rack');setSelected(Project.channels.find(c=>c.type===id).id);renderRack();}
}
// A knob that is new, gone or has another range must not keep the song from opening.
function mend(doc){
 const fit=(def,values)=>{
  const fresh=defaultsFor(def);
  for(const [key,p] of Object.entries(def.params)){
   const v=values[key];
   if(p.options?!p.options.includes(v):p.data||p.cycle?v===undefined:!Number.isFinite(v))values[key]=fresh[key];
   else if(Number.isFinite(p.min)&&!p.options)values[key]=Math.min(p.max,Math.max(p.min,v));
  }
 };
 const mine=item=>item&&Object.hasOwn(folders,item.pluginId)&&plugins.get(item.pluginId);
 for(const c of doc.project.channels){
  const def=mine(c);if(!def||def.kind!=='instrument'||def.valueKey)continue;
  const known=new Set([...Object.keys(makeChannel(def.id))]);for(const key of Object.keys(c))if(!known.has(key))delete c[key];
  fit(def,c);c.pluginVersion=def.version;
 }
 for(const strip of [doc.project.master,...doc.project.mixer])for(const fx of strip.slots){
  const def=mine(fx);if(!def||def.kind!=='effect')continue;
  for(const key of Object.keys(fx.values))if(!Object.hasOwn(def.params,key))delete fx.values[key];
  fit(def,fx.values);fx.pluginVersion=def.version;
 }
 return doc;
}
// Before the page is made anew: the song, whether it plays, and what is open.
async function keep(){
 while(rendering||projectBusy)await wait(200);
 const started=$('overlay').hidden,editing=$('dialog').open&&Object.hasOwn(folders,$('dialog').editor?.channel?.type)?$('dialog').editor.channel.id:null;
 const kept={doc:projectDocument(),key:projectKey,dirty:checkDirty(),started,// A song that a mistake stopped goes on once the mistake is gone.
  playing:engine.playing||window.clankboxShell.stopped,selected:current()?.id,strip:[mixView.id,mixView.slot],window:editing};
 if(!started)return;
 engine.halt();
 await (await caches.open(STORE)).put(SONG,new Response(JSON.stringify(kept)));
 // The song goes on in a moment. A recovery copy for every saved file would fill the list of songs.
 await autosave(true);const last=library.db&&await library.read('sessions','last');
 if(last&&JSON.stringify(last.doc)===JSON.stringify(kept.doc))await library.write(['sessions'],s=>s('sessions').delete('last'));
 markClean();syncDirty();
}
async function kept(){
 try{const store=await caches.open(STORE),answer=await store.match(SONG);if(!answer)return null;const found=await answer.json();await store.delete(SONG);return found;}catch{return null;}
}
// Whether the browser gives sound without another click. After a click on the page before, most do.
async function mayPlay(){
 let ctx;
 try{ctx=new AudioContext();await Promise.race([ctx.resume(),wait(400)]);return ctx.state==='running';}catch{return false;}finally{ctx?.close();}
}
async function openTest(id,play=true){
 await loadDocument(testSong(id));$('toast').hidden=true;markClean();syncDirty();lookAt(id);if(play){setHeld(false);startPlaying();}
}
async function begin(){
 const asked=new URLSearchParams(location.search).get('check');
 // The first look into the storage of the browser decides what stands behind the welcome screen.
 await wait(0);while($('studio').style.visibility==='hidden')await wait(20);
 if(asked)return check(asked);
 const old=await kept(),fresh=facts.fresh??(old?null:facts.own[0]?.id),untouched=old&&!old.dirty&&facts.own.some(p=>testName(p.id)===old.doc.name);
 // An untouched test song is made anew, so that new values at the start are heard too.
 const same=untouched&&!old.key&&facts.own.find(p=>testName(p.id)===old.doc.name).id,test=facts.fresh&&!old?.dirty?facts.fresh:old?same||null:fresh;
 if(!old&&!test)return;
 const go=async()=>{
  if(test){await openTest(test,old?old.playing:true);if(old?.window)openWindow(test);return;}
  try{await loadDocument(mend(old.doc),old.key);}
  catch(error){
   window.clankboxShell.show('The song does not fit the changed plugin any more:',[{text:error.message}],'run');
   if(facts.own[0])await openTest(facts.own[0].id,false);return;
  }
  $('toast').hidden=true;if(old.dirty)markUnsaved();
  if(Project.channels.some(c=>c.id===old.selected)){setSelected(old.selected);renderRack();}
  selectStrip(old.strip[0]);mixView.slot=old.strip[1];renderInspector();
  if(old.window!==null){const c=Project.channels.find(c=>c.id===old.window);if(c)settings(c);}
  if(old.playing){setHeld(false);startPlaying();}
  if(facts.fresh)toast(label(facts.fresh)+' is new. Find it under '+(folders[facts.fresh].kind==='effect'?'the effects of the Mixer.':'Add Channel.'));
 };
 const openWindow=id=>{const c=Project.channels.find(c=>c.type===id);if(c)settings(c);};
 try{showSong(test?testSong(test):mend(structuredClone(old.doc)));if(test)lookAt(test);}catch{}
 // The welcome screen starts this song and not the first one of the app.
 const start=async()=>{await startAudio(false,true);if($('overlay').hidden)await go();};
 $('start').onclick=start;
 if(old?.started&&await mayPlay())await start();
 else $('startMsg').textContent=test?'Then you hear '+label(test):'Then your song goes on';
}
async function check(id){
 const say=answer=>fetch('/checked',{method:'POST',body:JSON.stringify(answer)});
 const go=async()=>{
  await startAudio(false,true);if(!$('overlay').hidden)return;
  try{await say({lines:await checkPlugin(id)});}
  catch(error){
   const where=await (await fetch('/where',{method:'POST',body:JSON.stringify({message:error.message,stack:error.stack})})).json();
   await say({failed:'The plugin stopped: '+error.message,where:where.file?where:null});
  }
 };
 $('start').onclick=go;if(await mayPlay())await go();
}
window.clankboxDev={keep};
begin().catch(error=>console.error(error));
