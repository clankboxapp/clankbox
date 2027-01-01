import {colors,fade} from '../theme.js';
import * as limits from '../core/limits.js';
import {clamp,range} from '../core/math.js';
import {library,noteName,peaksFor,timeLabel} from '../storage/library.js';
import {engine} from '../engine/audio-engine.js';
import {commitEdit} from './history.js';
import {byId,performanceSettings,sampleRateFor,setBoundary} from '../core/project.js';
import {loadMapping,safe,showPicker,stopPreview} from './browser.js';
import {inputOff,inputOn,releaseInputs} from './live.js';
import {$,btn,canvas2d,el,options,pct,pointIn,semis,tabColor,toast,toggle,keyNames,copies} from './dom.js';
import {startAudio} from './transport.js';
import {renderRack,routeChannel,routes} from './rack.js';
import {actionButton,drag,editable,fieldControl,flushWheel,formatTimeParam,modal,wheelDelta} from './controls.js';
import {drawPeaks} from './waveform.js';
import {channelTarget} from '../core/automation.js';
import {channelKnob} from './instrument.js';
import {instrumentPresetTools} from './presets.js';
import {validZones} from '../core/sounds.js';
import {reverseSample} from '../engine/instruments.js';
import {songDraft,songField} from './typing.js';
import {frameWindow,nameWindow} from './window.js';

