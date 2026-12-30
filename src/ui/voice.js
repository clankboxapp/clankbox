// Sing or play along: the song plays, the microphone is recorded, and the result lies in the Timeline where it was sung.
// Nothing of the microphone goes to the speakers, and nothing leaves this computer.
import * as limits from '../core/limits.js';
import {testMode} from '../environment.js';
import {clamp} from '../core/math.js';
import {Project,barSize,patternClip,selectedPattern} from '../core/project.js';
import {clipSpan,copyRun,placeAudio} from '../core/clips.js';
import {freeName} from '../core/free-name.js';
import {longOf,otherTake} from '../core/stretched.js';
import {CLICKS,CLICK_GAP,clickSound,cut,cutRounds,lateBy,placeVoice,plainName,takeOf,takesOf,trackFor,voiceFile} from '../core/voice-take.js';
import {act} from '../core/journal.js';
import {middle,statedLate} from '../core/late.js';
import {engine} from '../engine/audio-engine.js';
import {library} from '../storage/library.js';
import {$,btn,el,options,toast,toggle} from './dom.js';
import {field,modal} from './controls.js';
import {download,holdPage,importing,loadForPlacement,micSession,safe,setMicSession} from './browser.js';
import {arrangement,drawPlaylist,editPlaylist,songSeek} from './playlist.js';
import {autosave,projectBusy,rendering,sessionName} from './projects.js';
import {storageState} from './storage.js';
import {forget,unfinished,writeDown} from '../storage/unfinished.js';
import {setMode} from './transport.js';
import {takesWindow} from './takes.js';
import {nowSong,onPhone,redraw} from './phone.js';
import {openSheet,songPage} from './phone-pages.js';
import {remarks} from './phone-voice.js';

// What belongs to this device and not to a song.
const key='clankbox.voice'+(testMode?'.test':'');
let settings=null;
// Each way to listen has its own lateness.
const HEADPHONES=[['cable','With a cable'],['bluetooth','Bluetooth'],['none','None']];
const kept=()=>{if(!settings){settings={headphones:null,shift:{}};try{const v=JSON.parse(localStorage.getItem(key));if(HEADPHONES.some(([kind])=>kind===v?.headphones))settings.headphones=v.headphones;for(const [kind] of HEADPHONES)if(Number.isFinite(v?.shift?.[kind]))settings.shift[kind]=clamp(v.shift[kind],-limits.VOICE_SHIFT,limits.VOICE_SHIFT);}catch{}}return settings;};
const keep=changes=>{Object.assign(kept(),changes);try{localStorage.setItem(key,JSON.stringify(settings));}catch{}};
const keepShift=(kind,ms)=>keep({shift:{...kept().shift,[kind]:clamp(Math.round(ms)||0,-limits.VOICE_SHIFT,limits.VOICE_SHIFT)}});
export const forgetVoice=()=>{settings=null;try{localStorage.removeItem(key);}catch{}};

const shiftNow=(kind=kept().headphones)=>kept().shift[kind]??(/Android/.test(navigator.userAgent)?limits.VOICE_ANDROID:0);

