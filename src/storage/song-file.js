import * as limits from '../core/limits.js';
import {SONG_SIGNATURE} from '../environment.js';
import {checkDocument} from '../core/validation.js';
import {metadata,validMetadata} from '../core/sounds.js';
import {starter} from '../core/starter.js';
import {hashAudio,itemId,library,pack,peaksFor,sizeLabel} from './library.js';

// A song together with its own sounds, laid out like a library backup, with a
// checksum before the index. docs/FORMAT.md describes every byte.
const HEAD=76,HASH=/^[a-f0-9]{64}$/;
const DAMAGED='This file is damaged or incomplete, so nothing was opened. Ask for it again.';
const tooLarge=()=>'It is larger than '+sizeLabel(limits.SONG_FILE)+', the most a song with sounds may have.';
const damaged=()=>new Error(DAMAGED);
const decodedBytes=item=>item.duration*48000*item.channels*4;
export const isSongFile=async file=>file.size>=8&&await file.slice(0,8).text()===SONG_SIGNATURE;

// A library can hold the same sound under two IDs. A file holds it once.
const once=items=>[...new Map(items.map(item=>[item.hash,item])).values()];

// The sounds of a song that are not built in: those that lie here, and the names of the others.
export async function songSounds(doc){
 const here=[],missing=[];
 for(const ref of doc.samples){
  if(starter.has(ref.id))continue;
  const item=await library.ensureHash(ref.id).catch(()=>null);
  // Without its storage the browser still plays a sound but has no file of it.
  if(!item?.hash||ref.hash&&ref.hash!==item.hash||!library.db&&!library.temporary.has(ref.id))missing.push(ref.name);else here.push(item);
 }
 return {here,missing,size:once(here).reduce((n,item)=>n+item.size,0)};
}
export async function buildSong(source,told=null){
 const doc=structuredClone(source),{here,missing}=await songSounds(doc),items=[],files=[];
 // A sound that went away since the window named them is a reason to ask again.
 if(told&&missing.some(name=>!told.includes(name)))throw Object.assign(new Error('A sound of this song is gone.'),{gone:true});
 if(once(here).reduce((n,item)=>n+decodedBytes(item),0)>limits.SONG_DECODED)throw new Error('Its sounds are too long to open together in a browser.');
 for(const item of here){
  const file=await library.original(item.id),ref=doc.samples.find(s=>s.id===item.id);
  ref.hash=item.hash;ref.size=file.size;
  // Another entry with this hash finds the same sound when the file is opened.
  if(items.some(i=>i.hash===item.hash))continue;
  items.push({id:item.id,hash:item.hash,size:file.size,mime:item.mime||'',...metadata(ref)});files.push(file);
 }
 const blob=await pack(SONG_SIGNATURE,{version:1,song:doc,items},files,true);
 if(blob.size>limits.SONG_FILE)throw new Error(tooLarge());
 return blob;
}
// Checks all of it and changes nothing. Gives the song, and each sound with what the library keeps of it.
export async function readSong(file){
 if(file.size>limits.SONG_FILE)throw new Error(tooLarge());
 const head=new Uint8Array(await file.slice(0,HEAD).arrayBuffer());
 if(head.length<HEAD)throw damaged();
 const size=new DataView(head.buffer).getUint32(8,true),end=HEAD+size;
 if(end>file.size)throw damaged();
 if(size>limits.MANIFEST_BYTES)throw new Error('Its description is too large.');
 const json=file.slice(HEAD,end);
 if(await hashAudio(json)!==String.fromCharCode(...head.subarray(12)))throw damaged();
 let index;try{index=JSON.parse(await json.text());}catch{throw damaged();}
 if(Number.isInteger(index?.version)&&index.version>1)throw new Error('It was saved by a newer Clankbox. Get the newest one, then open it again.');
 if(index?.version!==1||!Array.isArray(index.items))throw damaged();
 if(index.items.length>limits.SONG_SOUNDS)throw new Error('It holds more than '+limits.SONG_SOUNDS+' sounds.');
 const doc=checkDocument(index.song),refs=new Map((doc.samples??[]).map(s=>[s.id,s])),ids=new Set(),hashes=new Set();
 let cursor=end;
 const text=(s,most)=>typeof s==='string'&&s.length<=most;
 const parts=index.items.map(item=>{
  if(!item||!text(item.id,limits.TEXT)||!text(item.name,limits.TEXT)||!item.name.trim()||!text(item.mime,limits.MIME_LENGTH)||
   !HASH.test(item.hash)||refs.get(item.id)?.hash!==item.hash||ids.has(item.id)||hashes.has(item.hash)||starter.has(item.id)||
   !Number.isSafeInteger(item.size)||item.size<=0||cursor+item.size>file.size||!validMetadata(item))throw damaged();
  ids.add(item.id);hashes.add(item.hash);
  return {item,from:cursor,to:cursor+=item.size};
 });
 if(cursor!==file.size)throw damaged();
 // One at a time, so that only the sounds themselves stay in memory.
 const sounds=[];let decoded=0;
 for(const {item,from,to} of parts){
  // The type only says what the file was called. Nothing here may pass as a page.
  const blob=new Blob([await file.slice(from,to).arrayBuffer()],{type:/^(audio|video)\//.test(item.mime)?item.mime:''});
  if(await hashAudio(blob)!==item.hash)throw damaged();
  const sound={blob,id:item.id,hash:item.hash,info:metadata(item)};
  if(!await library.findHash(item.hash,item.size)){
   const audio=await library.decode(blob).catch(()=>{throw new Error('Its sound “'+item.name+'” is not audio that this browser can play, so nothing was opened.');});
   decoded+=audio.length*audio.numberOfChannels*4;
   if(decoded>limits.SONG_DECODED)throw new Error('Its sounds are too long to open together in a browser.');
   Object.assign(sound,{audio,about:{duration:audio.duration,channels:audio.numberOfChannels,peaks:peaksFor(audio,limits.THUMBNAIL)}});
  }
  sounds.push(sound);
 }
 return {doc,sounds};
}
// All sounds that are not here yet, or none. Gives a function that takes exactly those out again.
export async function addSounds(sounds){
 const fresh=[];
 for(const s of sounds){
  if(await library.findHash(s.hash,s.blob.size))continue;
  const audio=s.audio??await library.decode(s.blob);
  // An ID that means something else here stays with it. The song finds its sound by the hash.
  const free=/^[a-f0-9]{32}$/.test(s.id)&&!library.index.has(s.id)&&!(library.db&&await library.read('aliases',s.id));
  const id=free?s.id:itemId();
  fresh.push({id,blob:s.blob,audio,item:{id,hash:s.hash,...s.info,name:s.info.name.trim().slice(0,limits.SAMPLE_NAME),folder:'Projects',size:s.blob.size,date:Date.now(),
   favorite:false,mime:s.blob.type,...(s.about??{duration:audio.duration,channels:audio.numberOfChannels,peaks:peaksFor(audio,limits.THUMBNAIL)})}});
 }
 const undo=async()=>{
  if(!fresh.length)return;
  if(library.db)await library.write(['samples','originals','aliases'],s=>{for(const {id} of fresh)for(const store of ['samples','originals','aliases'])s(store).delete(id);});
  for(const {id} of fresh){library.index.delete(id);library.cache.delete(id);library.temporary.delete(id);}
 };
 undo.count=fresh.length;
 if(!fresh.length)return undo;
 if(library.db){
  const need=fresh.reduce((n,s)=>n+s.blob.size,0),{quota,usage}=await navigator.storage?.estimate?.().catch(()=>({}))??{};
  const full=()=>new Error('This song’s sounds need '+sizeLabel(need)+', more than this browser has left for Clankbox. Nothing was opened. Free some space, then try again.');
  if(quota-usage<need)throw full();
  await library.write(['samples','originals','aliases'],s=>{
   for(const {id,item,blob} of fresh){s('aliases').add({hash:item.hash,size:item.size},id);s('samples').add(item,id);s('originals').add(blob,id);}
  }).catch(error=>{throw error?.name==='QuotaExceededError'?full():error;});
 }else for(const {id,blob} of fresh)library.temporary.set(id,blob);
 for(const {id,item,audio} of fresh){library.index.set(id,item);library.cache.set(id,{normal:audio,reverse:null});}
 return undo;
}
