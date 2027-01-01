// Copy link, and the song that came with the address of this page. The packing is in core/song-link.js.
import * as limits from '../core/limits.js';
import {isSongLink,linksWork,makeLink,readLink} from '../core/song-link.js';
import {validateDocument} from '../core/validation.js';
import {starter} from '../core/starter.js';
import {act} from '../core/journal.js';
import {$,btn,el,toast,keyNames} from './dom.js';
import {modal} from './controls.js';
import {safe} from './browser.js';
import {startAudio} from './transport.js';
import {startPlaying} from './live.js';
import {setHeld} from './dock.js';
import {onPhone,sendsBack,turnSent,yourTurn} from './phone.js';
import {applyTyping} from './typing.js';
import {meetingWaits} from './meet.js';
import {fetchShort,onShortLink,shorten,shortLinksWork} from './short-link.js';
import {markUnsaved,openRequested,projectDocument,saveToFile,sessionName,writeSong} from './projects.js';

export const NO_LINKS='This browser is too old for links to songs. Update it to get Copy link.';
// What the address holds: a song, or why it cannot be opened. Nothing is opened before a click.
// `coming` while the song of a short link is on its way.
let waiting=null,asked=0;
export const linkWaiting=()=>!!(waiting?.doc||waiting?.coming);
const called=doc=>'“'+(doc.name.length>limits.PROJECT_NAME?doc.name.slice(0,limits.PROJECT_NAME)+'…':doc.name)+'”';
// The song somebody worked on last here, until the first start.
let last=null;
export function offerLast(doc){last=doc;showOnStart();if(document.activeElement===$('start')&&!$('goOn').hidden)$('goOn').focus();}
export function onlyStart(){if(last){last=null;showOnStart();}}

