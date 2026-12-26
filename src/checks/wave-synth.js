import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,makePattern,patternClip,pianoNote,toDocument} from '../core/project.js';
import {plugins} from '../core/registry.js';
import {validateDocument} from '../core/validation.js';
import {AudioEngine,engine} from '../engine/audio-engine.js';
import {loadCrusher} from '../engine/worklets.js';
import {renderAudio} from '../engine/export.js';
import {instrumentRegistry} from '../plugins.js';
import {projectDocument} from '../ui/projects.js';
import {settings} from '../ui/instrument.js';
import {addChannel} from '../ui/rack.js';
import {travelHistory} from '../ui/history.js';
import {capture,difference} from './oscillators.js';
import {peakOf,toDb} from './dynamics.js';
import {writeTable,OWN_SIZE} from '../plugins/wave/own-table.js';

const def=()=>plugins.get('wave');
const preset=name=>{const found=def().presets.find(p=>p.name===name);if(!found)throw new Error('Wave Synth has no preset '+name);return found.values;};
export const wave=(name,changes={})=>({...makeChannel('wave'),...structuredClone(name?preset(name):{}),...structuredClone(changes)});
const everything={aVoices:5,bOn:'On',bTable:'Vowels',bPos:.4,bVoices:3,noiseLevel:.1,f1Drive:.4,f2On:'On',f2Cut:150,links:[{from:'l1',to:'aPos',amount:.4},{from:'l2',to:'f1Cut',amount:.3},{from:'e2',to:'bPos',amount:-.3},{from:'rand',to:'aPan',amount:.3}]};
function song(channels,notes,{steps=12,length=16}={}){
 const p=createProject(true),pattern=makePattern('Wave',channels,length);
 p.channels=channels;p.patterns=[pattern];p.pattern=pattern.id;p.tempo=120;p.playlist.clips=[patternClip(pattern,0,0)];p.master.volume=1;p.master.slots.fill(null);
 for(const strip of p.mixer)strip.slots?.fill(null);
 for(const c of channels)pattern.notes[c.id]=notes.map(n=>Array.isArray(n)?pianoNote(...n):pianoNote(n,0,steps,100/127));
 return p;
}
const seconds=(d,rate,a,b)=>d.subarray(Math.round(a*rate),Math.round(b*rate)),loud=d=>Math.sqrt(d.reduce((s,x)=>s+x*x,0)/d.length);
export async function waveSynthChecks({test,assert,log,nap,key,loadDocument}){
 await test('Clankbox 1.4 · live · Wave Synth sounds the same live and in the export, and the same every time',async()=>{
  const apart=[];
  for(const c of [wave(),wave('String Machine'),wave('Warehouse Growl'),wave('',everything)]){
   // By hand an LFO follows the clock, so this compares notes whose rounds begin with them.
   for(const n of [1,2,3])c['l'+n+'Start']='Each note';
   const a=await capture(c),b=await capture(c),live=await capture(c,true);
   assert(peakOf(a)>.01&&a.every((x,i)=>Object.is(x,b[i])),'offline repeat');apart.push(difference(a,live));
  }
  log('Clankbox 1.4 Wave Synth live versus offline',...apart);assert(apart.every(x=>x<1e-4),'live '+apart);
 });
 await test('Clankbox 1.4 · a song with Wave Synth saves, opens and exports the same, with connections, shapes and an own table',async()=>{
  const own=writeTable('Mine',[Float64Array.from({length:OWN_SIZE},(_,i)=>Math.sin(2*Math.PI*i/OWN_SIZE)),Float64Array.from({length:OWN_SIZE},(_,i)=>i/OWN_SIZE*2-1)]);
  const channels=[wave('',everything),wave('Cathedral Dust'),wave('',{aTable:'Own',aOwn:own,aPos:.7,l2Shape:[[0,.5,.2],[.3,-1,-.8],[.3,1,0],[1,.25,0]]})],doc=JSON.parse(JSON.stringify(toDocument(song(channels,[52,59]),'Wave')));
  validateDocument(doc);await loadDocument(doc);const saved=projectDocument();assert(saved.version===9&&!saved.needs.length,'format '+saved.version+' '+saved.needs);
  for(const c of channels){const back=Project.channels.find(x=>x.id===c.id);for(const k of Object.keys(def().params))assert(JSON.stringify(back[k])===JSON.stringify(c[k]),'round trip '+k);}
  const one=(await renderAudio('pattern')).getChannelData(0).slice(),two=(await renderAudio('pattern')).getChannelData(0),off=difference(one,two);log('Clankbox 1.4 Wave Synth export twice',off);
  assert(peakOf(one)>.02&&off<1e-5,'export differs '+off);
  // A song that somebody changed by hand is refused as a whole.
  for(const change of [c=>c.links=[{from:'l1',to:'nothing',amount:1}],c=>c.l1Shape=[[0,9,0]],c=>c.aOwn='no table',c=>c.aPos=2]){
   const bad=JSON.parse(JSON.stringify(doc));change(bad.project.channels[0]);let said=null;try{validateDocument(bad);}catch(e){said=e;}assert(said,'a broken setting got in: '+change);
  }
 });
 await test('Clankbox 1.4 · LFOs of Wave Synth follow the song: a note in the second bar comes in where the round is',async()=>{
  // One round over two bars, and it only moves the volume: loud in the first half, almost silent in the second.
  const c=wave('',{subOn:'Off',f1On:'Off',e1A:.001,e1S:1,e1R:.01,l1Shape:[[0,1,0],[.5,1,0],[.5,-1,0],[1,-1,0]],l1Rate:'2 bars',links:[{from:'l1',to:'vol',amount:.7}]});
  const levels=async start=>{await loadDocument(toDocument(song([{...c,l1Start:start}],[[60,0,4,.8],[60,16,4,.8]],{length:32}),'LFO'));const a=await renderAudio('pattern'),d=a.getChannelData(0);return [loud(seconds(d,a.sampleRate,.05,.4)),loud(seconds(d,a.sampleRate,2.05,2.4))];};
  const song1=await levels('With song'),note=await levels('Each note');log('Clankbox 1.4 LFO bar 1 and bar 2, with the song and with the note',...song1,...note);
  assert(song1[0]>50*song1[1],'with the song '+song1);assert(Math.abs(note[0]/note[1]-1)<.02,'with each note '+note);
 });
 await test('Clankbox 1.4 · Mono and Glide of Wave Synth: one note at a time, and the pitch slides',async()=>{
  const c=wave('',{subOn:'Off',f1On:'Off',aPos:0,aPhase:0,e1A:.001,e1S:1,e1R:.02}),hz=(d,rate,a)=>{const x=seconds(d,rate,a,a+.03);let n=0,first=0,last=0;for(let i=1;i<x.length;i++)if(x[i-1]<0&&x[i]>=0){const at=i-1+x[i-1]/(x[i-1]-x[i]);if(!n++)first=at;last=at;}return (n-1)*rate/(last-first);};
  const heard=async changes=>{await loadDocument(toDocument(song([{...c,...changes}],[[60,0,8,.8],[72,4,8,.8]]),'Mono'));const a=await renderAudio('pattern');return {d:a.getChannelData(0),rate:a.sampleRate};};
  const poly=await heard({}),mono=await heard({mono:'On'}),glide=await heard({mono:'On',glide:.2});
  assert(loud(seconds(poly.d,poly.rate,.6,.9))>1.2*loud(seconds(mono.d,mono.rate,.6,.9)),'both notes sound with Mono off');
  const low=261.63,high=523.25,before=hz(mono.d,mono.rate,.4),after=hz(mono.d,mono.rate,.62),middle=hz(glide.d,glide.rate,.585),done=hz(glide.d,glide.rate,.75);log('Clankbox 1.4 Mono and Glide Hz',before,after,middle,done);
  assert(Math.abs(before/low-1)<.01&&Math.abs(after/high-1)<.01,'mono '+before+' '+after);assert(middle>low*1.2&&middle<high*.85&&Math.abs(done/high-1)<.01,'glide '+middle+' '+done);
 });
 await test('Clankbox 1.4 · every preset of Wave Synth: heard, at most −1 dBFS, no DC, and all in the menu under Synths',async()=>{
  const names=def().presets.map(p=>p.name),rows=[],heard=new Set();assert(names.length===28&&names[0]==='Default','presets '+names.length);
  for(const name of names){
   const c=wave(name),low=c.mono==='On'||c.aSemi===-12;await loadDocument(toDocument(song([c],low?[45]:[60,64,67]),name));const a=await renderAudio('pattern');let peak=0,dc=0,bad=0;
   for(const d of [a.getChannelData(0),a.getChannelData(1)]){let sum=0;for(const x of d){if(!Number.isFinite(x))bad++;peak=Math.max(peak,Math.abs(x));sum+=x;}dc=Math.max(dc,Math.abs(sum/d.length));}
   rows.push(name+' '+toDb(peak).toFixed(1));heard.add(a.getChannelData(0).slice(24000,24600).join());assert(!bad&&toDb(peak)>-30&&toDb(peak)<=-1&&dc<.01,name+' peak '+toDb(peak)+' dc '+dc+' bad '+bad);
  }
  assert(heard.size===names.length,'two presets sound the same: '+heard.size+' of '+names.length);
  log('Clankbox 1.4 Wave Synth preset peaks dBFS',rows.join(' · '));
  $('add').click();await nap(30);const item=$('dialog').querySelector('[data-plugin=wave]');assert(item?.dataset.group==='Synths'&&item.textContent.startsWith('Wave Synth'),'menu');item.click();await calm(30);assert(Project.channels.at(-1).type==='wave','inserted');$('dialog').close();
 });
 await test('Clankbox 1.4 · the window of Wave Synth: every number can be typed, a source is dragged onto a knob, and Undo takes it back',async()=>{
  await loadDocument(toDocument(createProject(),'Wave window',[]));addChannel('wave');const c=Project.channels.at(-1);settings(c);await nap(40);
  const dialog=$('dialog'),q=s=>dialog.querySelector(s),chip=k=>q('.waveSources [data-source='+k+']'),failed=[];let count=0;
  for(const k of ['e1','e2','e3','l1','l2','l3','vel','key','rand']){
   chip(k).click();await nap(10);assert(chip(k).getAttribute('aria-pressed')==='true','chip '+k);
   for(const out of dialog.querySelectorAll('output')){if(!out.checkVisibility())continue;count++;out.click();const input=out.querySelector('input');if(!input||document.activeElement!==input){failed.push(out.closest('.control')?.dataset.param);continue;}key('Escape',{},input);}
  }
  assert(count>250&&!failed.length,count+' numbers, not clickable: '+failed.join());
  const type=(s,text)=>{q(s+' output').click();const input=q(s+' output input');input.value=text;key('Enter',{},input);};
  type('[data-param=f1Cut]','1.2k');type('[data-param=aPos]','40');type('[data-param=aSemi]','-12');assert(Math.abs(c.f1Cut-1200)<1&&c.aPos===.4&&c.aSemi===-12,'typed '+c.f1Cut+' '+c.aPos+' '+c.aSemi);
  // Dragged with a pointer: down on the chip, across, and up over the knob. Beside a knob nothing happens.
  const middle=n=>{const r=n.getBoundingClientRect();return {clientX:r.left+r.width/2,clientY:r.top+r.height/2,button:0,buttons:1,pointerId:1,bubbles:true,cancelable:true};};
  const pull=(from,to)=>{from.setPointerCapture=()=>{};const a=middle(from),b=middle(to);from.dispatchEvent(new PointerEvent('pointerdown',a));from.dispatchEvent(new PointerEvent('pointermove',{...a,clientX:a.clientX+9}));from.dispatchEvent(new PointerEvent('pointermove',b));const over=!!q('.waveOver');from.dispatchEvent(new PointerEvent('pointerup',b));return over;};
  assert(pull(chip('e2'),q('[data-param=f1Cut] .knob')),'the knob shows that it takes the source');assert(JSON.stringify(c.links)==='[{"from":"e2","to":"f1Cut","amount":0.3}]','dropped '+JSON.stringify(c.links));
  assert(q('[data-param=f1Cut] .waveRings path')?.dataset.from==='e2'&&!q('.waveOver,.waveTakes'),'ring');assert(document.activeElement===q('.waveLink [role=slider]'),'the focus is on Amount');
  const size=q('[data-param=f1Cut] .waveRings').getBoundingClientRect(),knob=q('[data-param=f1Cut] .knob').getBoundingClientRect();assert(size.left<knob.left&&size.right>knob.right&&Math.abs((size.left+size.right)/2-(knob.left+knob.right)/2)<1,'the ring goes around the knob');
  await nap(5);assert(!pull(chip('e2'),q('#dialogFoot .patchInfo'))&&c.links.length===1,'dropped beside');
  key('ArrowRight',{},q('.waveLink [role=slider]'));assert(Math.abs(c.links[0].amount-.305)<1e-9,'amount by key '+c.links[0].amount);
  travelHistory(false);assert(c.links[0].amount===.3,'undo amount');travelHistory(false);assert(!c.links.length&&!q('.waveRings path')&&!q('.waveLink'),'undo connection');travelHistory(true);assert(c.links.length===1&&q('.waveLink'),'redo');
  // The same with two lists and a button, for the keyboard. Twice is once.
  const [from,into]=dialog.querySelectorAll('.waveAdd select'),connect=[...dialog.querySelectorAll('.waveAdd button')].at(-1);from.value='l2';into.value='aFine';connect.click();connect.click();assert(c.links.length===2&&c.links[1].amount===.15&&q('.waveSources .on').dataset.source==='l2','lists');
  q('.waveLink .waveRemove').click();assert(c.links.length===1&&c.links[0].from==='l2','remove');
  dialog.close();
 });
 await test('Clankbox 1.4 · LFOs of Wave Synth are drawn with the pointer and with the keyboard, and an own table comes from a file',async()=>{
  await loadDocument(toDocument(createProject(),'Wave shapes',[]));addChannel('wave');const c=Project.channels.at(-1);settings(c);await nap(40);const dialog=$('dialog'),q=s=>dialog.querySelector(s);
  q('.waveSources [data-source=l2]').click();await nap(20);const canvas=q('.waveLfo'),shape=q('.waveLfoSettings select');canvas.setPointerCapture=()=>{};
  assert(shape.value==='Sine','starts as a sine, '+shape.value);shape.value='Triangle';shape.dispatchEvent(new Event('change'));assert(c.l2Shape.length===2,'ready shape');
  canvas.focus();for(const [name,how] of [['ArrowRight'],['ArrowDown'],['ArrowDown'],['ArrowRight',{shiftKey:true}]])key(name,how??{},canvas);assert(JSON.stringify(c.l2Shape[1])==='[0.563,0.8,0]','by key '+JSON.stringify(c.l2Shape));
  assert(shape.selectedOptions[0].textContent==='Drawn'&&/point 2 of 2/.test(canvas.getAttribute('aria-label')),'says '+canvas.getAttribute('aria-label'));
  key('Insert',{},canvas);assert(c.l2Shape.length===3,'insert');key('Delete',{},canvas);assert(c.l2Shape.length===2,'delete');
  const at=(x,y)=>{const r=canvas.getBoundingClientRect(),s=r.width/canvas.offsetWidth;return {clientX:r.left+s*(8+x*(canvas.clientWidth-16)),clientY:r.top+s*(8+(1-y)/2*(canvas.clientHeight-16)),button:0,buttons:1,pointerId:1,bubbles:true,cancelable:true};};
  const pull=(a,b)=>{canvas.dispatchEvent(new PointerEvent('pointerdown',at(...a)));canvas.dispatchEvent(new PointerEvent('pointermove',at(...b)));canvas.dispatchEvent(new PointerEvent('pointerup',at(...b)));};
  pull([.563,.8],[.26,.5]);assert(JSON.stringify(c.l2Shape[1])==='[0.25,0.5,0]','dragged on the grid '+JSON.stringify(c.l2Shape));
  pull([.6,-.2],[.6,.3]);assert(Math.abs(c.l2Shape[1][2])>.2,'bent '+JSON.stringify(c.l2Shape));travelHistory(false);assert(c.l2Shape[1][2]===0,'undo bend');
  // Undo and Redo of a point: the picture, the words for the keyboard and the list of shapes all go along.
  const spoken=()=>{const [,n,all]=/point (\d+) of (\d+) at/.exec(canvas.getAttribute('aria-label'));return Number(all)===c.l2Shape.length&&Number(n)<=Number(all);},seen=()=>canvas.toDataURL()+canvas.getAttribute('aria-label')+q('.waveLfoSettings select').selectedOptions[0].textContent,had=JSON.stringify(c.l2Shape),was=seen();canvas.focus();key('Insert',{},canvas);const more=JSON.stringify(c.l2Shape),now=seen();assert(more!==had&&now!==was,'a point more');
  travelHistory(false);assert(JSON.stringify(c.l2Shape)===had&&spoken(),'undo of a point says '+canvas.getAttribute('aria-label'));travelHistory(true);assert(JSON.stringify(c.l2Shape)===more&&spoken(),'redo of a point says '+canvas.getAttribute('aria-label'));travelHistory(false);
  canvas.dispatchEvent(new MouseEvent('dblclick',at(.75,.9)));assert(c.l2Shape.length===3&&Math.abs(c.l2Shape[2][0]-.75)<.01,'double-click adds');canvas.dispatchEvent(new MouseEvent('dblclick',at(...c.l2Shape[2])));assert(c.l2Shape.length===2,'and removes');
  q('[data-param=l2Sync] button').click();assert(q('[data-param=l2Rate]').hidden&&!q('[data-param=l2Hz]').hidden,'Speed instead of Rate');
  // A WAV of 16 bits with two cycles of 2,048 samples: a sine, then its octave.
  const n=4096,bytes=new DataView(new ArrayBuffer(44+2*n)),write=(o,s)=>[...s].forEach((x,i)=>bytes.setUint8(o+i,x.charCodeAt(0)));write(0,'RIFF');bytes.setUint32(4,36+2*n,true);write(8,'WAVEfmt ');bytes.setUint32(16,16,true);bytes.setUint16(20,1,true);bytes.setUint16(22,1,true);bytes.setUint32(24,44100,true);bytes.setUint32(28,88200,true);bytes.setUint16(32,2,true);bytes.setUint16(34,16,true);write(36,'data');bytes.setUint32(40,2*n,true);
  for(let i=0;i<n;i++)bytes.setInt16(44+2*i,20000*Math.sin(2*Math.PI*(i<2048?1:2)*i/2048),true);
  const give=async(input,data,name)=>{const box=new DataTransfer();box.items.add(new File([data],name));input.files=box.files;input.dispatchEvent(new Event('change'));for(let i=0;i<60&&$('toast').hidden;i++)await nap(20);await nap(60);};
  const input=q('.waveOsc input[type=file]');await give(input,bytes.buffer,'Two sines.wav');for(let i=0;i<50&&c.aTable!=='Own';i++)await nap(20);
  assert(c.aTable==='Own'&&c.aOwn.startsWith('Two sines:2:')&&q('[data-param=aTable] select').selectedOptions[0].textContent==='Own: Two sines','own table '+c.aTable+' '+c.aOwn.slice(0,30));
  const before=c.aOwn;await give(input,new Uint8Array(500),'broken.wav');assert(c.aOwn===before&&/WAV/.test($('toast').textContent),'a broken file says '+$('toast').textContent);
  travelHistory(false);assert(c.aTable==='Basics'&&c.aOwn==='','undo');dialog.close();
 });
 await test('Clankbox 1.4 · what 16 notes of Wave Synth cost',async()=>{
  const speed=async(c,count,length)=>{
   const rate=48000,host=new AudioEngine();host.ctx=new OfflineAudioContext(2,rate*length,rate);await loadCrusher(host);const bus=host.ctx.createGain();bus.connect(host.ctx.destination);
   host.buses.set(c.id,{gain:bus,audible:true});host.instruments.set(c.id,new instrumentRegistry.wave.class(host,c));host.scheduling=true;
   for(let i=0;i<count;i++)host.dispatch({channel:c,note:{id:900+i,key:36+i*3,velocity:.787,length:64,pan:0,start:0},pattern:{id:31,length:64}},0,.01);
   const t=performance.now(),b=await host.ctx.startRendering(),ms=performance.now()-t;assert(peakOf(b.getChannelData(0))>.001,'silent');return ms/10/length;
  };
  const plain=await speed(wave(),16,3),seven=await speed(wave('',{...everything,aVoices:7,bVoices:7}),16,3),wall=await speed(wave('String Machine'),16,3);
  log('Clankbox 1.4 Wave Synth, 16 notes in percent of one core: start sound, everything on with 14 voices, String Machine with 9',plain.toFixed(1),seven.toFixed(1),wall.toFixed(1));assert(seven<100,'cannot keep up: '+seven);
 });
}
