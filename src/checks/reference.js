import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,makePattern,patternClip,performanceSettings,pianoNote,toDocument} from '../core/project.js';
import {MASTER_LEVEL} from '../core/limits.js';
import {instrumentFor,plugins} from '../core/registry.js';
import {readPreset} from '../core/params.js';
import {loadCrusher} from '../engine/worklets.js';
import {engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {settings} from '../ui/instrument.js';
import {addChannel} from '../ui/rack.js';
import {drawRoll,notesChanged,openRoll,patternHere,pitchScroll,recordUnit,roll,snapUnit,timeScroll,zoomRoll} from '../ui/piano-roll.js';
import {inputOff,inputOn} from '../ui/live.js';
import {masterFader,masterKnob} from '../ui/transport.js';
import {mixerVisible} from '../ui/mixer.js';
import {travelHistory} from '../ui/history.js';
import {capture,difference} from './oscillators.js';
import {peakOf,toDb} from './dynamics.js';

const side=(data,ch=0)=>Float32Array.from({length:data.length/2},(_,i)=>data[2*i+ch]);
// Rising zero crossings, interpolated, give the frequency of a sine.
function frequency(x,rate){
 const found=[];
 for(let i=1;i<x.length;i++)if(x[i-1]<0&&x[i]>=0)found.push(i-x[i]/(x[i]-x[i-1]));
 return (found.length-1)*rate/(found.at(-1)-found[0]);
}
// The angle of one frequency under a Hann window. It falls as the phase advances.
export function angle(x,from,length,hz,rate){
 let a=0,b=0;
 for(let i=0;i<length;i++){
  const w=2*Math.PI*hz*i/rate,win=1-Math.cos(2*Math.PI*i/length);
  a+=x[from+i]*Math.cos(w)*win;b+=x[from+i]*Math.sin(w)*win;
 }
 return Math.atan2(b,a);
}
// The reference panel, row by row, then the two controls at the bottom.
const referenceControls=[1,2,3].flatMap(i=>['Shape','Invert','Phase','Detune','Coarse','Fine','Pan',...(i>1?['Level']:[])].map(name=>'o'+i+name)).concat(['am','randomize']);
export async function referenceChecks({test,assert,nap,log,key,gesture,loadDocument,startSnap}){
 const rate=engine.ctx.sampleRate;
 const click=(out,text)=>{
  out.click();const input=out.querySelector('input');
  assert(input&&input===document.activeElement,'no text box');
  input.value=text;key('Enter',{},input);
 };
 await test('Phase 19.2 · the Triple Osc window shows only the reference controls',async()=>{
  await loadDocument(toDocument(createProject(),'Panel',[]));
  addChannel('tripleOsc');const c=Project.channels.at(-1);settings(c);await nap(40);
  const content=$('content'),q=s=>content.querySelector(s);
  const visible=[...q('.oscPanel').querySelectorAll('[data-param]')].filter(x=>x.checkVisibility()).map(x=>x.dataset.param);
  log('Phase 19.2 visible Triple Osc controls',visible.map(key=>content.querySelector('[data-param='+key+'] .caps').textContent).join(', '));
  assert(JSON.stringify(visible)===JSON.stringify(referenceControls),'controls '+visible);
  // The picture of the waves shows the settings and cannot be edited.
  assert(!q('details,.envelopeView,.filterView,.oscStrip')&&[...content.querySelectorAll('canvas')].filter(x=>x.checkVisibility()).every(x=>x.matches('.waveScreen')&&!x.onpointerdown),'no strip, graph or Advanced');
  for(const key of ['attack','hold','decay','sustain','release','cutoff','q','hq','envelopeOn','filterOn','mono','slide','trim','spectrum'])assert(!q('[data-param='+key+']'),'extra control '+key);
  for(const key of ['o1Phase','o1Detune','o3Phase','o3Detune']){
   const s=q('[data-param='+key+'] .slider.bipolar');assert(s&&s.getAttribute('aria-orientation')==='horizontal','centred slider '+key);
  }
  assert(q('[data-param=o1Phase] [role=slider]').getAttribute('aria-valuemin')==='-180'&&q('[data-param=o1Detune] [role=slider]').getAttribute('aria-valuemax')==='50','ranges');
  for(const i of [1,2,3])assert(content.querySelectorAll('[data-param=o'+i+'Shape] [role=radio]').length===7&&q('[data-param=o'+i+'Invert] button[aria-pressed]'),'shape buttons and Invert '+i);
  assert(q('[data-param=o2Level] [role=slider]').title.includes('Share of what row 3 leaves'),'Mix level tooltip');
  assert(q('.presetTools .channelSettingsButton')&&q('.presetTools select')&&q('.presetTools .savePreset'),'header');
  // Click to type, then double-click returns to the centre.
  click(q('[data-param=o1Detune] output'),'-25');click(q('[data-param=o1Phase] output'),'-90');
  assert(c.o1Detune===-25&&c.o1Phase===-90,'typed '+c.o1Detune+' '+c.o1Phase);
  for(const key of ['o1Detune','o1Phase'])q('[data-param='+key+'] [role=slider]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
  assert(c.o1Detune===0&&c.o1Phase===0,'reset');
  $('dialog').close();
 });
 await test('Phase 19.2 · negative Detune swaps the sides, and Phase offset leads one side',async()=>{
  const tone=changes=>({...makeChannel('tripleOsc'),...changes});
  const hz=[];
  for(const o1Detune of [20,-20]){
   const x=await capture(tone({o1Shape:'Sine',o1Detune}),false,69,24000,8);
   hz.push(frequency(side(x,0).subarray(960),rate),frequency(side(x,1).subarray(960),rate));
  }
  const up=await capture(tone({o1Shape:'Sine',o1Detune:20}),false,69,9600,8),down=await capture(tone({o1Shape:'Sine',o1Detune:-20}),false,69,9600,8);
  const swap=Math.max(difference(side(up,0),side(down,1)),difference(side(up,1),side(down,0)));
  log('Phase 19.2 Detune +20 then −20 ct, left and right Hz, and largest difference of the swapped sides',...hz,swap);
  assert(Math.abs(hz[0]-hz[3])<.01&&Math.abs(hz[1]-hz[2])<.01&&hz[0]<440&&hz[1]>440&&swap<1e-6,'swap '+hz+' '+swap);
  const lead=[];
  for(const o1Phase of [90,-90,45]){
   const x=await capture(tone({o1Phase}),false,69,16384,8);
   let turn=(angle(side(x,0),4096,8192,440,rate)-angle(side(x,1),4096,8192,440,rate))/(2*Math.PI);
   turn-=Math.floor(turn);lead.push(turn>.5?turn-1:turn);
  }
  log('Phase 19.2 Phase offset +90°, −90°, +45°: cycles the right side starts ahead of the left',...lead);
  assert(Math.abs(lead[0]-.25)<1e-3&&Math.abs(lead[1]+.25)<1e-3&&Math.abs(lead[2]-.125)<1e-3,'phase '+lead);
 });
 await test('Phase 19.2 · Volume envelope and Filter off: steady notes, quick stops and no filter',async()=>{
  const c=makeChannel('tripleOsc');
  assert(c.envelopeOn==='Off'&&c.filterOn==='Off'&&c.o1Shape==='Saw'&&!c.o2Level&&!c.o3Level&&c.hq==='Off','default channel');
  // A square has one level, so any change of size is the envelope.
  const steps=2,held=Math.round(steps*15/Project.tempo*rate),x=side(await capture({...c,o1Shape:'Square'},false,69,held+960,steps));
  const steady=Math.abs(x[200]);let wobble=0,last=0;
  for(let i=96;i<held;i++)wobble=Math.max(wobble,Math.abs(Math.abs(x[i])-steady));
  for(let i=0;i<x.length;i++)if(x[i])last=i;
  const stop=(last+1-held)/rate*1000;
  log('Phase 19.2 groups off: largest change of a held note after the 2 ms fade, and ms from key release to silence',wobble,stop);
  assert(wobble<1e-7&&stop>0&&stop<=2.001,'steady '+wobble+' stop '+stop);
  // The generator alone, times the voice gain (velocity × 0.42), sample for sample.
  const filters=[],make=BaseAudioContext.prototype.createBiquadFilter;
  BaseAudioContext.prototype.createBiquadFilter=function(){filters.push(1);return make.call(this);};
  let voice;
  try{voice=await capture(c,false,64,4096,8);}finally{BaseAudioContext.prototype.createBiquadFilter=make;}
  const lead=8*128+64,ctx=new OfflineAudioContext(2,lead+4096,rate);await loadCrusher({ctx});
  const row=weight=>({shape:'Saw',weight,tune:0,cents:0,offset:0,pan:0,invert:false,start:0,seed:1,input:0});
  const node=new AudioWorkletNode(ctx,'clankerstudio-raw',{outputChannelCount:[2],processorOptions:{rows:[row(1),row(0),row(0)],am:false}});
  node.parameters.get('frequency').value=440*2**((64-69)/12);
  const gate=ctx.createConstantSource();gate.connect(node).connect(ctx.destination);gate.start(lead/rate);
  const plain=await ctx.startRendering(),gain=Math.fround(.82*.42);let worst=0;
  for(let ch=0;ch<2;ch++){const d=plain.getChannelData(ch);for(let i=0;i<4096;i++)worst=Math.max(worst,Math.abs(voice[2*i+ch]-Math.fround(d[lead+i]*gain)));}
  log('Phase 19.2 filter off: largest difference from generator × gain, and filters made',worst,filters.length);
  assert(worst===0&&!filters.length&&peakOf(voice)>.1,'filter path '+worst+' '+filters.length);
 });
 await test('Phase 19.2 · Channel settings window, switches, dimming and migration',async()=>{
  await loadDocument(toDocument(createProject(),'Settings',[]));
  addChannel('tripleOsc');const c=Project.channels.at(-1);settings(c);await nap(40);
  $('content').querySelector('.channelSettingsButton').click();await nap(40);
  const content=$('content'),q=s=>content.querySelector(s);
  const listed=[...content.querySelectorAll('[data-param]')].map(x=>x.dataset.param);
  log('Phase 19.2 Channel settings controls',listed.join(', '));
  const moved=['attack','hold','decay','sustain','release','pitchAmount','pitchAttack','pitchDecay','pitchSustain','pitchRelease','cutoff','q',
   'cutAmount','cutAttack','cutDecay','cutSustain','cutRelease','mono','slide'];
  assert(moved.every(key=>listed.includes(key))&&listed.length===moved.length+2&&listed.includes('envelopeOn')&&listed.includes('filterOn'),'controls '+listed);
  assert($('dialogTitle').textContent.includes('Channel settings')&&$('dialog').classList.contains('patch'),'window');
  const dimmed=()=>[...content.querySelectorAll('.groupOff')].map(x=>x.getAttribute('aria-label')).join();
  assert(dimmed()==='Volume envelope,Pitch envelope,Filter,Cutoff envelope','all dimmed '+dimmed());
  const pick=q('[data-param=envelopeOn] select');pick.value='On';pick.onchange();
  assert(c.envelopeOn==='On'&&dimmed()==='Filter,Cutoff envelope','switch '+dimmed());
  travelHistory(false);assert(Project.channels.at(-1).envelopeOn==='Off'&&dimmed()==='Volume envelope,Pitch envelope,Filter,Cutoff envelope','undo');
  [...$('dialogFoot').querySelectorAll('button')].find(b=>b.textContent==='Triple Osc').click();await calm(40);
  assert(q('.oscPanel [data-param=o1Shape]')&&!q('[data-param=attack]'),'back to the plugin window');
  $('dialog').close();await nap(20);
  // Every older channel and preset keeps both groups on.
  const bank=plugins.get('tripleOsc').presets,on=p=>p.values.envelopeOn==='On'&&p.values.filterOn==='On';
  assert(!on(bank[0])&&bank.slice(1).every(on),'factory presets');
  const old={...makeChannel('tripleOsc'),pluginVersion:4,o1Phase:270,o2Phase:180};delete old.envelopeOn;delete old.filterOn;
  assert(instrumentFor(old)&&old.pluginVersion===5&&old.envelopeOn==='On'&&old.filterOn==='On'&&old.o1Phase===-90&&old.o2Phase===180,'v4 channel');
  const values={...bank[0].values,o3Phase:300};delete values.envelopeOn;delete values.filterOn;
  const saved=readPreset({pluginId:'tripleOsc',name:'Mine',values});
  assert(saved.values.envelopeOn==='On'&&saved.values.filterOn==='On'&&saved.values.o3Phase===-60,'saved preset');
 });
 await test('Phase 19.2 · Piano roll Line snap follows zoom, and Alt bypasses snap',async()=>{
  assert(startSnap==='line'&&$('noteSnap').options[0].textContent==='Line','Line is the default '+startSnap);
  const p=createProject(true),ch=makeChannel('tripleOsc'),pat=makePattern('Line',[ch],16);
  ch.o1Shape='Square';p.tempo=120;p.channels=[ch];p.patterns=[pat];p.pattern=pat.id;p.playlist.clips=[patternClip(pat,0,0)];p.master.slots.fill(null);
  for(const strip of p.mixer)strip.sends.fill(0);
  await loadDocument(toDocument(p,'Line',[]));
  $('noteSnap').value='line';$('chord').value='Single';$('magnet').checked=false;
  roll.lastLength=null;roll.zoom=1;roll.center=60;openRoll(Project.channels[0]);$('drawNotes').click();await nap(80);timeScroll.scrollLeft=0;
  assert($('rollTip').textContent.includes('Alt bypasses snap'),'hint');
  const canvas=$('pianoCanvas'),notes=()=>patternHere().notes[Project.channels[0].id];
  const pos=(t,k=60)=>[roll.gutter+t*roll.step-timeScroll.scrollLeft,roll.ruler+(127.5-k)*roll.h-pitchScroll.scrollTop];
  const g=canvas.getContext('2d'),pixel=(t,k)=>{const [x,y]=pos(t,k);return g.getImageData(Math.round(x)*canvas.width/canvas.clientWidth,y*canvas.height/canvas.clientHeight,1,1).data.join();};
  const zoomTo=async step=>{zoomRoll(step/roll.step);timeScroll.scrollLeft=0;drawRoll();await nap(20);};
  const resize=(to,opts)=>{
   notes().length=0;const n=pianoNote(60,2,1);notes().push(n);notesChanged();drawRoll();
   const [x,y]=pos(3);gesture(canvas,[x-2,y],[x-2+(to-1)*roll.step,y],opts);return notes()[0].length;
  };
  await zoomTo(64);
  const fine=snapUnit(),half=resize(.5),drawnFine=pixel(2.5,63)!==pixel(2.62,63);
  const free=resize(.37,{altKey:true});
  await zoomTo(32);
  const coarse=snapUnit(),whole=resize(.5),drawnCoarse=pixel(2.5,63)!==pixel(2.62,63);
  await zoomTo(10);const far=snapUnit();
  $('noteSnap').value='1';await zoomTo(64);const chosen=snapUnit();$('noteSnap').value='line';
  log('Phase 19.2 Line snap at 64 and 32 px per step: snap, length after dragging a 1/16 note back by half, half-step line drawn',fine,half,drawnFine,coarse,whole,drawnCoarse);
  log('Phase 19.2 Line snap at 10 px per step, and the 1/16 menu choice at 64 px',far,chosen);
  assert(fine===.5&&half===.5&&drawnFine&&coarse===1&&whole===1&&!drawnCoarse&&far===4&&chosen===1,'line '+[fine,half,drawnFine,coarse,whole,drawnCoarse,far,chosen]);
  assert(Math.abs(free-.37)<.02&&Math.abs(free/.125-Math.round(free/.125))>.01,'Alt length '+free);
  // The freehand note plays for exactly its length. The generator fades over 96 frames after the key.
  await zoomTo(64);resize(.37,{altKey:true});
  const length=notes()[0].length,data=(await renderAudio('pattern')).getChannelData(0);
  // The key opens on the first sounding frame. It closes one frame after the last at full size.
  let first=-1;
  for(let i=0;i<data.length&&first<0;i++)if(data[i])first=i;
  const steady=Math.abs(data[first+200]);let full=first,tail=0;
  for(let i=first;i<data.length;i++)if(Math.abs(data[i])>=steady*.999)full=i;
  for(let i=full+97;i<data.length;i++)tail=Math.max(tail,Math.abs(data[i]));
  const frames=full+1-first,expected=length*15/Project.tempo*rate;
  log('Phase 19.2 Alt resize: length in steps, rendered and expected frames, largest level after the fade',length,frames,expected,tail);
  assert(Math.abs(frames-expected)<=1&&tail<1e-6&&Math.abs(first-2*15/Project.tempo*rate)<=1,'render '+frames+' '+expected+' at '+first);
  $('closeRoll').click();
 });
 await test('Phase 19.2 · Master volume reads as a percentage',async()=>{
  await loadDocument(toDocument(createProject(),'Master',[]));mixerVisible(true);await nap(40);
  const reads=()=>[$('masterLevel').querySelector('output').textContent,$('gainRead').textContent,document.querySelector('#mixStrip0 .mixDb').textContent].join();
  assert(Project.master.volume===MASTER_LEVEL&&reads()==='80%,80%,80%','new song '+reads());
  const typed=[];
  for(const text of ['50%','−6 dB','50']){click($('masterLevel').querySelector('output'),text);typed.push(Project.master.volume);}
  const apart=Math.abs(toDb(typed[0]/typed[1]));
  log('Phase 19.2 Master typed 50%, −6 dB and 50: settings, and dB apart for the first two',...typed,apart);
  assert(apart<.05&&typed[2]===typed[0]&&reads()==='50%,50%,50%','typed '+typed+' '+reads());
  masterFader.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
  assert(Project.master.volume===MASTER_LEVEL&&reads()==='80%,80%,80%'&&masterKnob.wheelSpec.format(1)==='100%','reset '+reads());
  mixerVisible(false);
 });
 // Zoomed out, Line snaps edits to beats, but recording still lands on steps.
 await test('Phase 19.3 · recording quantize with Line snap never goes coarser than a step',async()=>{
  const p=createProject(true),ch=makeChannel('tripleOsc'),pat=makePattern('Record',[ch],16);
  p.tempo=120;p.channels=[ch];p.patterns=[pat];p.pattern=pat.id;p.playlist.clips=[patternClip(pat,0,0)];
  await loadDocument(toDocument(p,'Record',[]));
  $('noteSnap').value='line';roll.zoom=1;openRoll(Project.channels[0]);await nap(60);
  zoomRoll(10/roll.step);await nap(20);
  const edit=snapUnit(),record=recordUnit(),quantize=performanceSettings.quantize;
  assert(edit===4&&record===1,'units '+edit+' '+record);
  performanceSettings.quantize=true;
  try{
   Project.record=true;engine.play();await nap(330);
   inputOn('key60',60,.8,'computer');await nap(60);inputOff('key60');engine.halt();
  }finally{Project.record=false;performanceSettings.quantize=quantize;}
  await nap(40);
  const notes=patternHere().notes[Project.channels[0].id],start=notes[0]?.start;
  log('Phase 19.3 Line snap at 10 px per step: edit snap, record snap, recorded start step',edit,record,start);
  assert(notes.length===1&&Number.isInteger(start)&&start%4!==0,'recorded at '+start);
  $('closeRoll').click();
 });
}
