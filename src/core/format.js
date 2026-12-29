// What a saved song says about itself: who saved it, what it needs, and which of
// its fields this build does not know. docs/FORMAT.md is the full description.
import {channelFields} from './describe.js';
import {effectFor,instrumentFor} from './registry.js';
import {makeLayer,makePad} from './pads.js';
import {arpOf,newArp} from './arp.js';

// The names of the app so far. Songs of all three open, and a save writes the first.
export const FORMAT='Clankbox',FORMATS=[FORMAT,'ClankerStudio','Pulse Studio'];
export const projectVersion=9;
// The build that runs, as shown in the app. Node has none.
export const build=typeof CLANKER_VERSION==='undefined'?'0':CLANKER_VERSION;
// Features of this build that v9 did not have when it was new. Each entry is
// {build,used(project)}: the build that brought it, and whether a song uses it.
// A save lists the ones in use, and a build without them refuses the song.
// Builds that do not know a feature show its name in their message, so it also says where to go.
const NEWEST='open clankbox.app for the newest version';
export const features={['the arpeggiator ('+NEWEST+')']:{build:'1.4',used:project=>project.channels.some(arpOf)}};
export const needsOf=project=>Object.entries(features).filter(([,f])=>f.used(project)).map(([feature,{build}])=>({feature,build}));
export const unknownSound=sound=>Object.fromEntries(Object.entries(sound).filter(([key])=>!known.sound.has(key)));
const text=x=>typeof x==='string'&&x.length>0&&x.length<=100;
const newer=(a,b)=>{
 const [x,y]=[a,b].map(v=>String(v).split('.').map(Number));
 for(let i=0;i<Math.max(x.length,y.length);i++)if((x[i]||0)!==(y[i]||0))return (x[i]||0)>(y[i]||0);
 return false;
};
// Comes before every other look at the file, so that nothing opens halfway.
export function checkNeeds(doc){
 const here=build==='0'?'':' This is Clankbox '+build+'.';
 if(Number.isInteger(doc.version)&&doc.version>projectVersion)
  throw new Error('This song is in format '+doc.version+(text(doc.savedBy)?', saved by Clankbox '+doc.savedBy:'')+'. This build opens formats 1–'+projectVersion+', so it needs a newer version.'+here);
 if(doc.needs===undefined)return;
 if(!Array.isArray(doc.needs)||doc.needs.length>100||!doc.needs.every(n=>text(n?.feature)&&/^\d+(\.\d+)*$/.test(n.build)&&n.build.length<20))
  throw new Error('Invalid Clankbox project • list of needs');
 const missing=doc.needs.filter(n=>!Object.hasOwn(features,n.feature));
 if(!missing.length)return;
 const last=missing.reduce((a,b)=>newer(b.build,a.build)?b:a).build;
 throw new Error('This song needs Clankbox '+last+' or newer, because it uses '+missing.map(n=>n.feature).join(', ')+'.'+(missing.some(n=>n.feature.includes(NEWEST))?'':' '+NEWEST[0].toUpperCase()+NEWEST.slice(1)+'.')+here);
}