let session=null;
export const voiceRecording=()=>!!session;
// The part of the Timeline that is being recorded, in steps.
export function voiceBand(){
 const s=session;if(!s?.beat||s.ending)return null;const past=(engine.ctx.currentTime-s.beat)/s.stepSeconds;
 if(past<=0)return null;
 // In a region the bar begins anew with every round.
 const round=s.rounds?Math.floor((s.within+past)/s.length):0;if(round)return {track:s.track,from:s.step-s.within,length:s.within+past-round*s.length};
 return {track:s.track,from:s.step,length:s.loop?Math.min(past,s.left):past};
}
const ABOUT='With headphones your voice is recorded just as it is, best with a cable. Bluetooth works too, but the voice sounds thinner. Without headphones the browser takes the song out of the recording, and that changes your voice.';
function askHeadphones(then){
 modal('Headphones?').append(el('p','',ABOUT),el('p','infoLine','You can change this later: '+(onPhone()?'Menu':'Timeline, Edit')+', Voice settings.'));
 for(const [kind,name] of [...HEADPHONES].reverse())$('dialogFoot').append(btn(name,kind==='none'?'Let the browser take the song out of the recording':'Record the voice just as it is',safe(async()=>{keep({headphones:kind});$('dialog').close();await recordVoice(then);}),kind==='cable'?'primary':''));
 $('dialogFoot').lastChild.focus();
}
// A phone states its lateness worst, so it listens to itself once before the first recording. The way to a cable is as long
// as the one to the speaker. Bluetooth takes longer, and no click over the speaker can tell how much.
function askMeasure(then){
 modal('Ten clicks first').append(el('p','','Put your headphones away for ten seconds. Clankbox plays ten clicks and learns how late your phone is. Then your voice sits on the beat.'),el('p','infoLine','Turn the sound up and lay the phone down.'));
 const told=el('p','infoLine'),sing=safe(async()=>{$('dialog').close();await recordVoice(then);}),both=ms=>{keepShift('cable',ms);keepShift('none',ms);};told.setAttribute('role','status');$('content').append(told);
 const later=btn('Skip','Sing without it',()=>{both(shiftNow());sing();}),go=btn('Measure','Play ten clicks and listen how late they come back',safe(async()=>{
  go.disabled=later.disabled=true;told.textContent='Ten clicks…';
  try{const ms=await measureLate();if(ms===null)told.textContent='The clicks were not heard clearly. Turn it up, and measure again.';else{both(ms);told.textContent='Measured. '+(settings.headphones==='cable'?'Put your headphones on again, and sing.':'Now sing.');go.replaceWith(Object.assign(btn('Sing','Start with a bar of clicks',sing,'primary'),{id:'voiceGo'}));later.remove();}}
  catch(error){told.textContent='';throw error;}finally{go.disabled=later.disabled=false;}
 }),'primary');$('dialogFoot').append(later,go);go.focus();
}
// A song on a phone is often one bar long. Nobody sings that short.
const ENOUGH=8;
function askLonger(from){
 const {clips}=Project.playlist,bar=barSize(),end=Math.max(...clips.map(c=>c.start+clipSpan(c))),bars=Math.max(1,Math.ceil(end/bar-1e-6));if(bars>=ENOUGH/2||clips.some(c=>c.type!=='pattern'))return false;
 modal('A short song').append(el('p','','It is '+(bars===1?'one bar':bars+' bars')+' long. Repeat it, so there is something to sing to?'));
 $('dialogFoot').append(btn('Leave it','Sing to the song as it is',safe(()=>{$('dialog').close();return recordVoice({from,short:true});})),
  btn('Repeat it','Make the song '+ENOUGH+' bars or longer',safe(()=>{
   $('dialog').close();editPlaylist('Repeat the song',()=>{const all=[...clips];for(let at=bars;at<ENOUGH;at+=bars)Project.playlist.clips.push(...copyRun(all).map(c=>({...c,start:c.start+at*bar})));});return recordVoice({from,short:true});
  }),'primary'));$('dialogFoot').lastChild.focus();return true;
}
// Earlier and Later in the window of a recording. Bluetooth is as late the next time, so there the next recording moves along.
export function learnLate(ms){if(kept().headphones==='bluetooth')keepShift('bluetooth',shiftNow()+ms);}
function askBeat(){
 const pattern=selectedPattern(),times=Math.max(1,Math.ceil(8*limits.DEFAULT_STEPS/pattern.length));
 modal('The Timeline is empty').append(el('p','','Your voice goes into the Timeline, and there is no beat in it yet to sing to.'));
 $('dialogFoot').append(btn('Sing without a beat','Record with nothing playing',safe(()=>{$('dialog').close();return recordVoice({alone:true});})),
  btn('Put my beat there','Place '+pattern.name+' '+times+' times in the Timeline',safe(()=>{
   $('dialog').close();editPlaylist('Place pattern',()=>{for(let i=0;i<times;i++)Project.playlist.clips.push(patternClip(pattern,0,i*pattern.length));});return recordVoice();
  }),'primary'));$('dialogFoot').lastChild.focus();
}
export function voiceSettings(){
 const box=modal('Voice settings'),head=field(box,'Headphones',el('select'));options(head,HEADPHONES,kept().headphones??'cable');
 const shift=field(box,'Move my voice, ms',el('input')),show=()=>{shift.value=shiftNow(head.value);};Object.assign(shift,{type:'number',min:-limits.VOICE_SHIFT,max:limits.VOICE_SHIFT,step:5});show();head.onchange=show;
 box.append(el('p','infoLine',ABOUT),el('p','infoLine','Recordings that sit late need a number below 0, such as −30. Measure finds it for you. It counts from the next recording on, and only on this device.'));
 const told=el('p','infoLine');told.setAttribute('role','status');box.append(told);
 const measure=btn('Measure','Play ten clicks and listen how late they come back',safe(async()=>{
  measure.disabled=true;told.textContent='Ten clicks… '+(onPhone()?'Put your headphones away and turn the sound up.':'Hold your headphones to the microphone, or turn the speakers up.');
  try{const ms=await measureLate();if(ms===null)told.textContent='The clicks were not heard clearly, so nothing was changed. Go closer or turn it up, and measure again.';else{shift.value=ms;told.textContent='Measured. Press Apply to keep it.';}}
  catch(error){told.textContent='';throw error;}finally{measure.disabled=false;}
 }));
 $('dialogFoot').append(measure,btn('Apply','Keep these settings on this device',()=>{keep({headphones:head.value});keepShift(head.value,shift.valueAsNumber);$('dialog').close();},'primary'));
}

