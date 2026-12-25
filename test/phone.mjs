// The shipped index.html on a phone: real touches at the size of one, and a slowed processor.
// WebKit is what an iPhone's browser is made of. The one that Playwright has for Windows has no
// sound at all, so it shows the screens, a link and saving, and nothing about sound.
// node test/phone.mjs [--browser=chrome,edge,webkit] [--pictures=folder]
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {existsSync,mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';
import {createProject,toDocument} from '../src/core/project.js';
import {makeLink} from '../src/core/song-link.js';

const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const arg=(name,other)=>process.argv.find(a=>a.startsWith('--'+name+'='))?.split('=')[1]??other,pictures=arg('pictures','');
const phones={'360x740':[360,740],'390x844':[390,844],'844x390':[844,390],'740x360':[740,360],'844x320':[844,320],'740x300':[740,300]};
const page=readFileSync('index.html'),asked=[];
const server=createServer((q,r)=>{asked.push(q.url);r.setHeader('content-type','text/html');r.end(q.url==='/before'?'<title>The page before</title>':page);}).listen(0,'127.0.0.1');await new Promise(ok=>server.once('listening',ok));
const site='http://localhost:'+server.address().port+'/';
const friend=toDocument(createProject(true),'From a friend',[]);friend.project.patterns[0].tracks[friend.project.channels[0].id][0].on=true;
const link=(await makeLink(friend)).split('#')[1];

async function open(browser,[width,height],{rate=1,at=site,before=false}={}){
 const context=await browser.newContext({viewport:{width,height},screen:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:2}),p=await context.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith(site)&&!/^(blob|data):/.test(r.url()))errors.push('asked for '+r.url());});
 await p.addInitScript(()=>{if(window.AudioContext)window.AudioContext=class extends AudioContext{constructor(o){super(o);window.theContext=this;}};});
 const cdp=rate>1||browser.browserType()===chromium?await context.newCDPSession(p):null;if(rate>1)await cdp.send('Emulation.setCPUThrottlingRate',{rate});
 if(before)await p.goto(site+'before');
 await p.goto(at);await p.waitForFunction(()=>document.getElementById('phonePlayer')&&getComputedStyle(document.getElementById('phone')).visibility==='visible',null,{timeout:60000,polling:5});
 if(at===site)assert.equal(await p.evaluate(()=>document.getElementById('projectName').textContent),'Night Stocker','another song shows first');
 return {p,cdp,errors,context};
}
const cell=(p,row,i)=>p.evaluate(([row,i])=>{const b=document.querySelectorAll('.phoneRow')[row].querySelectorAll('.phoneStep')[i],r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,on:b.classList.contains('active'),label:b.getAttribute('aria-label')};},[row,i]);
const playing=p=>p.waitForFunction(()=>document.querySelector('.phoneStep.now'),null,{timeout:20000});
const shot=async(p,name)=>{if(!pictures)return;mkdirSync(pictures,{recursive:true});await p.screenshot({path:join(pictures,name+'.png')});};

