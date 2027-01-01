import * as limits from '../core/limits.js';
import {count} from '../startup.js';
import {Project,sampleRefs} from '../core/project.js';
import {pad} from '../core/math.js';
import {encodeWav,yieldUI} from '../engine/export.js';
import {metadata,validMetadata} from '../core/sounds.js';
import {unknownSound} from '../core/format.js';
import {missingPlugins} from '../core/registry.js';
import {BANK_SIGNATURE,LEGACY_BANK_SIGNATURE,databaseName} from '../environment.js';
import {factoryPCM,starter} from '../core/starter.js';
import {engine} from '../engine/audio-engine.js';

// Host callbacks are connected before any graph or database is opened.
let libraryStatus,updateStorageNotice,storageState,noteLibraryChange,commitEdit;
function connectLibrary(host){
 ({libraryStatus,updateStorageNotice,storageState,noteLibraryChange,commitEdit}=host);
}
// Keep metadata separate from the audio bytes. Opening a large library only reads
// its index. Decoded PCM is cached for rack channels and recent auditions.
const sampleFolders=['My Samples','Loops','One-Shots','Presets','Projects'];
const itemId=()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('');
const sizeLabel=n=>n>=limits.MiB?(n/limits.MiB).toFixed(1)+' MB':n>=1024?(n/1024).toFixed(1)+' KB':n+' B';
const timeLabel=t=>t<60?t.toFixed(2)+' s':Math.floor(t/60)+':'+pad(Math.floor(t%60));
// Display only. MIDI 60 is C5.
const noteName=n=>['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][n%12]+Math.floor(n/12);
function peaksFor(buffer,bins){
 const peaks=new Float32Array(bins);
 for(let ch=0;ch<buffer.numberOfChannels;ch++){
  const data=buffer.getChannelData(ch);
  for(let x=0;x<bins;x++){
   const from=Math.floor(x*data.length/bins),to=Math.max(from+1,Math.floor((x+1)*data.length/bins));
   let max=peaks[x];
   for(let i=from;i<to;i++)max=Math.max(max,Math.abs(data[i]));
   peaks[x]=max;
  }
 }
 return peaks;
}
// Library entry IDs remain stable for bank imports and v1 projects. SHA-256
// identifies the original bytes, independently of filename and device sample rate.
// SHA-256 over original file bytes. The fallback processes 512-bit blocks
// in big-endian order and yields periodically on large files.
async function sha256JS(bytes){
 const K=new Uint32Array([
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
 ]);
 const h=new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
 const data=new Uint8Array(Math.ceil((bytes.length+9)/64)*64),view=new DataView(data.buffer);
 data.set(bytes);data[bytes.length]=128;
 view.setUint32(data.length-8,Math.floor(bytes.length/536870912));view.setUint32(data.length-4,bytes.length*8);
 const w=new Uint32Array(64),rot=(v,n)=>(v>>>n)|(v<<(32-n));
 for(let offset=0;offset<data.length;offset+=64){
  if(offset&&offset%524288===0)await yieldUI();
  for(let i=0;i<16;i++)w[i]=view.getUint32(offset+4*i);
  for(let i=16;i<64;i++){
   const x=w[i-15],y=w[i-2];
   w[i]=w[i-16]+(rot(x,7)^rot(x,18)^(x>>>3))+w[i-7]+(rot(y,17)^rot(y,19)^(y>>>10));
  }
  let [a,b,c,d,e,f,g,z]=h;
  for(let i=0;i<64;i++){
   const t=z+(rot(e,6)^rot(e,11)^rot(e,25))+((e&f)^(~e&g))+K[i]+w[i];
   const u=(rot(a,2)^rot(a,13)^rot(a,22))+((a&b)^(a&c)^(b&c));
   z=g;g=f;f=e;e=(d+t)>>>0;d=c;c=b;b=a;a=(t+u)>>>0;
  }
  h[0]+=a;h[1]+=b;h[2]+=c;h[3]+=d;h[4]+=e;h[5]+=f;h[6]+=g;h[7]+=z;
 }
 return Array.from(h,v=>v.toString(16).padStart(8,'0')).join('');
}
async function hashAudio(blob){
 const bytes=await blob.arrayBuffer();
 if(!crypto.subtle)return sha256JS(new Uint8Array(bytes));
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
}
function sampleDescriptor(item,from={}){
 const {id,size,hash,original}=item;
 return {...unknownSound(from),id,...metadata(item),...(size?{size}:{}),...(hash?{hash}:{}),...(original?{original}:{})};
}
// "unknown" in a song only says that nobody was asked. What the library knows about the same sound counts.
const credited=s=>{const mine=s.licence==='unknown'&&library.item(s.id);return mine&&(!s.hash||mine.hash===s.hash)?{...s,licence:mine.licence}:s;};
function projectSamples(data,known=data.samples||[]){
 const previous=new Map(known.map(s=>[s.id,s]));
 const ids=sampleRefs(data);
 // Opaque plugins may hold references in fields this build cannot interpret.
 if(missingPlugins(data).length)for(const id of previous.keys())ids.add(id);
 return [...ids].map(id=>{
  const old=previous.get(id),item=library.item(id);
  if(old?.hash&&item?.hash!==old.hash)return sampleDescriptor(old,old);
  // A project can carry different attribution from a local copy of the audio.
  return credited(sampleDescriptor(old?{...item,...old}:item||{id,name:id},old));
 });
}
// The browser closes the storage of a page when its data is cleared.
export const STORAGE_GONE='The browser’s storage for Clankbox is gone, for example because its site data was cleared. Use Save to file to keep this song, then reload.';
const inStorage=(db,...args)=>{
 try{return db.transaction(...args);}
 catch(error){
  if(db&&error.name!=='InvalidStateError')throw error;
  throw Object.assign(new Error(STORAGE_GONE),{name:'StorageGone'});
 }
};
class LibraryStorage{
 constructor(){
  this.index=new Map();this.folders=new Set(sampleFolders);this.cache=new Map();
  this.hashing=new Map();this.removing=new Set();this.hashStatus='';
  this.pending=new Map();this.temporary=new Map();this.db=null;
  this.opened=new Promise(done=>{this.isOpen=done;});
 }
 async open(){
  try{
   this.db=await new Promise((resolve,reject)=>{
    let blocked=false;
    const request=indexedDB.open(databaseName,5);
    request.onupgradeneeded=()=>{
     for(const name of ['samples','originals','folders','presets','projects','sessions','aliases','settings']){
      if(!request.result.objectStoreNames.contains(name))request.result.createObjectStore(name);
     }
    };
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>{blocked=true;reject(new Error('Close other Clankbox tabs, then refresh to upgrade library storage.'));};
    request.onsuccess=()=>{if(blocked)request.result.close();else resolve(request.result);};
   });
   this.db.onversionchange=()=>{this.db.close();this.db=null;this.warning='Database changed. Reload to resume saving.';libraryStatus();updateStorageNotice();};
   this.db.onclose=()=>{this.db=null;this.warning=STORAGE_GONE;libraryStatus();updateStorageNotice();};
   await this.readIndex();
  }catch(error){
   this.db?.close();this.db=null;
   this.warning=error.message?.startsWith('Close other Clankbox')?error.message:
    'Storage unavailable. Samples are temporary. Try localhost or enable site storage.';
  }
  this.isOpen();
 }

 async readIndex(){
  const [items,folders]=await Promise.all(['samples','folders'].map(store=>this.read(store)));
  this.index.clear();
  for(const folder of folders)this.folders.add(folder);
  for(const item of items){this.index.set(item.id,{...item,...metadata(item)});this.folders.add(item.folder);}
 }
 item(id){return this.index.get(id)??starter.get(id);}
 sounds(){return [...this.index.values(),...starter.values()];}
 async ensureHash(id){
  const item=this.item(id);
  if(!item||item.hash)return item;
  if(starter.has(id)){await this.original(id);return item;}
  if(!this.hashing.has(id)){
   const work=(async()=>{
    const blob=await this.original(id),hash=await hashAudio(blob);
    const current=this.index.get(id);
    if(!current||this.removing.has(id))return;
    const next={...current,hash,size:blob.size};
    if(this.db&&!storageState.blocked)await this.write(['samples','aliases'],s=>{
     s('samples').put(next,id);s('aliases').put({hash,size:blob.size},id);
    });
    if(this.index.has(id)&&!this.removing.has(id))this.index.set(id,next);
    return this.index.get(id);
   })().finally(()=>this.hashing.delete(id));
   this.hashing.set(id,work);
  }
  return this.hashing.get(id);
 }
 async upgradeHashes(){
  const old=[...this.index.values()].filter(item=>!item.hash);
  let failed=0;
  for(const [i,item] of old.entries()){
   this.hashStatus='Checking sample hashes · '+(i+1)+' / '+old.length;libraryStatus();
   await yieldUI();
   try{await this.ensureHash(item.id);}catch{failed++;}
  }
  this.hashStatus='';
  if(failed)this.warning=failed+' sample(s) could not be hashed. Restore their original files.';
  libraryStatus();
 }
 async findHash(hash,size){
  for(const item of this.index.values())if(item.hash===hash)return item;
  for(const item of this.index.values()){
   if(item.hash||(size&&item.size!==size))continue;
   try{const found=await this.ensureHash(item.id);if(found?.hash===hash)return found;}catch{}
  }
 }
 async resolve(ref){
  const direct=await this.ensureHash(ref.id);
  if(direct?.hash&&(!ref.hash||direct.hash===ref.hash))return {item:direct};
  const alias=!ref.hash&&this.db?await this.read('aliases',ref.id):null;
  const hash=ref.hash||alias?.hash,size=ref.size||alias?.size;
  if(hash){
   const match=await this.findHash(hash,size);
   if(match)return {item:match,method:'SHA-256'};
  }
  // A known hash that finds nothing means different audio, whatever its name.
  if(!hash&&size){
   const name=ref.name.normalize().toLowerCase();
   const matches=[...this.index.values()].filter(x=>x.size===size&&x.name.normalize().toLowerCase()===name);
   if(matches.length===1)return {item:await this.ensureHash(matches[0].id),method:'name and size'};
  }
  return {};
 }
 read(store,id){
  return new Promise((resolve,reject)=>{
   const dbStore=inStorage(this.db,store).objectStore(store);
   const req=id===undefined?dbStore.getAll():dbStore.get(id);
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
 }
 // Every record with its key. A damaged one may not say its own.
 entries(store){
  return new Promise((resolve,reject)=>{
   const tx=inStorage(this.db,store),from=tx.objectStore(store),keys=from.getAllKeys(),values=from.getAll();
   tx.oncomplete=()=>resolve(keys.result.map((key,i)=>[key,values.result[i]]));tx.onerror=tx.onabort=()=>reject(tx.error);
  });
 }
 write(stores,apply){
  if(storageState.blocked)return Promise.reject(new Error('Another tab saves in the browser, so this tab can’t.'));
  return new Promise((resolve,reject)=>{
   const tx=inStorage(this.db,stores,'readwrite');
   tx.oncomplete=()=>resolve();
   tx.onabort=()=>reject(tx.error||new Error('Storage write cancelled.'));
   try{apply(name=>tx.objectStore(name));}
   catch(error){tx.abort();reject(error);}
  });
 }
 async folder(name){
  if(this.folders.has(name))return;
  if(this.db)await this.write(['folders'],s=>s('folders').put(name,name));
  this.folders.add(name);
 }
 async original(id){
  if(starter.has(id)){
   const item=starter.get(id);
   // Use the existing WAV encoder. Only a recipe is shipped or saved.
   if(!this.temporary.has(id)){
    const started=performance.now(),pcm=factoryPCM(item);
    count('Starter sounds made',performance.now()-started);
    const task=encodeWav(pcm,16).then(async blob=>{
     item.hash=await hashAudio(blob);return blob;
    }).catch(error=>{this.temporary.delete(id);throw error;});
    this.temporary.set(id,task);
   }
   return this.temporary.get(id);
  }
  const blob=this.temporary.get(id)||(this.db&&await this.read('originals',id));
  if(!blob?.size)throw new Error('Original audio is missing. Reimport it or restore a backup.');
  return blob;
 }
 async decode(blob){
  if(!blob.size)throw new Error('This file is empty.');
  let buffer;
  try{buffer=await engine.ctx.decodeAudioData(await blob.arrayBuffer());}
  catch{throw new Error('Audio could not be decoded. Try a valid PCM WAV or MP3.');}
  if(!buffer?.length||!buffer.numberOfChannels||!(buffer.duration>0))throw new Error('This recording contains no audio.');
  return buffer;
 }
 remember(id,buffer){
  this.cache.delete(id);this.cache.set(id,{normal:buffer,reverse:null});this.evict(id);
  return buffer;
 }
 evict(keep){
  const active=sampleRefs(Project);
  active.add(keep);
  let bytes=0;
  for(const [id,entry] of [...this.cache].reverse()){
   if(active.has(id))continue;
   bytes+=entry.normal.length*entry.normal.numberOfChannels*4*(entry.reverse?2:1);
   if(bytes>limits.CACHE_BYTES||this.cache.size>active.size+limits.CACHE_ITEMS)this.cache.delete(id);
  }
 }
 async load(id){
  const cached=this.cache.get(id);
  if(cached){this.cache.delete(id);this.cache.set(id,cached);return cached.normal;}
  if(!this.item(id))throw new Error('Sample is no longer available.');
  if(!this.pending.has(id)){
   const task=this.original(id).then(blob=>this.decode(blob)).then(buffer=>{
    if(!this.item(id))throw new Error('Sample was removed while loading.');
    return this.remember(id,buffer);
   }).finally(()=>this.pending.delete(id));
   this.pending.set(id,task);
  }
  return this.pending.get(id);
 }
 reversed(id){
  const entry=this.cache.get(id);
  if(!entry.reverse){
   const src=entry.normal,rev=engine.ctx.createBuffer(src.numberOfChannels,src.length,src.sampleRate);
   for(let ch=0;ch<src.numberOfChannels;ch++){
    const data=rev.getChannelData(ch);data.set(src.getChannelData(ch));data.reverse();
   }
   entry.reverse=rev;
  }
  return entry.reverse;
 }
 async add(blob,info){
  const hash=await hashAudio(blob);
  if(info.hash&&info.hash!==hash)throw new Error('Sample checksum mismatch in backup.');
  const duplicate=await this.findHash(hash,blob.size);
  if(duplicate){
   if(info.id&&info.id!==duplicate.id&&this.db&&!this.index.has(info.id)){
    await this.write(['aliases'],s=>s('aliases').put({hash,size:blob.size,target:duplicate.id},info.id));
   }
   return duplicate;
  }
  const audio=await this.decode(blob);
  const id=info.id||itemId();
  const item={id,hash,...metadata(info),name:info.name.trim().slice(0,limits.SAMPLE_NAME)||'Untitled sample',folder:info.folder,
   duration:audio.duration,size:blob.size,date:info.date||Date.now(),favorite:!!info.favorite,
   mime:blob.type,peaks:peaksFor(audio,limits.THUMBNAIL),channels:audio.numberOfChannels};
  if(this.db){
   await this.write(['samples','originals','folders','aliases'],s=>{
    s('aliases').put({hash,size:blob.size},id);
    s('samples').add(item,id);
    s('originals').add(blob,id);
    s('folders').put(item.folder,item.folder);
   });
  }else this.temporary.set(id,blob);
  this.folders.add(item.folder);this.index.set(id,item);this.remember(id,audio);
  await noteLibraryChange();
  return item;
 }
 async edit(id,changes){
  if(!this.index.has(id))throw new Error('Sample no longer exists.');
  const item={...this.index.get(id),...changes};
  if(!validMetadata(item))throw new Error('Check the sample credits, tags and root note.');
  if(this.db)await this.write(['samples'],s=>s('samples').put(item,id));
  this.index.set(id,item);
  if(Object.keys(changes).some(key=>Object.hasOwn(metadata(item),key))){
   const ref=Project.samples.find(s=>s.id===id);
   if(ref&&(!ref.hash||ref.hash===item.hash)){
    for(const [key,value] of Object.entries(metadata(item)))if(Object.hasOwn(changes,key))ref[key]=value;
    commitEdit('Update project sample credits');
   }
   await noteLibraryChange();
  }
 }
 // Someone said that they made these sounds. It counts at once, also where nothing can be stored.
 async own(ids){
  const items=ids.map(id=>({...this.index.get(id),licence:'own'}));for(const item of items)this.index.set(item.id,item);
  if(this.db&&!storageState.blocked)await this.write(['samples'],s=>{for(const item of items)s('samples').put(item,item.id);});
 }
 // Saved work that needs this sound. Its ID, a second ID for the same bytes or
 // its hash can name it. Files from before hashes also match by name and size.
 async usedBy(id){
  const item=this.item(id);
  if(!this.db||!item)return [];
  const names=[id,...(item.hash?[item.hash]:[])];
  await new Promise((resolve,reject)=>{
   const cursor=this.db.transaction('aliases').objectStore('aliases').openCursor();
   cursor.onerror=()=>reject(cursor.error);
   cursor.onsuccess=()=>{
    const record=cursor.result;if(!record)return resolve();
    if(record.value.target===id||item.hash&&record.value.hash===item.hash)names.push(record.key);
    record.continue();
   };
  });
  const same=s=>!s?.hash&&s?.size===item.size&&typeof s.name==='string'&&!this.item(s.id)&&
   s.name.normalize().toLowerCase()===item.name.normalize().toLowerCase();
  const uses=doc=>{const text=JSON.stringify(doc)??'';return names.some(n=>text.includes(JSON.stringify(n)))||!!doc?.samples?.some?.(same);};
  const [projects,sessions,presets]=await Promise.all(['projects','sessions','presets'].map(store=>this.read(store)));
  // A damaged record counts too, as long as it names the sound.
  const part=r=>r?.doc??r,called=r=>r?.doc?.name??'damaged';
  return [...projects.filter(r=>uses(part(r))).map(r=>'Project · '+called(r)),
   ...sessions.filter(r=>uses(part(r))).map(r=>'Recovery copy · '+called(r)+' · '+new Date(r?.updated).toLocaleString()),
   ...presets.filter(uses).map(r=>(r.pluginId==='drumPads'?'Drum pads kit · ':'Preset · ')+r.name)];
 }
 async remove(id){
  if(sampleRefs(Project).has(id))throw new Error('Remove or replace this sound in the Beat Grid and Timeline before deleting it.');
  this.removing.add(id);
  try{
   if(this.db)await this.write(['samples','originals','aliases'],s=>{
    s('samples').delete(id);s('originals').delete(id);
    const cursor=s('aliases').openCursor();
    cursor.onsuccess=()=>{
     const record=cursor.result;if(!record)return;
     if(record.key===id||record.value.target===id)record.delete();
     record.continue();
    };
   });
   this.index.delete(id);this.cache.delete(id);this.temporary.delete(id);
   updateStorageNotice();
  }finally{this.removing.delete(id);}
 }
}
const library=new LibraryStorage();
// `checked` puts the SHA-256 of the JSON, as 64 letters, between its length and itself.
async function pack(signature,index,files,checked=false){
 const json=new Blob([JSON.stringify(index)]),length=new DataView(new ArrayBuffer(4));length.setUint32(0,json.size,true);
 return new Blob([signature,length.buffer,...(checked?[await hashAudio(json)]:[]),json,...files],{type:'application/octet-stream'});
}
// A portable bank has a fixed signature, a little-endian JSON byte count,
// a UTF-8 index and the unmodified blobs in index order. No base64 expansion.
async function buildBank(){
 const files=[],items=[];
 for(const item of [...library.index.values()]){
  const {peaks,...metadata}=item;
  const file=await library.original(item.id);
  items.push(metadata);files.push(file);
 }
 return pack(BANK_SIGNATURE,{version:1,folders:[...library.folders],items},files);
}
async function parseBank(file){
 const error=()=>new Error('Invalid or incomplete Clankbox library backup.');
 if(file.size<12||![BANK_SIGNATURE,LEGACY_BANK_SIGNATURE].includes(await file.slice(0,8).text()))throw error();
 const size=new DataView(await file.slice(8,12).arrayBuffer()).getUint32(0,true);
 let cursor=12+size,manifest;
 if(cursor>file.size||size>limits.MANIFEST_BYTES)throw error();
 try{manifest=JSON.parse(await file.slice(12,cursor).text());}catch{throw error();}
 const validText=s=>typeof s==='string'&&s.trim().length>0&&s.length<=limits.TEXT;
 if(manifest?.version!==1||!Array.isArray(manifest.items)||!Array.isArray(manifest.folders)||
    !manifest.folders.every(validText))throw error();
 const ids=new Set();
 const entries=manifest.items.map(item=>{
  if(!item||typeof item.id!=='string'||!/^[a-f0-9]{32}$/.test(item.id)||ids.has(item.id)||
     !validText(item.name)||!validText(item.folder)||!Number.isSafeInteger(item.size)||item.size<=0||
     cursor+item.size>file.size||(item.tags!==undefined&&(!Array.isArray(item.tags)||!item.tags.every(validText)))||
     !Number.isFinite(item.date)||typeof item.mime!=='string'||item.mime.length>limits.MIME_LENGTH)throw error();
  Object.assign(item,metadata(item));
  if(!validMetadata(item))throw error();
  ids.add(item.id);
  const blob=file.slice(cursor,cursor+item.size,item.mime);cursor+=item.size;
  return {blob,info:item};
 });
 if(cursor!==file.size)throw error();
 return {entries,folders:manifest.folders};
}

export {buildBank,connectLibrary,credited,hashAudio,itemId,library,noteName,pack,parseBank,peaksFor,projectSamples,
 sampleDescriptor,sha256JS,sizeLabel,timeLabel};
