import * as limits from '../core/limits.js';
import {clamp} from '../core/math.js';
import {Project,byId,mixTracks,newId} from '../core/project.js';
import {effectFor} from '../core/registry.js';
import {engine} from '../engine/audio-engine.js';
import {commitEdit} from './history.js';
import {$,btn,el,options,toast} from './dom.js';
import {actionButton,modal,parameter} from './controls.js';
import {channelTarget,checkMappings,effectKey,effectTarget,macroGraph,macroTarget,stripTarget,
 targetId,targetInfo} from '../core/automation.js';
import {drawPlaylist} from './playlist.js';
import {targetLabel} from './automation.js';
import {songField} from './typing.js';

function macroChoices(){
 const choices=[];
 function add(t){
  const info=targetInfo(t,Project);
  if(!info)return;
  const suffix=t.kind==='effect'?' · Slot '+(info.strip.slots.indexOf(info.owner)+1):'';
  choices.push([t,info.label+suffix+(info.idle?' · no effect now':''),info.idle]);
 }
 for(const c of Project.channels){
  for(const key of ['volume','pan','cutoff','q','resonance','wave'])add(channelTarget(c,key));
  for(const m of c.macros)add(macroTarget(c,m));
 }
 for(const bus of mixTracks()){
  for(const key of ['volume','pan'])add(stripTarget(bus.id,key));
  if(bus.id>=1&&bus.id<=limits.LAST_INSERT)for(let i=0;i<limits.SENDS;i++)add(stripTarget(bus.id,'send'+i));
  for(const fx of bus.slots){
   const def=effectFor(fx);
   if(!def)continue;
   for(const key of ['mix',...Object.keys(def.params)])if(effectKey(def,key))add(effectTarget(fx,key));
  }
 }
 return choices;
}
function macroEditor(channel){
 const dialog=$('dialog'),box=modal(channel.name+' · Macro knobs');
 dialog.classList.add('macroEditor');
 const id=channel.id;
 const help=el('p','infoLine','Set the range as percentages of each control’s travel. Invert swaps the ends. Right-click a knob to create automation. Changes apply immediately.');
 const rows=el('div'),add=btn('Add macro','Add a macro to this channel',()=>{
  const c=byId(id);
  if(c.macros.length>=limits.MACROS)return;
  c.macros.push({id:newId(),name:'Macro '+(c.macros.length+1),value:.5,mappings:[]});
  save('Add macro');
 },'primary','plus');
 box.append(help,rows,add);
 function save(label,rebuild=true){
  engine.change(()=>engine.invalidateScore());commitEdit(label);drawPlaylist();
  if(rebuild)refresh();
 }
 function refresh(){
  const c=byId(id);
  if(!c){dialog.close();return;}
  rows.replaceChildren();add.disabled=c.macros.length>=limits.MACROS;
  const choices=macroChoices();
  for(const m of c.macros){
   const card=el('section','macroCard'),top=el('div','flex'),name=el('input'),out=el('output');
   name.type='text';name.title='Macro name';name.maxLength=limits.MACRO_NAME;name.value=m.name;
   songField(name,()=>m.name).onchange=()=>{m.name=name.value.trim()||m.name;save('Rename macro');};
   const owner=macroTarget(c,m);
   const knob=parameter({label:m.name,target:owner,step:.001,reset:.5,get:()=>m.value,
    set:value=>{engine.change(()=>{m.value=value;});}});
   knob.readout=out;knob.refresh();
   const plus=btn('Map target','Add a destination to this macro',()=>{
    if(m.mappings.length>=limits.MAPPINGS)return;
    const used=new Set(Project.channels.flatMap(ch=>ch.macros.flatMap(x=>x.mappings.map(l=>targetId(l.target)))));
    const target=[channelTarget(c,'pan'),channelTarget(c,'volume'),...choices.filter(([,,idle])=>!idle).map(([t])=>t)]
     .find(t=>targetInfo(t,Project)&&!used.has(targetId(t))&&!t.key.startsWith('macro.'));
    if(!target){toast('Every available control already has a macro mapping.');return;}
    m.mappings.push({target:{...target},min:0,max:1,invert:false});save('Add macro mapping');
   });
   plus.disabled=m.mappings.length>=limits.MAPPINGS;
   top.append(knob,out,name,plus,btn('Remove','Delete macro and keep any automation clips inactive',()=>{
    c.macros.splice(c.macros.indexOf(m),1);save('Remove macro');
   }));
   card.append(top);rows.append(card);
   for(const link of m.mappings){
    const line=el('div','macroMap'),select=el('select'),invert=el('input');
    const available=choices.filter(([t,,idle])=>targetId(t)!==targetId(owner)&&(!idle||targetId(t)===targetId(link.target)));
    let chosen=available.findIndex(([t])=>targetId(t)===targetId(link.target));
    if(chosen<0){
     chosen=available.length;available.push([link.target,'Missing · '+targetLabel(link.target)]);
     select.classList.add('warning');
    }
    options(select,available.map(([,label],i)=>[i,label]),chosen);select.title='Target · '+available[chosen][1];
    select.onchange=()=>{
     const old=link.target;link.target={...available[Number(select.value)][0]};
     try{checkMappings(Project);macroGraph(Project.channels);}catch(error){
      link.target=old;select.value=String(chosen);
      let warning=card.querySelector('.mapWarning');
      if(!warning){warning=el('p','warning mapWarning');card.append(warning);}
      warning.textContent=error.message;return;
     }
     save('Change macro target');
    };
    line.append(select);
    for(const key of ['min','max']){
     const label=el('label','',key==='min'?'Min %':'Max %'),input=el('input');
     input.title='Mapping '+key+' (%)';input.type='number';input.step=.1;input.min=0;input.max=100;
     const percent=()=>Number((link[key]*100).toFixed(3)),reflect=()=>input.value=percent();
     songField(input,percent).onchange=()=>{
      if(Number.isFinite(input.valueAsNumber)){
       link[key]=clamp(input.valueAsNumber/100,key==='min'?0:link.min,key==='max'?1:link.max);
       save('Adjust macro range',false);
      }
      reflect();
     };
     reflect();label.append(input);line.append(label);
    }
    invert.type='checkbox';invert.checked=link.invert;invert.title='Reverse this mapping';
    invert.onchange=()=>{link.invert=invert.checked;save('Invert macro mapping',false);};
    const label=el('label','','Invert');label.append(invert);
    line.append(label,btn('×','Remove mapping',()=>{m.mappings.splice(m.mappings.indexOf(link),1);save('Remove macro mapping');}));
    card.append(line);
   }
  }
 }
 dialog.editor={macros:true,refresh};
 dialog.addEventListener('close',()=>dialog.classList.remove('macroEditor'),{once:true});
 actionButton('Done',()=>{});refresh();
}

export {macroEditor};
