import * as limits from '../core/limits.js';
import {countPlay} from './counter.js';
import {clamp} from '../core/math.js';
import {Project,beatSize,performanceSettings,pianoNote} from '../core/project.js';
import {engine} from '../engine/audio-engine.js';
import {commitEdit} from './history.js';
import {smooth} from '../engine/effects.js';
import {$,btn,options,pct,toast,toggle} from './dom.js';
import {current,selected} from './dock.js';
import {blackKey,drawRoll,notesChanged,recordUnit,snapAt} from './piano-roll.js';
import {reflectNotes} from './rack.js';
import {channelState,usesNotes} from '../core/steps-or-notes.js';
import {convertQuietly,gateSteps,gateTake,timingOf} from './steps-or-notes.js';
import {stepLength} from '../core/step-notes.js';
import {timeline} from '../core/clips.js';
import {projectBusy,rendering,syncDirty} from './projects.js';
import {editable,fieldControl} from './controls.js';
import {paintTransport,tellEmptySong} from './transport.js';
import {noteName} from '../storage/library.js';
import {holdForArp,leaveArp} from './live-arp.js';

// Each held input keeps its original channel and voice until release, even
// when the user switches editors, patterns or MIDI channels in the meantime.
const heldInputs=new Map(),midiState=new Map();
const playingKeys=['KeyA','KeyW','KeyS','KeyE','KeyD','KeyF','KeyT','KeyG','KeyY','KeyH','KeyU','KeyJ','KeyK'];
function isKeyDown(key){
 for(const state of heldInputs.values())if(state.key===key&&state.channel.id===selected)return true;
 return false;
}
function highlightKeys(){
 for(const key of document.querySelectorAll('[data-pitch]'))key.classList.toggle('down',isKeyDown(Number(key.dataset.pitch)));
 drawRoll();
}
// One take runs from Play until the transport stops or recording is switched
// off. Everything it writes, the conversion of steps included, is one undo step.
let take=null;
const newTake=()=>({entry:null,undo:null,since:Project.history.past.at(-1),kept:new Map(),played:new Set()});
const thisTake=()=>take??=newTake();
const place=(c,p)=>c.id+'/'+p.id;
const unplayed=({entry,undo,since,played,place})=>!!undo&&!played.has(place)&&Project.history.past.at(-1)===(entry??since);
// The song to save. Until somebody plays in a take, its steps are still steps.
const songToSave=()=>take&&unplayed(take)?take.undo.before(Project):Project;
// Where recording would start: the pattern itself, or the first one from here in the song.
function patternAhead(){
 const frames=timeline(),from=Math.floor(engine.position)%frames.length;
 return (frames.slice(from).find(f=>!f.empty)??frames.find(f=>!f.empty))?.pattern??null;
}
// Play, and with recording armed first make the channel ready for notes.
function startPlaying(){
 const c=current(),p=!engine.playing&&Project.record?patternAhead():null;
 if(!p){engine.play();countPlay();tellEmptySong();return;}
 gateTake(c,p,undo=>{take={...newTake(),undo,place:place(c,p)};engine.play();countPlay();});
}
// Recording switched on while a song plays asks the same question first.
function armRecording(){
 const c=current(),frame=engine.playing?engine.frame(engine.at(engine.ctx.currentTime)):null;
 const arm=undo=>{
  Project.record=true;if(frame&&!frame.empty)take={...newTake(),undo,place:place(c,frame.pattern)};
  paintTransport();tellEmptySong();
 };
 if(frame&&!frame.empty)gateTake(c,frame.pattern,arm);else arm(null);
}
function endTake(){
 if(!take||engine.playing&&Project.record)return;
 const ended=take,{entry,undo,kept}=take,empty=unplayed(take);take=null;
 // Nobody played on that channel, and nothing else was edited: its steps come back.
 if(empty){
  undo();if(entry)commitEdit('Record note',ended);syncDirty();toast('Nothing was recorded there, so the steps are back.');
 }
 if(kept.size)toast([...kept.values()].join(', ')+(kept.size===1?' keeps its':' keep their')+' steps beside the recorded notes, because they would not sound the same as notes.');
}
// A played note is never dropped. If the steps in its way cannot become notes
// with the same sound, the channel keeps both, and the end of the take says so.
function writeNote(c,p,note){
 const mixed=channelState(p,c.id)==='both';
 if(!convertQuietly(c,p)&&!mixed)thisTake().kept.set(c.id,c.name);
 thisTake().played.add(place(c,p));
 p.notes[c.id].push(note);thisTake().first??={pattern:p,note};engine.invalidateScore();
}
// A hit on the channel button or keys 1 to 8. Returns the pitch it plays.
function recordStep(c,p,i){
 if(usesNotes(p,c)){
  engine.change(()=>writeNote(c,p,pianoNote(limits.STEP_KEY,i,Math.min(p.length-i,stepLength(i,limits.STEP_KEY,p,timingOf(c))),1)));
  reflectNotes();drawRoll();commitEdit('Record note',thisTake());return 0;
 }
 const step=p.tracks[c.id][i];
 engine.change(()=>{gateSteps(c,p,false);Object.assign(step,{on:true,velocity:1,chance:1});});
 commitEdit('Record step',thisTake());return step.pitch;
}
// Half a beat before a take begins a key or button already belongs to its first
// beat. Earlier in the count-in it is practice and is not kept.
const countingIn=time=>time<engine.countEnd-.001;
const practice=time=>countingIn(time)&&time<engine.countEnd-beatSize()*engine.stepSeconds/2;
// The position at a time, also before the first beat.
const positionAt=time=>engine.at(time)-(countingIn(time)?(engine.countEnd-time)/engine.stepSeconds:0);
function recordingStart(channel,key,velocity){
 if(!Project.record||!engine.playing)return null;
 const now=engine.ctx.currentTime;
 if(practice(now))return null;
 const phase=positionAt(now),from=engine.at(now),frame=engine.frame(from);
 if(!frame||frame.empty)return null;
 const unit=performanceSettings.quantize?recordUnit():0;
 const raw=frame.i+from%1,snapped=snapAt(raw,unit),origin=Math.floor(from)-frame.i;
 // Early for the next round or clip: the note belongs to the step played there.
 const next=snapped>raw?engine.frame(origin+snapped):null;
 if(next&&!next.empty&&(next.pattern!==frame.pattern||next.i!==Math.floor(snapped)))
  return {pattern:next.pattern,channel,key,velocity,phase,unit,start:next.i+snapped%1,position:origin+snapped};
 const start=clamp(snapped,0,frame.pattern.length-(unit||limits.MIN_NOTE));
 return {pattern:frame.pattern,channel,key,velocity,phase,unit,start,position:origin+start};
}
function commitRecording(held,time){
 if(!held)return false;
 const {pattern,channel,key,velocity,phase,unit,start}=held;
 if(!pattern.notes[channel.id]||!Project.patterns.includes(pattern))return false;
 const span=Math.max(unit||limits.MIN_NOTE,snapAt(positionAt(time)-phase,unit));
 if(start>=pattern.length)return false;
 const note=pianoNote(key,start,Math.min(pattern.length-start,span),velocity);
 writeNote(channel,pattern,note);engine.monitored.set(note,held.position);
 return true;
}
function finishRecordings(time){
 let changed=false;
 for(const state of heldInputs.values()){
  if(commitRecording(state.take,time))changed=true;
  state.take=null;
 }
 if(changed){reflectNotes();drawRoll();commitEdit('Record notes',thisTake());}
}
function inputOn(token,key,velocity,source,controller=null){
 if(!engine.ctx||engine.ctx.state!=='running'||key<0||key>limits.MIDI_MAX)return;
 if(heldInputs.has(token))inputOff(token,true);
 const c=current(),time=engine.soon();
 const state={key,channel:c,velocity,source,hit:null,controller,take:recordingStart(c,key,velocity),sustained:false};
 heldInputs.set(token,state);
 if(engine.buses.get(c.id)?.audible){
  state.arp=holdForArp(state,applyExpression);
  if(!state.arp)state.hit=engine.instruments.get(c.id).trigger(key,velocity,time,undefined,true);
 }
 if(controller)applyExpression(state);
 highlightKeys();
 return state.hit;
}
function inputOff(token,force=false){
 const state=heldInputs.get(token);
 if(!state)return;
 if(!force&&state.controller?.pedal){state.sustained=true;return;}
 heldInputs.delete(token);
 const time=engine.ctx.currentTime;
 if(state.arp)leaveArp(state);else state.hit?.noteOff?.(time);
 if(commitRecording(state.take,time)){notesChanged();commitEdit('Record note',thisTake());}
 highlightKeys();
}
function releaseInputs(match=()=>true){
 for(const [token,state] of heldInputs)if(match(state))inputOff(token,true);
}
function buildKeyboard(container,octaves){
 container.replaceChildren();
 const start=12*(performanceSettings.octave+1),count=octaves*12+1;
 const whites=octaves*7+1;
 let white=0;
 for(let i=0;i<count;i++){
  const key=start+i,black=blackKey(key);
  const button=btn(playingKeys[i]?.slice(-1)||(key%12===0?noteName(key):''),'Play '+noteName(key),null,black?'black':'');
  if(black){button.style.left=white*100/whites+'%';button.style.width=68/whites+'%';}else white++;
  if(key>limits.MIDI_MAX){button.disabled=true;button.textContent='';button.title='Above MIDI range';container.append(button);continue;}
  button.dataset.pitch=key;
  const source=container.id==='patchKeys'?'patch':'screen';
  button.onpointerdown=e=>{
   if(e.button!==0)return;
   e.preventDefault();button.setPointerCapture(e.pointerId);
   inputOn('pointer'+e.pointerId,key,performanceSettings.velocity,source);
  };
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>inputOff('pointer'+e.pointerId);
  button.onkeydown=e=>{if(e.key==='Enter'&&!e.repeat){e.preventDefault();e.stopPropagation();inputOn('keyboardButton',key,performanceSettings.velocity,source);}};
  button.onkeyup=button.onblur=()=>inputOff('keyboardButton');
  button.classList.toggle('down',isKeyDown(key));
  container.append(button);
 }
}
// The saved octave counts from C−1. Its name follows noteName.
const octaveName=v=>noteName(12*(v+1));
function setOctave(delta){
 releaseInputs(s=>['computer','screen','patch'].includes(s.source));
 performanceSettings.octave=clamp(performanceSettings.octave+delta,limits.OCTAVE_MIN,limits.OCTAVE_MAX);
 refreshPerformance();
}
function refreshPerformance(){
 $('preRoll').checked=performanceSettings.countIn;$('recordSnap').checked=performanceSettings.quantize;
 if(!$('octave').querySelector('input'))$('octave').textContent=octaveName(performanceSettings.octave);
 buildKeyboard($('liveKeys'),3);
 if($('patchKeys'))buildKeyboard($('patchKeys'),2);
}
function keyboardInput(e){
 if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.target.closest('input,textarea,[contenteditable]'))return false;
 const index=playingKeys.indexOf(e.code);
 if(index<0&&!['KeyZ','KeyX'].includes(e.code))return false;
 e.preventDefault();
 if(e.repeat)return true;
 if(index>=0)inputOn(e.code,12*(performanceSettings.octave+1)+index,performanceSettings.velocity,'computer');
 else setOctave(e.code==='KeyZ'?-1:1);
 return true;
}
// Use cents for pitch bend, preserving each oscillator's fine tuning and LFO.
// The mod wheel adds up to 70 cents of 5.5 Hz vibrato to the held voice.
function applyExpression(state){
 const {hit,controller}=state;
 if(!hit||!controller)return;
 for(const v of hit.children||[hit]){
  if(v.cancelled||!v.sources.length)continue;
  const ctx=v.ctx;
  if(!v.tuning){
   v.tuning=(v.oscillators||v.sources).filter(src=>src.detune).map(src=>({param:src.detune,base:src.detune.value}));
  }
  for(const {param,base} of v.tuning)smooth(param,base+controller.bend*200,ctx.currentTime);
  if(controller.mod&&!v.wheel){
   const mod=ctx.createOscillator();mod.frequency.value=5.5;
   const amount=v.keep(ctx.createGain());amount.gain.value=0;
   mod.connect(amount);for(const t of v.tuning)amount.connect(t.param);
   mod.start();v.wheel={mod,amount};
  }
  if(v.wheel)smooth(v.wheel.amount.gain,controller.mod*70,ctx.currentTime);
 }
}
let midiAccess=null,midiDevice=null;
function midiMessage({data}){
 if(rendering||projectBusy)return;
 if(!data||data.length<3)return;
 const [status,key,value]=data,kind=status&240,ch=status&15;
 if(!midiState.has(ch))midiState.set(ch,{pedal:false,mod:0,bend:0});
 const controller=midiState.get(ch),token='midi:'+ch+':'+key;
 if(kind===144&&value>0){inputOn(token,key,value/limits.MIDI_MAX,'midi',controller);return;}
 if(kind===128||kind===144){inputOff(token);return;}
 if(kind===176&&key===64){
  controller.pedal=value>=64;
  if(!controller.pedal)releaseInputs(s=>s.controller===controller&&s.sustained);
  return;
 }
 if(kind===176&&(key===120||key===123)){
  controller.pedal=false;releaseInputs(s=>s.controller===controller);return;
 }
 if(kind===224)controller.bend=((value<<7)+key-8192)/8192;
 else if(kind===176&&key===1)controller.mod=value/limits.MIDI_MAX;
 else if(kind===176&&key===121){
  Object.assign(controller,{pedal:false,bend:0,mod:0});releaseInputs(s=>s.controller===controller&&s.sustained);
 }else return;
 for(const s of heldInputs.values())if(s.controller===controller)applyExpression(s);
}
function chooseMidi(id){
 releaseInputs(s=>s.source==='midi');midiState.clear();
 if(midiDevice){
  midiDevice.onmidimessage=null;
  if(midiDevice.id!==id)midiDevice.close().catch(()=>{});
 }
 midiDevice=midiAccess?.inputs.get(id)||null;
 $('midiIn').value=midiDevice?.id||'';
 if(!midiDevice)return;
 const device=midiDevice;
 device.onmidimessage=midiMessage;
 device.open().catch(error=>{
  if(device===midiDevice){device.onmidimessage=null;midiDevice=null;$('midiIn').value='';toast('Could not open MIDI input. '+error.message);}
 });
}
let midiOff=false;
function refreshMidi(){
 const devices=[...midiAccess.inputs.values()].filter(d=>d.state!=='disconnected');
 const id=midiOff?'':devices.find(d=>d.id===midiDevice?.id)?.id||devices[0]?.id||'';
 options($('midiIn'),[['',devices.length?'MIDI off':'No MIDI devices'],...devices.map(d=>[d.id,d.name||'MIDI keyboard'])],id);
 $('midiIn').hidden=false;$('midiConnect').hidden=true;
 if((midiDevice?.id||'')!==id)chooseMidi(id);
}

