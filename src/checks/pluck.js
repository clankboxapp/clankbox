import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,makePattern,patternClip,pianoNote,toDocument} from '../core/project.js';
import {channelTarget} from '../core/automation.js';
import {plugins} from '../core/registry.js';
import {validateDocument} from '../core/validation.js';
import {engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {projectDocument} from '../ui/projects.js';
import {travelHistory} from '../ui/history.js';
import pluckEditor from '../plugins/pluck/panel.js';
import {fullRun} from './groups.js';
import {armCapture,liveDifference} from './live-capture.js';

const def=()=>plugins.get('pluck');
// Chords on and between the beats, a line above them, and the same key twice while it rings.
const SONG=[...[[0,[45,52,57,60,64]],[2,[45,52,57,60]],[6,[45,57,60,64]],[8,[41,48,53,57,60]],[14,[43,50,55,59]]].flatMap(([at,keys])=>keys.map(k=>[k,at,1.8,.8])),[72,4,.5,1],[72,5,.5,.6],[76,10,3,.9]];
function song({bars=2,set={},notes=SONG,tempo=112}={}){
 const p=createProject(true),c={...makeChannel('pluck'),route:1,...set},q=makePattern('Strings',[c],16);p.channels=[c];p.patterns=[q];p.pattern=q.id;p.tempo=tempo;p.master.volume=1;p.master.slots.fill(null);for(const s of p.mixer)s.slots.fill(null);
 q.notes[c.id]=notes.map(([key,start,long,velocity])=>pianoNote(key,start,long,velocity));p.playlist.clips=Array.from({length:bars},(_,i)=>patternClip(q,0,i*16));p.mode='song';return p;
}
const heard=async(loadDocument,p)=>{await loadDocument(toDocument(p,'Strings',[]));const a=await renderAudio('song');return {d:a.getChannelData(0).slice(),rate:a.sampleRate};};
const power=(x,a=0,b=x.length)=>{let e=0;for(let i=Math.floor(a);i<b;i++)e+=x[i]*x[i];return Math.sqrt(e/(b-a));};
export async function pluckChecks({test,assert,until,log,nap,loadDocument}){
 await test('Clankbox 2.0 · live · Plucked Strings are the same live and in the export, with strums in turns, a moving Bright and strings that ring on',async()=>{
  const p=song({set:{strum:.02,way:'In turns',after:'Ring on',ring:1.4}});p.playlist.clips.push({id:9001,type:'automation',track:1,start:0,length:32,target:channelTarget(p.channels[0],'bright'),offset:0,name:'x',points:[{step:0,value:.2,curve:'linear'},{step:20,value:.9,curve:'linear'},{step:32,value:.3,curve:'linear'}]});
  const {d,rate}=await heard(loadDocument,p);await loadDocument(toDocument(p,'Strings',[]));const frames=Math.round(rate*(fullRun()?4:2.5)),wanted=new Float32Array(frames);
  const most=await liveDifference(async()=>{
   engine.halt();await nap(400);const tap=await armCapture(engine.ctx,engine.analyser,frames);
   try{const data=tap.record();data.catch(()=>{});await engine.play();const at=Math.round((tap.start-engine.anchor)*rate);if(at<0){engine.halt();throw Error('the song began after the recording, '+at);}const got=await data;for(let i=0;i<frames;i++)wanted[i]=d[at+i]??0;return got;}finally{tap.close();engine.halt();}
  },wanted,frames,log);
  log('Clankbox 2.0 Plucked Strings live versus export',most);assert(power(wanted)>.01,'the song is silent');assert(most<1e-4,'live '+most);
 });
 await test('Clankbox 2.0 · Plucked Strings strum a chord from low to high or from high to low, also when it is a very short one',async()=>{
  const keys=[45,57,69],hear=async way=>{
   const {d,rate}=await heard(loadDocument,song({bars:1,set:{strum:.1,way,body:0,after:'Ring on',place:.5},notes:keys.map(k=>[k,0,.2,.8])}));
   // When each of the three is there for the first time: half as strong as it gets.
   return keys.map(k=>{const hz=440*2**((k-69)/12)*(k===57?1:1),size=Math.round(rate*.04),at=[];for(let t=0;t<.42;t+=.01){let re=0,im=0;const a=Math.round(t*rate);for(let i=0;i<size;i++){const w=.5-.5*Math.cos(2*Math.PI*i/size),x=2*Math.PI*hz*i/rate;re+=d[a+i]*w*Math.cos(x);im+=d[a+i]*w*Math.sin(x);}at.push(Math.hypot(re,im));}const top=Math.max(...at);return at.findIndex(v=>v>top/2)*.01;});
  };
  const down=await hear('Down'),up=await hear('Up');assert(down[2]>down[0]+.12&&up[0]>up[2]+.12,'down '+down.map(v=>v.toFixed(2))+', up '+up.map(v=>v.toFixed(2)));
 });
 await test('Clankbox 2.0 · every preset of Plucked Strings plays a song at a sane level, and the window shows, plays and undoes',async()=>{
  const said=[];for(const {name,values} of def().presets){const {d,rate}=await heard(loadDocument,song({bars:1,set:values})),loud=20*Math.log10(power(d,0,rate*2));let peak=0;for(const v of d)peak=Math.max(peak,Math.abs(v));said.push(name+' '+loud.toFixed(1)+' dB, peak '+peak.toFixed(2));assert(loud>-32&&loud<-9&&peak<1.2,name+': '+loud+' dB, peak '+peak);}
  log('Clankbox 2.0 presets of Plucked Strings',said.join(' · '));assert(said.length>=9,'presets '+said.length);
  await loadDocument(toDocument(song({notes:[]}),'Strings',[]));const c=Project.channels[0];pluckEditor(c);await calm(20);
  try{
   const q=s=>$('dialog').querySelector(s),steps=()=>Project.history.past.length,canvas=q('.pluckPanel canvas'),r=canvas.getBoundingClientRect(),send=(type,x,y)=>canvas.dispatchEvent(new PointerEvent(type,{clientX:r.left+x*r.width,clientY:r.top+y*r.height,button:0,buttons:1,pointerId:1,bubbles:true,cancelable:true}));canvas.setPointerCapture=()=>{};
   const before=steps(),was=[c.place,c.hard];send('pointerdown',.7,.6);send('pointermove',.6,.9);send('pointerup',.6,.9);await calm(10);assert(c.place>.35&&c.hard>.8&&steps()===before+1,'pulled: '+c.place+' '+c.hard+', steps '+(steps()-before));assert([...engine.voices].some(v=>v.channel===c),'letting go plays nothing');
   travelHistory(false);await calm(10);assert(Project.channels[0].place===was[0]&&Project.channels[0].hard===was[1],'Undo');assert(q('[data-param=place] output').textContent==='16%','the knob says '+q('[data-param=place] output').textContent);
   engine.stopPreviews?.();[...$('dialog').querySelectorAll('.pluckTry button')].at(-1).click();const strings=[...engine.voices].filter(v=>v.note&&v.param&&!v.cancelled&&Math.abs(v.start-Math.max(...[...engine.voices].map(v=>v.start)))<1e-6);assert(strings.length===6,'the chord has '+strings.length+' strings');const waits=strings.sort((a,b)=>a.note-b.note).map(v=>v.param('wait').value);assert(waits.every((w,i)=>!i||w>waits[i-1]),'the hand jumps: '+waits);
   const panel=q('.pluckPanel');assert(panel.scrollWidth<=panel.clientWidth+1&&$('content').scrollHeight<=$('content').clientHeight+1,'too big: '+$('content').scrollHeight+' of '+$('content').clientHeight);for(const x of panel.querySelectorAll('.caps,output,button'))assert(x.scrollWidth<=x.clientWidth+1||!x.clientWidth,'cut off: '+x.textContent);
  }finally{engine.stopPreviews?.();$('dialog').close();}
 });
 await test('Clankbox 2.0 · a song with Plucked Strings saves and opens the same, and values outside their limits are refused',async()=>{
  const doc=JSON.parse(JSON.stringify(toDocument(song({set:{way:'Up',after:'Ring on',strum:.12,ring:14,metal:1}}),'Strings',[])));validateDocument(doc);await loadDocument(doc);const saved=projectDocument();assert(saved.version===9,'format '+saved.version);for(const k of Object.keys(def().params))assert(saved.project.channels[0][k]===doc.project.channels[0][k],k);
  for(const change of [c=>c.place=.6,c=>c.ring=0,c=>c.way='Left',c=>c.strum=-1,c=>delete c.metal]){const bad=structuredClone(doc);change(bad.project.channels[0]);let said=null;try{validateDocument(bad);}catch(e){said=e;}assert(said,'a wrong value got in: '+change);}
 });
}
