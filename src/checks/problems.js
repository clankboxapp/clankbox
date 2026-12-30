// Phase 28.3: Report a problem. What it knows after a fault, and what it keeps to itself.
import {calm} from './calm.js';
import {Project,createProject,makeFx,toDocument} from '../core/project.js';
import {withBroken} from './broken.js';
import {encodeWav} from '../engine/export.js';
import {engine} from '../engine/audio-engine.js';
import {library} from '../storage/library.js';
import {journal} from '../core/journal.js';
import {GUIDE_ADDRESS} from '../environment.js';
import {$} from '../ui/dom.js';
import {clean,collect,DATA,known,parts,reportText} from '../ui/report.js';
import {problem,showReport} from '../ui/problems.js';
import {commitEdit} from '../ui/history.js';
import {installSample,safe} from '../ui/browser.js';
import {projectDocument} from '../ui/projects.js';

export async function problemChecks({test,assert,until,nap,loadDocument}){
 const blank=()=>loadDocument(toDocument(createProject(true),'Empty',[]));
 // A sound of the user's own, on a channel of its own if asked.
 const addSample=async(name,use=false)=>{
  const rate=engine.ctx.sampleRate,b=engine.ctx.createBuffer(2,rate/4,rate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.sin(i*.05+name.length)*.3;b.copyToChannel(d,1);
  const item=await library.add(await encodeWav(b,16),{name,folder:'My Samples',author:name,source:name,licence:'own',tags:[]});if(use)await installSample(item);$('dialog').close();return item;
 };
 const button=(text,root=$('dialog'))=>[...root.querySelectorAll('button')].find(b=>b.textContent===text);
 const data=text=>JSON.parse(text.slice(text.lastIndexOf('\n'+DATA+'\n')+DATA.length+2));
 // Names nobody has in the code, not even in this file.
 const odd=k=>k+Math.random().toString(36).replace(/[^a-z]/g,'').slice(0,8);
 const files=async(job)=>{
  const made=[],create=URL.createObjectURL,click=HTMLAnchorElement.prototype.click,picker=window.showSaveFilePicker;
  URL.createObjectURL=blob=>{made.push({blob});return 'blob:none';};HTMLAnchorElement.prototype.click=function(){made.at(-1).name=this.download;};window.showSaveFilePicker=undefined;
  try{await job();await until(()=>made.at(-1)?.name,'the file');return {name:made[0].name,text:await made[0].blob.text()};}
  finally{URL.createObjectURL=create;HTMLAnchorElement.prototype.click=click;window.showSaveFilePicker=picker;}
 };
 await test('Phase 28.3 · an unexpected error says one plain sentence with a button, once, and the report counts it',async()=>{
  // An error of an earlier check may have been told in the last minute.
  const real=performance.now;performance.now=()=>real.call(performance)+7e4;
  const toast=$('toast');let shown=0;const seen=new MutationObserver(()=>{if(toast.textContent.includes('went wrong'))shown++;});seen.observe(toast,{childList:true});
  try{
   for(let i=0;i<40;i++)problem(new TypeError('x is not a function'));problem(new RangeError('another one'));await calm(20);
   assert(!toast.hidden&&toast.textContent.startsWith('Something went wrong. Your song is still open.'),'it says '+toast.textContent);assert(shown===1,'told '+shown+' times');
   button('Report',toast).click();assert($('dialogTitle').textContent==='Report a problem','the button opens '+$('dialogTitle').textContent);$('dialog').close();
   const list=data(reportText(await collect())).Errors,first=list.find(e=>e.Message==='TypeError · x is not a function');
   assert(first?.Times===40&&/^\d\d:\d\d:\d\d$/.test(first.Time),'the first error is '+JSON.stringify(first));assert(first.Calls.length>1&&first.Calls.every(c=>/ · (page|sound processors|browser extension) \d+:\d+$/.test(c)),'calls '+first.Calls);
   for(let i=0;i<30;i++)problem(new RangeError('number '+i));assert(journal.errors.length===20&&journal.errors.at(-1).text.includes('number 29'),journal.errors.length+' errors');
   // What a button could not do and has a plain message for is no fault of the app.
   await safe(async()=>{throw Error('Choose a shorter loop region.');})();assert(!journal.errors.some(e=>e.text.includes('shorter')),'an answer to the user is listed');
   await safe(async()=>{throw new DOMException('gone','InvalidStateError');})();assert(journal.errors.at(-1).text.includes('InvalidStateError'),'a failure behind a button is missing');
   for(let i=0;i<70;i++){Project.tempo=100+i;commitEdit('Change tempo '+i);}assert(journal.actions.length===50,journal.actions.length+' actions');
  }finally{seen.disconnect();performance.now=real;}
 });
 await test('Phase 28.3 · without the tick, no name, no path and nothing typed as a name is in the report',async()=>{
  await blank();
  const [song,channel,pattern,strip,sound,before,preset]=['Qsong','Qchannel','Qpattern','Qstrip','Qsound','Qbefore','Qpreset'].map(odd);
  const item=await addSample(sound),doc=projectDocument(song);
  doc.project.channels[0].name=before;doc.project.patterns[0].name=pattern;doc.project.mixer[0].name=strip;await loadDocument(doc);
  // The old name of a renamed channel is in the undo label and in the titles that were clicked.
  const c=Project.channels[0];commitEdit('Rename '+before);$('row'+c.id).querySelector('.name,.channel button,button').click();commitEdit('Mute '+c.name+' ');Project.tempo++;commitEdit('Route '+c.name);
  c.name=channel;Project.tempo++;commitEdit('Load '+preset+' preset');$('help').click();$('dialog').close();
  const secret=[song,'C:\\Users\\'+channel+'\\Music\\take 1.wav','/home/'+pattern+'/music/take.wav','file:///C:/Users/'+strip+'/index.html','blob:http://x/'+sound,'“'+before+' said”','"a piece of '+preset+'"'];
  for(const [i,s] of secret.entries()){problem(new TypeError('failed '+i+' at '+s));problem(new Error('Could not find '+s));}
  try{JSON.parse(preset+' lyrics');}catch(error){problem(error);}
  const text=reportText(await collect());
  for(const s of [song,channel,pattern,strip,sound,before])assert(!text.includes(s),s+' is in the report · '+text.split('\n').find(l=>l.includes(s)));
  assert(!/take|Users|home\/|music/i.test(text),'a path is in the report');
  assert(clean("Cannot read properties of undefined (reading 'notes')").includes("'notes'"),'the word that helps is gone');
  assert(known('Change tempo')==='Change tempo'&&known('Mute '+before)==='Mute …'&&known(before)==='','known '+[known('Change tempo'),known('Mute '+before),known(before)]);
  assert(text.includes('Window opened · Clankbox help'),'the words that help are gone');assert(library.item(item.id),'the library changed');
 });
 await test('Phase 28.3 · with the tick, the song from the report opens and equals the original, and the file is what the window shows',async()=>{
  await blank();await addSample(odd('Rsound'),true);const original=JSON.stringify(projectDocument()),happened='It said “no” \u2014 <b>twice</b>\n'+DATA+'\nand stopped';
  $('help').click();button('Report a problem').click();
  const [what]=$('dialog').querySelectorAll('.field textarea'),tick=$('reportSong'),view=$('problemReport');
  assert(document.activeElement===what&&!tick.checked,'the tick is on');what.value=happened;what.dispatchEvent(new Event('input',{bubbles:true}));
  await until(()=>view.value.startsWith('Clankbox report'),'the text');assert(!data(view.value).Song,'the song is in it without the tick');
  assert($('dialog').textContent.includes('Imported sounds are not included: 1.')&&$('dialog').textContent.includes('This file is not sent by itself.'),'what the window says');
  tick.click();const {name,text}=await files(()=>button('Save report').click());
  assert(/^Clankbox report \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d\.txt$/.test(name),'file name '+name);assert(text===view.value,'the file is not what the window shows');
  const all=data(text);assert(all.happened===happened,'the answer changed');$('dialog').close();
  await blank();await loadDocument(all.Song);assert(JSON.stringify(projectDocument())===original,'the song differs');
  let copied='';const clipboard=Object.getOwnPropertyDescriptor(navigator,'clipboard');Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async t=>{copied=t;}}});
  try{showReport();$('reportSong').click();button('Copy').click();await until(()=>copied,'the copy');assert(!data(copied).Song,'Copy takes the song along');}
  finally{delete navigator.clipboard;if(clipboard)Object.defineProperty(navigator,'clipboard',clipboard);$('dialog').close();}
 });
 await test('Phase 28.3 · an effect that stops and an error in the page are both in the report, with time and place',async()=>{
  await blank();const doc=projectDocument();doc.project.mixer[1].slots[2]=makeFx('gate');
  await withBroken('clankerstudio-gate',()=>loadDocument(doc));await until(()=>journal.faults.some(f=>f.type==='gate'&&f.place==='Insert 2 · slot 3'),'the fault');
  // The harness fails on an error that nobody catches. ship.mjs causes one of those in the shipped page.
  try{null.missing();}catch(error){problem(error);}
  const text=reportText(await collect()),{Faults:faults,Errors:errors}=data(text);
  assert(faults['Stopped on this visit'].some(f=>/^\d\d:\d\d:\d\d · gate · Insert 2 · slot 3$/.test(f)),'faults '+JSON.stringify(faults));assert(faults['Not playing as set now'].some(f=>f.includes('gate · Insert 2 · slot 3')),'now '+JSON.stringify(faults));
  assert(errors.some(e=>/missing/.test(e.Message)&&/ · page \d+:\d+$/.test(e.Calls[0])),'errors '+JSON.stringify(errors));await blank();
 });
 await test('Phase 28.3 · a part of the report that breaks or hangs says so, and the rest arrives',async()=>{
  const {Sound,Storage}=parts;
  try{
   parts.Sound=async()=>{throw Error('broken');};parts.Storage=()=>new Promise(()=>{});
   const facts=await collect(),text=reportText(facts);assert(facts.Sound==='not available'&&facts.Storage==='not available','parts '+facts.Sound+' '+facts.Storage);
   assert(/\nSound\n {2}not available\n/.test(text),'the summary');for(const name of Object.keys(parts))if(name!=='Sound'&&name!=='Storage')assert(facts[name]!=='not available',name+' is missing too');
  }finally{Object.assign(parts,{Sound,Storage});}
  const {Sound:sound}=await collect();
  assert(sound['Sample rate']===engine.ctx.sampleRate&&sound['Mixer peaks'].Master&&sound['Not a number in']==='nothing','sound '+JSON.stringify(sound));
 });
 await test('Phase 28.3 · Help is short, folds its lists and opens the guide only on a click with a connection',async()=>{
  const opened=[],open=window.open,line=Object.getOwnPropertyDescriptor(navigator,'onLine');let on=true;
  window.open=(...a)=>{opened.push(a);return null;};Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>on});
  try{
   $('help').click();const box=$('content'),folds=[...box.children].filter(n=>n.tagName==='DETAILS');
   const words=[...box.children].filter(n=>n.tagName!=='DETAILS').map(n=>n.innerText).join(' ').split(/\s+/).length+folds.at(-1).querySelectorAll(':scope>p').length*45;
   assert(words<=600,words+' words');assert(folds.map(f=>f.open+f.firstChild.textContent).join()==='falseKeyboard shortcuts,falseSounds and licences','folds '+folds.map(f=>f.firstChild.textContent));
   assert(box.querySelectorAll('.licence').length===2&&/SIL OPEN FONT LICENSE/i.test(folds[1].textContent),'the font licences');
   for(const name of ['Full guide','Report a problem']){const r=button(name).getBoundingClientRect(),d=box.getBoundingClientRect();assert(r.height&&r.bottom<=Math.min(d.bottom,innerHeight)&&r.top>=d.top,name+' needs scrolling');}
   assert(!opened.length,'opened by itself');assert(box.textContent.includes('needs the internet'),'no note');
   button('Full guide').click();assert(JSON.stringify(opened)===JSON.stringify([[GUIDE_ADDRESS,'_blank','noopener,noreferrer']])&&GUIDE_ADDRESS==='https://clankbox.app/guide/','opened '+JSON.stringify(opened));
   on=false;button('Full guide').click();assert(opened.length===1&&$('toast').textContent==='The full guide needs the internet. The basics are here in Help.','offline '+$('toast').textContent);
   on=true;$('dialog').close();showReport();assert($('content').textContent.includes('This file is not sent by itself. The Full guide says where to send this file, and a screenshot helps.'),'the line about sending');
   button('Where to send it').click();assert(opened.length===2&&JSON.stringify(opened[1])===JSON.stringify(['https://clankbox.app/guide/#report','_blank','noopener,noreferrer']),'sent to '+JSON.stringify(opened));
   on=false;button('Where to send it').click();assert(opened.length===2&&/^The full guide needs the internet/.test($('toast').textContent),'offline from the report');
  }finally{window.open=open;delete navigator.onLine;if(line)Object.defineProperty(navigator,'onLine',line);$('dialog').close();}
 });
}