// Every field each record can have. A record with another one still opens. The
// field stays where it is, is saved again, and the app names it when it opens.
const fields={
 file:'format version madeBy savedBy needs name project samples',
 project:'channels patterns pattern '+'playlist'+' tempo numerator denominator swing mode loop metro metroVolume performance master mixer preview',
 'channel app':'arp',arpeggiator:Object.keys(newArp()).join(' '),kit:'pads',
 keyboard:'octave velocity quantize countIn',
 macro:'id name value mappings',mapping:'target min max invert',target:'kind id key pluginId',
 pattern:'id name color length tracks notes',step:'on velocity pitch chance',note:'id key start length velocity pan',
 mixer:'id name color volume pan width mute solo invert output sends slots',master:'id name color volume pan width mute solo invert output sends slots pitch',
 effect:'id type pluginId pluginVersion bypass mix values',
 Timeline:'tracks clips region useRegion',track:'name color mute solo route',
 'pattern clip':'id type patternId track start length offset',
 'audio clip':'id type track start length offset sampleId name syncTempo sourceBpm follow takes stretch timing',stretch:'from speed tempo pitch way','take timing':'take long copy stretch',
 'automation clip':'id type target track start length offset points',point:'step value curve',
 sound:'id name size hash original author source licence tags rootNote','original sound':'id name size',zone:'sampleId root low high'
};
export const known=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,new Set(v.split(' '))]));
known.channel=new Set(channelFields);
known.pad=new Set(Object.keys(makePad(0)));known['pad layer']=new Set(Object.keys(makeLayer({id:'',name:''})));
// What a save writes back: fields of the file and the project that nothing here reads.
export function fileInfo(doc){
 const rest=(record,kind)=>Object.fromEntries(Object.entries(record).filter(([key])=>!known[kind].has(key)));
 return {madeBy:doc.madeBy,savedBy:doc.savedBy,fields:rest(doc,'file'),project:rest(doc.project,'project')};
}
// Settings of the screen and of playing along. A save writes them, opening brings
// them back, but changing one is no change to the song.
export const screenFields=['performance','metro','metroVolume','preview'];
export function unknownFields(doc){
 const found=new Map(),none=new Set();
 const note=(name)=>found.set(name,(found.get(name)??0)+1),plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
 // The default of a curve has every field that a curve can have.
 const inside=(value,shape,name)=>{
  if(plain(value)&&plain(shape))for(const key of Object.keys(value))if(Object.hasOwn(shape,key))inside(value[key],shape[key],name);else note(name+' · '+key);
 };
 const look=(record,kind,extra=none)=>{
  for(const key of Object.keys(record))if(!known[kind]?.has(key)&&!extra.has(key))note(kind+' · '+key);
 };
 const p=doc.project;
 look(doc,'file');look(p,'project');look(p.performance,'keyboard');look(p.playlist,'Timeline');
 for(const c of p.channels){
  const def=instrumentFor(c);
  // The settings of an unknown plugin are its own. The app names the plugin.
  if(def){
   const trim=def.capabilities.trim?['zones','start','end','loopStart','loopEnd']:[];
   look(c,'channel',new Set([...Object.keys(def.defaults??{}),...(def.valueKey?[def.valueKey]:Object.keys(def.params)),...def.capabilities.refs,...trim]));
   if(trim.length)for(const z of c.zones)look(z,'zone');
   for(const [key,p] of Object.entries(def.params))if(p.data)inside(c[key],p.default,def.id+' '+key);
   if(def.valueKey==='kit')look(c.kit,'kit');
   if(def.valueKey==='kit')for(const pad of c.kit.pads){look(pad,'pad');for(const layer of pad.layers)look(layer,'pad layer');}
   for(const key of Object.keys(def.arrays??{})){
    const values=c[def.valueKey],shape=def.defaults[def.valueKey];
    for(const item of values[key])look(item,def.id+' '+key,new Set(Object.keys(shape[key][0])));
   }
   if(def.arrays)look(c[def.valueKey],def.id+' setting',new Set(Object.keys(def.defaults[def.valueKey])));
  }
  look(c.app,'channel app');if(c.app.arp)look(c.app.arp,'arpeggiator');
  for(const m of c.macros){look(m,'macro');for(const link of m.mappings){look(link,'mapping');look(link.target,'target');}}
 }
 for(const q of p.patterns){
  look(q,'pattern');
  for(const list of Object.values(q.tracks))for(const s of list)look(s,'step');
  for(const list of Object.values(q.notes))for(const n of list)look(n,'note');
 }
 for(const [i,s] of [p.master,...p.mixer].entries()){
  look(s,i?'mixer':'master');
  for(const fx of s.slots)if(fx){look(fx,'effect');const def=effectFor(fx);if(def)look(fx.values,'effect setting',new Set(Object.keys(def.params)));}
 }
 for(const t of p.playlist.tracks)look(t,'track');
 for(const c of p.playlist.clips){
  look(c,c.type+' clip');if(c.stretch)look(c.stretch,'stretch');for(const t of c.timing??[]){look(t,'take timing');if(t.stretch)look(t.stretch,'stretch');}
  if(c.type==='automation'){look(c.target,'target');for(const point of c.points)look(point,'point');}
 }
 for(const s of doc.samples){look(s,'sound');if(s.original)look(s.original,'original sound');}
 return [...found].map(([name,n])=>name+(n>1?' ('+n+'×)':''));
}
