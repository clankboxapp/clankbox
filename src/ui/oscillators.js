import {colors} from '../theme.js';
import {tripleMix} from '../core/oscillators.js';
import {instrumentFor} from '../core/registry.js';
import {channelTarget,targetInfo} from '../core/automation.js';
import {Project,byId} from '../core/project.js';
import {cycleName,cycleSamples,factoryCycles,makeCycle} from '../core/cycles.js';
import {library} from '../storage/library.js';
import {safe,showPicker} from './browser.js';
import {clamp} from '../core/math.js';
import {engine} from '../engine/audio-engine.js';
import {$,el,btn,icon,pct,options,canvas2d,tabColor,tint,toggle} from './dom.js';
import {actionButton,drag,fieldControl,formatTimeParam,modal,tip} from './controls.js';
import {envelopeView} from './envelope.js';
import {instrumentPresetTools} from './presets.js';
import {panText,renderRack} from './rack.js';
import {releaseInputs} from './live.js';
import {openRoll} from './piano-roll.js';
import {commitEdit} from './history.js';
import {frameWindow,nameWindow} from './window.js';

function response(canvas,c,controls){
 const filter=engine.ctx.createBiquadFilter();
 const bins=Float32Array.from({length:120},(_,i)=>20*1000**(i/119));
 const mag=new Float32Array(bins.length),phase=new Float32Array(bins.length);
 canvas.title='Drag horizontally for Cutoff and vertically for Resonance.';
 function paint(){
  const w=canvas.clientWidth,h=canvas.clientHeight,g=canvas2d(canvas);
  filter.frequency.value=Math.min(c.cutoff,engine.ctx.sampleRate*.47);filter.Q.value=c.q;
  filter.getFrequencyResponse(bins,mag,phase);
  g.lineWidth=1;g.strokeStyle=colors.soft;g.beginPath();g.moveTo(0,h*.5);g.lineTo(w,h*.5);g.stroke();
  g.strokeStyle=c.color;g.lineWidth=1.8;g.beginPath();
  for(let i=0;i<mag.length;i++)g.lineTo(w*i/119,h*(.5-20*Math.log10(Math.max(mag[i],.001))/48));
  g.stroke();
 }
 canvas.onpointerdown=e=>{
  if(e.button!==0)return;
  const r=canvas.getBoundingClientRect();
  function set(ev){
   controls.cutoff.wheelSpec.update(20*1000**clamp((ev.clientX-r.left)/r.width,0,1));
   controls.q.wheelSpec.update(.1+21.9*clamp((r.bottom-ev.clientY)/r.height,0,1));
   $('dialog').append($('tip'));tip(ev,c.cutoff+' Hz · '+c.q+' dB');
  }
  set(e);drag(e,set,undefined,'Shape Triple Osc filter');
 };
 canvas.repaint=paint;const observer=new ResizeObserver(paint);observer.observe(canvas);
 $('dialog').addEventListener('close',()=>{observer.disconnect();filter.disconnect();},{once:true});
 return paint;
}
// The three rows of Triple Osc, by colour.
const rowColor=i=>[colors.main,colors.on,colors.wave][i-1];
// One cycle of a sound, chosen from the built-in shapes or loaded and kept in
// the song. Shown under Shape while it reads Custom.
function cyclePicker(c,key,help){
 const cell=el('div','control cycleCell'),input=el('select'),canvas=el('canvas'),id=key.slice(0,2);
 input.title=help;input.setAttribute('aria-label','Custom shape');cell.append(el('span','caps','Custom shape'),input,canvas);
 function apply(cycle){
  engine.change(()=>c[key]=cycle);
  $('dialog').editor?.refresh();commitEdit('Load custom shape');engine.hit(c);
 }
 canvas.repaint=()=>cell.refresh();
 cell.refresh=()=>{
  cell.hidden=c[id+'Shape']!=='Custom';
  if(cell.hidden)return;
  const cycle=c[key]||'',list=factoryCycles(),at=list.indexOf(cycle);
  options(input,[...(at<0&&cycle?[['loaded','♪ '+cycleName(cycle)]]:[]),...list.map((item,i)=>[i,cycleName(item)]),['load','Load a sound…']],
   at<0?cycle?'loaded':0:at);
  const w=canvas.clientWidth,h=canvas.clientHeight,g=canvas2d(canvas),data=cycle?cycleSamples(cycle):null;
  if(!data)return;
  g.strokeStyle=rowColor(id[1]);g.lineWidth=1.5;g.beginPath();
  for(let x=0;x<=w;x++)g.lineTo(x,h/2-data[Math.floor(x/w*(data.length-1))]*(h/2-2));
  g.stroke();
 };
 input.onchange=()=>{
  input.blur();
  if(input.value!=='load'){if(input.value!=='loaded')apply(factoryCycles()[Number(input.value)]);return;}
  const dialog=$('dialog');dialog.classList.remove('patch','oscEditor');
  showPicker(safe(async([item])=>{
   const buffer=await library.load(item.id);
   const cycle=makeCycle(item.name.replace(/\.[a-z0-9]{2,4}$/i,''),Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i)));
   if(byId(c.id)!==c)throw new Error('That channel was removed.');
   apply(cycle);
  }));
  // Come back to this instrument whether a sound was chosen or not.
  dialog.addEventListener('close',()=>{if(byId(c.id)===c)oscillatorEditor(c);},{once:true});
 };
 return cell;
}
// Seven waveform buttons that work like one control: a single tab stop, arrow
// keys to move and one undo step per choice.
const glyphs={Sine:'M1 12C6 1.7 9 1.7 13.7 12S22 22.3 26.3 12 34 1.7 39 12',Triangle:'M1 12 7 4.3 20 19.7 33 4.3 39 12',Square:'M1 4.3H13.3V19.7H26.7V4.3H39',Saw:'M1 19.7 26.7 4.3V19.7L39 12',
 'Rounded saw':'M1 19.7C5 14 9 12 13.3 12S23 10 26.7 4.3V19.7C30 14 35 12 39 12',Noise:'M1 18 3 9 6 7.5 8 4.5 10 12 13 14 15 6.5 18 9 20 17 22 6 25 8 27 5 29 13 32 10 34 17 37 8 39 11',
 Custom:'M1 11C2 5 4 5 5 7S8 8 9 11 12 8 14 13 18 13 20 16 22 20 24 18 27 11 29 13 33 6 35 8 37 11 39 9'};