// What the recording line of the phone shows.
export const voiceLine=()=>session?.text?{text:session.text,level:Math.min(1,Math.sqrt(session.level)),ready:!!session.beat}:null;
function show(s,text){s.text=text;if($('micTime').textContent!==text)$('micTime').textContent=text;$('micLevel').style.width=Math.round(100*Math.min(1,Math.sqrt(s.level)))+'%';}
function release(s){
 s.wake?.release().catch(()=>{});if(s.quiet)navigator.audioSession.type=s.quiet;
 clearInterval(s.timer);for(const track of s.stream?.getTracks()??[])track.stop();
 try{s.source?.disconnect();s.node?.port.postMessage('close');s.node?.disconnect();s.silent?.disconnect();}catch{}
 if(session===s)session=null;if(micSession===s)setMicSession(null);holdPage(s,false);
 $('micPanel').hidden=true;$('micLevel').hidden=true;$('mic').disabled=$('voice').disabled=false;toggle($('voice'),false);drawPlaylist();redraw();
}
// How late the browser says that a voice arrives, and what this person set or measured.
const stated=s=>statedLate(engine.ctx,s.stream.getAudioTracks()[0]);
const lateness=s=>(s.heard?.length?middle(s.heard):stated(s))-shiftNow()/1000;
// Opens the microphone for a session and waits for its first sound.
async function listen(s,clean){
 // An iPhone that only plays gives no microphone. And a phone must not fall asleep while somebody sings.
 if(navigator.audioSession){s.quiet=navigator.audioSession.type;navigator.audioSession.type='play-and-record';}
 navigator.wakeLock?.request('screen').then(lock=>{if(session===s)s.wake=lock;else lock.release();}).catch(()=>{});
 s.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:clean,noiseSuppression:clean,autoGainControl:clean,channelCount:{ideal:1}}});
 if(session!==s){for(const track of s.stream.getTracks())track.stop();return;}
 const {ctx}=engine;s.source=ctx.createMediaStreamSource(s.stream);
 s.node=new AudioWorkletNode(ctx,'clankerstudio-mic',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'});
 // It gives no sound, but a browser may put a node to sleep that leads nowhere.
 s.silent=ctx.createGain();s.silent.gain.value=0;s.source.connect(s.node).connect(s.silent).connect(ctx.destination);
 await new Promise((ok,no)=>{
  const stop=setTimeout(no,limits.VOICE_WAIT,new Error('The microphone gives no sound. Check that it is connected and not used by another program.'));
  s.node.port.onmessage=({data})=>{
   if(data==='end'){s.flushed?.();return;}
   if(s.began===null){s.began=data.from/ctx.sampleRate;clearTimeout(stop);ok();}
   s.parts.push(data.sound);s.frames+=data.sound.length;s.level=data.peak;s.peak=Math.max(s.peak,data.peak);
  };
 });
}
const fresh=more=>({parts:[],began:null,frames:0,level:0,peak:0,ending:null,...more});
const whole=s=>{const sound=new Float32Array(s.frames);let at=0;for(const part of s.parts){sound.set(part,at);at+=part.length;}return sound;};
const refused=error=>error.name==='NotAllowedError'?new Error('The microphone is not allowed for this page. Allow it beside the address, then try again.'):
 error.name==='NotSupportedError'?new Error('This microphone runs at another speed than the sound output, and this browser cannot join the two. Chrome and Edge can.'):
 error.name==='NotFoundError'?new Error('No microphone was found. Connect one, then try again.'):error;
