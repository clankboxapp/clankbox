// Records what a song triggers, in order, by watching the engine's own
// dispatcher while it runs. Used by the song references and in-page checks.
import {AudioEngine} from '../engine/audio-engine.js';
import {renderAudio,renderSeconds} from '../engine/export.js';

export const traceColumns=['position','seconds','channel','source','key','velocity','pan','duration','sounds','chance'];
// Whole billionths first: taking off the lead of an export leaves dust behind
// that would tip a time halfway between two millionths.
const tidy=x=>x==null||!Number.isFinite(x)?null:Math.round(Math.round(x*1e9)/1e3)/1e6;
const leaves=v=>v?.children?v.children.flatMap(leaves):v?[v]:[];
// `duration` is what the dispatcher asks for, null when a hit plays itself out.
// `sounds` is how long the voice then lasts, null when it has no fixed end.
export async function traced(run){
 const rows=[],real=AudioEngine.prototype.dispatch;
 AudioEngine.prototype.dispatch=function(event,start,time){
  if(!event.pattern)return real.call(this,event,start,time);
  // A hit moves to the nearest sample. The trace has its time in the song.
  const meant=at=>Math.abs(at-time)<=1/this.ctx.sampleRate?time:at;
  const map=this.instruments,hits=[];let inside=0;
  map.get=id=>{
   const inst=Map.prototype.get.call(map,id);
   return inst&&Object.create(inst,{trigger:{value(key,velocity,at,duration,live){
    const hit={id,key,velocity,at,duration,source:inside?'layer':event.note?'note':'step'};hits.push(hit);
    if(!inside&&!event.note)hit.chance=event.pattern.tracks[id][event.i].chance;
    inside++;
    try{
     const voice=inst.trigger(key,velocity,at,duration,live);
     hit.voices=leaves(voice);hit.nodes=hit.voices.map(v=>v.nodes.length);return voice;
    }finally{inside--;}
   }}});
  };
  try{real.call(this,event,start,time);}finally{delete map.get;}
  for(const h of hits){
   // The dispatcher pans a note by adding one panner to each of its voices.
   const pans=(h.voices??[]).map((v,i)=>v.nodes[h.nodes[i]]?.pan?.value??0);
   const ends=(h.voices??[]).map(v=>v.end-v.start);
   rows.push([start,meant(h.at)-this.lead,h.id,h.source,h.key,h.velocity,pans[0]??0,h.duration,ends.length?Math.max(...ends):null,h.chance]
    .map(x=>typeof x==='string'?x:tidy(x)));
  }
 };
 try{return {result:await run(),rows};}finally{AudioEngine.prototype.dispatch=real;}
}

// Runs an export up to the point where every hit is scheduled, then stops it.
// For checks that ask what would play and never look at the audio.
export async function scheduleOnly(scope){
 const stop=new AbortController();let ready=false;
 try{
  await renderAudio(scope,0,(n,label)=>{if(label==='Rendering mix'){ready=true;stop.abort();}},{bits:24,signal:stop.signal,parts:[],block:renderSeconds(scope)+1});
 }catch(e){if(!ready||e.name!=='AbortError')throw e;}
}
