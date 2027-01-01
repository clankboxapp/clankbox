import {library} from './library.js';
import {ONLY_NOTES,STATE_MOST,onlyNotes,toState} from '../core/open-plugin.js';
import {plugins} from '../core/registry.js';
import source from '../plugins/openInstrument/audio.worklet.js';

// Plugins that a person opened from a file. They stay in the browser's own storage, and nothing ever fetches one.
const FILE_MOST=64*1024*1024,OPEN_MOST=256*1024*1024,ANSWER=10000,LIST='open plugins',keyOf=sha=>'open plugin '+sha,soundsOf=sha=>'open plugin sounds '+sha,licenceKey=sha=>'open plugin licence '+sha,SOUNDS_MOST=4096,TEXTS_MOST=8*1024*1024;
const have=new Map(),looking=new Map(),absent=new Set();
let list=[];
export const pluginFiles=()=>list;

// On trial. The note stands before a plugin starts and goes after its first good seconds. Found at the next start, it means that
// Clankbox did not get past them, so the song opens without that plugin.
const trialKey='clankbox.plugin on trial',readTrial=()=>{try{const l=JSON.parse(localStorage.getItem(trialKey)??'[]');return Array.isArray(l)?l:[];}catch{return [];}};
const stopped=new Set(readTrial()),now=new Map(),passed=new Set();
const writeTrial=()=>{try{const l=[...stopped,...now.keys()];if(l.length)localStorage.setItem(trialKey,JSON.stringify(l));else localStorage.removeItem(trialKey);}catch{}};
export const onTrial=sha=>now.has(sha);
export function beginTrial(sha,ctx){if(passed.has(sha)||now.has(sha))return;now.set(sha,{ctx,at:performance.now()});writeTrial();}
export function endTrial(sha){passed.add(sha);if(now.delete(sha))writeTrial();}
export function tryAgain(sha){stopped.delete(sha);writeTrial();}
// Whoever closes the page in the first seconds did not wait for the plugin. Later, with the sound on, it is the plugin that never got
// through them: it can hold up the sound alone, and then the page is closed by hand.
const PATIENCE=6000;
addEventListener('pagehide',()=>{for(const [sha,{ctx,at}] of now)if(ctx.state!=='running'||performance.now()-at<PATIENCE)now.delete(sha);writeTrial();});

// Why a plugin cannot be heard, or null.
export const whyNot=p=>!p?'no plugin yet':stopped.has(p.sha)?'stopped last time':have.has(p.sha)?null:absent.has(p.sha)?'needs the file '+p.file:'loading';
export const ready=p=>p&&!stopped.has(p.sha)?have.get(p.sha)??null:null;
const setup=async(sha,bytes,want)=>{have.set(sha,{module:await WebAssembly.compile(bytes),want,bytes});absent.delete(sha);};
export function look(p,then=()=>{}){
 if(!p||have.has(p.sha)||absent.has(p.sha))return Promise.resolve();
 let job=looking.get(p.sha);
 if(!job)looking.set(p.sha,job=(async()=>{
  await library.opened;const kept=library.db?await library.read('settings',keyOf(p.sha)).catch(()=>null):null;
  if(kept?.bytes)await setup(p.sha,kept.bytes,kept.want).catch(()=>absent.add(p.sha));else absent.add(p.sha);
 })().finally(()=>looking.delete(p.sha)));
 return job.then(then);
}
// Every plugin a song uses, before an export begins.
const opens=x=>!!x&&!!plugins.get(x.pluginId)?.opensFile;
export const pluginsIn=song=>[...song.channels.filter(opens).map(c=>c.plugin),...[song.master,...song.mixer].flatMap(s=>s.slots.filter(opens).map(fx=>fx.values.plugin))].filter(Boolean);
export const lookAll=song=>Promise.all(pluginsIn(song).map(p=>look(p)));
export async function readList(){await library.opened;if(library.db)list=await library.read('settings',LIST).catch(()=>null)??list;return list;}

