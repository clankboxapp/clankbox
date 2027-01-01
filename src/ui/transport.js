import * as limits from '../core/limits.js';
import {countOpen} from './counter.js';
import {debugScore,testMode} from '../environment.js';
import {syncMasterDisplay} from './status.js';
import {mark,startupReport} from '../startup.js';
import {clamp,range} from '../core/math.js';
import {act} from '../core/journal.js';
import {Project,opensIn,selectedPattern} from '../core/project.js';
import {requestPersistence,storageState} from './storage.js';
import {engine} from '../engine/audio-engine.js';
import {commitEdit} from './history.js';
import {armRecording,endTake,finishRecordings,startPlaying} from './live.js';
import {fitAll,unfit} from './stretch.js';
import {$,el,options,semis,toast,toggle} from './dom.js';
import {syncDirty} from './projects.js';
import {mixView} from './mixer.js';
import {renderRack} from './rack.js';
import {arrangement,layoutPlaylist} from './playlist.js';
import {drag,fieldControl,levelText,parameter,tip} from './controls.js';
import {alignSplits} from '../core/clips.js';
import {stripTarget} from '../core/automation.js';
import {songField} from './typing.js';
import {openFirstSong,tellSaved} from './example-songs.js';
import {note} from './problems.js';
import {offerLink,onlyStart,showOnStart} from './song-link.js';
import {offerMeeting} from './meet.js';
import {offerUnfinished} from './voice.js';
import {setHeld} from './dock.js';
import {keepsView,onPhone,playsAtOnce,touchPhone} from './phone.js';

function showWake(msg,failed=false){
 $('startReport').hidden=!failed;if(failed)$('startMsg').hidden=false;
 $('overlay').hidden=false;$('studio').inert=$('phone').inert=true;
 $('startMsg').textContent=!onPhone()?msg:!started&&!failed?'The song plays right away':msg.replaceAll('Click','Tap');($('goOn').hidden?$('start'):$('goOn')).focus();
}
function audioStatus(){
 const ctx=engine.ctx;
 const ready=ctx?.state==='running';
 $('status').innerHTML='<span class="dot'+(ready?' live':'')+'"></span>'+(ready?'Audio on':'Audio off');
 // A phone can give the sound back by itself after a call.
 if(ready&&started&&!unlocking&&onPhone()&&!$('overlay').hidden){$('overlay').hidden=true;$('studio').inert=$('phone').inert=false;}
 $('latency').textContent=ctx?(ctx.sampleRate/1000)+' kHz'+(ctx.baseLatency>0?'  ·  '+(ctx.baseLatency*1000).toFixed(1)+' ms base latency':''):'';
}
let unlocking=false,started=false;
// `recovering` leaves the song alone, because another one opens right after. `example` starts with a song that comes with the app.
async function startAudio(play=false,recovering=false,example=false){
 if(unlocking)return;
 unlocking=true;
 try{
  if(!testMode&&!storageState.requested&&!storageState.blocked)requestPersistence();
  await engine.unlock();
  // Only once: the overlay also returns when the device was lost, with a song that is being worked on.
  const first=!started&&!recovering&&!testMode,again=first&&await openFirstSong(example);
  const plays=play||!started&&playsAtOnce()&&!recovering;
  if(!started)countOpen(onPhone());
  started=true;$('overlay').hidden=true;$('studio').inert=$('phone').inert=false;
  onlyStart();mark('Audio started');if(first&&!again)tellSaved();
  syncMasterDisplay();
  if(debugScore)console.info('Clankbox startup, ms',startupReport());
  if(debugScore&&engine.workletError)console.warn('Clankbox worklets unavailable',engine.workletError);
  if(plays){setHeld(keepsView());startPlaying();}
  if(!recovering){offerLink();offerMeeting();if(!testMode)offerUnfinished().catch(note);}
 }catch(err){
  showWake('Could not start audio. Check the output device and browser sound permission. '+err.message,true);note(err);
 }finally{unlocking=false;}
}
function setTempo(value,record=true){
 if(!Number.isFinite(value)){ $('tempo').value=Project.tempo;return; }
 const bpm=clamp(Math.round(value),limits.TEMPO_MIN,limits.TEMPO_MAX);
 if(bpm!==Project.tempo)engine.change(()=>{Project.tempo=bpm;alignSplits();engine.invalidateScore();},false,true);
 $('tempo').value=Project.tempo;
 if(record)commitEdit('Change tempo');layoutPlaylist();
 const late=record?unfit().length:0;if(late)toast(late===1?'1 stretched clip was made for another tempo.':late+' stretched clips were made for another tempo.',[late===1?'Fit it':'Fit them',fitAll]);
}
let taps=[];
let masterFader,masterKnob,heard='stopped';
// Where a double-click takes the Master. Nothing about it is saved.
let openedLevel=limits.MASTER_LEVEL;
const levelAtOpening=()=>openedLevel;
function setOpenedLevel(value){openedLevel=value;}
function paintTransport(){
 endTake();touchPhone();
 if(engine.state!==heard){heard=engine.state;act({playing:'Play',paused:'Pause',stopped:'Stop'}[heard]??'Transport',heard);}
 $('clearRegion').hidden=!(Project.mode==='song'&&Project.loop&&Project.playlist.useRegion);
 $('loopPattern').hidden=Project.mode!=='pat';toggle($('loopPattern'),Project.loop);
 for(const key of ['loop','metro','record'])toggle($(key),Project[key]);
 for(const key of ['pat','song'])toggle($(key),Project.mode===key);
 toggle($('play'),engine.playing);toggle($('pause'),engine.state==='paused');
 $('tempo').value=Project.tempo;
 $('songOrder').textContent=Project.mode==='song'?Project.playlist.clips.length+' clips':'';
 paintHint();
}
function paintHint(){
 $('hint').textContent=Project.record?'Recording armed · A–K or MIDI for notes · 1–8 for steps':mixView.visible?
  'Scroll to browse strips · Shift-drag for fine adjustment · Double-click to reset':arrangement.visible?'Shift-drag ruler for loop range · Click ruler to seek · Double-click a clip to edit':'F7 Piano Roll · F4 Keys & MIDI · Double-click a channel for settings';
}

