import {channelColors,colors} from '../theme.js';
import {count} from '../startup.js';
import * as limits from '../core/limits.js';
import {note} from './problems.js';
import {pad,range} from '../core/math.js';
import {Project,byId,makeChannel,sampleRefs} from '../core/project.js';
import {drumNames,instrumentFor,kit,missingPlugins,synthBank,synthKinds} from '../core/registry.js';
import {kitDrums,kitNames,kitSound,useKit} from '../core/kits.js';
import {library,noteName,parseBank,sizeLabel,timeLabel} from '../storage/library.js';
import {historyUses} from '../core/history.js';
import {bowedId,factoryPCM,starter,starterZones} from '../core/starter.js';
import {engine} from '../engine/audio-engine.js';
import {commitEdit} from './history.js';
import {SampleVoice,samplerDefaults} from '../engine/instruments.js';
import {builtins} from '../plugins.js';
import {$,btn,el,icon,options,toast,toggle,tint} from './dom.js';
import {chopWindow} from './chop.js';
import {stretchWindow} from './stretch.js';
import {putInTimeline} from './playlist.js';
import {current,updateViews,views} from './dock.js';
import {addChannel,insertChannel,insertChannels,renderRack,selectChannel} from './rack.js';
import {actionButton,askName,confirmAction,field,modal,popup} from './controls.js';
import {libraryReady,reviewBefore,shareBank,storageState} from './storage.js';
import {writeDown} from '../storage/unfinished.js';
import {drawPeaks} from './waveform.js';
import {licences} from '../core/sounds.js';
import {settings} from './instrument.js';
import {padDrop} from './pads.js';