async function fingers(name,browser,how){
 const turned=how==='turned',{p,cdp,errors,context}=await open(browser,phones[turned?'390x844':'844x390']);
 const at=(x,y)=>turned?{x:-y,y:x}:{x,y},touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]}),wait=ms=>p.waitForTimeout(ms);
 // Moves a finger along the instrument, wherever that is on the screen.
 const slide=async(from,x,y,steps,ms)=>{for(let k=1;k<=steps;k++){const by=at(x*k/steps,y*k/steps);await touch('touchMove',from.x+by.x,from.y+by.y);await wait(ms);}};
 const text=id=>p.evaluate(id=>document.getElementById(id).textContent,id),view=()=>p.evaluate(()=>document.getElementById('phone-beat').scrollTop),where=how+': ';
 let t=Date.now();await p.tap('#start');await p.waitForFunction(turned=>document.getElementById('overlay').hidden&&(turned?document.getElementById('playerPlay').textContent.trim()==='Stop':document.querySelector('.phoneStep.now')),turned);const first=Date.now()-t;assert(first<3000,'the first step after '+first+' ms');
 if(turned){await p.tap('#playerTurn button');await playing(p);await shot(p,name+' turned');}
 let a=await cell(p,1,2);await p.touchscreen.tap(a.x,a.y);await wait(150);const b=await cell(p,1,2);assert.notEqual(b.on,a.on,where+'a tap changes no step: '+JSON.stringify([a,b,await p.evaluate(()=>[document.getElementById('phonePattern')?.value,document.getElementById('undoLabel')?.textContent])]));
 if(!(await cell(p,1,2)).on){await p.touchscreen.tap(a.x,a.y);await wait(150);}
 // Up is louder and down is softer, as the player sees it.
 const force=async()=>Number((await cell(p,1,2)).label.match(/(\d+)%/)[1]);
 const was=await force();await touch('touchStart',a.x,a.y);await wait(550);await slide(a,0,60,6,20);
 assert.equal(await p.evaluate(()=>document.getElementById('tip').hidden),false,where+'no value under a long press');assert.equal(await view(),0,where+'a long press scrolls');await touch('touchEnd');await wait(150);
 const soft=await force();assert(soft<was-20,where+'a finger that goes down makes '+was+'% into '+soft+'%');
 await touch('touchStart',a.x,a.y);await wait(550);await slide(a,0,-45,6,20);await touch('touchEnd');await wait(150);assert(await force()>soft+15,where+'a finger that goes up makes '+soft+'% into '+await force()+'%');
 // The volume goes along the bar.
 const bar=await p.evaluate(()=>{const n=document.getElementById('phoneVolume'),r=n.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,v:Number(n.value)};});
 await touch('touchStart',bar.x,bar.y);await slide(bar,25,0,6,20);const louder=Number(await p.inputValue('#phoneVolume'));await slide({x:bar.x+at(25,0).x,y:bar.y+at(25,0).y},-55,0,8,20);await touch('touchEnd');await wait(100);
 const softer=Number(await p.inputValue('#phoneVolume'));assert(louder>softer+.05,where+'the volume is '+louder+' to the right and '+softer+' to the left');
 // More rows than fit, and a finger that scrolls them.
 await p.evaluate(()=>{for(let i=0;i<4;i++){document.getElementById('add').click();[...document.querySelectorAll('#dialog [data-plugin=kick]')][0].click();const d=document.getElementById('dialog');if(d.open)d.close();}});await wait(300);
 const active=()=>p.evaluate(()=>document.querySelectorAll('.phoneStep.active').length),before=await active(),low=await cell(p,6,2);
 await touch('touchStart',low.x,low.y);await slide(low,0,-120,12,16);await touch('touchEnd');await wait(500);
 assert(await view()>30,where+'a swipe does not scroll: '+await view());assert.equal(await active(),before,where+'a swipe sets a step');
 // Two fingers, and two quick taps, make nothing larger.
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:150,y:200,id:1},{x:230,y:200,id:2}]});for(let k=1;k<=8;k++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:150-k*10,y:200,id:1},{x:230+k*10,y:200,id:2}]});await wait(16);}await touch('touchEnd');
 const edge=await p.evaluate(()=>{const r=document.getElementById('phoneBar').getBoundingClientRect();return {x:r.x+3,y:r.y+3};});for(let k=0;k<2;k++){await p.touchscreen.tap(edge.x,edge.y);await wait(60);}await wait(400);
 assert.equal(await p.evaluate(()=>visualViewport.scale),1,where+'the page became larger');assert.equal(await p.evaluate(()=>scrollY+scrollX),0,where+'the page moved');
 // Three views. Neither two fingers nor a swipe may set or clear a step, not even after the first finger has held one.
 const grid=()=>p.evaluate(()=>[...document.querySelectorAll('.phoneStep')].map(b=>b.dataset.i+(b.classList.contains('active')?'+':'-')).join()),
  now=()=>p.evaluate(()=>({view:document.getElementById('phoneZoom').dataset.view,bars:[...document.querySelectorAll('#phoneBars .on')].map(b=>b.textContent).join(''),edits:document.getElementById('historyCount').textContent,steps:document.querySelectorAll('.phoneRow:first-child .phoneStep').length,undo:document.querySelector('.phoneHead [data-history=Undo]').title}));
 const until=async(test,label)=>{for(let k=0;k<60;k++){const n=await now();if(test(n))return n;await wait(50);}throw Error(where+label+': '+JSON.stringify(await now()));};
 const two=(type,m,far)=>{const by=at(far/2,0);return cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:m.x-by.x,y:m.y-by.y,id:1},{x:m.x+by.x,y:m.y+by.y,id:2}]});};
 const pinch=async(m,a,b,held=0)=>{const by=at(a/2,0);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:m.x-by.x,y:m.y-by.y,id:1}]});await wait(held);await two('touchStart',m,a);for(let k=1;k<=8;k++){await two('touchMove',m,a+(b-a)*k/8);await wait(16);}await two('touchEnd');await wait(200);};
 for(let k=0;(await now()).view!=='normal'&&k<3;k++){await p.tap('#phoneZoom');await wait(150);}
 await p.evaluate(()=>{document.getElementById('phone-beat').scrollTop=0;});await p.tap('#phoneBars [data-bar="0"]');await wait(150);
 const calm=await grid(),mid=await cell(p,2,9),still=await now();
 await pinch(mid,80,200);let n=await until(n=>n.view==='close','two fingers apart');assert.equal(n.steps,8,where+'Close shows '+n.steps+' steps');assert.equal(n.edits,still.edits,where+'a pinch is an edit');
 assert.equal(await p.evaluate(()=>document.querySelector('.phoneStep').dataset.i),'8',where+'Close shows another place than the one between the fingers');assert(await p.evaluate(()=>document.getElementById('phoneHere').hidden),where+'the line of the whole pattern stays');await shot(p,name+' '+how+' close');
 await pinch(await cell(p,1,4),200,120);await until(n=>n.view==='normal','two fingers together');assert.equal(await grid(),calm,where+'a pinch changed a step');
 // The first finger holds an empty step long enough to set it. Then the second one comes.
 await p.evaluate(()=>{document.getElementById('phone-beat').scrollTop=0;});await wait(100);const empty=await cell(p,2,2);assert.equal(empty.on,false);const e2=at(60,0);await touch('touchStart',empty.x,empty.y);await wait(520);assert((await cell(p,2,2)).on,where+'holding a finger sets nothing');await two('touchStart',{x:empty.x+e2.x,y:empty.y+e2.y},120);for(let k=1;k<=8;k++){await two('touchMove',{x:empty.x+e2.x,y:empty.y+e2.y},120+140*k/8);await wait(16);}await two('touchEnd');await wait(200);await until(n=>n.view==='close','a pinch after a long press');
 await pinch(await cell(p,1,4),200,120);n=await until(n=>n.view==='normal','back');assert.equal(await grid(),calm,where+'the first finger of a pinch set a step');assert.equal(n.edits,still.edits,where+'the first finger of a pinch made an edit');
 await pinch(mid,220,120);n=await until(n=>n.view==='whole','two fingers together again');assert.equal(n.bars,'1234',where+'Whole pattern shows '+n.bars);await shot(p,name+' '+how+' whole');
 await p.waitForFunction(()=>!document.getElementById('phoneHere').hidden);
 const third=await p.evaluate(turned=>{const r=document.querySelector('.phoneLane').getBoundingClientRect();return turned?{x:r.x+r.width/2,y:r.y+r.height*.6}:{x:r.x+r.width*.6,y:r.y+r.height/2};},turned);
 await p.touchscreen.tap(third.x,third.y);n=await until(n=>n.view==='normal'&&n.bars==='3','a tap in the whole pattern');await wait(300);assert(await p.evaluate(()=>document.getElementById('phoneHere').hidden),where+'the line of the whole pattern stays');assert.equal(n.edits,still.edits,where+'a tap in the whole pattern is an edit');
 // Sideways to the next bar and back.
 const side=async by=>{await touch('touchStart',mid.x,mid.y);await slide(mid,by,4,8,16);await touch('touchEnd');await wait(200);};
 await side(-120);n=await until(n=>n.bars==='4','a swipe to the next bar');await side(-120);assert.equal((await now()).bars,'4');await side(120);n=await until(n=>n.bars==='3','a swipe back');assert.equal(n.edits,still.edits,where+'a swipe is an edit');
 // While the song goes on, the screen stays.
 assert(await p.evaluate(()=>document.getElementById('phonePlay').classList.contains('on')),where+'nothing plays');await wait(2200);assert.equal((await now()).bars,'3',where+'the screen went along with the song');
 // One tap copies the bar, and one Undo takes it back.
 await p.tap('#phoneBars [data-bar="0"]');await wait(150);const one=(await grid()).replace(/\d+/g,'');await p.tap('#phoneBars [data-bar="1"]');await wait(150);const second=await grid();await p.tap('#phoneBars [data-bar="0"]');await wait(150);
 await p.tap('#phoneCopy');await until(n=>n.bars==='2','the copied bar');assert.equal((await grid()).replace(/\d+/g,''),one,where+'the copy is another bar');
 await p.tap('.phoneHead [data-history=Undo]');await wait(250);await p.tap('#phoneBars [data-bar="1"]');await wait(150);assert.equal(await grid(),second,where+'one Undo does not bring the bar back');
 // The menu of the name stays on the screen.
 await p.tap('#phoneTitle');const menu=await p.evaluate(()=>{const r=document.getElementById('menu').getBoundingClientRect();return [r.left,r.top,innerWidth-r.right,innerHeight-r.bottom].every(v=>v>=0);});assert(menu,where+'the menu leaves the screen');await shot(p,name+' '+how+' menu');await p.evaluate(()=>{document.getElementById('menu').hidden=true;});
 // A call or another app takes the sound. One tap has it back.
 await p.evaluate(()=>window.theContext.suspend());await p.waitForFunction(()=>!document.getElementById('overlay').hidden);
 const words=await text('wake');assert(!/Click|Space/.test(words),'the wake screen says '+words);await shot(p,name+' '+how+' sound is off');
 await p.tap('#start');await p.waitForFunction(()=>document.getElementById('overlay').hidden&&window.theContext.state==='running');
 if(!await p.evaluate(()=>document.getElementById('phonePlay').classList.contains('on')))await p.tap('#phonePlay');await p.waitForFunction(()=>document.getElementById('phonePlay').classList.contains('on'));
 // Playing the keys into the pattern.
 await p.tap('#phoneTabs [data-tab=notes]');await p.selectOption('#phoneChannel',{label:'Lead'});await wait(100);await shot(p,name+' '+how+' notes');await p.tap('#phoneRecord');await p.waitForFunction(()=>document.getElementById('phoneRecord').classList.contains('on'));
 await wait(2600);const key=await p.evaluate(()=>{const r=document.querySelectorAll('.phoneKey')[10].getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};});
 const count=()=>text('historyCount'),edits=await count();
 const pic=await p.evaluate(()=>{const r=document.getElementById('phonePicture').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};});
 await pinch(pic,220,120);await until(n=>n.view==='whole','two fingers on the drawn notes');await pinch(pic,120,220);await until(n=>n.view==='normal','two fingers apart on the drawn notes');assert.equal(await count(),edits,where+'a pinch on the notes is an edit');
 for(let k=0;k<3;k++){await touch('touchStart',key.x,key.y);await wait(180);await touch('touchEnd');await wait(160);}
 await p.tap('#phoneRecord');await p.tap('#phonePlay');await wait(200);assert.notEqual(await count(),edits,where+'the keys record nothing');assert.equal(await p.evaluate(()=>document.getElementById('dialog').open),false);
 if(!turned){
  await p.tap('#phoneSave');await p.waitForFunction(()=>document.getElementById('dialog').open||/^Saved/.test(document.getElementById('toast').textContent));
  if(await p.evaluate(()=>document.getElementById('dialog').open)){await p.evaluate(()=>[...document.querySelectorAll('#dialog button')].find(b=>/^Save/.test(b.textContent.trim())).setAttribute('data-go',''));await p.tap('[data-go]');}
  await p.waitForFunction(()=>/^Saved/.test(document.getElementById('toast').textContent));assert(!/Keep a copy/.test(await text('toast')),'a warning that is for Safari');
 }
 assert.deepEqual(errors,[]);await context.close();
 return first;
}
// What the phone does by itself in full screen. A lock that says yes and does nothing must not leave anybody waiting.
async function filled(name,browser){
 for(const how of ['holds','refuses','pretends']){
  const {p,errors,context}=await open(browser,phones['390x844']);await p.tap('#start');await p.waitForFunction(()=>document.getElementById('overlay').hidden&&document.getElementById('playerPlay').textContent.trim()==='Stop');
  await p.exposeFunction('turnPhone',()=>p.setViewportSize({width:844,height:390}));
  await p.evaluate(how=>{window.calls=[];const root=document.documentElement;let now=null;Object.defineProperty(document,'fullscreenElement',{configurable:true,get:()=>now});
   root.requestFullscreen=async()=>{calls.push('full');now=root;document.dispatchEvent(new Event('fullscreenchange'));};document.exitFullscreen=async()=>{calls.push('leave');now=null;document.dispatchEvent(new Event('fullscreenchange'));};
   Object.defineProperty(screen.orientation,'lock',{configurable:true,value:async to=>{calls.push(to);if(how==='refuses')throw new DOMException('no','NotSupportedError');if(how==='holds')await window.turnPhone();}});},how);
  await p.tap('#playerTurn button');await p.waitForFunction(()=>document.documentElement.dataset.phone==='wide',null,{timeout:5000});
  // The words on the buttons are drawn with the next picture.
  await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
  const now=await p.evaluate(()=>[calls.join(),document.documentElement.hasAttribute('data-turned'),document.getElementById('phonePlay').textContent.trim()].join());
  assert.equal(now,'full,landscape,'+(how!=='holds')+',Stop',name+' '+how+': '+now);
  if(how==='holds'&&await p.evaluate(()=>Boolean(document.getElementById('phoneFull')))){assert.equal(await p.evaluate(()=>document.getElementById('phoneFull').title),'Leave full screen');await p.tap('#phoneFull');await p.waitForFunction(()=>calls.at(-1)==='leave'&&document.getElementById('phoneFull').title==='Full screen');}
  assert.deepEqual(errors,[]);await context.close();
 }
 // The bar with the address leaves and comes back while a finger is on a step.
 const {p,cdp,errors,context}=await open(browser,[844,330]);if(cdp){
  await p.tap('#start');await playing(p);await p.waitForTimeout(700);const place=()=>cell(p,3,5),a=await place();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:a.x,y:a.y}]});await p.setViewportSize({width:844,height:390});await p.waitForTimeout(200);const b=await place();
  assert(Math.abs(b.y-a.y)<.5,name+': a step moves from '+a.y+' to '+b.y+' under a finger');await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await p.waitForFunction(()=>document.getElementById('phone').offsetHeight===390,null,{timeout:3000});const full=await p.evaluate(()=>{const b=document.getElementById('phone-beat').getBoundingClientRect();return [...document.querySelectorAll('.phoneRow')].filter(r=>r.getBoundingClientRect().bottom<=b.bottom+1).length;});assert.equal(full,9,name+': '+full+' rows after the address bar has gone');
 }
 assert.deepEqual(errors,[]);await context.close();
}
// Somebody comes from another page. No swipe takes them back there, and what they made is offered again if they go themselves.
// One swipe that stays makes a browser ignore the next ones on that page, so every place gets a page of its own.
const kicks=n=>{for(let i=0;i<n;i++){document.getElementById('add').click();document.querySelector('#dialog [data-plugin=kick]').click();const d=document.getElementById('dialog');if(d.open)d.close();}};
async function visitor(browser,turned){
 const all=await open(browser,phones[turned?'390x844':'844x390'],{before:true}),{p,cdp}=all,wait=ms=>p.waitForTimeout(ms),touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
 const swipe=async(x0,y0,x1,y1)=>{await touch('touchStart',x0,y0);for(let k=1;k<=10;k++){await touch('touchMove',x0+(x1-x0)*k/10,y0+(y1-y0)*k/10);await wait(12);}await touch('touchEnd').catch(()=>{});await wait(60);};
 const start=async()=>{await p.tap('#start');await p.waitForFunction(()=>document.getElementById('overlay').hidden);if(turned){await p.tap('#playerTurn button');await playing(p);}};
 return {...all,wait,swipe,start};
}
const spots=['start','player','window','beat 1','beat 2','beat 3','notes 1','notes 2','song 1'].flatMap(s=>/^beat/.test(s)?[s,s+' end']:[s]);
async function stays(browser,how,spot){
 const turned=how==='turned',{p,errors,context,wait,swipe,start}=await visitor(browser,turned),[tab,view,end]=spot.split(' ');let leaving=0;p.on('dialog',d=>{leaving++;d.dismiss();});
 if(spot==='player'){await p.tap('#start');await p.waitForFunction(()=>document.getElementById('overlay').hidden);}else if(spot!=='start')await start();
 if(spot==='window'){await p.tap('#phoneLink');await p.waitForFunction(()=>document.getElementById('dialog').open);}
 if(view){
  if(tab==='beat')await p.evaluate(kicks,4);
  await p.tap('#phoneTabs [data-tab='+tab+']');for(let k=1;k<Number(view);k++){await p.tap('#phoneZoom');await wait(120);}
  if(end){
   const box=()=>p.evaluate(()=>{const n=document.getElementById('phone-beat');return [n.scrollTop,n.scrollHeight-n.clientHeight];});
   for(let k=0;k<8&&(await box())[0]<(await box())[1]-1;k++){await(turned?swipe(120,500,330,500):swipe(400,300,400,90));await wait(200);}
   const [at,most]=await box();assert(most>30&&at>=most-1,how+', '+spot+': the list scrolls to '+at+' of '+most);
  }
 }
 // To the right on the page: along the instrument sideways, and up on it when it is turned.
 for(const [from,to,y] of turned?[[150,340,400],[5,200,400],[150,370,60]]:[[300,520,200],[5,300,200],[300,520,20],[300,520,370]]){
  await swipe(from,y,to,y);await wait(450);const where=how+', '+spot+', '+from+' to '+to+' at '+y+': ';
  assert.equal(new URL(p.url()).pathname,'/',where+'the swipe leaves Clankbox');assert.equal(leaving,0,where+'the swipe wants to leave Clankbox');
 }
 if(spot==='start')assert.equal(await p.evaluate(()=>document.getElementById('overlay').hidden),false,how+': a swipe starts the sound');
 assert.deepEqual(errors,[]);await context.close();
}
// Two quick bars, and a step right after each. Browsers lose such a tap when only a style rule stops the finger.
async function quick(browser,how){
 const turned=how==='turned',{p,errors,context,wait,swipe,start}=await visitor(browser,turned);await start();
 const set=()=>p.evaluate(()=>document.getElementById('historyCount').textContent);
 for(let k=0;k<6;k++){const edits=await set();await(turned?swipe(200,k%2?300:520,200,k%2?520:300):swipe(k%2?300:520,200,k%2?520:300,200));const c=await cell(p,1,5);await p.touchscreen.tap(c.x,c.y);await wait(150);assert.notEqual(await set(),edits,how+': the tap after swipe '+(k+1)+' is lost');}
 assert.deepEqual(errors,[]);await context.close();
}
// The phone's own way back can't be stopped. The first edit has a copy soon, and the second one is made right before leaving,
// long before the next automatic save. The song stands still, so that the same pattern is on the screen.
async function back(browser){
 const {p,errors,context,wait,start}=await visitor(browser,false);await start();await p.tap('#phonePlay');await p.tap('#phoneBars button');await wait(150);
 const steps=()=>p.evaluate(()=>document.querySelectorAll('.phoneRow')[1].querySelectorAll('.phoneStep.active').length),shown=await p.evaluate(()=>document.getElementById('phonePick').selectedOptions[0].textContent),was=await steps();
 const a=await cell(p,1,1),e=await cell(p,1,3);assert(!a.on&&!e.on);await p.touchscreen.tap(a.x,a.y);await wait(600);await p.touchscreen.tap(e.x,e.y);await wait(80);assert.equal(await steps(),was+2,'two edits before leaving');
 p.on('dialog',d=>d.accept());await p.goBack();assert.equal(new URL(p.url()).pathname,'/before');await p.goto(site);await p.waitForFunction(()=>!document.getElementById('recover').hidden,null,{timeout:15000});
 await p.tap('#recover');await p.waitForFunction(()=>document.getElementById('overlay').hidden&&document.querySelectorAll('.phoneRow').length===9,null,{timeout:15000});await wait(200);
 assert.equal(await p.evaluate(()=>document.getElementById('phonePlay').textContent.trim()),'Play');await p.selectOption('#phonePick',{label:shown});await p.tap('#phoneBars button');await wait(150);
 assert.equal(await steps(),was+2,'the last edit is not in the recovered song');assert.deepEqual(errors,[]);await context.close();
}
async function visits(browser){
 const jobs=['sideways','turned'].flatMap(how=>[...spots.filter(s=>how==='turned'?true:s!=='player').map(s=>()=>stays(browser,how,s)),()=>quick(browser,how)]).concat(()=>back(browser)),lost=[];
 await Promise.all([1,2,3,4].map(async()=>{for(let job;(job=jobs.shift());)await job().catch(e=>lost.push(e));}));
 if(lost.length)throw new Error(lost.length+' visits failed. '+lost.slice(0,5).map(e=>e.message.split('\n')[0]).join(' | '));
}
async function around(name,browser){
 // Upright, playing, then turned by hand and back. The song goes on.
 const {p,errors,context}=await open(browser,phones['390x844']);await p.tap('#start');await p.waitForFunction(()=>document.getElementById('playerPlay').textContent.trim()==='Stop');
 const place=()=>p.evaluate(()=>window.theContext.currentTime);const from=await place();
 for(const [width,height] of [[844,390],[390,844],[844,390]]){await p.setViewportSize({width,height});await p.waitForFunction(w=>document.documentElement.dataset.phone===(w>400?'wide':'tall')&&document.getElementById(w>400?'phonePlay':'playerPlay').textContent.trim()==='Stop',width);}
 await playing(p);assert(await place()>from,'the sound stopped');assert.deepEqual(errors,[]);await context.close();
 // A link from a friend, on a slower processor: open, play, hand on.
 const slow=await open(browser,phones['360x740'],{rate:4,at:site+'#'+link}),q=slow.p;await shot(q,name+' a link opens');
 const offer=await q.evaluate(()=>{const r=id=>document.getElementById(id).getBoundingClientRect(),t=id=>document.getElementById(id).textContent.trim();return {big:t('openLink'),small:t('start'),order:r('openLink').bottom<=r('start').top,sizes:[r('openLink').height,r('start').height],said:t('wake')};});
 assert(offer.big==='Play From a friend'&&offer.small==='Start without this song'&&offer.order&&offer.sizes[0]>offer.sizes[1]&&!/plays right away/.test(offer.said.replace(/^.*Start without this song/s,'').replace('The song plays right away','')),'the link offers '+JSON.stringify(offer));
 await q.touchscreen.tap(8,8);await q.waitForTimeout(200);assert.equal(await q.evaluate(()=>document.getElementById('overlay').hidden),false,'a tap beside the buttons starts something');
 await q.tap('#openLink');
 await q.waitForFunction(()=>document.getElementById('playerName').textContent==='From a friend'&&!document.getElementById('dialog').open);
 await q.waitForFunction(()=>document.getElementById('playerPlay').classList.contains('on'));assert.equal(await q.evaluate(()=>location.hash),'','the link stays in the address');assert.deepEqual(slow.errors,[]);await slow.context.close();
 // The small button starts as if there were no link, and nothing asks about it afterwards.
 const other=await open(browser,phones['844x390'],{at:site+'#'+link}),o=other.p;await shot(o,name+' a link sideways');await o.tap('#start');await playing(o);await o.waitForTimeout(300);
 assert.deepEqual(await o.evaluate(()=>[document.getElementById('projectName').textContent,document.getElementById('dialog').open,location.hash]),['Night Stocker',false,''],'Start without this song');
 // A second link, while there is work that is not saved: the question comes first, and then the song plays.
 const c=await cell(o,1,1);await o.touchscreen.tap(c.x,c.y);await o.waitForTimeout(150);await o.evaluate(h=>{location.hash=h;},link);
 const press=async what=>{await o.waitForFunction(w=>[...document.querySelectorAll('#dialog button')].some(b=>b.textContent.trim()===w),what);await o.evaluate(w=>{for(const b of document.querySelectorAll('#dialog button'))b.toggleAttribute('data-go',b.textContent.trim()===w);},what);await o.tap('[data-go]');};
 await press('Play this song');await press('Discard');await o.waitForFunction(()=>document.getElementById('projectName').textContent==='From a friend'&&!document.getElementById('dialog').open&&document.getElementById('phonePlay').textContent.trim()==='Stop');assert.deepEqual(other.errors,[]);await other.context.close();
 // A tablet has room for everything.
 const pad=await browser.newContext({viewport:{width:1180,height:820},screen:{width:1180,height:820},hasTouch:true,isMobile:true}),r=await pad.newPage();await r.goto(site);await r.waitForFunction(()=>document.querySelectorAll('#rows .row').length);
 assert.equal(await r.evaluate(()=>document.getElementById('phone').hidden),true,'a tablet has the phone screen');await pad.close();
}
async function screens(name,browser){
 const open2=async box=>{const o=await open(browser,box);return o;},clear=p=>p.evaluate(()=>{document.getElementById('overlay').hidden=true;document.getElementById('phone').inert=false;});
 for(const [size,box] of Object.entries(phones)){
  const {p,errors,context}=await open2(box),wide=()=>p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,...[...document.querySelectorAll('#phone button,#phone select,#phone input')].map(b=>b.getBoundingClientRect()).filter(r=>r.width).map(r=>Math.max(-r.left,r.right-innerWidth))].reduce((a,b)=>Math.max(a,b)));
  await shot(p,name+' '+size+' 0 start');
  // Without sound the welcome screen stays, so it is taken away here.
  await clear(p);await p.waitForTimeout(150);
  if(box[0]<box[1]){
   await shot(p,name+' '+size+' 1 player');assert(await wide()<=1,name+' '+size+' player: '+await wide()+' px too wide');
   await p.tap('#playerTurn button');await p.waitForTimeout(150);
  }
  for(const tab of ['beat','notes','song']){
   await p.tap('#phoneTabs [data-tab='+tab+']');await p.waitForTimeout(150);assert(await wide()<=1,name+' '+size+' '+tab+': '+await wide()+' px too wide');
   await shot(p,name+' '+size+' '+(['beat','notes','song'].indexOf(tab)+2)+' '+tab);
  }
  await p.tap('#phoneTabs [data-tab=beat]');const a=await cell(p,1,2);await p.touchscreen.tap(a.x,a.y);await p.waitForTimeout(150);assert.notEqual((await cell(p,1,2)).on,a.on,name+' '+size+': a tap changes no step');
  assert.deepEqual(errors,[]);await context.close();
 }
 // Copy link packs the song and Save keeps it.
 const {p,errors,context}=await open2(phones['844x390']);await clear(p);
 const a=await cell(p,0,1);await p.touchscreen.tap(a.x,a.y);await p.tap('#phoneSave');
 await p.waitForFunction(()=>document.getElementById('dialog').open||/^Saved/.test(document.getElementById('toast').textContent));
 if(await p.evaluate(()=>document.getElementById('dialog').open)){await p.evaluate(()=>[...document.querySelectorAll('#dialog button')].find(b=>/^Save/.test(b.textContent.trim())).setAttribute('data-go',''));await p.tap('[data-go]');}
 await p.waitForFunction(()=>/^Saved/.test(document.getElementById('toast').textContent));
 // Safari says once that a week without a visit can delete a song.
 const said=()=>p.evaluate(()=>document.getElementById('toast').textContent);assert.equal(/Safari can delete songs/.test(await said()),name==='webkit',name+': '+await said());await shot(p,name+' saved');
 if(name==='webkit'){const b=await p.evaluate(()=>{const r=document.getElementById('toast').getBoundingClientRect();return [r.left,r.top,innerWidth-r.right,innerHeight-r.bottom,document.getElementById('toast').querySelectorAll('button').length];});assert(b.slice(0,4).every(v=>v>=0)&&b[4]===2,'the note stands at '+b);await p.tap('#phoneSave');await p.waitForTimeout(400);assert(!/Safari can delete songs/.test(await said()),'the note comes twice');}
 await p.tap('#phoneLink');await p.waitForFunction(()=>{const b=document.getElementById('dialogFoot').lastElementChild;return /Copy link/.test(b?.textContent)&&!b.disabled;},null,{timeout:8000});await shot(p,name+' Copy link');
 assert.deepEqual(errors,[]);await context.close();
 console.log(name+': '+Object.keys(phones).length+' sizes, all screens, a tap, Save and Copy link passed');
}
try{
 for(const name of arg('browser','chrome').split(',')){
  if(name==='webkit'&&!existsSync(webkit.executablePath())){console.log('webkit: not installed, so nothing ran');continue;}
  const browser=name==='webkit'?await webkit.launch():await chromium.launch({channel:name==='edge'?'msedge':'chrome',args:['--mute-audio']});
  try{const jobs=[screens(name,browser),...(name==='webkit'?[]:[filled(name,browser)])];
   if(name!=='webkit')jobs.push((async()=>{const first=await fingers(name,browser,'sideways');await fingers(name,browser,'turned');await around(name,browser);
    // Not beside the fingers: on a busy computer a finger that is about to move becomes a long press.
    await visits(browser);
    console.log(name+': the first step '+first+' ms after a tap. Tap, long press, volume, swipe, two fingers, an interruption and recording passed sideways and turned. So did turning while it plays, swipes in 23 places with a page before Clankbox, a tap right after one, coming back to the last work, a link that plays with one tap, a tablet, full screen and the address bar');})());
   const lost=(await Promise.allSettled(jobs)).find(r=>r.reason);if(lost)throw lost.reason;}finally{await browser.close();}
 }
 assert(asked.every(u=>u==='/'||u==='/before'||u==='/favicon.ico'),'asked for '+asked.find(u=>!['/','/before','/favicon.ico'].includes(u)));
}finally{server.close();}
