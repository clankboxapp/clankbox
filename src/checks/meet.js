// Clankbox 1.5.2: from the phone to the computer. test/meet.mjs goes the whole way with the server script. Here the website is
// played by the page, so that Firefox checks the two windows too, and nothing leaves this page.
import {Project,createProject,makeChannel,toDocument} from '../core/project.js';
import {isLock,lockFor,makeMeeting,markOf} from '../core/meet.js';
import {linkBytes,linkOf,makeLink,readLink} from '../core/song-link.js';
import {readDocument} from '../core/validation.js';
import {library} from '../storage/library.js';
import {$} from '../ui/dom.js';
import {setTempo} from '../ui/transport.js';
import {fromPhone,toComputer} from '../ui/meet.js';
import {markClean,needsPrompt,saveProject} from '../ui/projects.js';
import {themeNames} from '../theme.js';
import {audit} from './audit.js';

export async function meetChecks({test,assert,until,loadDocument}){
 const doc=(name,tempo)=>{const p=createProject(true);p.tempo=tempo;return JSON.parse(JSON.stringify(toDocument(p,name,[])));};
 const button=text=>[...$('dialogFoot').querySelectorAll('button')].find(b=>b.textContent===text&&!b.hidden),press=text=>{const b=button(text);if(!b)throw Error('no button '+text+' in '+$('dialog').textContent);b.click();};
 const says=text=>until(()=>$('dialog').open&&$('dialog').textContent.includes(text),'the words '+text),back=async()=>{if($('dialog').open)$('dialog').close();await loadDocument(doc('Afterwards',120));if($('dialog').open)$('dialog').close();$('toast').hidden=true;markClean();};
 // The window reads well in every theme.
 const looks=()=>{const root=document.documentElement,was=root.dataset.theme;try{for(const theme of themeNames){root.dataset.theme=theme;const wrong=[...audit($('dialog'))];assert(!wrong.length,theme+': '+wrong.join(' | '));}}finally{if(was===undefined)delete root.dataset.theme;else root.dataset.theme=was;}};
 const bytesOf=async d=>linkBytes(await makeLink(d));

 await test('Clankbox 1.5.2 · the computer shows letters, opens only a real song, asks first, and keeps the work that is open',async()=>{
  const Real=window.WebSocket,lines=[];
  window.WebSocket=class{constructor(url){this.url=url;this.readyState=1;this.sent=[];lines.push(this);setTimeout(()=>this.onmessage?.({data:JSON.stringify({code:'k7x2ab',minutes:10})}));}send(t){this.sent.push(t);}close(){this.readyState=3;}};
  try{
   await loadDocument(doc('Mine',101));markClean();setTempo(102);
   const wait=async()=>{await fromPhone();await says('k7x 2ab');return lines.at(-1);},hand=async(line,bytes,lock=new URL(line.url).searchParams.get('lock'))=>{const n=line.sent.length;line.onmessage({data:(await lockFor(lock,bytes)).buffer});await until(()=>line.sent.length>n,'an answer');return line.sent.at(-1);};
   let line=await wait();assert(line.url.startsWith('wss://clankbox.app/api/m?lock=')&&isLock(new URL(line.url).searchParams.get('lock')),'the line goes to '+line.url);
   looks();
   // Locked for somebody else, no song at all, and a song with a broken setting.
   assert(await hand(line,await bytesOf(doc('Other',90)),(await makeMeeting()).lock)==='no','it took a song for another computer');
   assert(await hand(line,new TextEncoder().encode('\x01no song at all'))==='no','it took something that is no song');
   const bad=doc('Bad',90);bad.project.master.volume=3;assert(await hand(line,await bytesOf(bad))==='no','it took a broken song');assert($('dialogTitle').textContent==='From my phone','the window is gone');
   // A real one. Nothing opens by itself, and unsaved work is asked for.
   assert(await hand(line,await bytesOf(doc('From the bus',143)))==='yes','it refused the song');await says('Your song is here');assert(line.readyState===3,'the line stays open');assert($('content').textContent.includes('“From the bus”')&&Project.tempo===102,'it opened by itself');
   press('Open this song');await until(()=>$('dialogTitle').textContent!=='Your song is here'||Project.tempo===143,'the next step');assert(Project.tempo===102&&$('dialog').open,'unsaved work is gone without a question');$('dialog').close();
   markClean();line=await wait();assert(lines.at(-1).url!==lines.at(-2).url,'the same lock twice');await hand(line,await bytesOf(doc('From the bus',143)));await says('Your song is here');press('Open this song');await until(()=>Project.tempo===143&&!$('dialog').open,'opening');assert(needsPrompt(),'it counts as saved');
   // Kept for later, under a name that is free.
   markClean();for(let i=0;i<2;i++){line=await wait();await hand(line,await bytesOf(doc('Kept',99)));await says('Your song is here');press('Keep for later');await until(()=>!$('dialog').open,'keeping');}
   const kept=(await library.read('projects')).filter(r=>/^Kept/.test(r.doc.name));assert(new Set(kept.map(r=>r.doc.name)).size===2,'kept '+kept.map(r=>r.doc.name));for(const r of kept)readDocument(JSON.stringify(r.doc));assert(Project.tempo===143,'keeping opened it');
   // Leaving ends it, and an end from outside offers new letters.
   line=await wait();press('Cancel');await until(()=>line.readyState===3,'the end of the line after Cancel');line=await wait();line.onclose({reason:'time'});await says('These letters have run out');assert(!$('dialog').querySelector('.meetLetters'),'the old letters stay');assert(document.activeElement===button('New letters'),'Enter does not ask again');
  }finally{window.WebSocket=Real;await back();}
 });
 await test('Clankbox 1.5.2 · the phone sends the song that is open, locked and only after Send, and says what to do when it cannot',async()=>{
  const real=window.fetch,asked=[],meeting=await makeMeeting();let answers={},packet=null;
  window.fetch=async(url,options)=>{if(!String(url).startsWith('https:'))return real.call(window,url,options);const method=options.method??'GET';asked.push(method+' '+url);const status=answers[method]??200;if(status===0)throw new TypeError('Failed to fetch');if(method==='POST')packet=new Uint8Array(options.body);return new Response(JSON.stringify({lock:meeting.lock}),{status});};
  const type=text=>{const f=$('content').querySelector('.meetType');f.value=text;press('Send');};
  try{
   await loadDocument(doc('On the bus',131));markClean();setTempo(132);await toComputer();assert(document.activeElement===$('content').querySelector('.meetType')&&!asked.length,'asked before Send');
   looks();
   type('k7x2a');await says('Type the six letters');assert(!asked.length,'asked with half a code');
   for(const [set,words,file] of [[{GET:404},'No computer is waiting',false],[{GET:429},'That was too often',false],[{GET:0},'could not be sent just now',true],[{GET:503},'could not be sent just now',true],[{POST:422},'could not open this song',true],[{POST:504},'could not be sent just now',true],[{POST:409},'could not be sent just now',true]]){
    answers=set;type('K7X 2AB');await says(words);await until(()=>!button('Send').disabled,'Send again');assert(!!button('Save to file')===file,words+': Save to file '+!file);
   }
   answers={};type('k7x-2ab');await says('is on your computer');assert(asked.at(-1)==='POST https://clankbox.app/api/m/k7x2ab','sent to '+asked.at(-1));
   const got=await readLink(linkOf(await meeting.open(packet)));assert(got.name===$('projectName').textContent.trim()&&got.project.tempo===132,'sent '+got.name+' '+got.project.tempo);assert(Project.tempo===132&&needsPrompt(),'sending changed or saved the song');press('Done');
   // From a QR code: another computer than the one on the picture gets nothing. And another song can be chosen.
   await saveProject('Saved one');await loadDocument(doc('Second',88));markClean();setTempo(89);packet=null;await toComputer({code:'k7x2ab',mark:await markOf((await makeMeeting()).lock)});press('Send');await says('does not belong to that computer');assert(!packet,'sent all the same');$('dialog').close();
   await toComputer({code:'k7x2ab',mark:await markOf(meeting.lock)});const which=$('content').querySelector('select'),at=[...which.options].findIndex(o=>o.textContent==='Saved one');assert(at>0,'the saved song is not offered');which.value=at;which.onchange();press('Send');await says('is on your computer');assert((await readLink(linkOf(await meeting.open(packet)))).project.tempo===132,'another song than the chosen one');$('dialog').close();
   // Sounds of one's own travel in a file.
   const p=createProject(true),c=makeChannel('sampler');Object.assign(c,{name:'Lost',sampleId:'my own',zones:[],start:0,end:1,loopStart:0,loopEnd:1});p.channels.push(c);for(const q of p.patterns){q.notes[c.id]=[];q.tracks[c.id]=structuredClone(q.tracks[p.channels[0].id]);}
   await loadDocument(toDocument(p,'Own sounds',[{id:'my own',name:'Rain',author:'',source:'',licence:'own',tags:[],rootNote:null}]));if($('dialog').open)$('dialog').close();
   await toComputer();assert(/sounds of your own/.test($('content').textContent)&&!button('Send')&&button('Save to file'),'own sounds: '+$('dialog').textContent);
  }finally{window.fetch=real;await back();}
 });
}
