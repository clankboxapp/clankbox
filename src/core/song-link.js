// A whole song in the part of an address after the #, which browsers send to no server.
// docs/FORMAT.md describes every byte. test/link.mjs uses this file too.
import * as limits from './limits.js';
import {putTogether,takeApart} from './link-parts.js';
import {readDocument} from './validation.js';

const STUDIO='https://clankbox.app/studio/',PACKING='1',CHECK=4;
// Some programs write the equals sign in their own way when they pass an address on.
const START=/^[^#]*#song(?:=|%3D)/i;
export const cut=()=>new Error('This link is cut or changed, so nothing was opened. Ask for it again, or for the song as a file.');
const tooOld=()=>new Error('This browser is too old for songs in a link. Update it, or ask for the song as a file.');
const tooLarge=()=>new Error('The song in this link is too large, so nothing was opened.');
const tooLong=()=>new Error('This song is too long for a link. Use Save to file.');

export const isSongLink=address=>START.test(address);
export function linksWork(){
 try{return !!(new CompressionStream('deflate-raw')&&new DecompressionStream('deflate-raw'));}catch{return false;}
}
// CRC-32, as in a zip file. It finds what was cut or changed on the way, not what someone made on purpose.
function checksum(bytes){
 let c=-1;
 for(const b of bytes){c^=b;for(let k=0;k<8;k++)c=c>>>1^(c&1?0xedb88320:0);}
 return ~c>>>0;
}
// Goes in small pieces, so that a few bytes that unpack to a lot are stopped before they fill the memory.
async function through(bytes,stream,most=Infinity){
 let at=0;
 const source=new ReadableStream({pull(c){if(at>=bytes.length)c.close();else c.enqueue(bytes.slice(at,at+=limits.LINK_PIECE));}},{highWaterMark:0});
 const reader=source.pipeThrough(stream).getReader(),parts=[];let size=0;
 for(;;){
  const {done,value}=await reader.read();if(done)break;
  size+=value.length;
  if(size>most){reader.cancel().catch(()=>{});return null;}
  parts.push(value);
 }
 const all=new Uint8Array(size);let to=0;for(const part of parts){all.set(part,to);to+=part.length;}
 return all;
}
function toText(bytes){
 let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
const toBytes=text=>Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));

export async function makeLink(doc){
 if(!linksWork())throw tooOld();
 const song=new TextEncoder().encode(JSON.stringify(takeApart(JSON.parse(JSON.stringify(doc)))));
 if(song.length>limits.LINK_BYTES)throw tooLong();
 const packed=await through(song,new CompressionStream('deflate-raw')),all=new Uint8Array(CHECK+packed.length);
 new DataView(all.buffer).setUint32(0,checksum(packed));all.set(packed,CHECK);
 const text=PACKING+'.'+toText(all);
 if(text.length>limits.LINK_LENGTH)throw tooLong();
 return STUDIO+'#song='+text;
}
// What a short link locks: the packing as one byte, then the bytes of the long link. And the way back.
export function linkBytes(link){
 const [,packing,body]=/#song=(\d+)\.(.+)$/.exec(link),bytes=toBytes(body),all=new Uint8Array(1+bytes.length);
 all[0]=Number(packing);all.set(bytes,1);return all;
}
export const linkOf=bytes=>'#song='+bytes[0]+'.'+toText(bytes.subarray(1));
// Checks all of it, as for a song file, and gives the song. Whatever is wrong, nothing has changed.
export async function readLink(address){
 const text=address.replace(START,'');
 if(text.length>limits.LINK_LENGTH)throw new Error('This link is longer than any that Clankbox makes, so nothing was opened.');
 const [,packing,body]=/^(\d{1,4})\.([\w-]+)$/.exec(text)??[];
 if(!isSongLink(address)||!body)throw cut();
 if(packing!==PACKING)throw Number(packing)>Number(PACKING)?new Error('This link was made by a newer Clankbox. Get the newest one, then open the link again.'):cut();
 if(!linksWork())throw tooOld();
 let song;
 try{
  const all=toBytes(body);
  if(all.length<=CHECK||new DataView(all.buffer).getUint32(0)!==checksum(all.subarray(CHECK)))throw cut();
  song=await through(all.subarray(CHECK),new DecompressionStream('deflate-raw'),limits.LINK_BYTES);
 }catch{throw cut();}
 if(!song)throw tooLarge();
 let json;
 try{json=JSON.stringify(putTogether(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(song))));}
 catch(error){throw error.large?tooLarge():cut();}
 return readDocument(json);
}
