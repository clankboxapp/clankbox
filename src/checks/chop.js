// Clankbox 1.7: a loop is cut into slices. The loop is made here, with its hits at known times.
import * as limits from '../core/limits.js';
import {Project,createProject,toDocument} from '../core/project.js';
import {voiceFile} from '../core/voice-take.js';
import {renderAudio,untilSilent} from '../engine/export.js';
import {engine} from '../engine/audio-engine.js';
import {library} from '../storage/library.js';
import {chopWindow} from '../ui/chop.js';
import {$} from '../ui/dom.js';
import {travelHistory} from '../ui/history.js';
import {closePads} from '../ui/pads.js';
import {editPlaylist,playlistVisible} from '../ui/playlist.js';
import {markClean,projectDocument} from '../ui/projects.js';
import {placeAudio} from '../core/clips.js';
import {FIRST,examples} from '../ui/example-songs.js';
import {setTempo} from '../ui/transport.js';

export async function chopChecks({test,assert,until,loadDocument}){
 const HITS=[0,.25,.5,.75,1,1.125,1.25,1.5,1.75];let loop=null,rate=0,number=0;
 const make=async()=>{
  rate=engine.ctx.sampleRate;let seed=11;const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;},n=2*rate,wide=[new Float32Array(n),new Float32Array(n)];
  HITS.forEach((at,k)=>{for(let i=0,from=Math.round(at*rate);i<.2*rate&&from+i<n;i++){const t=i/rate,v=k%2?.3*noise()*Math.exp(-t*60):.6*Math.sin(2*Math.PI*(55+90*Math.exp(-t*40))*t)*Math.exp(-t*18);wide[0][from+i]+=v;wide[1][from+i]+=k%2?-v:v;}});
  loop=wide;return library.add(new Blob(voiceFile(wide,rate),{type:'audio/wav'}),{name:'Test loop '+ ++number,folder:'My sounds',tags:['loop'],licence:'CC-BY',author:'Somebody',source:'made here'});
 };
 const empty=async(tempo=120)=>{closePads();if($('dialog').open)$('dialog').close();const p=createProject(true);p.tempo=tempo;p.loop=false;p.mode='pat';p.metronome=false;await loadDocument(toDocument(p,'Chop',[]));markClean();};
 const button=text=>[...$('dialog').querySelectorAll('button')].find(b=>b.textContent===text),ready=()=>until(()=>button('Put on pads')&&!button('Put on pads').disabled,'the slices'),wave=()=>$('dialog').querySelector('.chopPicture'),many=()=>Number(wave().getAttribute('aria-valuemax'));
 const chopped=()=>Project.channels.find(c=>c.type==='drumPads'),finished=()=>until(()=>!$('dialog').open&&chopped(),'the pads');

 await test('Clankbox 1.7 · Chop cuts a loop at its hits, and the pads play exactly the loop again',async()=>{
  const item=await make();await empty();const before=projectDocument().project.channels.length,past=Project.history?.past?.length;editPlaylist('Place',()=>placeAudio(item,0,0));await library.load(item.id);const clip=await renderAudio('song');
  chopWindow(item);await ready();assert(many()===HITS.length,many()+' slices: '+$('dialog').textContent);
  button('Put on pads').click();await finished();const c=chopped(),p=Project.patterns.find(p=>p.id===Project.pattern),notes=p.notes[c.id];
  assert(notes.length===HITS.length&&p.length===16&&notes.every((n,i)=>Math.abs(n.start*.125-HITS[i])<.004),'the notes: '+notes.map(n=>n.start.toFixed(3)).join(' '));
  const used=c.kit.pads.filter(q=>q.layers.length);assert(used.length===HITS.length&&used.every(q=>library.item(q.layers[0].sampleId)?.author==='Somebody'&&library.item(q.layers[0].sampleId).licence==='CC-BY'),'whose sound it is');
  assert(used.every(q=>q.cut===1&&q.by===1),'the slices do not end each other');
  // A clip fades in and out for a moment at its two ends, so those are left out. Every cut lies in between.
  const against=async()=>{const heard=await renderAudio('pattern');let worst=0,where=0,top=0;for(let ch=0;ch<2;ch++){const a=heard.getChannelData(ch),b=clip.getChannelData(ch);for(let i=Math.round(.015*rate);i<Math.min(a.length,b.length)-.015*rate;i++){const d=Math.abs(a[i]-b[i]);top=Math.max(top,Math.abs(b[i]));if(d>worst){worst=d;where=i/rate;}}}assert(top>.3,'silent');return [worst/top,'they differ from the clip by '+worst/top+' of the loudest at '+where+' s'];};
  const [choked,said]=await against();assert(choked<.01,said);
  // What is left comes from the pads silencing each other. Without that the slices are the loop to the last bit but a few.
  const kit=structuredClone(c.kit);for(const q of c.kit.pads)q.cut=q.by=0;const [free,also]=await against();c.kit=kit;assert(free<1e-5,'without Cut '+also);
  assert(Project.channels.length===before+1,'channels');travelHistory(false);assert(!chopped()&&Project.patterns.every(q=>q.id!==p.id),'one step of Undo');travelHistory(true);assert(chopped(),'Redo');
 });
 await test('Clankbox 1.7 · chopped slices follow the tempo at the same pitch, and the song opens again as it was',async()=>{
  const item=await make();await empty();chopWindow(item);await ready();button('Put on pads').click();await finished();setTempo(150);const fast=await renderAudio('pattern'),step=15/150,d=fast.getChannelData(0);assert(Math.abs(fast.duration-16*step)<.01,'lasts '+fast.duration);
  for(const at of HITS.slice(1)){const from=Math.round(at*8*step*rate);let before=0,after=0;for(let i=0;i<.004*rate;i++){before=Math.max(before,Math.abs(d[from-Math.round(.006*rate)+i]));after=Math.max(after,Math.abs(d[from+Math.round(.001*rate)+i]));}assert(after>.05,'nothing at '+at);}
  const doc=JSON.parse(JSON.stringify(projectDocument()));assert(!doc.needs.length,'needs '+JSON.stringify(doc.needs));await loadDocument(doc);const again=await renderAudio('pattern'),e=again.getChannelData(0);let worst=0;for(let i=0;i<d.length;i++)worst=Math.max(worst,Math.abs(d[i]-e[i]));assert(worst<1e-4,'opened again it differs by '+worst);markClean();
 });
 await test('Clankbox 1.7 · Chop knows how long one of our own exports is, without the end that fades out',async()=>{
  // Our first example, eight bars at 144, exported with its end as the export window does it, and opened in songs of two tempos.
  await loadDocument(examples.find(e=>e.name===FIRST).song());const whole=await renderAudio('song',limits.TAIL_SECONDS),heard=untilSilent(whole,8*4*60/144),sound=[0,1].map(c=>heard.getChannelData(c).slice());assert(sound[0].length/whole.sampleRate>14,'no end: '+sound[0].length/whole.sampleRate);
  const item=await library.add(new Blob(voiceFile(sound,whole.sampleRate),{type:'audio/wav'}),{name:'Own export '+ ++number,folder:'My sounds',licence:'own'}),chosen=()=>$('dialog').querySelector('select').selectedOptions[0].textContent,tempo=()=>$('dialog').querySelector('input[type=number]');
  await empty(100);chopWindow(item);await ready();assert(chosen()==='8 bars · 144 BPM','in a song at 100: '+chosen());$('dialog').close();
  await empty(144);chopWindow(item);await ready();assert(chosen()==='8 bars · 144 BPM, like your song'&&tempo().value==='144','in a song at 144: '+chosen());
  // A tempo can be typed, and one that needs more than a pattern holds says so and changes nothing.
  tempo().value=72;tempo().onchange();assert(chosen()==='4 bars · 72 BPM','typed 72: '+chosen());tempo().value=300;tempo().onchange();assert(chosen()==='4 bars · 72 BPM'&&tempo().value==='72'&&/a pattern holds 16/.test($('dialog').textContent),'typed 300: '+chosen());
  tempo().value=144;tempo().onchange();button('Put on pads').click();await finished();const p=Project.patterns.find(p=>p.id===Project.pattern),notes=p.notes[chopped().id];assert(p.length===128,'the pattern has '+p.length);
  const off=notes.map(n=>Math.abs(n.start-Math.round(n.start))).sort((a,b)=>a-b);assert(off[Math.floor(off.length*.9)]<.12,'the slices lie beside the steps: '+off.map(x=>x.toFixed(2)).join(' '));assert(notes.every(n=>n.start+n.length<=128+1e-6),'a slice goes past the end');
 });
 await test('Clankbox 1.7 · Chop from the Timeline takes the part that is heard, and works by keyboard',async()=>{
  const item=await make();await empty();playlistVisible(true);assert($('clipChop').disabled,'Chop is on without a clip');editPlaylist('Place',()=>{const clip=placeAudio(item,0,0);clip.offset=.5;clip.length=1;});
  const clip=Project.playlist.clips.find(c=>c.type==='audio');chopWindow(item,clip);await ready();assert(many()===5,'heard are 5 hits, cut were '+many());assert(/2 beats · 120 BPM/.test($('dialog').querySelector('select').selectedOptions[0].textContent),'the length');
  const key=(k,more={})=>wave().dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true,...more})),now=()=>wave().getAttribute('aria-valuetext');
  key('ArrowRight');const was=now();assert(/^Slice 2 of 5/.test(was),was);key('ArrowRight',{shiftKey:true});assert(now()!==was,'the line did not move');key('Enter');assert(many()===6,'cut in two');key('Delete');assert(many()===5,'joined');
  button('1/4').click();assert(many()===2,'by beats: '+many());button('1/16').click();assert(many()===8,'by sixteenths: '+many());button('Hits').click();const s=$('dialog').querySelector('input[type=range]');s.value=0;s.oninput();const few=many();s.value=60;s.oninput();assert(few<many(),'Sensitivity');
  button('Put on pads').click();await finished();const c=chopped(),p=Project.patterns.find(p=>p.id===Project.pattern);assert(p.length===8&&p.notes[c.id].length===5&&Project.playlist.clips.some(q=>q.id===clip.id),'the pattern of '+p.length);playlistVisible(false);
 });
 await test('Clankbox 1.7 · a click on the way that is chosen keeps the cuts made by hand, and Undo in Chop takes back cuts and never the song',async()=>{
  const item=await make();await empty();editPlaylist('Place',()=>placeAudio(item,0,0));const song=JSON.stringify(projectDocument().project),past=Project.history.past.length;chopWindow(item);await ready();
  const undo=$('dialog').querySelector('[data-history="Undo"]'),redo=$('dialog').querySelector('[data-history="Redo"]'),at=()=>wave().getAttribute('aria-valuetext'),key=(k,more={})=>wave().dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true,...more})),start=many();
  // Without a cut by hand there is nothing to take back, and the song stays as it is.
  assert(undo.disabled&&redo.disabled,'Undo is on: '+undo.title);travelHistory(false);assert($('dialog').open&&JSON.stringify(projectDocument().project)===song&&Project.history.past.length===past,'Undo changed the song');
  key('Enter');assert(many()===start+1&&undo.title==='Undo: Cut','one more: '+many()+' '+undo.title);button('Hits').click();assert(many()===start+1,'a click on Hits took the cut away');
  key('ArrowRight');const placed=at();for(let i=0;i<3;i++)key('ArrowRight',{shiftKey:true});assert(at()!==placed,'the line did not move');
  undo.click();assert(at()===placed&&many()===start+1,'three nudges are not one step: '+at());redo.click();assert(at()!==placed,'Redo');undo.click();
  button('1/4').click();assert(many()===4,'by beats '+many());document.dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true,cancelable:true}));assert(many()===start+1&&button('Hits').classList.contains('on'),'Ctrl+Z: '+many());
  const tempo=$('dialog').querySelector('input[type=number]'),shown=tempo.value,s=$('dialog').querySelector('input[type=range]'),level=s.value;tempo.value=100;tempo.onchange();s.value=5;s.oninput();s.value=0;s.oninput();undo.click();assert(s.value===level,'Sensitivity');undo.click();assert(tempo.value===shown&&many()===start+1,'the length: '+tempo.value);
  undo.click();assert(many()===start&&undo.disabled&&!redo.disabled,'the first cut');undo.click();travelHistory(false);assert($('dialog').open&&JSON.stringify(projectDocument().project)===song,'the song changed');
  $('dialog').close();await until(()=>!$('dialog').editor,'the end of the window');assert(document.querySelector('[data-history="Undo"]').title==='Undo: Place','the arrow of the song: '+document.querySelector('[data-history="Undo"]').title);markClean();
 });
 await test('Clankbox 1.7 · right after Put on pads the new pattern is in the recovery copy',async()=>{
  const item=await make();await empty();await library.write(['sessions'],s=>s('sessions').clear());chopWindow(item);await ready();button('Put on pads').click();await finished();const id=Project.pattern;
  // The clock that saves every now and then is not running here.
  let doc=null;await until(()=>{library.read('sessions','last').then(r=>{doc=r?.doc;});return doc?.project.patterns.some(p=>p.id===id);},'the recovery copy',2000);assert(doc.project.channels.some(c=>c.type==='drumPads'),'the pads');closePads();await library.write(['sessions'],s=>s('sessions').clear());markClean();
 });
 await test('Clankbox 1.7 · live · chopped pads play the loop while the song runs, and closing Chop early changes nothing',async()=>{
  const item=await make();await empty();const doc=JSON.stringify(projectDocument().project);chopWindow(item);await ready();button('Listen').click();$('dialog').close();assert(JSON.stringify(projectDocument().project)===doc,'something changed');
  chopWindow(item);await ready();button('Put on pads').click();await finished();const seen=new Set();engine.play();const end=performance.now()+2300;while(performance.now()<end&&engine.playing){for(const v of engine.voices)if(v.pad!==undefined&&v.start<=engine.ctx.currentTime)seen.add(v.pad);await new Promise(ok=>setTimeout(ok,10));}
  engine.halt();assert(seen.size===HITS.length,'heard were '+[...seen].join(' '));closePads();
 });
}
