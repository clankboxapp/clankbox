import {blend,canvasFont,colors,sizes} from '../theme.js';
import {cutBlocks,drawLevel} from './meter.js';
import * as limits from '../core/limits.js';
import {db} from '../engine/shared.js';
import {clamp,pad,range} from '../core/math.js';
import {Project,byId,canRoute,feeds,makeFx,stripById} from '../core/project.js';
import {freeTrack,takesSound} from '../core/echo.js';
import {hasStopped,stripName} from '../engine/status.js';
import {effectTypes,unavailableName} from '../plugins.js';
import {effectFor} from '../core/registry.js';
import {canSidechain,sidechainName,sidechainSource} from '../core/routing.js';
import {engine} from '../engine/audio-engine.js';
import {commitEdit} from './history.js';
import {levelAtOpening,masterFader,masterKnob,paintTransport} from './transport.js';
import {$,btn,canvas2d,el,gainText,icon,options,pct,toast,toggle,tint} from './dom.js';
import {actionButton,askName,fieldControl,levelText,modal,parameter,popup} from './controls.js';
import {dock,hidePane,resizer,showPane,updateViews,views} from './dock.js';
import {effectKey,effectTarget,stripTarget} from '../core/automation.js';
import {panText,renderRack,routeChannel} from './rack.js';
import {controlHelp} from './control-help.js';
import {playbackIssues,syncMasterDisplay} from './status.js';
import {pluginPicker} from './plugin-picker.js';
import {presetTools} from './presets.js';
import {drawDynamics,dynamicsPanel,fitSidechain,samePreset,sidechainChannel,sidechainOptions} from './dynamics.js';

