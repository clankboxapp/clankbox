import {Project,sampleRefs} from './project.js';
// Snapshots hold no PCM. Charge two bytes per UTF-16 code unit plus entry
// overhead. Large arrangements may retain fewer edits than the count limit.
import * as limits from './limits.js';
import {screenFields} from './format.js';
const historyLimit=limits.HISTORY_COUNT,historyByteLimit=limits.HISTORY_BYTES;
function historyBytes(history=Project.history){
 const {past,future}=history;
 return [...past,...future].reduce((n,e)=>n+2*(e.label.length+e.data.length)+limits.ENTRY_BYTES,0);
}
// Whether Undo or Redo would bring back something that plays this sound.
function historyUses(id,{past,future}=Project.history){
 const text=JSON.stringify(id);
 return [...past,...future].some(({data})=>data.includes(text)&&sampleRefs(JSON.parse(data)).has(id));
}
function limitHistory(stack,history=Project.history){
 const {past,future}=history,other=stack===past?future:past;
 while(past.length+future.length>historyLimit||historyBytes(history)>historyByteLimit){
  if(stack.length>1||!other.length)stack.shift();
  else other.shift();
 }
}
function musicalSnapshot(project=Project){
 const {history,mode,pattern,loop,record,file,...music}=project;
 for(const key of screenFields)delete music[key];
 return JSON.stringify(music);
}
// Keep existing object references held by open editors, live keys and buses.
// Collections with IDs are matched by identity, not by their previous order.
function reconcile(target,source){
 if(!source||typeof source!=='object')return source;
 if(Array.isArray(source)){
  const list=Array.isArray(target)?target:[];
  const indexed=source.some(value=>value?.id!=null);
  const old=indexed?new Map(list.filter(Boolean).map(v=>[v.id,v])):null;
  const result=source.map((value,i)=>reconcile(indexed?old.get(value?.id):list[i],value));
  list.length=0;for(const value of result)list.push(value);return list;
 }
 const out=target&&typeof target==='object'&&!Array.isArray(target)?target:{};
 for(const key of Object.keys(out))if(!Object.hasOwn(source,key))delete out[key];
 for(const [key,value] of Object.entries(source))out[key]=reconcile(out[key],value);
 return out;
}

export function recordEdit(history,label,previous){
 history.past.push({label,data:previous});
 history.future.length=0;
 limitHistory(history.past,history);
}
export function advanceHistory(history,redo,previous){
 const {past,future}=history,source=redo?future:past,dest=redo?past:future;
 const entry=source.pop();
 if(!entry)return previous;
 dest.push({label:entry.label,data:previous,...('place' in entry?{place:entry.place}:{}),...('from' in entry?{from:entry.from}:{})});limitHistory(dest,history);
 return entry.data;
}
export {historyUses,historyLimit,historyByteLimit,historyBytes,limitHistory,musicalSnapshot,reconcile};
