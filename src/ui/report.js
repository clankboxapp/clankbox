import {Project,mixTracks} from '../core/project.js';
import {projectVersion} from '../core/format.js';
import {journal} from '../core/journal.js';
import {busPaths} from '../engine/shared.js';
import {engine,lateMoments,maxSchedulerLate} from '../engine/audio-engine.js';
import {playbackStatus,stripName} from '../engine/status.js';
import {library} from '../storage/library.js';
import {historyBytes} from '../core/history.js';
import {dock,dockNames,views} from './dock.js';
import {midiInputs} from './live.js';
import {projectDocument} from './projects.js';
import {storageInfo,storageState} from './storage.js';
import {currentTheme} from './themes.js';

// The text of Report a problem. A name can hide in the title of a button or in an
// undo label, so a text only comes in when it is written in our own code.
export const DATA='--- DATA ---',MISSING='not available';
const LENGTH=200,WAIT=2000,CALLS=8;
const written=new Set(),word=/[\p{L}\p{N}]/u;
let read=false;
// Before anything of a song is drawn: the texts of the page as it ships.
export function readPage(){
 for(const node of document.querySelectorAll('[title],button,h2,option'))for(const text of [node.title,node.textContent])if(text?.trim())written.add(text.trim());
}
function own(text){
 if(!read){
  read=true;
  for(const script of document.scripts)for(const m of script.textContent.matchAll(/"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'/g)){
   const literal=(m[1]??m[2]).trim();if(literal.length>2&&literal.length<=LENGTH)written.add(literal);
  }
 }
 text=text.trim();return /^[^\p{L}\p{N}]*\d{0,3}[^\p{L}\p{N}]*$/u.test(text)||text.length>2&&written.has(text);
}
// The text if all of it is made of pieces from our code, else its first piece, else ''.
export function known(raw){
 const text=String(raw).slice(0,LENGTH),dead=new Set();
 const ends=j=>!(word.test(text[j-1]??'')&&word.test(text[j]??''));
 const made=i=>{
  if(i===text.length)return true;if(dead.has(i))return false;
  for(let j=text.length;j>i;j--)if(ends(j)&&own(text.slice(i,j))&&made(j))return true;
  dead.add(i);return false;
 };
 if(made(0))return hideNames(text.trim());
 for(let j=text.length;j>2;j--)if(ends(j)&&word.test(text.slice(0,j))&&own(text.slice(0,j)))return text.slice(0,j).trim()+' …';
 return '';
}
// Every name that a person gave to something in the song or the library.
function names(){
 const all=new Set([document.getElementById('projectName').textContent]);
 (function walk(x){
  if(Array.isArray(x)){x.forEach(walk);return;}
  if(!x||typeof x!=='object')return;
  for(const [key,value] of Object.entries(x))if(typeof value==='string'){if(/name|author|source/i.test(key))all.add(value);}else walk(value);
 })([Project.channels,Project.patterns.map(({name})=>({name})),Project.playlist,Project.mixer,Project.samples]);
 for(const {name,author,source,folder} of library.index.values())for(const text of [name,author,source,folder])all.add(text);
 return [...all].filter(text=>text?.trim().length>2&&!written.has(text.trim())).sort((a,b)=>b.length-a.length);
}
function hideNames(text){for(const name of names())text=text.split(name).join('(name)');return text;}
// The browser's own messages are not in our code. They may quote a file or a path.
export function clean(message){
 let text=String(message).replace(/\s+/g,' ');
 text=text.replace(/“[^”]*”?|(?<!property )"(?:[^"\\]|\\.)*"?|(?<=property )"(?![\w$]{1,30}")(?:[^"\\]|\\.)*"?|`[^`]*`?/g,'“…”').replace(/'([^']*)'/g,(all,name)=>/^[\w$.#]{1,30}$/.test(name)?all:'“…”');
 text=text.replace(/\b(?:file|blob|data|https?|chrome-extension|moz-extension):\S+/gi,'(address)').replace(/\b[a-z]:[\\/].*|\\\\.*|(?:^|\s)\/[^\s/]+\/.*/gi,' (path)');
 return hideNames(text).trim().slice(0,LENGTH);
}
export const messageOf=error=>{
 const name=error?.name??'Error',text=String(error?.message??error);
 return name==='Error'?known(text)||'An error with a text of its own':name.replace(/[^\w]/g,'').slice(0,40)+' · '+clean(text);
};
// Function names and places in our one script. A file name may be the user's, so the page is just "page".
export function callsOf(error){
 const calls=[];
 for(const line of String(error?.stack??'').split('\n')){
  const m=/^\s*(?:at )?(?:async )?(.*?)[ @(]*((?:file|https?|blob|data|[\w-]+-extension):.*?|<anonymous>):(\d+):(\d+)\)?\s*$/.exec(line);
  if(!m)continue;
  const call=/^[\w$.<>/ [\]]{1,60}$/.test(m[1])?m[1].trim():'(no name)',where=/-extension:/.test(m[2])?'browser extension':m[2].startsWith('blob:')||m[2].startsWith('data:')?'sound processors':'page';
  calls.push(call+' · '+where+' '+m[3]+':'+m[4]);if(calls.length===CALLS)break;
 }
 return calls;
}
const two=n=>String(n).padStart(2,'0');
export const clock=(at,day=false)=>{const d=new Date(at);return (day?d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate())+' ':'')+two(d.getHours())+':'+two(d.getMinutes())+':'+two(d.getSeconds());};
const round=(v,n=1)=>Number.isFinite(v)?Number(v.toFixed(n)):v==null?MISSING:String(v);
const size=v=>v==null?MISSING:round(v/1048576)+' MB';
const tally=list=>Object.fromEntries([...list.reduce((all,x)=>all.set(x,(all.get(x)??0)+1),new Map())]);
const agent=()=>navigator.userAgent;
const permission=async name=>(await navigator.permissions.query({name})).state;
const orMissing=async make=>{try{return await make();}catch{return MISSING;}};
// A channel has no meter of its own. Listen to its outputs for a moment.
async function brokenChannels(){
 const ctx=engine.ctx;if(ctx?.state!=='running')return [];
 const taps=Project.channels.flatMap((c,i)=>{const bus=engine.buses.get(c.id);return bus?busPaths(bus).map(path=>{const tap=ctx.createAnalyser();tap.fftSize=2048;path.pan.connect(tap);return {i,path,tap};}):[];});
 try{
  await new Promise(done=>setTimeout(done,120));const samples=new Float32Array(2048);
  return [...new Set(taps.filter(({tap})=>{tap.getFloatTimeDomainData(samples);return samples.some(Number.isNaN);}).map(({i})=>'Channel '+(i+1)))];
 }finally{for(const {path,tap} of taps)try{path.pan.disconnect(tap);}catch{}}
}
const actionText=a=>{
 const raw=a.raw&&(Array.isArray(a.raw)?a.raw.map(known).find(Boolean)||a.raw.at(-1):known(a.raw)||'(a name)');
 return a.text+(raw?' · '+raw:'')+(a.times>1?' · '+a.times+' times':'');
};
// Each part is collected on its own. One that fails or never answers is missing, no more.
export const parts={
 async Program(){
  return {'Clankbox version':CLANKER_VERSION,'File format version':projectVersion,Opened:clock(journal.opened,true),'Minutes since then':round((Date.now()-journal.opened)/60000)};
 },
 async Computer(){
  const more=await navigator.userAgentData?.getHighEntropyValues(['fullVersionList','platformVersion','architecture']).catch(()=>null);
  const brand=more?.fullVersionList?.find(b=>/Chrome|Edge|Opera/.test(b.brand))??more?.fullVersionList?.find(b=>b.brand==='Chromium');
  return {Browser:brand?brand.brand+' '+brand.version:(/(?:Edg|OPR|Firefox)\/[\d.]+/.exec(agent())??/(?:Chrome|Version)\/[\d.]+/.exec(agent()))?.[0].replace('/',' ')??MISSING,
   System:more?more.platform+(more.platform==='Windows'?parseInt(more.platformVersion)>=13?' 11':' 10':'')+' · '+more.platformVersion+' · '+more.architecture:/\(([^)]*)\)/.exec(agent())?.[1]??MISSING,
   'Processor cores':navigator.hardwareConcurrency??MISSING,Window:innerWidth+' × '+innerHeight,Screen:screen.width+' × '+screen.height,
   'Pixel ratio':round(devicePixelRatio,3),'Zoom, about':Math.round(outerWidth/innerWidth*100)+'%',Theme:currentTheme(),
   'Open panels':[...(dock.mode==='single'?[dock.active]:[dock.first,dock.second]).map(v=>dockNames[v]),...['Browser','Master'].filter(v=>views[v])].join(', '),Layout:dock.mode};
 },
 async Sound(){
  const ctx=engine.ctx,strips=engine.mixer?.strips??[],length=engine.frames.length,samples=new Float32Array(2048);
  const at=engine.playing?engine.at(ctx.currentTime)%length:engine.position,broken=[],peaks={};
  for(const {id} of mixTracks()){
   const strip=strips[id];if(!strip)continue;
   let peak=0,bad=strip.broken;
   for(const meter of strip.meters){meter.getFloatTimeDomainData(samples);for(const v of samples){if(Number.isNaN(v))bad=true;peak=Math.max(peak,Math.abs(v)||0);}}
   if(bad)broken.push(stripName(id));
   const dB=v=>v>1e-6?round(20*Math.log10(v))+' dB':'silent';
   const top=Math.max(strip.top,peak);peaks[stripName(id)]=top>1e-6?dB(peak)+' now, '+dB(top)+' highest':'silent';
  }
  return {Audio:ctx?.state??'not started','Sample rate':ctx?.sampleRate??MISSING,'Base latency, ms':round(ctx?.baseLatency*1000),'Output latency, ms':round(ctx?.outputLatency*1000),
   Transport:engine.state,Mode:Project.mode==='song'?'Song':'Pattern',Position:'step '+round(at+1)+' of '+length,BPM:Project.tempo,
   'Worst lateness, ms':round(maxSchedulerLate),'Late moments':lateMoments,'Voices sounding':[...engine.voices].filter(v=>!v.cancelled&&v.start<=ctx.currentTime&&v.end>ctx.currentTime).length,
   Limiter:playbackStatus(engine).limiter,'Sound processors':engine.workletError?'could not load':engine.workletsReady?'ready':'not loaded',
   'Not a number in':[...broken,...await orMissing(brokenChannels)].join(', ')||'nothing','Mixer peaks':peaks};
 },
 async Faults(){
  return {'Not playing as set now':playbackStatus(engine).issues.map(x=>x.type+' · '+(x.channel?'Channel '+(Project.channels.findIndex(c=>c.id===x.channel)+1):stripName(x.strip)+' · slot '+(x.slot+1))+' · '+x.fault),
   'Stopped on this visit':journal.faults.map(f=>clock(f.at)+' · '+f.type+' · '+f.place)};
 },
 async Errors(){return journal.errors.map(e=>({Time:clock(e.at),Message:e.text,Times:e.times,Calls:e.calls}));},
 async 'Last actions'(){return journal.actions.map(a=>clock(a.at)+' · '+actionText(a));},
 async 'Song in numbers'(){
  const effects=mixTracks().flatMap(s=>s.slots.filter(Boolean).map(fx=>fx.type)),count=key=>Project.patterns.reduce((n,p)=>n+Object.values(p[key]).reduce((m,list)=>m+(key==='notes'?list.length:list.filter(s=>s.on).length),0),0);
  return {Channels:Project.channels.length,Patterns:Project.patterns.length,Clips:Project.playlist.clips.length,Notes:count('notes'),Steps:count('tracks'),
   'Automation clips':Project.playlist.clips.filter(c=>c.automation).length,Instruments:tally(Project.channels.map(c=>c.pluginId??c.type)),Effects:tally(effects)};
 },
 async Storage(){
  await storageInfo();const {usage,quota,persistent,lock}=storageState;
  const last=x=>x?clock(x.at)+' · '+x.what+(x.error?' · '+x.error.replace(/[^\w]/g,''):''):'none on this visit';
  return {Available:!!library.db,Protected:persistent,Used:size(usage),Limit:size(quota),Tab:lock,'Library sounds':library.index.size,
   'Decoded sounds':size([...library.cache.values()].reduce((n,b)=>n+b.normal.length*b.normal.numberOfChannels*4*(b.reverse?2:1),0)),'Undo history':size(historyBytes()),
   'Last save that worked':last(journal.saved),'Last save that failed':last(journal.failed)};
 },
 async 'MIDI and microphone'(){
  return {MIDI:await orMissing(()=>permission('midi')),'MIDI devices':midiInputs()??'not connected here',Microphone:await orMissing(()=>permission('microphone')),
   Microphones:await orMissing(async()=>(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput').length)};
 }
};
export async function collect(){
 const facts={};
 await Promise.all(Object.keys(parts).map(async name=>{
  facts[name]=MISSING;
  facts[name]=await Promise.race([Promise.resolve().then(parts[name]),new Promise(done=>setTimeout(done,WAIT,MISSING))]).catch(()=>MISSING);
 }));
 return Object.fromEntries(Object.keys(parts).map(name=>[name,facts[name]]));
}
const isList=x=>x&&typeof x==='object';
function lines(value,pad='  '){
 if(!isList(value))return [pad+value];
 if(Array.isArray(value))return value.length?value.flatMap(x=>isList(x)?[pad+x.Time+' · '+x.Message+(x.Times>1?' · '+x.Times+' times':''),...x.Calls.map(c=>pad+'    '+c)]:[pad+x]):[pad+'none'];
 return Object.entries(value).flatMap(([key,v])=>isList(v)?[pad+key+':',...(Object.keys(v).length?lines(v,pad+'  '):[pad+'  none'])]:[pad+key+': '+v]);
}
// `song` is the document, or null. The text is complete: what the window shows is what the file holds.
export function reportText(facts,{happened='',expected='',at=Date.now(),song=null}={}){
 const head=['Clankbox report · '+clock(at,true),'','What happened?',happened.trim()||'(left empty)','','What did you expect?',expected.trim()||'(left empty)',''];
 const summary=Object.entries(facts).flatMap(([name,value])=>[name,...lines(value),'']);
 const data={report:1,made:new Date(at).toISOString(),happened,expected,...facts,...(song?{Song:song}:{})};
 return [...head,...summary,song?'The song is included below.':'The song is not included.','','The same again for a program:',DATA,JSON.stringify(data,null,1),''].join('\n');
}
export const songForReport=()=>projectDocument();
