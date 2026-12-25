// The phone in the shipped index.html, with real touches: its three pages sideways and on a turned page, and what stands around them.
// What stands in the song afterwards is read from the browser's storage and checked as a song file.
// node test/phone.mjs [--browser=chrome,edge,webkit] [--pictures=folder] [--only="part of a name"]
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {existsSync,mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';
import {validateDocument} from '../src/core/validation.js';
import {toDocument,createProject} from '../src/core/project.js';
import {makeLink} from '../src/core/song-link.js';
import {smallSong} from '../src/checks/midi-files.js';

const {chromium,webkit}=createRequire(import.meta.url)('playwright'),arg=(name,other)=>process.argv.find(a=>a.startsWith('--'+name+'='))?.split('=').slice(1).join('=')??other;
const pictures=arg('pictures',''),only=arg('only',''),page=readFileSync(arg('page','index.html'));
const server=createServer((q,r)=>{r.setHeader('content-type','text/html');r.end(q.url==='/before'?'<title>The page before</title>':page);}).listen(0,'127.0.0.1');await new Promise(ok=>server.once('listening',ok));
const site='http://localhost:'+server.address().port+'/',ways={sideways:[844,390],small:[740,320],turned:[390,844]},sizes={...ways,upright:[390,844]};
const night=JSON.parse(readFileSync('src/songs/Night Stocker.json','utf8')),demo=toDocument(createProject(),'Night Shift',[]);

async function phone(browser,how,{at=site,before=null,history=false,rate=1,full=false,any=false}={}){
 const [width,height]=sizes[how]??how,turned=how==='turned',context=await browser.newContext({viewport:{width,height},screen:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:2}),p=await context.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(!r.url().startsWith(site)&&!/^(blob|data):/.test(r.url()))errors.push('asked for '+r.url());});
 // A page that cannot turn itself: then ours is turned.
 await p.addInitScript(full=>{if(window.AudioContext)window.AudioContext=class extends AudioContext{constructor(o){super(o);window.theContext=this;}};Object.defineProperty(document,'fullscreenEnabled',{configurable:true,get:()=>full});},full);
 if(before)await p.addInitScript(before);
 const cdp=browser.browserType()===chromium?await context.newCDPSession(p):null,wait=ms=>p.waitForTimeout(ms),touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
 if(rate>1)await cdp.send('Emulation.setCPUThrottlingRate',{rate});if(history)await p.goto(site+'before');
 await p.goto(at);if(!any)await p.waitForFunction(()=>document.getElementById('phonePlayer')&&getComputedStyle(document.getElementById('phone')).visibility==='visible',null,{timeout:60000});
 // Where a part of a thing is on the screen, given along and down the page as the person sees it.
 const spot=(query,x=.5,y=.5)=>p.evaluate(([query,x,y,turned])=>{const n=typeof query==='string'?document.querySelector(query):document.querySelectorAll(query[0])[query[1]];if(!n)throw Error('There is no '+query);const r=n.getBoundingClientRect();return turned?{x:r.right-r.width*y,y:r.top+r.height*x}:{x:r.left+r.width*x,y:r.top+r.height*y};},[query,x,y,turned]);
 const tap=async(...where)=>{const s=await spot(...where);await p.touchscreen.tap(s.x,s.y);await wait(120);};
 // Chrome and Edge sometimes make no click of a tap that comes 0.15 s after a slide, on an empty page as well. After 0.25 s they always did.
 const move=async(a,b,ms=160,held=0)=>{await touch('touchStart',a.x,a.y);await wait(held);for(let k=1;k<=10;k++){await touch('touchMove',a.x+(b.x-a.x)*k/10,a.y+(b.y-a.y)*k/10);await wait(ms/10);}await touch('touchEnd');await wait(400);};
 const hold=async(...where)=>{const s=await spot(...where);await touch('touchStart',s.x,s.y);await wait(700);await touch('touchEnd');await wait(200);};
 const say=async word=>{const found=await p.evaluate(word=>{const all=[...document.querySelectorAll('#phoneDesk button')].filter(b=>b.getClientRects().length&&b.textContent.trim()===word);for(const b of document.querySelectorAll('[data-go]'))b.removeAttribute('data-go');all.at(-1)?.setAttribute('data-go','');all.at(-1)?.scrollIntoView({block:'nearest',inline:'nearest'});return all.length;},word);assert(found,'there is no button '+word);await tap('[data-go]');};
 const boxes=row=>p.evaluate(row=>[...document.querySelectorAll('.padLane')[row].children].map(n=>n.classList.contains('on')?n.dataset.times??'x':'.').join(''),row);
 // What a row shows. On a busy computer the picture may come late: then this says how late, and after two seconds it is a failure.
 const shows=async(row,want,why)=>{const t=Date.now();let now;while((now=await boxes(row))!==want&&Date.now()-t<2000)await wait(20);if(Date.now()-t>=100)console.log('  late: '+how+' · '+(why??want)+' after '+(Date.now()-t+120)+' ms'+(now===want?'':', never: ')+(now===want?'':JSON.stringify(await p.evaluate(()=>[document.getElementById('historyCount')?.textContent,document.getElementById('ideaSheet').hidden,document.getElementById('undoLabel')?.textContent]))));assert.equal(now,want,why);};
 const saved=(least=1)=>p.evaluate(async least=>{const read=async()=>{for(const {name} of await indexedDB.databases()){const db=await new Promise((ok,no)=>{const r=indexedDB.open(name);r.onsuccess=()=>ok(r.result);r.onerror=no;});if(!db.objectStoreNames.contains('projects')){db.close();continue;}const all=await new Promise(ok=>{const r=db.transaction('projects').objectStore('projects').getAll();r.onsuccess=()=>ok(r.result);});db.close();return all;}return [];};
  for(let k=0;k<60;k++){const all=await read();if(all.length>=least)return all.sort((a,b)=>b.updated-a.updated);await new Promise(ok=>setTimeout(ok,100));}return read();},least);
 const newest=async()=>{await wait(2200);const all=await saved();assert(all.length,'nothing was saved');return all[0].doc;};
 const shot=async name=>{if(!pictures)return;mkdirSync(pictures,{recursive:true});await p.screenshot({path:join(pictures,(sizes[how]?how+' ':'')+name+'.png')});};
 const start=async(id='#start')=>{await p.tap(id);await p.waitForFunction(()=>document.getElementById('overlay').hidden,null,{timeout:20000});await wait(200);if(turned)await p.tap('#playerTurn button');await p.waitForFunction(()=>document.documentElement.dataset.phone==='wide'&&document.querySelector('.padLane'),null,{timeout:8000});await wait(250);await p.evaluate(()=>{document.getElementById('toast').hidden=true;});};
 return {p,cdp,context,errors,shows,wait,touch,spot,tap,move,hold,say,boxes,saved,newest,shot,start,turned,how};
}
const lane=(row,i,n=16)=>[['.padLane',row],(i+.5)/n];
const toneRows=p=>p.evaluate(()=>{const box=document.getElementById('idea-melody'),r=box.getBoundingClientRect();return [...document.querySelectorAll('.toneLane')].map((n,k)=>[k,n.getBoundingClientRect()]).filter(([,q])=>q.top>=r.top-1&&q.bottom<=r.bottom+1&&q.left>=r.left-1&&q.right<=r.right+1).map(([k])=>k);});
const melody=doc=>doc.project.channels.map(c=>[c.name,doc.project.patterns[0].notes[c.id].map(n=>[n.key,n.start,n.length])]).filter(([,n])=>n.length);

