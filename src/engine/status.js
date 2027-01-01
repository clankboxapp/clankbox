// One account of what the running graph does. The Master badge, the slot
// inspector and the export panel all read it, so they cannot disagree.
import {Project,mixTracks} from '../core/project.js';
import {fault as noteFault} from '../core/journal.js';
import {FIRST_RETURN,LAST_INSERT} from '../core/limits.js';
import {effectFor,instrumentFor} from '../core/registry.js';

let report=()=>{},changed=()=>{};
export function connectStatus(host){({report,changed}=host);}
export const statusChanged=()=>changed();
const stopped='stopped working';
// Where an effect sits, or the number of a channel. Never its name.
function placeOf(part){
 for(const strip of part.mixer?.strips??[]){const slot=strip.path?.effects.indexOf(part)??-1;if(slot>=0)return stripName(strip.id)+' · slot '+(slot+1);}
 const n=Project.channels.indexOf(part.channel);return n<0?'no longer in the song':'Channel '+(n+1);
}
export const hasStopped=part=>part?.fault===stopped;
// Called by `processorerror`. The node stays silent from then on.
export function processorStopped(part,message){
 if(part.dead||part.fault===stopped)return;
 part.fault=stopped;noteFault(part.type??part.channel?.pluginId??part.channel?.type??'unknown',placeOf(part));report(new Error(message));changed();
}
export const stripName=id=>!id?'Master':id>LAST_INSERT?'Send '+String.fromCharCode(65+id-FIRST_RETURN):'Insert '+id;
// Bypass, a dry mix and Finisher at 0% are the user's choice, not faults.
const idle=(fx,effect)=>effect?!effect.mix||fx.type==='finisher'&&effect.params.get('amount')===0:fx.bypass||!fx.mix;
// The parts of a graph that stopped while it ran. An export with one is wrong.
export const stoppedParts=engine=>playbackStatus(engine).issues.map(x=>x.text).filter(text=>text.endsWith(' · '+stopped));
export function playbackStatus(engine){
 const issues=[],master=new Set();
 if(!engine.mixer)return {limiter:'waiting',issues};
 for(const strip of mixTracks()){
  strip.slots.forEach((fx,slot)=>{
   if(!fx)return;
   const effect=engine.mixer.strips[strip.id].path?.effects[slot],def=effectFor(fx),off=idle(fx,effect);
   const fault=effect?effect.fault:'unavailable · passes dry sound';
   // A stopped processor with its own dry output is silent even when bypassed.
   const heard=!off||effect?.fault===stopped;
   if(fault&&heard)issues.push({strip:strip.id,slot,type:fx.type,fault,text:stripName(strip.id)+' · slot '+(slot+1)+' · '+(def?.label??fx.type)+' · '+fault});
   if(!strip.id&&(typeof def?.limits==='function'?def.limits(fx.values):def?.limits)&&!off)master.add(fault?'fault':'active');
  });
 }
 for(const c of Project.channels){
  const instrument=engine.instruments.get(c.id),label=instrumentFor(c)?.label;
  const fault=!instrument?null:instrument.fault??instrument.limits?.();
  if(fault)issues.push({channel:c.id,type:c.pluginId??c.type,fault,text:'Channel · '+c.name+(label&&label!==c.name?' ('+label+')':'')+' · '+fault});
 }
 return {limiter:master.has('active')?'active':master.has('fault')?'fault':'off',issues};
}
