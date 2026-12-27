// From the phone to the computer. The computer shows six letters and a QR code, the phone locks one song and sends it there.
// Nothing is sent before somebody opens "From my phone" or presses Send. The other side is server/short-links/worker.js.
import * as limits from '../core/limits.js';
import {isLock,isMark,lockFor,makeMeeting,markOf,readCode,showCode} from '../core/meet.js';
import {linkBytes,linkOf,linksWork,makeLink,readLink} from '../core/song-link.js';
import {validateDocument} from '../core/validation.js';
import {freeName} from '../core/free-name.js';
import {QR_SIZE,qr} from '../core/qr.js';
import {starter} from '../core/starter.js';
import {act} from '../core/journal.js';
import {itemId,library} from '../storage/library.js';
import {$,btn,el,toast} from './dom.js';
import {field,modal} from './controls.js';
import {safe} from './browser.js';
import {onPhone,saveFirst} from './phone.js';
import {applyTyping} from './typing.js';
import {showOnStart} from './song-link.js';
import {ask,shortLinksWork,site} from './short-link.js';
import {markUnsaved,needsPrompt,openRequested,projectDocument,projectKey,requireDB,requireProjectIdle,saveToFile} from './projects.js';

const HASH=/^#to=([a-z0-9]{6})\.([\w-]{22})$/;
export const meetingsWork=()=>linksWork()&&shortLinksWork()&&typeof WebSocket==='function';
const called=name=>'“'+(name.length>limits.PROJECT_NAME?name.slice(0,limits.PROJECT_NAME)+'…':name)+'”';

/* The computer */
function drawCode(text){
 const edge=4,size=QR_SIZE+2*edge,NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg'),path=document.createElementNS(NS,'path');
 svg.setAttribute('viewBox','0 0 '+size+' '+size);svg.setAttribute('class','meetPicture');svg.setAttribute('role','img');svg.setAttribute('aria-label','QR code with the same letters');
 path.setAttribute('d',qr(text).flatMap((row,y)=>row.map((v,x)=>v?'M'+(x+edge)+' '+(y+edge)+'h1v1h-1z':'')).join(''));svg.append(path);return svg;
}
export async function fromPhone(){
 requireProjectIdle();
 const box=modal('From my phone'),foot=$('dialogFoot'),state=el('p','infoLine','Getting your letters…'),place=el('div','meetPlace');state.setAttribute('aria-live','polite');
 let line=null,beat=0,over=false;
 const stop=()=>{over=true;clearInterval(beat);line?.close();};$('dialog').addEventListener('close',stop,{once:true});
 const leave=btn('Cancel','Go back to the song',()=>$('dialog').close());foot.append(leave);box.append(place,state);
 const ended=said=>{
  if(over)return;stop();$('dialog').removeEventListener('close',stop);place.replaceChildren();state.textContent=said;
  const again=btn('New letters','Show six new letters',safe(fromPhone),'primary');foot.replaceChildren(leave,again);again.focus();
 };
 const meeting=await makeMeeting(),mark=await markOf(meeting.lock);if(over)return;
 let code='',seen=Date.now();
 try{line=new WebSocket(site().replace(/^http/,'ws')+'/api/m?lock='+meeting.lock);}catch{ended('clankbox.app could not be reached. Check your connection and try again.');return;}
 line.binaryType='arraybuffer';
 line.onclose=({reason})=>ended(!code?'clankbox.app could not be reached. Check your connection and try again.':reason==='time'?'These letters have run out.':reason==='tries'?'Something was sent here that is no song. The letters have ended.':'The connection was lost, so these letters have ended.');
 line.onmessage=async({data})=>{
  // Another window took this place.
  if(!place.isConnected)stop();
  seen=Date.now();if(data==='!'||over)return;
  if(typeof data==='string'){
   let minutes;try{({code,minutes}=JSON.parse(data));}catch{}
   code=readCode(code);if(!code){line.close();return;}
   const letters=el('output','meetLetters',showCode(code)),how=el('div','meetHow');letters.setAttribute('aria-label','Letters '+[...code].join(' '));
   how.append(el('p','','On your phone, open Clankbox. Tap Menu, then To my computer, and type:'),letters,el('p','','Or point its camera at the picture.'));
   place.replaceChildren(how,drawCode(site()+'/studio/#to='+code+'.'+mark));
   state.textContent='Waiting for a song. The letters work for '+minutes+' minutes and for one song.';return;
  }
  const bytes=await meeting.open(new Uint8Array(data));let doc=null;
  // The same checks as for a song in a link.
  if(bytes)try{doc=await readLink(linkOf(bytes));}catch{}
  if(over)return;
  line.send(doc?'yes':'no');if(!doc)return;
  stop();$('dialog').removeEventListener('close',stop);arrived(doc);
 };
 // Keeps the line open. Without an answer it is dead, although the browser may not know yet.
 beat=setInterval(()=>{if(Date.now()-seen>3*limits.MEET_BEAT){line.onclose({reason:''});return;}if(line.readyState===1)line.send('?');},limits.MEET_BEAT);
}
function arrived(doc){
 const box=modal('Your song is here'),keep=btn('Keep for later','Save it in this browser and go on with your song',safe(async()=>{
  requireDB();const names=new Set((await library.read('projects')).map(r=>r.doc?.name)),key=itemId();doc.name=freeName(doc.name,names);
  await library.write(['projects'],s=>s('projects').put({key,updated:Date.now(),size:new Blob([JSON.stringify(doc)]).size,doc},key));
  $('dialog').close();toast('Saved '+doc.name+' in this browser. You find it in Open Project.');
 }));
 box.append(el('p','linkName',called(doc.name)),el('p','infoLine','It opens as a new song. Your saved songs stay as they are.'));
 $('dialogFoot').append(keep,btn('Open this song','Open the song from your phone',safe(()=>openRequested(doc,null,null,[],()=>{markUnsaved(true);act('Song opened from a phone');})),'primary'));
 $('dialogFoot').lastChild.focus();act('Song came from a phone');
}

