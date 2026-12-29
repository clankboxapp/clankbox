import * as limits from './limits.js';
import {clamp} from './math.js';
import {instrumentFor,effectFor} from './registry.js';
import {validateValues} from './params.js';
import {metadata,validMetadata,validZones} from './sounds.js';
import {canSidechain,sidechainSource} from './routing.js';
import {validTarget,validPoints,macroGraph,checkMappings} from './automation.js';
import {FORMATS,checkNeeds,projectVersion} from './format.js';
import {validArp} from './arp.js';
// Project JSON keeps references, never sample bytes, audio nodes or the undo log.
// Validate the entire graph before touching the live session or allocating DSP.
const projectMigrations={
 1(doc){
  // v1 saved keyed FX values and instrument parameters, never the positional
  // registry definitions. These fields can be kept without translating DSP.
  const p=doc.project;
  if(!Array.isArray(p.patterns)||!Array.isArray(p.playlist?.clips))throw new Error('Version 1 requires patterns and Timeline clips.');
  for(const pattern of p.patterns){
   if(!limits.PATTERN_LENGTHS.includes(pattern?.length)||!pattern.tracks)throw new Error('Invalid version 1 pattern length or tracks.');
   for(const steps of Object.values(pattern.tracks)){
    if(!Array.isArray(steps)||steps.length<pattern.length||steps.length>limits.MAX_STEPS)throw new Error('Invalid version 1 step count in '+pattern.name+'.');
    steps.length=pattern.length;
   }
  }
  for(const clip of p.playlist.clips)if(clip?.type==='audio'){
   clip.syncTempo=false;clip.sourceBpm=p.tempo;
  }
  doc.samples??=[];
  doc.version=2;
 },
 2(doc){
  // Phase 8 used the registry key as type. Keep that field for legacy editors.
  const p=doc.project;
  const upgrade=item=>{
   if(item&&typeof item==='object'){item.pluginId=item.type;item.pluginVersion=1;}
  };
  if(Array.isArray(p.channels))p.channels.forEach(upgrade);
  for(const strip of [p.master,...(Array.isArray(p.mixer)?p.mixer:[])]){
   if(Array.isArray(strip?.slots))strip.slots.forEach(upgrade);
  }
  doc.version=3;
 },
 3(doc){
  if(Array.isArray(doc.samples))for(const ref of doc.samples){
   if(ref&&typeof ref==='object')Object.assign(ref,metadata(ref));
  }
  if(Array.isArray(doc.project?.channels))for(const c of doc.project.channels){
   if(c?.pluginId==='sampler'&&c.pluginVersion===1)c.zones??=[];
  }
  doc.version=4;
 },
 4(doc){
  // Existing arrangements already store song steps. No synthetic lanes.
  doc.version=5;
 },
 5(doc){
  if(Array.isArray(doc.project?.channels))for(const channel of doc.project.channels){
   if(channel&&typeof channel==='object')channel.macros??=[];
  }
  doc.version=6;
 },
 6(doc,dropped=[]){
  const p=doc.project;
  if(Array.isArray(p.mixer)&&[p.master,...p.mixer].every(s=>Array.isArray(s?.slots))){
   for(const s of [p.master,...p.mixer])for(const slot of s.slots){
    if(slot?.pluginId==='limiter2'&&slot.pluginVersion===1&&slot.values&&typeof slot.values==='object')
     slot.values.makeup='On';
   }
   if(Array.isArray(p.channels)&&p.channels.every(c=>Array.isArray(c?.macros)&&
    c.macros.every(m=>Array.isArray(m?.mappings)&&m.mappings.every(l=>validTarget(l?.target)))))checkMappings(p,dropped);
  }
  doc.version=7;
 },
 7(doc){doc.version=8;},
 8(doc,dropped,from){
  // Earlier formats did not say which build wrote them.
  doc.madeBy=doc.savedBy='format '+from;doc.needs=[];
  const list=doc.project.channels;
  if(Array.isArray(list))for(const c of list)if(c&&typeof c==='object')c.app={};
  doc.version=9;
 }
};
function migrateDocument(doc,dropped=[]){
 if(!doc||typeof doc!=='object'||Array.isArray(doc))throw new Error('The project file must contain a JSON object.');
 if(!FORMATS.includes(doc.format))throw new Error('Expected a Clankbox project file.');
 checkNeeds(doc);
 if(!Number.isInteger(doc.version)||doc.version<1)
  throw new Error('This file does not say which format of Clankbox song it is. This build opens formats 1–'+projectVersion+'.');
 if(!doc.project||typeof doc.project!=='object'||Array.isArray(doc.project))throw new Error('Missing project object.');
 const from=doc.version;
 if(from<projectVersion)doc=structuredClone(doc);
 while(doc.version<projectVersion){
  const previous=doc.version,migrate=projectMigrations[previous];
  if(!migrate)throw new Error('No migration for project version '+previous+'.');
  migrate(doc,dropped,from);
  if(doc.version!==previous+1)throw new Error('Migration did not advance from version '+previous+'.');
 }
 return doc;
}
// Automation and macros address an effect by its ID alone, so an ID on two
// slots sends them to the wrong one. Older builds accepted such files. The first
// slot, Master first, keeps the ID its automation already used. Later ones get
// IDs above every number in use, so a lane whose effect is gone stays inactive.
const slotName=(p,strip,slot)=>([p.master,...p.mixer][strip]?.name||'Strip '+strip)+' · slot '+(slot+1);
function duplicateEffects(p){
 const first=new Map(),found=[];
 for(const [strip,s] of [p.master,...(Array.isArray(p.mixer)?p.mixer:[])].entries())
  if(Array.isArray(s?.slots))for(const [slot,fx] of s.slots.entries()){
   if(!Number.isSafeInteger(fx?.id))continue;
   const where=slotName(p,strip,slot);
   if(first.has(fx.id))found.push({fx,where,first:first.get(fx.id)});
   else first.set(fx.id,where);
  }
 return found;
}
function repairEffectIds(p,repaired){
 const found=duplicateEffects(p);
 if(!found.length)return;
 const used=new Set();
 (function collect(value){
  if(!value||typeof value!=='object')return;
  if(Number.isSafeInteger(value.id)&&value.id<limits.ID_LIMIT)used.add(value.id);
  for(const v of Object.values(value))collect(v);
 })(p);
 let next=0;for(const id of used)next=Math.max(next,id);
 for(const {fx,where,first} of found){
  do next=next+1<limits.ID_LIMIT?next+1:1;while(used.has(next));
  used.add(next);fx.id=next;repaired.push(where+' (same ID as '+first+')');
 }
}
// A damaged file can break an assumption anywhere. The message then still says
// what is wrong for the person who opened it.
function validateDocument(...args){
 try{return validate(...args);}
 catch(error){
  if(error instanceof TypeError||error instanceof RangeError||error instanceof DOMException)
   throw new Error('Invalid Clankbox project • a part of the file is damaged',{cause:error});
  throw error;
 }
}
// Looks without recursion, so the depth of a file cannot break the look itself.
function tooDeep(value){
 let layer=[value];
 for(let depth=0;layer.length;depth++){
  if(depth>limits.MAX_DEPTH)return true;
  layer=layer.flatMap(x=>x&&typeof x==='object'?Object.values(x).filter(v=>v&&typeof v==='object'):[]);
 }
 return false;
}
// The text of a file, before anything in it is trusted.
function readDocument(text){
 let doc;
 try{doc=JSON.parse(text);}catch{throw new Error('This file is damaged or incomplete, or it is not a Clankbox song.');}
 return checkDocument(doc);
}
// The same for a song that is already read.
export function checkDocument(doc){
 if(tooDeep(doc))throw new Error('This file is damaged. Its parts lie inside each other more than '+limits.MAX_DEPTH+' levels deep, which no Clankbox song does.');
 return validateDocument(structuredClone(doc),[],[])&&doc;
}
// Pass `repaired` when opening a document. Without it a duplicate is an error.
function validate(doc,dropped=[],repaired=null){
 const check=(ok,part)=>{if(!ok)throw new Error('Invalid Clankbox project • '+part);};
 const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
 function walk(x,depth=0){
  check(depth<=limits.MAX_DEPTH,'data nested more than '+limits.MAX_DEPTH+' levels deep');
  if(typeof x==='number')check(Number.isFinite(x),'non-finite value');
  if(!x||typeof x!=='object')return;
  for(const key of Object.keys(x)){
   check(!['__proto__','prototype','constructor'].includes(key),'reserved property '+key);
   walk(x[key],depth+1);
  }
 }
 doc=migrateDocument(doc,dropped);
 walk(doc);
 if(repaired)repairEffectIds(doc.project,repaired);
 check(typeof doc.name==='string'&&doc.name.trim(),'missing project name');
 check(typeof doc.madeBy==='string'&&doc.madeBy.length>0&&doc.madeBy.length<=limits.TEXT&&typeof doc.savedBy==='string'&&doc.savedBy.length>0&&doc.savedBy.length<=limits.TEXT&&Array.isArray(doc.needs),'the build that saved it');
 const p=doc.project;
 const num=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
 const integer=(x,a,b)=>Number.isInteger(x)&&num(x,a,b);
 const id=x=>Number.isSafeInteger(x)&&x>0&&x<limits.ID_LIMIT;
 const validName=s=>typeof s==='string'&&s.length>0&&s.length<=limits.TEXT;
 // What a stretched clip remembers. How it was made is a word, so that a later version can know more of them.
 const validStretch=s=>obj(s)&&validName(s.from)&&num(s.speed,limits.STRETCH_LEAST,limits.STRETCH_MOST)&&integer(s.pitch,-limits.PITCH_MOST,limits.PITCH_MOST)&&validName(s.way)&&(s.tempo===undefined||num(s.tempo,limits.TEMPO_MIN,limits.TEMPO_MAX));
 // What a take that does not play now needs to come back as it was.
 const validTiming=t=>obj(t)&&validName(t.take)&&(t.long===undefined||num(t.long,1/limits.TAKE_LONG,limits.TAKE_LONG))&&(t.copy===undefined?t.stretch===undefined:validName(t.copy)&&validStretch(t.stretch)&&t.stretch.from===t.take);
 const color=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
 const bool=(...args)=>args.every(v=>typeof v==='boolean');
 const list=(x,n)=>Array.isArray(x)&&x.length===n;
 const ids=(items,part)=>{
  check(Array.isArray(items)&&items.every(v=>obj(v)&&id(v.id)),part);
  const set=new Set(items.map(x=>x.id));check(set.size===items.length,part+' IDs');return set;
 };
 const volume=x=>num(x.volume,0,limits.STRIP_GAIN)&&num(x.pan,-1,1)&&bool(x.mute,x.solo)&&color(x.color)&&validName(x.name);
 const pluginIdentity=x=>validName(x.pluginId)&&Number.isSafeInteger(x.pluginVersion)&&x.pluginVersion>=1;
 const validateParams=(def,values,where)=>{
  try{validateValues(def,values);}catch(error){check(false,error.message+' at '+where);}
 };
 check(integer(p.tempo,limits.TEMPO_MIN,limits.TEMPO_MAX),`tempo must be an integer from ${limits.TEMPO_MIN} to ${limits.TEMPO_MAX} BPM`);
 check(num(p.swing,0,1),'swing must be between 0 and 1');
 check(integer(p.numerator,1,limits.SIGNATURE_MAX)&&limits.DENOMINATORS.includes(p.denominator),'unsupported time signature');
 check(['pat','song'].includes(p.mode)&&bool(p.loop,p.metro)&&num(p.metroVolume,0,1)&&num(p.preview,0,1),'transport');
 const perf=p.performance;
 check(obj(perf)&&integer(perf.octave,limits.OCTAVE_MIN,limits.OCTAVE_MAX)&&num(perf.velocity,.01,1)&&bool(perf.quantize,perf.countIn),'keyboard');
 check(Array.isArray(doc.samples),'missing sample manifest');
 const sampleIds=new Set();
 for(const item of doc.samples){
  check(obj(item)&&validName(item.id)&&validName(item.name),'sample ID or name');
  check(!sampleIds.has(item.id),'duplicate sample ID '+item.id);sampleIds.add(item.id);
  if(item.size!==undefined)check(Number.isSafeInteger(item.size)&&item.size>0,'byte size of '+item.name);
  if(item.hash!==undefined)check(typeof item.hash==='string'&&/^[a-f0-9]{64}$/.test(item.hash),'SHA-256 of '+item.name);
  check(validMetadata(item),'metadata for '+item.name);
  // The reference a name and size link replaced, so the link can be undone.
  const was=item.original;
  if(was!==undefined)check(obj(was)&&validName(was.id)&&validName(was.name)&&Number.isSafeInteger(was.size)&&was.size>0,'original reference of '+item.name);
 }
 const channels=ids(p.channels,'channels'),patterns=ids(p.patterns,'patterns');
 check(channels.size>0,'at least one channel is required');
 check(patterns.has(p.pattern),'selected pattern does not exist');
 for(const c of p.channels){
  check(volume(c)&&num(c.pitch,-36,36)&&Array.isArray(c.targets)&&obj(c.app),'channel settings for channel '+c.id);
  check(c.app.arp===undefined||validArp(c.app.arp),'arpeggiator on channel '+c.id);
  check(integer(c.route,limits.MASTER,limits.LAST_INSERT),'channel '+c.id+' must route to master or Insert 1–'+limits.LAST_INSERT);
  check(pluginIdentity(c),'plugin ID or version on channel '+c.id);
  check(Array.isArray(c.macros)&&c.macros.length<=limits.MACROS,'macro count on '+c.name);
  ids(c.macros,'macros');
  for(const macro of c.macros){
   check(validName(macro.name)&&num(macro.value,0,1)&&Array.isArray(macro.mappings)&&macro.mappings.length<=limits.MAPPINGS,'macro on '+c.name);
   for(const m of macro.mappings)check(obj(m)&&validTarget(m.target)&&num(m.min,0,1)&&num(m.max,m.min,1)&&
    bool(m.invert),'mapping on '+macro.name);
  }
  const def=instrumentFor(c);
  if(!def)continue;
  check(c.type===def.id,'instrument type on channel '+c.id);
  const values=def.valueKey?c[def.valueKey]:c;
  validateParams(def,values,'channel '+c.id);
  if(def.valueKey)check(typeof c.preset==='string','preset name on '+c.name);
  if(def.capabilities.targets){
   check(c.targets.every(i=>{
    if(!channels.has(i))return false;
    const child=instrumentFor(p.channels.find(q=>q.id===i));
    return !child||child.capabilities.layerable;
   }),'layer targets');
  }
  for(const key of def.capabilities.refs)check(validName(c[key]),'sample reference on '+c.name);
  if(def.capabilities.trim){
   check(validZones(c.zones),'sample zones on '+c.name);
   check(Number.isFinite(c.loopStart)&&Number.isFinite(c.loopEnd)&&num(c.start,0,c.loopStart+1e-8)&&
    Number.isFinite(c.end)&&c.end>c.start&&c.loopEnd>c.loopStart&&c.loopEnd<=c.end+1e-8,'sampler trim points on '+c.name);
  }
 }
 for(const pat of p.patterns){
  check(validName(pat.name)&&color(pat.color)&&limits.PATTERN_LENGTHS.includes(pat.length)&&obj(pat.notes)&&obj(pat.tracks),'pattern');
  check(Object.keys(pat.tracks).length===channels.size&&Object.keys(pat.notes).length===channels.size,
   'channel entries do not match the Beat Grid in '+pat.name);
  for(const cid of channels){
   const steps=pat.tracks[cid],notes=pat.notes[cid];
   check(list(steps,pat.length),'expected '+pat.length+' steps for channel '+cid+' in '+pat.name);
   check(steps.every(s=>obj(s)&&bool(s.on)&&num(s.velocity,0,1)&&num(s.pitch,-24,24)&&num(s.chance,0,1)),'step values for channel '+cid+' in '+pat.name);
   ids(notes,'notes');
   check(notes.every(n=>integer(n.key,0,limits.MIDI_MAX)&&num(n.start,0,limits.MAX_STEPS)&&num(n.length,.000001,limits.MAX_STEPS)&&num(n.velocity,0,1)&&num(n.pan,-1,1)),'note values');
  }
 }
 check(list(p.mixer,limits.LAST_STRIP)&&obj(p.master)&&num(p.master.pitch,-12,12),'mixer');
 const strips=[p.master,...p.mixer];
 for(const [i,s] of strips.entries()){
  check(obj(s)&&s.id===i&&volume(s)&&num(s.width,0,2)&&bool(s.invert)&&list(s.slots,limits.SLOTS)&&list(s.sends,limits.SENDS)&&s.sends.every(v=>num(v,0,1))&&
   integer(s.output,0,i>=limits.FIRST_INSERT&&i<=limits.LAST_INSERT?limits.LAST_INSERT:limits.MASTER),'settings on mixer strip '+i);
  const seen=new Set([i]);let to=s.output;
  while(to){check(!seen.has(to)&&integer(to,limits.FIRST_INSERT,limits.LAST_INSERT)&&obj(strips[to]),'routing loop or missing destination on mixer strip '+i);seen.add(to);to=strips[to].output;}
  for(const [slot,fx] of s.slots.entries()){
   if(fx===null)continue;
   const location='strip '+i+', slot '+(slot+1);
   check(obj(fx)&&pluginIdentity(fx),'plugin ID or version at '+location);
   check(id(fx.id)&&obj(fx.values)&&bool(fx.bypass)&&num(fx.mix,0,1),'effect settings at '+location);
   const def=effectFor(fx);
   if(def){
    check(fx.type===def.id,'effect type at '+location);
    validateParams(def,fx.values,location);
   }
  }
 }
 const [double]=duplicateEffects(p);
 check(!double,double&&'duplicate effect ID '+double.fx.id+' at '+double.where+', already used at '+double.first);
 for(const s of strips)for(const [slot,fx] of s.slots.entries()){
  const source=fx?sidechainSource(fx):0;
  check(canSidechain(p,s.id,source),'sidechain loop from Insert '+source+' on mixer strip '+s.id+', slot '+(slot+1));
 }
 checkMappings(p);
 macroGraph(p.channels);
 const pl=p.playlist;
 check(obj(pl)&&list(pl.tracks,limits.TRACKS)&&bool(pl.useRegion)&&list(pl.region,2)&&integer(pl.region[0],0,limits.SONG_LIMIT)&&
  integer(pl.region[1],pl.region[0]+1,limits.SONG_LIMIT),'loop region');
 check(pl.tracks.every(t=>obj(t)&&validName(t.name)&&color(t.color)&&bool(t.mute,t.solo)&&integer(t.route,limits.MASTER,limits.LAST_INSERT)),'Timeline track');
 ids(pl.clips,'clips');
 for(const c of pl.clips){
  if(c.type==='automation'){
   check(integer(c.track,0,limits.TRACKS-1)&&num(c.start,0,limits.SONG_LIMIT)&&num(c.length,.000001,limits.SONG_LIMIT)&&
    (c.offset===undefined||c.offset===0),'automation clip '+c.id);
   check(validTarget(c.target),'automation target on clip '+c.id);
   check(validPoints(c.points,c.length),'automation points on clip '+c.id);
   continue;
  }
  check(integer(c.track,0,limits.TRACKS-1)&&(c.type==='audio'?num:integer)(c.start,0,limits.SONG_LIMIT)&&num(c.offset,0,limits.SONG_LIMIT)&&num(c.length,.000001,limits.SONG_LIMIT),'invalid track, start, offset or length for clip '+c.id);
  if(c.type==='pattern')check(patterns.has(c.patternId)&&Number.isInteger(c.length)&&Number.isInteger(c.offset),'missing pattern or non-integer steps on clip '+c.id);
  else check(c.type==='audio'&&(c.takes===undefined||Array.isArray(c.takes)&&c.takes.length<=limits.TAKES_MOST&&c.takes.every(validName))&&(c.stretch===undefined||validStretch(c.stretch))&&(c.timing===undefined||Array.isArray(c.timing)&&c.timing.length<=limits.TAKES_MOST+1&&c.timing.every(validTiming))&&validName(c.sampleId)&&validName(c.name)&&bool(c.syncTempo)&&num(c.sourceBpm,limits.TEMPO_MIN,limits.TEMPO_MAX)&&(!c.follow||id(c.follow))&&c.length*p.tempo/(limits.STEP_TIME*(c.syncTempo?clamp(p.tempo/c.sourceBpm,limits.CLIP_MIN_RATE,limits.CLIP_MAX_RATE):1))<=limits.SONG_LIMIT,'invalid audio reference or original tempo on clip '+c.id);
 }
 return doc;
}
export {projectMigrations,migrateDocument,readDocument,validateDocument};
