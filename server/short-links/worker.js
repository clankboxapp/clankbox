// Short links: keeps locked songs for clankbox.app and gives them back. README.md beside this file says how to put it up.
// A packet was locked in the browser of the person who shares it. The key is only in the link, behind the #, which no
// browser sends. So nothing here can open a song, and nothing here writes down who asked.
export const MOST=100*1024;
// A version, 12 bytes of its own, the end mark of AES-GCM, and at least one byte of a song.
const LEAST=1+12+16+1,VERSION=1,LENGTH=8,LETTERS='abcdefghijkmnpqrstuvwxyz23456789';
const ID=new RegExp('^/api/s/(['+LETTERS+']{'+LENGTH+'})$');

const safe={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-store','X-Robots-Tag':'noindex'};
// The app also runs from a downloaded file, so any page may ask these two paths. No cookies are read or set.
const open={...safe,'Access-Control-Allow-Origin':'*','Content-Security-Policy':"default-src 'none'; sandbox"};
const say=(status,error,more={})=>new Response(JSON.stringify({error}),{status,headers:{...open,'Content-Type':'application/json',...more}});
const newId=()=>[...crypto.getRandomValues(new Uint8Array(LENGTH))].map(b=>LETTERS[b%LETTERS.length]).join('');

// Stops at the limit, whatever the sender says about the size.
async function bodyOf(request){
 if(Number(request.headers.get('Content-Length'))>MOST)return null;
 const all=new Uint8Array(MOST);let size=0;if(!request.body)return all.subarray(0,0);
 const reader=request.body.getReader();
 for(;;){
  const {done,value}=await reader.read();if(done)return all.slice(0,size);
  if(size+value.length>MOST){reader.cancel().catch(()=>{});return null;}
  all.set(value,size);size+=value.length;
 }
}
async function keep(request,env){
 if(env.STORING==='off')return say(503,'off');
 // Cloudflare counts for a minute at most and tells us only yes or no.
 if(env.LIMIT&&!(await env.LIMIT.limit({key:request.headers.get('CF-Connecting-IP')??'?'})).success)return say(429,'too many');
 const packet=await bodyOf(request);
 if(!packet)return say(413,'too large');
 if(packet.length<LEAST||packet[0]!==VERSION)return say(400,'not a packet');
 for(let i=0;i<5;i++){
  const id=newId();
  // Not get(): Cloudflare remembers for a minute that an ID was unknown, and the new link would not open for that long.
  if((await env.SONGS.list({prefix:id,limit:1})).keys.length)continue;
  await env.SONGS.put(id,packet);return new Response(JSON.stringify({id}),{status:201,headers:{...open,'Content-Type':'application/json'}});
 }
 return say(503,'no free ID');
}
async function answer(request,env){
 const url=new URL(request.url),{pathname}=url,method=request.method,id=ID.exec(pathname)?.[1];
 if(pathname==='/api/s'||pathname.startsWith('/api/s/')){
  const allowed=pathname==='/api/s'?'POST':'GET, HEAD';
  if(method==='OPTIONS')return new Response(null,{status:204,headers:{...open,'Access-Control-Allow-Methods':allowed,'Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'86400'}});
  if(!allowed.split(', ').includes(method))return say(405,'not here',{Allow:allowed});
  if(pathname==='/api/s')return await keep(request,env);
  const packet=id&&await env.SONGS.get(id,'arrayBuffer');
  if(!packet)return say(404,'unknown');
  return new Response(method==='HEAD'?null:packet,{headers:{...open,'Content-Type':'application/octet-stream'}});
 }
 // The studio itself, at the address of the link. Sending the browser elsewhere could lose the part behind the #.
 if(/^\/s\/[^/]+\/?$/.test(pathname)&&(method==='GET'||method==='HEAD')){
  const page=await env.ASSETS.fetch(new Request(new URL('/studio/',url),{method})),headers=new Headers(page.headers);
  for(const [name,value] of Object.entries(safe))headers.set(name,value);
  return new Response(page.body,{status:page.status,headers});
 }
 return env.ASSETS.fetch(request);
}
export default {
 async fetch(request,env){
  // Also when the free amount of a day is used up. The app then makes a long link.
  try{return await answer(request,env);}catch{return say(503,'not now');}
 }
};
