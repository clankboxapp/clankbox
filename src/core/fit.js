// A tool can leave a number in the song that is a hair outside its limits, for example after rounding. It plays, but the
// format refuses it, and then nothing of the song could be saved. So whatever writes a song comes past here first: such a
// number goes back onto its limit. What is further away stays, and the check of the format says so. Files that are opened
// never come here.
import * as limits from './limits.js';
import {effectFor,instrumentFor} from './registry.js';
import {layerFields,padFields} from './pads.js';
import {ARP_OCTAVES} from './arp.js';
import {HAIR} from './fit-line.js';

// For places in time, in steps. For everything else it is a part of the whole range.
const HAIR_STEPS=.01;
// `put` for one song. It lists what it changed as [object, key, before].
function putter(moved){
 return (o,key,low,high,whole=false,hair=(high-low)*HAIR)=>{
  const v=o?.[key];if(!Number.isFinite(v))return;
  let to=whole&&Math.abs(v-Math.round(v))<=Math.min(.5,Math.max(hair,1e-6))?Math.round(v):v;
  if(to<low&&to>=low-hair)to=low;else if(to>high&&to<=high+hair)to=high;
  if(to!==v){o[key]=to;moved.push([o,key,v]);}
 };
}
function fitValues(def,values,put){
 if(!values||typeof values!=='object')return;
 for(const [key,p] of Object.entries(def.params)){
  const path=key.split('.'),last=path.pop();let at=values;for(const part of path)at=at?.[part];
  if(p.data)p.fit?.(at?.[last],put);
  else if(!p.cycle&&!p.options)put(at,last,p.min,p.max,!!p.integer);
 }
}
function fitChannel(c,put){
 put(c,'pitch',-36,36);
 for(const macro of c.macros??[]){
  put(macro,'value',0,1);for(const m of macro.mappings??[]){put(m,'min',0,1);put(m,'max',Number.isFinite(m?.min)?m.min:0,1,false,HAIR);}
 }
 const arp=c.app?.arp;put(arp,'octaves',1,ARP_OCTAVES,true);put(arp,'gate',.05,1);put(arp,'swing',0,1);
 for(const pad of c.kit?.pads??[]){
  for(const [key,f] of Object.entries(padFields))put(pad,key,f.min,f.max,!!f.integer);
  for(const layer of pad?.layers??[])for(const [key,f] of Object.entries(layerFields))put(layer,key,f.min,f.max,!!f.integer);
 }
 const def=instrumentFor(c);if(!def)return;
 fitValues(def,def.valueKey?c[def.valueKey]:c,put);
 if(def.capabilities.trim&&[c.start,c.loopStart,c.loopEnd,c.end].every(Number.isFinite)){
  // The format allows a little here itself.
  if(c.start>c.loopStart+1e-8||c.start<0)put(c,'start',0,c.loopStart,false,HAIR);if(c.loopEnd>c.end+1e-8)put(c,'loopEnd',c.loopStart,c.end,false,HAIR);
 }
}
function fitStrip(s,put){
 for(const [i] of (s?.sends??[]).entries())put(s.sends,i,0,1);
 put(s,'volume',0,limits.STRIP_GAIN);put(s,'pan',-1,1);put(s,'width',0,2);
 for(const fx of s?.slots??[])if(fx){put(fx,'mix',0,1);const def=effectFor(fx);if(def)fitValues(def,fx.values,put);}
}
function fitClip(c,put){
 const time=(key,low,high)=>put(c,key,low,high,c.type==='pattern',HAIR_STEPS);
 time('start',0,limits.SONG_LIMIT);time('offset',0,limits.SONG_LIMIT);time('length',.000001,limits.SONG_LIMIT);
 put(c,'sourceBpm',limits.TEMPO_MIN,limits.TEMPO_MAX);
 for(const s of [c.stretch,...(c.timing??[]).map(t=>t.stretch)])if(s){put(s,'speed',limits.STRETCH_LEAST,limits.STRETCH_MOST);if(s.tempo!==undefined)put(s,'tempo',limits.TEMPO_MIN,limits.TEMPO_MAX);}
 for(const t of c.timing??[])if(t.long!==undefined)put(t,'long',1/limits.TAKE_LONG,limits.TAKE_LONG);
 const points=c.points??[];for(const p of points){put(p,'step',0,c.length,false,HAIR_STEPS);put(p,'value',0,1);}
 // Two points cannot stand on one place. The later one goes a millionth of a step on, or at the end the earlier one back.
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],over=a?.step-b?.step;if(!(over>=0&&over<=HAIR_STEPS))continue;
  if(a.step+1e-6<=c.length)put(b,'step',a.step+1e-6,c.length,false,HAIR_STEPS*2);else put(a,'step',0,b.step-1e-6,false,HAIR_STEPS*2);
 }
}
// Changes `doc`, which has to be a copy, and returns what it moved.
export function fitSong(doc){
 const moved=[],put=putter(moved),p=doc.project;
 put(p,'tempo',limits.TEMPO_MIN,limits.TEMPO_MAX,true);put(p,'swing',0,1);put(p,'metroVolume',0,1);put(p,'preview',0,1);put(p.performance,'velocity',.01,1);
 for(const c of p.channels){put(c,'volume',0,limits.STRIP_GAIN);put(c,'pan',-1,1);fitChannel(c,put);}
 for(const pattern of p.patterns){
  for(const steps of Object.values(pattern.tracks))for(const s of steps){put(s,'velocity',0,1);put(s,'pitch',-24,24);put(s,'chance',0,1);}
  for(const notes of Object.values(pattern.notes))for(const n of notes){
   put(n,'key',0,limits.MIDI_MAX,true);put(n,'velocity',0,1);put(n,'pan',-1,1);
   put(n,'start',0,limits.MAX_STEPS,false,HAIR_STEPS);put(n,'length',.000001,limits.MAX_STEPS,false,HAIR_STEPS);
  }
 }
 put(p.master,'pitch',-12,12);for(const s of [p.master,...p.mixer])fitStrip(s,put);
 for(const c of p.playlist.clips)fitClip(c,put);
 const {region}=p.playlist;put(region,1,1,limits.SONG_LIMIT,true,HAIR_STEPS);put(region,0,0,region?.[1]-1,true,HAIR_STEPS);
 return moved;
}