let folderView='drums',importing=false,readingImports=0,lastReport='',previewToken=0,previewId=null,previewVoice=null;
let databaseReady=false;
const folderKey=name=>'folder:'+name;
function destination(){
 return folderView.startsWith('folder:')?folderView.slice(7):'My Samples';
}
function libraryStatus(message=''){
 const status=$('libraryStatus');
 const warn=databaseReady&&(!library.db||!!library.warning);
 status.classList.toggle('warn',warn);
 status.textContent=message||library.hashStatus||(warn?(library.warning||'Temporary storage only. Back up your samples before closing.') :
  databaseReady?(library.index.size?'Library • '+library.index.size+' saved locally':'Drop audio files or folders here'):'Opening library…');
}
function friendly(error){
 return error.name==='QuotaExceededError'?'Storage is full. Free browser storage and try again.':
  error.name==='NotAllowedError'?'Permission was denied. Enable microphone access for this site.':
  error.name==='NotFoundError'?'No recording device was found.':error.message||'The browser could not complete that action.';
}
function safe(fn){
 return async(...args)=>{try{return await fn(...args);}catch(error){if(!['Error','AbortError'].includes(error.name))note(error);toast(friendly(error),error.action??(error.name==='StorageGone'?['Save to file',()=>$('saveFile').click()]:null));}};
}
function browse(folder){
 folderView=folder;$('search').value='';$('library').scrollTop=0;
 views.Browser=true;updateViews();renderLibrary();
}
function folderChoices(){
 return [['drums','Built-in drums'],['synths','Synth sounds'],['sounds','Sounds'],['all','My Samples'],['favorites','★ Favorites'],[folderKey('My Samples'),'Unfiled'],
  ...[...library.folders].filter(f=>f!=='My Samples').map(f=>[folderKey(f),f])];
}
// Generate only visible thumbnails. Yield between recipes so opening the
// collection during playback doesn't block the scheduler for the whole pack.
const factoryThumbs=new IntersectionObserver(entries=>{
 for(const {target,isIntersecting} of entries){
  if(!isIntersecting)continue;
  factoryThumbs.unobserve(target);thumbQueue.push(target);
 }
 if(thumbQueue.length&&!thumbFrame)thumbFrame=requestAnimationFrame(drawFactoryThumb);
});
const thumbQueue=[];
let thumbFrame=0;
function drawFactoryThumb(){
 const canvas=thumbQueue.shift();
 if(canvas.isConnected){
  const item=starter.get(canvas.dataset.recipe);
  if(!item.peaks){const started=performance.now();factoryPCM(item);count('Starter sounds made',performance.now()-started);}
  drawPeaks(canvas.getContext('2d'),item.peaks,limits.THUMBNAIL,44,colors.wave);
 }
 thumbFrame=thumbQueue.length?requestAnimationFrame(drawFactoryThumb):0;
}
function thumbnail(item){
 const canvas=el('canvas');
 canvas.width=limits.THUMBNAIL;canvas.height=44;
 const context=canvas.getContext('2d');
 if(!item.peaks&&starter.has(item.id)){
  canvas.dataset.recipe=item.id;factoryThumbs.observe(canvas);
 }else drawPeaks(context,item.peaks,limits.THUMBNAIL,44,colors.wave);
 return canvas;
}
const KIND_COLORS={Bass:channelColors.fizz,Chords:channelColors.orchid,Lead:channelColors.sky};
function soundRow(name,help,hear,sign,color,addHelp,add){
 const row=el('div','sound');tint(row,color);row.append(btn(name,help,hear,'',sign),btn('',addHelp,add,'icon','plus'));return row;
}
function addSynth(name){
 const c=makeChannel('synth'),kind=Object.keys(synthKinds).find(k=>synthKinds[k].includes(name));
 insertChannel(Object.assign(c,{name,preset:name,synth:structuredClone(synthBank[name]),color:KIND_COLORS[kind],route:kind==='Bass'?2:3}));
}
// A song without drums gets the five that a beat needs.
function loadKit(name){
 stopPreview();
 if(kitDrums(Project).length){
  let changed=0;engine.change(()=>{engine.invalidateScore();changed=useKit(Project,name);});
  commitEdit('Use the kit '+name);renderRack();toast(name+': '+changed+(changed===1?' drum sounds':' drums sound')+' different now. Steps and names stay.');
 }else insertChannels(['kick','snare','clap','closed','open'].map(type=>Object.assign(makeChannel(type),kitSound(name,type))),null,'Add the kit '+name);
}
function renderLibrary(){
 const choices=folderChoices();options($('folderView'),choices,folderView);
 const list=$('library'),previous=list.scrollTop;
 const query=$('search').value.trim().toLowerCase();
 for(const thumb of list.querySelectorAll('[data-recipe]'))factoryThumbs.unobserve(thumb);
 list.replaceChildren();
 if(!importing)libraryStatus();
 const sounds=folderView==='sounds',filter=$('licenceFilter');
 toggle($('soundsTab'),sounds);filter.hidden=!sounds;
 $('libraryHeading').textContent=sounds?'Sounds':folderView==='drums'?'Drum synths':folderView==='synths'?'Advanced Synth':'Samples';
 if(folderView==='drums'){
  const matching=drumNames.filter(key=>kit[key].label.toLowerCase().includes(query));
  $('count').textContent=matching.length;
  for(const type of matching){
   const {label:name,color}=kit[type],row=el('div','sound');tint(row,color);
   const preview=btn(name,'Preview '+name+' • Drag to the Beat Grid to add',()=>{stopPreview();engine.previewDrum(type);},'',type);
   preview.draggable=true;preview.ondragstart=e=>e.dataTransfer.setData('application/x-clankerstudio-drum',type);
   row.append(preview,btn('','Add '+name+' to the Beat Grid',()=>addChannel(type),'icon','plus'));list.append(row);
  }
  const sets=kitNames.filter(name=>(name+' drum kits').toLowerCase().includes(query));
  if(sets.length)list.append(el('h3','soundGroup','Drum kits'));
  for(const name of sets)list.append(soundRow(name,'Preview the kit '+name,()=>{stopPreview();engine.previewKit(name);},'drumPads',channelColors.lemon,'Use '+name+' for all drums of the song',()=>loadKit(name)));
  if(!matching.length&&!sets.length)list.append(el('p','small','No matching drums'));
 }else if(folderView==='synths'){
  let count=0;
  for(const [kind,names] of Object.entries(synthKinds)){
   const matching=names.filter(name=>(name+' '+kind).toLowerCase().includes(query));count+=matching.length;
   if(matching.length)list.append(el('h3','soundGroup',kind));
   for(const name of matching){
    const row=soundRow(name,'Preview '+name+' • Drag to the Beat Grid to add',()=>{stopPreview();engine.previewSynth(name);},'synth',KIND_COLORS[kind],'Add '+name+' to the Beat Grid',()=>addSynth(name));
    row.firstChild.draggable=true;row.firstChild.ondragstart=e=>e.dataTransfer.setData('application/x-clankerstudio-drum','synth:'+name);list.append(row);
   }
  }
  $('count').textContent=count;if(!count)list.append(el('p','small','No matching sounds'));
 }else{
  const matching=(sounds?library.sounds():[...library.index.values()]).filter(item=>
   (sounds?(!filter.value||item.licence===filter.value):folderView==='all'||(folderView==='favorites'&&item.favorite)||folderKey(item.folder)===folderView)&&
   [item.name,...item.tags].some(value=>value.toLowerCase().includes(query))).sort((a,b)=>b.date-a.date);
  $('count').textContent=matching.length;
  if(!matching.length){
   const empty=el('div','',query||sounds?'No matching samples':folderView==='favorites'?'Star a sample to find it here.':'Drop sounds here or click Import to choose audio files.');
   empty.id='libraryEmpty';empty.insertAdjacentHTML('afterbegin',icon('sampler'));list.append(empty);
  }
  for(const item of matching){
   const row=el('div','sampleItem');row.dataset.sample=item.id;row.draggable=true;
   row.ondragstart=e=>{e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('application/x-clankerstudio-sample',item.id);};
   row.oncontextmenu=e=>{e.preventDefault();sampleMenu(e,item);};
   const top=el('div','flex'),bottom=el('div','flex');
   const favorite=btn(item.favorite?'★':'☆',item.favorite?'Remove favorite':'Add favorite',safe(async()=>{
    await library.edit(item.id,{favorite:!item.favorite});renderLibrary();
   }),'flat icon'+(item.favorite?' starred':''));
   top.append(btn(item.name,item.name+' • Click to preview or stop. Drag into the Beat Grid.',()=>previewSample(item),'flat grow sampleName'),
    ...(starter.has(item.id)?[]:[favorite]),btn('','Add sampler channel',()=>installSample(item),'flat icon','plus'));
   const wave=thumbnail(item);
   wave.title='Preview or stop • Drag to the Beat Grid, a sampler row or a drum pad';
   wave.onclick=()=>previewSample(item);
   const details=el('span','details grow',item.tags.join(', ')||item.folder);
   details.title=item.folder+' • '+sizeLabel(item.size)+(item.date?' • '+new Date(item.date).toLocaleDateString():'');
   const more=btn('','Sample actions',e=>sampleMenu(e.currentTarget,item),'flat icon','more');
   bottom.append(el('small','',timeLabel(item.duration)),details,more);
   const credits=el('div','credits');
   credits.append(el('strong','',starter.has(item.id)?'own / CC0':item.licence),item.author||'Unknown author');
   credits.title=(item.source||'Unknown source')+' · '+(item.rootNote==null?'No root':noteName(item.rootNote))+' · Click to audition';
   row.onclick=e=>{if(!e.target.closest('button,canvas'))previewSample(item);};
   row.append(top,credits,wave,bottom);
   row.classList.toggle('playing',item.id===previewId);list.append(row);
  }
 }
 list.scrollTop=previous;
}
function previewState(id){
 previewId=id;
 for(const row of $('library').querySelectorAll('.sampleItem'))row.classList.toggle('playing',row.dataset.sample===id);
}
function stopPreview(){
 previewToken++;
 if(previewVoice&&!previewVoice.cancelled)previewVoice.stop(engine.ctx.currentTime);
 if(engine.ctx)engine.stopPreviews();
 previewVoice=null;previewState(null);
}
const previewSample=safe(async item=>{
 const toggleOff=previewId===item.id;stopPreview();if(toggleOff)return;
 const token=previewToken;previewState(item.id);
 try{
  const buffer=await library.load(item.id);
  if(token!==previewToken)return;
  const time=engine.ctx.currentTime+.005;
  engine.limit(time);
  const c={...samplerDefaults(item),id:-1,end:buffer.duration,release:.009};
  previewVoice=new SampleVoice(engine,c,time,1,engine.preview,buffer,1,undefined,false);
  previewVoice.src.addEventListener('ended',()=>{
   if(token===previewToken){previewVoice=null;previewState(null);}
  },{once:true});
 }catch(error){if(token===previewToken)stopPreview();throw error;}
});
function sampleMenu(anchor,item){
 if(starter.has(item.id)){
  popup(anchor,[
   ['Open in new sampler',()=>installSample(item,null,true)],
   ['Put in the Timeline',safe(()=>putInTimeline(item))],
   ...playedBy(item),['Chop into slices',()=>chopWindow(item)],['Stretch or change pitch',()=>stretchWindow(item)],
   ['Sound details',()=>sampleDetails(item)],
   ['Download generated WAV',safe(async()=>download(await library.original(item.id),item.name+'.wav'))]
  ]);return;
 }
 const actions=[
  ['Open in new sampler',()=>installSample(item,null,true)],
  ['Put in the Timeline',safe(()=>putInTimeline(item))],
  ...playedBy(item),['Chop into slices',()=>chopWindow(item)],['Stretch or change pitch',()=>stretchWindow(item)],
  ['Rename',()=>askName('Rename sample',item.name,safe(async name=>{await library.edit(item.id,{name});renderLibrary();}),false)],
  ['Details, licence and tags',()=>sampleDetails(item)],
  ['Download original',()=>reviewBefore([item],safe(async()=>download(await library.original(item.id),item.name)))],
  ['Delete sample',safe(()=>deleteSample(item)),'danger']
 ];
 if(instrumentFor(current())?.id==='sampler'){
  const c=current();actions.splice(2,0,['Replace selected sampler',()=>installSample(item,c)]);
 }
 popup(anchor,actions);
}
async function deleteSample(item){
 if(sampleRefs(Project).has(item.id))throw new Error('Remove or replace this sound in the Beat Grid and Timeline before deleting it.');
 const uses=await library.usedBy(item.id);
 if(historyUses(item.id))uses.unshift('This project’s undo history');
 const remove=safe(async()=>{
  if(previewId===item.id)stopPreview();
  await library.remove(item.id);renderLibrary();
 });
 if(!uses.length){confirmAction('Delete sample','Permanently remove “'+item.name+'” from this browser library?',remove);return;}
 const box=modal('Delete sample'),list=el('ul');
 for(const use of uses)list.append(el('li','',use));
 box.append(el('p','warning','“'+item.name+'” is still used here. That work will be missing this sound.'),list,
  el('p','infoLine','Export a library backup first if you may need it again. Deleting cannot be undone.'));
 const cancel=btn('Cancel','Keep this sound',()=>$('dialog').close());
 $('dialogFoot').append(cancel,btn('Delete anyway','Permanently remove this sound',()=>{$('dialog').close();remove();},'danger'));
 cancel.focus();
}
function sampleDetails(item){
 const box=modal('Sample details');
 if(starter.has(item.id)){
  box.append(el('p','',item.name+' · '+item.author),el('p','',item.source),
   el('p','',item.tags.join(', ')+' · '+(item.rootNote==null?'No root':noteName(item.rootNote)+' · MIDI '+item.rootNote)),
   el('p','infoLine',item.id===bowedId?'Add to the Beat Grid for a three-zone instrument. Preview and Timeline use the C5 one-shot.':'Generated locally from a built-in recipe.'));
  actionButton('Done',()=>{});return;
 }
 box.append(el('p','',item.name),el('p','',timeLabel(item.duration)+' · '+sizeLabel(item.size)+' · '+item.channels+' ch · '+new Date(item.date).toLocaleString()));
 const folder=field(box,'Folder',el('select'));options(folder,[...library.folders].map(f=>[f,f]),item.folder);
 const tags=field(box,'Tags',el('input'));tags.type='text';tags.value=item.tags.join(', ');tags.placeholder='bass, dusty, analog';tags.maxLength=limits.TAG_INPUT;
 const author=field(box,'Author',el('input')),source=field(box,'Source',el('input'));
 author.value=item.author;source.value=item.source;author.maxLength=source.maxLength=limits.TEXT;
 const licence=field(box,'Licence',el('select'));options(licence,licences.map(x=>[x,x]),item.licence);
 const root=field(box,'Root note',el('select'));
 options(root,[['','Unspecified'],...range(limits.MIDI_KEYS).map(n=>[n,noteName(n)+' · '+n])],item.rootNote??'');
 box.append(el('p','infoLine','Use unknown until you have verified the licence. Royalty-free does not mean redistributable.'));
 $('dialogFoot').append(btn('Save','Save details to this library and the current project',safe(async()=>{
  await library.edit(item.id,{folder:folder.value,author:author.value.trim(),source:source.value.trim(),
   licence:licence.value,rootNote:root.value===''?null:Number(root.value),
   tags:[...new Set(tags.value.split(',').map(t=>t.trim()).filter(Boolean))]});
  renderLibrary();if(root.isConnected)$('dialog').close();
 }),'primary'));
}
function createFolder(){
 askName('Create a sample folder','',safe(async name=>{
  await library.folder(name);browse(folderKey(name));
 }),false);
}
function download(blob,name){
 const url=URL.createObjectURL(blob),link=el('a');
 link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60000);
}
// Returns the file name once the browser confirms the bytes are written, or null
// when all it can say is that a download was requested.
async function writeFile(blob,suggestedName,description,picker,fallback){
 if(!picker){fallback(blob,suggestedName);return null;}
 const extension=suggestedName.slice(suggestedName.lastIndexOf('.'));
 // Collecting the sounds of a large file can outlast the click that allows a picker.
 const handle=await picker({suggestedName,types:[{description,accept:{[blob.type]:[extension]}}]}).catch(error=>{if(error.name==='SecurityError')return null;throw error;});
 if(!handle){fallback(blob,suggestedName);return null;}
 const file=await handle.createWritable();
 try{await file.write(blob);await file.close();}
 catch(error){await file.abort().catch(()=>{});throw error;}
 return handle.name;
}
function showReport(){
 const box=modal('Import report'),text=el('div','',lastReport);text.id='libraryReport';box.append(text);
}
function showPlugins(){
 const box=modal('Plugins'),list=el('table','pluginList');
 box.append(el('p','infoLine','Built into this copy of Clankbox. Projects cannot install or run external code.'));
 box.append(el('p','infoLine','Browser → Sounds lists generated and imported samples by name, author, source, licence, tags and optional root note. Use the Sampler zone table for multisamples. Royalty-free does not mean redistributable. Only generated or CC0 sounds may be bundled.'));
 function row(fields,tag='td'){
  const tr=el('tr');
  for(const text of fields)tr.append(el(tag,'',String(text)));
  list.append(tr);
 }
 row(['Plugin ID','Version','Kind','Status'],'th');
 for(const p of missingPlugins(Project))row([p.id,p.version,p.kind,p.status]);
 for(const def of builtins.values())row([def.id,def.version,def.kind,
  def.label+(def.processor&&!engine.workletsReady?' · Requires AudioWorklet':' · Available')]);
 box.append(list);actionButton('Done',()=>{});
}
// `replace` is a Sampler channel, or a function that receives the chosen sounds.
function showPicker(replace=null){
 const receive=typeof replace==='function';
 const box=modal(receive?'Load sound':replace?'Replace sample':'Choose a sample');
 const search=el('input','grow');search.type='text';search.placeholder='Search your library';search.title='Search by name or tag';
 const top=el('div','flex');top.append(search,btn('Import','Choose an audio file',()=>{
  $('dialog').close();pickFiles($('audioFiles'),replace||true);
 },'primary','plus'));box.append(top);
 const results=el('div');results.id='samplePicker';box.append(results);
 const clearThumbs=()=>results.querySelectorAll('[data-recipe]').forEach(el=>factoryThumbs.unobserve(el));
 $('dialog').addEventListener('close',clearThumbs,{once:true});
 function list(){
  clearThumbs();results.replaceChildren();
  for(const item of library.sounds()){
   if(![item.name,...item.tags].join(' ').toLowerCase().includes(search.value.toLowerCase()))continue;
   const pick=btn('','Load '+item.name,()=>{$('dialog').close();if(receive)replace([item]);else installSample(item,replace,true);},'pick');
   pick.append(thumbnail(item),el('span','grow',item.name),el('small','',timeLabel(item.duration)));results.append(pick);
  }
  if(!results.children.length)results.append(el('p','','No matching samples.'));
 }
 search.oninput=list;list();search.focus();
}
async function loadForPlacement(id){
 readingImports++;
 try{await library.load(id);}finally{readingImports--;}
}
// Decode a group before any of it is installed. Sounds that no longer exist are
// skipped, and their owner shows a placeholder.
async function loadSounds(ids){
 const buffers=new Map();
 readingImports++;
 try{
  for(const id of new Set(ids))if(library.item(id))try{buffers.set(id,await library.load(id));}catch{}
  for(const [id,normal] of buffers)if(!library.cache.has(id))library.cache.set(id,{normal,reverse:null});
 }finally{readingImports--;}
}
// Keep the decoded buffers together until the channel owns them. The normal
// preview-cache eviction budget is smaller than a large user mapping.
async function loadMapping(zones,base){
 const buffers=new Map();
 readingImports++;
 try{
  for(const id of new Set([base,...zones.map(z=>z.sampleId)]))buffers.set(id,await library.load(id));
  for(const [id,normal] of buffers){
   if(!library.item(id))throw new Error('A mapped sound was removed.');
   if(!library.cache.has(id))library.cache.set(id,{normal,reverse:null});
  }
 }finally{readingImports--;}
}
const installSample=safe(async(item,target=null,open=false)=>{
 stopPreview();
 // The same sound again keeps its zones, its trim and all that was set. One that was missing plays again.
 if(target&&byId(target.id)===target&&target.sampleId===item.id){
  if(!library.cache.has(item.id)){await loadMapping(target.zones.filter(z=>library.item(z.sampleId)),item.id);library.evict(item.id);}
  if(open&&!$('dialog').open)settings(target);return;
 }
 const zones=starterZones(item.id);
 await loadMapping(zones,item.id);
 let c=target;
 if(c){
  if(byId(c.id)!==c||instrumentFor(c)?.id!=='sampler')throw new Error('That sampler was removed.');
  const d=library.cache.get(item.id).normal.duration;
  if(c.reverse)library.reversed(item.id);
  engine.change(()=>{
   for(const voice of engine.voices)if(voice.channel===c)voice.stop(engine.ctx.currentTime);
   Object.assign(c,{sampleId:item.id,zones,root:item.rootNote??c.root,start:0,end:d,loopStart:0,loopEnd:d,name:item.name});
  });
  selectChannel(c);renderRack();commitEdit('Replace sampler sound');
 }else{
  c=Object.assign(makeChannel('sampler'),samplerDefaults(item),{zones,name:item.name,color:channelColors.blueberry,route:1});
  insertChannel(c);
 }
 library.evict(item.id);
 if(open&&!$('dialog').open)settings(c);
});
// Instruments besides the Sampler that can play a sound: what their description makes of it becomes a new channel.
const playedBy=item=>[...builtins.values()].filter(def=>def.withSound).map(def=>[def.soundMenu,safe(async()=>{
 await loadForPlacement(item.id);const c=Object.assign(makeChannel(def.id),def.withSound(item),{name:item.name.slice(0,limits.TEXT)});
 insertChannel(c);library.evict(item.id);settings(c);
})]);
async function importEntries(entries,target=null,folders=[]){
 if(importing)throw new Error('Another import is running. Wait until it finishes.');
 importing=true;
 const imported=[],errors=[],received=[];let skipped=0;
 try{
  await libraryReady;
  for(const folder of folders)await library.folder(folder);
  for(const [i,{blob,info}] of entries.entries()){
   libraryStatus('Importing '+(i+1)+' / '+entries.length+'…');
   if(info.id&&library.index.has(info.id)){skipped++;continue;}
   try{
    const count=library.index.size,item=await library.add(blob,info);
    if(library.index.size===count)skipped++;else imported.push(item);
    if(typeof target==='function')received.push(item);
    else if(target)await installSample(item,i===0&&target!==true?target:null);
   }catch(error){errors.push(info.name+' — '+friendly(error));}
  }
  if(received.length)await target(received);
 }finally{importing=false;libraryStatus();}
 const summary=imported.length+' imported'+(skipped?' · '+skipped+' already in library':'')+(errors.length?' · '+errors.length+' failed':'');
 lastReport=[summary,...errors].join('\n');
 if(imported.length)browse('all');else renderLibrary();
 if(errors.length&&!$('dialog').open)showReport();else toast(summary);
 return imported;
}
function importFiles(files,target=null){
 const folder=destination();
 return importEntries(files.map(entry=>{
  const blob=entry.file||entry,path=entry.path||blob.webkitRelativePath||'';
  const dir=path.split('/').slice(0,-1).filter(part=>part.trim()).join('/');
  return {blob,info:{name:blob.name,folder:dir.slice(0,limits.TEXT)||folder}};
 }),target);
}
let fileTarget=null;
function pickFiles(input,target=null){
 fileTarget=target;input.value='';input.click();
}
async function flattenEntry(entry,files){
 if(entry.isFile){
  const file=await new Promise((resolve,reject)=>entry.file(resolve,reject));
  files.push({file,path:entry.fullPath});return;
 }
 if(!entry.isDirectory)return;
 const reader=entry.createReader();
 // Chromium may return a directory in batches of no more than 100 entries.
 while(true){
  const batch=await new Promise((resolve,reject)=>reader.readEntries(resolve,reject));
  if(!batch.length)break;
  for(const child of batch)await flattenEntry(child,files);
 }
}
function dropDestination(node){
 const rack=node.closest('#rack'),row=node.closest('.row[data-id]');
 const channel=row&&byId(Number(row.dataset.id));
 return {rack,row,channel:instrumentFor(channel)?.id==='sampler'?channel:null};
}
function clearDrop(){
 $('filesHint').hidden=true;
 document.querySelectorAll('.dropTarget').forEach(node=>{node.classList.remove('dropTarget');delete node.dataset.drop;});
}
// Recording is opt-in. Capture tracks are never connected to the master.
let micSession=null;
// While a recording runs or is being saved, the browser asks before it leaves the page.
const held=new Set(),askFirst=e=>{e.preventDefault();e.returnValue=true;};
function holdPage(session,on){
 if(on)held.add(session);else held.delete(session);
 if(held.size)window.addEventListener('beforeunload',askFirst);else window.removeEventListener('beforeunload',askFirst);
}
function releaseMic(session){
 holdPage(session,false);
 clearInterval(session.timer);
 for(const track of session.stream?.getTracks()||[])track.stop();
 if(micSession===session){
  micSession=null;$('micPanel').hidden=true;toggle($('mic'),false);$('mic').disabled=false;
 }
}
// `leaving`: the page goes away. What was written down stays, and the next visit offers it.
function endRecording(discard,leaving=false){
 const session=micSession;
 if(!session)return;
 if(session.end){session.end(discard,leaving);return;}
 session.discard=discard;if(leaving)session.copy?.leave();else if(discard)session.copy?.done();
 if(session.recorder?.state==='recording'){
  session.recorder.stop();
  for(const track of session.stream.getTracks())track.stop();
 }else if(!session.recorder)releaseMic(session);
}

