// Short links: keeps locked songs for clankbox.app and gives them back. The way from the phone to the computer is here too. README.md beside this file says how to put it up.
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
const newId=(length=LENGTH)=>[...crypto.getRandomValues(new Uint8Array(length))].map(b=>LETTERS[b%LETTERS.length]).join('');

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
async function keep(request,env,ctx){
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
  await env.SONGS.put(id,packet);if(mayCount(request)){const counted=count(env,'link');ctx?.waitUntil(counted);}return new Response(JSON.stringify({id}),{status:201,headers:{...open,'Content-Type':'application/json'}});
 }
 return say(503,'no free ID');
}
// The counter: /api/n. One number an hour for each word, and nothing about who. No address, cookie, browser or song is stored.
// Only for COUNTING "on" and with the part COUNTS. The app sends "open", "beat" and "wav", links are counted right here.
// Our pages send see-<page>-<from> when somebody looks at one, go-<page>-<from> for the way into the studio, and
// play-<page> and wav-<page> for the small instruments on them. public/count.js sends them. Nothing else is taken.
const FROM_APP=['open','beat','wav'],HOME='https://clankbox.app';
export const PAGES=['home','drum','beat','midi','stems','guide','steal','privacy'],PLACES=['search','youtube','tiktok','instagram','reddit','kvr','hackernews','github','ai','x','inside','direct','other','us'];
const FROM_PAGES=new RegExp('^(?:(?:see|go)-(?:'+PAGES.join('|')+')-(?:'+PLACES.join('|')+')|(?:play|wav)-(?:drum|beat))$');
// Only from our own website: not the downloaded file, not the test address, not other pages. And nobody who asks not to be tracked.
const mayCount=request=>request.headers.get('Origin')===HOME&&request.headers.get('Sec-GPC')!=='1'&&request.headers.get('DNT')!=='1';
async function count(env,word){
 // A counter must never stop anything else from working.
 if(env.COUNTING!=='on'||!env.COUNTS)return;
 try{await env.COUNTS.get(env.COUNTS.idFromName('all')).fetch('https://counts/add?word='+word,{method:'POST'});}catch{}
}
const sha256=async text=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(b=>b.toString(16).padStart(2,'0')).join('');
async function counts(request,env,url){
 const word=/^\/api\/n\/([a-z-]+)$/.exec(url.pathname)?.[1];
 if(env.COUNTING!=='on'||!env.COUNTS)return say(503,'off');
 if(request.method==='POST'){
  if(!(FROM_APP.includes(word)||FROM_PAGES.test(word??''))||!mayCount(request))return say(404,'unknown');
  if(env.LIMIT&&!(await env.LIMIT.limit({key:'n '+(request.headers.get('CF-Connecting-IP')??'?')})).success)return say(429,'too many');
  await count(env,word);return new Response(null,{status:204,headers:safe});
 }
 // The numbers, for us: only at an address that nobody can guess. COUNTS_LOCK is its SHA-256, which does not give it away.
 if(request.method==='GET'&&word?.length>=24&&env.COUNTS_LOCK&&await sha256(word)===env.COUNTS_LOCK)return await env.COUNTS.get(env.COUNTS.idFromName('all')).fetch('https://counts/all');
 return say(404,'unknown');
}
export class Counter{
 constructor(ctx){this.sql=ctx.storage.sql;this.sql.exec('CREATE TABLE IF NOT EXISTS n(day TEXT,word TEXT,many INTEGER,PRIMARY KEY(day,word))');this.sql.exec('CREATE TABLE IF NOT EXISTS h(hour TEXT,word TEXT,many INTEGER,PRIMARY KEY(hour,word))');}
 async fetch(request){
  const url=new URL(request.url);
  if(url.pathname==='/add'){
   const now=new Date(),zone={timeZone:'America/New_York'},day=now.toLocaleDateString('en-CA',zone),hour=day+' '+now.toLocaleTimeString('en-GB',{...zone,hour:'2-digit'}).slice(0,2);
   this.sql.exec('INSERT INTO n VALUES(?,?,1) ON CONFLICT(day,word) DO UPDATE SET many=many+1',day,url.searchParams.get('word'));
   this.sql.exec('INSERT INTO h VALUES(?,?,1) ON CONFLICT(hour,word) DO UPDATE SET many=many+1',hour,url.searchParams.get('word'));
   return new Response(null,{status:204});
  }
  const total={},days={},hours={};
  for(const {day,word,many} of this.sql.exec('SELECT day,word,many FROM n ORDER BY day').toArray()){total[word]=(total[word]??0)+many;(days[day]??={})[word]=many;}
  // The hours start with the first upload that knows them. The days before that stay as they are.
  for(const {hour,word,many} of this.sql.exec('SELECT hour,word,many FROM h ORDER BY hour').toArray())(hours[hour]??={})[word]=many;
  return new Response(JSON.stringify({total,days,hours},null,1),{headers:{...safe,'Content-Type':'application/json'}});
 }
}
// From the phone to the computer: /api/m. The computer keeps a line open and gets a code, the phone sends one locked song to
// that code, and it goes straight on. Nothing of the song is stored. Only for MEETING "on" and with the part MEETINGS.
export const MINUTES=10;
const CODE=6,TRIES=5,PATIENCE=12000,LOCK=/^[\w-]{87}$/,PLACE=new RegExp('^/api/m/(['+LETTERS+']{'+CODE+'})$');
const tell=body=>new Response(JSON.stringify(body),{headers:{...open,'Content-Type':'application/json'}});
async function meet(request,env,url){
 const place=PLACE.exec(url.pathname)?.[1],start=url.pathname==='/api/m',allowed=start?'GET':'GET, POST';
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...open,'Access-Control-Allow-Methods':allowed,'Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'86400'}});
 if(!allowed.split(', ').includes(request.method))return say(405,'not here',{Allow:allowed});
 if(env.MEETING!=='on'||!env.MEETINGS)return say(503,'off');
 if(!start&&!place)return say(404,'unknown');
 // Also against guessing codes.
 if(env.LIMIT&&!(await env.LIMIT.limit({key:'m '+(request.headers.get('CF-Connecting-IP')??'?')})).success)return say(429,'too many');
 const at=code=>env.MEETINGS.get(env.MEETINGS.idFromName(code));
 if(!start){
  if(request.method==='GET')return await at(place).fetch('https://meeting/lock');
  const packet=await bodyOf(request);
  if(!packet)return say(413,'too large');
  if(packet.length<=1+65+12+16||packet[0]!==VERSION)return say(400,'not a packet');
  return await at(place).fetch('https://meeting/song',{method:'POST',body:packet});
 }
 const lock=url.searchParams.get('lock');
 if(request.headers.get('Upgrade')?.toLowerCase()!=='websocket'||!LOCK.test(lock))return say(400,'not a line');
 for(let i=0;i<5;i++){
  const code=newId(CODE),line=await at(code).fetch('https://meeting/line?code='+code+'&lock='+lock,{headers:{Upgrade:'websocket'}});
  if(line.status!==409)return line;
 }
 return say(503,'no free code');
}
// One meeting. Cloudflare may put it to sleep while the line waits, which costs nothing then. So whatever it must remember
// is on the line itself, and it never keeps a clock running while it waits. The alarm ends it.
export class Meeting{
 constructor(ctx){
  this.ctx=ctx;this.arrived=null;
  // A sign of life every half minute keeps the line open. This answer does not wake the meeting.
  ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('?','!'));
 }
 line(){return this.ctx.getWebSockets().find(l=>l.readyState===1);}
 async fetch(request){
  const url=new URL(request.url),line=this.line();
  if(url.pathname==='/line'){
   if(line)return say(409,'taken');
   const [near,far]=Object.values(new WebSocketPair()),until=Date.now()+MINUTES*60000;
   this.ctx.acceptWebSocket(far);far.serializeAttachment({lock:url.searchParams.get('lock'),tries:0});await this.ctx.storage.setAlarm(until);
   far.send(JSON.stringify({code:url.searchParams.get('code'),minutes:MINUTES}));
   return new Response(null,{status:101,webSocket:near});
  }
  if(!line)return say(404,'unknown');
  const known=line.deserializeAttachment();
  if(url.pathname==='/lock')return tell({lock:known.lock});
  if(this.arrived)return say(409,'busy');
  let late;const word=new Promise(ok=>{this.arrived=ok;late=setTimeout(ok,PATIENCE,'late');});
  try{
   const packet=await request.arrayBuffer();
   known.tries++;line.serializeAttachment(known);line.send(packet);
   const said=await word;
   // One song for each code. A packet that the computer cannot open does not count as one, but there are not many tries.
   if(said==='yes'||known.tries>=TRIES)await this.end(said==='yes'?'done':'tries');
   return said==='yes'?tell({arrived:true}):said==='no'?say(422,'not opened'):say(504,'no answer');
  }finally{clearTimeout(late);this.arrived=null;}
 }
 webSocketMessage(line,text){if(text==='yes'||text==='no')this.arrived?.(text);}
 async webSocketClose(){this.arrived?.('gone');await this.end('gone');}
 async webSocketError(){this.arrived?.('gone');await this.end('gone');}
 async alarm(){await this.end('time');}
 async end(why){
  for(const l of this.ctx.getWebSockets())try{l.close(1000,why);}catch{}
  await this.ctx.storage.deleteAlarm();await this.ctx.storage.deleteAll();
 }
}
async function answer(request,env,ctx){
 const url=new URL(request.url),{pathname}=url,method=request.method,id=ID.exec(pathname)?.[1];
 if(pathname==='/api/s'||pathname.startsWith('/api/s/')){
  const allowed=pathname==='/api/s'?'POST':'GET, HEAD';
  if(method==='OPTIONS')return new Response(null,{status:204,headers:{...open,'Access-Control-Allow-Methods':allowed,'Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'86400'}});
  if(!allowed.split(', ').includes(method))return say(405,'not here',{Allow:allowed});
  if(pathname==='/api/s')return await keep(request,env,ctx);
  const packet=id&&await env.SONGS.get(id,'arrayBuffer');
  if(!packet)return say(404,'unknown');
  return new Response(method==='HEAD'?null:packet,{headers:{...open,'Content-Type':'application/octet-stream'}});
 }
 if(pathname.startsWith('/api/n/'))return await counts(request,env,url);
 if(pathname==='/api/m'||pathname.startsWith('/api/m/'))return await meet(request,env,url);
 // The studio itself, at the address of the link. Sending the browser elsewhere could lose the part behind the #.
 if(/^\/s\/[^/]+\/?$/.test(pathname)&&(method==='GET'||method==='HEAD')){
  const page=await env.ASSETS.fetch(new Request(new URL('/studio/',url),{method})),headers=new Headers(page.headers);
  for(const [name,value] of Object.entries(safe))headers.set(name,value);
  return new Response(page.body,{status:page.status,headers});
 }
 return env.ASSETS.fetch(request);
}
export default {
 async fetch(request,env,ctx){
  // Also when the free amount of a day is used up. The app then makes a long link.
  try{return await answer(request,env,ctx);}catch{return say(503,'not now');}
 }
};
