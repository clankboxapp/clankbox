// Short links: the lock in the app and the script on the server, with a storage in the memory.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SHORT_PACKET} from '../src/core/limits.js';
import {isKey,lock,unlock} from '../src/core/short-link.js';
import {linkBytes,linkOf,makeLink,readLink} from '../src/core/song-link.js';
import worker,{MOST} from '../server/short-links/worker.js';
import {kept,serveLinks} from '../server/short-links/local.mjs';

const doc=()=>JSON.parse(readFileSync('src/songs/Night Stocker.json','utf8')),HOME='https://clankbox.app';
const env=(more={})=>({SONGS:kept(),ASSETS:{fetch:async r=>new Response('page of '+new URL(r.url).pathname,{headers:{'Content-Type':'text/html','X-Own':'yes'}})},...more});
const ask=(path,options,e)=>worker.fetch(new Request(HOME+path,options),e),post=(body,e,headers={})=>ask('/api/s',{method:'POST',body,headers},e);

test('Clankbox 1.1 · a locked song opens with its key and with nothing else',async()=>{
 const link=await makeLink(doc()),bytes=linkBytes(link),{packet,key}=await lock(bytes);
 assert.equal('https://clankbox.app/studio/'+linkOf(bytes),link);assert(isKey(key));assert.deepEqual(await unlock(packet,key),bytes);
 assert.deepEqual(await readLink(linkOf(await unlock(packet,key))),await readLink(link));
 // The same song never gives the same key or packet twice, and the packet shows nothing of the song or the key.
 const again=await lock(bytes);assert.notEqual(again.key,key);assert.notDeepEqual(again.packet,packet);
 const shown=Buffer.from(packet);assert.equal(shown.indexOf(Buffer.from(bytes.subarray(1,9))),-1);assert.equal(shown.indexOf(Buffer.from(key,'base64url')),-1);
 for(const wrong of [again.key,'','x'.repeat(22),key.slice(1),key+'A',key.replace(/^./,c=>c==='A'?'B':'A')])assert.equal(await unlock(packet,wrong),null,wrong);
 for(const at of [0,1,12,13,40,packet.length-1]){const bad=packet.slice();bad[at]^=1;assert.equal(await unlock(bad,key),null,'byte '+at);}
 for(const size of [0,1,13,29,packet.length-1])assert.equal(await unlock(packet.slice(0,size),key),null,'cut at '+size);
});
test('Clankbox 1.1 · the server keeps a packet under a new ID and gives back the same bytes, to any page',async()=>{
 const e=env(),{packet}=await lock(linkBytes(await makeLink(doc()))),made=await post(packet,e),{id}=await made.json();
 assert.equal(made.status,201);assert.match(id,/^[a-km-np-z2-9]{8}$/);
 // Right away, although an ID that was asked for too early stays unknown for a while.
 const back=await ask('/api/s/'+id,{},e);assert.equal(back.status,200);assert.deepEqual(new Uint8Array(await back.arrayBuffer()),packet);
 for(const r of [made,back]){assert.equal(r.headers.get('Access-Control-Allow-Origin'),'*');assert.equal(r.headers.get('X-Content-Type-Options'),'nosniff');assert.equal(r.headers.get('Set-Cookie'),null);assert.match(r.headers.get('Content-Security-Policy'),/sandbox/);}
 assert.equal(back.headers.get('Content-Type'),'application/octet-stream');
 assert.equal((await ask('/api/s',{method:'OPTIONS'},e)).status,204);assert.equal((await ask('/api/s/'+id,{method:'HEAD'},e)).status,200);
 const other=(await (await post(packet,e)).json()).id;assert.notEqual(other,id);assert.equal(e.SONGS.all.size,2);
});
test('Clankbox 1.1 · an ID that is taken is never written over',async()=>{
 const e=env(),real=crypto.getRandomValues,{packet}=await lock(new Uint8Array(50)),ids=[7,7,7,9];
 crypto.getRandomValues=a=>a.length===8?a.fill(ids.shift()??9):real.call(crypto,a);
 try{
  const first=(await (await post(packet,e)).json()).id,mine=e.SONGS.all.get(first);
  const second=(await (await post((await lock(new Uint8Array(60))).packet,e)).json()).id;assert.notEqual(second,first);assert.equal(e.SONGS.all.get(first),mine);
  ids.length=0;assert.equal((await post(packet,e)).status,503);assert.equal(e.SONGS.all.size,2);
 }finally{crypto.getRandomValues=real;}
});
test('Clankbox 1.1 · the server refuses what is too large, no packet, too often or switched off, and old links go on',async()=>{
 assert.equal(MOST,SHORT_PACKET);const e=env(),good=(await lock(new Uint8Array(50))).packet,big=new Uint8Array(MOST+1).fill(1),stream=bytes=>new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=5000)c.enqueue(bytes.slice(i,i+5000));c.close();}});
 for(const [body,status] of [[big,413],[big.subarray(1),201],['<script>alert(1)</script> and some more text',400],[new Uint8Array(0),400],[good.subarray(0,20),400]])assert.equal((await post(body,e)).status,status);
 // Without a size, or with a wrong one, it stops by itself.
 assert.equal((await worker.fetch(new Request(HOME+'/api/s',{method:'POST',body:stream(big),duplex:'half'}),e)).status,413);
 const {id}=await (await post(good,e)).json(),off={...e,STORING:'off'};assert.equal((await post(good,off)).status,503);assert.equal((await ask('/api/s/'+id,{},off)).status,200);
 const asked=[],often={...e,LIMIT:{limit:async o=>{asked.push(o);return {success:asked.length<2};}}};
 assert.equal((await post(good,often,{'CF-Connecting-IP':'192.0.2.1'})).status,201);assert.equal((await post(good,often)).status,429);assert.equal(asked[0].key,'192.0.2.1');
 // The address goes to the limit and nowhere else.
 assert(![...e.SONGS.all].some(([k,v])=>k.includes('192')||Buffer.from(v).includes('192.0.2.1')));
 // Cloudflare's own errors, for example when the day's amount is used up.
 const full={...e,SONGS:{...e.SONGS,put(){throw Error('KV PUT failed: 429');}}},answer=await post(good,full);assert.equal(answer.status,503);assert.equal(answer.headers.get('Access-Control-Allow-Origin'),'*');
 for(const path of ['/api/s/','/api/s/abc','/api/s/ABCDEFGH','/api/s/aaaaaaaa','/api/s/aaaaaaaa/x'])assert.equal((await ask(path,{},e)).status,404,path);
 for(const method of ['PUT','DELETE'])for(const path of ['/api/s','/api/s/'+id])assert.equal((await ask(path,{method},e)).status,405);
 assert.equal((await ask('/api/s',{},e)).status,405);assert.equal((await ask('/api/s/'+id,{},e)).status,200);
});
test('Clankbox 1.1 · /s/ shows the studio at that very address, and other paths stay with the website',async()=>{
 const e=env(),page=await ask('/s/k7x2ab9q',{},e);assert.equal(page.status,200);assert.equal(await page.text(),'page of /studio/');
 assert.equal(page.headers.get('Content-Type'),'text/html');assert.equal(page.headers.get('X-Own'),'yes');assert.equal(page.headers.get('Referrer-Policy'),'no-referrer');assert.equal(page.headers.get('Access-Control-Allow-Origin'),null);
 for(const path of ['/','/studio/','/s/','/s/a/b','/api/other','/songs/x'])assert.equal(await (await ask(path,{},e)).text(),'page of '+path);
 const local=await serveLinks();
 try{
  assert.match(local.address,/^http:\/\/127\.0\.0\.1:/);const {packet}=await lock(new Uint8Array(500)),{id}=await (await fetch(local.address+'/api/s',{method:'POST',body:packet})).json();
  assert.deepEqual(new Uint8Array(await (await fetch(local.address+'/api/s/'+id)).arrayBuffer()),packet);assert.match(await (await fetch(local.address+'/s/'+id)).text(),/<title>Clankbox/);
 }finally{local.close();}
});
