// Copy link, and the song that came with the address of this page. The packing is in core/song-link.js.
import * as limits from '../core/limits.js';
import {isSongLink,linksWork,makeLink,readLink} from '../core/song-link.js';
import {validateDocument} from '../core/validation.js';
import {starter} from '../core/starter.js';
import {act} from '../core/journal.js';
import {$,btn,el,toast} from './dom.js';
import {modal} from './controls.js';
import {safe} from './browser.js';
import {startAudio} from './transport.js';
import {startPlaying} from './live.js';
import {setHeld} from './dock.js';
import {onPhone} from './phone.js';
import {applyTyping} from './typing.js';
import {markUnsaved,openRequested,projectDocument,saveToFile,sessionName,writeSong} from './projects.js';

export const NO_LINKS='This browser is too old for links to songs. Update it to get Copy link.';
// What the address holds: a song, or why it cannot be opened. Nothing is opened before a click.
let waiting=null,asked=0;
export const linkWaiting=()=>!!waiting?.doc;
const called=doc=>'“'+(doc.name.length>limits.PROJECT_NAME?doc.name.slice(0,limits.PROJECT_NAME)+'…':doc.name)+'”';

// Afterwards a reload does not bring the song back, and the same link works again.
function clearAddress(){
 waiting=null;showOnStart();
 if(isSongLink(location.hash))history.replaceState(null,'',location.pathname+location.search);
}
// What the first screen offers. On a phone one tap opens the song of the link and plays it.
export function showOnStart(){
 const doc=waiting?.doc,phone=onPhone(),known=doc&&(doc.name.length>limits.PROJECT_NAME?doc.name.slice(0,limits.PROJECT_NAME)+'…':doc.name);
 $('openLink').hidden=!doc;$('linkNote').hidden=!waiting||!!doc&&phone;$('wake').classList.toggle('linked',!!doc&&phone);
 $('openLink').replaceChildren(el('span','',phone&&doc?'Play '+known:'Open this song'));
 $('start').lastChild.textContent=phone?doc?'Start without this song':'Tap to play':'Click to start audio';
 $('startMsg').hidden=!!doc&&phone;
 $('linkNote').textContent=doc?called(doc)+' came with this link.':waiting?.error??'';
 $('start').classList.toggle('primary',!doc);
}
// It opens as a new song that is saved nowhere yet, also when a saved one has its name.
function openWaiting(play=false){
 const {doc}=waiting;
 return openRequested(doc,null,null,[],()=>{clearAddress();markUnsaved();act('Song opened from a link');if(play){setHeld(false);startPlaying();}});
}
// Inside the app. Another window that is open goes first.
export function offerLink(){
 if(!waiting||!$('overlay').hidden)return;
 if($('dialog').open){$('dialog').addEventListener('close',()=>setTimeout(offerLink),{once:true});return;}
 const mine=waiting,box=modal('A song in a link');let going=false;
 $('dialog').addEventListener('close',()=>{if(!going&&waiting===mine)clearAddress();},{once:true});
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
 if(!isSongLink(location.hash))return;
 const turn=++asked;let found;
 try{found={doc:await readLink(location.hash)};}catch(error){found={error:error.message};}
 if(turn!==asked)return;
 waiting=found;showOnStart();
 if($('overlay').hidden)offerLink();else if(found.doc)$('openLink').focus();
}
async function showCopyLink(){
 applyTyping();
 const doc=projectDocument(),own=doc.samples.filter(s=>!starter.has(s.id)).length,box=modal('Copy link'),size=el('p','infoLine','Packing the song…');
 size.setAttribute('aria-live','polite');
 box.append(el('p','','The link holds the whole song with all its names. Anyone who has the link can open it.'));
 if(own)box.append(el('p','warning',(own===1?'One sound of this song is your own. It':own+' sounds of this song are your own. They')+' will be missing, because a link holds no audio.'));
 box.append(size);
 let link='';
 const copy=btn('Copy link','Copy the link to this song',async()=>{
  try{await navigator.clipboard.writeText(link);}
  catch{
   // Some browsers and pages do not allow it. Then the marked text can be copied by hand.
   let field=box.querySelector('textarea');
   if(!field){field=el('textarea','linkText');field.readOnly=true;field.setAttribute('aria-label','Link to this song');box.append(field);}
   field.value=link;field.focus();field.select();toast(onPhone()?'Hold a finger on the marked link to copy it.':'Press Ctrl + C to copy the marked link.');return;
  }
  act('Link copied');$('dialog').close();toast('Link copied. Paste it wherever you want to share the song.');
 },'primary');
 copy.disabled=true;
 $('dialogFoot').append(btn('Cancel','Go back to the song',()=>$('dialog').close()));
 if(own)$('dialogFoot').append(btn('Song with sounds','Save one file that holds the song and your own sounds',()=>{$('dialog').close();writeSong(sessionName,true);}));
 // The phone's own list of people and apps. It only opens from this button.
 const send=onPhone()&&navigator.share?btn('Send','Send the link with another app',async()=>{
  try{await navigator.share({title:doc.name,url:link});act('Link sent');$('dialog').close();}catch(error){if(error.name!=='AbortError')toast('This browser could not send it. Copy the link instead.');}
 }):null;
 if(send){send.disabled=true;$('dialogFoot').append(send);}
 $('dialogFoot').append(copy);
 try{
  validateDocument(structuredClone(doc),[],[]);link=await makeLink(doc);
  size.textContent=link.length.toLocaleString('en')+' characters.'+(link.length>limits.LINK_NOTE?' Some chats cut messages above '+limits.LINK_NOTE.toLocaleString('en')+' characters, and then the link does not open.':'');
  copy.disabled=false;if(send)send.disabled=false;if(box.contains(size)&&$('dialog').open)copy.focus();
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