const tests={
 async 'the first beat plays, boxes go on and off, a swipe fills'(open){
  const h=await open();await h.start();const {p,tap,boxes}=h;assert.equal(await p.evaluate(()=>document.getElementById('projectName').textContent),'First beat');
  await p.waitForFunction(()=>document.querySelector('.padLane i.now'),null,{timeout:8000});assert.deepEqual([await boxes(0),await boxes(2),await boxes(3)],['x...x...x...x...','....x.......x...','..x...x...x...x.']);await h.shot('drums');
  await tap(...lane(1,2));await h.shows(1,'..x.............');await tap(...lane(1,2));await h.shows(1,'.'.repeat(16),'a second tap takes it away');
  await h.move(await h.spot(...lane(1,8)),await h.spot(...lane(1,12)));await h.shows(1,'........xxxxx...','a swipe fills');
  await h.move(await h.spot(...lane(1,9)),await h.spot(...lane(1,11)),40);await h.shows(1,'........x...x...','a quick swipe from a full box empties, without a gap');
  await p.click('#ideaTop [data-history=Undo]');await h.wait(150);await h.shows(1,'........xxxxx...','one Undo for a whole swipe');
  for(let k=0;k<12;k++)await tap(...lane(4,k));await h.shows(4,'xxxxxxxxxxxx....','twelve quick taps');
  const doc=await h.newest();validateDocument(doc);assert.equal(doc.name,'First beat');assert.equal(doc.project.patterns[0].tracks[doc.project.channels[4].id].filter(s=>s.on).length,12);
 },
 async 'a finger that stays: loudness, a roll, and out again'(open){
  const h=await open();await h.start();const {boxes}=h;await h.hold(...lane(3,2));await h.shot('hold a box');await h.say('3 times');assert.equal((await boxes(3))[1]+(await boxes(3)).slice(2,4),'.×3');
  const loud=await h.spot('.ideaTrack',.4);await h.move(await h.spot('.ideaTrack',.9),loud);await h.tap(...lane(0,1));assert.equal(await h.p.evaluate(()=>document.getElementById('ideaSheet').hidden),true,'the next tap closes it');
  const doc=await h.newest(),{channels,patterns:[a]}=doc.project,notes=a.notes[channels[3].id];validateDocument(doc);assert.deepEqual(notes.map(n=>Math.round((n.start-2)*300)),[0,100,200]);assert(notes[0].velocity>.3&&notes[0].velocity<.5&&notes[1].velocity<notes[0].velocity,'loudness '+notes.map(n=>n.velocity));
  await h.hold(...lane(3,2));await h.say('Once');await h.shows(3,'..x...x...x...x.');await h.say('Take it out');await h.shows(3,'......x...x...x.');
 },
 async 'the coloured field changes the sound and nothing else'(open){
  const h=await open();await h.start();const before=(await h.p.evaluate(()=>document.getElementById('historyCount').textContent));await h.tap(['.padName',0],.5);await h.shot('change a sound');
  await h.move(await h.spot('#ideaField',.5,.5),await h.spot('#ideaField',.85,.2));await h.say('Done');let doc=await h.newest(),c=doc.project.channels[0];assert(c.tone>.85&&c.drive>.7,'tone '+c.tone+', drive '+c.drive);validateDocument(doc);
  await h.tap(['.padName',0],.5);await h.move(await h.spot('#ideaField',.8,.3),await h.spot('#ideaField',.2,.3));const after=(await h.newest()).project.channels[0];assert(after.tone<.2);
  await h.say('As it was');doc=await h.newest();assert.deepEqual([doc.project.channels[0].tone,doc.project.channels[0].drive],[c.tone,c.drive]);await h.say('Punch');await h.say('Switch off');doc=await h.newest();assert.equal(doc.project.channels[0].mute,true);assert.equal(doc.project.channels[0].tone,.8);assert(before!==undefined);
 },
 async 'notes: a tap adds, a swipe makes longer, several at once, up and down scrolls'(open){
  const h=await open();await h.start();await h.tap('#ideaTab-melody');const {p}=h,t=Date.now();let rows;while((rows=await toneRows(p)).length<5&&Date.now()-t<2000)await h.wait(20);if(Date.now()-t>=100)console.log('  late: '+h.how+' · the rows of Melody after '+(Date.now()-t+120)+' ms');assert(rows.length>=5,'rows '+rows);const at=(k,i)=>[['.toneLane',rows[k]],(i+.5)/16];
  await h.tap(...at(1,0));await h.tap(...at(3,0));await h.move(await h.spot(...at(2,4)),await h.spot(...at(2,7)));await h.shot('melody');let doc=await h.newest(),[[name,notes]]=melody(doc);validateDocument(doc);
  assert.equal(name,'Bass');assert.equal(notes.length,3);assert.deepEqual(notes.map(n=>n.slice(1)),[[0,1],[0,1],[4,4]]);assert(notes[0][0]>notes[1][0],'higher rows sound higher');
  await h.tap(...at(2,6));await h.tap(...at(1,0));doc=await h.newest();assert.equal(melody(doc)[0][1].length,1,'a tap anywhere on a note takes it out');
  const top=()=>p.evaluate(()=>document.getElementById('idea-melody').scrollTop),was=await top();await h.move(await h.spot(['.toneLane',rows[1]],.7),await h.spot(['.toneLane',rows[4]],.7),220);await h.wait(400);assert.notEqual(await top(),was,'up and down scrolls');assert.equal(melody(await h.newest())[0][1].length,1,'scrolling adds nothing');
  await h.say('Chords');const again=await toneRows(p);await h.tap(['.toneLane',again[1]],4.5/16);await h.shot('chords');doc=await h.newest();assert.equal(melody(doc)[1][1].length,3,'a chord has three notes');await h.tap(['.toneLane',again[1]],4.5/16);assert.equal(melody(await h.newest()).length,1);
  await h.hold(['.toneLane',again[2]],2.5/16);await h.shot('hold a note');await h.say('4');doc=await h.newest();assert(melody(doc)[1][1].every(n=>n[2]===4));await h.say('Short and bouncy');doc=await h.newest();assert(melody(doc)[1][1].every(n=>n[2]<2));
  await h.tap('#ideaSound');await h.shot('change a melody sound');
 },
 async 'parts become a song, and one Undo takes each step back'(open){
  const h=await open();await h.start();const {p}=h,blocks=()=>p.evaluate(()=>[...document.querySelectorAll('.ideaBlock b')].map(n=>n.textContent).join(''));
  await h.tap('#ideaNew');await h.shot('a new part');await h.say('Copy Part A and change it');assert.equal(await p.evaluate(()=>document.querySelector('#ideaWhat .on').textContent),'Part B');await h.tap(...lane(1,6));
  await h.tap('#ideaTab-song');await h.wait(300);assert.equal(await blocks(),'AB');assert.equal(await p.evaluate(()=>document.getElementById('ideaWhat').textContent+document.getElementById('ideaTools').textContent),'Your song, from left to right');await h.tap('#ideaAdd');await h.shot('what comes next');await h.say('Part A again');assert.equal(await blocks(),'ABA');
  await h.tap(['.ideaBlock',1]);await h.shot('song');
  // The window of a phone changes its size by itself now and then. A finger that is down then still presses what it began on.
  const s=await h.spot('#ideaActs button:nth-child(1)');await p.evaluate(()=>{window.firstAct=document.querySelector('#ideaActs button');});await p.evaluate(()=>window.dispatchEvent(new Event('resize')));await p.evaluate(()=>{const n=document.getElementById('projectName');n.textContent=n.textContent+'';});await h.wait(150);assert(s&&await p.evaluate(()=>window.firstAct.isConnected),'the buttons were made anew');
  await h.say('Again');assert.equal(await blocks(),'ABBA');await h.say('Later →');assert.equal(await blocks(),'ABAB');await h.say('Remove');assert.equal(await blocks(),'ABA');
  await p.click('#ideaTop [data-history=Undo]');await h.wait(200);assert.equal(await blocks(),'ABAB');await h.tap(['.ideaBlock',3]);await h.say('Change only this one');assert.equal(await p.evaluate(()=>document.querySelector('#ideaWhat .on').textContent),'Part C');
  await h.tap('#ideaTab-song');await h.wait(250);assert.equal(await blocks(),'ABAC');const doc=await h.newest();validateDocument(doc);assert.deepEqual(doc.project.playlist.clips.map(c=>c.start).sort((a,b)=>a-b),[0,16,32,48]);
  // The song goes on where the part stands, and Song plays all of it.
  assert(await p.evaluate(()=>document.getElementById('phonePlay').textContent.trim()==='Stop'),'it stopped');await p.waitForFunction(()=>/^00[34]:/.test(document.getElementById('time').textContent),null,{timeout:20000});await p.waitForFunction(()=>document.querySelectorAll('.ideaBlock')[2]?.classList.contains('now')||document.querySelectorAll('.ideaBlock')[3]?.classList.contains('now'),null,{timeout:9000});
 },
 async 'Show me how: every step done by hand'(open){
  const h=await open();await h.start();const {p}=h,step=n=>p.waitForFunction(n=>document.querySelector('#ideaTip span')?.textContent===n+' of 8',n,{timeout:6000}).then(()=>h.shot('show me '+n));
  await h.say('Show me how');await step(1);await h.tap('#phonePlay');await step(2);await h.tap(...lane(1,3));await step(3);await h.hold(...lane(3,6));await h.tap('#ideaMenu');await h.tap('#ideaMenu');await step(4);await h.tap(['.padName',0]);
  await h.move(await h.spot('#ideaField',.4,.5),await h.spot('#ideaField',.8,.4));await h.say('Done');await step(5);await h.tap('#ideaTab-melody');await step(6);const rows=await toneRows(p);await h.tap(['.toneLane',rows[2]],.4);await step(7);await h.tap('#ideaTab-song');await step(8);await h.tap('#ideaAdd');await h.say('Part A again');
  await p.waitForFunction(()=>!document.getElementById('ideaTip')&&document.getElementById('toast').textContent.startsWith('That’s all'),null,{timeout:5000});
 },
 async 'real songs: every page shows them, and looking changes nothing'(open){
  for(const doc of [night,demo]){
   const h=await open(site+'#'+(await makeLink(doc)).split('#')[1]);await h.start('#openLink');const {p}=h;await h.wait(400);const name=doc.name;await h.shot(name+' drums');
   const rows=await p.evaluate(()=>[...document.querySelectorAll('.padName')].map(n=>n.textContent));assert(rows.length>2,name+' rows '+rows);await h.tap('#ideaTab-melody');await h.wait(200);await h.shot(name+' melody');assert(await p.evaluate(()=>document.querySelectorAll('.tone').length)>0,name+' has no notes on the screen');
   await h.tap('#ideaTab-song');await h.wait(300);await h.shot(name+' song');const n=await p.evaluate(()=>document.querySelectorAll('.ideaBlock').length);assert(n>1,name+' blocks '+n);await h.tap('#ideaMenu');await h.shot('menu');await h.tap('#ideaMenu');assert(await p.evaluate(()=>document.getElementById('ideaSheet').hidden),'the second tap closes the menu');
   await h.wait(2000);assert.equal((await h.saved(0)).length,0,name+' was saved although nothing changed');
   // One change, and everything else is as it came.
   await h.tap('#ideaTab-drums');await h.wait(200);await h.tap(...lane(0,1));const kept=await h.newest(),plain=d=>JSON.stringify({...d.project,patterns:0,mode:0,pattern:0,loop:0,samples:0,performance:0,preview:0,metroVolume:0,metro:0});validateDocument(kept);
   const strip=o=>JSON.stringify(JSON.parse(plain(o)),(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(q=>[q,v[q]])):v);assert.equal(strip(kept),strip(validateDocument(structuredClone(doc))),name+': something else changed');
   const steps=d=>d.project.patterns.flatMap(q=>Object.values(q.tracks).flat()).filter(s=>s.on).length,notes=d=>d.project.patterns.flatMap(q=>Object.values(q.notes).flat()).length;assert(Math.abs(steps(kept)-steps(doc))+Math.abs(notes(kept)-notes(doc))>=1);
  }
 },
 async 'a new beat, and the old one is still there after a reload'(open){
  const h=await open();await h.start();const {p}=h;await h.tap(...lane(1,5));await h.tap('#ideaMenu');await h.say('New beat');await p.waitForFunction(()=>/^(Untitled|My beat \d)$/.test(document.getElementById('projectName').textContent),null,{timeout:5000});await h.wait(300);
  assert.equal(await p.evaluate(()=>document.querySelectorAll('.padLane i.on').length),0);await h.tap(...lane(0,0));await h.wait(2300);const all=await h.saved(2);assert.deepEqual(all.map(r=>r.doc.name).sort(),['First beat','My beat 1']);
  await p.reload();await p.waitForFunction(()=>document.getElementById('goOn')&&!document.getElementById('goOn').hidden,null,{timeout:20000});await h.start('#goOn');await h.shows(0,'x...............');
 },
 async 'a quick tap stays a tap when the phone is busy, and a finger that rests is a hold'(open){
  const h=await open();await h.start();const {p}=h,s=await h.spot(...lane(1,6)),closed=()=>p.evaluate(()=>document.getElementById('ideaSheet').hidden);
  for(const [want,k] of [['x',1],['.',2],['x',3]]){
   // The page can do nothing for 0.7 s, and the finger comes and goes at the start of that.
   await p.evaluate(()=>{addEventListener('pointerdown',()=>setTimeout(()=>{const t=performance.now();while(performance.now()-t<700);},0),{once:true,capture:true});});
   await Promise.all([h.touch('touchStart',s.x,s.y),h.wait(90).then(()=>h.touch('touchEnd'))]);await h.wait(900);assert(await closed(),'tap '+k+' opened a window');assert.equal((await h.boxes(1))[6],want,'tap '+k);
  }
  await h.hold(...lane(1,6));assert(!await closed(),'a finger that stays opens the window');
 },
 async 'Share, My songs, the volume and the tempo'(open){
  const h=await open();await h.start();const {p}=h;await h.tap(...lane(1,5));await h.tap('#ideaMenu');const loud=await h.p.evaluate(()=>Number(document.querySelector('#ideaSheet [role=slider]').getAttribute('aria-valuenow')));
  await h.move(await h.spot('#ideaSheet .ideaTrack',.7),await h.spot('#ideaSheet .ideaTrack',.2));const soft=await p.evaluate(()=>Number(document.querySelector('#ideaSheet [role=slider]').getAttribute('aria-valuenow')));assert(soft<loud,'the volume went from '+loud+' to '+soft);
  await h.say('Faster');const doc=await h.newest();assert.equal(doc.project.tempo,122);await h.tap('#ideaMenu');await h.tap('#ideaMenu');await h.say('My songs');await p.waitForFunction(()=>document.getElementById('dialog').open&&document.getElementById('dialog').textContent.includes('First beat'));await h.shot('my songs');await p.keyboard.press('Escape');await h.wait(300);
  await h.say('Share');await p.waitForFunction(()=>document.getElementById('dialog').open,null,{timeout:4000});await h.wait(200);await h.shot('share');
  const out=await p.evaluate(()=>{const r=document.getElementById('dialog').getBoundingClientRect();return [r.left>=-1,r.top>=-1,r.right<=innerWidth+1,r.bottom<=innerHeight+1];});assert.deepEqual(out,[true,true,true,true],'the window stands outside the screen');
 },
 async 'Surprise me: two or three boxes, another idea each time, and Undo'(open){
  const h=await open();await h.start();const all=async()=>{const out=[];for(let k=0;k<5;k++)out.push(await h.boxes(k));return out;},far=(a,b)=>a.reduce((n,row,k)=>n+[...row].filter((c,i)=>(c==='.')!==(b[k][i]==='.')).length,0),was=await all();
  await h.tap('#ideaSurprise');await h.shot('surprise');const one=await all();assert([2,3].includes(far(was,one)),'changed '+far(was,one));assert.deepEqual(one.map(r=>r.slice(0,4)),was.map(r=>r.slice(0,4)),'the first beat stays');
  await h.tap('#ideaSurprise');const two=await all();assert([2,3].includes(far(was,two)),'the second one stands on top: '+far(was,two));assert.notDeepEqual(two,one);validateDocument(await h.newest());
  await h.p.click('#ideaTop [data-history=Undo]');await h.wait(200);assert.deepEqual(await all(),one);await h.p.click('#ideaTop [data-history=Undo]');await h.wait(200);assert.deepEqual(await all(),was);
 },
 async 'Echo has a track of its own, and As it was takes all of it back'(open){
  const h=await open();await h.start();const slide=async(from,to)=>{const q=[['#ideaSheet .ideaTrack',1],0];await h.move(await h.spot(q[0],from),await h.spot(q[0],to));};
  await h.tap(...lane(4,5));const first=(await h.newest()).project;await h.tap(['.padName',2],.5);await slide(.04,.7);await h.shot('echo');let {project:p}=await h.newest(),c=p.channels[2],s=p.mixer[c.route-1];validateDocument(await h.newest());
  assert.notEqual(c.route,first.channels[2].route);assert.equal(s.output,first.channels[2].route);const fx=s.slots[0];assert.equal(fx.type,'delay');assert(Math.abs(s.volume*(1-fx.mix)-1)<1e-6&&fx.mix>.2,'mix '+fx.mix);
  await h.say('As it was');p=(await h.newest()).project;assert.deepEqual(p.mixer,first.mixer);assert.equal(p.channels[2].route,first.channels[2].route);
  await slide(.04,.6);await slide(.6,0);p=(await h.newest()).project;assert.deepEqual(p.mixer,first.mixer,'an echo of nothing gives its track back');
 },
 async 'Mix: a fader for each sound, Mute and Solo'(open){
  const h=await open(site+'#'+(await makeLink(night)).split('#')[1]);await h.start('#openLink');const {p}=h;await h.tap('#ideaMenu');await h.say('Mix');await h.shot('mix');const count=await p.evaluate(()=>document.querySelectorAll('.ideaFader').length);assert(count>=5,'faders '+count);
  const loud=k=>p.evaluate(k=>Number(document.querySelectorAll('.ideaRise')[k].getAttribute('aria-valuenow')),k),was=await loud(1);
  await h.tap(['.ideaRise',1],.5,.9);assert.equal(await loud(1),was,'a tap beside the cap moves nothing');await h.move(await h.spot(['.ideaRise',1],.5,.3),await h.spot(['.ideaRise',1],.5,.6));const now=await loud(1);assert(now<was-15,'from '+was+' to '+now);
  await h.tap(['.ideaFader',0],.5,.77);await h.tap(['.ideaFader',2],.5,.93);const {channels}=(await h.newest()).project,names=await p.evaluate(()=>[...document.querySelectorAll('.ideaFader b')].map(b=>b.textContent)),of=k=>channels.find(c=>c.name===names[k]);assert.equal(of(0).mute,true);assert.equal(of(2).solo,true);
  const list=()=>p.evaluate(()=>{const n=document.getElementById('ideaMix');return [n.scrollLeft,n.scrollWidth-n.clientWidth];}),[,room]=await list();
  if(room>10){await h.move(await h.spot(['.ideaRise',4],.5),await h.spot(['.ideaRise',1],.5),220);await h.wait(400);assert((await list())[0]>5,'a finger sideways does not scroll the faders');}
  await h.say('Done');assert(await p.evaluate(()=>document.getElementById('ideaSheet').hidden));
 },
 async 'Your turn: a song from a link is changed and sent back, and no song is lost'(open){
  const link=site+'#'+(await makeLink(night)).split('#')[1],h=await open(link);const {p}=h,hint=()=>p.evaluate(()=>{const n=document.getElementById('ideaHint');return n.hidden?'':n.textContent;}),send=()=>p.evaluate(()=>{const n=document.getElementById('phoneShare');return [n.textContent,n.classList.contains('ready')];});
  await h.start('#openLink');await h.shot('your turn');assert.match(await hint(),/^Your turn\./);assert.deepEqual(await send(),['Send it back',false]);await h.tap(...lane(0,1));assert.match(await hint(),/^Now it is yours/);assert.deepEqual(await send(),['Send it back',true]);await h.newest();
  await p.goto('about:blank');await p.goto(link);await p.waitForFunction(()=>getComputedStyle(document.getElementById('phone')).visibility==='visible'&&!document.getElementById('openLink').hidden&&!document.getElementById('openLink').disabled,null,{timeout:20000});if(h.turned)await p.evaluate(()=>scrollTo(0,0));
  await h.start('#openLink');await h.tap(...lane(0,3));await h.wait(2300);const all=await h.saved(2);assert.deepEqual(all.map(r=>r.doc.name).sort(),[night.name,night.name+' 2'],'two people changed it, so there are two songs');
  // A short link needs the website. Here it does not answer, so the window keeps the long message and nothing stands over the parts.
  await p.route('https://clankbox.app/**',r=>r.abort());await h.context.grantPermissions(['clipboard-read','clipboard-write']);await h.tap('#phoneShare');await h.shot('send it back');assert.deepEqual(await p.evaluate(()=>[document.getElementById('dialogTitle').textContent,document.querySelector('#dialogFoot button:last-child').textContent]),['Send it back',await p.evaluate(()=>!!navigator.share)?'Send it back':'Copy link']);await p.waitForFunction(()=>{const b=[...document.querySelectorAll('#dialogFoot button')].find(b=>b.textContent==='Copy link');return b&&!b.disabled;},null,{timeout:8000});await p.evaluate(()=>[...document.querySelectorAll('#dialogFoot button')].find(b=>b.textContent==='Copy link').click());
  await p.waitForFunction(()=>/^Link copied\. It is a long one/.test(document.querySelector('#content .infoLine')?.textContent??''),null,{timeout:12000});await h.shot('a long link');assert(await p.evaluate(()=>document.getElementById('toast').hidden||!document.getElementById('toast').textContent.includes('long one')));
  await p.evaluate(()=>document.getElementById('dialog').close());await h.wait(200);assert.equal((await send())[1],false,'sent');h.errors.splice(0,h.errors.length,...h.errors.filter(e=>!e.startsWith('asked for https://clankbox.app/api/s')));
 },
 async 'the word for holding goes away once it is done'(open){
  const h=await open();await h.start();const {p}=h,hint=()=>p.evaluate(()=>{const n=document.getElementById('ideaHint');return n.hidden?'':n.textContent;});assert.match(await hint(),/^Hold a box/);await h.tap('#ideaTab-melody');await h.wait(150);assert.match(await hint(),/^Hold a note/);await h.shot('melody with a hint');
  const cut=await p.evaluate(turned=>{const box=document.getElementById('ideaTop').getBoundingClientRect();return [...document.querySelectorAll('#ideaTop button')].filter(b=>!b.closest('#ideaWhat')).filter(b=>{const r=b.getBoundingClientRect();return turned?r.bottom>box.bottom+1:r.right>box.right+1;}).map(b=>b.textContent);},h.turned);assert.deepEqual(cut,[],'cut off');assert(await p.evaluate(()=>{const n=document.getElementById('ideaHint');return n.scrollWidth<=n.clientWidth+1;}),'the hint is cut off');
  await h.tap('#ideaTab-drums');await h.hold(...lane(1,6));await h.say('Take it out');assert.equal(await hint(),'');await h.tap('#ideaTab-melody');await h.wait(150);assert.match(await hint(),/^Hold a note/);await h.wait(2000);await p.reload();await h.start('#goOn');assert.equal(await hint(),'','it came back after a reload');
 },
 async 'As it was, from the menu, and the boxes still work'(open){
  const h=await open();await h.start();await h.tap(...lane(1,6));await h.tap('#ideaMenu');await h.say('As it was');await h.p.waitForFunction(()=>document.getElementById('dialog').open);await h.p.evaluate(()=>document.querySelector('#dialogFoot button:last-child').click());await h.p.waitForFunction(()=>!document.getElementById('dialog').open);await h.shows(1,'.'.repeat(16));
  await h.tap(...lane(1,9));await h.shows(1,'.........x......','the boxes are dead');await h.tap('#ideaTab-melody');const rows=await toneRows(h.p);await h.tap(['.toneLane',rows[2]],.4);assert.equal(melody(await h.newest())[0][1].length,1);
 },
 async 'rows of parts scroll with a finger'(open){
  const h=await open();await h.start();const {p}=h;for(let k=0;k<7;k++){await h.tap('#ideaNew');await h.say('Start empty');}
  for(const [page,id,item] of [['drums','ideaWhat','.ideaPart'],['song','ideaLine','.ideaBlock']]){
   await h.tap('#ideaTab-'+page);await h.wait(300);await p.evaluate(id=>{document.getElementById(id).scrollLeft=0;},id);const at=()=>p.evaluate(id=>{const n=document.getElementById(id);return [n.scrollLeft,n.scrollWidth-n.clientWidth];},id);assert((await at())[1]>40,id+' has no more to show');
   await h.move(await h.spot('#'+id,.8),await h.spot('#'+id,.2),220);await h.wait(500);assert((await at())[0]>20,id+' stands still');if(page==='song')await h.shot('a long song');
  }
 },
 async 'full screen with the first tap after a turn, once, and music with the silent switch'(open){
  // Browsers do not turn a page in a test, and no iPhone is here. So this shows what is asked for, not that it is heard.
  if(open.how!=='sideways')return;
  const h=await open(site,()=>{let full=null;window.asked=0;Object.defineProperty(document,'fullscreenEnabled',{configurable:true,get:()=>true});Object.defineProperty(document,'fullscreenElement',{get:()=>full});const say=()=>document.dispatchEvent(new Event('fullscreenchange'));
   Element.prototype.requestFullscreen=async()=>{if(!navigator.userActivation.isActive)throw Error('no tap');window.asked++;full=document.documentElement;say();};Document.prototype.exitFullscreen=async()=>{full=null;say();};navigator.audioSession={type:'auto'};});
  const {p}=h,asked=()=>p.evaluate(()=>window.asked);await p.setViewportSize({width:390,height:844});await h.wait(200);await p.tap('#start');await p.waitForFunction(()=>document.getElementById('overlay').hidden,null,{timeout:20000});assert.equal(await p.evaluate(()=>navigator.audioSession.type),'playback');assert.equal(await asked(),0);
  await p.setViewportSize({width:844,height:390});await h.wait(500);assert.equal(await asked(),0,'without a tap');await h.tap(...lane(1,6));assert.equal(await asked(),1);assert.equal((await h.boxes(1))[6],'x','the tap counts as well');await h.tap(...lane(1,7));assert.equal(await asked(),1);
  await h.tap('#ideaMenu');await h.say('Leave full screen');await p.setViewportSize({width:390,height:844});await h.wait(400);await p.setViewportSize({width:844,height:390});await h.wait(500);await h.tap(...lane(1,9));assert.equal(await asked(),1,'somebody who has left it is asked again');
 },
 async 'every button is large enough for a thumb, stands on the screen and has a name'(open){
  const h=await open();await h.start();const look=where=>h.p.evaluate(([where,turned])=>[...document.querySelectorAll('#phoneDesk button')].filter(b=>b.getClientRects().length).flatMap(b=>{
   const r=b.getBoundingClientRect(),[w,t]=turned?[r.height,r.width]:[r.width,r.height],name=b.textContent.trim()||b.getAttribute('aria-label'),least=b.closest('#ideaBars,.toneRow')?28:39;return name&&w>=least&&t>=least?[]:[where+': '+(name||'no name')+' '+Math.round(w)+'×'+Math.round(t)];}),[where,h.turned]);
  const bad=await look('drums');await h.tap('#ideaMenu');bad.push(...await look('menu'));await h.say('Mix');bad.push(...await look('mix'));await h.say('Done');await h.tap(['.padName',0]);bad.push(...await look('sound'));await h.say('Done');await h.hold(...lane(0,0));bad.push(...await look('hold'));await h.tap('#ideaTab-melody');bad.push(...await look('melody'));await h.tap('#ideaTab-song');await h.tap(['.ideaBlock',0]);bad.push(...await look('song'));assert.deepEqual(bad,[]);
  // Undo and Share stay in sight on every page.
  for(const page of ['drums','melody','song']){await h.tap('#ideaTab-'+page);assert(await h.p.evaluate(()=>[...document.querySelectorAll('#ideaTop [data-history=Undo],#ideaTop button')].every(b=>b.closest('#ideaWhat')||(r=>r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight)(b.getBoundingClientRect()))),page);}
 }
};
// What a phone does around the pages. Each of these runs once, at a size of its own.
const site2=(p,h)=>p.evaluate(h=>{location.hash=h;},h),friend=toDocument(createProject(true),'From a friend',[]);friend.project.patterns[0].tracks[friend.project.channels[0].id][0].on=true;
const friendly=(await makeLink(friend)).split('#')[1],text=(p,id)=>p.evaluate(id=>document.getElementById(id).textContent.trim(),id),plays=(p,id='phonePlay')=>p.waitForFunction(id=>document.getElementById('overlay').hidden&&document.getElementById(id).textContent.trim()==='Stop',id,{timeout:20000});
const press=async(p,what)=>{await p.waitForFunction(w=>[...document.querySelectorAll('#dialog button')].some(b=>b.textContent.trim().startsWith(w)&&b.getClientRects().length&&!b.disabled),what,{timeout:8000});await p.evaluate(w=>{for(const b of document.querySelectorAll('[data-go]'))b.removeAttribute('data-go');[...document.querySelectorAll('#dialog button')].find(b=>b.textContent.trim().startsWith(w)&&b.getClientRects().length).setAttribute('data-go','');},what);await p.locator('[data-go]').scrollIntoViewIfNeeded();await p.tap('[data-go]');};
const edits=p=>p.evaluate(()=>Number(document.getElementById('historyCount').textContent.match(/\d+/)?.[0]??0));
const spots=['the start window','the player','a window','drums','melody','song','the menu'];
const once={
 async 'the first tap is heard soon, and a call gives the sound back'(open){
  for(const how of ['sideways','upright']){
   const {p,wait}=await open(how),t=Date.now();await p.tap('#start');await plays(p,how==='upright'?'playerPlay':'phonePlay');const late=Date.now()-t;assert(late<3000,how+': the first beat after '+late+' ms');
   await p.evaluate(()=>window.theContext.suspend());await p.waitForFunction(()=>!document.getElementById('overlay').hidden,null,{timeout:8000});assert.doesNotMatch(await text(p,'wake'),/Click|Space/);
   await p.tap('#start');await p.waitForFunction(()=>document.getElementById('overlay').hidden&&window.theContext.state==='running');await wait(200);const play=how==='upright'?'#playerPlay':'#phonePlay';if(await text(p,play.slice(1))!=='Stop')await p.tap(play);await plays(p,play.slice(1));
  }
 },
 async 'no swipe leaves Clankbox'(open){
  // One swipe that stays makes a browser ignore the next ones on that page, so every place has a page of its own.
  const jobs=['sideways','turned'].flatMap(how=>spots.filter(s=>how==='turned'||s!=='the player').map(s=>[how,s]));
  await Promise.all([1,2,3].map(async()=>{for(let job;(job=jobs.shift());){
   const [how,place]=job,h=await open(how,{history:true}),{p,wait,move}=h;let leaving=0;p.on('dialog',d=>{leaving++;d.dismiss().catch(()=>{});});
   if(place==='the player'){await p.tap('#start');await plays(p,'playerPlay');}else if(place!=='the start window')await h.start();
   if(place==='a window'){await p.tap('#phoneShare');await p.waitForFunction(()=>document.getElementById('dialog').open);}
   if(['drums','melody','song'].includes(place))await h.tap('#ideaTab-'+place);if(place==='the menu')await h.tap('#ideaMenu');await wait(150);
   for(const [a,b,y] of how==='turned'?[[150,340,400],[5,200,400],[150,370,60]]:[[300,520,200],[5,300,200],[300,520,20],[300,520,370]]){
    await move({x:a,y},{x:b,y},120);await wait(350);const where=how+', '+place+', '+a+' to '+b+' at '+y;assert.equal(new URL(p.url()).pathname,'/',where+': it leaves');assert.equal(leaving,0,where+': it wants to leave');
   }
   if(place==='the start window')assert.equal(await p.evaluate(()=>document.getElementById('overlay').hidden),false,how+': a swipe starts the sound');
   await h.context.close();
  }}));
 },
 async 'a tap right after a swipe counts'(open){
  for(const how of ['sideways','turned']){const h=await open(how);await h.start();
   for(let k=0;k<6;k++){await h.move(await h.spot(...lane(1,k%2?9:2)),await h.spot(...lane(1,k%2?2:9)),90);const was=await edits(h.p),s=await h.spot(...lane(4,k*2));await h.p.touchscreen.tap(s.x,s.y);await h.wait(200);assert.notEqual(await edits(h.p),was,how+': the tap after swipe '+(k+1)+' is lost');}}
 },
 async 'two fingers and two quick taps make nothing larger and set no box'(open){
  for(const how of ['sideways','turned']){const h=await open(how);await h.start();const {p,wait}=h,was=await h.boxes(1),n=await edits(p),m=await h.spot(...lane(1,5));
   const two=(type,far)=>h.cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:m.x-(h.turned?0:far),y:m.y-(h.turned?far:0),id:1},{x:m.x+(h.turned?0:far),y:m.y+(h.turned?far:0),id:2}]});
   await two('touchStart',30);for(let k=1;k<=8;k++){await two('touchMove',30+k*8);await wait(16);}await two('touchEnd');await wait(300);assert.equal(await h.boxes(1),was,how);assert.equal(await edits(p),n,how);
   // Two thumbs that take turns are two taps, also when the first one is still down.
   const a=await h.spot(...lane(1,2)),b=await h.spot(...lane(1,12)),both=(type,...at)=>h.cdp.send('Input.dispatchTouchEvent',{type,touchPoints:at});await both('touchStart',{...a,id:1});await wait(120);await both('touchStart',{...a,id:1},{...b,id:2});await wait(60);await both('touchEnd',{...b,id:2});await wait(40);await both('touchEnd');await wait(300);await h.shows(1,'..x.........x...','two thumbs');
   const t=await h.spot('#ideaHint');for(let k=0;k<2;k++){await p.touchscreen.tap(t.x,t.y);await wait(60);}await wait(400);assert.equal(await p.evaluate(()=>visualViewport.scale),1,how+': the page became larger');assert.equal(await p.evaluate(()=>scrollX+scrollY),0,how+': the page moved');}
 },
 async 'back to the page before and here again: the last edit is there'(open){
  const h=await open('sideways',{history:true}),{p,wait}=h;await h.start();const s=await h.spot(...lane(1,3)),e=await h.spot(...lane(1,6));await p.touchscreen.tap(s.x,s.y);await wait(600);await p.touchscreen.tap(e.x,e.y);await wait(80);assert.equal(await h.boxes(1),'...x..x.........','two edits before leaving');
  p.on('dialog',d=>d.accept().catch(()=>{}));await p.goBack();assert.equal(new URL(p.url()).pathname,'/before');await p.goto(site);await p.waitForFunction(()=>document.getElementById('goOn').textContent==='Continue “First beat”'&&!document.getElementById('goOn').hidden,null,{timeout:15000});await h.start('#goOn');await h.shows(1,'...x..x.........');assert.equal(await text(p,'phonePlay'),'Stop');
 },
 async 'the last edit is there although the database never got it'(open){
  // The browser drops a write that waits when the page goes. Here every write after the first edit is dropped, so nothing depends on luck.
  for(const first of [0,2400]){
   const h=await open('sideways'),{p,wait}=h;await h.start();await h.tap(...lane(1,3));await wait(first);await p.evaluate(()=>{IDBObjectStore.prototype.put=()=>{throw Error('the page is going');};});await h.tap(...lane(1,6));
   p.on('dialog',d=>d.accept().catch(()=>{}));await p.goto('about:blank');await p.goto(site);await p.waitForFunction(()=>document.getElementById('goOn').textContent==='Continue “First beat”'&&!document.getElementById('goOn').hidden,null,{timeout:15000});await h.start('#goOn');await h.shows(1,'...x..x.........','after '+first+' ms');
   await wait(2300);const all=await h.saved();assert.deepEqual(all.map(r=>r.doc.name),['First beat'],'one song became two');assert.equal(all[0].doc.project.patterns[0].tracks[all[0].doc.project.channels[1].id][6].on,true);assert.equal(await p.evaluate(()=>localStorage.getItem('clankbox.phone.left')),null,'the copy stays behind');
   h.errors.splice(0,9,...h.errors.filter(e=>e!=='the page is going'));
  }
 },
 async 'whatever opens a song waits for the phone that is just saving'(open){
  // The save is held open on purpose, for as long as it takes to tap.
  const held=()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...a){const r=put.apply(this,a);if(this.name==='projects'&&window.hold){window.saving=true;const on=()=>{if(window.hold)this.get('-').onsuccess=on;};on();}return r;};};
  const begin=async()=>{const h=await open('sideways',{before:held});await h.start();await h.p.evaluate(()=>{window.hold=true;});await h.tap(...lane(1,5));return h;},saves=h=>h.p.waitForFunction(()=>window.saving,null,{timeout:5000}),go=async h=>{await h.wait(400);await h.p.evaluate(()=>{window.hold=false;});};
  const row=doc=>doc.project.patterns[0].tracks[doc.project.channels[1].id].flatMap((s,i)=>s.on?[i]:[]);
  {const h=await begin();await saves(h);await h.tap(...lane(1,7));await h.tap('#ideaMenu');await h.say('New beat');await go(h);await h.p.waitForFunction(()=>/^(Untitled|My beat \d)$/.test(document.getElementById('projectName').textContent),null,{timeout:5000});await h.shows(1,'.'.repeat(16));
   assert.deepEqual(row((await h.saved()).find(r=>r.doc.name==='First beat').doc),[5,7],'what was changed during the save');}
  {const h=await begin();await saves(h);await h.tap('#ideaMenu');await h.say('As it was');await h.p.waitForFunction(()=>document.getElementById('dialog').open);await h.p.evaluate(()=>document.querySelector('#dialogFoot button:last-child').click());await go(h);await h.shows(1,'.'.repeat(16),'As it was');}
  for(const what of ['Open as a new song','Add to this song']){
   const h=await begin(),{p}=h;await saves(h);await h.tap('#ideaMenu');await h.say('My songs');await p.waitForFunction(()=>[...document.querySelectorAll('#dialog button')].some(b=>b.textContent.trim()==='Open file'));const chooser=p.waitForEvent('filechooser',{timeout:5000});await press(p,'Open file');await (await chooser).setFiles({name:'Small song.mid',mimeType:'audio/midi',buffer:Buffer.from(smallSong())});
   await p.waitForFunction(()=>document.getElementById('dialogTitle').textContent==='Open a MIDI file',null,{timeout:5000});await press(p,what);await go(h);await p.waitForFunction(()=>!document.getElementById('dialog').open,null,{timeout:5000});await h.wait(300);assert.equal(await text(p,'projectName'),what[0]==='O'?'Small song':'First beat',what);
   if(what[0]==='O')assert.deepEqual(row((await h.saved()).find(r=>r.doc.name==='First beat').doc),[5],'the song before');
  }
 },
 async 'a song from a friend: it plays with one tap, also on a slow phone, or it does not open'(open){
  const slow=await open('upright',{at:site+'#'+friendly,rate:4}),q=slow.p;await q.waitForFunction(()=>!document.getElementById('openLink').disabled);
  const offer=await q.evaluate(()=>{const r=id=>document.getElementById(id).getBoundingClientRect(),t=id=>document.getElementById(id).textContent.trim();return {big:t('openLink'),small:t('start'),order:r('openLink').bottom<=r('start').top&&r('openLink').height>r('start').height,name:getComputedStyle(document.getElementById('playerName')).visibility};});
  assert.deepEqual(offer,{big:'Play “From a friend”',small:'Start without this song',order:true,name:'hidden'});await q.touchscreen.tap(8,8);await slow.wait(200);assert.equal(await q.evaluate(()=>document.getElementById('overlay').hidden),false,'a tap beside the buttons starts something');
  await q.tap('#openLink');await plays(q,'playerPlay');assert.equal(await text(q,'playerName'),'From a friend');assert.equal(await q.evaluate(()=>location.hash),'');assert.equal(await q.evaluate(()=>getComputedStyle(document.getElementById('playerName')).visibility),'visible');
  const h=await open('sideways',{at:site+'#'+friendly}),{p}=h;await h.start('#start');assert.deepEqual([await text(p,'projectName'),await p.evaluate(()=>document.getElementById('dialog').open)],['First beat',false]);
  // A second link, while there is work. It has been saved by itself, so nothing asks and nothing is lost.
  await h.tap(...lane(1,1));await h.wait(2300);await site2(p,friendly);await press(p,'Play this song');await p.waitForFunction(()=>document.getElementById('projectName').textContent==='From a friend'&&!document.getElementById('dialog').open,null,{timeout:8000});await plays(p);
  const all=await h.saved();assert.deepEqual(all.map(r=>r.doc.name),['First beat']);assert.equal(all[0].doc.project.patterns[0].tracks[all[0].doc.project.channels[1].id][1].on,true);
 },
 async 'My songs: open one, delete one'(open){
  for(const how of ['sideways','small','turned']){
   const h=await open(how),{p}=h;await h.start();await h.tap(...lane(1,5));await h.tap('#ideaMenu');await h.say('New beat');await p.waitForFunction(()=>/^(Untitled|My beat \d)$/.test(document.getElementById('projectName').textContent));await h.wait(300);await h.tap(...lane(0,0));await h.wait(2300);
   await h.tap('#ideaMenu');await h.say('My songs');await p.waitForFunction(()=>document.querySelectorAll('#content .fileRow').length>3);await h.shot('my songs');assert.equal(await text(p,'dialogTitle'),'My songs');assert.doesNotMatch(await text(p,'content'),/drop|JSON|Project|Recover/);
   const small=await p.evaluate(()=>[...document.querySelectorAll('#dialog button')].filter(b=>b.getClientRects().length).map(b=>b.getBoundingClientRect()).filter(r=>Math.min(r.width,r.height)<39).length);assert.equal(small,0,how+': '+small+' buttons are too small');
   const row=async(name,word)=>{await p.evaluate(([name,word])=>{for(const b of document.querySelectorAll('[data-go]'))b.removeAttribute('data-go');const r=[...document.querySelectorAll('#content .fileRow')].find(r=>r.querySelector('strong').textContent===name);[...r.querySelectorAll('button')].find(b=>b.textContent===word).setAttribute('data-go','');},[name,word]);await p.locator('[data-go]').scrollIntoViewIfNeeded();await p.tap('[data-go]');await h.wait(200);};
   await row('First beat','Open');await p.waitForFunction(()=>document.getElementById('projectName').textContent==='First beat'&&!document.getElementById('dialog').open);await h.shows(1,'.....x..........');
   await h.tap('#ideaMenu');await h.say('My songs');await p.waitForFunction(()=>document.querySelectorAll('#content .fileRow').length>3);await row('My beat 1','Delete');await h.shot('delete');await p.evaluate(()=>document.querySelector('#dialogFoot button:last-child').setAttribute('data-go',''));await h.wait(100);await p.locator('#dialogFoot button').last().tap();await h.wait(400);
   assert.deepEqual((await h.saved()).map(r=>r.doc.name),['First beat']);
  }
 },
 async 'a MIDI file opens and is added'(open){
  for(const how of ['sideways','small','upright'])for(const what of ['Open as a new song','Add to this song']){
   const h=await open(how),{p}=h;if(how==='upright'){await p.tap('#start');await plays(p,'playerPlay');await p.locator('#playerMore button',{hasText:'My songs'}).tap();}else{await h.start();await h.tap('#ideaMenu');await h.say('My songs');}
   await p.waitForFunction(()=>document.getElementById('dialog').open&&[...document.querySelectorAll('#dialog button')].some(b=>b.textContent.trim()==='Open file'));const chooser=p.waitForEvent('filechooser');await press(p,'Open file');await (await chooser).setFiles({name:'Small song.mid',mimeType:'audio/midi',buffer:Buffer.from(smallSong())});
   await p.waitForFunction(()=>document.getElementById('dialogTitle').textContent==='Open a MIDI file');await h.shot('midi');
   const wrong=await p.evaluate(()=>{const d=document.getElementById('dialog').getBoundingClientRect(),out=[];if(d.left<0||d.top<0||d.right>innerWidth||d.bottom>innerHeight)out.push('the window leaves the screen');for(const n of document.querySelectorAll('.midiTrack,#content .projectChoice')){const r=n.getBoundingClientRect();if(r.height<39.5||r.left<d.left||r.right>d.right)out.push(n.textContent.slice(0,20)+' '+Math.round(r.height));}return out;});assert.deepEqual(wrong,[],how);
   await press(p,what);await p.waitForFunction(()=>!document.getElementById('dialog').open,null,{timeout:8000});await h.wait(300);const name=await text(p,'projectName');assert.equal(name,what[0]==='O'?'Small song':'First beat',how+' '+what);
   if(how!=='upright'){await h.tap('#ideaMenu');await h.say('Mix');const n=await p.evaluate(()=>document.querySelectorAll('.ideaFader').length);assert(what[0]==='O'?n>=4:n>8,how+' '+what+': '+n+' sounds');await h.say('Done');}
   const play=how==='upright'?'playerPlay':'phonePlay';if(await text(p,play)!=='Stop')await p.tap('#'+play);await p.waitForFunction(()=>/:0[234]:/.test(document.getElementById('time').textContent),null,{timeout:8000});
  }
 },
 async 'the beat goes on when Song and Drums take turns'(open){
  // A page that hardly draws says nothing about the beat. Only then it is measured again.
  const measure=async()=>{
  const h=await open('sideways'),{p,wait}=h;await h.start();
  await p.evaluate(()=>{window.beats=[];let was='';const look=()=>{const t=document.getElementById('time').textContent.slice(4);if(t!==was){was=t;beats.push([t,performance.now(),theContext.currentTime*1000]);}requestAnimationFrame(look);};look();});
  const turns=[];for(const tab of ['song','drums','song']){await wait(2300);turns.push(await p.evaluate(()=>performance.now()));await h.tap('#ideaTab-'+tab);}await wait(2300);
  // By the clock of the sound. The screen draws a step late now and then, never early, so the least late step on each side tells where the beat really is.
  const beats=await p.evaluate(()=>beats),bar=16*60000/118/4,place=t=>{const [,a,b]=t.match(/(\d+):(\d+)/);return (a-1)*4+Number(b)-1;},late=[];let steps=0;
  for(let k=0;k<beats.length;k++){if(k)steps+=(place(beats[k][0])-place(beats[k-1][0])+16)%16;const by=beats[k][2]-beats[0][2]-steps*bar/16;late.push(by-Math.round(by/bar)*bar);}
  const side=(a,b)=>{const l=late.filter((_,k)=>beats[k][1]>a&&beats[k][1]<b);assert(l.length>5,'too few steps to tell');return Math.min(...l);},edges=[0,...turns,Infinity];for(let k=1;k<edges.length-1;k++){const off=side(edges[k]+150,edges[k+1])-side(edges[k-1]+150,edges[k]);assert(Math.abs(off)<60,'turn '+k+': the beat moves by '+off+' ms');}
  };
  for(let k=1;;k++)try{return await measure();}catch(e){if(k===3||e.message!=='too few steps to tell')throw e;console.log('  late: hardly anything is drawn, so the beat is measured again');}
 },
 async 'turned by hand while it plays, and a tablet has the big screen'(open){
  const {p,wait}=await open('upright');await p.tap('#start');await plays(p,'playerPlay');const at=()=>p.evaluate(()=>theContext.currentTime),from=await at();
  for(const [width,height] of [[844,390],[390,844],[844,390]]){await p.setViewportSize({width,height});await p.waitForFunction(w=>document.documentElement.dataset.phone===(w>400?'wide':'tall')&&document.getElementById(w>400?'phonePlay':'playerPlay').textContent.trim()==='Stop',width);await wait(150);}
  await p.waitForFunction(()=>document.querySelector('.padLane i.now'));const t=Date.now();while(await at()<=from&&Date.now()-t<3000)await wait(50);if(Date.now()-t>=100)console.log('  late: the sound goes on after '+(Date.now()-t)+' ms');assert(await at()>from,'the sound stands still, '+await p.evaluate(()=>theContext.state));
  for(const size of [[1180,820],[820,1180]]){const t=await open(size,{any:true});await t.p.waitForFunction(()=>document.querySelectorAll('#rows .row').length);assert.equal(await t.p.evaluate(()=>document.getElementById('phone').hidden),true,size+': a tablet has the phone screen');await t.p.tap('#start');await t.p.waitForFunction(()=>document.getElementById('overlay').hidden,null,{timeout:20000});await t.shot('tablet '+size[0]);assert(await t.p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),size+' is too wide');}
 },
 async 'Turn it for me: the phone turns, refuses, or only says so'(open){
  for(const how of ['holds','refuses','pretends']){
   const {p}=await open('upright',{full:true});await p.tap('#start');await plays(p,'playerPlay');await p.exposeFunction('turnPhone',()=>p.setViewportSize({width:844,height:390}));
   await p.evaluate(how=>{window.calls=[];const root=document.documentElement;let now=null;Object.defineProperty(document,'fullscreenElement',{configurable:true,get:()=>now});
    root.requestFullscreen=async()=>{calls.push('full');now=root;document.dispatchEvent(new Event('fullscreenchange'));};document.exitFullscreen=async()=>{calls.push('leave');now=null;document.dispatchEvent(new Event('fullscreenchange'));};
    Object.defineProperty(screen.orientation,'lock',{configurable:true,value:async to=>{calls.push(to);if(how==='refuses')throw new DOMException('no','NotSupportedError');if(how==='holds')await window.turnPhone();}});},how);
   await p.tap('#playerTurn button');await p.waitForFunction(()=>document.documentElement.dataset.phone==='wide',null,{timeout:5000});await p.waitForFunction(()=>document.getElementById('phonePlay').textContent.trim()==='Stop');
   assert.equal(await p.evaluate(()=>calls.join()+','+document.documentElement.hasAttribute('data-turned')),'full,landscape,'+(how!=='holds'),how);
   // Every word in the menu fits its button, in full screen too.
   await p.tap('#ideaMenu');const cut=await p.evaluate(()=>[...document.querySelectorAll('#ideaSheet button')].filter(b=>{const r=document.createRange();r.selectNodeContents(b);const t=r.getBoundingClientRect(),q=b.getBoundingClientRect();return t.left<q.left+3||t.right>q.right-3||t.top<q.top+2||t.bottom>q.bottom-2;}).map(b=>b.textContent));assert.deepEqual(cut,[],how);assert(await p.evaluate(()=>[...document.querySelectorAll('#ideaSheet button')].some(b=>b.textContent==='Leave full screen')));
  }
 },
 async 'the bar with the address leaves while a finger is on a box'(open){
  const h=await open([844,330]),{p,touch,wait}=h;await h.start();
  // The first hold takes the line about holding away, and the boxes get its room. That comes first, or a slow computer mixes the two up.
  await h.hold(...lane(3,5));await h.say('Take it out');const a=await h.spot(...lane(3,5));
  // The page has to know of the finger first. On a busy computer the new size could overtake it.
  await p.evaluate(()=>addEventListener('touchstart',()=>{window.finger=true;},{once:true}));await touch('touchStart',a.x,a.y);await p.waitForFunction(()=>window.finger);await p.setViewportSize({width:844,height:390});await p.waitForFunction(()=>innerHeight===390);await wait(200);const b=await h.spot(...lane(3,5));assert(Math.abs(b.y-a.y)<.5,'the box moves from '+a.y+' to '+b.y);await touch('touchEnd');
  await p.waitForFunction(()=>document.getElementById('phone').offsetHeight===390,null,{timeout:3000});
 },
 async 'upright: a player that fits, says how to go on, and keeps its messages off the buttons'(open){
  for(const size of [[390,844],[360,740],[360,640]]){
   const h=await open(size),{p,wait}=h;await p.tap('#start');await plays(p,'playerPlay');
   const at=await p.evaluate(()=>{const all=[...document.querySelectorAll('#phonePlayer button,#playerTurn p')].map(n=>n.getBoundingClientRect()),box=document.getElementById('phonePlayer');return {fits:all.every(r=>r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight),play:document.getElementById('playerPlay').getBoundingClientRect().height>=56,scroll:box.scrollHeight-box.clientHeight<=1};});await h.shot('upright '+size[1]);assert.deepEqual(at,{fits:true,play:true,scroll:true},String(size));
   assert.equal(await text(p,'playerWords'),'Turn your phone to make beats');await p.tap('#playerLights');assert(await p.evaluate(()=>document.getElementById('playerTurn').classList.contains('lit')));await wait(1700);assert(!await p.evaluate(()=>document.getElementById('playerTurn').classList.contains('lit')));
   await p.tap('#playerTurn button');await p.waitForFunction(()=>document.documentElement.dataset.phone==='wide'&&document.querySelector('.padLane'));
  }
  const h=await open('upright',{at:site+'#'+friendly}),{p}=h;await p.tap('#openLink');await plays(p,'playerPlay');await p.waitForFunction(()=>!document.getElementById('toast').hidden);await h.wait(150);
  assert.equal(await p.evaluate(()=>{const t=document.getElementById('toast').getBoundingClientRect();return [...document.querySelectorAll('#phonePlayer button')].filter(b=>{const r=b.getBoundingClientRect();return r.width&&r.top<t.bottom&&t.top<r.bottom;}).map(b=>b.textContent.trim()).join();}),'','the message covers a button');
 },
 async 'on a computer the last song waits on the large button, for the keyboard too'(_,browser){
  const context=await browser.newContext({viewport:{width:1366,height:768}}),p=await context.newPage();
  await p.addInitScript(()=>{window.places=[];const look=()=>{const b=document.getElementById('openLink'),r=b?.getBoundingClientRect();if(r?.height&&!b.disabled&&places.at(-1)!==Math.round(r.top))places.push(Math.round(r.top));requestAnimationFrame(look);};look();});
  try{
   const seen=()=>p.evaluate(()=>['openLink','goOn','start'].filter(id=>document.getElementById(id).getClientRects().length).map(id=>document.getElementById(id).textContent.trim()).join('/')+'/'+document.activeElement.id),until=t=>p.waitForFunction(t=>document.getElementById('goOn')?.textContent===t&&document.getElementById('goOn').getClientRects().length,t,{timeout:6000}),name=t=>p.waitForFunction(t=>document.getElementById('overlay').hidden&&document.getElementById('projectName').textContent===t,t,{timeout:6000});
   await p.goto(site);await p.waitForTimeout(800);assert.equal(await seen(),'Click to start audio/start');await p.keyboard.press('Enter');await name('Night Stocker');
   await p.evaluate(()=>document.querySelector('#rows [data-i="3"]').click());await p.waitForTimeout(700);
   await p.reload();await until('Continue “Night Stocker”');await p.waitForTimeout(300);assert.equal(await seen(),'Continue “Night Stocker”/Start with the example/goOn');
   await p.keyboard.press('Space');await name('Night Stocker');await p.waitForFunction(()=>document.getElementById('play').classList.contains('on'));assert(await p.evaluate(()=>document.getElementById('saveNow').classList.contains('unsaved')),'the edit is gone');
   // The button for the link has its place before "Continue" is there. Otherwise a quick click lands beside it.
   for(const size of [[1366,768],[1920,1080],[1280,600]]){
    await p.setViewportSize({width:size[0],height:size[1]});await p.goto('about:blank');await p.goto(site+'#'+friendly);await until('Continue “Night Stocker”');await p.waitForTimeout(700);
    const {tops,inside}=await p.evaluate(()=>{const b=document.getElementById('wake').getBoundingClientRect();return {tops:window.places,inside:b.top>=0&&b.bottom<=innerHeight};});assert.equal(new Set(tops).size,1,size+': the button for the link was at '+tops);assert(inside,size+': the start screen does not fit');
   }
   await p.setViewportSize({width:1366,height:768});
   await p.goto('about:blank');await p.goto(site+'#'+friendly);await until('Continue “Night Stocker”');await p.waitForTimeout(300);assert.equal(await seen(),'Open this song/Continue “Night Stocker”/Start with the example/openLink');
   await p.goto('about:blank');await p.goto(site);await until('Continue “Night Stocker”');await p.focus('#start');await p.keyboard.press('Enter');await name('Night Stocker');assert(!await p.evaluate(()=>document.getElementById('saveNow').classList.contains('unsaved')),'the example has the edit');
   // The small beat belongs to phones. On a computer the list is what it was.
   await p.evaluate(()=>document.getElementById('openProject').click());await p.waitForFunction(()=>/Example songs/.test(document.getElementById('content').textContent));assert.deepEqual(await p.evaluate(()=>[document.getElementById('dialogTitle').textContent,...[...document.querySelectorAll('#content .fileRow strong')].map(n=>n.textContent)].filter(t=>/Project|songs|Night Shift|First beat/.test(t))),['Open Project','Night Shift']);
  }
  finally{await context.close();}
 }
};
// WebKit is what an iPhone's browser is made of. The one that Playwright has for Windows has no sound at all and no fingers
// that move, so it shows the screens, taps, saving and the window for a link, and nothing about sound.
async function iphone(browser){
 for(const [width,height] of [[390,844],[360,640],[844,390],[740,320]]){
  const h=await phone(browser,[width,height]),{p,wait,errors}=h;await h.shot('webkit '+width+' start');
  // Without sound the welcome screen stays, so it is taken away here.
  await p.evaluate(()=>{document.getElementById('overlay').hidden=true;document.getElementById('phone').inert=false;});await wait(200);const wide=()=>p.evaluate(()=>[...document.querySelectorAll('#phone button')].filter(b=>b.getClientRects().length&&!b.closest('.phoneView,#ideaWhat,#ideaLine,#ideaActs')).map(b=>b.getBoundingClientRect()).filter(r=>r.left<-1||r.top<-1||r.right>innerWidth+1||r.bottom>innerHeight+1).length);
  if(height>width){await h.shot('webkit '+width+' player');assert.equal(await wide(),0,'the player leaves the screen');await p.tap('#playerTurn button');await wait(300);}
  for(const page of ['drums','melody','song']){await p.tap('#ideaTab-'+page);await wait(200);assert.equal(await wide(),0,width+' '+page+' leaves the screen');await h.shot('webkit '+width+' '+page);}
  await p.tap('#ideaTab-drums');await wait(150);const turned=height>width,s=await p.evaluate(turned=>{const r=document.querySelectorAll('.padLane')[1].getBoundingClientRect(),x=5.5/16;return turned?{x:r.left+r.width/2,y:r.top+r.height*x}:{x:r.left+r.width*x,y:r.top+r.height/2};},turned);await p.touchscreen.tap(s.x,s.y);await wait(200);assert.equal(await h.boxes(1),'.....x..........',width+': a tap sets no box');
  const doc=await h.newest();validateDocument(doc);assert.equal(doc.name,'First beat');const said=await text(p,'toast');assert.match(said,/Safari can delete songs/,'it says '+said);
  await p.tap('#phoneShare');await p.waitForFunction(()=>{const b=document.getElementById('dialogFoot').lastElementChild;return /^(Copy link|Share)$/.test(b?.textContent)&&!b.disabled;},null,{timeout:8000});await h.shot('webkit '+width+' share');assert(await p.evaluate(()=>{const r=document.getElementById('dialog').getBoundingClientRect();return r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;}),'the window leaves the screen');
  assert.deepEqual(errors,[]);await h.context.close();
 }
 console.log('webkit: four sizes, all pages, a tap, saving by itself, the note for Safari and the window for a link passed');
}

