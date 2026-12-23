export const licences=['unknown','CC0','CC-BY','own'];
import * as limits from './limits.js';
const midi=n=>Number.isInteger(n)&&n>=0&&n<=limits.MIDI_MAX;
export function metadata(item){
 return {
  name:item.name,author:typeof item.author==='string'?item.author:'',
  source:typeof item.source==='string'?item.source:'',
  licence:licences.includes(item.licence)?item.licence:'unknown',
  tags:Array.isArray(item.tags)?[...item.tags]:[],
  rootNote:midi(item.rootNote)?item.rootNote:null
 };
}
export function validMetadata(item){
 return ['author','source'].every(k=>typeof item[k]==='string'&&item[k].length<=limits.TEXT)&&
  licences.includes(item.licence)&&Array.isArray(item.tags)&&
  item.tags.every(tag=>typeof tag==='string'&&tag.trim()&&tag.length<=limits.TEXT)&&
  (item.rootNote==null||midi(item.rootNote));
}
export const reviewItems=items=>items.filter(item=>!['CC0','own'].includes(item.licence));
export const validZones=zones=>Array.isArray(zones)&&zones.length<=limits.ZONES&&zones.every(z=>
 typeof z?.sampleId==='string'&&z.sampleId.trim()&&z.sampleId.length<=limits.TEXT&&midi(z.root)&&midi(z.low)&&midi(z.high)&&z.low<=z.high);

// Prefer a covering range. Fill gaps from the closest edge and break
// ties (including overlaps) by root distance, then by table order.
export function nearestZone(zones,note){
 let best=null,distance=Infinity;
 for(const zone of zones||[]){
  const d=Math.max(0,zone.low-note,note-zone.high)*limits.MIDI_KEYS+Math.abs(zone.root-note);
  if(d<distance){distance=d;best=zone;}
 }
 return best;
}

export function zoneSettings(channel,zone,baseDuration,duration){
 if(!zone)return channel;
 const view={...channel,sampleId:zone.sampleId,root:zone.root};
 const ratio=duration/baseDuration;
 for(const key of ['start','end','loopStart','loopEnd'])view[key]=Math.min(duration,channel[key]*ratio);
 return view;
}
