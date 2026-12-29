// Clankbox 1.7: a sound gets another length or pitch. The loop is made here, with its hits at known times.
import * as limits from '../core/limits.js';
import {placeAudio,splitAt} from '../core/clips.js';
import {Project,createProject,toDocument} from '../core/project.js';
import {voiceFile} from '../core/voice-take.js';
import {renderAudio} from '../engine/export.js';
import {engine} from '../engine/audio-engine.js';
import {library} from '../storage/library.js';
import {$} from '../ui/dom.js';
import {chopWindow} from '../ui/chop.js';
import {travelHistory} from '../ui/history.js';
import {closePads} from '../ui/pads.js';
import {editPlaylist,playlistVisible} from '../ui/playlist.js';
import {markClean,projectDocument} from '../ui/projects.js';
import {fitAll,stretchWindow} from '../ui/stretch.js';
import {chooseTake,takesWindow} from '../ui/takes.js';
import {setTempo} from '../ui/transport.js';
import {arrangement} from '../ui/playlist.js';

export async function stretchChecks({test,assert,until,loadDocument}){
 let rate=0,number=0;const HITS=[0,.5,1,1.5,2,2.5,3,3.5];
 // Two bars at 120: a short noise on every beat, over a tone of 330 Hz.
 const make=async(note=330)=>{
  rate=engine.ctx.sampleRate;let seed=11;const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;},n=4*rate,d=Float32Array.from({length:n},(_,i)=>.08*Math.sin(2*Math.PI*note*i/rate));
  for(const at of HITS)for(let i=0,from=Math.round(at*rate);i<.1*rate;i++)d[from+i]+=.6*noise()*Math.exp(-i/rate*60);
  return library.add(new Blob(voiceFile([d,d],rate),{type:'audio/wav'}),{name:'Stretch loop '+ ++number,folder:'My sounds',tags:['loop'],licence:'CC-BY',author:'Somebody',source:'made here'});
 };
 const empty=async tempo=>{if($('dialog').open)$('dialog').close();const p=createProject(true);p.tempo=tempo;p.loop=false;p.mode='song';p.metronome=false;await loadDocument(toDocument(p,'Stretch',[]));markClean();};
 const button=text=>[...$('dialog').querySelectorAll('button')].find(b=>b.textContent===text),chopReady=()=>until(()=>button('Put on pads')&&!button('Put on pads').disabled,'the loop to chop'),ready=()=>until(()=>button('Before')&&!button('Before').disabled,'the sound'),said=()=>$('dialog').querySelector('[role=status]').textContent,[SPEED,PITCH]=[0,1],slider=i=>$('dialog').querySelectorAll('input[type=range]')[i],move=(i,v)=>{const r=slider(i);r.value=v;r.oninput();};
 const audio=()=>Project.playlist.clips.filter(c=>c.type==='audio'),keep=async()=>{button('Keep').click();await until(()=>!$('dialog').open,'the copy');},place=item=>{editPlaylist('Place',()=>placeAudio(item,0,0));return audio()[0];};
 // When the hits sound, and how loud a tone is against the rest of the sound.
 const hits=(d,want)=>want.map(at=>{const from=Math.max(0,Math.round((at-.05)*rate)),to=Math.round((at+.05)*rate);let top=0;for(let i=from;i<to;i++)top=Math.max(top,Math.abs(d[i]));for(let i=from;i<to;i++)if(Math.abs(d[i])>top*.5)return i/rate-at;return 9;});
 const tone=(d,f)=>{let re=0,im=0;const from=Math.round(.62*rate),n=Math.round(.2*rate);for(let i=0;i<n;i++){const w=1-Math.cos(2*Math.PI*i/n);re+=d[from+i]*w*Math.cos(2*Math.PI*f*i/rate);im+=d[from+i]*w*Math.sin(2*Math.PI*f*i/rate);}return Math.hypot(re,im)/n;};

 await test('Clankbox 1.7 · a clip is fitted to the tempo of the song at the same pitch, and the original stays',async()=>{
  const item=await make();await empty(150);playlistVisible(true);assert($('clipStretch').disabled,'Stretch is on without a clip');const clip=place(item),before=JSON.stringify(projectDocument().project.playlist);
  // A render comes a moment late in every version of a sound, so the hits are held against those of the original.
  const late=hits((await renderAudio('song')).getChannelData(0),HITS.slice(1));
  stretchWindow(item,clip);await ready();assert($('dialog').querySelector('select').selectedOptions[0].textContent==='2 bars · 120 BPM','the length: '+$('dialog').querySelector('select').selectedOptions[0].textContent);assert(/^4\.00 s become 3\.20 s, in the 150 BPM of your song\.$/.test(said()),said());
  button('After').click();await until(()=>button('After').classList.contains('on'),'After');button('After').click();await keep();const c=audio()[0],copy=library.item(c.sampleId);
  assert(c.sampleId!==item.id&&library.item(item.id)&&copy.author==='Somebody'&&copy.licence==='CC-BY'&&copy.folder===limits.STRETCH_FOLDER,'the copy: '+JSON.stringify([copy.name,copy.folder]));assert(Math.abs(c.length-3.2)<.001&&c.sourceBpm===150&&!c.syncTempo,'its length '+c.length);
  const heard=(await renderAudio('song')).getChannelData(0),off=hits(heard,HITS.slice(1).map(t=>t*.8)).map((x,i)=>x-late[i]);assert(late.every(x=>x<.006)&&off.every(x=>Math.abs(x)<.002),'the hits are off by '+off.map(x=>(x*1000).toFixed(1)+' ms').join(' '));assert(tone(heard,330)>5*tone(heard,330*1.25),'the pitch moved with it');
  travelHistory(false);assert(JSON.stringify(projectDocument().project.playlist)===before,'one step of Undo');travelHistory(true);assert(audio()[0].sampleId===copy.id,'Redo');playlistVisible(false);
 });
 await test('Clankbox 1.7 · after a change of tempo one button fits all stretched clips again, from their originals',async()=>{
  const item=await make(),other=await make();await empty(150);playlistVisible(true);const clip=place(item);stretchWindow(item,clip);await ready();await keep();
  editPlaylist('Split and place',()=>{splitAt(audio()[0],8);placeAudio(other,3,0);});const second=audio().find(c=>c.sampleId===other.id);stretchWindow(other,second);await ready();move(PITCH,5);await keep();
  // A clip with a speed of its own does not follow.
  editPlaylist('Place',()=>placeAudio(item,5,0));const free=audio().find(c=>c.track===5);stretchWindow(item,free);await ready();move(SPEED,50);await keep();const own=JSON.stringify(audio().find(c=>c.track===5));
  assert($('clipFit').hidden,'it is offered while all fit');setTempo(100);await until(()=>!$('clipFit').hidden,'the button');assert($('clipFit').textContent==='Fit 3 clips',$('clipFit').textContent);assert(/3 stretched clips were made for another tempo/.test($('toast').textContent),$('toast').textContent);
  $('clipFit').click();await until(()=>$('clipFit').hidden,'the new copies');const now=audio();assert(now.every(c=>library.item(c.stretch.from)&&[item.id,other.id].includes(c.stretch.from)),'a copy was made from a copy');assert(JSON.stringify(now.find(c=>c.track===5))===own,'the clip with its own speed changed');
  const [a,b]=now.filter(c=>c.track===0);assert(a.sampleId===b.sampleId&&Math.abs(a.length+b.length-4.8)<.001&&Math.abs(b.offset-a.length)<1e-6&&b.start===8,'the two pieces: '+JSON.stringify([a.length,b.offset,b.length,b.start]));assert(now.find(c=>c.track===3).stretch.pitch===5,'its pitch');
  const past2=JSON.stringify(projectDocument().project.playlist);travelHistory(false);assert(audio().some(c=>c.sampleId!==a.sampleId)&&!$('clipFit').hidden,'one step of Undo');travelHistory(true);await until(()=>JSON.stringify(projectDocument().project.playlist)===past2,'Redo');
  // Back to the first tempo nothing is made twice, and the file carries the originals.
  const many=library.index.size;setTempo(150);await fitAll();assert(library.index.size===many&&$('clipFit').hidden,'made twice: '+(library.index.size-many));
  const doc=JSON.parse(JSON.stringify(projectDocument()));assert(!doc.needs.length&&[item.id,other.id].every(id=>doc.samples.some(s=>s.id===id)),'the originals are not in the song');await loadDocument(doc);assert(audio().filter(c=>c.stretch).length===4,'opened again');markClean();playlistVisible(false);
 });
 await test('Clankbox 1.7 · opened again, Stretch shows what was done, works from the original and goes back to it',async()=>{
  const item=await make();await empty(120);const clip=place(item);clip.offset=1;clip.length=2;stretchWindow(item,clip);await ready();assert(/fits already/.test(said()),said());button('As it was').click();assert(button('Keep').disabled,'Keep is on though nothing changed');move(PITCH,-4);assert(/4 semitones/.test(said()),said());button('Chords').click();await keep();
  const c=audio()[0];assert(c.stretch.pitch===-4&&c.stretch.speed===1&&c.stretch.way==='chords'&&c.stretch.tempo===undefined&&Math.abs(c.length-2)<1e-9,'kept: '+JSON.stringify(c));const heard=(await renderAudio('song')).getChannelData(0),down=330*2**(-4/12);assert(tone(heard,down)>5*tone(heard,330),'the pitch');
  stretchWindow(library.item(c.sampleId),c);await ready();assert(slider(PITCH).value==='-4'&&button('Chords').classList.contains('on')&&button('As it was').classList.contains('on'),'it forgot what was done');move(PITCH,2);await keep();assert(audio()[0].stretch.from===item.id&&audio()[0].stretch.pitch===2,'made from the copy');
  stretchWindow(library.item(audio()[0].sampleId),audio()[0]);await ready();move(PITCH,0);assert(/original again/.test(said()),said());await keep();const back=audio()[0];assert(back.sampleId===item.id&&!back.stretch&&back.offset===1&&back.length===2,'back: '+JSON.stringify(back));
  // Too far is said, and the slider for the speed frees it from the song.
  stretchWindow(item,back);await ready();const typed=$('dialog').querySelector('input[type=number]');typed.value=40;typed.onchange();assert(/too far/i.test(said())&&button('Keep').disabled&&button('After').disabled,'at 40 BPM: '+said());move(SPEED,80);assert(/2\.00 s become 2\.50 s\./.test(said())&&!button('Keep').disabled,said());$('dialog').close();
 });
 await test('Clankbox 1.7 · Stretch changes only the chosen piece of a split and says what else can change',async()=>{
  const item=await make(),row=()=>audio().sort((a,b)=>a.id-b.id),split=async()=>{await empty(120);place(item);editPlaylist('Split',()=>splitAt(audio()[0],16));return row();},pick=c=>{arrangement.selected=new Set([c.id]);stretchWindow(item,c);return ready();},rest=c=>JSON.stringify({...c,follow:0});
  {const [left,right]=await split(),was=JSON.stringify(left);await pick(right);assert(button('This piece').classList.contains('on')&&button('All 2 pieces'),'the choice');move(SPEED,50);assert(/^2\.00 s become 4\.00 s\.$/.test(said()),said());await keep();const [a,b]=row();assert(JSON.stringify(a)===was&&b.start===16&&Math.abs(b.length-4)<1e-6,'the right one: '+JSON.stringify([a,b]));}
  {const [left,right]=await split(),was=rest(right);await pick(left);move(SPEED,50);assert(/It will play over the next clip\.$/.test(said()),said());await keep();const [a,b]=row();assert(rest(b)===was&&b.start===16&&a.start===0&&Math.abs(a.length-4)<1e-6,'the left one: '+JSON.stringify([a,b]));
   travelHistory(false);assert(row()[1].follow===left.id&&row()[0].length===2,'Undo');}
  {const [left]=await split();await pick(left);button('All 2 pieces').click();move(SPEED,50);assert(/2 clips change\.$/.test(said()),said());await keep();const [a,b]=row();assert(a.sampleId===b.sampleId&&b.start===32&&b.follow===a.id&&Math.abs(b.length-4)<1e-6,'all pieces: '+JSON.stringify([a,b]));}
  // A clip that was never split has nothing to choose.
  await empty(120);const one=place(item);await pick(one);assert(!button('This piece'),'a choice without a reason');$('dialog').close();markClean();
 });
 await test('Clankbox 1.7 · a stretched take comes back stretched after another take was chosen, also from a file',async()=>{
  const item=await make(),other=await make(440);await empty(120);const clip=place(item);clip.takes=[item.id,other.id];stretchWindow(item,clip);await ready();move(SPEED,50);await keep();const now=()=>audio()[0],slow=JSON.stringify(now()),copy=now().sampleId;
  await chooseTake(now(),other.id);assert(now().sampleId===other.id&&!now().stretch&&Math.abs(now().length-4)<1e-9,'the other: '+JSON.stringify(now()));
  const doc=JSON.parse(JSON.stringify(projectDocument()));assert(doc.samples.some(s=>s.id===copy),'the file forgets the copy');await loadDocument(doc);if($('dialog').open){const told=$('dialog').textContent;$('dialog').close();assert(!/take|timing|stretch/i.test(told),'a message: '+told);}
  await chooseTake(now(),item.id);assert(JSON.stringify(now())===slow,'came back as '+JSON.stringify(now()));travelHistory(false);assert(now().sampleId===other.id,'Undo');
  // The copy waits in memory with the takes, so the song goes on with it when the other one is removed.
  assert(library.cache.has(copy),'the copy is not ready to play');editPlaylist('Choose',()=>{arrangement.selected=new Set([now().id]);});takesWindow(now());$('dialog').querySelectorAll('.take')[1].lastChild.click();const {takes,...was}=JSON.parse(slow);assert(takes.length===2&&JSON.stringify(now())===JSON.stringify(was),'Remove: '+JSON.stringify(now()));$('dialog').close();markClean();
 });
 await test('Clankbox 1.7 · a stretched copy of a loud loop is neither cut off nor turned down, and neither are its slices',async()=>{
  const r=engine.ctx.sampleRate,d=Float32Array.from({length:4*r},(_,i)=>.97*Math.tanh(3*[110,164.8,277.2,392].reduce((v,f)=>v+Math.sin(2*Math.PI*f*i/r),0))),rms=x=>Math.sqrt(x.reduce((a,v)=>a+v*v,0)/x.length),top=x=>x.reduce((a,v)=>Math.max(a,Math.abs(v)),0);
  const item=await library.add(new Blob(voiceFile([d,d],r),{type:'audio/wav'}),{name:'Loud loop '+ ++number,folder:'My sounds',tags:['loop'],licence:'own'});await empty(150);const clip=place(item),was=rms((await library.load(item.id)).getChannelData(0));
  stretchWindow(item,clip);await ready();move(SPEED,80);await keep();const heard=(await library.load(audio()[0].sampleId)).getChannelData(0),flat=heard.reduce((n,v,i)=>n+(i&&Math.abs(v)>=.999&&v===heard[i-1]?1:0),0);
  assert(top(heard)>1.5,'its peaks were cut off or turned down: '+top(heard));assert(!flat,flat+' samples are cut off');assert(Math.abs(rms(heard)/was-1)<.03,'it is '+(rms(heard)/was).toFixed(2)+' as loud');
  // In the song too it is as loud as the original. The Limiter of the song is taken out for this, as it would hold back whatever is louder than full.
  Project.master.slots[0]=null;const level=x=>rms(x.getChannelData(0).subarray(r,3*r)),copy=level(await renderAudio('song'));editPlaylist('Original',()=>{const c=audio()[0];c.sampleId=item.id;c.offset=0;c.length=4;delete c.stretch;});const plain=level(await renderAudio('song'));assert(Math.abs(copy/plain-1)<.05,'in the song it is '+(copy/plain).toFixed(2)+' as loud');markClean();
  const copied=[...library.index.values()].filter(i=>i.folder===limits.STRETCH_FOLDER&&i.name.startsWith(item.name)).pop();chopWindow(copied);await chopReady();button('Put on pads').click();await until(()=>!$('dialog').open,'the pads');const slice=[...library.index.values()].filter(i=>i.name.startsWith(copied.name)&&i.folder===limits.CHOP_FOLDER);assert(slice.length&&Math.max(...await Promise.all(slice.map(async s=>top((await library.load(s.id)).getChannelData(0)))))>1.5,'the slices are cut off');markClean();closePads();
 });
 await test('Clankbox 1.7 · Stretch from the Browser saves a new sound, and closing it early changes nothing',async()=>{
  const item=await make();await empty(120);const many=library.index.size,doc=JSON.stringify(projectDocument().project);stretchWindow(item);await ready();move(SPEED,50);button('After').click();$('dialog').close();await new Promise(ok=>setTimeout(ok,300));assert(library.index.size===many,'something was made');
  const old=new Set(library.index.keys());stretchWindow(item);await ready();move(SPEED,64);await keep();const made=[...library.index.values()].find(i=>!old.has(i.id));assert(library.index.size===many+1&&Math.abs(made.duration-6.25)<.01&&/ · 64 %$/.test(made.name),'made: '+made.name+' '+made.duration);assert(JSON.stringify(projectDocument().project)===doc,'the song changed');
 });
}
