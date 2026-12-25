// The short links on this computer only, with the studio of this folder: node server/short-links/local.mjs
// The songs are kept in the memory and are gone when it stops.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {Readable} from 'node:stream';
import {fileURLToPath} from 'node:url';
import worker from './worker.js';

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
export async function serveLinks({port=0,env={}}={}){
 const all={SONGS:kept(),ASSETS:{async fetch(request){
  return new URL(request.url).pathname==='/studio/'?new Response(readFileSync(studio),{headers:{'Content-Type':'text/html; charset=utf-8'}}):new Response('There is nothing here.',{status:404,headers:{'Content-Type':'text/plain'}});
 }},...env};
 const server=createServer(async(req,res)=>{
  const has=!['GET','HEAD'].includes(req.method),request=new Request('http://'+req.headers.host+req.url,{method:req.method,headers:Object.entries(req.headers).filter(([k])=>k!=='host'),...(has?{body:Readable.toWeb(req),duplex:'half'}:{})});
  const answer=await worker.fetch(request,all);
  res.writeHead(answer.status,Object.fromEntries(answer.headers));res.end(answer.body?Buffer.from(await answer.arrayBuffer()):undefined);
 });
 await new Promise((ok,no)=>{server.once('error',no);server.listen(port,'127.0.0.1',ok);});
 return {address:'http://127.0.0.1:'+server.address().port,env:all,close(){server.close();server.closeAllConnections();}};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const {address}=await serveLinks({port:8124});
 console.log('The studio with short links: '+address+'/studio/\nStop with Ctrl+C.');
}
