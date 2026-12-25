// What a song has in common with a blank one is left out of its link, and put back when the
// link is read. docs/FORMAT.md has the rules. They belong to packing 1 and stay as they are.
import * as limits from './limits.js';
import base from './link-base.js';

const isObject=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
// A stranger's link may name anything, also things that every object has.
const own=(o,key)=>isObject(o)&&Object.hasOwn(o,key)?o[key]:undefined;
function same(a,b){
 if(a===b)return true;
 if(Array.isArray(a))return Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>same(v,b[i]));
 if(!isObject(a)||!isObject(b))return false;
 const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&same(a[k],b[k]));
}
const GONE='-',FIELDS=['id','key','start','length','velocity','pan'];
const size=new Map(),weigh=v=>{if(!isObject(v))return 8;if(!size.has(v))size.set(v,JSON.stringify(v).length);return size.get(v);};
const stepOn={...base.step,on:true},stepSize=JSON.stringify(base.step).length+1;

// What a part of the song is put against, by its place. `v` is the part, whole or as in the link.
const at=(...names)=>['','project',...names].join('/');
const places={
 [at('channels','*')]:v=>own(base.channels,own(v,'type')),
 [at('patterns','*')]:()=>base.pattern,
 [at('mixer','*','slots','*')]:v=>own(base.effects,own(v,'type')),
 [at('master','slots','*')]:v=>own(base.effects,own(v,'type')),
 [at('playlist','clips','*')]:v=>own(base.clips,own(v,'type'))
};
const PATTERN=at('patterns','*'),TRACKS=PATTERN+'/tracks',NOTES=PATTERN+'/notes';
const against=(place,v,other)=>Object.hasOwn(places,place)&&isObject(v)?places[place](v):other;

/* Taking apart */
function less(v,other,place=''){
 other=against(place,v,other);
 if(Array.isArray(v))return v.map((item,i)=>less(item,Array.isArray(other)?other[i]:undefined,place+'/*'));
 if(!isObject(v))return v;
 const from=isObject(other)?other:{},out=[],gone=Object.keys(from).filter(k=>!Object.hasOwn(v,k));
 for(const [k,item] of Object.entries(v)){
  const with_=own(from,k);
  // The type says what the part is put against, so it is always there.
  if(with_!==undefined&&same(item,with_)&&!(k==='type'&&Object.hasOwn(places,place)))continue;
  out.push([k[0]===GONE?GONE+k:k,less(item,with_,place+'/'+k)]);
 }
 if(gone.length)out.push([GONE,gone]);
 return Object.fromEntries(out);
}
function rows(pattern,channels){
 const {length}=pattern,tracks={},notes={},ids=new Set(channels.map(c=>String(c.id)));
 const gone=o=>[...ids].filter(id=>!Object.hasOwn(o,id));
 for(const [id,track] of Object.entries(pattern.tracks)){
  if(!ids.has(id)||track.length!==length||track.some(s=>!isObject(s))){tracks[id]=track;continue;}
  const row=Object.fromEntries(track.flatMap((s,i)=>same(s,base.step)?[]:[[i,less(s,stepOn)]]));if(Object.keys(row).length)tracks[id]=row;
 }
 for(const [id,list] of Object.entries(pattern.notes)){
  if(ids.has(id)&&!list.length)continue;
  if(!list.length||list.some(n=>!same(Object.keys(n).sort(),[...FIELDS].sort())||!Number.isSafeInteger(n.id))){notes[id]=list;continue;}
  const columns={};
  for(const f of FIELDS){
   const values=list.map(n=>n[f]);
   if(f==='id')columns.id=values.map((v,i)=>i?v-values[i-1]:v);
   else if(!values.every(v=>v===base.note[f]))columns[f]=values.every(v=>v===values[0])?values[0]:values;
  }
  notes[id]=columns;
 }
 if(gone(pattern.tracks).length)tracks[GONE]=gone(pattern.tracks);if(gone(pattern.notes).length)notes[GONE]=gone(pattern.notes);
 return {tracks,notes};
}
export function takeApart(song){
 const {project}=song,parts=less({...song,project:{...project,patterns:[]}},base.song);
 parts.project??={};
 parts.project.patterns=project.patterns.map(p=>{
  const {tracks,notes,...rest}=p,row=rows(p,project.channels),out=less({...rest,tracks:{},notes:{}},base.pattern,PATTERN);
  for(const key of ['tracks','notes'])if(Object.keys(row[key]).length)out[key]=row[key];
  return out;
 });
 // Nobody else reads what we cannot read back.
 if(!same(putTogether(JSON.parse(JSON.stringify(parts))),song))throw new Error('This song cannot go into a link. Use Save to file.');
 return parts;
}

/* Putting together. Throws an error with `large` when a link grows beyond any song. */
export function putTogether(parts){
 let left=limits.LINK_BYTES;
 const spend=n=>{left-=n;if(left<0)throw Object.assign(new Error('too large'),{large:true});};
 const broken=()=>{throw new Error('broken');};
 const copy=v=>{spend(weigh(v));return structuredClone(v);};
 function join(v,other,place=''){
  other=against(place,v,other);
  if(Array.isArray(v))return v.map((item,i)=>join(item,Array.isArray(other)?other[i]:undefined,place+'/*'));
  if(!isObject(v))return v;
  const from=isObject(other)?other:{},gone=new Set(own(v,GONE)??[]),out=new Map();
  for(const k of Object.keys(from))if(!gone.has(k)&&!Object.hasOwn(v,k)&&!Object.hasOwn(v,GONE+k))out.set(k,copy(from[k]));
  for(const [k,item] of Object.entries(v)){
   if(k===GONE)continue;
   const name=k[0]===GONE?k.slice(1):k,here=place+'/'+name;
   out.set(name,here===TRACKS||here===NOTES?item:join(item,own(from,name),here));
  }
  // Unlike an assignment, this makes __proto__ a field like any other. The checks of a song file refuse it.
  return Object.fromEntries(out);
 }
 const song=join(parts,base.song),project=own(song,'project'),patterns=own(project,'patterns'),channels=own(project,'channels');
 if(!Array.isArray(patterns)||!Array.isArray(channels))broken();
 const ids=channels.map(c=>String(own(c,'id')));
 for(const p of patterns){
  if(!isObject(p))broken();
  const length=own(p,'length'),{tracks,notes}=p;if(!Number.isInteger(length)||length<1||length>limits.MAX_STEPS||!isObject(tracks)||!isObject(notes))broken();
  const blank=()=>{spend(length*stepSize);return Array.from({length},()=>({...base.step}));};
  const all=(row,make)=>{
   const gone=new Set(own(row,GONE)??[]),out=new Map();
   for(const id of ids)if(!gone.has(id)&&!Object.hasOwn(row,id))out.set(id,make(id));
   for(const [id,v] of Object.entries(row))if(id!==GONE)out.set(id,make(id,v));
   return Object.fromEntries(out);
  };
  p.tracks=all(tracks,(id,v)=>{
   if(!isObject(v))return v??blank();
   const list=blank();for(const [i,s] of Object.entries(v)){if(!/^\d+$/.test(i)||i>=length)broken();list[i]=join(s,stepOn);}return list;
  });
  p.notes=all(notes,(id,v)=>{
   if(!isObject(v))return v??[];
   let last=0;if(!Array.isArray(v.id))broken();
   return v.id.map((by,i)=>{spend(80);const n={id:last+=by};for(const f of FIELDS.slice(1)){const c=own(v,f);n[f]=c===undefined?base.note[f]:Array.isArray(c)?c[i]:c;}return n;});
  });
 }
 return song;
}
