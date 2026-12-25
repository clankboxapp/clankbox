// Phase 27.9: the eight differences in the plugin windows and the points of the
// review after 27.8 that concern the page. Node tests cover the song format.
import {firstVisitor} from './shipped-page.js';
import {Project,createProject,toDocument} from '../core/project.js';
import {databaseName} from '../environment.js';
import {library} from '../storage/library.js';
import {engine} from '../engine/audio-engine.js';
import {$} from '../ui/dom.js';
import {installSample} from '../ui/browser.js';
import {exportPanel} from '../ui/export.js';
import {settings} from '../ui/instrument.js';
import {addChannel} from '../ui/rack.js';
import {showPane} from '../ui/dock.js';
import {saveProject} from '../ui/projects.js';
import {acquireStorage,storageState} from '../ui/storage.js';
import {songMaker} from './wrong-sound.js';

export async function lastDetailChecks({test,assert,nap,until,loadDocument}){
 const blank=async()=>loadDocument(toDocument(createProject(true),'Details',[])),toast=()=>$('toast').hidden?'':$('toast').textContent;
 const open=async type=>{addChannel(type);const c=Project.channels.at(-1);settings(c);await nap(40);return c;};
 await test('Phase 27.9 · the plugin windows have the edge, names, shapes, knobs and signs that were drawn',async()=>{
  await blank();const wrong=[],dialog=$('dialog'),css=n=>getComputedStyle(n),say=(ok,text)=>{if(!ok)wrong.push(text);};
  for(const type of ['hexa','tripleOsc','fmDuo','synth','kick']){await open(type);say(/0px 0px 0px 1px|0px 0px 0px 2px/.test(css(dialog).boxShadow)&&css(dialog).boxShadow.split('rgb').length>2,type+' has the edge '+css(dialog).boxShadow);}
  const synth=await open('synth');synth.name='Glass Pluck';settings(synth);const own=dialog.querySelector('.ownName');say(own.textContent==='Glass Pluck'&&own.scrollWidth<=own.clientWidth,'the name is cut off at '+own.clientWidth+' of '+own.scrollWidth);
  await open('hexa');dialog.querySelector('.hexaTab[data-tab=fx]').click();for(const k of dialog.querySelectorAll('.hexaPage .knob'))say(k.offsetWidth===50,'a Chorus knob of '+k.offsetWidth);
  const osc=await open('tripleOsc');
  for(const b of dialog.querySelectorAll('.shapeButtons svg'))say(b.getBoundingClientRect().width>=29&&Number(b.getAttribute('viewBox').split(' ')[2])===40&&parseFloat(b.getAttribute('stroke-width'))>2,'a shape of '+b.getBoundingClientRect().width);
  osc.o1Detune=9;osc.o2Detune=-14;settings(osc);const said=[...dialog.querySelectorAll('.oscSource output')].map(o=>o.textContent);say(said.includes('+9 ct')&&said.includes('-14 ct')&&said.includes('0°'),'Detune says '+said);
  dialog.close();await installSample(library.item('factory:1:thump'));settings(Project.channels.at(-1));await nap(60);
  const wave=dialog.querySelector('.waveBox canvas'),dot=wave.getContext('2d').getImageData(wave.width>>1,2,1,1).data;say(dot[3]===0||Math.max(...dot.slice(0,3))-Math.min(...dot.slice(0,3))<10,'the wave stands on '+[...dot]);dialog.close();
  assert(!wrong.length,wrong.join(' | '));
 });
 await test('Phase 27.9 · the Mix bar of Triple Osc always adds up to 100%',async()=>{
  await blank();const c=await open('tripleOsc'),wrong=[];let seen=0;
  for(let i=0;i<=20;i++)for(let k=0;k<=20;k++)for(const am of ['Off','On']){
   Object.assign(c,{o2Level:i/20,o3Level:k/20,am});$('dialog').querySelector('.mixBar').refresh();
   const all=[...$('dialog').querySelector('.mixShares').getAttribute('aria-label').matchAll(/\d: (\d+)%/g)].map(m=>Number(m[1])),sum=all.reduce((a,b)=>a+b);
   seen++;if(all.length!==3||sum!==100&&sum!==0)wrong.push([i/20,k/20,am]+' '+all);
  }
  Object.assign(c,{o2Level:.5,o3Level:.33,am:'Off'});$('dialog').querySelector('.mixBar').refresh();const rave=$('dialog').querySelector('.mixShares').getAttribute('aria-label');if(!rave.endsWith('1: 34%, 2: 33%, 3: 33%'))wrong.push(rave);
  $('dialog').close();assert(seen===882&&!wrong.length,wrong.length+' wrong: '+wrong.slice(0,5).join(' | '));
 });
 await test('Phase 27.9 · U16 taking over saving with slow storage never says that another tab is open',async()=>{
  const lock='ClankerStudio-writer-'+databaseName,read=library.readIndex,other='open in another tab',said=[];let free;
  await blank();await until(()=>storageState.release,'the lock of this tab');
  // Another holder of the lock stands for the other tab.
  storageState.release();storageState.release=null;
  await new Promise(ok=>navigator.locks.request(lock,()=>{ok();return new Promise(done=>free=done);}));
  try{
   await acquireStorage();assert(storageState.blocked&&$('storageNotice').textContent.includes(other),'the bar says '+$('storageNotice').textContent);
   free();const take=()=>[...$('storageNotice').querySelectorAll('button')].find(b=>b.textContent==='Take over saving');await until(take,'the offer');
   library.readIndex=async function(){await nap(2600);return read.call(this);};
   take().click();await nap(50);take()?.click();
   for(const end=performance.now()+2400;performance.now()<end;await nap(100)){said.push($('storageNotice').textContent);if(storageState.blocked)await saveProject().then(()=>said.push('saved'),e=>said.push(e.message));}
   await until(()=>!storageState.blocked,'taking over');
   assert(said.length>20&&!said.some(t=>t.includes(other))&&said.every(t=>/Reading what the other tab saved/.test(t)),'said '+[...new Set(said)].join(' | '));
   assert($('storageNotice').hidden||!/tab/.test($('storageNotice').textContent),'still says '+$('storageNotice').textContent);
   await saveProject();
  }finally{free();library.readIndex=read;if(storageState.blocked)await acquireStorage(true);}
 });
 await test('Phase 27.9 · U7 Space in the Timeline in Pattern mode says once per visit what plays',async()=>{
  await songMaker(loadDocument)([{type:'kick',steps:[0]}],{size:16});const said='Playing Pattern 1. Switch to Song to hear the Timeline.';
  const space=async()=>{const on=!engine.playing;$('toast').hidden=true;document.body.dispatchEvent(new KeyboardEvent('keydown',{key:' ',code:'Space',bubbles:true}));await until(()=>engine.playing===on,'Space');await nap(30);return toast();};
  $('pat').click();showPane('rack');assert(!await space(),'said in the Beat Grid: '+toast());await space();
  showPane('arrange');const first=await space();assert(first.startsWith(said)&&engine.playing&&Project.mode==='pat','said '+first);await space();
  assert(!await space(),'said it again');await space();showPane('rack');showPane('arrange');
  assert((await space()).startsWith(said),'not said on the next visit');$('toast').querySelector('button').click();assert(Project.mode==='song','the button');engine.halt();
  showPane('rack');showPane('arrange');assert(!(await space()).startsWith('Playing'),'said in Song mode');engine.halt();$('pat').click();showPane('rack');
 });
 await test('Phase 27.9 · U11 the top bar names the four main panels at 1536 pixels, and stays whole while recording',async()=>{
  const back=await firstVisitor(),frame=document.createElement('iframe'),wrong=[];frame.style.cssText='position:fixed;left:0;top:0;border:0;height:700px;visibility:visible;width:1536px';frame.src='index.html';document.body.append(frame);
  try{
   const at=id=>frame.contentDocument.getElementById(id),main=['viewPlaylist','viewRack','viewRoll','viewMixer'];
   await until(()=>at('rows')?.children.length===9,'the app in a frame',20000);await frame.contentDocument.fonts.ready;at('projectName').textContent='A long name of a song';
   for(const [width,names] of [[1366,0],[1536,4],[1920,8]])for(const recording of [false,true]){
    frame.style.width=width+'px';at('micPanel').hidden=!recording;at('micTime').textContent='0:12.3 of 2:00';await new Promise(ok=>frame.contentWindow.requestAnimationFrame(()=>frame.contentWindow.requestAnimationFrame(ok)));
    const bar=frame.contentDocument.querySelector('.topbar'),named=[...bar.querySelectorAll('.tabs button')].filter(b=>parseFloat(frame.contentWindow.getComputedStyle(b).fontSize)>10).map(b=>b.id);
    if(bar.scrollWidth>bar.clientWidth)wrong.push(width+(recording?' recording':'')+' is '+(bar.scrollWidth-bar.clientWidth)+' px too wide');
    if(!recording&&(named.length!==names||names===4&&named.join()!==main.join()))wrong.push(width+' names '+named);
   }
  }finally{frame.remove();await back();}
  assert(!wrong.length,wrong.join(' | '));
 });
 await test('Phase 27.9 · Export shows one length and one unit, and Hexa Synth steps in Undo have full names',async()=>{
  await songMaker(loadDocument)([{type:'kick',steps:[0]}],{size:16});exportPanel();
  const box=$('content'),read=()=>box.textContent.replace(/WAV includes.*/,'');let text=read();
  assert($('exportLength').textContent==='0 min 2 s'&&!/\d s\b/.test(text.replace('0 min 2 s','').replace(/\d+ seconds?/g,''))&&!/MiB/.test(text)&&(text.match(/[\d.]+ MB/g)??[]).length===2,text);
  const tail=box.querySelectorAll('select')[2];tail.value='3';tail.dispatchEvent(new Event('change'));assert($('exportLength').textContent==='0 min 5 s','with a tail '+$('exportLength').textContent);$('dialog').close();
  await blank();await open('hexa');const dialog=$('dialog');dialog.querySelector('.hexaTab[data-tab=op1]').click();
  dialog.querySelector('.artSource[data-source=mx]').click();dialog.querySelector('.artEnable').click();
  const label=Project.history.past.at(-1).label;dialog.close();assert(label==='Switch Hexa Synth Mod X','Undo says '+label);
 });
 await test('Phase 27.9 · a split clip that lost its left half on opening is named',async()=>{
  const p=createProject(true),clip=(id,track,start,follow)=>({id,type:'audio',track,start,offset:0,length:.4,sampleId:'factory:1:thump',name:'Half '+id,syncTempo:false,sourceBpm:120,...(follow&&{follow})});
  p.playlist.clips=[clip(501,0,0),clip(502,0,40,501),clip(503,1,40,501)];await loadDocument(toDocument(p,'Split',[]));
  const text=$('content').textContent,[,joined,loose]=Project.playlist.clips,opened=$('dialog').open;$('dialog').close();
  assert(opened&&/no longer join their left half · Half 503 on Track/.test(text)&&!text.includes('502'),'says '+text);
  assert(joined.follow===501&&joined.start<40&&loose.follow===undefined&&loose.start===40,'the clips '+JSON.stringify([joined,loose]));
  p.playlist.clips=p.playlist.clips.slice(0,2);await loadDocument(toDocument(p,'Split',[]));assert(!$('dialog').open,'a whole split is reported: '+$('content').textContent);
 });
}