// Mixer controls only mutate serializable strip and slot values. The selected
// strip, scroll position and meter readings are local view state.
const mixView={visible:false,id:0,slot:0,drag:null,last:0};
const auxName=id=>String.fromCharCode(65+id-limits.FIRST_RETURN);
const trackTag=id=>id===0?'Output':id>limits.LAST_INSERT?'SEND '+auxName(id):'INS '+pad(id);
const stripLabel=id=>id===0?'Master':id>limits.LAST_INSERT?'Send '+auxName(id):'Ins '+pad(id);
function mixerEdit(label,fn,full=true){
 fn();engine.mixer.sync();commitEdit(label);
 if(full)renderMixer();else renderInspector();
}
function setOutput(id,to){
 if(!canRoute(id,to)){toast('That route would create a feedback loop.');return false;}
 mixerEdit('Route '+stripLabel(id),()=>stripById(id).output=to);return true;
}
const stopsPeaks=type=>effectTypes[type]?.limits===true;
function putEffect(id,index,type){
 const data=stripById(id);
 if(!data||index<0||index>=limits.SLOTS||!Object.hasOwn(effectTypes,type))return;
 // The same effect again keeps its settings and its automation. One that stopped starts again.
 if(data.slots[index]?.type===type){
  const strip=engine.mixer?.strips[id];if(hasStopped(strip?.path?.effects[index])){strip.again();engine.mixer.sync();syncMasterDisplay();}
  mixView.id=id;mixView.slot=index;renderMixer();return;
 }
 const amount=id>limits.LAST_INSERT?(effectTypes[type].sendMix??effectTypes[type].mix):effectTypes[type].mix;
 const label=(data.slots[index]?'Replace with ':'Add ')+effectTypes[type].label;
 mixView.id=id;mixView.slot=index;
 const fx=makeFx(type,amount);
 // A new effect behind the last limiter of the Master could push the song over its ceiling again. So it goes in front of it.
 const last=data.slots.findLastIndex(Boolean),keeper=effectTypes[data.slots[last]?.type]?.label,guard=id===0&&last>=0&&last<index&&stopsPeaks(data.slots[last].type)&&!stopsPeaks(type);
 // Reached through a channel's FX button: say who else the effect changes.
 mixView.shared=mixView.via&&byId(mixView.via)?.route===id?{channel:mixView.via,fx:fx.id}:null;mixView.ask=null;
 mixerEdit(label,()=>{if(guard){data.slots[last+1]=data.slots[last];data.slots[mixView.slot=last]=fx;}else data.slots[index]=fx;});
 if(guard)toast(effectTypes[type].label+' is now in front of '+keeper+', so '+keeper+' still stops the peaks. Drag it to change the order.');
}
function removeEffect(id,index){
 const data=stripById(id),fx=data.slots[index];
 if(!fx)return;
 const name=effectFor(fx)?.label??unavailableName(fx);
 mixerEdit('Remove '+name,()=>data.slots[index]=null);return name;
}
function bypassEffect(id,index){
 const fx=stripById(id).slots[index];if(!fx)return;
 mixerEdit((fx.bypass?'Enable ':'Bypass ')+effectTypes[fx.type].label,()=>fx.bypass=!fx.bypass);
}
function moveEffect(id,from,to){
 const slots=stripById(id).slots;
 if(from===to||!slots[from]||to<0||to>limits.SLOTS-1)return;
 mixerEdit('Reorder effects',()=>{
  if(!slots[to]){slots[to]=slots[from];slots[from]=null;}
  else slots.splice(to,0,slots.splice(from,1)[0]);
  mixView.slot=to;
 });
}
const hasInput=id=>takesSound(Project,id),freeInsert=()=>freeTrack(Project);
// Sends and warnings sit above the effects, so a short pane has to scroll.
function showEffects(){
 const detail=$('mixDetail'),slots=detail.querySelector('.fxSlots'),top=slots.previousSibling.offsetTop-detail.offsetTop;
 detail.scrollTop=slots.offsetTop+slots.offsetHeight-detail.offsetTop>detail.clientHeight?top:0;
}
function channelFX(c){
 const open=()=>{showPane('mixer','rack');selectStrip(c.route,true);mixView.via=mixView.ask=c.id;mixView.shared=null;renderInspector();showEffects();};
 if(c.route){open();return;}
 const box=modal('FX · '+c.name),strip=freeInsert();
 box.append(el('p','infoLine',strip?'This channel feeds Master directly. Use '+strip.name+' for its own effects.':'No insert is free. Choose a shared insert in the Beat Grid output selector.'));
 if(strip)actionButton('Route to a free insert',()=>{routeChannel(c,strip.id);open();});
}
function effectMenu(anchor,id,index){
 pluginPicker((stripById(id).slots[index]?'Replace':'Add')+' effect · Slot '+(index+1),
  effectTypes,key=>{$('dialog').close();putEffect(id,index,key);});
}
function slotMenu(anchor,id,index){
 const fx=stripById(id).slots[index];
 if(!fx){effectMenu(anchor,id,index);return;}
 if(!effectFor(fx)){
  popup(anchor,[unavailableName(fx),['Replace effect  ›',()=>effectMenu(anchor,id,index)],['Remove effect',()=>removeEffect(id,index),'danger']]);
  return;
 }
 const actions=[
  [fx.bypass?'Enable':'Bypass',()=>bypassEffect(id,index)],
  ['Replace effect  ›',()=>effectMenu(anchor,id,index)],
  ...(index>0?[['Move up',()=>moveEffect(id,index,index-1)]]:[]),
  ...(index<limits.SLOTS-1?[['Move down',()=>moveEffect(id,index,index+1)]]:[]),
  ['Reset parameters',()=>mixerEdit('Reset '+effectTypes[fx.type].label,()=>{
   const defaults=makeFx(fx.type);fx.values=defaults.values;fx.mix=defaults.mix;
  })],
  ['Remove effect',()=>removeEffect(id,index),'danger']
 ];
 popup(anchor,actions);
}
function selectStrip(id,scroll=false){
 if(mixView.id!==id){
  mixView.via=mixView.shared=mixView.ask=null;
  mixView.id=id;mixView.slot=Math.max(0,stripById(id).slots.findIndex(Boolean));
  for(const row of $('mixBank').querySelectorAll('.mixStrip'))row.classList.toggle('selected',Number(row.dataset.id)===id);
  renderInspector();$('mixDetail').scrollTop=0;
 }
 if(scroll&&id){
  const target=$('mixStrip'+id);$('mixScroll').scrollLeft+=target.getBoundingClientRect().left-$('mixScroll').getBoundingClientRect().left;
 }
}
function mixerDial(config,container){
 const cell=el('div','mixDial'),control=parameter(config),out=el('output');
 control.readout=out;control.refresh();
 cell.append(control,el('small','',config.label),out);container.append(cell);return control;
}
function mixStripElement(data){
 const id=data.id,strip=el('section','mixStrip'+(id>limits.LAST_INSERT?' aux':'')+(id===mixView.id?' selected':''));
 // Muted, or silenced by the solo of another strip.
 if(engine.mixer?.strips[id].silent)strip.classList.add('silent');
 strip.id='mixStrip'+id;strip.dataset.id=id;tint(strip,data.color);
 strip.addEventListener('pointerdown',()=>selectStrip(id),true);
 const header=btn(data.name,'Select '+trackTag(id)+' • Double-click to rename',()=>selectStrip(id),'trackLabel');
 header.prepend(el('strong','',trackTag(id)));
 header.ondblclick=()=>renameStrip(id);
 const buttons=el('div','buttons');
 for(const [key,label,title] of [['mute','M','Mute'],['solo','S',id?'Solo':'Monitor master mix over individual solos'],['invert','Ø','Invert polarity']]){
  const b=btn(label,title+' • '+data.name,()=>{
   selectStrip(id);mixerEdit(title+' '+stripLabel(id),()=>data[key]=!data[key]);
  },key);toggle(b,data[key]);buttons.append(b);
 }
 const controls=el('div','controls');
 const update=(key,v)=>{data[key]=v;engine.mixer.sync();};
 mixerDial({label:'Pan',target:stripTarget(id,'pan'),min:-1,max:1,reset:0,get:()=>data.pan,set:v=>update('pan',v),format:panText,action:'Pan '+stripLabel(id)},controls);
 mixerDial({label:'Width',min:0,max:2,reset:1,get:()=>data.width,set:v=>update('width',v),action:'Change '+stripLabel(id)+' width'},controls);
 const core=el('div','stripCore'),canvas=el('canvas'),level=el('output','mixDb'),peak=el('div','mixPeak','−∞');
 canvas.title='Left and right • Bright bars show RMS. Dim bars show peak. Click to reset holds.';
 canvas.onclick=()=>resetStripPeaks(id);
 const fader=parameter({label:data.name+' volume',target:stripTarget(id,'volume'),kind:'vertical',max:id===limits.MASTER?limits.CHANNEL_GAIN:limits.STRIP_GAIN,step:.005,reset:id===limits.MASTER?levelAtOpening:id===limits.FIRST_RETURN?.68:1,get:()=>data.volume,set:v=>{update('volume',v);if(!id){masterFader.refresh();masterKnob.refresh();}},format:id===limits.MASTER?levelText:gainText,action:'Move '+stripLabel(id)+' fader'});
 fader.readout=level;fader.refresh();core.append(canvas,fader);
 const fx=btn('','Select '+data.name+' effects',()=>selectStrip(id),'fxStatus');
 for(const slot of data.slots)fx.append(el('i',slot?slot.bypass||!effectFor(slot)?'off':'used':''));
 strip.append(header,buttons,controls,peak,core,level,fx);
 if(id>0&&id<limits.FIRST_RETURN){
  const output=el('select');output.title='Output for '+data.name+' • Feedback routes disabled';
  options(output,range(limits.FIRST_RETURN).map(n=>[n,n?'→ '+pad(n):'Main']),data.output);
  for(const option of output.options)option.disabled=!canRoute(id,Number(option.value));
  output.onchange=()=>setOutput(id,Number(output.value));strip.append(output);
 }else strip.append(el('span','outLabel',id?'→ Main':'Output'));
 strip.oncontextmenu=e=>{e.preventDefault();selectStrip(id);popup(e,[['Rename strip',()=>renameStrip(id)],['Reset level',()=>mixerEdit('Reset fader',()=>data.volume=id?1:.8)]]);};
 strip.meter=canvas;strip.peak=peak;
 return strip;
}
function renameStrip(id){
 const data=stripById(id);
 askName('Rename mixer strip',data.name,name=>mixerEdit('Rename mixer strip',()=>data.name=name));
}
function renderMixer(){
 if(!mixView.visible)return;
 const scroll=$('mixScroll'),x=scroll.scrollLeft;
 $('mixMaster').replaceChildren(mixStripElement(Project.master));
 scroll.replaceChildren(...Project.mixer.map(mixStripElement));scroll.scrollLeft=x;
 renderInspector();
}
function renderInspector(){
 if(!mixView.visible)return;
 const detail=$('mixDetail'),scroll=detail.scrollTop;
 const id=mixView.id,data=stripById(id);
 tint(detail,data.color);detail.replaceChildren();
 const head=el('div','mixHeader'),color=el('input');
 color.type='color';color.value=data.color;color.title='Strip color';
 color.oninput=()=>{data.color=color.value;tint(detail,data.color);tint($('mixStrip'+id),data.color);};
 color.onchange=()=>commitEdit('Recolor mixer strip');
 head.append(color,el('strong','grow',data.name),el('span','small',trackTag(id)),btn('Rename','Rename this mixer strip',()=>renameStrip(id)));
 detail.append(head);
 const faults=playbackIssues();if(faults)detail.append(faults);
 if(!hasInput(id)||!data.slots.some(Boolean)){
  detail.append(el('div','routeHint',!hasInput(id)?(id>limits.LAST_INSERT?'Turn up a send to hear this return.':'Route a channel here to hear this insert.'):'Choose an empty slot to add an effect.'));
 }
 if(id>0&&id<limits.FIRST_RETURN){
  const sends=el('div','sendBank');
  data.sends.forEach((value,i)=>{
   const wrap=el('div','control');
   const label='Send '+auxName(i+limits.FIRST_RETURN);
   fieldControl(wrap,{label,target:stripTarget(id,'send'+i),min:0,max:1,reset:0,get:()=>data.sends[i],set:v=>{
    data.sends[i]=v;engine.mixer.sync();
   },action:'Adjust '+stripLabel(id)+' '+label});
   sends.append(wrap);
  });
  detail.append(sends);
 }
 const others=mixView.shared&&data.slots.some(fx=>fx?.id===mixView.shared.fx)?Project.channels.filter(c=>c.id!==mixView.shared.channel&&feeds(c,id)):[];
 if(others.length)detail.append(el('div','sharedInsert infoLine',stripName(id)+' also carries: '+others.map(c=>c.name).join(', ')));
 const title=el('div','caps flex','Effects');
 title.append(el('span','small','Drag to reorder. Knobs set mix'));detail.append(title);askFirst(detail,id);
 const slots=el('div','fxSlots');detail.append(slots);
 data.slots.forEach((fx,index)=>{
  const row=el('div','fxRow'+(mixView.slot===index?' selected':''));
  row.dataset.index=index;
  const number=el('span','slotNumber',pad(index+1));
  number.title=fx?'Drag to reorder':'Slot '+(index+1);row.append(number);
  if(fx&&!effectFor(fx)){
   const b=btn(unavailableName(fx),'Unavailable effect · select for details',()=>{mixView.slot=index;renderInspector();},'grow fxName');
   b.style.gridColumn='2 / -1';row.append(b);
  }else if(fx){
   const enabled=btn('',fx.bypass?'Enable effect':'Bypass effect',()=>bypassEffect(id,index),'led','power');
   toggle(enabled,!fx.bypass);row.append(enabled);
   const name=effectTypes[fx.type].label;
   const choose=btn(name,'Edit '+name,()=>{mixView.slot=index;renderInspector();},'grow fxName');
   choose.classList.toggle('off',fx.bypass);
   const mix=parameter({label:'Wet mix',target:effectTarget(fx,'mix'),get:()=>fx.mix,reset:effectTypes[fx.type].mix,set:v=>{
    fx.mix=v;engine.mixer.sync();syncMasterDisplay();
   },action:'Adjust '+name+' mix'});
   const value=el('output');mix.readout=value;mix.refresh();
   row.append(choose,mix,value,btn('','Effect options',e=>slotMenu(e.currentTarget,id,index),'icon flat','more'));
   row.draggable=true;
   row.ondragstart=e=>{
    if(e.target.closest('[role=slider],.typed')){e.preventDefault();return;}
    mixView.drag={id,index};e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-clankerstudio-effect',String(index));
   };
   row.ondragend=()=>{mixView.drag=null;for(const el of slots.children)el.classList.remove('dragOn');};
  }else{
   row.append(btn('Add effect','Choose effect for slot '+(index+1),e=>effectMenu(e.currentTarget,id,index),'grow fxName empty','plus'));
  }
  row.oncontextmenu=e=>{e.preventDefault();slotMenu(e,id,index);};
  row.ondragover=e=>{
   if(mixView.drag?.id!==id)return;
   e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='move';row.classList.add('dragOn');
  };
  row.ondragleave=()=>row.classList.remove('dragOn');
  row.ondrop=e=>{
   if(mixView.drag?.id!==id)return;
   e.preventDefault();e.stopPropagation();const from=mixView.drag.index;mixView.drag=null;
   row.classList.remove('dragOn');moveEffect(id,from,index);
  };
  slots.append(row);
 });
 const panel=el('div','fxPanel'),fx=data.slots[mixView.slot];
 if(fx)effectControls(panel,fx,id,mixView.slot);
 else panel.append(el('p','emptyIntro','Choose Add effect to fill a slot. Insert effects run from top to bottom before the fader. Sends follow the fader. The master fader feeds its effect chain.'));
 detail.append(panel);detail.scrollTop=scroll;
}
function effectControls(panel,fx,id,index){
 if(!effectFor(fx)){
  panel.append(el('p','warning',unavailableName(fx)),el('p','infoLine','Dry signal only. This slot keeps its settings until you replace or remove it.'),
   btn('Replace','Choose a built-in effect',e=>effectMenu(e.currentTarget,id,index)),btn('Remove','Remove unavailable effect',()=>removeEffect(id,index),'danger'));
  return;
 }
 // A plugin with a panel of its own draws its own parameters.
 const {label:name,params:defs,panel:own}=effectTypes[fx.type],head=el('div','mixHeader');
 head.append(el('strong','grow',name),btn(fx.bypass?'Enable':'Bypass','Toggle effect bypass',()=>bypassEffect(id,index)),
  btn('','Remove '+name,()=>removeEffect(id,index),'icon','close'));
 panel.append(head);
 own?.(panel,fx,(label,fn)=>mixerEdit(label,fn,false),id);
 if(fx.type==='eq'){
  const canvas=el('canvas');canvas.id='eqCurve';canvas.title='Frequency response • 20 Hz to 20 kHz • ±24 dB';panel.append(canvas);
 }
 if(effectFor(fx).meters)dynamicsPanel(panel,fx);
 if(fx.type==='shape')panel.append(el('p','infoLine','2× mode delays both paths by 15 frames.'));
 const params=el('div','fxParams');panel.append(params);
 if(fx.type==='finisher')params.classList.add('single');
 const extras=el('div','fxParams'),hidden=effectFor(fx).advanced??[];
 if(hidden.length){
  const advanced=el('details');
  try{advanced.open=localStorage.getItem('ClankerStudio.hallAdvanced')==='true';}catch{}
  advanced.ontoggle=()=>{try{localStorage.setItem('ClankerStudio.hallAdvanced',String(advanced.open));}catch{}};
  advanced.append(el('summary','','Advanced'),extras);panel.append(advanced);
 }
 for(const [key,{label,min,max,step,default:reset,unit,scale,options:choices,names=choices,tips,idle,help}] of Object.entries(own?{}:defs)){
  const wrap=el('div','control');
  (hidden.includes(key)?extras:params).append(wrap);
  const action='Adjust '+name+' '+label;
  const set=v=>{fx.values[key]=v;engine.mixer.sync();};
  if(tips){
   // A short row of buttons, each explained in one sentence.
   const row=el('div','segments'),note=el('p','infoLine');
   row.setAttribute('role','radiogroup');row.setAttribute('aria-label',label);
   const paint=()=>{
    for(const [i,b] of [...row.children].entries())b.setAttribute('aria-checked',String(choices[i]===fx.values[key]));
    note.textContent=tips[choices.indexOf(fx.values[key])];
   };
   choices.forEach((v,i)=>{
    const b=btn(names[i],label+' '+names[i]+' • '+tips[i],()=>{if(fx.values[key]===v)return;set(v);commitEdit(action);paint();});
    b.setAttribute('role','radio');row.append(b);
   });
   paint();wrap.append(el('span','caps',label),row,note);
  }else if(choices){
   const input=el('select');options(input,key==='sidechain'?sidechainOptions(id):choices.map(v=>[v,v]),fx.values[key]);
   input.setAttribute('aria-label',label);input.title=label+' • '+(help||controlHelp(label));
   input.onchange=()=>{
    if(key==='sidechain')mixerEdit('Change '+name+' sidechain',()=>fx.values[key]=input.value);
    else{
     set(input.value);commitEdit(action);
     // Some choices decide whether another control does anything.
     if(Object.values(defs).some(p=>p.idle)){renderInspector();$('mixDetail').querySelector('.fxPanel select[aria-label="'+label+'"]')?.focus();}
    }
   };
   wrap.classList.add('choice');wrap.append(el('span','caps',label),input);
  }else{
   const format=v=>scale==='log'&&Number.isInteger(step)?Math.round(v)+' '+unit:
    unit==='%'?pct(v):unit==='pan'?panText(v):unit==='Hz'&&v>=1000?(v/1000).toFixed(2)+' kHz':
    (scale==='log'?Number(v.toPrecision(3)):Number(v.toFixed(3)))+(unit?(unit===':1'?'':' ')+unit:'');
   const reason=idle?.(fx.values);
   const available=!reason&&effectKey(effectTypes[fx.type],key)&&
    !(fx.type==='crusher'&&!engine.workletsReady&&key!=='trim');
   fieldControl(wrap,{label,help,min,max,step,reset,scale,get:()=>fx.values[key],set,format,action,
    target:available?effectTarget(fx,key):null});
   if(reason){wrap.classList.add('unused');wrap.append(el('small','',reason));}
   if(key==='hold'&&fx.type==='crusher'&&!engine.workletsReady)wrap.hidden=true;
  }
 }
 // Up to five knobs in a row. More of them share two or three even rows.
 for(const group of [params,extras]){
  const dials=[...group.children].filter(x=>!x.hidden&&x.querySelector('[role=slider]')).length;
  group.style.setProperty('--per',Math.ceil(dials/Math.ceil(dials/5))||1);
 }
 const {hint}=effectFor(fx),said=typeof hint==='function'?hint(engine.workletsReady):hint;
 if(said)panel.append(el('p','',said));
 presetTools(panel,effectFor(fx),()=>fx.values,(values,factory)=>{
  if(fx.type==='compressor2')values=fitSidechain(values,id,factory);
  for(const key of effectFor(fx).keeps??[])values={...values,[key]:fx.values[key]};
  mixView.keyNote=factory&&fx.type==='compressor2'&&sidechainSource({...fx,values})?fx.id:null;
  mixerEdit('Load '+name+' preset',()=>fx.values=values,fx.type==='compressor2');
  const source=Project.channels.find(c=>engine.buses.get(c.id)?.audible&&(!id||feeds(c,id)||stripById(c.route)?.sends?.[id-limits.LAST_INSERT-1]>0));
  if(source)engine.hit(source);
  // Hear the sidechain at work: play its source together with this sound.
  const key=sidechainChannel(fx);
  if(source&&key&&key!==source)engine.hit(key);
 },(key,a,b)=>!!effectFor(fx).keeps?.includes(key)||samePreset(key,a,b));
 if(mixView.keyNote===fx.id)sharedKey(panel,fx,id);
}
const nameList=names=>names.length>3?names.slice(0,3).join(', ')+' and '+(names.length-3)+' more':names.length>1?names.slice(0,-1).join(', ')+' and '+names.at(-1):names[0];
// Opened with the FX button of a channel that is not alone on its insert: before anything is added.
function askFirst(detail,id){
 const c=mixView.ask&&byId(mixView.ask);if(c?.route!==id)return;
 const others=Project.channels.filter(x=>x!==c&&feeds(x,id)).map(x=>x.name);if(!others.length)return;
 const line=el('div','keyNote askFirst infoLine',nameList(others)+(others.length>1?' play':' plays')+' on '+stripName(id)+' too. An effect here changes '+(others.length>1?'them':'it')+' as well. '+(freeInsert()?'':'No insert is free for '+c.name+' alone. '));
 if(freeInsert())line.append(btn('Give this one its own track','Move '+c.name+' to a free insert. The others stay here',()=>{
  const free=freeInsert(),had=stripById(id).slots.some(Boolean);if(!free)return;
  routeChannel(c,free.id);channelFX(c);toast(c.name+' now plays on '+stripName(free.id)+(had?', without the effects of '+stripName(id):'')+'.');
 }),' ');
 line.append(btn('Use for all of them','Go on with '+stripName(id)+' for all of these sounds',()=>{mixView.ask=null;renderInspector();}));
 detail.append(line);
}
// A kick preset that listens to a shared insert ducks for every sound on it.
function sharedKey(panel,fx,id){
 const source=sidechainSource(fx),heard=source?Project.channels.filter(c=>feeds(c,source)):[],kick=heard.find(c=>c.type==='kick');
 if(!kick||heard.length<2)return;
 const line=el('div','keyNote infoLine');
 line.append('Listening to Insert '+source+': '+nameList(heard.map(c=>c.name))+'. For kick only, give the kick its own insert. ',
  btn('Move '+kick.name,'Move '+kick.name+' to a free insert and listen to it there',()=>{
   const free=freeInsert();
   if(!free||!canSidechain(Project,id,free.id)){toast('No insert is free for '+kick.name+'.');return;}
   mixerEdit('Give '+kick.name+' its own insert',()=>{kick.route=free.id;fx.values.sidechain=sidechainName(free.id);engine.sync();});
   renderRack();toast(kick.name+' now plays on Insert '+free.id+', and the Sidechain listens there.');
  }));
 panel.querySelector('.presetTools').after(line);
}
const eqHz=Float32Array.from({length:limits.EQ_BINS},(_,i)=>20*1000**(i/(limits.EQ_BINS-1)));
const magnitude=new Float32Array(limits.EQ_BINS),phaseResponse=new Float32Array(limits.EQ_BINS),response=new Float32Array(limits.EQ_BINS);
function drawEq(){
 const canvas=$('eqCurve'),effect=engine.mixer.strips[mixView.id].path.effects[mixView.slot],live=$('mixDetail').querySelector('.fxPanel')?.live;
 if(!effect)return;
 if(effect.processor&&(canvas||live||$('dynamics'))&&!effect.reading){
  effect.reading=true;effect.processor.port.postMessage('read');
 }
 const stats=effect.telemetry;live?.(stats);
 drawDynamics(stats,stripById(mixView.id).slots[mixView.slot]);
 const bands=effect.bands||stats?.bands;
 if(!canvas||!bands)return;
 const w=canvas.clientWidth,h=canvas.clientHeight,g=canvas2d(canvas,w,h);
 response.fill(0);
 for(const band of bands){
  if(band.getFrequencyResponse)band.getFrequencyResponse(eqHz,magnitude,phaseResponse);
  else{
   // Evaluate the filter's actual normalized numerator and denominator
   // on the unit circle, including bypassed and automated bands. Steep
   // types send several five-value sections.
   magnitude.fill(1);
   for(let j=0;j<band.length;j+=5){
    const [b0,b1,b2,a1,a2]=band.subarray(j,j+5);
    for(let i=0;i<limits.EQ_BINS;i++){
     const w=2*Math.PI*eqHz[i]/engine.ctx.sampleRate,c=Math.cos(w),s=Math.sin(w);
     magnitude[i]*=Math.hypot(b1+(b0+b2)*c,(b0-b2)*s)/Math.max(1e-20,Math.hypot(a1+(1+a2)*c,(1-a2)*s));
    }
   }
  }
  for(let i=0;i<limits.EQ_BINS;i++)response[i]+=db(magnitude[i]||.000001);
 }
 g.font=canvasFont();g.fillStyle=colors.stepOff;
 for(const y of [.25,.5,.75])g.fillRect(0,Math.floor(h*y),w,1);
 for(const hz of [50,100,500,1000,5000,10000]){
  const x=w*Math.log10(hz/20)/3;g.fillStyle=colors.stepOff;g.fillRect(x,0,1,h);
  g.fillStyle=colors.quiet;g.fillText(hz<1000?hz:hz/1000+'k',x-6,h-4);
 }
 g.beginPath();
 for(let i=0;i<limits.EQ_BINS;i++)g.lineTo(w*i/(limits.EQ_BINS-1),h*(.5-response[i]/48));
 g.strokeStyle=colors.text;g.lineWidth=2;g.stroke();
 canvas.tokens?.(g,w,h);
}
function resetStripPeaks(id){
 const strip=engine.mixer.strips[id];strip.hold.fill(-100);strip.until.fill(0);
}
function drawMixer(now){
 if(!mixView.visible||!engine.mixer||now-mixView.last<32)return;
 const zones=[[-9,colors.wave],[0,colors.warn],[6,colors.error]],dim=zones.map(([to,color])=>[to,blend(color,colors.stepOff,.5)]);
 // Every size is read before anything is written, or the page is laid out again for each strip.
 const shown=[];
 for(const strip of engine.mixer.strips){
  const row=$('mixStrip'+strip.id);
  if(row)shown.push([strip,row,row.meter.clientWidth,row.meter.clientHeight]);
 }
 for(const [strip,row,w,h] of shown){
  strip.read(now,now-mixView.last);
  const g=canvas2d(row.meter,w,h);
  const peak=Math.max(...strip.hold),text=peak<=-90?'−∞':(peak>=0?'+':'')+peak.toFixed(1);
  if(row.peak.textContent!==text)row.peak.textContent=text;
  row.peak.classList.toggle('hot',peak>=0);
  const y=d=>10+clamp((6-d)/66,0,1)*(h-22);
  const margin=w>40?25:2,bar=clamp(Math.floor((w-margin-3)/2),3,sizes.stripMeter);
  g.fillStyle=colors.quiet;g.font=canvasFont();g.textAlign='right';
  if(margin>2)for(const d of [6,0,-6,-12,-24,-36,-48,-60])g.fillText(String(d).replace('-','−'),21,y(d)+4);
  for(let i=0;i<2;i++){
   const x=margin+i*(bar+3);
   g.fillStyle=colors.stepOff;g.fillRect(x,10,bar,h-22);
   drawLevel(g,x,bar,y,[6,-60],strip.peak[i],dim);
   drawLevel(g,x,bar,y,[6,-60],strip.rms[i],zones);
   cutBlocks(g,x,bar,10,h-12);
   if(strip.hold[i]>-60){g.fillStyle=strip.hold[i]>=0?colors.error:colors.text;g.fillRect(x,y(strip.hold[i]),bar,2);}
  }
 }
 drawEq();mixView.last=now;
}
function mixerVisible(show){
 if(show)showPane('mixer');else hidePane('mixer');
 paintTransport();
}

