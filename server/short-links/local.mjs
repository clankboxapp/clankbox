// The short links on this computer only, with the studio of this folder: node server/short-links/local.mjs
// The songs are kept in the memory and are gone when it stops.
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Readable} from 'node:stream';
import {fileURLToPath} from 'node:url';
import worker,{Meeting} from './worker.js';

const studio=fileURLToPath(new URL('../../index.html',import.meta.url));
// What Cloudflare gives the script, as far as the script uses it. An unknown ID stays unknown for a minute there, too.
export function kept(){
 const all=new Map(),unknown=new Map();
 return {all,
  async get(id){if(unknown.get(id)>Date.now())return null;const v=all.get(id);if(!v){unknown.set(id,Date.now()+60000);return null;}return v.slice().buffer;},
  async put(id,bytes){all.set(id,new Uint8Array(bytes));},
  async list({prefix,limit}){return {keys:[...all.keys()].filter(k=>k.startsWith(prefix)).slice(0,limit).map(name=>({name}))};}
 };
}
// What Cloudflare has and Node has not: a pair of joined lines, an answer that carries one, and the meetings.
class Line{
 constructor(){this.readyState=1;this.heard=[];this.note=null;}
 // `take` is the other end: the browser's side here, the meeting on the far one.
 deliver(data){if(this.take)this.take(data);else this.heard.push(data);}
 send(data){if(this.readyState!==1)throw new Error('The line is closed.');this.other.deliver(data);}
 close(code=1000,why=''){if(this.readyState===3)return;this.readyState=3;this.other.closed?.(code,why);}
 serializeAttachment(v){const text=JSON.stringify(v);if(text.length>16384)throw new Error('too much');this.note=text;}
 deserializeAttachment(){return JSON.parse(this.note);}
}
globalThis.WebSocketPair??=class{constructor(){const a=new Line(),b=new Line();a.other=b;b.other=a;this[0]=a;this[1]=b;}};
globalThis.WebSocketRequestResponsePair??=class{constructor(request,response){Object.assign(this,{request,response});}};
const Plain=globalThis.Response;
globalThis.Response=class extends Plain{
 constructor(body,options){const line=options?.status===101;super(body,line?{...options,status:200}:options);if(line){this.webSocket=options.webSocket;Object.defineProperty(this,'status',{value:101});}}
};
// A meeting sleeps after every event here. Its lines, their notes and the alarm stay, everything else is gone, as on Cloudflare.
export function meetings(){
 const all=new Map();
 const make=name=>{
  const m={lines:[],alarm:null,timer:null,awake:null,busy:0,woken:0,reply:null};
  const ctx={acceptWebSocket(l){m.lines.push(l);l.take=data=>{if(data===m.reply?.request)l.send(m.reply.response);else run(o=>o.webSocketMessage(l,data));};
    l.closed=(code,why)=>{l.readyState=3;run(o=>o.webSocketClose(l,code,why));};for(const d of l.heard.splice(0))l.take(d);},
   getWebSockets:()=>m.lines.filter(l=>l.readyState!==3),setWebSocketAutoResponse(pair){m.reply=pair;},
   storage:{async setAlarm(at){clearTimeout(m.timer);m.alarm=at;m.timer=setTimeout(()=>{m.alarm=null;run(o=>o.alarm());},at-Date.now());m.timer.unref();},async deleteAlarm(){clearTimeout(m.timer);m.alarm=null;},async deleteAll(){}}};
  async function run(go){if(!m.awake){m.awake=new Meeting(ctx,{});m.woken++;}m.busy++;try{return await go(m.awake);}finally{if(!--m.busy)m.awake=null;}}
  return Object.assign(m,{run});
 };
 return {all,idFromName:name=>name,get(name){if(!all.has(name))all.set(name,make(name));return {fetch:(at,options)=>all.get(name).run(o=>o.fetch(new Request(at,options)))};}};
}
// The browser's end of a line, over a real connection: only what the app needs, whole messages up to 64 KB from the browser.
function wire(socket,line,head){
 let all=Buffer.from(head);const put=(kind,bytes)=>{const n=bytes.length,top=n<126?Buffer.from([128|kind,n]):n<65536?Buffer.from([128|kind,126,n>>8,n&255]):Buffer.concat([Buffer.from([128|kind,127]),Buffer.from(n.toString(16).padStart(16,'0'),'hex')]);if(!socket.destroyed)socket.write(Buffer.concat([top,bytes]));};
 const say=data=>put(typeof data==='string'?1:2,Buffer.from(data));line.take=say;line.heard.splice(0).forEach(say);
 line.closed=(code,why)=>{line.readyState=3;put(8,Buffer.concat([Buffer.from([code>>8,code&255]),Buffer.from(why)]));socket.end();};
 const read=()=>{for(;;){
  if(all.length<2)return;const kind=all[0]&15,short=all[1]&127,at=short===126?4:2;if(short===127){socket.destroy();return;}if(all.length<at+4)return;
  const n=short===126?all.readUInt16BE(2):short;if(all.length<at+4+n)return;
  const mask=all.subarray(at,at+4),bytes=Buffer.from(all.subarray(at+4,at+4+n)).map((b,i)=>b^mask[i%4]);all=all.subarray(at+4+n);
  if(kind===1&&line.readyState===1)line.send(bytes.toString());else if(kind===9)put(10,bytes);else if(kind===8){line.close();socket.end();return;}
 }};
 socket.on('data',d=>{all=Buffer.concat([all,d]);read();});socket.on('close',()=>line.close(1006));socket.on('error',()=>{});read();
}
export async function serveLinks({port=0,env={}}={}){
 const all={SONGS:kept(),MEETING:'on',MEETINGS:meetings(),ASSETS:{async fetch(request){
  return new URL(request.url).pathname==='/studio/'?new Response(readFileSync(studio),{headers:{'Content-Type':'text/html; charset=utf-8'}}):new Response('There is nothing here.',{status:404,headers:{'Content-Type':'text/plain'}});
 }},...env};
 const server=createServer(async(req,res)=>{
  const has=!['GET','HEAD'].includes(req.method),request=new Request('http://'+req.headers.host+req.url,{method:req.method,headers:Object.entries(req.headers).filter(([k])=>k!=='host'),...(has?{body:Readable.toWeb(req),duplex:'half'}:{})});
  const answer=await worker.fetch(request,all);
  res.writeHead(answer.status,Object.fromEntries(answer.headers));res.end(answer.body?Buffer.from(await answer.arrayBuffer()):undefined);
 });
 const lines=new Set();
 server.on('upgrade',async(req,socket,head)=>{
  socket.on('error',()=>{});lines.add(socket);socket.on('close',()=>lines.delete(socket));
  const request=new Request('http://'+req.headers.host+req.url);request.headers.get=(get=>name=>name==='Upgrade'?'websocket':get.call(request.headers,name))(request.headers.get);
  const answer=await worker.fetch(request,all);
  if(answer.status!==101){socket.end('HTTP/1.1 '+answer.status+' No\r\nConnection: close\r\n\r\n');return;}
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+createHash('sha1').update(req.headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')+'\r\n\r\n');
  wire(socket,answer.webSocket,head);
 });
 await new Promise((ok,no)=>{server.once('error',no);server.listen(port,'127.0.0.1',ok);});
 return {address:'http://127.0.0.1:'+server.address().port,env:all,close(){for(const s of lines)s.destroy();server.close();server.closeAllConnections();}};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const {address}=await serveLinks({port:8124});
 console.log('The studio with short links: '+address+'/studio/\nStop with Ctrl+C.');
}
