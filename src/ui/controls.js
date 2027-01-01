import * as limits from '../core/limits.js';
import {clamp,parameterAxis} from '../core/math.js';
import {act} from '../core/journal.js';
import {commitEdit} from './history.js';
import {controlHelp} from './control-help.js';
import {parseEntry} from '../core/value-entry.js';
import {$,btn,el,pct,gainText,placeToast,toast,keyNames,copies} from './dom.js';
import {createAutomation} from './automation.js';
import {closePanel} from './export.js';
import {installTyping,saveKey,songDraft} from './typing.js';
import {syncDirty} from './projects.js';
import {installWindows,unframe} from './window.js';

let activeDrags=0;
function drag(ev,move,end=()=>{},action=''){
 const target=ev.currentTarget,id=ev.pointerId;
 target.setPointerCapture(id);activeDrags++;
 function track(e){if(e.pointerId===id)move(e);}
 function done(e){
  if(e.pointerId!==id)return;
  target.removeEventListener('pointermove',track);
  target.removeEventListener('lostpointercapture',done);
  target.removeEventListener('pointerup',done);
  target.removeEventListener('pointercancel',done);
  if(target.hasPointerCapture(id))target.releasePointerCapture(id);
  activeDrags--;$('tip').hidden=true;end(e);if(action)commitEdit(action);
 }
 target.addEventListener('pointermove',track);
 for(const event of ['lostpointercapture','pointerup','pointercancel'])target.addEventListener(event,done);
}
// A drag that moves the view of a canvas with its two scroll boxes. A press that stays in place is a click.
function moveView(e,across,down,click=()=>{}){
 const canvas=e.currentTarget,x=across.scrollLeft,y=down.scrollTop,was=canvas.style.cursor;let moved=false;
 drag(e,ev=>{
  const dx=ev.clientX-e.clientX,dy=ev.clientY-e.clientY;
  if(!moved&&Math.abs(dx)+Math.abs(dy)<4)return;
  moved=true;canvas.style.cursor='grabbing';across.scrollLeft=x-dx;down.scrollTop=y-dy;
 },ev=>{canvas.style.cursor=was;if(!moved&&ev.type==='pointerup')click();});
}
function tip(e,text){
 const box=$('tip');
 if(!$('dialog').open&&box.parentElement!==document.body)document.body.append(box);
 box.textContent=text;box.hidden=false;
 box.style.left=clamp(e.clientX+12,5,innerWidth-box.offsetWidth-6)+'px';
 box.style.top=Math.max(4,e.clientY-36)+'px';
}
// Delta units differ between wheel mice (pixels, lines or pages) and trackpads.
// Accumulate partial notches before rounding to the control's actual precision.
let wheelBurst=null,wheelWriting=false;
function wheelDelta(e){
 const delta=e.deltaY||(e.shiftKey?e.deltaX:0);
 return clamp(-delta/(e.deltaMode===1?3:e.deltaMode===2?1:100),-4,4);
}
function flushWheel(){
 if(!wheelBurst)return;
 const burst=wheelBurst;wheelBurst=null;
 clearTimeout(burst.timer);$('tip').hidden=true;
 if($('tip').parentNode!==document.body)document.body.append($('tip'));
 commitEdit(burst.action);
}
// Log controls share one normalized axis for the arc, pointer and wheel.
 // A one-step offset lets a time control with a real zero reach its Off value.
