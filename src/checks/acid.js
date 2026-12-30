import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,makeFx,makePattern,patternClip,pianoNote,toDocument} from '../core/project.js';
import {channelTarget} from '../core/automation.js';
import {plugins} from '../core/registry.js';
import {scales} from '../core/scale.js';
import {validateDocument} from '../core/validation.js';
import {engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {projectDocument} from '../ui/projects.js';
import {travelHistory} from '../ui/history.js';
import acidEditor from '../plugins/acid/panel.js';
import {readLine} from '../plugins/acid/line.js';
import {fullRun} from './groups.js';
import {armCapture,liveDifference} from './live-capture.js';

const def=()=>plugins.get('acid');
// Plain notes, slides over one and two steps, accents, a rest, and a note that is held.
const LINE=[[33,0,.6,.8],[33,1,1.1,1],[45,2,.6,.8],[36,4,1.1,.8],[40,5,1.1,1],[33,6,.6,.5],[31,8,2.6,.8],[43,10,.6,1],[33,12,1,.8],[45,13,1,.8],[38,14.5,1.1,1],[33,15,1,.8]];
function song({bars=2,set={},notes=LINE,length=16}={}){
 const p=createProject(true),c={...makeChannel('acid'),route:1,...set},q=makePattern('Line',[c],length);p.channels=[c];p.patterns=[q];p.pattern=q.id;p.tempo=126;p.master.volume=1;p.master.slots.fill(null);for(const s of p.mixer)s.slots.fill(null);
 q.notes[c.id]=notes.map(([key,start,long,velocity])=>pianoNote(key,start,long,velocity));p.playlist.clips=Array.from({length:bars},(_,i)=>patternClip(q,0,i*length));p.mode='song';return p;
}
const heard=async(loadDocument,p,scope='song')=>{await loadDocument(toDocument(p,'Acid',[]));const a=await renderAudio(scope);return {d:a.getChannelData(0).slice(),rate:a.sampleRate};};
const power=(x,a=0,b=x.length)=>{let e=0;for(let i=Math.floor(a);i<b;i++)e+=x[i]*x[i];return Math.sqrt(e/(b-a));};
export async function acidChecks({test,assert,log,nap,key,loadDocument}){
 await test('Clankbox 1.8 · live · Acid Bass is the same live and in the export, over the loop, with slides, accents and a moving Cutoff',async()=>{
  const p=song({bars:2,set:{slide:.1}});p.loop=true;const lane=(id,start)=>({id,type:'automation',track:1,start,length:32,target:channelTarget(p.channels[0],'cutoff'),offset:0,name:'x',points:[{step:0,value:.2,curve:'linear'},{step:20,value:.8,curve:'linear'},{step:32,value:.2,curve:'linear'}]});
  p.playlist.clips.push(lane(9001,0));const twice=structuredClone(p);for(const c of p.playlist.clips)twice.playlist.clips.push({...structuredClone(c),id:c.id+500,start:c.start+32});const {d:both,rate}=await heard(loadDocument,twice);
  await loadDocument(toDocument(p,'Acid',[]));const frames=Math.round(rate*(fullRun()?6.5:4.5)),wanted=new Float32Array(frames);let at=0;
  const most=await liveDifference(async()=>{
   engine.halt();await nap(400);const tap=await armCapture(engine.ctx,engine.analyser,frames);
   try{const data=tap.record();data.catch(()=>{});await engine.play();at=Math.round((tap.start-engine.anchor)*rate);if(at<0){engine.halt();throw Error('the song began after the recording, '+at);}const got=await data;for(let i=0;i<frames;i++)wanted[i]=both[at+i];return got;}finally{tap.close();engine.halt();}
  },wanted,frames,log);
  log('Clankbox 1.8 Acid Bass live versus export',most);assert(power(wanted)>.01,'the song is silent');assert(most<1e-4,'live '+most);
 });
 await test('Clankbox 1.8 · live · Acid Bass keeps its line together while notes change and while keys are played into it',async()=>{
  await loadDocument(toDocument(Object.assign(song(),{loop:true}),'Acid',[]));const c=Project.channels[0],inst=()=>engine.instruments.get(c.id),sounds=()=>[...engine.voices].filter(v=>v.node&&!v.cancelled&&v.start<=engine.ctx.currentTime&&v.end>engine.ctx.currentTime&&!(v.chokedAt<=engine.ctx.currentTime));
  await engine.play();await nap(300);let most=0;
  for(let i=0;i<25;i++){engine.change(()=>{Project.patterns[0].notes[c.id][i%12].key=31+i%14;engine.invalidateScore();});if(i%5===2)inst().trigger(52,.8,engine.soon(),.2);await nap(40);most=Math.max(most,sounds().length);}
  assert(most===1,'sounds at a time '+most);const data=new Float32Array(2048);engine.analyser.getFloatTimeDomainData(data);let loud=0;for(let i=0;i<8;i++){engine.analyser.getFloatTimeDomainData(data);loud=Math.max(loud,power(data));await nap(50);}assert(loud>.01,'silent after the changes '+loud);
  engine.halt();await nap(250);engine.analyser.getFloatTimeDomainData(data);assert(power(data)<1e-4,'it goes on after Stop '+power(data));assert(![...engine.voices].some(v=>v.node),'voices left');
 });
 await test('Clankbox 1.8 · Acid Bass slides where a note reaches into the next one, starts anew where it does not, and accents only loud notes',async()=>{
  const plain={cutoff:400,scream:0,sweep:0,drive:0,slide:.4,accent:1},hear=(long,velocity=.8,set=plain)=>heard(loadDocument,song({bars:1,set,notes:[[33,0,long,.8],[43,1,.9,velocity]]})),step=.25*60/126;
  const tone=({d,rate},hz)=>{const a=Math.round(step*rate),b=Math.round(2*step*rate);let re=0,im=0;for(let i=a;i<b;i++){const w=.5-.5*Math.cos(2*Math.PI*(i-a)/(b-a)),t=2*Math.PI*hz*i/rate;re+=d[i]*w*Math.cos(t);im+=d[i]*w*Math.sin(t);}return Math.hypot(re,im);};
  const slid=await hear(1.1),apart=await hear(.9),there=440*2**((43-69)/12);assert(tone(apart,there)>tone(slid,there)*1.8,'slide '+tone(slid,there)+', new start '+tone(apart,there));
  const loud=await hear(.9,.95,{accent:1}),soft=await hear(.9,.94,{accent:1}),part=x=>power(x.d,step*x.rate,1.9*step*x.rate);assert(part(loud)>part(soft)*1.15,'accent '+part(loud)+', plain '+part(soft));
 });
 await test('Clankbox 1.8 · every preset of Acid Bass plays a line at a sane level, and slides and accents are heard in each',async()=>{
  const said=[];
  for(const {name,values} of def().presets){
   const {d}=await heard(loadDocument,song({bars:1,set:values})),flat=(await heard(loadDocument,song({bars:1,set:values,notes:LINE.map(([k,s,l,v])=>[k,s,Math.min(l,.6),Math.min(v,.8)])}))).d,loud=20*Math.log10(power(d,0,d.length*.8));let peak=0,off=0;for(let i=0;i<d.length;i++){peak=Math.max(peak,Math.abs(d[i]));off+=(d[i]-(flat[i]??0))**2;}
   const part=Math.sqrt(off/d.length)/power(d);said.push(name+' '+loud.toFixed(1)+' dB, peak '+peak.toFixed(2));assert(loud>-26&&loud<-8&&peak<1&&part>.3,name+': '+loud+' dB, peak '+peak+', slides and accents '+part);
  }
  log('Clankbox 1.8 presets of Acid Bass',said.join(' · '));assert(said.length>=9,'presets '+said.length);
 });
 await test('Clankbox 1.8 · the window of Acid Bass: New pattern, notes, accents and slides by hand and by key, each one Undo step, and the Piano Roll has the same',async()=>{
  await loadDocument(toDocument(song({notes:[],length:32}),'Acid window',[]));const c=Project.channels[0],p=Project.patterns[0];Project.pattern=p.id;acidEditor(c);await calm(10);
  const q=s=>$('dialog').querySelector(s),cell=i=>$('dialog').querySelectorAll('.acidStep')[i],button=(i,what)=>cell(i).querySelectorAll('button')[['note','accent','slide'].indexOf(what)],notes=()=>p.notes[c.id],steps=()=>Project.history.past.length,said=()=>q('.acidLine .infoLine').textContent;
  try{
   assert(/is empty/.test(said()),said());let before=steps();[...$('dialog').querySelectorAll('button')].find(b=>b.textContent==='New pattern').click();await calm(5);const first=JSON.stringify(notes());assert(steps()===before+1&&notes().length>=12&&notes().some(n=>n.start>=16)&&/ minor\./.test(said()),'New pattern '+notes().length+' '+said());
   const line=readLine(notes(),0,32);line.slice(0,16).forEach((s,i)=>assert((button(i,'note').getAttribute('aria-pressed')==='true')===!!s&&(button(i,'accent').getAttribute('aria-pressed')==='true')===!!s?.accent&&(button(i,'slide').getAttribute('aria-pressed')==='true')===!!s?.slide,'step '+(i+1)+' shows something else'));
   assert(notes().every(n=>scales.Minor.includes(((n.key-9)%12+12)%12)),'an empty song is in A minor');
   [...$('dialog').querySelectorAll('button')].find(b=>b.textContent==='New pattern').click();await calm(5);assert(JSON.stringify(notes())!==first,'the same line again');travelHistory(false);await calm(10);assert(JSON.stringify(p.notes[c.id])===first,'Undo brings the first line back');
   // The second roll was made while only steps 1 to 16 were shown, so the others were left alone. From the second half the first stays.
   const half=(list,late)=>JSON.stringify(list.filter(n=>n.start>=16===late).map(n=>[n.key,n.start,n.length,n.velocity])),roll=()=>[...$('dialog').querySelectorAll('button')].find(b=>b.textContent==='New pattern').click(),shows=async bar=>{const b=q('.acidHead select');b.value=String(bar);b.onchange();await calm(5);};
   for(const late of [false,true]){
    await shows(late?1:0);const all=notes();let other=false;before=steps();for(let i=0;i<4;i++){roll();await calm(5);assert(half(notes(),!late)===half(all,!late),'it changed steps that are not shown');other||=half(notes(),late)!==half(all,late);}
    assert(other&&steps()===before+4,'the shown steps stay the same, or '+(steps()-before)+' steps');for(let i=0;i<4;i++)travelHistory(false);await calm(10);assert(JSON.stringify(p.notes[c.id])===first,'Undo');
   }
   await shows(0);
   // By hand: a step on and off, its note by key and by drag, accent and slide.
   const free=readLine(notes(),0,16).findIndex((s,i)=>!s&&i<15);if(free>=0){before=steps();button(free,'note').click();await calm(5);assert(readLine(notes(),0,16)[free]&&steps()===before+1,'add a note');button(free,'note').click();await calm(5);assert(!readLine(notes(),0,16)[free],'remove it');}
   const at=()=>readLine(notes(),0,16)[0],was=at().key;before=steps();button(0,'note').focus();key('ArrowUp',{},button(0,'note'));await calm(5);assert(at().key===was+2&&steps()===before+1,'a key, '+was+' to '+at().key);key('ArrowUp',{shiftKey:true},button(0,'note'));assert(at().key===was+14&&steps()===before+2,'an octave '+at().key);travelHistory(false);travelHistory(false);await calm(10);assert(at().key===was,'back '+at().key);
   const send=(type,y,where=button(0,'note'))=>where.dispatchEvent(new PointerEvent(type,{clientX:where.getBoundingClientRect().left+9,clientY:y,button:0,buttons:1,pointerId:1,bubbles:true,cancelable:true}));button(0,'note').setPointerCapture=()=>{};before=steps();send('pointerdown',300);send('pointermove',290);send('pointermove',271);send('pointerup',271);button(0,'note').click();await nap(20);assert(at()&&at().key>was+4&&steps()===before+1,'a drag '+was+' to '+at()?.key+', steps '+(steps()-before));
   const accent=at().accent,slide=at().slide;button(0,'accent').click();button(0,'slide').click();await calm(5);assert(at().accent===!accent&&at().slide===!slide,'accent and slide');travelHistory(false);travelHistory(false);await calm(10);assert(at().accent===accent&&at().slide===slide,'both back');
   const bars=q('.acidHead select');bars.value='1';bars.onchange();assert(/^Step 17/.test(button(0,'note').getAttribute('aria-label'))&&button(15,'slide').disabled,'the second half '+button(0,'note').getAttribute('aria-label'));
   const panel=q('.acidPanel');assert(panel.scrollWidth<=panel.clientWidth+1,'too wide');for(const x of panel.querySelectorAll('.caps,output,button'))assert(x.scrollWidth<=x.clientWidth+1||!x.clientWidth,'cut off: '+x.textContent);
  }finally{engine.stopPreviews?.();$('dialog').close();}
 });
 await test('Clankbox 1.8 · steps in the Beat Grid play Acid Bass too, show in its window, and become notes with the first slide',async()=>{
  const doc=song({notes:[]});for(const [i,pitch,velocity] of [[0,-27+3,.85],[3,-22,1],[4,-24,.85]])Object.assign(doc.patterns[0].tracks[doc.channels[0].id][i],{on:true,pitch,velocity});
  const {d,rate}=await heard(loadDocument,doc),step=.25*60/126*rate;assert(power(d,0,step)>.02&&power(d,3*step,4*step)>.02&&power(d,1.6*step,2.9*step)<1e-4,'steps '+power(d,0,step)+' '+power(d,1.6*step,2.9*step));
  const c=Project.channels[0],p=Project.patterns[0];Project.pattern=p.id;acidEditor(c);await calm(10);
  try{const cells=()=>[...$('dialog').querySelectorAll('.acidStep')];assert(cells().map(x=>x.classList.contains('on')?1:0).join('')==='1001100000000000'&&cells()[3].querySelectorAll('button')[1].getAttribute('aria-pressed')==='true','the steps are not shown');
   cells()[3].querySelectorAll('button')[2].click();await calm(5);assert(p.notes[c.id].length===3&&!p.tracks[c.id].some(s=>s.on)&&readLine(p.notes[c.id])[3].slide&&readLine(p.notes[c.id])[3].accent,'notes '+JSON.stringify(p.notes[c.id]));
   travelHistory(false);await calm(10);assert(!Project.patterns[0].notes[c.id].length&&Project.patterns[0].tracks[c.id].filter(s=>s.on).length===3,'Undo');
   // Steps count as notes as well: in a longer pattern those behind the shown ones stay.
   const long=song({notes:[],length:32});for(const i of [0,20,27])Object.assign(long.patterns[0].tracks[long.channels[0].id][i],{on:true,pitch:-24});$('dialog').close();await loadDocument(toDocument(long,'Acid steps',[]));const d=Project.channels[0],r=Project.patterns[0];Project.pattern=r.id;acidEditor(d);await calm(10);const before=Project.history.past.length;
   [...$('dialog').querySelectorAll('button')].find(b=>b.textContent==='New pattern').click();await calm(5);assert(r.notes[d.id].filter(n=>n.start>=16).map(n=>n.start).join()==='20,27'&&r.notes[d.id].filter(n=>n.start<16).length>=6&&!r.tracks[d.id].some(s=>s.on)&&Project.history.past.length===before+1,'steps that are not shown: '+JSON.stringify(r.notes[d.id].map(n=>n.start)));
   travelHistory(false);await calm(10);assert(!r.notes[d.id]?.length||!Project.patterns[0].notes[d.id].length,'Undo of both');
  }finally{$('dialog').close();}
 });
 await test('Clankbox 1.8 · a song with Acid Bass saves and opens the same, and values outside their limits are refused',async()=>{
  const doc=JSON.parse(JSON.stringify(toDocument(song({set:{shape:'Square',cutoff:900,scream:1}}),'Acid',[])));validateDocument(doc);await loadDocument(doc);const saved=projectDocument();assert(saved.version===9,'format '+saved.version);for(const k of Object.keys(def().params))assert(Project.channels[0][k]===doc.project.channels[0][k],k+' changed');
  for(const change of [c=>c.cutoff=20,c=>c.scream=1.1,c=>c.shape='Sine',c=>c.slide=-1,c=>delete c.accent]){const bad=structuredClone(doc);change(bad.project.channels[0]);let said=null;try{validateDocument(bad);}catch(e){said=e;}assert(said,'a wrong value got in: '+change);}
 });
}
