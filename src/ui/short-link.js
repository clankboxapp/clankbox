// Short links: https://clankbox.app/s/k7x2ab9q#key. The website keeps the song, locked by core/short-link.js, and never gets
// the key. Nothing is sent before somebody presses Copy link or Share. The other side is server/short-links/worker.js.
import * as limits from '../core/limits.js';
import {isKey,lock,locksWork,unlock} from '../core/short-link.js';
import {cut,linkBytes,linkOf} from '../core/song-link.js';

const HOME='https://clankbox.app',ID=/^[a-km-np-z2-9]{8}$/;
// A copy of the website at another address, such as the one for tests, keeps its own songs.
export const site=()=>/^https?:$/.test(location.protocol)&&/^\/(studio|s)\//.test(location.pathname)?location.origin:HOME;
export const shortLinksWork=locksWork;
export const onShortLink=()=>/^https?:$/.test(location.protocol)&&/^\/s\/./.test(location.pathname);
export async function ask(path,wait,signal,options={}){
 const control=new AbortController(),stop=()=>control.abort(),limit=setTimeout(stop,wait);signal?.addEventListener('abort',stop);
 try{
  if(signal?.aborted)stop();
  const answer=await fetch(site()+path,{...options,signal:control.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
  return {status:answer.status,body:answer.ok?await answer.arrayBuffer():null};
 }finally{clearTimeout(limit);signal?.removeEventListener('abort',stop);}
}
// Gives the short address, or throws with one sentence about why the link is a long one.
let last=null;
export async function shorten(link,signal){
 if(last?.link===link)return last.short;
 const {packet,key}=await lock(linkBytes(link));
 if(packet.length>limits.SHORT_PACKET)throw new Error('It is a long one, because this song is too large for a short link.');
 let id;
 try{const {status,body}=await ask('/api/s',limits.SHORT_STORE,signal,{method:'POST',body:packet});id=status===201&&JSON.parse(new TextDecoder().decode(body)).id;}catch{}
 if(!ID.test(id))throw new Error('It is a long one, because clankbox.app could not store the song just now.');
 last={link,short:site()+'/s/'+id+'#'+key};return last.short;
}
// Gives the part after the # of a long link, which is checked like any other.
export async function fetchShort(){
 const id=location.pathname.split('/')[2],key=location.hash.slice(1);
 if(!ID.test(id)||!isKey(key))throw cut();
 let answer;
 try{answer=await ask('/api/s/'+id,limits.SHORT_FETCH);}catch{}
 if(answer?.status===404)throw new Error('clankbox.app does not have this song, so nothing was opened. Ask for a new link, or for the song as a file.');
 if(!answer?.body)throw Object.assign(new Error('The song could not be fetched. Check your connection, then reload this page.'),{again:true});
 const bytes=answer.body.byteLength<=limits.SHORT_PACKET&&await unlock(new Uint8Array(answer.body),key);
 if(!bytes)throw cut();
 return linkOf(bytes);
}