function installMixer(){
 $('viewMixer').onclick=()=>mixerVisible(!mixView.visible||dock.mode!=='single');
 $('closeMixer').onclick=()=>mixerVisible(false);
 $('resetHolds').onclick=()=>{for(let i=0;i<limits.STRIPS;i++)resetStripPeaks(i);$('clip').click();};
 $('mixScroll').addEventListener('wheel',e=>{
  if(e.target.closest('select,input,textarea')||e.defaultPrevented)return;
  if(Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
  $('mixScroll').scrollLeft+=e.deltaY*(e.deltaMode?28:1);
 },{passive:false});
 for(const b of $('mixJump').children)b.onclick=()=>selectStrip(Number(b.dataset.track),true);
 for(const id of ['Browser','Master']){
  const button=$('view'+id),prior=button.onclick;
  button.onclick=()=>{
   if(mixView.visible&&dock.mode==='single'){
    mixerVisible(false);views[id]=true;updateViews();
   }else prior();
  };
 }
 new ResizeObserver(()=>$('mixBank').style.setProperty('--mix-bar',$('mixScroll').offsetHeight-$('mixScroll').clientHeight+'px')).observe($('mixScroll'));
 resizer('mixGrip','mixDetail','--inspector',300,540,-1);
}

export {channelFX,drawMixer,effectMenu,freeInsert,installMixer,mixView,mixerVisible,moveEffect,
 putEffect,removeEffect,renderInspector,renderMixer,response,selectStrip};