function installBrowser(){
 $('libraryMenu').onclick=()=>popup($('libraryMenu'),[
  ['Plugins',showPlugins],
  ['New sample folder',createFolder],
  ['Export library backup',shareBank],
  ['Restore library backup',()=>$('bankFile').click()],
  ...(lastReport?[['Last import report',showReport]]:[])
 ]);
 $('newFolder').onclick=createFolder;
 $('soundsTab').onclick=()=>browse('sounds');
 options($('licenceFilter'),[['','All licences'],...licences.map(x=>[x,x])],'');
 $('licenceFilter').onchange=renderLibrary;
 $('search').oninput=renderLibrary;
 $('folderView').onchange=e=>browse(e.target.value);
 $('importAudio').onclick=()=>pickFiles($('audioFiles'));
 $('importFolder').onclick=()=>{
  if(!('webkitdirectory' in $('audioFolder'))){toast('Folder picking is unavailable. Select multiple files instead.');pickFiles($('audioFiles'));return;}
  pickFiles($('audioFolder'));
 };
 for(const input of [$('audioFolder'),$('audioFiles')]){
  input.onchange=safe(async()=>{const files=[...input.files];input.value='';if(files.length)await importFiles(files,fileTarget);});
 }
 $('bankFile').onchange=safe(async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file)return;
  readingImports++;
  let bank;
  try{bank=await parseBank(file);}finally{readingImports--;}
  const {entries,folders}=bank;
  confirmAction('Restore library','Merge '+entries.length+' audio files and their folders into this library? Existing sample IDs will be kept.',safe(()=>importEntries(entries,null,folders)));
 });
 window.addEventListener('dragover',e=>{
  const types=e.dataTransfer.types;
  if(!types.some(t=>['Files','application/x-clankerstudio-drum','application/x-clankerstudio-sample'].includes(t)))return;
  e.preventDefault();clearDrop();
  if(!$('overlay').hidden||$('dialog').open)return;
  const onPad=!types.includes('application/x-clankerstudio-drum')&&padDrop(e);
  if(onPad){
   onPad.node.classList.add('dropTarget');onPad.node.dataset.drop=onPad.label;e.dataTransfer.dropEffect='copy';return;
  }
  const {rack,row,channel}=dropDestination(e.target);
  const drum=types.includes('application/x-clankerstudio-drum');
  if(!rack&&!types.includes('Files'))return;
  const replace=channel&&!drum;
  (replace?row:rack||$('browser')).classList.add('dropTarget');
  e.dataTransfer.dropEffect='copy';
  $('filesHint').textContent=replace?'Replace '+channel.name:rack?'Create a channel for each sound':'Import into '+destination();
  $('filesHint').hidden=false;
 });
 window.addEventListener('dragleave',e=>{if(!e.relatedTarget)clearDrop();});
 window.addEventListener('dragend',clearDrop);
 window.addEventListener('drop',safe(async e=>{
  e.preventDefault();clearDrop();
  if(!$('overlay').hidden){toast('Start audio first, then drop your sounds.');return;}
  if($('dialog').open){toast('Close the editor before dropping files.');return;}
  const onPad=padDrop(e),{rack,channel}=dropDestination(e.target),data=e.dataTransfer;
  const drum=data.getData('application/x-clankerstudio-drum'),id=data.getData('application/x-clankerstudio-sample');
  if(rack&&drumNames.includes(drum)){addChannel(drum);return;}
  if(rack&&Object.hasOwn(synthBank,drum.replace(/^synth:/,''))){addSynth(drum.slice(6));return;}
  if(onPad&&library.item(id)){await onPad.put([library.item(id)]);return;}
  if(rack&&library.item(id)){await installSample(library.item(id),channel);return;}
  const files=[...data.files],items=[...data.items].filter(i=>i.kind==='file');
  // Taken before the first wait, which empties the drop. Only a folder needs its entry:
  // from a page opened as a file, Chrome cannot read a file through one.
  const parts=items.map(i=>{const entry=i.webkitGetAsEntry?.();return entry?.isDirectory?{entry}:{file:i.getAsFile()};});
  if(parts.some(p=>p.entry)){
   const all=[];
   readingImports++;
   try{for(const {entry,file} of parts)if(entry)await flattenEntry(entry,all);else if(file)all.push({file,path:file.name});}
   catch(error){throw location.protocol==='file:'?new Error('A folder cannot be dropped when Clankbox runs from a file. Use the folder button in the Browser.'):error;}
   finally{readingImports--;}
   if(!all.length)throw new Error('That folder contains no files.');
   await importFiles(all,onPad?.put||channel||rack&&true);
  }else if(files.length)await importFiles(files,onPad?.put||channel||rack&&true);
 }));
 $('micStop').onclick=()=>endRecording(false);
 $('micDiscard').onclick=()=>endRecording(true);
 $('mic').onclick=safe(async()=>{
  if(micSession){endRecording(false);return;}
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined')
   throw new Error('Microphone recording is unavailable. Try localhost or HTTPS and allow microphone access.');
  const session=micSession={folder:destination(),discard:false,chunks:[]};holdPage(session,true);
  $('micPanel').hidden=false;$('micTime').textContent='Allow mic…';$('micStop').disabled=true;
  $('mic').disabled=true;
  try{
   session.stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(session!==micSession){releaseMic(session);return;}
   const mime=['audio/webm;codecs=opus','audio/ogg;codecs=opus','audio/mp4'].find(type=>MediaRecorder.isTypeSupported(type));
   const rec=session.recorder=new MediaRecorder(session.stream,mime?{mimeType:mime}:{});
   session.copy=storageState.blocked?null:writeDown({kind:'file',type:rec.mimeType||mime||'audio/webm',folder:session.folder});
   rec.ondataavailable=e=>{if(e.data.size){session.chunks.push(e.data);if(!session.discard)session.copy?.add(e.data);}};
   rec.onerror=e=>{session.discard=true;releaseMic(session);toast('Recording failed. '+(e.error?.message||'Check the microphone.'));};
   rec.onstop=safe(async()=>{
    releaseMic(session);
    if(session.discard)return;
    const type=rec.mimeType||session.chunks[0]?.type||'audio/webm';
    const ext=type.includes('ogg')?'ogg':type.includes('mp4')?'m4a':'webm';
    const blob=new Blob(session.chunks,{type});
    const name='Recording '+new Date().toISOString().slice(0,19).replace(/[T:]/g,'-')+'.'+ext;
    if(!blob.size)throw new Error('Nothing was recorded. Try recording for longer.');
    holdPage(session,true);
    try{
     const saved=await importEntries([{blob,info:{name,folder:session.folder,tags:['mic']}}]);
     if(!saved.length)download(blob,name);session.copy?.done();
    }catch(error){download(blob,name);throw error;}finally{holdPage(session,false);}
   });
   rec.start(1000);$('micStop').disabled=false;$('mic').disabled=false;toggle($('mic'),true);
   const start=performance.now();
   const update=()=>{const s=Math.floor((performance.now()-start)/1000);$('micTime').textContent='● '+pad(Math.floor(s/60))+':'+pad(s%60);};
   update();session.timer=setInterval(update,250);
  }catch(error){releaseMic(session);throw error;}
 });
 window.addEventListener('pagehide',()=>endRecording(true,true));
}
function setImporting(value){importing=value;}
function setDownload(value){download=value;}
function setDatabaseReady(value){databaseReady=value;}
function setReadingImports(value){readingImports=value;}
function setMicSession(value){micSession=value;}
export {browse,clearDrop,deleteSample,download,friendly,importEntries,importFiles,importing,installBrowser,
 holdPage,installSample,libraryStatus,loadForPlacement,loadMapping,loadSounds,micSession,previewId,previewVoice,
 readingImports,renderLibrary,safe,sampleDetails,setDatabaseReady,setDownload,setImporting,
 setMicSession,setReadingImports,showPicker,stopPreview,writeFile};
