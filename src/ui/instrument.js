import * as limits from '../core/limits.js';
import {Project} from '../core/project.js';
import {engine} from '../engine/audio-engine.js';
import {commitEdit} from './history.js';
import {capabilities,instrumentFor,plugins} from '../core/registry.js';
import {newerPlugin} from './projects.js';
import {boundInstrument,instrumentRegistry,unavailableName} from '../plugins.js';
import {$,btn,el,gainText,options,pct,semis,tabColor} from './dom.js';
import {frameWindow,nameWindow} from './window.js';
import {panText,renderRack,routeChannel,routes,selectChannel} from './rack.js';
import {actionButton,field,fieldControl,formatTimeParam,modal} from './controls.js';
import {channelTarget} from '../core/automation.js';
import {instrumentPresetTools,presetNav} from './presets.js';

function channelKnob(c,key){
 const pan=key==='pan';
 return {label:pan?'Pan':'Volume',min:pan?-1:0,max:pan?1:limits.CHANNEL_GAIN,target:channelTarget(c,key),
  get:()=>c[key],set:v=>{c[key]=v;engine.sync();},action:'Adjust '+c.name+' '+key,
  reset:pan?0:instrumentFor(c)?.defaults.volume??1,format:pan?panText:gainText};
}
function settings(c,colorFocus=false){
 selectChannel(c);
 const def=boundInstrument(c);
 if(!def){
  modal('Missing instrument').append(el('p','warning',unavailableName(c)),...(c.pluginVersion>(plugins.get(c.pluginId)?.version??Infinity)?[el('p','warning',newerPlugin())]:[]),el('p','infoLine','This channel is silent. Its original settings will be saved.'));
  actionButton('Done',()=>{});return;
 }
 def.editor(c,colorFocus);
}
function basicEditor(c,colorFocus){
 const def=instrumentRegistry[c.type],dialog=$('dialog'),box=modal(def.label),body=el('div','windowBody basicBody'),lines=el('div','basicLine'),sound=el('section','box');
 nameWindow($('dialogTitle'),def.label,c.name);tabColor(body,c.color);
 sound.setAttribute('aria-label','Sound');box.append(body);body.append(lines,sound);
 const color=field(lines,'Channel color',el('input'));color.type='color';color.value=c.color;
 color.oninput=()=>{c.color=color.value;tabColor(body,c.color);renderRack();};
 color.onchange=()=>commitEdit('Recolor channel');
 const route=field(lines,'Output',el('select'));options(route,routes(),c.route);
 route.onchange=()=>routeChannel(c,Number(route.value));
 const bank=el('div','dials');sound.append(el('h3','',def.kit?'Drum synth':'Sound'),bank);
 function knob(key,label,reset,min,max,step,format,scale='linear'){
  const wrap=el('div','control');bank.append(wrap);
  const config=key==='pan'||key==='volume'?channelKnob(c,key):
    {label,min,max,step,reset,format,scale,get:()=>c[key],set:v=>engine.change(()=>c[key]=v)};
  fieldControl(wrap,config);
 }
 knob('pitch','Pitch',0,-24,24,.1,semis);
 const lists=[];
 for(const [key,param] of Object.entries(def.params||{})){
  if(param.options){
   // A choice is a list, as in the panel of an effect.
   const pick=field(lines,param.label,el('select')),show=()=>{pick.value=c[key];};options(pick,param.options.map(o=>[o,o]),c[key]);
   pick.onchange=()=>{engine.change(()=>{c[key]=pick.value;});commitEdit('Change '+param.label);};lists.push(show);continue;
  }
  const {label,default:reset,min,max,step,unit,scale}=param;
  const format=unit==='%'?pct:unit==='s'?formatTimeParam:v=>v+(unit?' '+unit:'');
  knob(key,label,reset,min,max,step,format,scale);
 }
 if(c.type==='layer'){
  const mixes=[['Default',.8,0],['Quiet',.4,0],['Whisper',.2,0],['Unity',1,0],
   ['Left',.8,-.5],['Right',.8,.5],['Far left',.6,-1],['Far right',.6,1]];
  const picker=el('select'),bar=el('div','presetTools');
  picker.title='Layer level and pan preset';
  const match=mixes.findIndex(([,gain,pan])=>c.volume===gain&&c.pan===pan);
  options(picker,[['','Edited mix'],...mixes.map(([name],i)=>[String(i),name])],match<0?'':String(match));
  picker.onchange=()=>{
   if(!picker.value)return;
   const [,gain,pan]=mixes[Number(picker.value)];
   engine.change(()=>{c.volume=gain;c.pan=pan;});
   for(const k of box.querySelectorAll('[role=slider]'))k.refresh();
   commitEdit('Layer mix preset');engine.hit(c);
  };
  bar.append(...presetNav(picker));box.prepend(bar);
  const parts=el('section','box'),list=el('div','layerList');parts.setAttribute('aria-label','Instruments');
  parts.append(el('h3','','Instruments'),el('p','infoLine','Choose instruments to play together through this layer. Leave all unchecked for an empty layer.'),list);body.append(parts);
  for(const q of Project.channels.filter(q=>capabilities(q).layerable)){
   const label=el('label','line'),input=el('input');input.type='checkbox';input.checked=c.targets.includes(q.id);
   input.title='Layer '+q.name;
   input.value=q.id;
   input.onchange=()=>{engine.change(()=>{c.targets=input.checked?[...c.targets,q.id]:c.targets.filter(id=>id!==q.id);});commitEdit('Change layer targets');};
   label.append(input,el('span','',q.name));list.append(label);
  }
 }
 knob('volume');knob('pan');
 if(Object.keys(def.params).length)instrumentPresetTools(box,c);
 $('dialog').editor={channel:c,refresh(){
  route.value=c.route;for(const show of lists)show();
  nameWindow($('dialogTitle'),def.label,c.name);tabColor(body,c.color);
  for(const b of box.querySelectorAll('input[type=checkbox]'))b.checked=c.targets.includes(Number(b.value));
 }};
 $('dialogFoot').append(el('span','grow'),btn('Audition','Play this channel',()=>engine.hit(c),'','play'));
 actionButton('Done',()=>{});frameWindow(dialog,'basic');
 $('dialog').addEventListener('close',renderRack,{once:true});
 if(colorFocus)color.focus();
}

export {basicEditor,channelKnob,settings};
