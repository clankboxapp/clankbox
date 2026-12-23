import * as limits from '../core/limits.js';
import {library} from '../storage/library.js';
import {engine} from '../engine/audio-engine.js';
import {commitEdit} from './history.js';
import {byId} from '../core/project.js';
import {buildKeyboard,releaseInputs} from './live.js';
import {$,btn,canvas2d,el,options,pct,semis,tabColor,tint,toggle} from './dom.js';
import {frameWindow,nameWindow} from './window.js';
import {shapeIcon} from './oscillators.js';
import {renderRack,routeChannel,routes} from './rack.js';
import {friendly,safe} from './browser.js';
import {actionButton,fieldControl,formatTimeParam,modal} from './controls.js';
import {openRoll} from './piano-roll.js';
import {channelTarget} from '../core/automation.js';
import {channelKnob} from './instrument.js';
import {presetNav,presetsReady,storePreset,synthBank,userPatches} from './presets.js';
import {oscillatorShapes} from '../core/registry.js';

function synthEditor(c,colorFocus=false){
 const dialog=$('dialog'),box=modal('Advanced Synth'),body=el('div','windowBody synthBody');
 dialog.classList.add('patch');frameWindow(dialog,'synth');nameWindow($('dialogTitle'),'Advanced Synth');
 const own=el('strong','ownName'),recolor=()=>{own.textContent=c.name;tint(body,c.color,'accent');tabColor(body,c.color);};recolor();
 const bar=el('div'),grid=el('div'),keys=el('div');bar.id='patchBar';grid.id='patchGrid';keys.id='patchKeys';
 const color=el('input');color.type='color';color.value=c.color;color.title='Channel color';
 color.oninput=()=>{c.color=color.value;recolor();renderRack();};
 color.onchange=()=>commitEdit('Recolor channel');
 const route=el('select');route.title='Mixer output';options(route,routes(),c.route);
 route.onchange=()=>routeChannel(c,Number(route.value));
 const picker=el('select'),name=el('input'),status=el('span','patchStatus');status.setAttribute('role','status');
 picker.title='Load a factory or saved synth patch';name.type='text';name.placeholder='Name';name.title='Name for a new preset';name.maxLength=limits.PRESET_NAME;
 function fillPresets(){
  const list=[...Object.keys(synthBank).map(n=>[n,n]),...[...userPatches.keys()].map(n=>['custom:'+n,'★ '+n])];
  options(picker,[['','Edited patch'],...list],c.preset);
 }
 function dirty(){c.preset='';picker.value='';}
 function update(fn){engine.change(fn);dirty();}
 const save=btn('Save preset','Store a new patch in this browser',safe(async()=>{
  const label=name.value.trim();
  if(!label){status.textContent='Enter a preset name first.';name.focus();return;}
  if(!library.db){status.textContent='Storage unavailable';return;}
  if(userPatches.has(label)){status.textContent='Choose a new name.';name.focus();return;}
  const patch=structuredClone(c.synth);
  save.disabled=true;
  try{
   await storePreset('synth',label,patch);
   if(byId(c.id)!==c)return;
   if(JSON.stringify(patch)===JSON.stringify(c.synth))c.preset='custom:'+label;
   fillPresets();status.textContent='Saved';name.value='';commitEdit('Assign saved preset');
  }catch(error){status.textContent=friendly(error);}
  finally{save.disabled=false;}
 }));
 bar.append(color,own,...presetNav(picker),name,save,route);body.append(grid,keys);box.append(bar,body);
 picker.onchange=()=>{
  const id=picker.value;
  if(!id)return;
  const patch=id.startsWith('custom:')?userPatches.get(id.slice(7)):synthBank[id];
  if(!patch)return;
  const previous=c.preset.startsWith('custom:')?c.preset.slice(7):c.preset;
  engine.change(()=>{
   if(c.name===previous)c.name=id.startsWith('custom:')?id.slice(7):id;
   c.preset=id;c.synth=structuredClone(patch);
  });
  recolor();
  status.textContent='';picker.blur();paintPatch();renderRack();commitEdit('Load synth preset');engine.hit(c);
 };
 function paintPatch(){
  const p=c.synth;
  const left=el('div','patchColumn'),right=el('div','patchColumn');
  grid.replaceChildren(left,right);
  function group(column,title){
   const section=el('section','box patchBox');section.setAttribute('aria-label',title);
   section.append(el('h3','',title));column.append(section);return section;
  }
  function row(container){
   const line=el('div','patchRow');container.append(line);return line;
  }
  function choice(parent,obj,key,values,label){
   const input=el('select');input.title=label;
   options(input,values.map(v=>[v,v==='sawtooth'?'Saw':v.charAt(0).toUpperCase()+v.slice(1)]),obj[key]);
   input.onchange=()=>{update(()=>obj[key]=input.value);input.blur();commitEdit('Change '+label);};
   parent.append(input);return input;
  }
  const ms=formatTimeParam;
  function dial(parent,obj,key,label,min,max,step,reset,format=pct,refresh=()=>{},scale='linear'){
   const wrap=el('div','control');parent.append(wrap);
   const config=key==='volume'||key==='pan'?channelKnob(c,key):{
    label,min,max,step,reset,format,scale,target:obj===p&&['cutoff','q'].includes(key)?channelTarget(c,key):null,
    get:()=>obj[key],set:v=>{update(()=>obj[key]=v);refresh();}
   };
   fieldControl(wrap,config);
  }
  const oscs=group(left,'Oscillators');oscs.classList.add('patchOscs');
  p.oscillators.forEach((o,i)=>{
   const line=row(oscs),waveform=el('div','oscName');line.append(waveform);
   line.classList.add('patchOsc');waveform.append(el('strong','',String(i+1)),el('span','caps','Shape'));
   const pick=choice(waveform,o,'wave',oscillatorShapes,'Oscillator '+(i+1)+' shape'),icon=el('span','shapeIcon');
   const draw=()=>icon.innerHTML=shapeIcon(o.wave==='sawtooth'?'Saw':o.wave[0].toUpperCase()+o.wave.slice(1));
   pick.addEventListener('change',draw);draw();waveform.append(icon);
   dial(line,o,'octave','Octave',-3,3,1,0,String);
   dial(line,o,'semi','Semi',-12,12,1,0,String);
   dial(line,o,'fine','Fine',-100,100,1,0,v=>v+' ct');
   dial(line,o,'level','Level',0,1,.01,i?0:1);
  });
  const mix=row(group(left,'Voicing'));
  dial(mix,p,'unison','Unison',1,limits.UNISON,1,1,String);
  dial(mix,p,'spread','Spread',0,60,1,14,v=>v+' ct');
  dial(mix,p,'sub','Sub',0,1,.01,0);
  dial(mix,p,'noise','Noise',0,1,.01,0);
  dial(mix,p,'glide','Glide',0,1,.001,0,ms,undefined,'log');
  const out=row(group(left,'Output'));
  const mode=btn('','Toggle monophonic or polyphonic playback',()=>{
   update(()=>p.mono=!p.mono);mode.textContent=p.mono?'Mono':'Poly';toggle(mode,p.mono);commitEdit('Change synth voicing');
  });
  mode.textContent=p.mono?'Mono':'Poly';toggle(mode,p.mono);out.append(mode);
  dial(out,p,'poly','Voices',limits.POLY_MIN,limits.POLY_MAX,1,12,String);
  dial(out,c,'volume');dial(out,c,'pan');
  const filter=row(group(right,'Filter'));
  choice(filter,p,'type',['lowpass','highpass','bandpass'],'Filter response');
  dial(filter,p,'cutoff','Cutoff',20,20000,1,2000,v=>v+' Hz',undefined,'log');
  dial(filter,p,'q','Resonance',.1,22,.1,1,v=>v.toFixed(1));
  dial(filter,p,'amount','Envelope',-48,60,1,0,semis);
  function envelope(env,title){
   const line=row(group(right,title)),canvas=el('canvas');
   canvas.title=title+' ADSR';line.append(canvas);
   function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w)return;
    const g=canvas2d(canvas,w,h),scale=(w-8)/(env.attack+env.decay+.5+env.release);
    const low=h-5,y=low-(h-10)*env.sustain,x=4+env.attack*scale;
    g.beginPath();g.moveTo(4,low);g.lineTo(x,5);g.lineTo(x+env.decay*scale,y);
    g.lineTo(w-4-env.release*scale,y);g.lineTo(w-4,low);
    g.strokeStyle=c.color;g.lineWidth=2.5;g.stroke();g.globalAlpha=.15;g.fillStyle=c.color;g.fill();g.globalAlpha=1;
   }
   dial(line,env,'attack','Attack',.001,4,.001,.01,ms,draw,'log');
   dial(line,env,'decay','Decay',.001,4,.001,.2,ms,draw,'log');
   dial(line,env,'sustain','Sustain',0,1,.01,.7,pct,draw);
   dial(line,env,'release','Release',.005,6,.001,.25,ms,draw,'log');
   draw();
  }
  envelope(p.amp,'Volume envelope');envelope(p.filter,'Filter envelope');
  const mod=group(right,'Modulation');
  p.lfos.forEach((lfo,i)=>{
   const line=row(mod);line.classList.add('patchLfo');
   line.append(el('strong','','LFO '+(i+1)));
   const group=el('div','lfoGroup');line.append(group);
   choice(group,lfo,'shape',oscillatorShapes,'LFO waveform');
   choice(group,lfo,'target',['pitch','filter','amp'],'LFO destination');
   dial(line,lfo,'rate','Rate',.05,24,.05,1,v=>v+' Hz',undefined,'log');
   dial(line,lfo,'depth','Depth',0,1,.01,0);
  });
 }
 dialog.editor={channel:c,refresh(){
  route.value=c.route;recolor();fillPresets();paintPatch();
 }};
 fillPresets();presetsReady.then(fillPresets);paintPatch();buildKeyboard(keys,2);
 $('dialogFoot').append(status,el('span','grow patchInfo','A to K play notes. Z and X change octave. Changes apply to new notes.'),
  btn('Piano Roll','Open the Piano Roll for this channel',()=>{dialog.close();openRoll(c);},'','piano'));
 actionButton('Done',()=>{});
 dialog.addEventListener('close',()=>{
  releaseInputs(s=>s.source==='patch'||s.source==='computer');
  dialog.classList.remove('patch');renderRack();
 },{once:true});
 if(colorFocus)color.focus();else $('closeDialog').focus();
}

export {synthEditor};
