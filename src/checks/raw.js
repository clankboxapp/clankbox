import {engine} from '../engine/audio-engine.js';
import {loadCrusher} from '../engine/worklets.js';
import {instrumentRegistry} from '../plugins.js';
import {Project,createProject,makeChannel,makePattern,patternClip,pianoNote,toDocument} from '../core/project.js';
import {factoryCycles} from '../core/cycles.js';
import {renderAudio} from '../engine/export.js';
import {addChannel} from '../ui/rack.js';
import {settings} from '../ui/instrument.js';
import {projectDocument} from '../ui/projects.js';
import {$} from '../ui/dom.js';
import {aliasLevel,capture,difference} from './oscillators.js';
import {peakOf,rmsOf,toDb} from './dynamics.js';

// The same bytes in every browser. test/raw.test.js compares this to its own
// render of the processor and to the reference mathematics.
const RAW_HASH='93b53964ff52c40710f1136a98ef6f6ce1a4a7b5ed56c5d0f092d3b53b9cbb1b';
const rawRow=changes=>({shape:'Saw',weight:1/3,tune:0,cents:0,offset:0,pan:0,invert:false,start:0,seed:9,input:0,...changes});
const rawRows=[rawRow({cents:9,offset:90,pan:-.3}),rawRow({shape:'Rounded saw',tune:7.03,start:.27,invert:true}),rawRow({shape:'Noise',pan:.5})];
const steady={attack:.002,decay:.005,sustain:1,cutoff:20000,q:.1};
const side=(data,ch=0)=>Float32Array.from({length:data.length/2},(_,i)=>data[2*i+ch]);
// Size and angle of one frequency under a Hann window.
function partial(x,from,length,hz,rate){
 let a=0,b=0;
 for(let i=0;i<length;i++){
  const w=2*Math.PI*hz*i/rate,win=(1-Math.cos(2*Math.PI*i/length))/length*2;
  a+=x[from+i]*Math.cos(w)*win;b+=x[from+i]*Math.sin(w)*win;
 }
 return {size:Math.hypot(a,b),angle:Math.atan2(b,a)};
}
const hzOf=note=>440*2**((note-69)/12);
// Rising zero crossings with interpolation. Suits a sine that changes pitch.
function crossings(x){
 const found=[];
 for(let i=1;i<x.length;i++)if(x[i-1]<0&&x[i]>=0)found.push(i-x[i]/(x[i]-x[i-1]));
 return found;
}
export async function rawChecks({test,assert,nap,log,gesture,loadDocument}){
 const rate=engine.ctx.sampleRate,tone=changes=>({...makeChannel('tripleOsc'),envelopeOn:'On',filterOn:'On',...steady,...changes});
 await test('Phase 19.1 · raw generator is bit-identical, with pitch and short fades',async()=>{
  const ctx=new OfflineAudioContext(2,12800,48000);await loadCrusher({ctx});
  const node=new AudioWorkletNode(ctx,'clankerstudio-raw',{outputChannelCount:[2],processorOptions:{rows:rawRows,am:false}}),key=ctx.createConstantSource();
  node.parameters.get('frequency').value=1234.5;node.parameters.get('detune').value=0;
  key.connect(node).connect(ctx.destination);key.start(64/48000);key.stop(9600/48000);
  const buffer=await ctx.startRendering(),bytes=new Float32Array(25600);
  bytes.set(buffer.getChannelData(0));bytes.set(buffer.getChannelData(1),12800);
  const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
  log('Phase 19.1 raw hash',hash);assert(hash===RAW_HASH,'raw output '+hash);
  const cents=[];
  for(const note of [33,64,93]){
   const x=side(await capture(tone({}),false,note,40960,8)),hz=hzOf(note),span=16384,turn=2*Math.PI*hz*span/rate;
   // The angle falls as the phase advances.
   let drift=partial(x,4096,8192,hz,rate).angle-partial(x,4096+span,8192,hz,rate).angle-turn;drift-=2*Math.PI*Math.round(drift/(2*Math.PI));
   cents.push(1200*Math.log2(1+drift/turn));
  }
  log('Phase 19.1 raw pitch error cents at 33, 64, 93',...cents);assert(cents.every(x=>Math.abs(x)<1),'pitch '+cents);
 });
 await test('Phase 19.1 · HQ off aliases, HQ on does not, and live equals offline',async()=>{
  const size=8192,bin=1021,hz=rate*bin/size,pitch=69+12*Math.log2(hz/440),levels=[];
  for(const hq of ['Off','On'])levels.push(aliasLevel(await capture(tone({hq}),false,pitch,2*size,4),size,bin));
  log('Phase 19.1 saw alias dBc, HQ off and on',hz,...levels);assert(levels[0]-levels[1]>=50,'aliases '+levels);
  const c={...tone({}),...instrumentRegistry.tripleOsc.presets.find(p=>p.name==='Detuned rave lead').values};
  const cases=[c,tone({o1Shape:'Custom',o1Cycle:factoryCycles()[1],o1Detune:12,o1Phase:90,o2Level:.4,o2Shape:'Noise'}),
   tone({am:'On',o3Shape:'Triangle',o3Level:.8,o3Coarse:-12}),tone({pitchAmount:12,cutAmount:.5,cutoff:900,hold:.02})];
  const deltas=[];
  for(const item of cases){
   const a=await capture(item),b=await capture(item),live=await capture(item,true);
   assert(peakOf(a)>.02&&a.every((x,i)=>Object.is(x,b[i])),'repeat');deltas.push(difference(a,live));
  }
  log('Phase 19.1 raw live versus offline',...deltas);assert(deltas.every(x=>x<1e-4),'live '+deltas);
  const p=await capture(tone({o1Shape:'Custom',o1Cycle:factoryCycles()[1]}),false,69,8192,8);
  assert(peakOf(p)>.1,'Custom sounds with HQ off');
 });
 await test('Phase 19.1 · the mix always makes up the whole',async()=>{
  const notes=[0,7,16],sines={o1Shape:'Sine',o2Coarse:7,o3Coarse:16};
  const parts=async changes=>{
   const x=side(await capture(tone({...sines,...changes}),false,60,24576,8));
   return notes.map(n=>partial(x,4096,16384,hzOf(60+n),rate).size);
  };
  const whole=(await parts({}))[0],spread=[];
  for(const o3Level of [1/3,.333,.33]){
   const sizes=await parts({o2Level:.5,o3Level}),db=sizes.map(toDb);spread.push(Math.max(...db)-Math.min(...db));
  }
  log('Phase 19.1 spread of three equal rows dB at 1/3, 33.3% and 33%',...spread);assert(spread[0]<.1&&spread[1]<.1,'equal '+spread);
  const sums=[];
  for(const [o2Level,o3Level] of [[0,0],[.5,.33],[.2,.9],[1,.4],[1,1]])sums.push(toDb((await parts({o2Level,o3Level})).reduce((a,b)=>a+b)/whole));
  log('Phase 19.1 total level dB as levels move',...sums);assert(sums.every(x=>Math.abs(x)<.05),'total '+sums);
 });
 await test('Phase 19.1 · cutoff envelope, pitch envelope, Mono and Slide',async()=>{
  const c=tone({cutoff:400,cutAmount:1,cutDecay:.06});
  const x=side(await capture(c,false,45,Math.round(.2*rate),12));
  const centroid=from=>{
   const n=Math.round(.02*rate);let top=0,sum=0;
   for(let hz=110;hz<16000;hz+=110){const s=partial(x,from,n,hz,rate).size;top+=s*hz;sum+=s;}
   return top/sum;
  };
  const first=centroid(0),last=centroid(x.length-Math.round(.02*rate));
  log('Phase 19.1 cutoff sweep centroid Hz, first and last 20 ms',first,last);assert(first>3*last,'sweep '+first+' '+last);
  const sine=tone({o1Shape:'Sine',pitchAmount:12,pitchSustain:1}),up=crossings(side(await capture(sine,false,69,9600,8)));
  const held=(up.length-1)*rate/(up.at(-1)-up[0]);
  const settle=crossings(side(await capture(tone({o1Shape:'Sine',pitchAmount:12,pitchDecay:.05}),false,69,19200,8)).subarray(9600));
  const rest=(settle.length-1)*rate/(settle.at(-1)-settle[0]);
  log('Phase 19.1 pitch envelope +12 st from A 440: start and end Hz',held,rest);
  assert(Math.abs(1200*Math.log2(held/880))<15&&Math.abs(1200*Math.log2(rest/440))<1,'bend '+held+' '+rest);
  for(const hq of ['Off','On']){
   const p=createProject(true),ch=tone({o1Shape:'Sine',mono:'On',slide:.1,hq}),pat=makePattern('Slide',[ch],16);
   p.tempo=120;p.channels=[ch];p.patterns=[pat];p.pattern=pat.id;p.playlist.clips=[patternClip(pat,0,0)];
   p.master.slots.fill(null);pat.notes[ch.id]=[pianoNote(57,0,6),pianoNote(69,4,8)];
   await loadDocument(toDocument(p,'Slide',[]));
   const data=(await renderAudio('pattern')).getChannelData(0),start=.5*rate;
   const around=t=>{const list=crossings(data.subarray(Math.round(start+(t-.009)*rate),Math.round(start+(t+.009)*rate)));return (list.length-1)*rate/(list.at(-1)-list[0]);};
   const track=[.03,.05,.07,.12].map(around);
   log('Phase 19.1 slide 220 to 440 Hz in 100 ms, HQ '+hq+', at 30, 50, 70, 120 ms',...track);
   [.3,.5,.7,1].forEach((u,i)=>assert(Math.abs(1200*Math.log2(track[i]/(220*2**u)))<45,'slide '+hq+' '+track));
  }
 });
 // Phase 19.2 moved the envelopes to Channel settings and hid the HQ switch.
 await test('Phase 19.1 · envelope drag and presets',async()=>{
  await loadDocument(toDocument(createProject(),'Panel',[]));
  addChannel('tripleOsc');const c=Project.channels.at(-1);settings(c);await nap(40);
  const q=s=>$('content').querySelector(s);
  assert(c.hq==='Off'&&c.o1Shape==='Saw'&&c.trim===1&&!c.o2Level&&!c.o3Level,'default sound');
  assert(!q('[data-param=trim]')&&!q('[data-param=spectrum]')&&!q('[data-param=o1Level]')&&!q('[data-param=hq]'),'hidden values');
  q('.channelSettingsButton').click();await nap(40);
  const osc=Project.channels.at(-1),canvas=q('[aria-label="Cutoff envelope"] canvas'),h=canvas.clientHeight,decay=osc.cutDecay;
  const widths=[osc.cutAttack,0,decay,.3,osc.cutRelease].map(Math.sqrt),scale=(canvas.clientWidth-8)/widths.reduce((a,b)=>a+b);
  const x=4+(widths[0]+widths[2])*scale,steps=Project.history.past.length;
  gesture(canvas,[x,h-5],[x+15,h-5-(h-10)/2]);
  assert(osc.cutDecay>decay*1.3&&Math.abs(osc.cutSustain-.5)<.05&&Project.history.past.length===steps+1,'envelope drag '+osc.cutDecay+' '+osc.cutSustain);
  $('dialog').close();
  const bank=instrumentRegistry.tripleOsc.presets,raw=bank.filter(p=>p.values.hq==='Off'),quiet=[];
  for(const preset of bank){const x=await capture({...makeChannel('tripleOsc'),...preset.values},false,60,9600,4);if(!(rmsOf(x,0,x.length)>.005)||!x.every(Number.isFinite))quiet.push(preset.name);}
  assert(!quiet.length,'silent presets '+quiet);assert(bank.length===18&&raw.length===18,'bank '+bank.length+' '+raw.length);
  const doc=projectDocument();await loadDocument(doc);assert(Project.channels.at(-1).hq==='Off'&&doc.version===9,'format');
 });
}
