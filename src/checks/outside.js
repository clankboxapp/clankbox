// What a review from outside found in 1.5.2, and what became of it.
import {TEXT,VOICE_FOLDER} from '../core/limits.js';
import {Project,createProject,makeChannel,makePattern,newId,newStep,pianoNote,samplerDefaults,toDocument} from '../core/project.js';
import {validateDocument} from '../core/validation.js';
import {engine} from '../engine/audio-engine.js';
import {encodeWav} from '../engine/export.js';
import {library} from '../storage/library.js';
import {$} from '../ui/dom.js';
import {travelHistory} from '../ui/history.js';
import {checkDirty,projectDocument,saveToFile,savingProject} from '../ui/projects.js';

export async function outsideChecks({test,assert,until,nap,loadDocument}){
 const close=()=>{if($('dialog').open)$('dialog').close();},button=(text,box=$('dialog'))=>[...box.querySelectorAll('button')].find(b=>b.textContent.startsWith(text)||b.title===text);
 const menu=text=>{$('patterns').click();button(text,$('menu')).click();},clips=()=>Project.playlist.clips.map(c=>({...c})),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const piece=(p,track,start,length,offset=0)=>({id:newId(),type:'pattern',patternId:p.id,track,start,length,offset});
 // Three patterns of two bars, laid out as asked.
 async function song(lay){
  const p=createProject(true),kick=makeChannel('kick');p.channels=[kick];p.patterns=['One','Two','Three'].map(name=>makePattern(name,p.channels,32));p.pattern=p.patterns[0].id;
  for(const q of p.patterns)q.tracks[kick.id][0]=newStep({on:true});p.playlist.clips=lay(p.patterns);await loadDocument(toDocument(p,'Order',[]));close();
 }
 await test('Clankbox 1.7 · Song order without a change does nothing, also on two tracks and in a layered song',async()=>{
  for(const lay of [([a,b])=>[piece(a,0,0,32),piece(b,1,32,32)],([a,b])=>[piece(a,0,0,16,8),piece(b,1,0,32),piece(a,3,64,32)]]){
   await song(lay);const before=clips(),steps=Project.history.past.length,dirty=checkDirty();
   menu('Edit song order');button('Apply').click();await nap(30);
   assert(same(clips(),before),'the clips changed: '+JSON.stringify(clips()));assert(Project.history.past.length===steps&&checkDirty()===dirty&&!$('dialog').open,'an undo step for nothing');
  }
  // There and back again is no change either.
  menu('Edit song order');const before=clips(),steps=Project.history.past.length;button('Move down').click();button('Move up').click();button('Apply').click();assert(same(clips(),before)&&Project.history.past.length===steps,'moved there and back');
 });
 await test('Clankbox 1.7 · a new Song order keeps ids, cuts and tracks, says before what a layered song loses, and undoes once',async()=>{
  await song(([a,b])=>[piece(a,0,0,16,8),piece(b,1,0,32),piece(a,3,64,32)]);const before=clips(),[cut,long,last]=before,steps=Project.history.past.length;
  menu('Edit song order');const said=()=>$('content').querySelector('.warning').textContent;
  assert(said()==='This song has layered clips and gaps between its clips. If you change the order, Apply puts everything in a row and makes it 1 bar shorter.',said());
  button('Move down').click();button('Append').click();assert(said()==='This song has layered clips and gaps between its clips. Apply puts everything in a row and makes it 1 bar longer.',said());
  button('Apply').click();await nap(30);const now=clips();
  assert(same(now.slice(0,3),[{...long,start:0},{...cut,start:32},{...last,start:48}])&&now[3].track===3&&now[3].start===80&&now[3].length===32,'the row '+JSON.stringify(now));
  assert(Project.history.past.length===steps+1,'undo steps');travelHistory(false);assert(same(clips(),before),'Undo');
  // A plain row has nothing to warn of.
  await song(([a,b])=>[piece(a,0,0,32),piece(b,1,32,32)]);menu('Edit song order');assert($('content').querySelector('.warning').hidden,'a warning without a reason');button('Move down').click();button('Apply').click();
  assert(clips().map(c=>[c.track,c.start]).join()==='1,0,0,32'&&clips().every(c=>c.length===32),'two tracks '+JSON.stringify(clips()));close();
 });
 await test('Clankbox 1.7 · Save to file says which sounds are missing, promises nothing without them, and looks again before it writes',async()=>{
  const made=[],picker=window.showSaveFilePicker,click=HTMLAnchorElement.prototype.click,rate=engine.ctx.sampleRate,items=[];let tone=300;
  const add=async(name,freq)=>{const b=engine.ctx.createBuffer(2,9600,rate);for(const c of [0,1])b.copyToChannel(Float32Array.from({length:9600},(_,i)=>.4*Math.sin(2*Math.PI*freq*i/rate)),c);items.push(await library.add(new Blob([await new Response(await encodeWav(b,16)).arrayBuffer()],{type:'audio/wav'}),{name,folder:VOICE_FOLDER,licence:'own',tags:['mic']}));};
  const mine=async names=>{
   items.length=0;for(const [i,name] of names.entries())await add(name,tone+=37);const p=createProject(true),q=p.patterns[0];
   for(const item of items){const c=Object.assign(makeChannel('sampler'),samplerDefaults(item),{name:item.name});p.channels.push(c);for(const x of p.patterns){x.tracks[c.id]=Array.from({length:x.length},()=>newStep());x.notes[c.id]=[];}q.notes[c.id]=[pianoNote(60,0,4)];}
   await loadDocument(toDocument(p,'Mine',[]));close();
  };
  // As it is when the data of the browser was cleared, or the song came without its sounds.
  const blank=()=>loadDocument(toDocument(createProject(true),'Empty',[])),text=()=>$('content').textContent,lose=async gone=>{const doc=projectDocument();await blank();for(const item of gone)await library.remove(item.id);await loadDocument(doc);close();},wait=()=>until(()=>!savingProject,'the end of saving'),review=async()=>{await until(()=>made.length||$('licenceReview')?.open||$('dialog').open,'what comes next');if($('licenceReview')?.open)button('Continue',$('licenceReview')).click();};
  try{
   window.showSaveFilePicker=undefined;HTMLAnchorElement.prototype.click=function(){made.push(this.download);};
   await mine(['Voice 1','Door slam']);await lose([items[0]]);await saveToFile('Mine');
   assert(text().includes('1 of 2 sounds is in the file. Missing: Voice 1'),'some missing: '+text());assert(!/sounds the same/i.test(text())&&button('Save anyway')&&button('Cancel'),'a promise, or no way out: '+text());
   button('Cancel').click();await nap(60);assert(!made.length&&!$('dialog').open,'Cancel wrote something');
   await saveToFile('Mine');button('Save anyway').click();await review();await until(()=>made.length,'the file');await wait();assert(made[0]==='Mine.clankbox',made[0]);made.length=0;
   await mine(['Voice 2','Voice 3']);await lose(items);await saveToFile('Mine');await nap(60);
   assert(!made.length&&$('dialog').open&&text().includes('None of its 2 own sounds is in the file. Missing: Voice 2, Voice 3'),'all missing, and no word: '+made+' '+text());button('Cancel').click();
   // One goes away between the window and the file.
   await mine(['Voice 4','Voice 5']);await saveToFile('Mine');assert(text().includes('Sounds the same on another computer'),'nothing is missing yet');const kept=library.index.get(items[1].id);library.index.delete(items[1].id);button('Song with sounds').click();
   await review();await until(()=>made.length||$('dialog').open&&text().includes('Missing: Voice 5'),'the second question');assert(!made.length,'written without Voice 5');button('Cancel').click();await wait();library.index.set(items[1].id,kept);
  }finally{window.showSaveFilePicker=picker;HTMLAnchorElement.prototype.click=click;$('licenceReview')?.close();close();await loadDocument(toDocument(createProject(true),'Empty',[]));close();for(const id of [...library.index.keys()])if(/^(Voice \d|Door slam)$/.test(library.item(id).name))await library.remove(id);}
 });
 await test('Clankbox 1.7 · a copy of a pattern or a channel with a very long name can be saved',async()=>{
  await song(([a])=>[piece(a,0,0,32)]);Project.patterns[0].name='x'.repeat(TEXT-2)+'🎹';Project.channels[0].name='y'.repeat(TEXT);await loadDocument(projectDocument('Long'));close();
  menu('Clone pattern');const copy=Project.patterns.at(-1).name;assert(copy.length<=TEXT&&copy.endsWith('x copy'),'pattern '+copy.length);
  $('rows').children[0].querySelector('.left').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));button('Clone',$('menu')).click();const other=Project.channels.at(-1).name;
  assert(Project.channels.length===2&&other.length<=TEXT&&other.endsWith('y copy'),'channel '+other.length);validateDocument(projectDocument('Long'));
  await loadDocument(toDocument(createProject(true),'Empty',[]));close();
 });
}
