// The counter with a real server, driven through the page's own buttons: each word once in its case, and silence otherwise.
// node test/counter.mjs [--browser=chrome,edge,firefox] [--page=another index.html]
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {strict as assert} from 'node:assert';
import {executable} from './browser.mjs';
import {chromium,firefox} from './ship.mjs';

const HOME='https://clankbox.app',file=process.argv.find(a=>a.startsWith('--page='))?.slice(7)??'index.html',page=readFileSync(file,'utf8');
// Runs in the page and touches only what a person could.
async function act(jobs){
 const $=id=>document.getElementById(id),nap=ms=>new Promise(ok=>setTimeout(ok,ms)),errors=window.countErrors??=[];
 const until=async(test,label)=>{for(const end=performance.now()+20000;;await nap(20)){const v=await test();if(v)return v;if(performance.now()>end)throw Error('Timed out · '+label+' · '+$('toast').textContent);}};
 const press=async(text,box=$('dialog'))=>(await until(()=>[...box.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith(text)&&!b.disabled),'button '+text)).click();
 if(!window.countReady){window.countReady=true;addEventListener('error',e=>errors.push(e.message));addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));window.showSaveFilePicker=undefined;const send=window.fetch;window.countSent=[];window.fetch=(...a)=>{window.countSent.push(String(a[0]).split('/').at(-1));return send(...a);};HTMLAnchorElement.prototype.click=function(){};}
 const cell=i=>$('rows').querySelector('.row').querySelector('[data-i="'+i+'"]'),stop=()=>{if($('play').classList.contains('on'))$('stop').click();},said=[];
 const does={
  start:async()=>{await until(()=>getComputedStyle($('studio')).visibility==='visible'&&$('projectName').textContent,'the studio');await nap(300);($('goOn').hidden?$('start'):$('goOn')).click();await until(()=>$('overlay').hidden,'audio');},
  demo:async()=>{if(!$('play').classList.contains('on'))$('play').click();await nap(500);stop();},
  play:async()=>{stop();$('play').click();await until(()=>$('play').classList.contains('on'),'play');await nap(250);},
  stop:async()=>stop(),
  blank:async()=>{stop();$('newProject').click();await press('Blank Project');await nap(150);if($('dialog').open)await press('Discard');await until(()=>!$('dialog').open&&$('rows').querySelector('.row'),'blank project');},
  steps:async(...list)=>{for(const i of list)cell(i).click();},
  // Empty steps in a row that has steps already, whatever the song.
  free:async n=>{const row=await until(()=>[...$('rows').querySelectorAll('.row')].find(r=>r.querySelector('.step.active')),'a row with steps');for(let i=0;i<n;i++)row.querySelector('.step:not(.active)').click();},
  opened:async()=>{await until(()=>/^Opened/.test($('toast').textContent)&&!$('dialog').open,'opened');await nap(400);},
  midi:async()=>{const off=()=>[...$('dialog').querySelectorAll('button')].find(b=>b.textContent.trim()==='Discard');await until(()=>$('dialogTitle').textContent==='Open a MIDI file','MIDI');await press('Open as a new song');await nap(300);off()?.click();await until(()=>!$('dialog').open,'MIDI opened');await nap(400);},
  undo:async n=>{for(let i=0;i<n;i++)document.querySelector('[data-history=Undo]').click();},
  clone:async()=>{const row=$('rows').querySelector('.row .left');row.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:300,clientY:300}));await nap(100);const b=[...document.querySelectorAll('button')].find(b=>b.getClientRects().length&&/^Clone channel/.test(b.textContent.trim()));if(!b)throw Error('no Clone channel');b.click();await nap(100);},
  fromList:async name=>{stop();$('openProject').click();(await until(()=>[...$('dialog').querySelectorAll('.fileRow button')].find(b=>b.title==='Open '+name),'saved '+name)).click();await nap(300);const off=[...$('dialog').querySelectorAll('button')].find(b=>b.textContent.trim()==='Discard');if($('dialog').open&&off)off.click();await until(()=>!$('dialog').open&&$('projectName').textContent===name,'open '+name);await nap(400);},
  save:async name=>{$('saveNow').click();await nap(100);if($('dialog').open){if(name)$('content').querySelector('input').value=name;await press('Save');}await until(()=>/^Saved/.test($('toast').textContent),'save');},
  kept:async()=>{await nap(1500);said.push(localStorage.getItem('Clankbox.counted')!==null);},
  wav:async()=>{stop();$('exportNow').click();await press('Export WAV');await until(()=>/WAV ready/.test($('content').textContent),'WAV');$('closeDialog').click();await nap(50);},
  stems:async()=>{stop();$('exportNow').click();await press('Export stems');await until(()=>/Stems ready/.test($('content').textContent),'stems');$('closeDialog').click();await nap(50);},
  cancel:async()=>{stop();$('exportNow').click();await press('Export WAV');const b=await until(()=>[...$('dialog').querySelectorAll('button')].find(b=>b.textContent.trim()==='Cancel'&&b.getClientRects().length&&!b.disabled),'Cancel');b.click();await until(()=>/cancelled/.test($('content').textContent),'cancelled');$('closeDialog').click();},
 };
 for(const [name,...args] of jobs)await does[name](...args);
 // What was said to the person must never be about this.
 return JSON.stringify({errors,said,sent:window.countSent.splice(0).join(' '),toast:$('toast').textContent});
}
async function check(name){
 const heard=[];let mode='on';
 const server=createServer((q,r)=>{
  const url=new URL(q.url,'http://x');
  if(url.pathname.startsWith('/api/')){heard.push([q.method,url.pathname+url.search,q.headers]);if(mode==='cut')return q.socket.destroy();if(mode==='slow')return;return r.writeHead(mode==='on'?204:503).end();}
  if(!url.pathname.startsWith('/studio'))return r.writeHead(204).end();
  const flags=url.searchParams.get('flags')??'',set=(k,v)=>"Object.defineProperty(navigator,'"+k+"',{configurable:true,get:()=>"+v+"});";
  // The page thinks that this server is its home, and that nobody drives it. Nothing else in it is changed.
  let text=flags.includes('elsewhere')?page:page.replaceAll("'"+HOME+"'","'"+origin+"'").replaceAll('"'+HOME+'"','"'+origin+'"');
  if(!flags.includes('driven'))text=text.replace('<head>','<head><script>'+set('webdriver','false')+(flags.includes('gpc')?set('globalPrivacyControl','true'):'')+(flags.includes('dnt')?set('doNotTrack',"'1'"):'')+'</script>');
  r.setHeader('Content-Type','text/html;charset=utf-8');r.end(text);
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');const origin='http://localhost:'+server.address().port,studio=origin+'/studio/';
 const bin=executable(name);if(!bin){console.log(name+': counter skipped (not installed)');server.close();return;}
 const b=name==='firefox'?await firefox(bin):await chromium(bin,name),words=()=>heard.map(([,path])=>path.replace('/api/n/','')).join(' ');
 const run=async(what,jobs,want)=>{heard.length=0;const got=JSON.parse(await b.evaluate('('+act+')('+JSON.stringify(jobs)+')'));await new Promise(ok=>setTimeout(ok,250));assert.equal(got.sent,want,name+' · '+what+' · what the app sent');
  // A browser repeats by itself what it sent on a line that was cut without an answer. The app sent it once.
  if(mode!=='cut')assert.equal(words(),want,name+' · '+what);assert.deepEqual(got.errors,[],name+' · '+what);assert(!/count|clankbox\.app/i.test(got.toast),got.toast);return got;};
 const clear="(async()=>{localStorage.clear();const all=await indexedDB.databases();await Promise.all(all.map(({name})=>new Promise(ok=>{const r=indexedDB.deleteDatabase(name);r.onsuccess=r.onerror=r.onblocked=ok;})));})()";
 try{
  heard.length=0;await b.open(studio);await new Promise(ok=>setTimeout(ok,800));assert.equal(words(),'',name+' · a page that was only loaded');
  await run('the start and an untouched demo',[['start'],['demo'],['play'],['stop']],'open');
  const [method,,headers]=heard[0];assert.equal(method,'POST');assert.equal(headers.origin,origin,'the website asks where it comes from');assert.equal(headers.referer,undefined);assert.equal(headers.cookie,undefined);assert.equal(headers['content-length']??'0','0');
  await run('seven steps, and a clone of them',[['blank'],['steps',0,1,2,3,4,5,6],['play'],['clone'],['play']],'');
  await run('the eighth while it plays, and then no more',[['steps',8],['play'],['steps',9,10,11],['play']],'beat');
  await run('saved under a name of its own',[['save'],['play'],['stop']],'');
  await b.open('about:blank');await b.open(studio);await run('after a reload',[['start'],['play'],['steps',12,13,14,15],['play'],['stop']],'open');
  await run('eight placed and three taken back',[['blank'],['steps',0,1,2,3,4,5,6,7],['undo',3],['play'],['stop']],'');
  // What was placed before a reload still counts afterwards.
  await run('the copy for a reload',[['kept']],'');await b.open('about:blank');await b.open(studio);await run('five before a reload and three after it',[['start'],['stop'],['steps',9,10,11],['play'],['stop']],'open beat');
  await run('a WAV, one that was cancelled, and stems',[['wav'],['cancel'],['stems']],'wav wav');
  // Saved, left and opened from the list: known by its place in the list, and both what was counted and what was begun.
  await run('a counted song from the list',[['blank'],['steps',0,1,2,3,4,5,6,7],['play'],['save','First'],['blank'],['fromList','First'],['play'],['stop'],['steps',8,9]],'beat');
  await run('a begun song from the list',[['blank'],['steps',0,1,2,3,4],['save','Second'],['blank'],['fromList','Second'],['play'],['stop'],['steps',8,9],['play'],['stop'],['steps',10],['play'],['stop']],'beat');
  for(const m of ['off','cut','slow']){mode=m;await run('a website that is '+m,[['blank'],['steps',0,1,2,3,4,5,6,7],['play'],['stop'],['wav']],'beat wav');
   // Firefox repeats up to ten times. The next case begins once that is over.
   if(m==='cut')for(let n=-1;n!==heard.length;await new Promise(ok=>setTimeout(ok,1500)))n=heard.length;}mode='on';
  for(const flag of ['gpc','dnt','driven','elsewhere']){await b.evaluate(clear);await b.open('about:blank');await b.open(studio+'?flags='+flag);
   const got=await run('silence · '+flag,[['start'],['blank'],['steps',0,1,2,3,4,5,6,7],['play'],['stop'],['wav'],['kept']],'');assert.deepEqual(got.said,[false],name+' · '+flag+' remembers something');}
  console.log(name+': counter passed. open, beat and wav each once in their case, silent with both privacy signals, when driven and at another address, and nobody waits for a website that fails');
 }finally{await b.close();server.close();server.closeAllConnections();}
}
// The file as it ships, at the real address, with the website played by the test. And as a downloaded file.
async function shipped(name){
 const {chromium:play}=createRequire(import.meta.url)('playwright'),browser=await play.launch({channel:name==='edge'?'msedge':'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
 try{for(const [url,want] of [[HOME+'/studio/','open beat wav'],['https://test.clankbox.app/studio/',''],[pathToFileURL(resolve(file)).href,'']]){
  const context=await browser.newContext(),p=await context.newPage(),heard=[];await p.addInitScript(()=>Object.defineProperty(navigator,'webdriver',{get:()=>false}));
  await context.route(/^https?:/,route=>{const u=new URL(route.request().url());if(u.pathname.startsWith('/studio'))return route.fulfill({contentType:'text/html;charset=utf-8',body:page});heard.push(u.href);return route.fulfill({status:204});});
  await p.goto(url);const got=JSON.parse(await p.evaluate('('+act+')('+JSON.stringify([['start'],['blank'],['steps',0,1,2,3,4,5,6,7],['play'],['stop'],['wav']])+')'));await p.waitForTimeout(250);
  assert.deepEqual(got.errors,[]);assert.equal(heard.map(x=>x.replace(HOME+'/api/n/','')).join(' '),want,name+' · '+url);await context.close();
 }
 await others(browser,name);
 }finally{await browser.close();}
 console.log(name+': the shipped file counts at '+HOME+' and is silent at the hidden address and as a file, and what somebody opens or Surprise me adds is not a beat, also on a phone');
}
// Sixteen notes, a quarter apart.
const midi=()=>{const notes=[];for(let i=0;i<16;i++)notes.push(0,0x90,60+i%5,100,96,0x80,60+i%5,0);const body=[...notes,0,255,47,0];return Buffer.from([...Buffer.from('MThd'),0,0,0,6,0,0,0,1,0,96,...Buffer.from('MTrk'),0,0,body.length>>8,body.length&255,...body]);};
// Songs from files on a computer, and the page for phones with real touches.
async function others(browser,name){
 const begin=async options=>{
  const context=await browser.newContext(options),p=await context.newPage(),heard=[],errors=[];p.on('pageerror',e=>errors.push(e.message));await p.addInitScript(()=>Object.defineProperty(navigator,'webdriver',{get:()=>false}));
  await context.route(/^https?:/,route=>{const u=new URL(route.request().url());if(u.pathname.startsWith('/studio'))return route.fulfill({contentType:'text/html;charset=utf-8',body:page});heard.push(u.pathname.replace('/api/n/',''));return route.fulfill({status:204});});
  await p.goto(HOME+'/studio/');return {context,p,said:async(want,what)=>{await p.waitForTimeout(300);assert.equal(heard.join(' '),want,name+' · '+what);assert.deepEqual(errors,[],what);}};
 };
 {
  const {context,p,said}=await begin(),go=jobs=>p.evaluate('('+act+')('+JSON.stringify(jobs)+')');await go([['start'],['stop']]);
  await p.setInputFiles('#loadProjectFile','test/fixtures/saved-by-28.3.json');await go([['opened'],['play']]);await said('open','an opened song');
  await go([['free',7],['play']]);await said('open','seven steps in an opened song');await go([['free',1],['stop']]);await said('open beat','the eighth in an opened song');
  await p.setInputFiles('#loadProjectFile',{name:'made.mid',mimeType:'audio/midi',buffer:midi()});await go([['midi'],['play'],['stop']]);await said('open beat','a MIDI file');await context.close();
 }
 const {context,p,said}=await begin({viewport:{width:844,height:390},screen:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:2});
 await p.waitForFunction(()=>getComputedStyle(document.getElementById('phone')).visibility==='visible');await p.waitForTimeout(400);await p.tap('#start');await p.waitForFunction(()=>document.getElementById('overlay').hidden&&document.querySelector('.padLane'));await p.waitForTimeout(400);
 for(let i=0;i<10;i++){await p.tap('#ideaMenu');await p.waitForTimeout(100);await p.locator('#phoneDesk button:text-is("Surprise me")').last().tap();await p.waitForTimeout(150);}
 await said('open phone','ten times Surprise me on a phone');
 const fill=async()=>{const at=await p.evaluate(()=>{for(const lane of document.querySelectorAll('.padLane')){const r=lane.getBoundingClientRect(),n=lane.children.length,i=[...lane.children].findIndex(b=>!b.classList.contains('on'));if(i>=0&&r.top>=0&&r.bottom<=innerHeight)return {x:r.left+r.width*(i+.5)/n,y:r.top+r.height/2};}});await p.touchscreen.tap(at.x,at.y);await p.waitForTimeout(400);};
 for(let i=0;i<7;i++)await fill();await said('open phone','seven boxes on a phone');await fill();await said('open phone beat','the eighth box on a phone');await context.close();
}
const names=process.argv.find(a=>a.startsWith('--browser='))?.split('=')[1].split(',')??['chrome','edge','firefox'];
for(const name of names){await check(name);if(name!=='firefox')await shipped(name);}