// A plugin first runs in a worker. One that never answers is ended there, and the page goes on.
const helper='const registerProcessor=()=>{},AudioWorkletProcessor=class{};\n'+source+`
let p=null,first=null;
onmessage=({data:m})=>{try{
 if(m.bytes){const module=new WebAssembly.Module(m.bytes),want=wantedMemory(m.bytes);p=openPlugin(module,want,{rate:48000,id:m.id});first=p.mark();if(m.state)p.load(m.state);p.run([],[],128);
  // Of a file just opened: what each of its plugins sends out. One that does not start is judged by its kind alone.
  const outs=d=>{try{return (d.id===p.id?p:openPlugin(module,want,{rate:48000,id:d.id})).outputs.length;}catch{return null;}};
  postMessage({n:m.n,want,list:p.list.map(({at,...d})=>m.id?d:{...d,outs:outs(d)}),inputs:p.inputs,outputs:p.outputs,late:p.latency(),knobs:p.knobs(),state:p.save()});}
 else if(m.sound){first.back();const fits=p.load(m.sound);p.run([],[],128);postMessage({n:m.n,fits,late:p.latency(),knobs:p.knobs()});}
 else postMessage({n:m.n,said:p.said(m.knob,m.value)});
}catch(error){postMessage({n:m.n,error:String(error?.message??error)});}};`;
function worker(){
 const local=location.protocol==='file:',url=local?'data:text/javascript;charset=utf-8,'+encodeURIComponent(helper):URL.createObjectURL(new Blob([helper],{type:'text/javascript'}));
 const w=new Worker(url),open=new Map();let n=0;if(!local)URL.revokeObjectURL(url);
 const end=why=>{w.terminate();for(const {no,timer} of open.values()){clearTimeout(timer);no(Error(why));}open.clear();};
 w.onmessage=({data})=>{const x=open.get(data.n);if(!x)return;open.delete(data.n);clearTimeout(x.timer);if(data.error)x.no(Error(data.error));else x.ok(data);};
 w.onerror=e=>{e.preventDefault?.();end('The plugin did not start.');};
 return {end,ask:m=>new Promise((ok,no)=>{const k=++n;open.set(k,{ok,no,timer:setTimeout(()=>end('The plugin did not answer within 10 seconds, so Clankbox stopped it.'),ANSWER)});w.postMessage({...m,n:k});})};
}
let talk=null;
// Its knobs, and afterwards what it calls a value. One plugin at a time answers.
export async function readPlugin(sha,id,state=null){
 talk?.end('Another plugin was opened.');talk=null;const {bytes}=have.get(sha),mine=worker();talk=mine;
 try{const about=await mine.ask({bytes,id,state});return {...about,say:(knob,value)=>mine.ask({knob,value}).then(a=>a.said),sound:bytes=>mine.ask({sound:bytes})};}
 catch(error){mine.end('');throw error;}
}