/* The phone */
const own=doc=>doc.samples.filter(s=>!starter.has(s.id)).length;
const NOT_NOW='It could not be sent just now. Try again, or save the song to a file.';
const SAID={404:'No computer is waiting with these letters. Look at its screen again: they work for ten minutes and for one song.',413:'This song is too large to send. Save it to a file instead.',
 422:'The computer could not open this song. Save it to a file instead.',429:'That was too often. Wait a minute, then try again.'};
// Sends one song, or throws with one sentence for the person.
async function handOver(doc,code,mark,signal){
 validateDocument(structuredClone(doc),[],[]);
 const bytes=linkBytes(await makeLink(doc)),fail=(status,file=false)=>Object.assign(new Error(SAID[status]??NOT_NOW),{file:file||status===413||status===422||!SAID[status]});
 const call=async(options)=>{try{return await ask('/api/m/'+code,limits.MEET_SEND,signal,options);}catch(error){if(signal.aborted)throw error;throw fail(0);}};
 const found=await call();if(found.status!==200)throw fail(found.status);
 let lock='';try{({lock}=JSON.parse(new TextDecoder().decode(found.body)));}catch{}
 if(!isLock(lock))throw fail(0);
 if(mark&&await markOf(lock)!==mark)throw new Error('This code does not belong to that computer. Take a new one on the computer.');
 const packet=await lockFor(lock,bytes);if(packet.length>limits.SHORT_PACKET)throw fail(413);
 const sent=await call({method:'POST',body:packet});if(sent.status!==200)throw fail(sent.status);
}
// `scanned` holds the letters of a QR code. The camera may have opened a browser in which there are no songs.
export async function toComputer(scanned=null){
 applyTyping();if(onPhone())await saveFirst();
 const saved=library.db?(await library.entries('projects')).filter(([key,r])=>key!==projectKey&&typeof r?.doc?.name==='string'&&r.doc.project).sort((a,b)=>(b[1].updated||0)-(a[1].updated||0)).map(([,r])=>r.doc):[];
 const now=projectDocument(),songs=!scanned||projectKey!==null||needsPrompt()?[now,...saved]:saved,box=modal('To my computer'),foot=$('dialogFoot'),leave=btn('Cancel','Go back to the song',()=>$('dialog').close());foot.append(leave);
 if(!songs.length){
  box.append(el('p','','There are no songs of yours in this browser. They are in the browser where you made them.'),el('p','','Open Clankbox there, tap Menu, then To my computer, and type:'),el('p','meetLetters',showCode(scanned.code)));
  leave.textContent='Close';leave.focus();return;
 }
 const closed=new AbortController();$('dialog').addEventListener('close',()=>closed.abort(),{once:true});
 const which=el('select');songs.forEach((d,i)=>{const o=el('option','',d.name);o.value=i;which.append(o);});if(songs.length>1)field(box,'Song',which);else box.append(el('p','linkName',called(songs[0].name)));
 const letters=el('input');letters.type='text';letters.maxLength=12;Object.assign(letters,{autocomplete:'off',spellcheck:false,autocapitalize:'none',placeholder:'abc 234'});
 if(!scanned){box.append(el('p','','On your computer, open Clankbox, then Open Project and From my phone. It shows six letters.'));field(box,'Letters',letters);letters.className='meetType';}
 const state=el('p','infoLine');state.setAttribute('aria-live','polite');box.append(state);
 const file=btn('Save to file','Save this song as a file',()=>{const doc=songs[which.value];$('dialog').close();if(doc===now)saveToFile(doc.name);else safe(()=>openRequested(doc,null,null,[],()=>saveToFile(doc.name)))();});
 const send=btn('Send','Send this song to your computer',safe(async()=>{
  const doc=songs[which.value],code=scanned?.code??readCode(letters.value);
  if(!code){state.textContent='Type the six letters from your computer. There is no l, o, 0 or 1 in them.';letters.focus();return;}
  send.disabled=true;file.remove();state.textContent='Sending…';
  try{await handOver(doc,code,scanned?.mark,closed.signal);}
  catch(error){if(closed.signal.aborted)return;send.disabled=false;state.textContent=error.message;if(error.file)foot.insertBefore(file,send);return;}
  if(!box.isConnected||closed.signal.aborted)return;
  act('Song sent to a computer');box.replaceChildren(el('p','linkName',called(doc.name)+' is on your computer.'),el('p','infoLine','Go on there. The song stays on this phone, too.'));
  leave.textContent='Done';foot.replaceChildren(leave);leave.focus();
 }),'primary');
 // Sounds of your own can be many megabytes. They travel in a file.
 const look=()=>{const n=own(songs[which.value]);send.hidden=!!n;file.remove();state.textContent=n?'This song has sounds of your own. Save it to a file and take that to your computer.':'';if(n)foot.append(file);};
 which.onchange=look;foot.append(send);look();
 letters.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();send.click();}};
 (scanned||send.hidden?foot.lastChild:letters).focus();
}
// The address of a QR code. It is used once, after the first tap, and a reload does not bring it back.
let waiting=null;
function look(){
 const [,code,mark]=HASH.exec(location.hash)??[];if(!readCode(code??'')||!isMark(mark))return;
 waiting={code,mark};history.replaceState(null,'',location.pathname+location.search);if($('overlay').hidden)offerMeeting();else showOnStart();
}
export function offerMeeting(){
 if(!waiting||!$('overlay').hidden)return;
 if($('dialog').open){$('dialog').addEventListener('close',()=>setTimeout(offerMeeting),{once:true});return;}
 const scanned=waiting;waiting=null;safe(()=>toComputer(scanned))();
}
export const meetingWaits=()=>!!waiting;
export function installMeeting(){if(!meetingsWork())return;window.addEventListener('hashchange',look);look();}
