import * as limits from './limits.js';
import {parameterAxis,clamp,unswung} from './math.js';
import {instrumentFor,effectFor} from './registry.js';

export const channelTarget=(c,key)=>({kind:'channel',id:c.id,pluginId:c.pluginId,key});
export const stripTarget=(id,key)=>({kind:'strip',id,key});
export const effectTarget=(slot,key)=>({kind:'effect',id:slot.id,pluginId:slot.pluginId,key});
export const targetId=t=>JSON.stringify([t.kind,t.id,t.pluginId,t.key]);
export const macroTarget=(c,macro)=>channelTarget(c,'macro.'+macro.id);
export const mapUnit=(mapping,value)=>mapping.min+(mapping.max-mapping.min)*(mapping.invert?1-value:value);
const numeric=(label,min,max,step=.01)=>({label,min,max,step,scale:'linear'});
const pan=numeric('Pan',-1,1);
const gain=max=>numeric('Volume',0,max,.005);
const sendIndex=key=>/^send(0|[1-9]\d*)$/.test(key)&&Number(key.slice(4))<limits.SENDS?Number(key.slice(4)):-1;

// Only expose controls which can be scheduled on an existing audio node.
// An effect that lists `automated` allows only those. An instrument has none
// unless it lists them: firing a new envelope isn't automation.
export function effectKey(def,key){
 const spec=def.params[key];
 if(key==='mix')return true;
 if(!spec||spec.options||!Object.hasOwn(def.params,key))return false;
 return !def.automated||def.automated.includes(key);
}
export function validTarget(t){
 if(!t||!Number.isSafeInteger(t.id)||t.id>=limits.ID_LIMIT||
    typeof t.key!=='string'||!t.key.trim()||t.key.length>limits.TARGET_KEY)return false;
 if(t.kind==='strip')return t.id>=limits.MASTER&&t.id<=limits.LAST_STRIP&&(['pan','volume'].includes(t.key)||
  (t.id>=limits.FIRST_INSERT&&t.id<=limits.LAST_INSERT&&sendIndex(t.key)>=0));
 return ['channel','effect'].includes(t.kind)&&t.id>0&&typeof t.pluginId==='string'&&!!t.pluginId.trim()&&t.pluginId.length<=limits.TEXT;
}

export function targetInfo(t,p){
 const {id,key,kind,pluginId}=t;
 let spec,owner,value,voice=false,label,strip,macro;
 if(kind==='channel'){
  owner=p.channels.find(c=>c.id===id);
  const def=instrumentFor(owner);
  if(!def||def.id!==pluginId)return null;
  macro=owner.macros?.find(m=>key==='macro.'+m.id);
  if(macro){
   spec=numeric(macro.name,0,1,.001);value=macro.value;
  }else if(key==='pan'||key==='volume'){
   spec=key==='pan'?pan:gain(limits.CHANNEL_GAIN);value=owner[key];
  }else if(def.automated?.includes(key)){
   spec=def.params[key];value=(def.valueKey?owner[def.valueKey]:owner)[key];voice=!def.steady;
  }
  label=owner.name;
 }else if(kind==='strip'){
  owner=id?p.mixer[id-1]:p.master;
  if(!owner)return null;
  const index=sendIndex(key);
  spec=key==='pan'?pan:key==='volume'?gain(id?limits.STRIP_GAIN:limits.CHANNEL_GAIN):numeric('Send '+String.fromCharCode(65+index),0,1);
  value=index<0?owner[key]:owner.sends[index];label=owner.name;
 }else{
  for(const bus of [p.master,...p.mixer]){
   owner=bus.slots.find(slot=>slot?.id===id);
   if(owner){strip=bus;break;}
  }
  const def=effectFor(owner);
  if(!def||def.id!==pluginId||!effectKey(def,key))return null;
  spec=key==='mix'?numeric('Wet mix',0,1):def.params[key];
  value=key==='mix'?owner.mix:owner.values[key];label=strip.name+' · '+def.label;
 }
 if(!spec||!Number.isFinite(value))return null;
 // A place for a knob that somebody else named, or that nobody has filled yet.
 const named=spec.named?.(owner.values??owner);if(spec.named&&!named)return null;
 // `idle` says why this control does nothing now. Its automation stays valid.
 const idle=owner.values&&spec.idle?.(owner.values)||'';
 return {owner,strip,spec,value,voice,macro,idle,label:label+' · '+(named??spec.full??spec.label),
  axis:parameterAxis(spec.min,spec.max,spec.step,spec.scale)};
}

// One incoming mapping per endpoint also prevents two nested paths from
// converging. A chain (macro → macro → control) still has a single driver.
export function checkMappings(p,dropped=null){
 const seen=new Set();
 for(const c of p.channels){
  for(const m of c.macros){
   const keep=[];
   for(const link of m.mappings){
    const t=link.target,id=targetId(t);
    let problem='';
    if(!targetInfo(t,p)){
     // Missing owners and deleted macros can return on a later load.
     const def=t.kind==='channel'?instrumentFor(p.channels.find(x=>x.id===t.id)):
      effectFor([p.master,...p.mixer].flatMap(s=>s.slots).find(x=>x?.id===t.id));
     if(def?.id===t.pluginId&&!(t.kind==='channel'&&/^macro\.\d+$/.test(t.key)))
      problem='non-automatable destination';
    }
    if(!problem&&seen.has(id))problem='duplicate destination';
    if(problem){
     const reason=c.name+' / '+m.name+' → '+t.kind+' '+t.id+' · '+t.key+' ('+problem+')';
     if(!dropped)throw Error('Invalid Clankbox project • '+reason);
     dropped.push(reason);
    }else{seen.add(id);keep.push(link);}
   }
   if(dropped)m.mappings=keep;
  }
 }
}