function formatTimeParam(v){return v>=1?Number(v.toPrecision(3))+' s':Number((v*1000).toPrecision(3))+' ms';}
function scrollParameter(e){
 const control=e.target.id==='bpmLabel'?$('tempo'):e.target.closest?.('[role=slider],input[type=number],[data-wheel]');
 if(!control||control.disabled||control.closest('[inert]'))return;
 const numeric=control.matches('input[type=number]');
 if(!numeric&&!control.wheelSpec)return;
 const spec=numeric?{
  label:control.getAttribute('aria-label')||control.title,
  min:Number(control.min),max:Number(control.max),step:Number(control.step)||1,
  get:()=>control.valueAsNumber,format:v=>String(v),
  update:v=>{control.value=String(v);control.dispatchEvent(new Event('change',{bubbles:true}));}
 }:typeof control.wheelSpec==='function'?control.wheelSpec(e):control.wheelSpec;
 if(!spec)return;
 const {min,max,step,label,get,format,update,identity=control}=spec;
 if(!(max>min)||!Number.isFinite(get()))return;
 e.preventDefault();e.stopPropagation();
 const delta=wheelDelta(e);
 if(!delta)return;
 const modifier=e.shiftKey?.2:copies(e)||e.altKey?5:1;
 if(wheelBurst?.identity!==identity){
  flushWheel();wheelBurst={identity,action:spec.action||'Adjust '+label,remainder:0};
 }
 const burst=wheelBurst;
 if(burst.modifier!==modifier||Math.sign(burst.remainder)!==Math.sign(delta))burst.remainder=0;
 burst.modifier=modifier;
 const axis=spec.axis||parameterAxis(min,max,step,spec.scale);
 if(spec.scale==='log'){
  const pos=burst.position??axis.unit(get());
  let distance=delta*.016*modifier;
  if(Number.isInteger(step)){
   // A full notch always reaches the next integer. Combine multiple notches
   // in value space at the bottom of the range to avoid exponential jumps.
   const value=axis.value(pos);
   const minimum=axis.unit(clamp(value+delta,min,max))-pos;
   if(Math.abs(minimum)>Math.abs(distance))distance=minimum;
  }
  burst.position=clamp(pos+distance,0,1);
  wheelWriting=true;
  try{update(axis.value(burst.position));}finally{wheelWriting=false;}
 }else{
 const jumps=Math.max(modifier>1?2:1,Math.round((max-min)*.016*modifier/step));
 burst.remainder+=jumps*delta;
 const units=Math.trunc(burst.remainder+Math.sign(delta)*1e-8);
 if(units){
  burst.remainder-=units;
  const value=clamp(Number((get()+units*step).toFixed(7)),min,max);
  if(value!==get()){
   wheelWriting=true;
   try{update(value);}finally{wheelWriting=false;}
  }
 }
 }
 if(control.closest('dialog'))$('dialog').append($('tip'));
 tip(e,label+'  '+format(get()));
 clearTimeout(burst.timer);burst.timer=setTimeout(flushWheel,360);
}
// Turn a shown value into a text box when it is clicked. Enter or a click
// elsewhere applies the text and Escape keeps the old value. enter() returns
// false for text it cannot read, and render() puts the value back on screen.
function editable(out,{label,range,text,enter,render,done=()=>{},song=true}){
 out.classList.add('typed');out.title='Click to type '+label+' • '+range;
 out.onclick=e=>{
  if(out.querySelector('input')||out.closest('[inert]'))return;
  e.stopPropagation();e.preventDefault();flushWheel();
  const input=el('input','valueEdit');let open=true;
  input.type='text';input.value=text();input.setAttribute('aria-label',label+' value');input.title=range;input.autocomplete='off';
  input.style.width=Math.max(6,input.value.length+2)+'ch';
  // Applying can redraw the panel, which removes the box and blurs it.
  function apply(force){
   if(!open)return;
   open=false;
   if(input.value!==text()&&!enter(input.value)&&!force){
    open=true;input.classList.add('invalid');toast('Enter a number from '+range);input.select();return;
   }
   input.remove();render();
   if(!force)done();
   syncDirty();
  }
  input.onkeydown=e=>{
   if(saveKey(e))return;
   e.stopPropagation();
   if(e.key==='Enter'){e.preventDefault();apply(false);}
   if(e.key==='Escape'){e.preventDefault();open=false;input.remove();render();done();syncDirty();}
  };
  input.onblur=()=>apply(true);
  for(const type of ['pointerdown','click','dblclick','contextmenu'])input.addEventListener(type,e=>e.stopPropagation());
  out.replaceChildren(input);input.focus({preventScroll:true});input.select();
  if(song)songDraft([input],()=>apply(false));
 };
}
// A level as a share of full level. Typed text may also be dB below full level.
const levelText=value=>Number((value*100).toFixed(1))+'%';
// `full` is the whole name where the label on the panel is short.
function parameter({label,full=label,help,min=0,max=1,step=.01,reset,get,set,format=pct,kind='knob',scale='linear',action='Adjust '+label,target,prepare}){
 const axis=parameterAxis(min,max,step,scale);
 const whole=scale==='log'&&Number.isInteger(step),gain=format===gainText,timed=format===formatTimeParam,level=format===levelText;
 if(whole){
  const display=format;
  format=value=>display(Math.round(value));
 }
 const control=el('div',kind==='vertical'?'slider vertical':kind);
 // Faders run past 0 dB. Each has its own mark there, as the meter beside it has another scale.
 if(kind==='vertical'&&max>1){const mark=el('i','zeroMark');mark.style.setProperty('--zero',axis.unit(1)*100+'%');control.append(mark);}
 const range=format(min)+' to '+format(max);
 // Read a typed value the way it is displayed. Returns false when it is not a number.
 function enter(typed,value){
  let text=typed.trim();
  if(text===format(value))return true;
  const suffix=String(format(max)).replace(/^[+−\-\d.\s]+/,'').toLowerCase();
  const unit=gain?'gain':level?'level':timed?'s':suffix==='% r'?'pan':suffix==='khz'?'hz':suffix;
  if(timed&&value<1&&/\d$/.test(text))text+=' ms';
  const parsed=parseEntry(text,unit,min,max);
  if(!parsed)return false;
  update(parsed.value);commitEdit(action);
  if(parsed.clamped)toast('Clamped to '+format(get()));
  return true;
 }
 let readout=null;
 Object.defineProperty(control,'readout',{get:()=>readout,set(out){
  readout=out;
  editable(out,{label,range,text:()=>format(get()),enter:typed=>enter(typed,get()),render,done:()=>control.focus({preventScroll:true})});
 }});
 function typeValue(){
  flushWheel();
  const box=el('dialog','valueBox'),input=el('input'),error=el('p'),value=get();
  input.value=format(value);input.setAttribute('aria-label',label);input.autocomplete='off';
  input.title=range;error.setAttribute('role','alert');
  function apply(){
   if(enter(input.value,value))box.close();
   else{error.textContent='Enter a number from '+range;input.select();}
  }
  box.append(el('h2','',label+' · '+format(value)),el('p','',range),input,error,
   btn('Apply','Apply value',apply),btn('Cancel','Keep current value',()=>box.close()));
  box.onkeydown=e=>{
   if(saveKey(e))return;
   e.stopPropagation();
   if(e.key==='Escape'||e.key==='Enter'){
    e.preventDefault();if(e.key==='Escape')box.close();else if(e.target===input)apply();else e.target.click();
   }
  };
  box.onclose=()=>{box.remove();control.focus({preventScroll:true});};
  document.body.append(box);box.showModal();input.select();songDraft([input],apply);
 }
 {
  if(target)control.dataset.automation=target.key;
  control.oncontextmenu=e=>{
   e.preventDefault();e.stopPropagation();
   const dialog=control.closest('dialog');
   if(dialog){
    dialog.append($('menu'));
    dialog.addEventListener('close',()=>{document.body.append($('menu'));$('menu').hidden=true;},{once:true});
   }
   popup(e,[...(target||prepare?[['Create automation clip',()=>{const t=prepare?prepare():target;if(t)createAutomation(t);}]]:[]),['Type value',typeValue]]);
  };
 }
 // A knob with its middle at zero, such as Pan, fills its ring from there to both sides.
 if(kind==='knob'&&min<0&&min===-max)control.style.setProperty('--from','0deg');
 control.setAttribute('role','slider');control.tabIndex=0;
 control.setAttribute('aria-label',full);control.setAttribute('aria-valuemin',min);control.setAttribute('aria-valuemax',max);
 control.setAttribute('aria-orientation',kind==='slider'?'horizontal':'vertical');
 function render(){
  const val=get(),n=clamp(axis.unit(val),0,1);
  control.style.setProperty('--v',n*100+'%');
  control.style.setProperty('--rot',(n*270-135)+'deg');
  control.setAttribute('aria-valuenow',whole?Math.round(val):val);
  control.setAttribute('aria-valuetext',format(val));
  control.title=full+' • '+format(val)+' • '+(help||controlHelp(label))+keyNames(' • Drag or scroll · Shift fine · Ctrl/Alt coarse scroll · Double-click resets · ')+(control.readout?'Click the number to type':'Press Enter to type')+(target?' · Right-click to automate':'');
  if(control.readout&&!control.readout.querySelector('input'))control.readout.textContent=format(val);
 }
 function update(val){
  const rounded=whole?Math.round(val):scale==='log'?Number(val.toPrecision(3)):Number((Math.round(val/step)*step).toFixed(5));
  const v=clamp(rounded,min,max);
  if(v!==get())set(v);
  render();
 }
 control.onpointerdown=e=>{
  if(e.button!==0)return;
  e.preventDefault();e.stopPropagation();
  let start=axis.unit(get()), x=e.clientX,y=e.clientY;
  const rect=control.getBoundingClientRect();
  function apply(ev){
   if(kind==='knob'||ev.shiftKey){
    const delta=kind==='slider'?ev.clientX-x:y-ev.clientY;
    start=clamp(start+delta/(ev.shiftKey?1000:150),0,1);
   }else{
    const ratio=kind==='slider'?(ev.clientX-rect.left)/rect.width:(rect.bottom-ev.clientY)/rect.height;
    start=clamp(ratio,0,1);
   }
   x=ev.clientX;y=ev.clientY;update(axis.value(start));
   if(control.closest('dialog'))$('dialog').append($('tip'));
   tip(ev,label+'  '+format(get()));
  }
  apply(e);drag(e,apply,undefined,action);
 };
 // A function gives a level of the song, which may lie between two steps.
 control.ondblclick=()=>{
  if(typeof reset!=='function')update(reset);else{const to=clamp(reset(),min,max);if(to!==get())set(to);render();}
  commitEdit('Reset '+label);
 };
 control.onkeydown=e=>{
  if(e.key==='Enter'){e.preventDefault();e.stopPropagation();typeValue();return;}
  const delta={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1}[e.key];
  if(delta||['Home','End'].includes(e.key)){
   e.preventDefault();e.stopPropagation();
   const move=scale==='log'?axis.value(clamp(axis.unit(get())+delta*.016*(e.shiftKey?.2:copies(e)||e.altKey?5:1),0,1)):
    get()+delta*step*(e.shiftKey?10:1);
   const next=whole&&Math.round(move)===Math.round(get())?Math.round(get())+delta:move;
   update(delta?next:e.key==='Home'?min:max);
   commitEdit(action);
  }
 };
 control.wheelSpec={label,min,max,step,get,format,update,action,scale,axis};
 control.refresh=render;render();return control;
}
function fieldControl(parent,config){
 const k=parameter(config),out=el('output'),title=el('span','caps',config.caption??config.label);
 k.readout=out;k.refresh();
 if(parent.classList.contains('barControl')){
  const label=el('div','stack');label.append(title,out);parent.append(k,label);
 }else parent.append(title,k,out);
 return k;
}
// The button that opened the menu closes it again. A press beside the menu hides it before the click arrives, so that press
// notes whose menu it was.
let openedBy=null,closedBy=null;
function popup(anchor,items){
 const m=$('menu'),again=anchor instanceof Element&&(closedBy===anchor||!m.hidden&&openedBy===anchor);closedBy=null;
 if(again){m.hidden=true;return;}
 openedBy=anchor instanceof Element?anchor:null;m.replaceChildren();
 for(const item of items){
  if(typeof item==='string'){m.append(el('div','caps',item));continue;}
  const [name,fn,cls='']=item;
  const b=btn(name,name,e=>{e.stopPropagation();m.hidden=true;fn();},cls);
  m.append(b);
 }
 m.hidden=false;
 const rect=anchor.getBoundingClientRect?.();
 const x=rect?rect.left:anchor.clientX,y=rect?rect.bottom+4:anchor.clientY;
 m.style.left=clamp(x,4,innerWidth-m.offsetWidth-6)+'px';
 m.style.top=clamp(y,4,innerHeight-m.offsetHeight-6)+'px';
}
// The browser tells of a closed window a moment later. When another one opens before
// that, the old one cleans up first, and its late event must not reach the new one:
// a Sampler lost its keys and its layout to the list of sounds that had just closed.
let shown=false,late=0;
export function installModal(){
 $('dialog').addEventListener('close',e=>{
  // A button often says what it did and closes the window right after.
  if(e.isTrusted&&!$('dialog').open)placeToast();
  if(e.isTrusted&&late){late--;e.stopImmediatePropagation();return;}
  shown=false;
 },true);
}
function modal(title){
 act('Window opened',title);
 flushWheel();
 if(shown&&!$('dialog').open){late++;$('dialog').dispatchEvent(new Event('close'));}
 $('dialog').editor=null;unframe($('dialog'));
 $('menu').hidden=true;$('dialogTitle').textContent=title;
 $('content').replaceChildren();$('dialogFoot').replaceChildren();
 if(!$('dialog').open)$('dialog').showModal();
 shown=true;return $('content');
}
function field(parent,label,control){
 const row=el('label','field',label);control.title=label;row.append(control);parent.append(row);return control;
}
function actionButton(label,fn){
 $('dialogFoot').append(btn(label,label,()=>{if(fn()!==false)$('dialog').close();},'primary'));
}
// What Enter does in a dialog with one main button.
const applyDialog=()=>{$('dialogFoot').firstChild.click();};
function askName(title,value,fn,song=true){
 const box=modal(title),input=field(box,'Name',el('input'));
 input.type='text';input.maxLength=limits.EDIT_NAME;input.value=value;input.required=true;
 actionButton('Apply',()=>{
  if(!input.value.trim()){input.value='';input.reportValidity();return false;}
  fn(input.value.trim());
 });
 input.onkeydown=e=>{if(e.key==='Enter')$('dialogFoot').firstChild.click();};
 input.focus();input.select();
 if(song)songDraft([input],applyDialog);
}
function confirmAction(label,description,fn){
 const box=modal(label);box.append(el('p','',description));actionButton(label,fn);
}

function installControls(){
 installTyping();installWindows();
 document.addEventListener('wheel',scrollParameter,{capture:true,passive:false});
 document.addEventListener('pointerdown',flushWheel,true);
 document.addEventListener('keydown',e=>{if(!['Shift','Alt','Meta','Control'].includes(e.key))flushWheel();},true);
 document.addEventListener('change',()=>{if(!wheelWriting)flushWheel();},true);
 window.addEventListener('blur',flushWheel);
 document.addEventListener('pointerdown',e=>{const m=$('menu');closedBy=!m.hidden&&!m.contains(e.target)&&openedBy?.contains(e.target)?openedBy:null;if(!m.contains(e.target))m.hidden=true;},true);
 document.addEventListener('keydown',()=>{closedBy=null;},true);
 document.addEventListener('contextmenu',e=>{if(!e.target.closest('input'))e.preventDefault();});
 $('closeDialog').onclick=closePanel;
}

export {actionButton,activeDrags,applyDialog,askName,confirmAction,drag,editable,field,fieldControl,flushWheel,
 formatTimeParam,installControls,modal,moveView,parameter,popup,tip,wheelBurst,wheelDelta,wheelWriting,levelText};
