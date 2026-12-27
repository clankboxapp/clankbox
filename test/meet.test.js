// From the phone to the computer: the lock in the app and the meeting on the server.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isLock,isMark,lockFor,makeMeeting,markOf,readCode,showCode} from '../src/core/meet.js';
import {meetings,serveLinks} from '../server/short-links/local.mjs';
import worker,{MINUTES,MOST} from '../server/short-links/worker.js';

const song=new TextEncoder().encode('a song '.repeat(3000));
const env=(more={})=>({MEETING:'on',MEETINGS:meetings(),SONGS:{},ASSETS:{},...more}),ask=(path,e,options)=>worker.fetch(new Request('https://clankbox.app'+path,options),e);
const send=(code,body,e)=>ask('/api/m/'+code,e,{method:'POST',body}),settle=()=>new Promise(ok=>setTimeout(ok,5));
// The computer: a line without a network. It answers a packet with `reply`, or by opening it.
async function computer(e,reply){
 const meeting=await makeMeeting(),answer=await ask('/api/m?lock='+meeting.lock,e,{headers:{Upgrade:'websocket'}}),line=answer.webSocket,got=[],heard=[];
 assert.equal(answer.status,101);let code='',closed='';
 line.take=async data=>{
  if(typeof data==='string'){heard.push(data);if(data!=='!')code=JSON.parse(data).code;return;}
  const bytes=await meeting.open(new Uint8Array(data));got.push(bytes);if(reply!==null)line.send(reply??(bytes?'yes':'no'));
 };
 line.closed=(c,why)=>{line.readyState=3;closed=why;};line.heard.splice(0).forEach(line.take);
 return {meeting,line,got,heard,code,get closed(){return closed;},at:e.MEETINGS.all.get(code)};
}