// Afterwards a reload does not bring the song back, and the same link works again.
function clearAddress(){
 waiting=null;asked++;showOnStart();
 if(onShortLink())history.replaceState(null,'','/studio/'+location.search);
 else if(isSongLink(location.hash))history.replaceState(null,'',location.pathname+location.search);
}
// What the first screen offers. A link comes first, then the last song, then the example. On a phone one tap opens and plays it,
// and beside a link there is only one other button.
export function showOnStart(){
 const doc=waiting?.doc,here=linkWaiting(),phone=onPhone(),again=last&&!(here&&phone);
 $('openLink').hidden=!here;$('openLink').disabled=!doc;$('linkNote').hidden=!waiting||here&&(phone||!doc);$('wake').classList.toggle('linked',here&&phone||!!again);
 // The song behind the card is another one, so its name would only confuse.
 document.documentElement.toggleAttribute('data-link-waits',here);
 $('goOn').hidden=!again;if(again)$('goOn').replaceChildren(el('span','','Continue '+called(last)));$('goOn').classList.toggle('primary',!here);
 $('openLink').replaceChildren(el('span','',!doc?'Getting the song…':phone?'Play '+called(doc):'Open this song'));
 $('start').lastChild.textContent=phone&&here?'Start without this song':again?'Start with the example':phone?'Tap to play':'Click to start audio';
 $('startMsg').hidden=here&&phone;
 $('linkNote').textContent=doc?called(doc)+' came with this link.':waiting?.error??'';
 if(!waiting&&meetingWaits()){$('linkNote').hidden=false;$('linkNote').textContent='After this tap you can send your song to your computer.';}
 $('start').classList.toggle('primary',!here&&!again);
}
// It opens as a new song that is saved nowhere yet, also when a saved one has its name.
function openWaiting(play=false){
 const {doc}=waiting;
 return openRequested(doc,null,null,[],()=>{clearAddress();markUnsaved();act('Song opened from a link');if(onPhone())yourTurn();if(play){setHeld(false);startPlaying();}});
}
// Inside the app. Another window that is open goes first.
export function offerLink(){
 if(!waiting||waiting.coming||!$('overlay').hidden)return;
 if($('dialog').open){$('dialog').addEventListener('close',()=>setTimeout(offerLink),{once:true});return;}
 const mine=waiting,box=modal('A song in a link');let going=false;
 $('dialog').addEventListener('close',()=>{if(going||waiting!==mine)return;
  // Without a connection the address stays, so that a reload tries again. The window does not come back by itself.
  if(mine.again){waiting=null;showOnStart();}else clearAddress();},{once:true});
 if(mine.error){
  box.append(el('p','',mine.error));$('dialogFoot').append(btn('Close','Go on with your song',()=>$('dialog').close(),'primary'));
 }else{
  box.append(el('p','linkName',called(mine.doc)),el('p','infoLine','It opens as a new song. Your saved songs stay as they are.'));
  $('dialogFoot').append(btn('Not now','Go on with your song',()=>$('dialog').close()),btn(onPhone()?'Play this song':'Open this song',onPhone()?'Open the song of this link and play it':'Open the song of this link',safe(async()=>{
   going=true;try{await openWaiting(onPhone());}catch(error){going=false;throw error;}
  }),'primary'));
 }
 $('dialogFoot').lastChild.focus();
}
async function look(){
 const short=onShortLink();if(!short&&!isSongLink(location.hash))return;
 const turn=++asked;let found;
 if(short){waiting={coming:true};showOnStart();}
 try{found={doc:await readLink(short?await fetchShort():location.hash)};}catch(error){found={error:error.message,again:error.again};}
 if(turn!==asked)return;
 waiting=found;showOnStart();
 if($('overlay').hidden)offerLink();else if(found.doc)$('openLink').focus();
}
async function showCopyLink(){
 applyTyping();
 const doc=projectDocument(),own=doc.samples.filter(s=>!starter.has(s.id)).length,share=onPhone()&&!!navigator.share,short=shortLinksWork(),back=sendsBack(),SEND=back?'Send it back':'Share',box=modal(back?'Send it back':share?'Share this song':'Copy link'),size=el('p','infoLine','Packing the song…'),closed=new AbortController();
 $('dialog').addEventListener('close',()=>closed.abort(),{once:true});
 size.setAttribute('aria-live','polite');
 const about=el('p'),tell=stored=>{about.textContent=stored?'The song is stored locked on clankbox.app. Only people with the link can open it.':'The link holds the whole song with all its names. Anyone who has the link can open it.';};tell(short);box.append(about);
 if(own)box.append(el('p','warning',(own===1?'One sound of this song is your own. It':own+' sounds of this song are your own. They')+' will be missing, because a link has no audio.'));
 box.append(size);
 // The long link holds the song itself and always works. The short one is asked for after the press, never before.
 let long='',got=null;const warn=()=>long.length>limits.LINK_NOTE?' Some chats cut messages above '+limits.LINK_NOTE.toLocaleString('en')+' characters, and then the link does not open.':'';
 const link=()=>got??=(short?shorten(long,closed.signal):Promise.resolve(long)).then(address=>({address,said:''}),error=>({address:long,said:' '+error.message+warn()})).then(l=>{
  // The next press asks again, unless there is a short one.
  if(l.said)got=null;tell(short&&!l.said);if(closed.signal.aborted)throw new DOMException('','AbortError');return l;
 });
 const busy=on=>{for(const b of buttons)b.disabled=on;if(on)size.textContent=short?'Storing the song…':'';};
 const copy=btn('Copy link','Copy the link to this song',safe(async()=>{
  busy(true);const made=link();made.catch(()=>{});let done=false;
  // Safari lets a page copy only right after a click, so it gets the promise of a link.
  try{await navigator.clipboard.write([new ClipboardItem({'text/plain':made.then(l=>new Blob([l.address],{type:'text/plain'}))})]);done=true;}catch{}
  let l;try{l=await made;}catch{return;}
  if(!done)try{await navigator.clipboard.writeText(l.address);done=true;}catch{}
  if(!box.isConnected)return;
  busy(false);size.textContent=l.said.trim();
  if(!done){
   // Some browsers and pages do not allow it. Then the marked text can be copied by hand.
   let field=box.querySelector('textarea');
   if(!field){field=el('textarea','linkText');field.readOnly=true;field.setAttribute('aria-label','Link to this song');box.append(field);}
   field.value=l.address;field.focus();field.select();toast(onPhone()?'Hold a finger on the marked link to copy it.':keyNames('Press Ctrl + C to copy the marked link.'));return;
  }
  act('Link copied');turnSent();
  // On a phone a long message would stand over the parts. It stays in this window instead.
  if(onPhone()){if(l.said){size.textContent='Link copied.'+l.said;leave.textContent='Done';return;}$('dialog').close();toast('Link copied.');return;}
  $('dialog').close();toast(l.said?'Link copied.'+l.said:'Link copied. Paste it wherever you want to share the song.');
 }),share?'':'primary');
 // The phone's own list of people and apps.
 const send=share?btn(SEND,'Send the link with another app',safe(async()=>{
  busy(true);let l;try{l=await link();}catch{return;}
  if(!box.isConnected)return;busy(false);size.textContent=l.said.trim();
  try{await navigator.share({title:doc.name,text:doc.name,url:l.address});act('Link sent');turnSent();if(box.isConnected)$('dialog').close();}
  catch(error){
   // A slow answer can take longer than the phone remembers the tap. The link is there now, so the next tap works.
   if(error.name==='NotAllowedError')size.textContent='The link is ready. Tap '+SEND+' again.';
   else if(error.name!=='AbortError')toast('This browser could not share it. Copy the link instead.');
  }
 }),'primary'):null;
 const buttons=[copy,...(send?[send]:[])];busy(true);size.textContent='Packing the song…';
 const leave=btn('Cancel','Go back to the song',()=>$('dialog').close());$('dialogFoot').append(leave);
 if(own)$('dialogFoot').append(btn('Song with sounds','Save one file that holds the song and your own sounds',()=>{$('dialog').close();writeSong(sessionName,true);}));
 $('dialogFoot').append(...buttons);
 try{
  validateDocument(structuredClone(doc),[],[]);long=await makeLink(doc);
  size.textContent=short?'':long.length.toLocaleString('en')+' characters.'+warn();
  for(const b of buttons)b.disabled=false;if(box.contains(size)&&$('dialog').open)buttons.at(-1).focus();
 }catch(error){
  size.className='warning';size.textContent=error.message;
  if(size.isConnected)$('dialogFoot').append(btn('Save to file','Save the song as a file',()=>{$('dialog').close();saveToFile(sessionName);}));
 }
}
export function installSongLink(){
 $('copyLink').hidden=!linksWork();$('copyLink').onclick=safe(showCopyLink);
 // On a phone the two buttons decide, not a tap beside them. The small one starts as if there were no link.
 $('overlay').addEventListener('click',e=>{
  if(!onPhone()||!linkWaiting())return;
  const b=e.target.closest('button');if(!b)e.stopImmediatePropagation();else if(b===$('start'))clearAddress();
 },true);
 $('openLink').onclick=safe(async e=>{
  e.stopPropagation();await startAudio(false,true);
  if($('overlay').hidden&&linkWaiting())await openWaiting(onPhone());
 });
 window.addEventListener('hashchange',look);look();
}
