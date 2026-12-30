import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,makeFx,makePattern,patternClip,pianoNote,toDocument} from '../core/project.js';
import {effectTarget} from '../core/automation.js';
import {plugins} from '../core/registry.js';
import {validateDocument} from '../core/validation.js';
import {engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {playbackStatus} from '../engine/status.js';
import {projectDocument} from '../ui/projects.js';
import {travelHistory} from '../ui/history.js';
import {mixView,putEffect,renderMixer} from '../ui/mixer.js';
import {showPane} from '../ui/dock.js';
import {fullRun} from './groups.js';
import {armCapture,liveDifference} from './live-capture.js';

const def=()=>plugins.get('multiband'),preset=name=>structuredClone(def().presets.find(p=>p.name===name).values);
const multi=(name,settings={})=>{const fx=makeFx('multiband');Object.assign(fx.values,preset(name),settings);return fx;};
// Chords from low to high, loud and soft, and as many bars as asked for.
function song(fx,{bars=2,strip=0}={}){
 const p=createProject(true),c={...makeChannel('fmDuo'),route:1},q=makePattern('Chords',[c],16);p.channels=[c];p.patterns=[q];p.pattern=q.id;p.tempo=120;p.master.volume=1;p.master.slots.fill(null);for(const s of p.mixer)s.slots.fill(null);
 q.notes[c.id]=[0,4,8,12].flatMap(at=>[36,55,64,91].map((note,i)=>pianoNote(note,at,3.5,at%8?.4:.95)));p.playlist.clips=Array.from({length:bars},(_,i)=>patternClip(q,0,i*16));p.mode='song';(strip<0?p.master:p.mixer[strip]).slots[0]=fx;return p;
}
const heard=async(loadDocument,p,scope='song')=>{await loadDocument(toDocument(p,'Bands',[]));const a=await renderAudio(scope);return {d:a.getChannelData(0).slice(),r:a.getChannelData(1).slice(),rate:a.sampleRate};};
const late=(fx,rate)=>def().latency(fx,rate);
export async function multibandChecks({test,assert,log,nap,key,until,loadDocument}){
 await test('Clankbox 1.8 · Multiband compressor on Neutral leaves a song as it is, and half mixed in it fits on the sound itself',async()=>{
  const plain=await heard(loadDocument,song(makeFx('gain',0))),{rate}=plain,n=plain.d.length-4000;
  for(const edits of [{},{low:60,high:12000},{low:800,high:800}]){
   const fx=multi('Neutral',edits),got=await heard(loadDocument,song(fx)),d=late(fx,rate);let most=0;for(let i=2000;i<n;i++)most=Math.max(most,Math.abs(got.d[i+d]-plain.d[i]),Math.abs(got.r[i+d]-plain.r[i]));assert(most<1e-5,JSON.stringify(edits)+' changes the sound by '+most);
   fx.mix=.5;const half=await heard(loadDocument,song(fx));most=0;for(let i=2000;i<n;i++)most=Math.max(most,Math.abs(half.d[i+d]-plain.d[i]));assert(most<1e-5,'half mixed in '+most);
  }
 });
 await test('Clankbox 1.8 · live · Multiband compressor is the same live and in the export, over the loop, with its knobs moved by automation',async()=>{
  const fx=multi('Louder master'),p=song(fx,{bars:4});p.loop=true;
  for(const [i,k] of ['midThreshold','loudness','highGain'].entries())p.playlist.clips.push({id:9001+i,type:'automation',track:1+i,start:0,length:64,target:effectTarget(fx,k),offset:0,name:k,points:[{step:0,value:.2+i*.2,curve:'linear'},{step:30,value:.75,curve:'linear'},{step:64,value:.2+i*.2,curve:'linear'}]});
  const twice=structuredClone(p);for(const c of p.playlist.clips)twice.playlist.clips.push({...structuredClone(c),id:c.id+500,start:c.start+64});const {d:both,rate}=await heard(loadDocument,twice);
  const doc=JSON.parse(JSON.stringify(toDocument(p,'Bands',[])));validateDocument(doc);await loadDocument(doc);const frames=Math.round(rate*(fullRun()?11:5));let at=0;const wanted=new Float32Array(frames);
  const most=await liveDifference(async()=>{
   engine.halt();await nap(400);const tap=await armCapture(engine.ctx,engine.analyser,frames);
   try{const data=tap.record();data.catch(()=>{});await engine.play();at=Math.round((tap.start-engine.anchor)*rate);if(at<0){engine.halt();throw Error('the song began after the recording, '+at);}const got=await data;for(let i=0;i<frames;i++)wanted[i]=both[at+i];return got;}finally{tap.close();engine.halt();}
  },wanted,frames,log);
  log('Clankbox 1.8 Multiband compressor live versus export',most);assert(most<1e-4,'live '+most);
 });
 await test('Clankbox 1.8 · every preset of the Multiband compressor changes a song, only Neutral does not, and none goes over its ceiling',async()=>{
  const plain=await heard(loadDocument,song(makeFx('gain',0))),power=x=>x.reduce((s,v)=>s+v*v,0),said=[];
  for(const {name,values} of def().presets){
   const fx=multi(name),got=await heard(loadDocument,song(fx)),d=late(fx,got.rate);let off=0,peak=0;for(let i=0;i<got.d.length-d;i++){off+=(got.d[i+d]-plain.d[i])**2;peak=Math.max(peak,Math.abs(got.d[i+d]));}
   const part=Math.sqrt(off/power(plain.d));said.push(name+' '+Math.round(part*100)+'% '+(10*Math.log10(power(got.d)/power(plain.d))).toFixed(1)+' dB');assert(name==='Neutral'?part<1e-4:part>.05,name+' changes '+part);if(values.ceiling<0)assert(peak<=10**(values.ceiling/20)*1.0001,name+' reaches '+peak);
  }
  log('Clankbox 1.8 presets of the Multiband compressor',said.join(' · '));
 });
 await test('Clankbox 1.8 · the window of the Multiband compressor: borders, thresholds, knobs, Solo and Mute, by hand and by key, each one Undo step',async()=>{
  await loadDocument(toDocument(song(null),'Bands window',[]));showPane('mixer');mixView.id=1;putEffect(1,0,'multiband');renderMixer();await calm(10);
  const q=s=>$('mixDetail').querySelector(s),v=()=>Project.mixer[0].slots[0].values,picture=()=>q('.bandPicture'),knob=label=>[...$('mixDetail').querySelectorAll('.fxPanel [role=slider]')].find(k=>k.getAttribute('aria-label')===label),steps=()=>Project.history.past.length;
  const place=hz=>Math.log10(hz/20)/3,send=(type,x,y)=>{const r=picture().getBoundingClientRect();picture().setPointerCapture=()=>{};picture().dispatchEvent(new (type.startsWith('pointer')?PointerEvent:MouseEvent)(type,{clientX:r.left+x*r.width,clientY:r.top+y*r.height,button:0,buttons:1,pointerId:1,bubbles:true,cancelable:true}));};
  let before=steps();send('pointerdown',place(120),.8);send('pointermove',place(200),.8);send('pointermove',place(300),.8);send('pointerup',place(300),.8);
  assert(Math.abs(v().low-300)<12&&steps()===before+1,'the border '+v().low+', steps '+(steps()-before));assert(/^(29|30|31)\d? Hz$/.test(knob('Low border').getAttribute('aria-valuetext')??'300 Hz'),'the knob says '+knob('Low border').getAttribute('aria-valuetext'));
  send('dblclick',place(v().low),.8);assert(v().low===120,'double-click '+v().low);
  before=steps();send('pointerdown',place(700),20/60);send('pointermove',place(700),30/60);send('pointermove',place(700),40/60);send('pointerup',place(700),40/60);assert(Math.abs(v().midThreshold+40)<1.2&&v().lowThreshold===-20&&v().highThreshold===-26&&steps()===before+1,'the threshold '+v().midThreshold);
  // It stops at its ends, and a press beside a line changes nothing.
  send('pointerdown',place(120),.8);send('pointermove',place(30),.8);send('pointerup',place(20.1),.8);assert(v().low===60,'lowest '+v().low);before=JSON.stringify(v());send('pointerdown',place(700),.05);send('pointermove',place(900),.2);send('pointerup',place(900),.2);assert(JSON.stringify(v())===before,'a press beside the lines');
  travelHistory(false);travelHistory(false);await calm(10);assert(v().low===120&&v().midThreshold===-20,'two steps back '+v().low+' '+v().midThreshold);
  const k=knob('High ratio');k.focus();key('ArrowUp',{},k);assert(v().highRatio>2,'a key '+v().highRatio);travelHistory(false);await calm(10);assert(v().highRatio===2&&Math.abs(Number(knob('High ratio').getAttribute('aria-valuenow'))-2)<1e-6,'Undo and the knob '+knob('High ratio').getAttribute('aria-valuenow'));
  const button=label=>q('[aria-label="'+label+'"]'),on=label=>button(label).getAttribute('aria-pressed')==='true';
  button('Low solo').click();await calm(5);assert(v().lowSolo==='On'&&on('Low solo')&&[...$('mixDetail').querySelectorAll('.bandRow.dim')].length===2,'Solo');button('High mute').click();await calm(5);assert(v().highMute==='On'&&on('High mute'),'Mute');
  travelHistory(false);travelHistory(false);await calm(10);assert(!on('Low solo')&&!on('High mute')&&!q('.bandRow.dim'),'Undo and the buttons');
  assert(q('[aria-label="Low threshold"]').closest('[data-automation],.control'),'automation');const panel=q('.fxPanel');assert(panel.scrollWidth<=panel.clientWidth+1,'too wide '+panel.scrollWidth+' of '+panel.clientWidth);
 });
 await test('Clankbox 1.8 · live · the picture of the Multiband compressor shows what is pressed, and the sign for the limiter goes out with the ceiling',async()=>{
  const fx=multi('Louder master',{lowThreshold:-40,lowRatio:10,highThreshold:0});await loadDocument(toDocument(song(fx,{bars:4,strip:-1}),'Bands',[]));
  const state=async()=>{const e=engine.mixer.strips[0].path.effects[0];e.telemetry=null;e.processor.port.postMessage('read');await until(()=>e.telemetry,'an answer');return e.telemetry;};
  engine.play();await nap(600);await state();await nap(300);const now=await state();engine.halt();assert(now.cut[0]>6&&now.cut[2]<.1&&now.top[0]>.01&&now.picture.length===2048&&now.picture.some(x=>x),'the picture: '+[...now.cut].map(x=>x.toFixed(1))+' '+now.top);
  assert(playbackStatus(engine).limiter==='active','no limiter');Project.master.slots[0].values.ceiling=0;engine.mixer.sync();assert(playbackStatus(engine).limiter==='off','a limiter that is off counts');
 });
 await test('Clankbox 1.8 · a song with the Multiband compressor saves and opens the same, and values outside their limits are refused',async()=>{
  const fx=multi('Glue the drums',{lowSolo:'On',highMute:'On'}),doc=JSON.parse(JSON.stringify(toDocument(song(fx),'Bands',[])));validateDocument(doc);await loadDocument(doc);const saved=projectDocument();assert(saved.version===9&&!saved.needs.length,'format '+saved.needs);assert(JSON.stringify(Project.mixer[0].slots[0].values)===JSON.stringify(fx.values),'the settings changed');
  for(const change of [v=>v.low=20,v=>v.high=300,v=>v.midRatio=0,v=>v.lowSolo='Maybe',v=>v.ceiling=1,v=>delete v.loudness]){const bad=structuredClone(doc);change(bad.project.mixer[0].slots[0].values);let said=null;try{validateDocument(bad);}catch(e){said=e;}assert(said,'a wrong value got in: '+change);}
 });
}
