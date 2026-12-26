// Clankbox 1.0: songs from before it, and the two files that are never written again.
import {calm} from './calm.js';
import text234 from '../../test/fixtures/saved-by-23.4.json';
import text279 from '../../test/fixtures/saved-by-27.9.json';
import text283 from '../../test/fixtures/saved-by-28.3.json';
import lockedText from '../../test/locked/v9.json';
import lockedFile from '../../test/locked/song.clankbox';
import {Project,createProject,makeChannel,newStep,pianoNote,samplerDefaults,toDocument} from '../core/project.js';
import {encodeWav,renderAudio} from '../engine/export.js';
import {engine} from '../engine/audio-engine.js';
import {library} from '../storage/library.js';
import {readSong} from '../storage/song-file.js';
import {$} from '../ui/dom.js';
import {openFile,projectDocument,saveToFile,savingProject,switchingProject} from '../ui/projects.js';

const [by234,by279,by283,locked]=[text234,text279,text283,lockedText].map(text=>JSON.parse(text));
export async function releaseChecks({test,assert,until,nap,loadDocument}){
 const close=()=>{if($('dialog').open)$('dialog').close();};
 // Opens a file as a person does, and gives everything that was said about it.
 async function opened(file,name){
  await loadDocument(toDocument(createProject(true),'Before',[]));close();$('toast').textContent='';
  await openFile(file);await until(()=>projectDocument().name===name&&!switchingProject,name);
  const said=$('toast').textContent+($('dialog').open?$('dialog').textContent:'');close();return said;
 }
 // Compares every field and names the first one that differs.
 function apart(a,b,at=''){
  if(a===b)return '';
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return at+': '+JSON.stringify(a)+' was '+JSON.stringify(b);
  for(const key of new Set([...Object.keys(a),...Object.keys(b)])){const wrong=apart(a[key],b[key],at+'/'+key);if(wrong)return wrong;}
  return '';
 }
 const saved=()=>JSON.parse(JSON.stringify(projectDocument()));
 await test('Clankbox 1.0 · songs of 23.4, 27.9 and 28.3 open without a word about a newer version, and save as '+CLANKER_VERSION,async()=>{
  for(const doc of [by234,by279,by283]){
   const said=await opened(new File([JSON.stringify(doc)],'song.json'),doc.name),now=saved();
   assert(!/newer|needs Clankbox|could not/i.test(said),doc.name+' says '+said);
   assert(now.savedBy===CLANKER_VERSION&&now.version===9&&!now.needs.length,doc.name+' is saved by '+now.savedBy);
   assert(now.project.channels.length===doc.project.channels.length,'channels of '+doc.name);
   // Since 1.0.1 the Timeline decides between Pattern and Song, and all three have clips.
   assert(doc.project.playlist.clips.length>0,doc.name+' has no clips');
   if(doc.version===9){const wrong=apart({...now,savedBy:0},{...doc,savedBy:0,project:{...doc.project,mode:'song'}});assert(!wrong,doc.name+wrong);}
  }
 });
 await test('Clankbox 1.0 · the locked song opens and saves with every field as it was',async()=>{
  const said=await opened(new File([JSON.stringify(locked)],'v9.json'),locked.name),wrong=apart({...saved(),savedBy:0},{...locked,savedBy:0});
  assert(!wrong,wrong);assert(!/newer|needs Clankbox/i.test(said),said);
 });
 await test('Clankbox 1.0 · the locked song with its sound opens and gives back every field and byte',async()=>{
  const bytes=Uint8Array.from(atob(lockedFile),c=>c.charCodeAt(0)),file=new File([bytes],'song.clankbox'),end=76+new DataView(bytes.buffer).getUint32(8,true);
  const index=JSON.parse(new TextDecoder().decode(bytes.subarray(76,end))),[item]=index.items,{doc,sounds}=await readSong(file);
  assert(!apart(doc,index.song),apart(doc,index.song));
  assert(!apart(sounds[0].info,Object.fromEntries(Object.keys(sounds[0].info).map(k=>[k,item[k]]))),'the text beside the sound');
  try{
   const said=await opened(file,index.song.name),wrong=apart({...saved(),savedBy:0},{...index.song,savedBy:0});
   assert(!wrong,wrong);assert(!/newer|missing/i.test(said),said);
   const kept=new Uint8Array(await (await library.original(item.id)).arrayBuffer());
   assert(kept.length===item.size&&kept.every((v,i)=>v===bytes[end+i]),'the sound is not the same');
  }finally{await loadDocument(toDocument(createProject(true),'Empty',[]));close();if(library.index.has(item.id))await library.remove(item.id);}
 });

 // The same sound under two IDs, as an older library can hold it. Two Samplers play one each.
 async function twice(){
  const rate=engine.ctx.sampleRate,b=engine.ctx.createBuffer(2,Math.round(rate*.3),rate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=.6*Math.sin(2*Math.PI*523*i/rate)*(1-i/d.length);b.copyToChannel(d,1);
  const one=await library.add(await encodeWav(b,16),{name:'Bell',folder:'My Samples',author:'Me',source:'Here',licence:'own',tags:[]}),blob=await library.original(one.id),two={...one,id:'f'.repeat(32),name:'Bell again'};
  await library.write(['samples','originals','aliases'],s=>{s('samples').add(two,two.id);s('originals').add(blob,two.id);s('aliases').put({hash:two.hash,size:blob.size},two.id);});library.index.set(two.id,two);
  const p=createProject(true),q=p.patterns[0];
  for(const [i,item] of [one,two].entries()){const c=Object.assign(makeChannel('sampler'),samplerDefaults(item),{name:item.name});p.channels.push(c);for(const x of p.patterns){x.tracks[c.id]=Array.from({length:x.length},()=>newStep());x.notes[c.id]=[];}q.notes[c.id]=[pianoNote(60+i*3,i*6,3)];}
  await loadDocument(toDocument(p,'Twice',[]));close();return [one,two];
 }
 const button=(text,box=$('dialog'))=>[...box.querySelectorAll('button')].find(b=>(b.querySelector('strong')??b).textContent.trim()===text);
 const heard=async()=>(await renderAudio('pattern',.2)).getChannelData(0).slice(),peak=d=>d.reduce((m,v)=>Math.max(m,Math.abs(v)),0);
 // Every file that is written or offered as a download, and everything that was said meanwhile.
 async function saving(run){
  const picker=window.showSaveFilePicker,make=URL.createObjectURL,click=HTMLAnchorElement.prototype.click,out={files:[],said:[]};let last;
  const words=new MutationObserver(()=>out.said.push($('toast').textContent));words.observe($('toast'),{childList:true,characterData:true,subtree:true});
  window.showSaveFilePicker=undefined;URL.createObjectURL=blob=>{last=blob;return make.call(URL,blob);};HTMLAnchorElement.prototype.click=function(){out.files.push([this.download,last]);};
  try{await run(out);}finally{words.disconnect();window.showSaveFilePicker=picker;URL.createObjectURL=make;HTMLAnchorElement.prototype.click=click;}
  return out;
 }
 const empty=async items=>{await loadDocument(toDocument(createProject(true),'Empty',[]));close();for(const {id} of items)if(library.index.has(id))await library.remove(id);};
 await test('Clankbox 1.0 · U20 a song that uses the same sound under two IDs opens in an empty browser and sounds the same',async()=>{
  const items=await twice(),before=await heard();let back=[];
  try{
   assert(items[0].id!==items[1].id&&items[0].hash===items[1].hash,'the library holds it once');
   const {files}=await saving(async out=>{await saveToFile('Twice');button('Song with sounds').click();await until(()=>out.files.length&&!savingProject,'the file');});
   const file=new File([files[0][1]],files[0][0]),{doc,sounds}=await readSong(file);
   assert(sounds.length===1&&doc.samples.length===2&&doc.samples.every(s=>s.hash===items[0].hash&&s.size===items[0].size),sounds.length+' sounds for '+doc.samples.length+' entries');
   await empty(items);assert(items.every(i=>!library.index.has(i.id)),'the library is not empty');
   const said=await opened(file,'Twice');assert(!/missing|damaged/i.test(said),said);back=[...library.index.values()].filter(i=>i.hash===items[0].hash);assert(back.length===1,back.length+' in the library');
   const now=await heard();assert(now.length===before.length&&before.every((v,i)=>Math.abs(v-now[i])<3e-7),'the export differs');
   const pair=Project.channels.filter(c=>c.type==='sampler');assert(pair.length===2,'channels');
   for(const c of pair){c.mute=true;const rest=peak(await heard());c.mute=false;assert(rest>.05,'only one channel plays without '+c.name);}
  }finally{await empty([...items,...back]);}
 });
 await test('Clankbox 1.0 · U20 a file that would not open again is never saved, and Song only is offered',async()=>{
  const items=await twice(),{original}=library;
  try{
   // One bit of the sound is not what the library says it is.
   library.original=async id=>{const b=new Uint8Array(await (await original.call(library,id)).arrayBuffer());b[b.length-9]^=1;return new Blob([b],{type:'audio/wav'});};
   const out=await saving(async out=>{
    await saveToFile('Twice');button('Song with sounds').click();await until(()=>$('dialogTitle').textContent==='Nothing was saved'&&$('dialog').open,'the refusal');
    assert(!out.files.length,'a file was written');assert($('content').textContent.includes('would not open again, so nothing was saved'),$('content').textContent);
    button('Song only').click();await until(()=>out.files.length&&!savingProject,'the song only');
   });
   assert(out.files.length===1&&out.files[0][0]==='Twice.json','written '+out.files.map(f=>f[0]));assert(!out.said.some(s=>s.startsWith('Saved')),'it said '+out.said);
   // With a window for the place: it never opens for a broken file.
   const picker=window.showSaveFilePicker;let asked=0;
   try{window.showSaveFilePicker=async()=>{asked++;throw Error('asked');};await saveToFile('Twice');button('Song with sounds').click();await until(()=>$('dialogTitle').textContent==='Nothing was saved'&&$('dialog').open,'the second refusal');await calm(50);assert(!asked,'it asked for a place');}finally{window.showSaveFilePicker=picker;}
  }finally{library.original=original;close();await empty(items);}
 });
}