let failed=0;
for(const name of arg('browser','chrome').split(',')){
 if(name==='webkit'){if(!existsSync(webkit.executablePath())){console.log('webkit: not installed, so nothing ran');continue;}const browser=await webkit.launch();try{await iphone(browser);}catch(e){failed++;console.log('FAILED webkit\n  '+e.message);}await browser.close();continue;}
 const browser=await chromium.launch({channel:name==='edge'?'msedge':name,args:['--mute-audio','--autoplay-policy=no-user-gesture-required']}),jobs=Object.keys(ways).flatMap(how=>Object.entries(tests).filter(([n])=>(how+' '+n).includes(only)).map(([n,run])=>[how,n,run])).concat(Object.entries(once).filter(([n])=>n.includes(only)).map(([n,run])=>['once',n,run])),count=jobs.length;let lost=0;
 await Promise.all([1,2,3].map(async()=>{for(let job;(job=jobs.shift());){
  const [how,n,run]=job,pages=[];try{if(how==='once')await run(async(size,more)=>{const h=await phone(browser,size,more);pages.push(h);return h;},browser);else await run(Object.assign(async(at,before)=>{const h=await phone(browser,how,{at,before});pages.push(h);return h;},{how}));for(const h of pages)assert.deepEqual(h.errors,[]);}
  catch(e){lost++;console.log('FAILED '+name+' · '+how+' · '+n+'\n  '+e.message.split('\n').slice(0,6).join(' ')+'\n  '+(e.stack.match(/phone\.mjs:\d+/g)??[]).join(' '));if(pages.at(-1))await pages.at(-1).shot('FAILED '+n.slice(0,30)).catch(()=>{});for(const h of pages)if(h.errors.length)console.log('  page: '+h.errors.join(' | '));}
  finally{for(const h of pages)await h.context.close();}
 }}));
 console.log(name+': '+(count-lost)+' of '+count+' passed');failed+=lost;await browser.close();
}
server.close();process.exitCode=failed?1:0;
