import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,makeFx,makePattern,patternClip,pianoNote,toDocument} from '../core/project.js';
import {chordsNow} from '../core/chords.js';
import {plugins} from '../core/registry.js';
import {timeline} from '../core/clips.js';
import {validateDocument} from '../core/validation.js';
import {engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {projectDocument} from '../ui/projects.js';
import {commitEdit,travelHistory} from '../ui/history.js';
import {mixView,putEffect,renderMixer} from '../ui/mixer.js';
import {showPane} from '../ui/dock.js';
import {fullRun} from './groups.js';
import {armCapture} from './live-capture.js';

const def=()=>plugins.get('vocoder'),preset=name=>structuredClone(def().presets.find(p=>p.name===name).values);
const voco=(name='Default',settings={})=>{const fx=makeFx('vocoder');Object.assign(fx.values,preset(name),settings);return fx;};
const MINOR=[45,57,60,64],MAJOR=[41,57,60,65];
// A channel that hums on Insert 1 stands for the voice. Another one plays two chords on Insert 3, and is heard by nobody but the vocoder.
function song(fx,{bars=2,chords=[MINOR,MAJOR]}={}){
 const p=createProject(true),voice={...makeChannel('fmDuo'),route:1},pad={...makeChannel('fmDuo'),route:3,mute:false},q=makePattern('A',[voice,pad],16),r=makePattern('B',[voice,pad],16);p.channels=[voice,pad];p.patterns=[q,r];p.pattern=q.id;p.tempo=120;p.master.volume=1;p.master.slots.fill(null);for(const s of p.mixer)s.slots.fill(null);
 [q,r].forEach((x,i)=>{x.notes[voice.id]=[0,3,6,10].map(at=>pianoNote(36,at,2,.95));x.notes[pad.id]=(chords[i]??[]).map(note=>pianoNote(note,0,16,.8));});
 p.playlist.clips=Array.from({length:bars},(_,i)=>patternClip(i%2?r:q,0,i*16));p.mode='song';p.mixer[0].slots[0]=fx;p.mixer[2].volume=0;return p;
}
const heard=async(loadDocument,p,scope='song')=>{await loadDocument(toDocument(p,'Words',[]));const a=await renderAudio(scope);return {d:a.getChannelData(0).slice(),rate:a.sampleRate};};
const names=list=>JSON.stringify(list.map(c=>[c.at,...c.keys]));
export async function vocoderChecks({test,assert,log,nap,until,loadDocument}){
 await test('Clankbox 1.8 · the Vocoder gets the chords of what plays: of the song, of a part of it that goes round, or of one pattern',async()=>{
  await loadDocument(toDocument(song(voco()),'Words',[]));const whole=names([{at:0,keys:[9,0,4]},{at:16,keys:[5,9,0]}]);
  assert(names(chordsNow(timeline('song')))===whole,'the song '+names(chordsNow(timeline('song'))));assert(names(chordsNow(timeline('region')))===whole,'a part of the song');
  Project.pattern=Project.patterns[1].id;assert(names(chordsNow(timeline('pattern')))===names([{at:0,keys:[5,9,0]}]),'one pattern '+names(chordsNow(timeline('pattern'))));
  for(const x of Project.patterns)for(const list of Object.values(x.notes))list.length=0;assert(!chordsNow(timeline('song')).length,'chords without a note');
 });
 await test('Clankbox 1.8 · live · the Vocoder follows new notes, one pattern and the end of the song while it plays',async()=>{
  const p=song(voco('Every Word'),{bars:2});p.loop=true;await loadDocument(toDocument(p,'Words',[]));
  const held=async()=>{const e=engine.mixer.strips[1].path.effects[0];e.telemetry=null;e.processor.port.postMessage('read');await until(()=>e.telemetry,'an answer');return e.telemetry.held?.join(' ');};
  await engine.play();await nap(700);const first=await held();await until(()=>engine.at(engine.ctx.currentTime)%32>17.5,'the second bar');await nap(250);const second=await held();assert(first==='9 0 4'&&second==='5 9 0','the chords '+first+' and '+second);
  await until(()=>engine.at(engine.ctx.currentTime)%32<12&&engine.at(engine.ctx.currentTime)%32>2,'the start again');await nap(250);assert(await held()==='9 0 4','round again '+await held());
  const pad=Project.channels[1].id;engine.change(()=>{for(const x of Project.patterns)x.notes[pad]=[43,59,62,67].map(n=>pianoNote(n,0,16,.8));engine.invalidateScore();});commitEdit('Other chords');await nap(700);assert(await held()==='7 11 2','new notes '+await held());engine.halt();
 });
 await test('Clankbox 1.8 · live · the Vocoder says the same words live and in the export, with the synth in it and with another insert',async()=>{
  for(const fx of [voco('Every Word'),voco('Night Drive',{glide:0}),voco('Choir Machine',{sidechain:'Insert 3',glide:0})]){
   const p=song(fx,{bars:4}),{d:whole,rate}=await heard(loadDocument,p),frames=Math.round(rate*(fullRun()?7:3.5));let best=9;
   // Now and then the browser itself lets a recording slip, so the closest of up to three counts.
   for(let round=0;round<3&&best>.02;round++){
    engine.halt();await nap(500);const tap=await armCapture(engine.ctx,engine.analyser,frames);let got,at;
    try{const data=tap.record();data.catch(()=>{});await engine.play();at=Math.round((tap.start-engine.anchor)*rate);if(at<0)continue;got=await data;}finally{tap.close();engine.halt();}
    const live=got.data??got;let off=0,all=0;for(let i=0;i<frames;i++){const x=whole[at+i]??0;off+=(live[i*2]-x)**2;all+=x*x;}best=Math.min(best,Math.sqrt(off/all));
   }
   log('Clankbox 1.8 Vocoder live versus export, share that differs',best.toFixed(5));assert(best<.02,JSON.stringify(fx.values.sidechain)+' differs by '+best);
  }
 });
 await test('Clankbox 1.8 · every preset of the Vocoder is heard at once in a song, keeps the synth that was chosen, and is one Undo step',async()=>{
  const open=async(name,values)=>{await loadDocument(toDocument(song(voco(name,values)),'Words',[]));showPane('mixer');mixView.id=1;mixView.slot=0;renderMixer();await calm(10);};
  const q=s=>$('mixDetail').querySelector(s),pick=()=>q('.presetTools select'),synth=()=>q('select[aria-label="Synth"]'),v=()=>Project.mixer[0].slots[0].values,said=[],plain=await heard(loadDocument,song(makeFx('gain',0))),loud=x=>Math.sqrt(x.reduce((s,y)=>s+y*y,0)/x.length);
  await open('Default',{});assert(synth().selectedOptions[0].textContent==='Built-in'&&![...synth().options].some(o=>o.value==='Insert 1'),'it can listen to itself');
  synth().value='Insert 3';synth().onchange();await calm(10);assert(v().sidechain==='Insert 3'&&q('select[aria-label="Sound"]').disabled&&/Insert 3/.test(q('.vocoder .infoLine').textContent),'another insert');
  for(const {name} of def().presets){
   const before=Project.history.past.length;pick().value=[...pick().options].find(o=>o.textContent===name).value;pick().dispatchEvent(new Event('change'));await calm(10);assert(v().sidechain==='Insert 3'&&pick().selectedOptions[0].textContent===name,name+' takes the synth away, or its name is not shown');
   if(Project.history.past.length>before){travelHistory(false);await calm(5);travelHistory(true);await calm(5);assert(Object.entries(preset(name)).every(([k,x])=>k==='sidechain'||v()[k]===x),name+' after Redo');}
   const change=loud((await heard(loadDocument,song(voco(name)))).d)/loud(plain.d);said.push(name+' '+(20*Math.log10(change)).toFixed(1)+' dB');assert(change>.15&&change<3,name+' is '+change+' as loud');
   await open('Default',{sidechain:'Insert 3'});
  }
  engine.stopPreviews?.();log('Clankbox 1.8 presets of the Vocoder',said.join(' · '));
 });
 await test('Clankbox 1.8 · the window of the Vocoder says what it speaks on, fits, and every choice and knob is one Undo step',async()=>{
  await loadDocument(toDocument(song(null),'Words',[]));showPane('mixer');mixView.id=1;putEffect(1,0,'vocoder');renderMixer();await calm(10);
  const q=s=>$('mixDetail').querySelector(s),v=()=>Project.mixer[0].slots[0].values,line=()=>q('.vocoder .infoLine').textContent,panel=()=>q('.fxPanel'),steps=()=>Project.history.past.length,knob=label=>[...panel().querySelectorAll('[role=slider]')].find(k=>k.getAttribute('aria-label')===label);
  assert(/Put a recording of your voice/.test(line()),'at first '+line());const bands=Array(24).fill(.1),tell=held=>{panel().live({bands:Float32Array.from(bands),hiss:0,held});return line();};
  assert(/^Speaks on A C E,/.test(tell([9,0,4])),line());assert(/^No chords in the song yet, so it speaks on G4/.test(tell(null)),line());
  let before=steps();const plays=q('select[aria-label="Plays"]');plays.value='Roots';plays.onchange();await calm(10);assert(v().notes==='Roots'&&steps()===before+1&&document.activeElement===q('select[aria-label="Plays"]'),'the choice, or the place of the keyboard');assert(/^Speaks on A,/.test(tell([9,0,4])),line());
  before=steps();const k=knob('Bands');k.focus();k.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true,cancelable:true}));await nap(30);assert(v().bands===25,'a key '+v().bands);
  travelHistory(false);travelHistory(false);await calm(10);assert(v().bands===24&&v().notes==='Chords'&&q('select[aria-label="Plays"]').value==='Chords','two steps back');
  assert(panel().scrollWidth<=panel().clientWidth+1,'too wide');for(const x of panel().querySelectorAll('.caps,output'))assert(x.scrollWidth<=x.clientWidth+1||!x.clientWidth,'cut off: '+x.textContent);
 });
 await test('Clankbox 1.8 · a song with the Vocoder saves and opens the same, and wrong values or a synth that hears itself are refused',async()=>{
  const fx=voco('Night Drive',{sidechain:'Insert 3',bands:40,note:61}),doc=JSON.parse(JSON.stringify(toDocument(song(fx),'Words',[])));validateDocument(doc);await loadDocument(doc);const saved=projectDocument();assert(saved.version===9&&!saved.needs.length,'format '+saved.needs);
  assert(JSON.stringify(Project.mixer[0].slots[0].values)===JSON.stringify(fx.values),'the settings changed');
  for(const change of [v=>v.bands=41,v=>v.bands=12.5,v=>v.sidechain='Insert 1',v=>v.sidechain='Insert 99',v=>v.sound='Nice',v=>v.formant=13,v=>delete v.gate]){const bad=structuredClone(doc);change(bad.project.mixer[0].slots[0].values);let said=null;try{validateDocument(bad);}catch(e){said=e;}assert(said,'a wrong value got in: '+change);}
 });
}