// Only the switch itself, or playing from the Timeline's own ruler, changes this.
function setMode(key){
 if(Project.mode===key)return;
 engine.change(()=>Project.mode=key,true);syncDirty();
 paintTransport();renderRack();tellEmptySong();
}
function tellEmptySong(){
 if(!engine.playing||Project.mode!=='song'||opensIn(Project)==='song')return;
 toast('The Timeline is empty. Switch to Pattern to hear '+selectedPattern().name,['Switch to Pattern',()=>setMode('pat')]);
}
// Space in the Timeline starts what the Pattern and Song switch says.
function tellPatternOnly(){
 if(!engine.playing||Project.mode!=='pat'||arrangement.told)return;
 arrangement.told=true;toast('Playing '+selectedPattern().name+'. Switch to Song to hear the Timeline.',['Switch to Song',()=>setMode('song')]);
}
function installTransport(){
 $('overlay').onclick=e=>startAudio(false,false,!!e.target.closest?.('#start')&&!$('goOn').hidden);
 songField($('tempo'),()=>Project.tempo).onchange=e=>setTempo(e.target.valueAsNumber);
 $('tempo').onkeydown=e=>{
  if(e.key==='Enter'){setTempo(e.target.valueAsNumber);e.target.blur();}
  if(e.key==='Escape'){e.target.value=Project.tempo;e.target.blur();}
 };
 for(const id of ['tempo','bpmLabel']){
  $(id).onpointerdown=e=>{
   if(e.button!==0)return;
   let moved=false;
   const value=Project.tempo,fresh=id==='tempo'&&document.activeElement!==$('tempo');
   drag(e,ev=>{
    const delta=e.clientY-ev.clientY;
    if(Math.abs(delta)>2||moved){moved=true;setTempo(value+delta/(ev.shiftKey?6:2),false);tip(ev,Project.tempo+' BPM');}
   // The first click marks the number, so that typing replaces it.
   },()=>{if(moved)$('tempo').blur();else if(fresh)$('tempo').select();},'Change tempo');
  };
 }
 $('tap').onclick=()=>{
  const now=performance.now();
  if(now-taps.at(-1)>1800)taps=[];
  taps.push(now);if(taps.length>limits.TAP_COUNT)taps.shift();
  if(taps.length>1)setTempo(60000*(taps.length-1)/(now-taps[0]));
  else toast('Tap again to set tempo');
 };
 options($('signature'),limits.DENOMINATORS.flatMap(d=>range(limits.SIGNATURE_MAX).map(n=>[(n+1)+'/'+d,(n+1)+'/'+d])),'4/4');
 $('signature').onchange=e=>{
  engine.change(()=>{[Project.numerator,Project.denominator]=e.target.value.split('/').map(Number);},false,true);
  commitEdit('Change time signature');layoutPlaylist();
 };
 fieldControl($('swing'),{label:'Swing',reset:0,get:()=>Project.swing,set:v=>engine.change(()=>{Project.swing=v;engine.invalidateScore();},false,true)});
 const small=(id,config)=>{
  const k=parameter(config),out=el('output');k.readout=out;k.refresh();
  if(config.caption){const label=el('div','stack');label.append(el('span','caps',config.caption),out);$(id).append(k,label);}else $(id).append(k,out);
  return k;
 };
 small('metroLevel',{label:'Metronome volume',caption:'Click',reset:.28,get:()=>Project.metroVolume,set:v=>{Project.metroVolume=v;engine.sync();}});
 small('previewBox',{label:'Preview volume',reset:.65,kind:'slider',get:()=>Project.preview,set:v=>{Project.preview=v;engine.sync();}});
 // One level with two controls here and a third in the Mixer.
 const master={label:'Master volume',target:stripTarget(0,'volume'),max:limits.CHANNEL_GAIN,step:.005,
  reset:levelAtOpening,format:levelText,get:()=>Project.master.volume,set:v=>{
   Project.master.volume=v;engine.sync();
   for(const control of [masterFader,masterKnob,$('mixStrip0')?.querySelector('.vertical')])control?.refresh();
  }};
 masterFader=parameter({...master,kind:'vertical'});
 masterKnob=fieldControl($('masterLevel'),{...master,label:'Master volume · affects export',action:'Adjust Master volume',caption:'Master'});
 masterFader.id='masterFader';
 masterFader.readout=$('gainRead');
 masterFader.refresh();
 $('meterBox').append(masterFader);
 fieldControl($('masterPitch'),{label:'Pitch',min:-12,max:12,step:.1,reset:0,get:()=>Project.master.pitch,set:v=>engine.change(()=>Project.master.pitch=v),format:semis});
 $('play').onclick=()=>startAudio(true);
 $('loopPattern').onclick=()=>{if(Project.mode==='pat')$('loop').click();};
 $('pause').onclick=()=>engine.halt(true);
 $('stop').onclick=()=>engine.halt();
 $('record').onclick=()=>{
  if(!Project.record){armRecording();return;}
  if(engine.playing)engine.change(()=>finishRecordings(engine.ctx.currentTime));
  Project.record=false;paintTransport();
 };
 for(const key of ['metro','loop'])$(key).onclick=()=>{
  engine.change(()=>Project[key]=!Project[key],key==='loop'&&Project.mode==='song'&&Project.playlist.useRegion);paintTransport();layoutPlaylist();syncDirty();
 };
 for(const key of ['pat','song'])$(key).onclick=()=>setMode(key);
}

export {audioStatus,installTransport,levelAtOpening,setMode,setOpenedLevel,tellEmptySong,tellPatternOnly,masterFader,masterKnob,paintHint,paintTransport,setTempo,showWake,
 startAudio};
