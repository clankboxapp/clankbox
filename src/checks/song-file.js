// Phase 28.3: a song and its own sounds in one file. ship.mjs does the same with
// the shipped page and a browser whose data was cleared in between.
import {calm} from './calm.js';
import * as limits from '../core/limits.js';
import {SONG_SIGNATURE} from '../environment.js';
import {Project,createProject,makeChannel,newStep,pianoNote,samplerDefaults,toDocument} from '../core/project.js';
import {makeLayer,makePad} from '../core/pads.js';
import {starter} from '../core/starter.js';
import {engine} from '../engine/audio-engine.js';
import {encodeWav,renderAudio} from '../engine/export.js';
import {library,pack} from '../storage/library.js';
import {buildSong,readSong} from '../storage/song-file.js';
import {$} from '../ui/dom.js';
import {importEntries} from '../ui/browser.js';
import {checkDirty,openFile,projectDocument,saveToFile,savingProject,sessionName,switchingProject,writeProjectFile} from '../ui/projects.js';
import {setTempo} from '../ui/transport.js';

export async function songFileChecks({test,assert,until,nap,loadDocument}){
 const close=()=>{if($('dialog').open)$('dialog').close();};
 const review=async()=>{await until(()=>$('licenceReview'),'the review');return $('licenceReview');};
 const button=(text,box=$('dialog'))=>[...box.querySelectorAll('button')].find(b=>b.textContent.startsWith(text));
 const fail=async run=>{try{await run();}catch(error){return error.message;}return '';};
 const blank=()=>loadDocument(toDocument(createProject(true),'Empty',[]));
 // A tone nobody else has, as a WAV of its own.
 async function wav(freq,seconds=.4){
  const rate=engine.ctx.sampleRate,b=engine.ctx.createBuffer(2,Math.round(seconds*rate),rate),d=b.getChannelData(0);
  for(let i=0;i<d.length;i++)d[i]=.5*Math.sin(2*Math.PI*freq*i/rate)*(1-i/d.length);
  b.copyToChannel(d,1);return encodeWav(b,16);
 }
 // What a browser makes of a microphone, without one.
 async function recording(){
  const ctx=engine.ctx,out=ctx.createMediaStreamDestination(),osc=ctx.createOscillator(),chunks=[],rec=new MediaRecorder(out.stream);
  osc.connect(out);osc.start();rec.ondataavailable=e=>chunks.push(e.data);
  const done=new Promise(ok=>{rec.onstop=ok;});
  // By time alone a busy machine gives an empty file, so it goes on until there is sound in it.
  rec.start(100);await until(()=>chunks.reduce((n,c)=>n+c.size,0)>3000);rec.stop();await done;osc.stop();osc.disconnect();
  return new Blob(chunks,{type:rec.mimeType});
 }
 // A recording, an import, a multisample and a pad kit, all with own sounds.
 async function ownSong(freq){
  const about=(name,licence='own')=>({name,folder:'My Samples',author:'Someone',source:'A shed',licence,tags:['test']});
  const files=[[await recording(),about('Recording')],[await wav(freq),about('Door slam','CC-BY')],[await wav(freq+30),about('Low key')],[await wav(freq+60),about('High key')],[await wav(freq+90),about('Pad hit')]];
  const items=[];for(const [blob,info] of files)items.push(await library.add(blob,info));
  const p=createProject(true),q=p.patterns[0],add=(c,notes)=>{p.channels.push(c);for(const x of p.patterns){x.tracks[c.id]=Array.from({length:x.length},()=>newStep());x.notes[c.id]=[];}q.notes[c.id]=notes;return c;};
  const sampler=item=>Object.assign(makeChannel('sampler'),samplerDefaults(item),{name:item.name});
  add(sampler(items[0]),[pianoNote(60,0,4)]);add(sampler(items[1]),[pianoNote(60,4,4)]);
  add(sampler(items[2]),[pianoNote(50,8,2),pianoNote(72,10,2)]).zones=[{sampleId:items[2].id,low:0,high:59,root:50},{sampleId:items[3].id,low:60,high:127,root:72}];
  const pads=makeChannel('drumPads');pads.kit={pads:Array.from({length:limits.PADS},(_,i)=>makePad(i))};pads.kit.pads[0].layers=[makeLayer(items[4])];
  add(pads,[pianoNote(pads.kit.pads[0].key,12,2)]);
  await loadDocument(toDocument(p,'My song',[]));return items;
 }
 const render=async()=>{const b=await renderAudio('pattern',.3);return Array.from({length:b.numberOfChannels},(_,i)=>b.getChannelData(i));};
 const apart=(a,b)=>{let most=Math.abs(a[0].length-b[0].length),peak=0;for(const [k,d] of a.entries())for(let i=0;i<d.length;i++){most=Math.max(most,Math.abs(d[i]-b[k][i]));peak=Math.max(peak,Math.abs(d[i]));}assert(peak>.05,'the song is silent');return most;};
 // Everything an opened file could change.
 const everything=async()=>JSON.stringify([sessionName,checkDirty(),Project.history.past.length,projectDocument(),[...library.index.keys()].sort(),[...library.folders].sort(),
  ...await Promise.all(['samples','originals','aliases','folders','settings'].map(async s=>(await library.entries(s)).map(([k,v])=>[k,v instanceof Blob?v.size:v?.id??v]).sort()))]);
 const forget=async items=>{await blank();for(const {id} of items)await library.remove(id);};
 const named=(blob,name='song.clankbox')=>new File([blob],name);
 const saved=async()=>{let out;await writeProjectFile(sessionName,null,(blob,name)=>{out=[blob,name];},true);return out;};

 await test('Phase 28.3 · a song with a recording, an import, a multisample and a pad kit comes back whole from one file',async()=>{
  const items=await ownSong(210),before=await render(),[blob,name]=await saved();
  assert(name==='My song.clankbox','the file is called '+name);
  assert(!/"(folder|date|favorite|peaks)"/.test(await blob.slice(0,blob.size-items.reduce((n,i)=>n+i.size,0)).text()),'the file says more than it has to');
  await forget(items);assert(items.every(i=>!library.item(i.id)),'the sounds are still here');
  await openFile(named(blob));await until(()=>sessionName==='My song','the song');assert(!$('dialog').open,'a question: '+$('content').textContent);
  for(const i of items){const now=library.item(i.id);assert(now&&['name','author','source','licence','hash'].every(k=>now[k]===i[k]),i.name+' came back as '+JSON.stringify(now));}
  const most=apart(before,await render());assert(most<3e-7,'the export differs by '+most);
  // Once more: nothing is added twice, and the library's own name for a sound stays.
  await library.edit(items[1].id,{name:'My own name'});const count=library.index.size;await blank();
  await openFile(named(blob));await until(()=>sessionName==='My song','again');
  assert(library.index.size===count&&library.item(items[1].id).name==='My own name','added twice or renamed');
  // The same bytes under another ID: the song uses the one that is here.
  await forget(items);const other=await library.add(await wav(210),{name:'Mine already',folder:'My Samples'});assert(other.id!==items[1].id,'same ID');
  await openFile(named(blob));await until(()=>sessionName==='My song','with a sound of its own');
  assert(library.item(items[1].id)===undefined&&Project.channels.some(c=>c.sampleId===other.id),'the sound that was here is not used');
  assert(apart(before,await render())<3e-7,'it sounds different');
  await forget([...items.filter((_,n)=>n!==1),other]);
 });
 await test('Phase 28.3 · more than 200 damaged song files are refused with a reason and change nothing',async()=>{
  const items=await ownSong(330),[blob]=await saved(),bytes=new Uint8Array(await blob.arrayBuffer());
  await forget(items.slice(0,4));setTempo(133);
  const size=new DataView(bytes.buffer).getUint32(8,true),end=76+size,index=JSON.parse(new TextDecoder().decode(bytes.subarray(76,end))),sounds=[];let at=end;
  for(const item of index.items)sounds.push(bytes.slice(at,at+=item.size));
  const files=[],put=(what,data)=>files.push([what,named(new Blob([data]))]);
  const flip=(what,i)=>{const b=bytes.slice();b[i]^=1<<i%8;put(what+' byte '+i,b);};
  for(let i=0;i<76;i++)flip('head',i);
  for(let i=0;i<60;i++)flip('index',76+Math.floor(i*size/60));
  for(let i=0;i<60;i++)flip('sound',end+Math.floor(i*(bytes.length-end)/60));
  for(let i=0;i<30;i++)put('cut '+i,bytes.slice(0,Math.floor(i*bytes.length/30)));
  put('one byte short',bytes.slice(0,-1));put('one byte more',new Uint8Array([...bytes,0]));put('twice',new Blob([bytes,bytes]));
  // From here on every checksum is right and the content is not.
  const craft=async(what,change,parts=sounds)=>{const copy=structuredClone(index);const made=change(copy)??copy;files.push([what,named(await pack(SONG_SIGNATURE,made,parts,true))]);};
  for(const value of [0,2,-1,'1',null])await craft('version '+value,x=>{x.version=value;});
  for(const value of [null,{},'x',5])await craft('items '+JSON.stringify(value),x=>{x.items=value;});
  for(const value of [null,[],'x',{},{format:'x'}])await craft('song '+JSON.stringify(value),x=>{x.song=value;});
  for(const [key,values] of Object.entries({id:[null,'',7,'__proto__','x'.repeat(2000)],hash:[null,'','A'.repeat(64),index.items[1].hash],size:[0,-1,1.5,1e15,null,'9'],mime:[null,'x'.repeat(300)],
   name:[null,'','  ','x'.repeat(2000)],author:['x'.repeat(2000)],source:['x'.repeat(2000)],tags:[['x'.repeat(2000)],['']]}))for(const value of values)await craft(key+' '+String(value).slice(0,20),x=>{x.items[0][key]=value;});
  await craft('an item is no object',x=>{x.items[0]=null;});await craft('the same sound twice',x=>{x.items[1]={...x.items[0]};});
  await craft('a sound the song does not use',x=>{x.song.samples=x.song.samples.filter(s=>s.id!==x.items[0].id);});
  await craft('sounds in another order',x=>x,[sounds[1],sounds[0],...sounds.slice(2)]);await craft('a sound is missing',x=>x,sounds.slice(1));
  await craft('too many sounds',x=>{x.items=Array.from({length:limits.SONG_SOUNDS+1},()=>x.items[0]);});
  await craft('a tempo of 1e9',x=>{x.song.project.tempo=1e9;});await craft('no channels',x=>{delete x.song.project.channels;});
  await craft('a song inside itself',x=>{let deep={};for(let i=0;i<99;i++)deep={deep};x.song.project.deep=deep;});
  const text=new TextEncoder().encode('<b>a page</b>'),digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',text))].map(v=>v.toString(16).padStart(2,'0')).join('');
  await craft('a sound that is a page',x=>{const item=x.items[0],ref=x.song.samples.find(s=>s.id===item.id);item.hash=ref.hash=digest;item.size=ref.size=text.length;item.name='Page <b>one</b>';},[text,...sounds.slice(1)]);
  files.push(['not a song at all',named(new Blob(['hello']))],['empty',named(new Blob([]))]);
  assert(files.length>=200,files.length+' files');
  const before=await everything(),wrong=[],reasons=new Map();
  for(const [what,file] of files){
   const said=await fail(()=>openFile(file));reasons.set(said,(reasons.get(said)??0)+1);
   if(!/^Could not open this project\. [A-Z].{10,}$/.test(said)||/undefined|null|\[object|TypeError/.test(said))wrong.push(what+' · '+(said||'opened'));
   if($('dialog').open){wrong.push(what+' opened a window');close();}
  }
  assert(!wrong.length,wrong.length+' of '+files.length+' · '+wrong.slice(0,6).join(' | '));
  const after=await everything();assert(after===before,'something changed');
  const page=await fail(()=>openFile(files.find(([w])=>w==='a sound that is a page')[1]));assert(page.includes('“Page <b>one</b>”'),'the sound is not named: '+page);
  assert([...reasons.keys()].some(r=>r.includes('newer Clankbox')),'a newer file is not named');
  await blank();await library.remove(items[4].id);
 });
 await test('Phase 28.3 · a song file that is too large is refused before it is read',async()=>{
  const small=await pack(SONG_SIGNATURE,{version:1,song:projectDocument(),items:[]},[],true),read=[];
  const fake=(size,head=small)=>({name:'big.clankbox',size,slice:(a,b)=>{read.push(b-a);return head.slice(a,b);},text:()=>{throw Error('read whole');}});
  const before=await everything();
  assert((await fail(()=>openFile(fake(limits.SONG_FILE+1)))).includes('512'),'the size');assert(Math.max(...read)<=76,'it read '+read);
  const long=new Uint8Array(await small.arrayBuffer());new DataView(long.buffer).setUint32(8,limits.MANIFEST_BYTES+1,true);read.length=0;
  assert((await fail(()=>openFile(fake(limits.SONG_FILE,new Blob([long]))))).includes('too large'),'the index');assert(Math.max(...read)<=76,'it read '+read);
  assert(await everything()===before,'something changed');
 });
 await test('Phase 28.3 · when the storage is full or the song fails, the library and the open song stay as they were',async()=>{
  const items=await ownSong(450),[blob]=await saved();await forget(items);const before=await everything(),{write}=library,estimate=navigator.storage.estimate;
  const attempt=async(what,reason)=>{
   const toast=$('toast');toast.textContent='';await fail(()=>openFile(named(blob)));await until(()=>reason.test(toast.textContent),what+' says “'+toast.textContent+'”');
   assert(await everything()===before,what+' changed something');
  };
  try{
   navigator.storage.estimate=async()=>({quota:1000,usage:990});await attempt('no space',/need .* more than this browser has left/);
   navigator.storage.estimate=async()=>({});
   library.write=()=>Promise.reject(new DOMException('full','QuotaExceededError'));await attempt('a full disk',/more than this browser has left/);
   // The write itself stops halfway.
   library.write=(stores,apply)=>write.call(library,stores,s=>{apply(s);throw new DOMException('full','QuotaExceededError');});await attempt('a write that stops',/more than this browser has left/);
   library.write=write;
   // The sounds are in, and then the song does not start.
   const {connect}=AudioNode.prototype;let calls=0;
   AudioNode.prototype.connect=function(...args){if(++calls===40)throw Error('no more nodes');return connect.apply(this,args);};
   try{await attempt('a song that fails',/no more nodes/);}finally{AudioNode.prototype.connect=connect;}
  }finally{library.write=write;navigator.storage.estimate=estimate;}
  await openFile(named(blob));await until(()=>sessionName==='My song','the song after all');await forget(items);
 });
 await test('Phase 28.3 · Save to file offers the song with its sounds first, and a song without own sounds is saved as before',async()=>{
  const made=[],make=URL.createObjectURL,picker=window.showSaveFilePicker,click=HTMLAnchorElement.prototype.click;
  const items=await ownSong(570);
  try{
   window.showSaveFilePicker=undefined;HTMLAnchorElement.prototype.click=function(){made.push(this.download);};
   await saveToFile('My song');assert($('dialogTitle').textContent==='Save to file','no choice');
   const [first,second]=$('content').querySelectorAll('.projectChoice');
   assert(first.textContent.startsWith('Song with sounds')&&second.textContent.startsWith('Song only')&&document.activeElement===first,'the order');
   assert(items.every(i=>$('content').textContent.includes(i.name)),'the sounds are not named');
   // The review of licences comes before this file too.
   first.click();const asked=await review();assert(asked.textContent.includes('Door slam')&&!made.length,'written before the review');
   button('Continue',asked).click();await until(()=>made.length,'the file');assert(made[0]==='My song.clankbox',made[0]);await until(()=>!savingProject,'the end of the first save');
   await saveToFile('My song');$('content').querySelectorAll('.projectChoice')[1].click();
   button('Continue',await review()).click();
   await until(()=>made.length===2,'the JSON file');assert(made[1]==='My song.json',made[1]);
   await until(()=>!savingProject,'the end of the second save');await blank();const id=[...starter.keys()][0],p=createProject(true);p.channels.push(Object.assign(makeChannel('sampler'),samplerDefaults(library.item(id))));
   for(const q of p.patterns){q.tracks[p.channels.at(-1).id]=Array.from({length:q.length},()=>newStep());q.notes[p.channels.at(-1).id]=[];}
   await loadDocument(toDocument(p,'Built in',[]));await saveToFile('Built in');await until(()=>made.length===3&&!savingProject,'a plain song');
   assert(made[2]==='Built in.json'&&!$('dialog').open,'a built-in sound counts as an own one');
  }finally{window.showSaveFilePicker=picker;HTMLAnchorElement.prototype.click=click;URL.createObjectURL=make;$('licenceReview')?.close();close();await forget(items);}
 });
 await test('Phase 28.3 · a song file of either kind opens by dropping it, and names in it are text',async()=>{
  const items=await ownSong(690);await library.edit(items[1].id,{name:'<img src=x onerror="window.hacked=1">'});
  Project.channels[1].name='<img src=x onerror="window.hacked=1">';await loadDocument(projectDocument('<b>Bold</b>'));
  const [blob]=await saved(),json=JSON.stringify(projectDocument('Plain'));await forget(items);
  const drop=(...files)=>{const data=new DataTransfer();for(const f of files)data.items.add(f);$('studio').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:data}));};
  const count=library.index.size;
  drop(named(blob),named(blob));await until(()=>$('toast').textContent.includes('one song file'),'two at once');assert(sessionName==='Empty','opened one of two');
  drop(named(blob));await until(()=>sessionName==='<b>Bold</b>','the dropped song');assert(library.index.size===count+items.length,'its sounds');await until(()=>!switchingProject,'the end of opening');
  drop(new File([json],'x.json'));await until(()=>sessionName==='Plain','the dropped JSON');
  $('dialog').open||await saveToFile('x');assert($('content').textContent.includes('<img src=x'),'the name is not shown as text');close();await calm(30);
  assert(!window.hacked&&!document.querySelector('img[src="x"]'),'a name ran as code');
  // Dropping on the open list works, on another window it does not.
  $('openProject').click();await until(()=>$('dialog').open&&button('Open file'),'the list');drop(new File([json.replace('"Plain"','"Listed"')],'y.json'));await until(()=>sessionName==='Listed','dropped on the list');
  $('help').click();drop(named(blob));await until(()=>$('toast').textContent.includes('Close the editor'),'over Help');assert(sessionName==='Listed','opened over Help');close();
  await forget(items);
 });
 await test('Phase 28.3 · buildSong takes only what the song uses and says nothing of a sound that is gone',async()=>{
  const items=await ownSong(810);const [gone]=Project.channels.splice(Project.channels.findIndex(c=>c.sampleId===items[0].id),1);for(const p of Project.patterns){delete p.tracks[gone.id];delete p.notes[gone.id];}engine.invalidateScore();
  const {doc,sounds}=await readSong(await buildSong(projectDocument('Fewer')));
  assert(sounds.length===4&&!sounds.some(s=>s.hash===items[0].hash)&&doc.name==='Fewer',sounds.length+' sounds');await forget(items);
 });
}
