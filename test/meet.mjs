// From the phone to the computer, from tap to song, with the local server and the shipped index.html.
// node test/meet.mjs [--browser=chrome,edge,webkit] [--pictures=folder]
import {createRequire} from 'node:module';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {strict as assert} from 'node:assert';
import {serveLinks} from '../server/short-links/local.mjs';

const {chromium,webkit}=createRequire(import.meta.url)('playwright'),arg=(name,other)=>process.argv.find(a=>a.startsWith('--'+name+'='))?.split('=')[1]??other,pictures=arg('pictures','');
for(const name of arg('browser','chrome').split(',')){
 const server=await serveLinks(),{env}=server,studio=server.address+'/studio/',browser=name==='webkit'?await webkit.launch():await chromium.launch({channel:name==='edge'?'msedge':'chrome',args:['--mute-audio']});
 try{
  const visit=async(at,phone=false,size=phone?{width:800,height:360}:{width:1366,height:768})=>{
   const context=await browser.newContext({viewport:size,screen:size,...(phone?{hasTouch:true,isMobile:true}:{})}),p=await context.newPage(),asked=[],errors=[];p.setDefaultTimeout(15000);
   p.on('request',r=>{if(/\/api\//.test(r.url()))asked.push({method:r.method(),url:r.url(),body:r.postDataBuffer()});});p.on('websocket',w=>asked.push({method:'LINE',url:w.url()}));p.on('pageerror',e=>errors.push(e.message));
   await p.goto(at);await p.waitForFunction(()=>document.getElementById('goOn')&&getComputedStyle(document.getElementById('studio')).visibility==='visible');return {p,asked,errors,context};
  };
  const text=(p,id)=>p.evaluate(id=>document.getElementById(id).innerText.trim(),id),shot=async(p,n)=>{if(pictures){mkdirSync(pictures,{recursive:true});await p.screenshot({path:resolve(pictures,name+' '+n+'.png')});}};
  const foot=(p,t)=>p.locator('#dialogFoot button',{hasText:t}),says=(p,t)=>p.waitForFunction(t=>document.getElementById('dialog').open&&document.getElementById('dialog').innerText.includes(t),t);
  // WebKit for Windows has no sound, so the first screen is put away by hand there.
  const start=async p=>{if(name==='webkit')await p.evaluate(()=>{document.getElementById('overlay').hidden=true;document.getElementById('studio').inert=document.getElementById('phone').inert=false;});else{await p.click('#start');await p.waitForFunction(()=>document.getElementById('overlay').hidden);}};
  const fits=p=>p.evaluate(()=>{const r=document.getElementById('dialog').getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;});
  const letters=async p=>{await p.waitForSelector('.meetLetters');return (await p.textContent('.meetLetters')).replace(' ','');};
  const wait=async p=>{await p.click('#openProject');await p.locator('#content button',{hasText:'From my phone'}).click();return letters(p);};
  const menu=async p=>{await p.click('#ideaMenu');await p.locator('.ideaMenu button',{hasText:'To my computer'}).click();await says(p,'To my computer');};

  const pc=await visit(studio),phone=await visit(studio,true);await start(pc.p);await start(phone.p);
  // Nothing is sent before somebody asks for it.
  assert.equal(pc.asked.length+phone.asked.length,0);
  await phone.p.evaluate(()=>{const t=document.getElementById('tempo');t.value='137';t.dispatchEvent(new Event('change'));});
  const code=await wait(pc.p);assert.match(code,/^[a-km-np-z2-9]{6}$/);assert(await fits(pc.p));await shot(pc.p,'computer waits');
  assert.equal(pc.asked.length,1);assert.equal(pc.asked[0].method,'LINE');
  await menu(phone.p);assert.equal(phone.asked.length,0);assert(await fits(phone.p),'the window is too large for the phone');await shot(phone.p,'phone');
  const field=phone.p.locator('.meetType'),state=()=>phone.p.evaluate(()=>document.querySelector('#content [aria-live]').textContent);
  // Wrong letters say so and send nothing of the song.
  await field.fill('abc10l');await foot(phone.p,'Send').click();assert.match(await state(),/six letters/);assert.equal(phone.asked.length,0);
  await field.fill(code==='zzzzzz'?'yyyyyy':'zzzzzz');await foot(phone.p,'Send').click();await says(phone.p,'No computer is waiting');assert(phone.asked.every(a=>a.method==='GET'));
  // The right ones, typed as people type.
  await field.fill(' '+code.slice(0,3).toUpperCase()+' '+code.slice(3)+' ');await field.press('Enter');await says(phone.p,'is on your computer');await shot(phone.p,'phone sent');
  const packet=phone.asked.at(-1);assert.equal(packet.method,'POST');for(const word of ['Night','tripleOsc','137'])assert.equal(packet.body.indexOf(word),-1,'the server can read '+word);
  await says(pc.p,'Your song is here');await shot(pc.p,'computer has it');assert.equal(await pc.p.inputValue('#tempo')==='137',false,'it opened by itself');
  // Without sound no song opens there, so it is only kept.
  if(name==='webkit'){await foot(pc.p,'Keep for later').click();await pc.p.waitForFunction(()=>!document.getElementById('dialog').open);}
  else{await foot(pc.p,'Open this song').click();await pc.p.waitForFunction(()=>document.getElementById('tempo').value==='137'&&!document.getElementById('dialog').open);}
  await foot(phone.p,'Done').click();assert(!env.MEETINGS.all.get(code).getWebSockets?.().length);
  // The letters are used up. The next song is kept for later, beside one with the same name.
  for(let i=0;i<2;i++){
   const next=await wait(pc.p);assert.notEqual(next,code);await menu(phone.p);await field.fill(next);await foot(phone.p,'Send').click();await says(phone.p,'is on your computer');await foot(phone.p,'Done').click();
   await says(pc.p,'Your song is here');await foot(pc.p,'Keep for later').click();await pc.p.waitForFunction(()=>!document.getElementById('dialog').open);
  }
  await pc.p.click('#openProject');await pc.p.waitForFunction(()=>document.querySelectorAll('#content .fileRow strong').length>=2);const names=await pc.p.evaluate(()=>[...document.querySelectorAll('#content .fileRow strong')].map(n=>n.textContent));assert.equal(new Set(names).size,names.length,names.join());await pc.p.keyboard.press('Escape');
  // The QR code: the picture holds the address, a phone with songs sends from there, one without says where they are.
  const third=await wait(pc.p),at=await pc.p.evaluate(()=>{const n=45,on=Array.from({length:37},()=>Array(37).fill(0));for(const [,x,y] of document.querySelector('.meetPicture path').getAttribute('d').matchAll(/M(\d+) (\d+)/g))on[y-4][x-4]=1;return on;});
  const {qr}=await import('../src/core/qr.js'),{markOf}=await import('../src/core/meet.js'),{lock}=await (await fetch(server.address+'/api/m/'+third)).json(),address=studio+'#to='+third+'.'+await markOf(lock);assert.deepEqual(at,qr(address));
  const empty=await visit(address,true);assert(!empty.p.url().includes('#'));if(name!=='webkit'){assert.match(await text(empty.p,'linkNote'),/send your song/);await start(empty.p);await says(empty.p,'no songs of yours in this browser');await says(empty.p,third.slice(0,3)+' '+third.slice(3));assert(await fits(empty.p));await shot(empty.p,'no songs');assert.equal(empty.asked.length,0);}
  await phone.p.evaluate(to=>{location.hash=to;},'#to='+third+'.'+'A'.repeat(22));await says(phone.p,'To my computer');await foot(phone.p,'Send').click();await says(phone.p,'does not belong to that computer');await foot(phone.p,'Cancel').click();
  await phone.p.evaluate(to=>{location.hash=to;},address.slice(address.indexOf('#')));await says(phone.p,'To my computer');await shot(phone.p,'phone scanned');await foot(phone.p,'Send').click();await says(phone.p,'is on your computer');await foot(phone.p,'Done').click();await says(pc.p,'Your song is here');await pc.p.keyboard.press('Escape');
  // The end of the time, a closed window, no server, and meetings switched off.
  const fourth=await wait(pc.p);await env.MEETINGS.all.get(fourth).run(m=>m.alarm());await says(pc.p,'These letters have run out');await foot(pc.p,'New letters').click();const fifth=await letters(pc.p);
  await pc.p.keyboard.press('Escape');await pc.p.waitForTimeout(200);await menu(phone.p);await field.fill(fifth);await foot(phone.p,'Send').click();await says(phone.p,'No computer is waiting');
  env.MEETING='off';await foot(phone.p,'Send').click();await says(phone.p,'could not be sent just now');assert(await foot(phone.p,'Save to file').isVisible());assert(await fits(phone.p));await shot(phone.p,'phone off');await foot(phone.p,'Cancel').click();
  await pc.p.click('#openProject');await pc.p.locator('#content button',{hasText:'From my phone'}).click();await says(pc.p,'could not be reached');await shot(pc.p,'computer off');await pc.p.keyboard.press('Escape');
  for(const v of [pc,phone,empty])assert.deepEqual(v.errors,[]);
  console.log(name+': a song goes from the phone to the computer by letters and by QR code, locked, once, and every way it can fail says what to do');
 }finally{await browser.close();server.close();}
}
