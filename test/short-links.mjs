// Short links from press to song, with the local server of server/short-links and the shipped index.html.
// node test/short-links.mjs [--browser=chrome,edge,webkit] [--pictures=folder]
import {createRequire} from 'node:module';
import {mkdirSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {strict as assert} from 'node:assert';
import {serveLinks} from '../server/short-links/local.mjs';
import worker from '../server/short-links/worker.js';

const {chromium,webkit}=createRequire(import.meta.url)('playwright'),arg=(name,other)=>process.argv.find(a=>a.startsWith('--'+name+'='))?.split('=')[1]??other,pictures=arg('pictures','');
const sentence='The song is stored locked on clankbox.app. Only people with the link can open it.';
for(const name of arg('browser','chrome').split(',')){
 const server=await serveLinks(),{env}=server,studio=server.address+'/studio/',browser=name==='webkit'?await webkit.launch():await chromium.launch({channel:name==='edge'?'msedge':'chrome',args:['--mute-audio']});
 try{
  const visit=async(at,{phone=false,share=null}={})=>{
   const context=await browser.newContext(phone?{viewport:{width:390,height:844},screen:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:1366,height:768}}),p=await context.newPage(),asked=[],errors=[];
   p.on('request',r=>{if(/\/api\//.test(r.url()))asked.push({method:r.method(),url:r.url(),body:r.postDataBuffer(),headers:r.headers()});});p.on('pageerror',e=>errors.push(e.message));
   // What is copied is written down, also where a test may not read the clipboard. The promise is handed over in the click itself.
   await p.addInitScript(share=>{
    window.copied=[];window.shared=[];Object.defineProperty(navigator,'clipboard',{value:{write:async items=>{const b=await items[0].getType('text/plain');copied.push(await b.text());},writeText:async t=>{copied.push(t);}}});
    if(share){let late=share==='late';navigator.share=async d=>{if(late){late=false;throw new DOMException('','NotAllowedError');}shared.push(d);};}else delete Navigator.prototype.share;
   },share);
   await p.goto(at);await p.waitForFunction(()=>document.getElementById('goOn')&&getComputedStyle(document.getElementById('studio')).visibility==='visible',null,{timeout:30000});return {p,asked,errors,context};
  };
  const text=(p,id)=>p.evaluate(id=>{const n=document.getElementById(id);return id==='toast'&&!n.getClientRects().length?'':n.textContent.trim();},id),shown=(p,id)=>p.evaluate(id=>!!document.getElementById(id).getClientRects().length,id),shot=async(p,n)=>{if(pictures){mkdirSync(pictures,{recursive:true});await p.screenshot({path:pictures+'/'+name+' '+n+'.png'});}};
  const start=async p=>{await p.click('#start');await p.waitForFunction(()=>document.getElementById('overlay').hidden,null,{timeout:20000});},foot=(p,t)=>p.locator('#dialogFoot button',{hasText:t}),ready=(p,t)=>p.waitForFunction(t=>{const b=[...document.querySelectorAll('#dialogFoot button')].find(b=>b.textContent===t);return b&&!b.disabled;},t);
  const sound=name!=='webkit';

  // Nothing is sent before the press, and what is sent holds neither the key nor the name.
  const a=await visit(studio);if(sound){await start(a.p);await a.p.fill('#tempo','131');await a.p.keyboard.press('Enter');}else await a.p.evaluate(()=>{document.getElementById('overlay').hidden=true;document.getElementById('studio').inert=false;});
  const copy=async()=>{await a.p.evaluate(()=>document.getElementById('copyLink').click());await ready(a.p,'Copy link');};
  await copy();assert.equal(a.asked.length,0,'something was sent before the press');assert((await text(a.p,'content')).includes(sentence));assert(!/characters/.test(await text(a.p,'content')));await shot(a.p,'window');
  await a.p.keyboard.press('Enter');await a.p.waitForFunction(()=>copied.length);const [short]=await a.p.evaluate(()=>copied),[,id,key]=/\/s\/([a-km-np-z2-9]{8})#([\w-]{22})$/.exec(short)??[];
  assert(key,'the link is '+short);assert(short.startsWith(server.address));assert.equal('https://clankbox.app/s/'.length+id.length+1+key.length,54);
  assert.equal(a.asked.length,1);const [sent]=a.asked;assert.equal(sent.method,'POST');assert(!sent.url.includes(key)&&!JSON.stringify(sent.headers).includes(key));
  const stored=Buffer.from(env.SONGS.all.get(id));for(const part of [key,Buffer.from(key,'base64url'),'Night'])assert.equal(stored.indexOf(part),-1,'the server gets the key or the name');
  await a.p.waitForFunction(()=>!document.getElementById('dialog').open&&document.getElementById('toast').getClientRects().length);assert.match(await text(a.p,'toast'),/^Link copied\. Paste it/);
  // The same song again needs no second place, a changed one does.
  await copy();await a.p.keyboard.press('Enter');await a.p.waitForFunction(()=>copied.length===2);assert.equal(a.asked.length,1);assert.equal(await a.p.evaluate(()=>copied[1]),short);

  // Somebody else opens it. On a computer with the keyboard, on a phone with one tap.
  for(const phone of [false,true]){
   const b=await visit(short,{phone});await b.p.waitForFunction(()=>!document.getElementById('openLink').disabled);
   assert.match(await text(b.p,'openLink'),phone?/^Play “Night Stocker”$/:/^Open this song$/);assert(new URL(b.p.url()).hash.length===23,'the address is empty before the click');await shot(b.p,phone?'phone link':'link');
   assert.equal(b.asked.length,1);assert.equal(b.asked[0].method,'GET');assert(!b.asked[0].url.includes(key));
   if(sound){
    if(phone)await b.p.tap('#openLink');else await b.p.keyboard.press('Enter');
    await b.p.waitForFunction(()=>document.getElementById('overlay').hidden&&document.getElementById('tempo').value==='131',null,{timeout:20000});assert.equal(b.p.url(),studio);if(phone)await b.p.waitForFunction(()=>document.getElementById('playerPlay').textContent.trim()==='Stop');
   }
   assert.deepEqual(b.errors,[]);await b.context.close();
  }
  // While it is on its way, the first button says so and cannot be pressed.
  {const get=env.SONGS.get;let go;const held=new Promise(ok=>{go=ok;});env.SONGS.get=async(...x)=>{await held;return get(...x);};
   const b=await visit(short,{phone:true});assert.equal(await text(b.p,'openLink'),'Getting the song…');assert(await b.p.evaluate(()=>document.getElementById('openLink').disabled));assert.equal(await text(b.p,'start'),'Start without this song');await shot(b.p,'on its way');
   env.SONGS.get=get;go();await b.p.waitForFunction(()=>/^Play/.test(document.getElementById('openLink').textContent));await b.context.close();}
  // What is broken says one sentence and opens nothing.
  for(const [at,words] of [[short.slice(0,-1),/cut or changed/],[short.split('#')[0],/cut or changed/],[server.address+'/s/abc#'+key,/cut or changed/],[server.address+'/s/zzzzzzzz#'+key,/does not have this song/],[short.slice(0,-5)+'AAAAA',/cut or changed/]]){
   const b=await visit(at);await b.p.waitForFunction(()=>!document.getElementById('linkNote').hidden);assert.match(await text(b.p,'linkNote'),words,at);assert(!await shown(b.p,'openLink'));assert.equal(await text(b.p,'projectName'),'Night Stocker');await b.context.close();
  }
  // A changed packet, and one that somebody made on purpose: the checks of long links come after the unlocking.
  {const {lock}=await import('../src/core/short-link.js'),evil=await lock(new TextEncoder().encode('\x01not a song at all')),was=env.SONGS.all.get(id),bad=was.slice();bad[99]^=4;
   for(const [bytes,k] of [[bad,key],[evil.packet,evil.key]]){env.SONGS.all.set(id,bytes);const b=await visit(server.address+'/s/'+id+'#'+k);await b.p.waitForFunction(()=>!document.getElementById('linkNote').hidden);assert.match(await text(b.p,'linkNote'),/cut or changed/);assert(!await shown(b.p,'openLink'));await b.context.close();}
   env.SONGS.all.set(id,was);}
  if(sound){
   // The server says no, or there is none: the long link, with a reason.
   for(const how of ['off','away']){
    if(how==='off')env.STORING='off';else await a.context.route('**/api/s',r=>r.abort());
    await a.p.fill('#tempo',how==='off'?'132':'133');await a.p.keyboard.press('Enter');const before=await a.p.evaluate(()=>copied.length);await copy();await a.p.keyboard.press('Enter');await a.p.waitForFunction(n=>copied.length>n,before);
    const long=await a.p.evaluate(()=>copied.at(-1));assert.match(long,/^https:\/\/clankbox\.app\/studio\/#song=1\./);await a.p.waitForFunction(()=>document.getElementById('toast').getClientRects().length&&/clankbox\.app could not store the song just now/.test(document.getElementById('toast').textContent));assert.match(await text(a.p,'toast'),/above 2,000 characters/);if(how==='off')await shot(a.p,'long link');
    const b=await visit(studio+long.slice(long.indexOf('#')));assert(await shown(b.p,'openLink'));await b.context.close();
    if(how==='off')env.STORING='on';else await a.context.unroute('**/api/s');
   }
   // Somebody without a connection hears it once, keeps the address, and a reload tries again.
   {const b=await visit(short),stop=r=>r.abort();await b.context.route('**/api/s/*',stop);await b.p.reload();await b.p.waitForFunction(()=>/could not be fetched/.test(document.getElementById('linkNote').textContent));assert.equal(b.p.url(),short);
    await start(b.p);await b.p.waitForFunction(()=>document.getElementById('dialog').open);await foot(b.p,'Close').click();for(let i=0;i<2;i++){await b.p.click('#play');await b.p.waitForTimeout(200);}assert(!await b.p.evaluate(()=>document.getElementById('dialog').open),'the window comes back at every Play');
    assert.equal(b.p.url(),short);await b.context.unroute('**/api/s/*',stop);await b.p.reload();await b.p.waitForFunction(()=>!document.getElementById('openLink').disabled&&document.getElementById('openLink').getClientRects().length);await b.context.close();}
   // Cancel while it is being stored copies nothing.
   {const put=env.SONGS.put;let go;env.SONGS.put=async(...x)=>{await new Promise(ok=>{go=ok;});return put(...x);};
    await a.p.fill('#tempo','134');await a.p.keyboard.press('Enter');const n=await a.p.evaluate(()=>copied.length);await copy();await a.p.keyboard.press('Enter');await a.p.waitForFunction(()=>/Storing the song/.test(document.getElementById('content').textContent));await foot(a.p,'Cancel').click();env.SONGS.put=put;await a.p.waitForTimeout(200);go?.();await a.p.waitForTimeout(400);assert.equal(await a.p.evaluate(()=>copied.length),n,'copied after Cancel');}
   // The phone's own window for sharing, also when the answer took longer than the tap counts.
   for(const share of ['yes','late']){
    const b=await visit(studio,{phone:true,share});await b.p.tap('#start');await b.p.waitForFunction(()=>document.getElementById('overlay').hidden);
    const button=b.p.locator('#playerMore button',{hasText:/^Share$/});await button.tap();await ready(b.p,'Share');assert.equal(await text(b.p,'dialogTitle'),'Share this song');await shot(b.p,'share');await foot(b.p,'Share').tap();
    if(share==='late'){await b.p.waitForFunction(()=>/Tap Share again/.test(document.getElementById('content').textContent));await foot(b.p,'Share').tap();}
    await b.p.waitForFunction(()=>shared.length);const [d]=await b.p.evaluate(()=>shared);assert.equal(d.title,'First beat');assert.match(d.url,/\/s\/\w{8}#[\w-]{22}$/);assert.equal(b.asked.length,1);assert.deepEqual(b.errors,[]);await b.context.close();
   }
   // The downloaded file asks clankbox.app itself, from an address that is none.
   {const b=await browser.newContext(),p=await b.newPage(),seen=[];await b.route('https://clankbox.app/**',async r=>{const q=r.request();seen.push(q.method()+' '+q.url());const answer=await worker.fetch(new Request(q.url(),{method:q.method(),...(q.method()==='POST'?{body:q.postDataBuffer()}:{})}),env);await r.fulfill({status:answer.status,headers:Object.fromEntries(answer.headers),body:Buffer.from(await answer.arrayBuffer())});});
    await p.addInitScript(()=>{window.copied=[];Object.defineProperty(navigator,'clipboard',{value:{write:async i=>{copied.push(await (await i[0].getType('text/plain')).text());}}});});
    await p.goto(pathToFileURL(resolve('index.html')).href);await p.waitForFunction(()=>getComputedStyle(document.getElementById('studio')).visibility==='visible');await start(p);await p.click('#copyLink');await ready(p,'Copy link');assert.deepEqual(seen,[]);await foot(p,'Copy link').click();await p.waitForFunction(()=>copied.length);
    assert.match(await p.evaluate(()=>copied[0]),/^https:\/\/clankbox\.app\/s\/\w{8}#[\w-]{22}$/);assert.deepEqual(seen,['POST https://clankbox.app/api/s']);await b.close();}
  }
  assert.deepEqual(a.errors,[]);console.log(name+': short links are stored locked, open with their key, and fall back to long ones'+(sound?'':' (without sound: no opening, Share or fallback)'));
 }finally{await browser.close();server.close();}
}
