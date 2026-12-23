import * as limits from './limits.js';
import {effectFor} from './registry.js';

// The mixer graph has two kinds of link between strips: an insert's output,
// and the signal a Compressor listens to. Returns only feed Master, so sends
// can never close a loop. Every route and sidechain choice is checked here.
const stripIn=(p,id)=>id?p.mixer[id-1]:p.master;
export const sidechainName=id=>id?'Insert '+id:'None';
export function sidechainSource(slot){
 const def=effectFor(slot);
 return def?.keyed?def.params.sidechain.options.indexOf(slot.values.sidechain):0;
}
function sidechainLinks(p){
 const links=[];
 for(const s of [p.master,...p.mixer])for(const slot of s.slots){
  const from=slot?sidechainSource(slot):0;
  if(from)links.push([from,s.id]);
 }
 return links;
}
// Can audio leaving one strip arrive at another?
export function stripReaches(p,from,target,links=sidechainLinks(p),seen=new Set()){
 if(from===target)return true;
 if(!from||seen.has(from))return false;
 seen.add(from);
 return stripReaches(p,stripIn(p,from).output,target,links,seen)||
  links.some(([a,b])=>a===from&&stripReaches(p,b,target,links,seen));
}
export const isInsert=id=>Number.isInteger(id)&&id>=limits.FIRST_INSERT&&id<=limits.LAST_INSERT;
export function canRouteIn(p,id,to){
 return isInsert(id)&&(to===limits.MASTER||isInsert(to))&&!stripReaches(p,to,id);
}
export function canSidechain(p,id,source){
 return source===0||(isInsert(source)&&!stripReaches(p,id,source));
}
export const sidechainSources=(p,id)=>Array.from({length:limits.INSERTS+1},(_,i)=>i).filter(i=>canSidechain(p,id,i));

// Whole frames each effect adds to its strip. Processors with an aligned dry
// path delay it when bypassed too.
export function effectLatency(slot,rate){
 return effectFor(slot)?.latency?.(slot,rate)??0;
}
// Delays that put the key and the audio at the same song position. Whichever
// arrives first waits for the other, so neither has to be predicted.
export function sidechainDelays(p,id,rate,visiting=new Set()){
 const result=new Map();let latency=0;
 visiting.add(id);
 for(const slot of stripIn(p,id).slots){
  if(!slot)continue;
  const source=sidechainSource(slot);
  if(source&&!visiting.has(source)){
   const key=sidechainDelays(p,source,rate,new Set(visiting)).latency;
   const main=Math.min(limits.KEY_DELAY*rate|0,Math.max(0,key-latency));
   result.set(slot.id,{source,main,key:Math.min(limits.KEY_DELAY*rate|0,Math.max(0,latency-key))});
   latency+=main;
  }else latency+=effectLatency(slot,rate);
 }
 return {latency,slots:result};
}