// The editor edits only channel values. Raw and reversed buffers remain immutable.
function zoneTable(box,c,stopAll){
 const panel=el('details','zones'),summary=el('summary'),table=el('table','pluginList');
 const head=table.createTHead().insertRow(),rows=table.createTBody();
 for(const title of ['Sound','Low','High','Root',''])head.append(el('th','',title));
 summary.title='Map sounds across MIDI keys and set their recorded pitches';
 const more=el('section','box zoneBox');more.setAttribute('aria-label','Multisample zones');
 panel.append(summary,more);more.append(el('h3','','Multisample zones'),el('p','infoLine','MIDI keys 0–127. C5 is 60. Nearest range wins, then nearest root. Trim and loops scale to each sound. Remove all rows to use the original sound.'),el('div','zoneList'));more.lastChild.append(table);
 panel.ontoggle=()=>{if(panel.isConnected)frameWindow($('dialog'),panel.open?'samplerOpen':'sampler');};
 const sounds=library.sounds().map(item=>[item.id,item.name]);
 const read=()=>Array.from(rows.rows,row=>{
  const [low,high,root]=Array.from(row.querySelectorAll('input'),input=>input.valueAsNumber);
  return {sampleId:row.querySelector('select').value,low,high,root};
 });
 function add(zone){
  if(rows.rows.length>=limits.ZONES){toast('Maximum '+limits.ZONES+' zones per sampler.');return;}
  const row=rows.insertRow(),source=el('select');
  source.title='Zone sample';
  options(source,library.item(zone.sampleId)?sounds:[[zone.sampleId,'Missing · '+zone.sampleId],...sounds],zone.sampleId);
  row.insertCell().append(source);
  for(const key of ['low','high','root']){
   const input=el('input');input.type='number';input.min=0;input.max=limits.MIDI_MAX;input.step=1;
   input.title='MIDI '+key;input.value=zone[key];row.insertCell().append(input);
  }
  songDraft([...row.querySelectorAll('input')],save);
  source.onchange=()=>{row.querySelectorAll('input')[2].value=library.item(source.value)?.rootNote??60;};
  row.insertCell().append(btn('','Remove this mapping',()=>row.remove(),'flat icon','close'));
 }
 function refresh(){
  summary.textContent='Multisample zones: '+c.zones.length;
  rows.replaceChildren();for(const zone of c.zones)add(zone);
 }
 const controls=el('div','flex');
 const save=safe(async()=>{
  flushWheel();
  const zones=read();
  if(!validZones(zones))throw new Error('Use whole MIDI keys 0–127 with low no higher than high.');
  apply.disabled=true;
  try{
   const before=JSON.stringify(c.zones);
   await loadMapping(zones,c.sampleId);
   if(!panel.isConnected||!$('dialog').open||byId(c.id)!==c||before!==JSON.stringify(c.zones)||JSON.stringify(read())!==JSON.stringify(zones))return;
   stopAll();releaseInputs(s=>s.channel===c);
   engine.change(()=>{
    for(const voice of engine.voices)if(voice.channel===c)voice.stop(engine.ctx.currentTime);
    c.zones=zones;
   });
   commitEdit('Edit sampler zones');library.evict();refresh();toast('Sampler mapping saved');return true;
  }finally{apply.disabled=false;}
 });
 const apply=btn('Apply zones','Save the whole mapping as one edit',save,'primary');
 controls.append(btn('Add zone','Map another sound',()=>add({sampleId:c.sampleId,low:0,high:limits.MIDI_MAX,root:c.root})),apply);
 more.append(controls);box.append(panel);refresh();return {refresh,save,changed:()=>JSON.stringify(read())!==JSON.stringify(c.zones.map(({sampleId,low,high,root})=>({sampleId,low,high,root})))};
}
function sampleEditor(c,colorFocus){
 const item=library.item(c.sampleId),buffer=library.cache.get(c.sampleId)?.normal;
 if(!item||!buffer){showPicker(c);return;}
 const dialog=$('dialog'),box=modal('Sampler'),body=el('div','windowBody samplerBody');
 dialog.classList.add('sampling');frameWindow(dialog,'sampler');nameWindow($('dialogTitle'),'Sampler',c.name);tabColor(body,c.color);stopPreview();
 const top=el('div','flex sourceBar'),source=el('strong','grow',item.name);
 source.title=item.name;
 const color=el('input');color.type='color';color.value=c.color;color.title='Channel color';
 color.oninput=()=>{c.color=color.value;tabColor(body,c.color);renderRack();};
 color.onchange=()=>commitEdit('Recolor channel');
 const route=el('select');route.title='Output track';options(route,routes(),c.route);
 route.onchange=()=>routeChannel(c,Number(route.value));
 top.append(color,source,el('small','',timeLabel(buffer.duration)+', '+buffer.numberOfChannels+' ch, '+buffer.sampleRate/1000+' kHz'),route,
  btn('Replace','Load a different source and reset the region',()=>{dialog.addEventListener('close',()=>showPicker(c),{once:true});dialog.close();},'','folder'));
 const waveBox=el('div','waveBox'),canvas=el('canvas'),motion=el('canvas');
 canvas.id='waveEditor';motion.id='waveMotion';
 canvas.title=keyNames('Drag orange trim or green loop markers · Ctrl+wheel zooms · Scroll to pan when zoomed');
 waveBox.append(canvas,motion);
 const fields=el('div','trimFields'),modes=el('div','samplerModes');
 const banks=el('div','sampleBanks'),keys=el('div'),kbInfo=el('div','flex keyboardInfo');
 keys.id='sampleKeys';
 body.append(top,waveBox,fields,modes,banks,kbInfo,keys);box.append(body);
 const peaks=peaksFor(buffer,8192),inputs={},d=buffer.duration;
 let waveZoom=1,waveStart=0;
 const fieldNames={start:'Start',end:'End',loopStart:'Loop in',loopEnd:'Loop out'};
 const live=new Map(),activeKeys=new Map(),notes=new Map(),voices=new Set();
 const keyCodes=['KeyA','KeyW','KeyS','KeyE','KeyD','KeyF','KeyT','KeyG','KeyY','KeyH','KeyU','KeyJ','KeyK'];
 const status=el('span','sampleTransport grow'),octave=el('span');
 let base=clamp(12*Math.floor(c.root/12),0,108);
 const waveX=(t,w)=>10+(w-20)*(t-waveStart)*waveZoom/d;
 function xFor(key,w){return waveX(c[key],w);}
 canvas.addEventListener('wheel',e=>{
  const w=canvas.clientWidth;
  if(w<=20)return;
  if(!copies(e)&&waveZoom===1)return;
  e.preventDefault();
  const fraction=clamp((pointIn(canvas,e).x-10)/(w-20),0,1);
  if(copies(e)){
   const anchor=waveStart+fraction*d/waveZoom;
   waveZoom=clamp(waveZoom*1.25**wheelDelta(e),1,limits.WAVE_ZOOM);
   waveStart=anchor-fraction*d/waveZoom;
  }else waveStart+=(e.deltaX||e.deltaY)*(e.deltaMode===1?18:e.deltaMode===2?w:1)*d/(waveZoom*w);
  waveStart=clamp(waveStart,0,d-d/waveZoom);draw();
 },{passive:false});
 function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(w<22||h<1)return;
  const g=canvas2d(canvas,w,h);
  g.fillStyle=colors.stepOff;
  for(let i=0;i<=16;i++)g.fillRect(10+i*(w-20)/16,0,1,h);
  g.fillStyle=colors.soft;g.fillRect(0,h/2,w,1);
  const from=xFor('start',w),to=xFor('end',w);
  if(c.loop){
   g.fillStyle=fade(colors.on,.13);g.fillRect(xFor('loopStart',w),0,xFor('loopEnd',w)-xFor('loopStart',w),h);
  }
  const first=Math.floor(waveStart/d*peaks.length),last=Math.ceil((waveStart/d+1/waveZoom)*peaks.length);
  const section=c.reverse?peaks.subarray(Math.max(0,peaks.length-last),peaks.length-first):peaks.subarray(first,last);
  g.save();g.translate(10,17);drawPeaks(g,section,w-20,h-34,c.color,c.reverse);g.restore();
  g.fillStyle=colors.shade;g.fillRect(0,0,from,h);g.fillRect(to,0,w-to,h);
  for(const key of Object.keys(fieldNames)){
   const loop=key.startsWith('loop');
   if(loop&&!c.loop)continue;
   const x=xFor(key,w),y=loop?h:0,dir=loop?-1:1;
   const side=key==='start'||key==='loopStart'?1:-1;
   g.fillStyle=loop?colors.on:colors.trim;
   g.fillRect(x-1,loop?18:0,2,c.loop?h-18:h);
   g.beginPath();g.moveTo(x,y);g.lineTo(x+side*13,y);g.lineTo(x+side*13,y+dir*10);
   g.lineTo(x,y+dir*18);g.closePath();g.fill();
  }
  status.textContent=c.zones.length?c.zones.length+' zones. The waveform is the base sample.':
   timeLabel((c.end-c.start)/sampleRateFor(c,60))+' at '+noteName(60)+', '+sampleRateFor(c,60).toFixed(3)+'× speed and pitch';
 }
 function syncBounds(){
  for(const [key,input] of Object.entries(inputs)){
   input.value=Number(c[key].toFixed(6));input.disabled=key.startsWith('loop')&&!c.loop;
  }
  draw();
 }
 for(const [key,label] of Object.entries(fieldNames)){
  const input=el('input');input.type='number';input.step='0.001';input.min=0;input.max=d;
  input.title=label+' in seconds';inputs[key]=input;
  songField(input,()=>Number(c[key].toFixed(6))).onchange=()=>{
   const value=input.valueAsNumber;
   if(Number.isFinite(value))engine.change(()=>setBoundary(c,key,value,buffer.sampleRate,buffer.duration));
   syncBounds();commitEdit('Edit sample '+label);
  };
  input.onkeydown=e=>{if(e.key==='Enter')input.blur();};
  const wrap=el('label','',label);wrap.append(input);fields.append(wrap);
 }
 fields.append(btn('','Reset trim and loop markers',()=>{
  engine.change(()=>Object.assign(c,{start:0,end:d,loopStart:0,loopEnd:d}));syncBounds();commitEdit('Reset sample trim');
 },'icon','reset'));
 function nearest(e){
  const w=canvas.clientWidth,{x,y}=pointIn(canvas,e);
  const pair=c.loop&&y>canvas.clientHeight/2?['loopStart','loopEnd']:['start','end'];
  return x<=(xFor(pair[0],w)+xFor(pair[1],w))/2?pair[0]:pair[1];
 }
 canvas.style.cursor='ew-resize';
 canvas.onpointerdown=e=>{
  if(e.button!==0)return;
  e.preventDefault();
  const key=nearest(e);
  function apply(ev){
   const value=waveStart+(pointIn(canvas,ev).x-10)/Math.max(1,canvas.clientWidth-20)*d/waveZoom;
   engine.change(()=>setBoundary(c,key,value,buffer.sampleRate,buffer.duration));syncBounds();
  }
  apply(e);drag(e,apply,undefined,'Move sample '+fieldNames[key]+' marker');
 };
 function choice(label,key,items,fn=()=>{}){
  const select=el('select');select.title=label;options(select,items,c[key]);
  const wrap=el('label','',label);wrap.append(select);modes.append(wrap);
  select.dataset.key=key;
  select.onchange=()=>{engine.change(()=>{if(key==='mode')engine.invalidateScore();c[key]=typeof c[key]==='number'?Number(select.value):select.value;});fn();select.blur();commitEdit('Change sample '+label);};
  return select;
 }
 const mode=choice('Mode','mode',[['oneshot','One-shot'],['gate','Gate']],updateModes);
 mode.title='One-shot plays through the trim. Gate follows key-up or the chosen step length.';
 const loop=btn('Loop','Repeat between the green markers',()=>{
  engine.change(()=>c.loop=!c.loop);updateModes();commitEdit('Toggle sample loop');
 },'','loop');
 const reverse=btn('Reverse','Reverse the source and mirror all markers',safe(()=>{
  engine.change(()=>reverseSample(c));updateModes();commitEdit('Reverse sample');
 }));
 modes.append(loop,reverse);
 const lengthWrap=el('label','','Steps'),length=el('input');
 length.type='number';length.min=1;length.max=limits.GATE_STEPS;length.step=1;length.value=c.gateSteps;
 length.title='Gate length for sequencer hits or duration of a looping one-shot, in sixteenths';
 songField(length,()=>c.gateSteps).onchange=()=>{engine.change(()=>c.gateSteps=clamp(Math.round(length.valueAsNumber||1),1,limits.GATE_STEPS));length.value=c.gateSteps;commitEdit('Change gate length');};
 lengthWrap.append(length);modes.append(lengthWrap);
 choice('Root','root',range(limits.MIDI_KEYS).map(n=>[n,noteName(n)]),()=>{
  base=clamp(12*Math.floor(c.root/12),0,108);buildKeys();draw();
 });
 const choke=choice('Choke','choke',range(limits.CHOKES+1).map(i=>[i,i?String(i):'Off']));
 choke.title='Hits in the same numbered group cut one another off';
 function updateModes(){
  toggle(loop,c.loop);toggle(reverse,c.reverse);
  length.disabled=!c.loop&&c.mode==='oneshot';lengthWrap.classList.toggle('idle',length.disabled);
  syncBounds();
 }
 function bank(name){
  const section=el('section','box'),header=el('div','sectionHead'),controls=el('div','dials');
  section.setAttribute('aria-label',name);header.append(el('h3','',name));section.append(header,controls);banks.append(section);return controls;
 }
 const pitchBank=bank('Pitch and speed'),adsr=bank('Volume envelope'),filter=bank('Filter'),output=bank('Output');
 const filterType=el('select');filterType.title='Filter type';
 options(filterType,[['off','Off'],['lowpass','LP'],['highpass','HP'],['bandpass','BP']],c.filter);
 filterType.onchange=()=>{engine.change(()=>c.filter=filterType.value);commitEdit('Change sampler filter');};
 filter.previousSibling.append(filterType);
 function knob(parent,key,label,min,max,step,reset,format,scale='linear'){
  const wrap=el('div','control');parent.append(wrap);
  fieldControl(wrap,key==='volume'||key==='pan'?channelKnob(c,key):
   {label,min,max,step,reset,format,scale,target:['cutoff','resonance'].includes(key)?channelTarget(c,key):null,
    get:()=>c[key],set:v=>{engine.change(()=>c[key]=v);draw();}});
 }
 const ms=formatTimeParam;
 knob(pitchBank,'pitch','Pitch',-36,36,1,0,semis);
 knob(pitchBank,'fine','Fine',-100,100,1,0,v=>v+' ct');
 knob(pitchBank,'rate','Speed',.25,4,.01,1,v=>v.toFixed(2)+'×','log');
 knob(adsr,'attack','Attack',.001,3,.001,.002,ms,'log');
 knob(adsr,'decay','Decay',.001,3,.001,.12,ms,'log');
 knob(adsr,'sustain','Sustain',0,1,.01,1,pct);
 knob(adsr,'release','Release',.002,4,.001,.035,ms,'log');
 knob(filter,'cutoff','Cutoff',20,20000,1,12000,v=>v+' Hz','log');
 knob(filter,'resonance','Q',.1,18,.1,.7,v=>v.toFixed(1));
 knob(output,'volume');knob(output,'pan');
 function playNote(token,n){
  if(live.has(token))return;
  if(!engine.buses.get(c.id)?.audible){status.textContent='Channel muted or excluded by solo';return;}
  const hit=inputOn('sampler:'+token,n,performanceSettings.velocity,'sampler');
  if(!hit)return;
  live.set(token,{n,hit});voices.add(hit);
  activeKeys.set(n,(activeKeys.get(n)||0)+1);notes.get(n)?.classList.add('down');
  hit.src.addEventListener('ended',()=>voices.delete(hit),{once:true});
 }
 function releaseNote(token){
  const voice=live.get(token);
  if(!voice)return;
  const {n}=voice;live.delete(token);inputOff('sampler:'+token);
  const count=(activeKeys.get(n)||1)-1;activeKeys.set(n,count);
  if(!count)notes.get(n)?.classList.remove('down');
 }
 function releaseAll(){for(const token of live.keys())releaseNote(token);}
 function stopAll(){
  releaseAll();for(const voice of voices)voice.stop(engine.ctx.currentTime);
 }
 function buildKeys(){
  releaseAll();notes.clear();keys.replaceChildren();octave.textContent=noteName(base)+' to '+noteName(Math.min(base+24,limits.MIDI_MAX));
  let white=0;
  for(let i=0;i<=24;i++){
   const n=base+i,black=[1,3,6,8,10].includes(n%12);
   const name=noteName(n);
   const key=btn(keyCodes[i]?.slice(-1)||((n%12===0)?name:''),'Play '+name,null,black?'black':'');
   if(black)key.style.left=(white/15*100)+'%';else white++;
   if(n>limits.MIDI_MAX){key.disabled=true;key.title='Above the MIDI note range';key.textContent='';keys.append(key);continue;}
   if(c.zones.length?c.zones.some(z=>z.root===n):n===c.root)key.classList.add('rootKey');
   key.onpointerdown=e=>{
    if(e.button!==0)return;
    e.preventDefault();key.setPointerCapture(e.pointerId);playNote(e.pointerId,n);
   };
   key.onlostpointercapture=key.onpointerup=key.onpointercancel=e=>releaseNote(e.pointerId);
   key.onkeydown=e=>{if(e.key==='Enter'&&!e.repeat){e.preventDefault();playNote('enter',n);}};
   key.onkeyup=e=>{if(e.key==='Enter')releaseNote('enter');};
   key.onblur=()=>releaseNote('enter');
   notes.set(n,key);keys.append(key);
  }
 }
 function shift(direction){base=clamp(base+direction*12,0,108);buildKeys();}
 octave.dataset.wheel='';octave.title='Scroll to change the audition octave';
 octave.wheelSpec={label:'Audition octave',min:0,max:9,step:1,get:()=>base/12,
  format:v=>noteName(v*12),update:v=>shift(v-base/12)};
 editable(octave,{song:false,label:'audition octave',range:noteName(0)+' to '+noteName(108),text:()=>noteName(base),render:()=>buildKeys(),
  enter:typed=>{const match=typed.trim().match(/^c?(-?\d+)$/i);if(match)shift(Number(match[1])+1-base/12);return !!match;}});
 kbInfo.append(btn('−','Lower octave (Z)',()=>shift(-1)),octave,btn('+','Raise octave (X)',()=>shift(1)),
  el('span','grow','A to K play notes. Z and X change octave.'),el('span','','Orange is the root'));
 function keyDown(e){
  if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,select,textarea'))return;
  const i=keyCodes.indexOf(e.code);
  if(i>=0||['KeyZ','KeyX','Space'].includes(e.code)){
   e.preventDefault();if(e.repeat)return;
   if(i>=0)playNote(e.code,base+i);
   else if(e.code==='Space'){if(engine.playing)engine.halt(true);else startAudio(true);}
   else shift(e.code==='KeyZ'?-1:1);
  }
 }
 function keyUp(e){releaseNote(e.code);}
 window.addEventListener('keydown',keyDown);window.addEventListener('keyup',keyUp);window.addEventListener('blur',releaseAll);
 let animation;
 function cursor(){
  const w=motion.clientWidth,h=motion.clientHeight,ctx=canvas2d(motion,w,h);
  const time=engine.ctx.currentTime;
  for(const v of engine.voices){
   if(v.channel!==c||v.cancelled||time<v.start||v.end<=time||v.chokedAt<=time)continue;
   ctx.fillStyle=colors.text;ctx.fillRect(waveX(v.cursor(time),w),0,1.5,h);
  }
  animation=requestAnimationFrame(cursor);
 }
 canvas.repaint=draw;const observer=new ResizeObserver(draw);observer.observe(canvas);
 $('dialogFoot').append(status,btn('Play root','Play at the root note for the configured length',()=>{
  const hit=engine.hit(c,1,c.root-60);
  if(hit){voices.add(hit);hit.src.addEventListener('ended',()=>voices.delete(hit),{once:true});}
  else status.textContent='Channel muted or excluded by solo';
 },'','play'),btn('','Stop sampler auditions',stopAll,'icon','stop'));
 // Zones that nobody applied yet belong to it. One that cannot be keeps the window open and says why.
 $('dialogFoot').append(btn('Done','Done',async()=>{if(zones.changed()&&await zones.save()!==true)return;dialog.close();},'primary'));
 dialog.addEventListener('close',()=>{
  stopAll();observer.disconnect();cancelAnimationFrame(animation);
  window.removeEventListener('keydown',keyDown);window.removeEventListener('keyup',keyUp);window.removeEventListener('blur',releaseAll);
  dialog.classList.remove('sampling');renderRack();
  if(byId(c.id)===c&&c.sampleId===item.id&&zones.changed())toast('The zones you changed were not applied. Done applies them.');
 },{once:true});
 const zones=zoneTable(box,c,stopAll);
 dialog.editor={channel:c,refresh(){
  if(c.sampleId!==item.id){dialog.close();return;}
  zones.refresh();
  nameWindow($('dialogTitle'),'Sampler',c.name);tabColor(body,c.color);route.value=c.route;
  for(const select of modes.querySelectorAll('select'))select.value=c[select.dataset.key];
  length.value=c.gateSteps;filterType.value=c.filter;
  updateModes();buildKeys();
 }};
 instrumentPresetTools(box,c);
 buildKeys();updateModes();cursor();
 if(colorFocus)color.focus();else $('closeDialog').focus();
}

export {sampleEditor};