const text=new TextDecoder();
async function unpack(file){
 if(file.size>FILE_MOST)throw Error('This plugin file is larger than 64 MB.');
 const packed=new Uint8Array(await file.arrayBuffer());
 if(packed[0]!==0x1f||packed[1]!==0x8b)throw Error('This is no plugin file. Clankbox opens files that end in .wclap.tar.gz.');
 const reader=new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(),parts=[];let size=0;
 for(;;){const {done,value}=await reader.read().catch(()=>{throw Error('This plugin file is damaged.');});if(done)break;size+=value.length;if(size>OPEN_MOST){reader.cancel();throw Error('This plugin is larger than 256 MB.');}parts.push(value);}
 const all=new Uint8Array(size),files=new Map();let at=0;for(const p of parts){all.set(p,at);at+=p.length;}
 // A name of more than 100 letters, or one with letters beyond ASCII, stands in a block of its own before its file.
 let long='';
 for(let i=0;i+512<=size;){
  const word=(from,n)=>text.decode(all.subarray(i+from,i+from+n)).split('\0')[0].trim(),name=word(0,100),n=parseInt(word(124,12)||'0',8);if(!name)break;
  if(!Number.isFinite(n)||i+512+n>size)throw Error('This plugin file is damaged.');
  const kind=word(156,1),body=()=>all.subarray(i+512,i+512+n);
  if(kind==='x')long=/(?:^|\n)\d+ path=([^\n]*)\n/.exec(text.decode(body()))?.[1]??long;else if(kind==='L')long=text.decode(body()).split('\0')[0];
  else{if(kind==='0'||!kind)files.set(long||(word(257,5)==='ustar'&&word(345,155)?word(345,155)+'/':'')+name,all.slice(i+512,i+512+n));long='';}
  i+=512+Math.ceil(n/512)*512;
 }
 return {packed,files};
}
// The sounds a plugin file brings along, in FXP files. What stands behind their first 60 bytes is the plugin's own state.
function readSounds(files){
 const found=[...files].filter(([name,b])=>/\.fxp$/i.test(name)&&b.length>60&&text.decode(b.subarray(0,4))==='CcnK'&&text.decode(b.subarray(8,12))==='FPCh').map(([name,b])=>({path:name.split('/'),data:b.subarray(60,60+new DataView(b.buffer,b.byteOffset).getUint32(56))})).filter(f=>f.data.length&&f.data.length<=STATE_MOST).slice(0,SOUNDS_MOST);
 if(!found.length)return null;let same=0;while(found.every(f=>f.path.length>same+1&&f.path[same]===found[0].path[same]))same++;
 const list=[];let at=0;for(const {path,data} of found){list.push([path.at(-1).slice(0,-4).slice(0,100),path.slice(same,-1).join(' · ').slice(0,100),at,data.length]);at+=data.length;}
 const all=new Uint8Array(at);found.forEach(({data},i)=>all.set(data,list[i][2]));list.sort((a,b)=>a[1].localeCompare(b[1])||a[0].localeCompare(b[0],undefined,{numeric:true}));return {list,all};
}
const through=async(bytes,stream)=>new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
// Those of one plugin file at a time stay in memory, because they are large.
let sounds={sha:null,job:null};
export function soundsFor(sha){
 if(sounds.sha!==sha)sounds={sha,job:(async()=>{const kept=library.db?await library.read('settings',soundsOf(sha)).catch(()=>null):null;return kept?{list:kept.list,all:await through(kept.packed,new DecompressionStream('gzip'))}:null;})().catch(()=>null)};
 return sounds.job;
}
const hex=async bytes=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join('');
// The licence and the notices as they stand in the file, those of the plugin itself first. Pages become plain text, nothing in them runs.
function readTexts(files){
 const list=[];let size=0;
 for(const [name,bytes] of files)if(/(^|\/)((un)?licen[sc]es?|copying|notices?|third[-_ ]?party|credits|authors)([-_ .][^/]*)?$|(^|\/)licen[sc]es\//i.test(name)&&!/(^|\/)\._|\.(m?js|css|wasm|png|svg)$/i.test(name)&&(size+=bytes.length)<=TEXTS_MOST){
  const raw=text.decode(bytes),page=/\.html?$/i.test(name)?new DOMParser().parseFromString(raw,'text/html'):null;page?.querySelectorAll('script,style').forEach(x=>x.remove());
  list.push([name,(page?page.body.textContent.replace(/\n\s*\n\s*/g,'\n\n'):raw).trim()]);
 }
 const deep=name=>name.split('/').length,own=name=>/licen[sc]e|copying/i.test(name.split('/').at(-1))?0:1;
 return list.filter(([,t])=>t).sort(([a],[b])=>deep(a)-deep(b)||own(a)-own(b)||a.localeCompare(b));
}
const texts=new Map();
export async function licenceTexts(sha,fromStorage=false){
 if(!fromStorage&&texts.has(sha))return texts.get(sha);
 const kept=library.db?await library.read('settings',licenceKey(sha)).catch(()=>null):null;return kept?JSON.parse(text.decode(await through(kept,new DecompressionStream('gzip')))):[];
}
// The licence by the words every such text begins with.
function licenceOf(files){
 for(const [name,bytes] of files)if(/(^|\/)(licen[sc]e|copying)[^/]*$/i.test(name)){
  const t=text.decode(bytes.subarray(0,4000)),v=/Version (\d(\.\d)?)/i.exec(t)?.[1]??'';
  if(/GNU AFFERO/i.test(t))return 'AGPL '+v;if(/GNU LESSER/i.test(t))return 'LGPL '+v;if(/GNU GENERAL/i.test(t))return 'GPL '+v;
  if(/Permission is hereby granted, free of charge/.test(t))return 'MIT';if(/Apache License/i.test(t))return 'Apache '+v;if(/Redistribution and use/.test(t))return 'BSD';return 'its own, in the file';
 }
 return 'not named in the file';
}
// Reads a plugin file, tries it in the worker and keeps it. Gives its entry in the list.
export async function takeFile(file){
 const {packed,files}=await unpack(file),code=[...files].find(([name])=>/(^|\/)module\.wasm$/.test(name))??[...files].find(([name])=>name.endsWith('.wasm'));
 if(!code)throw Error('This file has no plugin that Clankbox can use.');
 const sha=await hex(packed),bytes=code[1];await setup(sha,bytes,null).catch(()=>{throw Error('The plugin in this file is damaged.');});
 let about;try{about=await readPlugin(sha);have.get(sha).want=about.want;}catch(error){have.delete(sha);throw error;}
 if(about.list.every(onlyNotes)){have.delete(sha);throw Error(ONLY_NOTES);}
 const entry={sha,file:file.name.slice(0,200),size:packed.length,licence:licenceOf(files),plugins:about.list};
 list=[...list.filter(x=>x.sha!==sha),entry];
 const own=readSounds(files);if(own)sounds={sha,job:Promise.resolve(own)};else if(sounds.sha===sha)sounds={sha:null,job:null};const words=readTexts(files);texts.set(sha,words);const packedWords=library.db?await through(new TextEncoder().encode(JSON.stringify(words)),new CompressionStream('gzip')):null,packedSounds=own&&library.db?await through(own.all,new CompressionStream('gzip')):null;
 if(library.db)try{await library.write(['settings'],s=>{s('settings').put({bytes,want:about.want},keyOf(sha));if(own)s('settings').put({list:own.list,packed:packedSounds},soundsOf(sha));s('settings').put(packedWords,licenceKey(sha));s('settings').put(list,LIST);});}catch(error){entry.unkept=error.message;}else entry.unkept='This page has no storage.';
 return entry;
}
// Songs that use it name it as missing from then on, and opening its file again brings it back.
export async function removePlugin(sha){
 have.delete(sha);passed.delete(sha);texts.delete(sha);absent.add(sha);if(sounds.sha===sha)sounds={sha:null,job:null};list=list.filter(x=>x.sha!==sha);
 if(library.db)await library.write(['settings'],s=>{s('settings').delete(keyOf(sha));s('settings').delete(soundsOf(sha));s('settings').delete(licenceKey(sha));s('settings').put(list,LIST);});
}
const knobsOf=(knobs,first={})=>knobs.filter(k=>!(k.flags&8)).slice(0,4096).map(k=>[k.id,first[k.name]??k.now]);
// What a song gets when one of the plugin's sounds is chosen. `read` is what readPlugin gave.
export async function soundFor(plugin,read,[name,group,at,length]){
 const {all}=await soundsFor(plugin.sha),bytes=all.slice(at,at+length),about=await read.sound(bytes);if(!about.fits)throw Error('“'+name+'” does not fit this plugin.');
 return {values:{plugin:{...plugin,late:Math.min(96000,about.late),whole:true,sound:(group?group+' · ':'')+name},knobs:knobsOf(about.knobs),state:toState(bytes)},knobs:about.knobs};
}
// What a song gets when a plugin is chosen.
export async function settingsFor(entry,which,first={}){
 const about=await readPlugin(entry.sha,which.id),state=about.state?.length?about.state:null,whole=!state||state.length<=STATE_MOST;
 return {plugin:{sha:entry.sha,file:entry.file,size:entry.size,id:which.id.slice(0,200),name:(which.name||which.id).slice(0,200),author:(which.vendor||'not named').slice(0,200),licence:entry.licence,late:Math.min(96000,about.late),whole,sound:''},
  knobs:knobsOf(about.knobs,first),state:whole&&state?toState(state):''};
}