test('Clankbox 1.5.2 · a song for one computer opens there and nowhere else, and shows nothing on its way',async()=>{
 const a=await makeMeeting(),b=await makeMeeting(),packet=await lockFor(a.lock,song);
 assert(isLock(a.lock));assert.notEqual(a.lock,b.lock);assert.deepEqual(await a.open(packet),song);assert.equal(await b.open(packet),null);
 assert.notDeepEqual(await lockFor(a.lock,song),packet);assert.equal(Buffer.from(packet).indexOf('a song'),-1);
 for(const at of [0,1,2,40,65,66,77,78,200,packet.length-1]){const bad=packet.slice();bad[at]^=1;assert.equal(await a.open(bad),null,'byte '+at);}
 for(const size of [0,1,66,78,94,packet.length-1])assert.equal(await a.open(packet.slice(0,size)),null,'cut at '+size);
 // The mark in the QR code belongs to one lock.
 const mark=await markOf(a.lock);assert(isMark(mark));assert.equal(await markOf(a.lock),mark);assert.notEqual(await markOf(b.lock),mark);
 await assert.rejects(lockFor('A'.repeat(87),song));
});
test('Clankbox 1.5.2 · a code can be typed in any case and with gaps, and holds no letters that look alike',()=>{
 for(const text of ['k7x2ab','K7X 2AB',' k7x-2ab ','k 7 x 2 a b'])assert.equal(readCode(text),'k7x2ab',text);
 for(const text of ['','k7x2a','k7x2abc','k7x2a0','k7x2al','k7x2ao','k7x2a1','k7x2ä!',null])assert.equal(readCode(text),'',String(text));
 assert.equal(showCode('k7x2ab'),'k7x 2ab');
});
test('Clankbox 1.5.2 · one song goes through a meeting, then the code is gone, and the server stores nothing of it',async()=>{
 const stored=[],e=env({SONGS:new Proxy({},{get:(_,k)=>()=>stored.push(k)})}),c=await computer(e);
 assert.equal(readCode(c.code),c.code);assert.deepEqual(JSON.parse(c.heard[0]),{code:c.code,minutes:MINUTES});
 const shown=await ask('/api/m/'+c.code,e);assert.equal(shown.status,200);assert.equal(shown.headers.get('Access-Control-Allow-Origin'),'*');assert.equal(shown.headers.get('Cache-Control'),'no-store');
 const {lock}=await shown.json();assert.equal(lock,c.meeting.lock);
 const sent=await send(c.code,await lockFor(lock,song),e);assert.equal(sent.status,200);assert.deepEqual(await sent.json(),{arrived:true});
 assert.deepEqual(c.got,[song]);assert.equal(c.closed,'done');assert.equal(c.at.alarm,null);assert.deepEqual(stored,[]);
 assert.equal((await ask('/api/m/'+c.code,e)).status,404);assert.equal((await send(c.code,await lockFor(lock,song),e)).status,404);
 assert(!/storage\.(put|sql|kv)|SONGS/.test(readFileSync('server/short-links/worker.js','utf8').split('export class Meeting')[1].split('async function answer')[0]),'a meeting stores something');
});
test('Clankbox 1.5.2 · a meeting sleeps while it waits, signs of life do not wake it, and it still knows its lock',async()=>{
 const e=env(),c=await computer(e);await settle();assert.equal(c.at.awake,null);assert.equal(c.at.woken,1);
 for(let i=0;i<20;i++)c.line.send('?');await settle();assert.equal(c.heard.filter(t=>t==='!').length,20);assert.equal(c.at.woken,1,'a sign of life wakes it');
 assert.equal((await (await ask('/api/m/'+c.code,e)).json()).lock,c.meeting.lock);assert.equal(c.at.woken,2);await settle();assert.equal(c.at.awake,null);
 // What would keep it awake on Cloudflare, or lose the line when it sleeps.
 const text=readFileSync('server/short-links/worker.js','utf8');assert(!/setInterval|\.accept\(\)|addEventListener/.test(text));assert.equal(text.match(/setTimeout\(/g).length,1);
});
test('Clankbox 1.5.2 · a meeting ends after ten minutes, when the computer leaves, and after five packets that do not open',async t=>{
 const e=env(),late=await computer(e);assert(Math.abs(late.at.alarm-Date.now()-MINUTES*60000)<2000);
 await late.at.run(m=>m.alarm());assert.equal(late.closed,'time');assert.equal((await ask('/api/m/'+late.code,e)).status,404);
 const left=await computer(e);left.line.close();await settle();assert.equal((await ask('/api/m/'+left.code,e)).status,404);assert.equal(left.at.alarm,null);
 const c=await computer(e),junk=new Uint8Array(200).fill(1);
 for(let i=0;i<4;i++)assert.equal((await send(c.code,junk,e)).status,422);
 // A right one still goes through before the last try, and a fifth wrong one ends it.
 const d=await computer(e);for(let i=0;i<4;i++)await send(d.code,junk,e);assert.equal((await send(d.code,await lockFor(d.meeting.lock,song),e)).status,200);
 assert.equal((await send(c.code,junk,e)).status,422);assert.equal(c.closed,'tries');assert.equal((await send(c.code,junk,e)).status,404);
 // A computer that says nothing, and one that goes while the song is on its way.
 t.mock.timers.enable({apis:['setTimeout']});const still=await computer(e,null),packet=await lockFor(still.meeting.lock,song),wait=send(still.code,packet,e);
 for(let i=0;i<50&&!still.got.length;i++)await new Promise(ok=>setImmediate(ok));assert.equal((await send(still.code,packet,e)).status,409);
 t.mock.timers.tick(12000);assert.equal((await wait).status,504);t.mock.timers.reset();
 const goes=await computer(e,null),on=send(goes.code,await lockFor(goes.meeting.lock,song),e);while(!goes.got.length)await settle();goes.line.close();assert.equal((await on).status,504);
});
test('Clankbox 1.5.2 · the server refuses what is off, too large, too often or no meeting, and never gives one code twice',async()=>{
 const lock=(await makeMeeting()).lock,up={headers:{Upgrade:'websocket'}};
 for(const off of [{MEETING:'off'},{MEETING:undefined},{MEETINGS:undefined}])for(const path of ['/api/m?lock='+lock,'/api/m/k7x2ab'])assert.equal((await ask(path,env(off),up)).status,503);
 const e=env(),c=await computer(e);
 assert.equal((await send(c.code,new Uint8Array(MOST+1).fill(1),e)).status,413);for(const bad of [new Uint8Array(0),new Uint8Array(94).fill(1),new Uint8Array(200).fill(7)])assert.equal((await send(c.code,bad,e)).status,400);assert.equal(c.got.length,0);
 assert.equal((await send(c.code,await lockFor(c.meeting.lock,crypto.getRandomValues(new Uint8Array(60000))),e)).status,200);
 for(const path of ['/api/m','/api/m?lock=abc','/api/m?lock='+lock])assert.equal((await ask(path,e)).status,400,path);assert.equal((await ask('/api/m?lock=abc',e,up)).status,400);
 for(const path of ['/api/m/','/api/m/abc','/api/m/K7X2AB','/api/m/k7x2a0','/api/m/k7x2ab/x','/api/m/k7x2ab'])assert.equal((await ask(path,e)).status,404,path);
 for(const method of ['PUT','DELETE'])assert.equal((await ask('/api/m/k7x2ab',e,{method})).status,405);assert.equal((await ask('/api/m/k7x2ab',e,{method:'OPTIONS'})).status,204);
 const keys=[],often=env({LIMIT:{limit:async({key})=>{keys.push(key);return {success:keys.length<2};}}});
 assert.equal((await ask('/api/m/k7x2ab',often,{headers:{'CF-Connecting-IP':'192.0.2.1'}})).status,404);assert.equal((await ask('/api/m/k7x2ab',often)).status,429);assert.equal(keys[0],'m 192.0.2.1');
 const real=crypto.getRandomValues,ids=[3,3,3,9];crypto.getRandomValues=a=>a.length===6?a.fill(ids.shift()??9):real.call(crypto,a);
 try{const f=env(),one=await computer(f),two=await computer(f);assert.notEqual(one.code,two.code);assert.equal((await ask('/api/m?lock='+lock,f,up)).status,503);assert.equal((await (await ask('/api/m/'+one.code,f)).json()).lock,one.meeting.lock);}
 finally{crypto.getRandomValues=real;}
});
test('Clankbox 1.5.2 · the same way over a real connection',async()=>{
 const server=await serveLinks(),m=await makeMeeting(),big=Uint8Array.from({length:90000},(_,i)=>i*i>>3);
 try{
  const ws=new WebSocket(server.address.replace('http','ws')+'/api/m?lock='+m.lock);ws.binaryType='arraybuffer';
  const code=await new Promise((ok,no)=>{ws.onmessage=e=>ok(JSON.parse(e.data).code);ws.onerror=()=>no(new Error('no line'));}),ended=new Promise(ok=>{ws.onclose=e=>ok(e.reason);});let got;
  ws.onmessage=async e=>{got=await m.open(new Uint8Array(e.data));ws.send('yes');};
  const {lock}=await (await fetch(server.address+'/api/m/'+code)).json();assert.equal((await fetch(server.address+'/api/m/'+code,{method:'POST',body:await lockFor(lock,big)})).status,200);
  assert.deepEqual(got,big);assert.equal(await ended,'done');
 }finally{server.close();}
});