const glyph=path=>'<svg aria-hidden="true" viewBox="0 0 40 24" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
export const shapeIcon=name=>glyph(glyphs[name]??glyphs.Sine);
function shapeButtons(p,number,get,choose){
 const group=el('div','shapeButtons');
 group.setAttribute('role','radiogroup');group.setAttribute('aria-label','Shape of oscillator '+number);group.title=p.help;
 for(const name of p.options){
  const b=btn('',name,()=>{if(get()!==name)choose(name);});
  b.innerHTML=glyph(glyphs[name]);b.setAttribute('role','radio');group.append(b);
 }
 group.onkeydown=e=>{
  const step={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key];
  if(!step||e.ctrlKey||e.metaKey||e.altKey)return;
  e.preventDefault();e.stopPropagation();
  const n=p.options.length,next=(p.options.indexOf(get())+step+n)%n;
  choose(p.options[next]);group.children[next].focus();
 };
 group.refresh=()=>{
  for(const [i,b] of [...group.children].entries()){
   const on=p.options[i]===get();b.setAttribute('aria-checked',String(on));b.tabIndex=on?0:-1;
  }
 };
 return group;
}
function invertButton(p,number,get,choose){
 const b=btn('Invert','Invert oscillator '+number+' • '+p.help,()=>choose(get()==='On'?'Off':'On'),'invertButton');
 b.setAttribute('aria-label','Invert oscillator '+number);
 b.refresh=()=>toggle(b,get()==='On');return b;
}
// The controls of one window. changed() runs after every edit.
function controlMaker(c,def,box,controls,changed){
 return function control(parent,key,kind='knob'){
  const p=def.params[key],cell=el('div','control');
  cell.dataset.param=key;parent.append(cell);
  const set=value=>{
   engine.change(()=>{
    c[key]=value;
    const cycle=key.slice(0,2)+'Cycle';
    if(value==='Custom'&&!c[cycle])c[cycle]=factoryCycles()[0];
   });
   const picker=box.querySelector('.presetTools select');if(picker)picker.value='';
   controls[key.slice(0,2)+'Cycle']?.refresh();
   changed(key);
  };
  if(p.cycle){
   const picker=cyclePicker(c,key,p.help);cell.replaceWith(picker);controls[key]=picker;return;
  }
  const make=/^o\dShape$/.test(key)?shapeButtons:/^o\dInvert$/.test(key)?invertButton:null;
  if(make){
   const input=make(p,key[1],()=>c[key],value=>{set(value);commitEdit('Change '+p.label);input.refresh();});
   cell.append(el('span','caps',p.label),input);controls[key]=input;
   return;
  }
  if(key==='am'){
   const b=btn('',p.label+' • '+p.help,()=>{set(c.am==='On'?'Off':'On');commitEdit('Change '+p.label);b.refresh();},'amButton');
   b.refresh=()=>{toggle(b,c.am==='On');b.textContent=p.label+': '+c.am;};
   cell.append(el('span','caps',p.label),b);controls[key]=b;return;
  }
  if(p.options){
   const input=el('select');
   input.title=p.help;input.setAttribute('aria-label',p.label);
   input.refresh=()=>options(input,p.options.map(v=>[v,v]),c[key]);
   input.onchange=()=>{set(input.value);commitEdit('Change '+p.label);input.blur();};
   cell.append(el('span','caps',p.label),input);controls[key]=input;
   return;
  }
  const target=channelTarget(c,key);
  const format=p.unit==='%'?p.step<.01?v=>Number((v*100).toFixed(1))+'%':pct:p.unit==='pan'?panText:p.unit==='s'?formatTimeParam:
   v=>((v>0&&/^(st|ct|°)$/.test(p.unit)?'+':'')+Number(v.toFixed(3))+(/[°×]/.test(p.unit)?'':' ')+p.unit).trim();
  controls[key]=fieldControl(cell,{...p,kind,format,get:()=>c[key],set,reset:p.default,
   action:'Adjust '+def.label+' '+p.label,target:targetInfo(target,Project)?target:null});
  // Centred sliders show a mark at zero and fill from there.
  if(kind==='slider')controls[key].classList.add('bipolar');
 };
}
function row(panel,control,label,keys,cls=''){
 const section=el('section','box '+cls),line=el('div','dials');
 section.setAttribute('aria-label',label);section.append(el('h3','',label),line);panel.append(section);
 for(const key of keys)control(line,key);
 return section;
}
// One oscillator: number, shapes, Invert, its two sliders and its knobs. The
// stylesheet places them, so the order for the keyboard stays the one from before.
function sourceRow(panel,control,i){
 const section=el('section','oscSource'),sliders=el('div','oscSliders'),knobs=el('div','dials');
 section.setAttribute('aria-label','Oscillator '+i);tint(section,()=>rowColor(i));tabColor(section,()=>rowColor(i));
 section.append(el('h3','',String(i)),el('i','oscLine'));panel.append(section);
 for(const name of ['Shape','Cycle','Invert'])control(section,'o'+i+name);
 section.append(sliders,knobs);
 for(const name of ['Phase','Detune'])control(sliders,'o'+i+name,'slider');
 for(const name of ['Coarse','Fine','Pan',...(i>1?['Level']:[])])control(knobs,'o'+i+name);
}
// Two cycles of each row in its colour. Dashes show the right side where a
// Phase offset moves it. Only a picture: it follows the controls.
const waves={Sine:t=>Math.sin(2*Math.PI*t),Triangle:t=>1-4*Math.abs((t+.25)%1-.5),Square:t=>t<.5?1:-1,Saw:t=>2*t-1,'Rounded saw':t=>Math.sign(2*t-1)*Math.abs(2*t-1)**2.5};
const hiss=Array.from({length:97},(_,i)=>2*((Math.sin(i*12.9898)*43758.5453%1+1)%1)-1);
function waveScreen(c){
 const canvas=el('canvas','waveScreen');canvas.title='The three oscillators, each in its colour. Dashes show the right side of a Phase offset.';
 canvas.refresh=canvas.repaint=()=>{
  const w=canvas.clientWidth,h=canvas.clientHeight,g=canvas2d(canvas),shares=tripleMix(c);
  for(let i=2;i>=0;i--){
   const id='o'+(i+1),shape=c[id+'Shape'],data=shape==='Custom'&&c[id+'Cycle']?cycleSamples(c[id+'Cycle']):null,sign=c[id+'Invert']==='On'?-1:1,turn=c[id+'Phase']/360;
   const at=t=>{t-=Math.floor(t);return sign*(shape==='Noise'?hiss[Math.floor(t*97)]:data?data[Math.floor(t*(data.length-1))]:(waves[shape]??waves.Sine)(t));};
   g.strokeStyle=rowColor(i+1);g.globalAlpha=shares[i]>0?1:.4;
   for(const [offset,width,dash] of [[Math.max(0,turn),1.5,[5,5]],[Math.max(0,-turn),4,[]]]){
    if(dash.length&&!turn)continue;
    g.lineWidth=width;g.setLineDash(dash);g.beginPath();
    for(let x=0;x<=w;x++)g.lineTo(x,h/2-at(x/w*2+offset)*(h/2-16));
    g.stroke();
   }
  }
  g.setLineDash([]);g.globalAlpha=1;
 };
 return canvas;
}
// Whole percents that add up to 100. The largest remainders are rounded up.
function hundred(shares){
 const whole=shares.map(v=>Math.floor(v*100+1e-9)),rest=i=>shares[i]*100-whole[i];
 const missing=shares.some(v=>v>0)?100-whole.reduce((a,b)=>a+b):0;
 for(const i of shares.map((v,i)=>i).sort((a,b)=>rest(b)-rest(a)).slice(0,missing))whole[i]++;
 return whole;
}
// How much of the sound each row makes. Row 1 gets what rows 2 and 3 leave.
function mixBar(c){
 const wrap=el('div','mixBar'),bar=el('div','mixShares'),parts=[1,2,3].map(i=>{const part=el('span');tint(part,()=>rowColor(i));bar.append(part);return part;});
 bar.setAttribute('role','img');wrap.append(el('strong','','Mix'),bar);
 wrap.refresh=()=>{
  const list=tripleMix(c),am=c.am==='On',sum=am?list[0]+list[1]:list[0]+list[1]+list[2],said=[];
  const shares=list.map((v,i)=>am&&i===2||!sum?0:v/sum),whole=hundred(shares);
  parts.forEach((part,i)=>{
   const share=shares[i],text=(i+1)+': '+whole[i]+'%';
   part.style.flexGrow=share;part.hidden=share<.005;part.textContent=share>=.08?text:'';said.push(text);
  });
  wrap.title='Mix • Gets what 2 and 3 leave: oscillator 1. '+said.join(', ')+(am?'. Oscillator 3 is not heard while it pulses the others.':'')+' • Set it with Mix level';
  bar.setAttribute('aria-label','Mix of the oscillators. '+said.join(', '));
 };
 return wrap;
}
// Both windows share the dialog. The first one opened owns its close.
function openWindow(c,title,kind='oscEditor',size=c.type){
 const dialog=$('dialog'),fresh=!dialog.open||!dialog.classList.contains(kind),box=modal(title);
 dialog.classList.add('patch',kind);frameWindow(dialog,size);nameWindow($('dialogTitle'),title,c.name);
 if(fresh)dialog.addEventListener('close',()=>{
  releaseInputs(s=>s.source==='patch'||s.source==='computer');
  dialog.classList.remove('patch',kind);renderRack();
 },{once:true});
 return box;
}
function windowFoot(c,other,follows='Changes apply to new notes.'){
 const dialog=$('dialog');
 $('dialogFoot').append(el('span','grow patchInfo','A to K play notes. Z and X change octave. '+follows),
  ...(other?[other]:[]),btn('Piano Roll','Draw notes for this instrument',()=>{dialog.close();openRoll(c);},'','piano'));
 actionButton('Done',()=>{});
 $('closeDialog').focus();
}
function oscillatorEditor(c,colorFocus=false){
 const def=instrumentFor(c),title=def.label;
 if(colorFocus){
  const box=modal(title),color=el('input');color.type='color';color.value=c.color;color.title='Channel color';
  box.append(color);actionButton('Apply color',()=>{c.color=color.value;commitEdit('Recolor channel');renderRack();});
  color.focus();return;
 }
 const box=openWindow(c,title),dialog=$('dialog');
 const panel=el('div','windowBody oscPanel'),controls={},pictures=[],paint=()=>{for(const picture of pictures)picture.refresh();};
 tint(panel,c.color,'accent');panel.dataset.instrument=def.id;
 box.append(panel);
 const control=controlMaker(c,def,box,controls,paint);
 if(def.id==='tripleOsc'){
  const rows=el('div','oscRows'),bottom=el('section','oscGlobal');bottom.setAttribute('aria-label','Global');
  pictures.push(waveScreen(c),mixBar(c));panel.append(pictures[0],rows,bottom);bottom.append(pictures[1]);
  for(let i=1;i<=3;i++)sourceRow(rows,control,i);
  for(const key of ['am','randomize'])control(bottom,key);
 }else{
  // Main colour for what is heard, wave colour for what shapes it.
  const tone=row(panel,control,'Tone',['wave','coarse','rate','vibrato'],'duoTone'),loud=row(panel,control,'Loudness',['attack','decay','release'],'duoLoud');
  const mod=row(panel,control,'Modulator',['modCoarse','modFine','sensitivity','pass','init','time','sustain','modRelease'],'duoMod');
  for(const part of [tone,loud])tabColor(part,()=>colors.main);tabColor(mod,colors.wave);const arrow=el('span','duoArrow');arrow.innerHTML=icon('arrow');panel.append(arrow);
 }
 instrumentPresetTools(box,c);
 if(def.id==='tripleOsc')box.querySelector('.presetTools').append(btn('Channel settings','Open the envelope, filter, pitch and note settings of this channel',()=>channelSettings(c),'channelSettingsButton'));
 dialog.editor={channel:c,refresh(){
  for(const input of Object.values(controls))input.refresh();
  paint();box.querySelector('.presetTools').refresh();
 }};
 dialog.editor.refresh();
 windowFoot(c);
}
// Envelope, filter, pitch and notes, which the plugin window leaves to the
// channel. Each envelope group has a switch. Off dims its controls.
function channelSettings(c){
 const def=instrumentFor(c),box=openWindow(c,'Channel settings','oscEditor','settings'),dialog=$('dialog');
 const panel=el('div','windowBody channelPanel'),controls={},envelopes=[],groups=[];
 tint(panel,c.color,'accent');tabColor(panel,c.color);panel.dataset.instrument=def.id;
 box.append(panel);
 let paint=()=>{};
 const dim=()=>{for(const [section,key] of groups)section.classList.toggle('groupOff',c[key]!=='On');why.hidden=c.envelopeOn==='On';};
 const control=controlMaker(c,def,box,controls,key=>{
  if(key==='cutoff'||key==='q')paint();
  for(const view of envelopes)view.refresh();
  dim();
 });
 const views=el('div','envelopeViews');panel.append(views);
 const envelope=(title,prefix,keys,group)=>{
  const names=['attack','decay','sustain','release',...(prefix?[]:['hold'])];
  const pick=from=>Object.fromEntries(names.map(name=>[name,from[prefix?prefix+name[0].toUpperCase()+name.slice(1):name]]));
  const view=envelopeView(title,c.color,()=>pick(c),()=>pick(controls));
  const knobs=el('div','dials');view.append(knobs);views.append(view);envelopes.push(view);
  for(const key of keys)control(knobs,key);
  groups.push([view,group]);
  return view;
 };
 const adsr=prefix=>['Amount','Attack','Decay','Sustain','Release'].map(name=>prefix+name);
 envelope('Volume envelope','',['envelopeOn','attack','hold','decay','sustain','release'],'envelopeOn');
 const why=el('small','groupNote','Works only while the Volume envelope is on.');
 envelope('Pitch envelope','pitch',adsr('pitch'),'envelopeOn').querySelector('h3').append(why);
 const filter=el('section','box envelopeView filterView'),canvas=el('canvas'),knobs=el('div','dials');
 filter.setAttribute('aria-label','Filter');filter.append(el('h3','','Filter'),canvas,knobs);views.append(filter);
 for(const key of ['filterOn','cutoff','q'])control(knobs,key);
 paint=response(canvas,c,controls);groups.push([filter,'filterOn']);
 envelope('Cutoff envelope','cut',adsr('cut'),'filterOn');
 const fit=()=>frameWindow(dialog,'settings');
 row(panel,control,'Notes',['mono','slide'],'oscNotes');
 dialog.editor={channel:c,refresh(){
  for(const input of Object.values(controls))input.refresh();
  paint();for(const view of envelopes)view.refresh();dim();
 }};
 dialog.editor.refresh();fit();
 windowFoot(c,btn(def.label,'Open the '+def.label+' window',()=>oscillatorEditor(c)));
}
export {channelSettings,openWindow,oscillatorEditor,windowFoot};