function installLive(){
 $('viewLive').onclick=()=>{
  const show=$('livePanel').hidden;
  $('livePanel').hidden=!show;toggle($('viewLive'),show);
  if(show)buildKeyboard($('liveKeys'),3);
  else releaseInputs(s=>s.source==='screen');
 };
 $('closeLive').onclick=()=>$('viewLive').click();
 $('octave').wheelSpec={label:'Keyboard octave',min:-1,max:8,step:1,get:()=>performanceSettings.octave,
  format:octaveName,update:v=>setOctave(v-performanceSettings.octave)};
 editable($('octave'),{label:'keyboard octave',range:octaveName(limits.OCTAVE_MIN)+' to '+octaveName(limits.OCTAVE_MAX),text:()=>octaveName(performanceSettings.octave),
  render:refreshPerformance,enter:typed=>{
   const match=typed.trim().match(/^c?(-?\d+)$/i);if(match)setOctave(Number(match[1])-1-performanceSettings.octave);return !!match;
  }});
 $('keyUp').onclick=()=>setOctave(1);
 $('keyDown').onclick=()=>setOctave(-1);
 $('preRoll').onchange=e=>{performanceSettings.countIn=e.target.checked;};
 $('recordSnap').onchange=e=>{performanceSettings.quantize=e.target.checked;};
 fieldControl($('noteVelocity'),{label:'Velocity',kind:'slider',min:.01,max:1,step:.01,reset:.82,
  get:()=>performanceSettings.velocity,set:v=>performanceSettings.velocity=v,format:pct});
 setOctave(0);
 window.addEventListener('keyup',e=>inputOff(e.code));
 window.addEventListener('blur',()=>releaseInputs(state=>state.source!=='midi'));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseInputs();});
 $('midiIn').onchange=e=>{midiOff=!e.target.value;chooseMidi(e.target.value);e.target.blur();};
 $('midiConnect').onclick=async()=>{
  if(!navigator.requestMIDIAccess){toast('MIDI is unavailable here. Try localhost or HTTPS in a browser with Web MIDI enabled.');return;}
  $('midiConnect').disabled=true;
  try{
   midiAccess=await navigator.requestMIDIAccess();
   midiAccess.onstatechange=refreshMidi;refreshMidi();
   if(!midiAccess.inputs.size)toast('Connect a MIDI keyboard. Inputs will appear here automatically.');
  }catch(error){toast(error.name==='NotAllowedError'?'MIDI access denied. Allow MIDI in site permissions to retry.':'MIDI could not start. '+error.message);}
  finally{$('midiConnect').disabled=false;}
 };
 $('panic').onclick=()=>{
  for(const s of heldInputs.values())s.hit?.stop?.(engine.ctx.currentTime);
  releaseInputs();midiState.clear();
  for(const v of engine.voices)if(!v.scheduled)v.stop(engine.ctx.currentTime);
 };
}

// How many MIDI inputs there are, or null while Clankbox has not asked for them.
const midiInputs=()=>midiAccess?.inputs.size??null;
export {midiInputs,armRecording,buildKeyboard,endTake,finishRecordings,heldInputs,inputOff,inputOn,installLive,isKeyDown,practice,songToSave,
 keyboardInput,midiState,recordStep,refreshPerformance,releaseInputs,startPlaying};
