import {calm} from './calm.js';
import {$,pct} from '../ui/dom.js';
import {drawPhone,setPhone} from '../ui/phone.js';
import {closeSheet,go,openSheet} from '../ui/phone-pages.js';
import {Project,createProject,makeChannel,makePattern,patternClip,pianoNote,toDocument} from '../core/project.js';
import {validateDocument} from '../core/validation.js';
import {ARP_MODES,newArp} from '../core/arp.js';
import {readMidi} from '../core/midi-file.js';
import {songNotes} from '../core/song-notes.js';
import {engine} from '../engine/audio-engine.js';
import {patternMidi,renderAudio,songMidi} from '../engine/export.js';
import {instrumentRegistry} from '../plugins.js';
import {plugins} from '../core/registry.js';
import {projectDocument} from '../ui/projects.js';
import {arpKeys,turnIntoNotes} from '../ui/arp.js';
import {travelHistory} from '../ui/history.js';
import {openRoll} from '../ui/piano-roll.js';
import {inputOff,inputOn} from '../ui/live.js';
import {timingOf} from '../ui/steps-or-notes.js';
import {difference} from './oscillators.js';
import {peakOf} from './dynamics.js';

const arp=(changes={})=>({...newArp(),on:true,...changes}),CHORD=[60,64,67];
// Two chords in a pattern of one bar, played twice, and the second clip begins in the middle.
function song(type,settings,{notes,twice=false}={}){
 const p=createProject(true),c=makeChannel(type),pattern=makePattern('Arp',[c],16);if(settings)c.app.arp=settings;
 p.channels=[c];p.patterns=[pattern];p.pattern=pattern.id;p.tempo=140;p.swing=.3;p.master.volume=1;p.master.slots.fill(null);for(const s of p.mixer)s.slots?.fill(null);
 pattern.notes[c.id]=notes??[...CHORD.map(k=>pianoNote(k,0,8,.7)),...[62,65,69].map(k=>pianoNote(k,8,7.5,.6))];
 p.playlist.clips=twice?[patternClip(pattern,0,0),{...patternClip(pattern,0,16),offset:5,length:9}]:[patternClip(pattern,0,0)];if(twice)p.mode='song';
 return p;
}
const keysOf=list=>list.map(n=>[Number(n.start.toFixed(4)),n.key,Number(n.length.toFixed(4))].join(' '));
export async function arpeggiatorChecks({test,assert,log,nap,key,until,loadDocument}){
 await test('Clankbox 1.4 · the arpeggiator plays on every instrument, and as notes its song sounds exactly the same',async()=>{
  // Chrome works out a falling pitch, as in Kick and Perc, a little differently now and then, with plain notes too: −78 dB at most.
  const apart=[],silent=[],diffs=[];
  for(const type of Object.keys(instrumentRegistry)){
   if(['layer','sampler','drumPads'].includes(type)||plugins.get(type).opensFile)continue;
   await loadDocument(toDocument(song(type,arp({octaves:2,gate:.5,swing:.2})),'Arp '+type));const c=Project.channels[0],one=await renderAudio('pattern'),again=await renderAudio('pattern');
   if(peakOf(one.getChannelData(0))<.003)silent.push(type);const off=difference(one.getChannelData(0),again.getChannelData(0));diffs.push(off);assert(off<5e-4,type+' differs between two exports: '+off);
   if(type!=='heldSine')continue;
   turnIntoNotes(c);assert(!c.app.arp.on&&Project.patterns[0].notes[c.id].length>12,'written down');const two=await renderAudio('pattern');apart.push(difference(one.getChannelData(0),two.getChannelData(0)));
  }
  log('Clankbox 1.4 arpeggiator against its own notes',...apart,'two exports, most',Math.max(...diffs));assert(!silent.length,'silent: '+silent);assert(apart.every(x=>x<1e-5),'notes '+apart);
 });
 await test('Clankbox 1.4 · Turn into notes writes the same keys at the same times in every order, and is one Undo step',async()=>{
  for(const mode of ARP_MODES)for(const scope of [false,true]){
   await loadDocument(toDocument(song('synth',arp({mode,rate:'1/16 T',octaves:2,gate:.4}),{twice:scope}),'Notes '+mode));const c=Project.channels[0],p=Project.patterns[0],before=JSON.stringify(projectDocument().project),steps=Project.history.past.length;
   const heard=()=>{const {notes}=songNotes(timingOf);return keysOf(notes.get(c.id).sort((a,b)=>a.start-b.start||a.key-b.key));},was=heard(),shown=arpKeys(p,c).length;
   assert(was.length>=shown*(scope?1.3:1),mode+' plays '+was.length+' of '+shown);
   turnIntoNotes(c);assert(p.notes[c.id].length===shown&&Project.history.past.length===steps+1,mode+' wrote '+p.notes[c.id].length+' in '+(Project.history.past.length-steps));
   const now=heard();
   // Random draws anew at every place, so only its first time can be the same, and in Pattern mode that is not the song's.
   if(mode==='Random')assert(!scope||now.filter(x=>Number(x.split(' ')[0])<16).join()===was.filter(x=>Number(x.split(' ')[0])<16).join(),'first round of Random');
   else assert(now.join()===was.join(),mode+' '+was+' → '+now);
   travelHistory(false);await calm(10);assert(JSON.stringify(projectDocument().project)===before,mode+' Undo');
  }
 });
 await test('Clankbox 1.4 · a song says that it needs the arpeggiator only while one is on, and without it is saved as always',async()=>{
  await loadDocument(toDocument(song('synth'),'Plain'));let doc=projectDocument();assert(JSON.stringify(doc.project.channels[0].app)==='{}'&&!doc.needs.length,'untouched');
  $('arpButton').click();$('arpOn').click();await calm(10);doc=projectDocument();assert(doc.needs.length===1&&doc.needs[0].build==='1.4'&&/^the arpeggiator .*open clankbox\.app for the newest version/.test(doc.needs[0].feature),'needs '+JSON.stringify(doc.needs));
  validateDocument(structuredClone(doc));for(const bad of [{mode:'Sideways'},{rate:'1/5'},{octaves:9},{gate:-1}]){const b=structuredClone(doc);Object.assign(b.project.channels[0].app.arp,bad);let said='';try{validateDocument(b);}catch(e){said=e.message;}assert(/arpeggiator/.test(said),JSON.stringify(bad)+' '+said);}
  await loadDocument(structuredClone(doc));assert(JSON.stringify(projectDocument().project)===JSON.stringify(doc.project),'round trip');$('arpOn').click();await calm(10);assert(!projectDocument().needs.length&&Project.channels[0].app.arp.on===false,'off again');
  // What a build says that does not know a feature.
  let said='';try{validateDocument({...doc,needs:[{feature:'something new',build:'9.9'}]});}catch(e){said=e.message;}assert(/needs Clankbox 9\.9 or newer, because it uses something new\. Open clankbox\.app for the newest version\./.test(said),said);$('arpButton').click();
 });
 await test('Clankbox 1.4 · MIDI files hold what the arpeggiator plays, for a pattern and for the song',async()=>{
  const read=async blob=>{const file=readMidi(new Uint8Array(await blob.arrayBuffer()));return JSON.stringify(file.parts.flatMap(p=>p.notes).map(n=>[n.key,n.start,n.end-n.start]).sort((a,b)=>a[1]-b[1]||a[0]-b[0]));};
  await loadDocument(toDocument(song('synth',arp({mode:'Down',octaves:2}),{twice:true}),'Midi'));const one=[await read(patternMidi()),await read(songMidi('Arp').blob)];
  turnIntoNotes(Project.channels[0]);const two=[await read(patternMidi()),await read(songMidi('Arp').blob)];
  assert(JSON.parse(one[0]).length===Project.patterns[0].notes[Project.channels[0].id].length,'pattern '+one[0]);assert(one[0]===two[0]&&one[1]===two[1],'differs');
 });
 await test('Clankbox 1.4 · the row of the arpeggiator: every control works, Undo brings it back, and the Piano Roll draws what plays',async()=>{
  await loadDocument(toDocument(song('synth'),'Row'));openRoll();await nap(40);const c=()=>Project.channels[0],canvas=$('pianoCanvas'),picture=()=>canvas.toDataURL(),plain=picture();
  assert($('arpTools').hidden,'closed at first');$('arpButton').click();assert(!$('arpTools').hidden&&$('arpButton').getAttribute('aria-expanded')==='true'&&$('arpNotes').disabled,'open');await nap(30);
  $('arpOn').click();await nap(30);assert(c().app.arp.on&&$('arpButton').classList.contains('on')&&!$('arpNotes').disabled&&picture()!==plain,'on and drawn');
  const pick=(id,value)=>{$(id).value=value;$(id).dispatchEvent(new Event('change'));};
  pick('arpMode','Chord');pick('arpRate','1/8 T');pick('arpOctaves','3');assert(JSON.stringify(c().app.arp)===JSON.stringify(arp({mode:'Chord',rate:'1/8 T',octaves:3})),JSON.stringify(c().app.arp));
  $('arpGate').querySelector('output').click();const input=$('arpGate').querySelector('output input');input.value='35';key('Enter',{},input);assert(c().app.arp.gate===.35,'gate '+c().app.arp.gate);
  key('ArrowUp',{},$('arpSwing').querySelector('[role=slider]'));assert(c().app.arp.swing>0,'swing by key');
  engine.verifyScore();travelHistory(false);travelHistory(false);await calm(10);assert(c().app.arp.gate===.6&&$('arpGate').querySelector('output').textContent==='60%','undo shows '+$('arpGate').querySelector('output').textContent);
  $('arpNotes').click();await calm(10);assert(!c().app.arp.on&&$('arpNotes').disabled&&!$('arpOn').checked&&!$('arpButton').classList.contains('on'),'notes');$('arpButton').click();assert($('arpTools').hidden,'closed');
 });
 await test('Clankbox 1.4 · Undo and Redo show in every control of the arpeggiator, on the computer and on a phone',async()=>{
  await loadDocument(toDocument(song('synth'),'Row'));openRoll();await nap(30);$('arpButton').click();const c=()=>Project.channels[0];
  // What the row says, against what the song says.
  const wrong=()=>{const a={...newArp(),...c().app.arp},says={on:$('arpOn').checked,button:$('arpButton').classList.contains('on'),notes:!$('arpNotes').disabled,mode:$('arpMode').value,rate:$('arpRate').value,octaves:Number($('arpOctaves').value),gate:$('arpGate').querySelector('output').textContent,swing:$('arpSwing').querySelector('output').textContent},wants={on:a.on,button:a.on,notes:a.on,mode:a.mode,rate:a.rate,octaves:a.octaves,gate:pct(a.gate),swing:pct(a.swing)};return Object.keys(wants).filter(k=>says[k]!==wants[k]).map(k=>k+' says '+says[k]+' and is '+wants[k]).join(', ');};
  const pick=(id,value)=>{$(id).value=value;$(id).dispatchEvent(new Event('change'));},steps=[['on',()=>$('arpOn').click()],['order',()=>pick('arpMode','Chord')],['speed',()=>pick('arpRate','1/8 T')],['octaves',()=>pick('arpOctaves','3')],['gate',()=>key('ArrowUp',{},$('arpGate').querySelector('[role=slider]'))],['swing',()=>key('ArrowUp',{},$('arpSwing').querySelector('[role=slider]'))],['notes',()=>$('arpNotes').click()]],songs=[JSON.stringify(c().app.arp)];
  for(const [name,act] of steps){act();await calm(5);assert(JSON.stringify(c().app.arp)!==songs.at(-1),name+' changed nothing');assert(!wrong(),name+': '+wrong());songs.push(JSON.stringify(c().app.arp));}
  for(let i=steps.length-1;i>=0;i--){travelHistory(false);await calm(5);assert(JSON.stringify(c().app.arp)===songs[i],'Undo of '+steps[i][0]+' in the song');assert(!wrong(),'Undo of '+steps[i][0]+': '+wrong());}
  for(let i=0;i<steps.length;i++){travelHistory(true);await calm(5);assert(JSON.stringify(c().app.arp)===songs[i+1],'Redo of '+steps[i][0]+' in the song');assert(!wrong(),'Redo of '+steps[i][0]+': '+wrong());}
  $('arpButton').click();
  // On a phone it sits in the window of the sound. Undo from a keyboard closes that, as the button does.
  try{
   await loadDocument(toDocument(song('synth'),'Row'));setPhone(true);await until(()=>$('ideaMenu').getClientRects().length,'the phone pages');go('melody');const open=()=>openSheet('sound:'+c().id),chosen=()=>$('ideaArp').querySelector('.on').textContent,press=text=>[...$('ideaArp').querySelectorAll('button')].find(b=>b.textContent===text).click();
   open();assert(chosen()==='Held notes','at first '+chosen());press('Up');press('Random');assert(chosen()==='Random'&&c().app.arp.mode==='Random','chosen '+chosen());
   for(const [redo,says] of [[false,'Up'],[false,'Held notes'],[true,'Up'],[true,'Random']]){key(redo?'y':'z',{ctrlKey:true},document.body);await calm(5);assert($('ideaSheet').hidden,'the window goes on showing the old one');open();assert(chosen()===says,(redo?'Redo':'Undo')+' shows '+chosen()+' and not '+says);}
   // Start over in Tap it in is an Undo too, and there one goes on.
   closeSheet();await loadDocument(toDocument(createProject(),'Taps',[]));drawPhone();go('drums');openSheet('tap');$('ideaPad').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,button:0}));const over=()=>[...$('ideaSheet').querySelectorAll('button')].find(b=>b.textContent==='Start over');await until(()=>over()&&!over().disabled,'the tap in its box',6000);const past=Project.history.past.length;over().click();await calm(5);assert(Project.history.past.length===past-1&&!$('ideaSheet').hidden&&$('ideaPad'),'Start over closes Tap it in');
  }finally{engine.halt();engine.stopPreviews();closeSheet();setPhone(false);}
 });
 await test('Clankbox 1.5 · live · held keys stay even when the page stands still for a moment, and follow a new key at once',async()=>{
  await loadDocument(toDocument(song('heldSine',arp({rate:'1/16',gate:.5}),{notes:[]}),'Hands'));const c=Project.channels[0],inst=engine.instruments.get(c.id),plain=inst.trigger,hits=[],step=engine.stepSeconds;
  inst.trigger=function(key,v,time){const voice=plain.apply(this,arguments);hits.push({key,time,voice});return voice;};
  const down=(i,k=CHORD[i])=>inputOn('arp'+i,k,.8,'screen'),up=i=>inputOff('arp'+i),wait=ms=>{const t=performance.now();while(performance.now()-t<ms);},all=()=>hits.splice(0).filter(h=>!h.voice.cancelled).sort((a,b)=>a.time-b.time);
  const even=(list,what)=>{const off=list.map((h,i)=>h.time-list[0].time-i*step);assert(list.length>3&&off.every(x=>Math.abs(x)<.0005),what+' '+off.map(x=>(x*1000).toFixed(1)));};
  // A page that has only just opened draws for a while.
  await nap(600);
  try{
   // At eight places between two notes, longer than keys were planned ahead before.
   for(let i=0;i<8;i++){CHORD.forEach((k,j)=>down(j));await nap(300+i*13);wait(60);await nap(200);const list=all();CHORD.forEach((k,j)=>up(j));await nap(60);hits.length=0;even(list,'stood still at '+i+':');}
   // The clock goes on by one block at each look.
   const soon=engine.soon;let looks=0;engine.soon=function(){return soon.call(this)+looks++*128/engine.ctx.sampleRate;};
   try{down(0);}finally{delete engine.soon;}
   await nap(450);const first=all();up(0);await nap(60);hits.length=0;even(first,'the first:');
   // One key, then a second and a third, then the first goes. Every beat has one note, and only of keys that are down.
   c.app.arp.rate='1/32';down(0);await nap(200);down(1);const second=engine.soon();await nap(200);down(2);await nap(200);up(0);const gone=engine.soon();await nap(200);const list=all();up(1);up(2);await nap(150);
   const gaps=list.slice(1).map((h,i)=>h.time-list[i].time);assert(gaps.every(g=>Math.abs(g-step/2)<.0005),'one note for each beat: '+gaps.map(g=>(g*1000).toFixed(1)));
   assert(list.find(h=>h.key===64)?.time<second+step+.001,'the second key comes after '+(list.find(h=>h.key===64)?.time-second));assert(!list.some(h=>h.key===60&&h.time>gone+.001),'a key goes on after it was let go');
   assert(!hits.some(h=>!h.voice.cancelled&&h.time>engine.ctx.currentTime),'planned after all keys are up');
  }finally{[0,1,2].forEach(up);delete inst.trigger;engine.halt();}
 });
 await test('Clankbox 1.4 · live · held keys play one after another at once, on the beat while the song plays, and stop when they are let go',async()=>{
  await loadDocument(toDocument(song('heldSine',arp({rate:'1/16',gate:.5}),{notes:[]}),'Hands'));const c=Project.channels[0],inst=engine.instruments.get(c.id),plain=inst.trigger,hits=[];
  // A planned note that was taken back is not heard.
  inst.trigger=function(k,v,time,length){const voice=plain.apply(this,arguments);hits.push({key:k,time,length,voice});return voice;};const heard=()=>hits.splice(0).filter(h=>!h.voice.cancelled);
  const press=()=>CHORD.forEach((k,i)=>inputOn('arp'+i,k,.8,'screen')),lift=()=>CHORD.forEach((k,i)=>inputOff('arp'+i)),step=()=>engine.stepSeconds;
  try{
   const at=engine.ctx.currentTime;press();await nap(900);lift();const free=heard();await nap(270);
   assert(free.length>=6&&free[0].time-at<.03,'begins after '+(free[0]?.time-at)+' with '+free.length);assert(free.slice(0,6).map(h=>h.key).join()==='60,64,67,60,64,67','order '+free.map(h=>h.key));
   const gaps=free.slice(1).map((h,i)=>h.time-free[i].time);assert(gaps.every(g=>Math.abs(g-step())<.0005),'even '+gaps);assert(!hits.length,'goes on after it was let go');
   assert(free.every(h=>Math.abs(h.length-.5*step())<1e-9),'gate');
   // In the song each hit is where the song's own notes would be, with its swing.
   engine.play();await nap(300);press();await nap(900);lift();const beat=heard();const places=beat.map(h=>engine.unwarp((h.time-engine.anchor)/step()));engine.halt();
   log('Clankbox 1.4 arpeggiator by hand, first after',free[0].time-at,'places in the song',...places);
   // The first may be late by a quarter of its time: a hand just behind the beat still gets it.
   assert(beat.length>=5&&places[0]-Math.round(places[0])<.26&&places.slice(1).every(x=>Math.abs(x-Math.round(x))<.003),'off the beat '+places);assert(new Set(places.map(Math.round)).size===places.length,'a beat twice '+places);
  }finally{lift();delete inst.trigger;engine.halt();}
 });
}
