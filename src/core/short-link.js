// Locks a packed song for a short link, and unlocks it. The key is made here, once for each link, and goes only into the
// part of the address after the #. docs/FORMAT.md describes every byte.
const VERSION=1,NONCE=12,KEY=16,MARK=16;
const toText=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');

// Not on an old browser, and not at an address without https.
export const locksWork=()=>!!globalThis.crypto?.subtle;
export async function lock(bytes){
 const secret=crypto.getRandomValues(new Uint8Array(KEY)),iv=crypto.getRandomValues(new Uint8Array(NONCE));
 const key=await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt']);
 const inside=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes)),packet=new Uint8Array(1+NONCE+inside.length);
 packet[0]=VERSION;packet.set(iv,1);packet.set(inside,1+NONCE);
 return {packet,key:toText(secret)};
}
export const isKey=text=>/^[\w-]{22}$/.test(text);
// Null when the key does not fit or a single bit has changed.
export async function unlock(packet,text){
 if(!isKey(text)||packet.length<=1+NONCE+MARK||packet[0]!==VERSION)return null;
 const secret=Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
 try{
  const key=await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['decrypt']);
  return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:packet.subarray(1,1+NONCE)},key,packet.subarray(1+NONCE)));
 }catch{return null;}
}