function canRecord(){
 if(micSession||importing||rendering||projectBusy)throw new Error('Finish the current operation before you record a voice.');
 if(!navigator.mediaDevices?.getUserMedia)throw new Error('This page cannot use a microphone. Open Clankbox at clankbox.app, in a browser of its own and not inside another app.');
 if(engine.workletError||!engine.ctx.audioWorklet)throw new Error('This browser cannot record along with the song. Use the microphone in the Browser panel instead.');
}
// The number for Move my voice, or null.
async function measureLate(){
 canRecord();if(engine.playing)engine.halt();
 const s=session=fresh({end:()=>release(s)}),{ctx}=engine,played=[],closed=()=>{for(const node of played)node.stop();release(s);};
 setMicSession(s);$('dialog').addEventListener('close',closed);
 try{
  await listen(s,false);if(session!==s)return null;
  const sound=clickSound(ctx.sampleRate),buffer=ctx.createBuffer(1,sound.length,ctx.sampleRate),first=ctx.currentTime+.4;buffer.copyToChannel(sound,0);
  for(let i=0;i<CLICKS;i++){const node=ctx.createBufferSource(),gain=ctx.createGain();node.buffer=buffer;gain.gain.value=.6;node.connect(gain).connect(ctx.destination);node.onended=()=>gain.disconnect();node.start(first+i*CLICK_GAP);played.push(node);}
  await new Promise(ok=>setTimeout(ok,(.6+CLICKS*CLICK_GAP)*1000));if(session!==s)return null;
  const late=lateBy(whole(s),ctx.sampleRate,first-s.began);return late===null?null:clamp(Math.round((stated(s)-late)*1000),-limits.VOICE_SHIFT,limits.VOICE_SHIFT);
 }catch(error){throw refused(error);}finally{$('dialog').removeEventListener('close',closed);release(s);}
}
// `alone` records with nothing playing, `into` sings another take of a clip, and `from` is the step to begin at.
export async function recordVoice({alone=false,into=null,from:first=null,short=false}={}){
 if(session){await endVoice();return;}
 canRecord();
 if(kept().headphones===null){askHeadphones({alone,into,from:first});return;}
 if(onPhone()&&!into&&kept().shift[kept().headphones]===undefined&&kept().headphones!=='bluetooth'){askMeasure({alone,into,from:first});return;}
 if(!alone&&!Project.playlist.clips.length){askBeat();return;}
 if(onPhone()&&!alone&&!into&&!short&&askLonger(first))return;
  if(into){
  if(into.syncTempo)throw new Error('This clip follows the tempo. Switch Sync off under Clip tempo, then sing another take.');
  if(takesOf(into).length>=limits.TAKES_MOST)throw new Error('This clip has '+limits.TAKES_MOST+' takes, and that is the most. Remove one first.');
  const [from,to]=Project.playlist.region;if(Project.loop&&Project.playlist.useRegion&&(into.start<from||into.start+clipSpan(into)>to))throw new Error('This clip lies outside the loop. Switch Region off, then sing another take.');
  await loadForPlacement(into.sampleId);
 }
 const clean=settings.headphones==='none',s=session=fresh({alone,into,first:into?.start??first,end:(discard,leaving)=>endVoice(discard,leaving)});setMicSession(s);holdPage(s,true);
 $('micPanel').hidden=$('micLevel').hidden=false;$('micStop').disabled=true;$('mic').disabled=true;toggle($('voice'),true);show(s,'Allow mic…');redraw();
 try{
  await listen(s,clean);if(session!==s)return;
  s.stream.getAudioTracks()[0].addEventListener('ended',()=>{if(session===s)safe(()=>endVoice())();});
  begin(s);act('Voice recording started');
 }catch(error){
  release(s);
  throw refused(error);
 }
}
// Every second what was recorded since then. `now` does not wait for a whole one.
function copyMore(s,now=false){
 const done=s.copied??0,frames=s.parts.slice(done).reduce((n,p)=>n+p.length,0);if(!s.copy||!frames||!now&&frames<engine.ctx.sampleRate)return;
 const piece=new Float32Array(frames);let at=0;for(const p of s.parts.slice(done)){piece.set(p,at);at+=p.length;}s.copied=s.parts.length;s.copy.add(piece);
}
// A recording that was running when the page was closed. It waits until other windows are done.
export async function offerUnfinished(){
 if(session||micSession||!$('overlay').hidden)return;
 if(!library.db||storageState.blocked)return;
 if($('dialog').open){$('dialog').addEventListener('close',()=>setTimeout(safe(offerUnfinished)),{once:true});return;}
 const [left]=await unfinished().catch(()=>[]);if(!left||$('dialog').open)return;const {id,about,parts}=left,voice=about.kind==='voice';
 const frames=voice?parts.reduce((n,p)=>n+p.length,0):0,seconds=Math.round(frames/(about.rate||1)),box=modal('A recording from before');
 box.append(el('p','','Clankbox was closed on '+new Date(about.at).toLocaleString()+' while a recording was running. '+(voice?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' of it is here.':'It is still here.')),el('p','infoLine','Keep puts it into the Browser'+(voice&&!about.alone&&about.song===sessionName?' and into the Timeline, where it was sung.':'.')));
 $('dialogFoot').append(btn('Throw away','Delete this recording for good',safe(async()=>{await forget(id);$('dialog').close();setTimeout(safe(offerUnfinished));})),btn('Keep','Save this recording',safe(async()=>{
  const names=new Set([...library.index.values()].map(i=>plainName(i.name)));let item;
  if(voice){const s={parts,frames};item=await library.add(new Blob(voiceFile(whole(s),about.rate),{type:'audio/wav'}),{name:freeName('Voice 1',names),folder:limits.VOICE_FOLDER,tags:['mic'],licence:'own'});}
  else item=await library.add(new Blob(parts,{type:about.type}),{name:freeName('Recording 1',names),folder:about.folder,tags:['mic'],licence:'own'});
  await forget(id);let where='the Browser, under '+item.folder;const place=voice&&!about.alone&&about.song===sessionName?placeVoice({...about,seconds:frames/about.rate}):null;
  if(place){
   await loadForPlacement(item.id);const track=trackFor(about.track,place.start,Project.playlist,clipSpan);
   editPlaylist('Record voice',()=>{const clip=placeAudio(item,track,place.start);Object.assign(clip,{offset:place.offset,length:Math.min(place.length,item.duration-place.offset)});arrangement.selected=new Set([clip.id]);});autosave(true);where=Project.playlist.tracks[track].name;
  }
  $('dialog').close();toast(item.name+' is '+(place?'on ':'in ')+where+'.');act('Unfinished recording kept');setTimeout(safe(offerUnfinished));
 }),'primary'));$('dialogFoot').lastChild.focus();
}
// The song starts, with a bar to count in when it stood still. A song that plays already goes on.
function begin(s){
 $('micStop').disabled=false;s.stepSeconds=engine.stepSeconds;
 if(s.alone){s.beat=engine.ctx.currentTime;s.step=0;}
 else{
  const moving=s.first===null&&engine.playing&&Project.mode==='song',origin=()=>engine.frames.origin||0;
  if(s.first!==null){if(engine.playing)engine.halt();songSeek(s.first);engine.play(true);}else if(!moving){if(engine.playing)engine.halt();setMode('song');engine.play(true);}
  s.anchor=engine.anchor;s.length=engine.frames.length;s.phase=moving?engine.phaseAt(engine.ctx.currentTime):engine.startPhase;
  s.beat=engine.anchor+s.phase*s.stepSeconds;s.within=s.phase%s.length;s.step=origin()+s.within;s.loop=Project.loop;s.left=s.length-s.within;s.rounds=!s.into&&s.loop&&Project.playlist.useRegion;
  if(s.into){s.from=s.anchor+(s.into.start-origin())*s.stepSeconds;s.until=s.from+clipSpan(s.into)*s.stepSeconds;}
 }
 s.track=s.into?s.into.track:trackFor(onPhone()?Project.playlist.clips.findLast(c=>c.type==='audio')?.track??arrangement.track:arrangement.track,s.step,Project.playlist,clipSpan);
 const started=performance.now();
 s.heard=[];
 s.copy=storageState.blocked?null:writeDown({kind:'voice',rate:engine.ctx.sampleRate,song:sessionName,began:s.began,beat:s.beat,step:s.step,late:lateness(s),stepSeconds:s.stepSeconds,track:s.track,alone:!!s.alone});
 const look=()=>{
  s.heard.push(stated(s));copyMore(s);
  const now=engine.ctx.currentTime,time=Math.max(0,Math.floor(now-s.beat)),counting=now<s.beat;
  show(s,counting?'Get ready…':'● '+String(Math.floor(time/60)).padStart(2,'0')+':'+String(time%60).padStart(2,'0'));
  if(performance.now()-started>limits.VOICE_SECONDS*1000){toast('A recording can be '+limits.VOICE_SECONDS/60+' minutes long. This one is saved.');safe(()=>endVoice())();return;}
  // A call or another app took the sound away. What was sung until then is kept.
  if(engine.ctx.state!=='running'){safe(()=>endVoice())();return;}
  if(s.into&&now>=s.until){if(now>s.until+lateness(s)+.1)safe(()=>endVoice())();return;}
  if(s.alone||s.over)return;
  // One round of a looped song is one recording, and in a region every round is a take. It goes on for a moment, because
  // what was sung at the very end arrives late.
  const past=now-s.beat-(s.left+(s.rounds?(limits.VOICE_TAKES-1)*s.length:0))*s.stepSeconds;
  if(past>=0){if(!s.loop)s.over=true;else if(past>lateness(s)+.1)safe(()=>endVoice())();return;}
  // Somebody jumped in the song, changed its tempo or stopped it. What was sung until then keeps its place.
  if(!engine.playing||Math.abs(engine.anchor-s.anchor)>.001||engine.stepSeconds!==s.stepSeconds||engine.frames.length!==s.length)safe(()=>endVoice())();
 };
 look();s.timer=setInterval(look,limits.VOICE_LOOK);
}
export async function endVoice(discard=false,leaving=false){
 const s=session;if(!s||s.ending)return s?.ending;
 if(leaving){copyMore(s,true);s.copy?.leave();s.copy=null;}
 return s.ending=(async()=>{
  if(!s.beat){release(s);return;}
  clearInterval(s.timer);const wait=new Promise(ok=>{s.flushed=ok;setTimeout(ok,500);});s.node.port.postMessage('close');await wait;
  if(!s.alone&&!s.loop&&engine.playing&&Project.mode==='song')engine.halt();else if(s.loop&&engine.playing)engine.halt();
  const place=placeVoice({...s,late:lateness(s),seconds:s.frames/engine.ctx.sampleRate}),late=place?.guessed?0:lateness(s);
  $('micStop').disabled=true;$('micTime').textContent='Saving…';
  if(discard||!place){s.copy?.done();release(s);if(!discard)toast('That was too short, so nothing was recorded.');return;}
  const sound=whole(s),rate=engine.ctx.sampleRate,{track,into}=s,round=s.length*s.stepSeconds,all=[...library.index.values()].map(i=>i.name);
  // What becomes a sound of its own: the takes of a loop, one more take of a clip, or the recording as it is.
  let takes=null;
  if(into){const {duration}=await library.load(into.sampleId);takes=[{sound:cut(sound,rate,s.from+late-into.offset-s.began,Math.round(duration*rate))}];}
  else if(s.rounds&&place.length>s.left*s.stepSeconds+.05)takes=cutRounds({sound,rate,zero:s.beat-s.within*s.stepSeconds+late-s.began,round});
  const old=into?plainName(library.item(takeOf(into))?.name??into.name):null,base=old??freeName('Voice 1',new Set(all.map(plainName)));
  const first=into?Math.max(1,...all.filter(n=>n.startsWith(base+' · Take ')).map(n=>Number(n.slice(base.length+8))||0))+1:1;
  const save=(sound,name)=>library.add(new Blob(voiceFile(sound,rate),{type:'audio/wav'}),{name:name.slice(0,limits.SAMPLE_NAME),folder:limits.VOICE_FOLDER,tags:['mic'],licence:'own'});
  try{
   const items=[];if(takes?.length)for(const [i,take] of takes.entries())items.push(await save(take.sound,into||takes.length>1?base+' · Take '+(first+i):base));else items.push(await save(sound,base));
   // The last round that was sung to its end plays, or the longest one.
   let best=0;if(takes)takes.forEach((t,i)=>{if(t.whole||!takes[best].whole&&t.sung>takes[best].sung)best=i;});
   const item=items[best],list=[...new Set(items.map(i=>i.id))];for(const id of list)await loadForPlacement(id);
   let clip=into&&Project.playlist.clips.find(c=>c.id===into.id);
   editPlaylist(into?'Record take':'Record voice',()=>{
    if(clip){clip.takes=[...new Set([...takesOf(clip),item.id])];otherTake(clip,item.id,()=>item.name,longOf(clip));}
    else{
     clip=placeAudio(item,track,takes?.length?s.step-s.within:place.start);
     if(into)Object.assign(clip,{start:into.start,offset:into.offset,length:into.length});
     else Object.assign(clip,takes?.length?{offset:limits.VOICE_LEAD,length:round}:{offset:place.offset,length:Math.min(place.length,item.duration-place.offset,s.loop?s.left*s.stepSeconds:Infinity)});if(list.length>1)clip.takes=list;
    }
    arrangement.selected=new Set([clip.id]);
   });
   // At once, because the page may be closed right after it.
   autosave(true);s.copy?.done();act('Voice recorded');const where=Project.playlist.tracks[clip.track].name,said=list.length>1?list.length+' takes are on '+where+'. '+item.name+' plays.':item.name+' is on '+where+'.';
   const remark=(place.guessed?' Its place is a guess, so listen and move it if you need to.':'')+(s.peak<limits.VOICE_QUIET?(kept().headphones!=='none'?' It is silent. Check which microphone the browser uses.':' It is silent. The browser may have taken your voice out with the song, so try headphones.'):s.peak>=.99?' It was too loud in places. Move back a little, or turn the microphone down.':'');
   if(onPhone()){nowSong();if(remark)remarks.set(item.id,remark.trim());if(songPage())openSheet('voice:'+clip.id);else toast(item.name+' is in your song.'+remark);}
   else toast(said+remark,clip.takes?['Choose',()=>takesWindow(clip)]:['Listen',safe(()=>{if(engine.playing)engine.halt();songSeek(clip.start);engine.play();})]);
  }catch(error){download(new Blob(voiceFile(sound,rate),{type:'audio/wav'}),base+'.wav');throw error;}finally{release(s);}
 })();
}
export function installVoice(){
 $('voice').onclick=safe(()=>recordVoice());
 // While a voice is recorded, these end it. The song stops with it.
 const ends=e=>{if(!session)return;e.preventDefault();e.stopImmediatePropagation();safe(()=>endVoice())();};
 window.addEventListener('keydown',e=>{if(session&&e.code==='Space'&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.target.closest?.('input,textarea,[contenteditable]')){if(e.repeat){e.preventDefault();e.stopImmediatePropagation();}else ends(e);}},true);
 // On a phone the other app that comes to the front takes the microphone.
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&session&&onPhone())safe(()=>endVoice())();});
 for(const id of ['play','pause','stop'])$(id).addEventListener('click',ends,true);
}