// Resolve nested macros in dependency order. Composing normalized affine
// ranges before applying the destination axis preserves logarithmic sweeps.
export function macroGraph(channels){
 const macros=new Map(),routes=new Map(),bases=new Map(),incoming=new Set();
 for(const channel of channels){
  if(!channel.macros?.length||!instrumentFor(channel))continue;
  for(const macro of channel.macros)macros.set(targetId(macroTarget(channel,macro)),macro);
 }
 const dependencies=new Map(),pending=new Map(),ready=[];
 for(const [id,m] of macros){
  let count=0;
  for(const link of m.mappings){
   const key=targetId(link.target);
   if(!macros.has(key))continue;
   if(!dependencies.has(key))dependencies.set(key,[]);
   dependencies.get(key).push(id);count++;incoming.add(key);
  }
  pending.set(id,count);if(!count)ready.push(id);
 }
 for(const id of ready){
  const m=macros.get(id),outputs=new Map();
  for(const link of m.mappings){
   const key=targetId(link.target),children=routes.get(key);
   const a=mapUnit(link,0),b=mapUnit(link,1);
   if(children){
    for(const [k,child] of children)outputs.set(k,{target:child.target,
     from:child.from+(child.to-child.from)*a,to:child.from+(child.to-child.from)*b});
   }else outputs.set(key,{target:link.target,from:a,to:b});
  }
  routes.set(id,outputs);
  for(const parent of dependencies.get(id)??[]){
   const n=pending.get(parent)-1;pending.set(parent,n);if(!n)ready.push(parent);
  }
 }
 if(routes.size!==macros.size)throw new Error('Invalid Clankbox project • Macro mappings cannot form a cycle.');
 for(const [id,m] of macros){
  if(incoming.has(id))continue;
  for(const [key,{target,from,to}] of routes.get(id))bases.set(key,{target,value:from+(to-from)*m.value});
 }
 return {routes,bases};
}

export function validPoints(points,length){
 return Array.isArray(points)&&points.length>=limits.POINTS_MIN&&points.length<=limits.POINTS_MAX&&points.every((p,i)=>
  Number.isFinite(p?.step)&&p.step>=0&&p.step<=length&&(!i||p.step>points[i-1].step)&&
  Number.isFinite(p.value)&&p.value>=0&&p.value<=1&&['linear','hold'].includes(p.curve));
}
export function newAutomation(id,target,track,start,length,unit){
 const value=clamp(unit,0,1);
 return {type:'automation',id,target:{...target},track,start,length,offset:0,
  points:[{step:0,value,curve:'linear'},{step:length,value,curve:'linear'}]};
}
function pointIndex(points,step){
 let left=0,right=points.length;
 while(left<right){
  const i=(left+right)>>1;
  if(points[i].step<=step)left=i+1;else right=i;
 }
 return left-1;
}
export function unitAt(points,step){
 const i=pointIndex(points,step);
 if(i<0)return points[0].value;
 const a=points[i],b=points[i+1];
 return !b||a.curve==='hold'?a.value:a.value+(b.value-a.value)*(step-a.step)/(b.step-a.step);
}
export function slicePoints(points,start,end){
 const at=step=>({step:step-start,value:unitAt(points,step),curve:points[Math.max(0,pointIndex(points,step))].curve});
 return [at(start),...points.filter(p=>p.step>start&&p.step<end).map(p=>({...p,step:p.step-start})),at(end)];
}

// Sweep clip edges once per lane. Use unswung song steps, just like audio
// clips. A region can start inside a ramp or in the gap after an earlier clip.
export function automationEvents(frames,swing,channels=[]){
 const groups=new Map(),events=[],origin=frames.origin,limit=origin+frames.length;
 const {routes}=macroGraph(channels);
 function add(c){
  const id=targetId(c.target);
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(c);
 }
 for(const c of frames.clips){
  if(c.type!=='automation'||c.start>=limit)continue;
  const outputs=routes.get(targetId(c.target));
  if(!outputs){add(c);continue;}
  for(const {target,from,to} of outputs.values())add({...c,target,
   points:c.points.map(p=>({...p,value:from+(to-from)*p.value}))});
 }
 for(const clips of groups.values()){
  clips.sort((a,b)=>a.start-b.start||a.id-b.id);
  const edges=new Set([origin,limit]);
  for(const c of clips){edges.add(c.start);edges.add(c.start+c.length);}
  const times=[...edges].filter(x=>x<=limit).sort((a,b)=>a-b);
  let index=0,last=null;
  const active=[];
  function emit(x,y,from,to){
   const step=x-origin;
   events.push({...unswung(step,frames.length,swing,origin),automation:{
    target:clips[0].target,step,end:y-origin,from,to
   }});
  }
  for(let i=0;i<times.length-1;i++){
   const x=times[i],y=times[i+1];
   while(active.length&&active.at(-1).start+active.at(-1).length<=x)active.pop();
   while(index<clips.length&&clips[index].start<=x)active.push(clips[index++]);
   const clip=active.at(-1);
   if(!clip){
    if(x>=origin)emit(x,y,last,last);
    continue;
   }
   const {points,start}=clip;
   last=unitAt(points,y-start);
   if(x<origin)continue;
   let left=x,j=pointIndex(points,x-start);
   while(left<y){
    const next=points[j+1],right=next?Math.min(y,start+next.step):y;
    if(right>left){
     const from=unitAt(points,left-start);
     emit(left,right,from,points[j]?.curve==='hold'?from:unitAt(points,right-start));
    }
    j++;left=Math.max(left,right);
   }
  }
 }
 return events;
}
