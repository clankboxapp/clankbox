import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,makePattern,patternClip,pianoNote,sampleRefs,toDocument} from '../core/project.js';
import {channelTarget} from '../core/automation.js';
import {plugins} from '../core/registry.js';
import {validateDocument} from '../core/validation.js';
import {engine} from '../engine/audio-engine.js';
import {encodeWav,renderAudio} from '../engine/export.js';
import {library} from '../storage/library.js';
import {projectDocument} from '../ui/projects.js';
import {travelHistory} from '../ui/history.js';
import {addChannel} from '../ui/rack.js';
import {browse} from '../ui/browser.js';
import grainEditor from '../plugins/grain/panel.js';
import {soundOf} from '../plugins/grain/plugin.js';
import {fullRun} from './groups.js';
import {armCapture,liveDifference} from './live-capture.js';

const def=()=>plugins.get('grain');
const SONG=[...[[0,[57,60,64,69]],[7,[53,57,60]],[14,[55,59,62]]].flatMap(([at,keys])=>keys.map(k=>[k,at,5,.8])),[81,4,.5,1],[81,5,.5,.6],[76,10,3,.9]];
function song({bars=2,set={},notes=SONG,tempo=112}={}){
 const p=createProject(true),c={...makeChannel('grain'),route:1,...set},q=makePattern('Cloud',[c],16);p.channels=[c];p.patterns=[q];p.pattern=q.id;p.tempo=tempo;p.master.volume=1;p.master.slots.fill(null);for(const s of p.mixer)s.slots.fill(null);
 q.notes[c.id]=notes.map(([key,start,long,velocity])=>pianoNote(key,start,long,velocity));p.playlist.clips=Array.from({length:bars},(_,i)=>patternClip(q,0,i*16));p.mode='song';return p;
}
const open=(loadDocument,p)=>loadDocument(toDocument(p,'Cloud',[...sampleRefs(p)].map(id=>library.item(id)??{id,name:id})));
const heard=async(loadDocument,p)=>{await open(loadDocument,p);const a=await renderAudio('song');return {d:a.getChannelData(0).slice(),rate:a.sampleRate};};
const power=(x,a=0,b=x.length)=>{let e=0;for(let i=Math.floor(a);i<b;i++)e+=x[i]*x[i];return Math.sqrt(e/(b-a));};
export async function grainChecks({test,assert,until,log,nap,loadDocument}){
 await test('Clankbox 2.0 · live · Grain Cloud is the same live and in the export, with a moving place and a cloud that goes round',async()=>{
  const p=song({set:{travel:.8,scatter:.4,sparkle:.3,back:.3,size:.09,density:60}}),lane=(id,key,points)=>({id,type:'automation',track:id-9000,start:0,length:32,target:channelTarget(p.channels[0],key),offset:0,name:key,points});
  p.playlist.clips.push(lane(9001,'spot',[{step:0,value:.1,curve:'linear'},{step:32,value:.9,curve:'linear'}]),lane(9002,'tone',[{step:0,value:.95,curve:'linear'},{step:20,value:.5,curve:'linear'},{step:32,value:.9,curve:'linear'}]));
  const {d,rate}=await heard(loadDocument,p),again=await heard(loadDocument,p);let off=0;for(let i=0;i<d.length;i++)off=Math.max(off,Math.abs(d[i]-again.d[i]));assert(off<1e-6,'two exports differ by '+off);
  await open(loadDocument,p);const frames=Math.round(rate*(fullRun()?4:2.5)),wanted=new Float32Array(frames);
  const most=await liveDifference(async()=>{
   engine.halt();await nap(400);const tap=await armCapture(engine.ctx,engine.analyser,frames);
   try{const data=tap.record();data.catch(()=>{});await engine.play();const at=Math.round((tap.start-engine.anchor)*rate);if(at<0){engine.halt();throw Error('the song began after the recording, '+at);}const got=await data;for(let i=0;i<frames;i++)wanted[i]=d[at+i]??0;return got;}finally{tap.close();engine.halt();}
  },wanted,frames,log);
  log('Clankbox 2.0 Grain Cloud live versus export',most);assert(power(wanted)>.01,'the song is silent');assert(most<1e-4,'live '+most);
 });
 await test('Clankbox 2.0 · every preset of Grain Cloud plays a chord at a sane level, with the sound it was made for',async()=>{
  const said=[];for(const {name,values} of def().presets){
   const id='factory:1:'+soundOf[name],{d,rate}=await heard(loadDocument,song({bars:1,set:{...values,sampleId:id}})),loud=20*Math.log10(power(d,0,rate*2));let peak=0;for(const v of d)peak=Math.max(peak,Math.abs(v));said.push(name+' '+loud.toFixed(1)+' dB, peak '+peak.toFixed(2));assert(loud>-34&&loud<-8&&peak<1.6,name+': '+loud+' dB, peak '+peak);
  }
  log('Clankbox 2.0 presets of Grain Cloud',said.join(' · '));assert(said.length>=9,'presets '+said.length);
 });
 await test('Clankbox 2.0 · the window of Grain Cloud moves the place, freezes, brings the sound of a preset and leaves your own alone',async()=>{
  const q=s=>$('dialog').querySelector(s),steps=()=>Project.history.past.length,press=(text,box=$('dialog'))=>{const b=[...box.querySelectorAll('button')].find(b=>b.textContent.trim()===text);assert(b,'no button '+text);b.click();};
  const pick=async name=>{const s=q('.presetTools select'),o=[...s.options].find(o=>o.textContent===name);assert(o,'no preset '+name);const before=steps();s.value=o.value;s.dispatchEvent(new Event('change'));await until(()=>steps()>before,'the preset '+name);await calm(10);};
  await loadDocument(toDocument(song({notes:[]}),'Cloud',[]));
  try{
   addChannel('grain');const c=()=>Project.channels.at(-1);await until(()=>library.cache.has(c().sampleId),'the first sound');await calm(20);assert(q('.grainPanel'),'the window did not open');assert(q('.grainSound strong').textContent==='Halo',q('.grainSound strong').textContent);assert(!document.querySelector('#row'+c().id+' .lost'),'the row says the sound is missing');
   const canvas=q('.grainPanel canvas'),r=canvas.getBoundingClientRect(),send=(type,x)=>canvas.dispatchEvent(new PointerEvent(type,{clientX:r.left+x*r.width,clientY:r.top+9,button:0,buttons:1,pointerId:1,bubbles:true,cancelable:true}));canvas.setPointerCapture=()=>{};
   press('Hear it');const held=[...engine.voices].filter(v=>v.channel===c()&&v.param);assert(held.length===3,'the chord has '+held.length+' notes');
   const before=steps();send('pointerdown',.5);send('pointermove',.8);send('pointerup',.8);await calm(10);assert(Math.abs(c().spot-.8)<.02&&steps()===before+1,'place '+c().spot+', steps '+(steps()-before));
   await until(()=>held.every(v=>v.cancelled||Math.abs(v.param('spot').value-c().spot)<.01),'the notes that sound follow');
   // The picture shows grains while it sounds.
   press('Hear it');const lit=()=>{const g=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;let n=0;for(let i=0;i<g.length;i+=4)n+=g[i+1];return n;},dark=lit();await until(()=>Math.abs(lit()-dark)>200,'the picture moves');
   press('Freeze');assert(c().freeze==='On'&&q('.grainSound .on')?.textContent==='Freeze','Freeze');travelHistory(false);await calm(10);assert(c().freeze==='Off'&&!q('.grainSound .on'),'Undo of Freeze');travelHistory(false);await calm(10);assert(c().spot===def().params.spot.default,'Undo of the place');
   await pick('Frozen Bow');assert(c().sampleId==='factory:1:bow60'&&c().root===60&&c().freeze==='On'&&q('.grainSound strong').textContent==='Bowed string · Multi','the preset brought '+c().sampleId);
   travelHistory(false);await calm(20);assert(c().sampleId==='factory:1:halo'&&c().root===64,'Undo of the preset: '+c().sampleId);
   // A sound of your own.
   const rate=engine.ctx.sampleRate,mine=new AudioBuffer({length:rate,numberOfChannels:2,sampleRate:rate});for(const side of [0,1])mine.getChannelData(side).forEach((_,i,d)=>{d[i]=.3*Math.sin(2*Math.PI*261.6*i/rate);});const made=await library.add(await encodeWav(mine,16),{name:'My hum.wav',folder:'My Samples'}),item=made.item??made;
   press('Load sound');await calm(10);const row=[...$('dialog').querySelectorAll('.pick')].find(b=>b.textContent.includes('My hum'));assert(row,'the list lacks it');row.click();await until(()=>c().sampleId===item.id&&q('.grainPanel'),'the window comes back with it');await calm(10);assert(q('.grainSound strong').textContent.startsWith('My hum')&&c().root===60,q('.grainSound strong').textContent);
   await pick('Swarm');assert(c().sampleId===item.id&&c().root===60&&c().density===130,'the preset took the own sound away');
   const doc=projectDocument();assert(doc.samples.some(s=>s.id===item.id)&&doc.version===9,'the song does not name the sound');validateDocument(JSON.parse(JSON.stringify(doc)));
   const panel=q('.grainPanel');assert(panel.scrollWidth<=panel.clientWidth+1&&$('content').scrollHeight<=$('content').clientHeight+1,'too big: '+$('content').scrollHeight+' of '+$('content').clientHeight);for(const x of panel.querySelectorAll('.caps,output,button'))assert(x.scrollWidth<=x.clientWidth+1||!x.clientWidth,'cut off: '+x.textContent);
  }finally{engine.stopPreviews?.();$('dialog').close();}
 });
 await test('Clankbox 2.0 · a sound opens as a cloud from its menu, and a missing one says so and plays nothing',async()=>{
  await loadDocument(toDocument(createProject(true),'Cloud',[]));browse('sounds');await calm(20);const n=Project.channels.length;
  try{
   $('library').querySelector('[title="Sample actions"]').click();[...$('menu').querySelectorAll('button')].find(b=>b.textContent==='Open in Grain Cloud').click();await until(()=>Project.channels.length===n+1&&$('dialog').querySelector('.grainPanel'),'the cloud');
   const c=Project.channels.at(-1),item=library.item(c.sampleId);assert(item&&c.pluginId==='grain'&&c.name===item.name&&c.root===(item.rootNote??60),'made '+c.pluginId+' of '+c.sampleId);$('dialog').close();
   const p=song({set:{sampleId:'gone'}});await loadDocument(toDocument(p,'Cloud',[{...library.item('factory:1:halo'),id:'gone',name:'Lost hum'}]));await calm(20);assert(document.querySelector('#row'+Project.channels[0].id+' .lost'),'the row does not say that it is missing');
   const a=await renderAudio('song');assert(a.getChannelData(0).every(v=>!v),'a missing sound plays');grainEditor(Project.channels[0]);await calm(10);assert(/missing.*Lost hum/.test($('dialog').querySelector('.grainSound strong').textContent),$('dialog').querySelector('.grainSound strong').textContent);
  }finally{$('dialog').close();}
 });
 await test('Clankbox 2.0 · a song with Grain Cloud saves and opens the same, and values outside their limits are refused',async()=>{
  const p=song({set:{edge:'Hard',freeze:'On',travel:-2,size:.6,root:127}}),doc=JSON.parse(JSON.stringify(toDocument(p,'Cloud',[library.item('factory:1:halo')])));validateDocument(doc);await loadDocument(doc);const saved=projectDocument();
  assert(saved.version===9&&!saved.needs.length,'format '+saved.version+', needs '+JSON.stringify(saved.needs));for(const k of [...Object.keys(def().params),'sampleId'])assert(saved.project.channels[0][k]===doc.project.channels[0][k],k);
  for(const change of [c=>c.spot=1.1,c=>c.size=0,c=>c.edge='Round',c=>c.root=128,c=>delete c.sampleId,c=>delete c.freeze]){const bad=structuredClone(doc);change(bad.project.channels[0]);let said=null;try{validateDocument(bad);}catch(e){said=e;}assert(said,'a wrong value got in: '+change);}
 });
}
