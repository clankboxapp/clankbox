// The phone in the shipped index.html, with real touches: its three pages sideways and on a turned page, and what stands around them.
// What stands in the song afterwards is read from the browser's storage and checked as a song file.
// node test/phone.mjs [--browser=chrome,edge,webkit] [--pictures=folder] [--only="part of a name"]
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {existsSync,mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {strict as assert} from 'node:assert';
import {validateDocument} from '../src/core/validation.js';
import {toDocument,createProject,makeChannel,makePattern,pianoNote} from '../src/core/project.js';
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
 const cdp=browser.browserType()===chromium?await context.newCDPSession(p):null,wait=ms=>p.waitForTimeout(ms),touch=(type,x,y,at)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}],...(at?{timestamp:at/1000}:{})});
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

// A made-up microphone that hears what the page plays, .15 s later, as in a room. Nobody's real one is asked.
const room=()=>{
 let ear=null;const real=AudioNode.prototype.connect;window.wants=[];
 const hear=ctx=>{if(!ear){const wire=new DelayNode(ctx,{maxDelayTime:1,delayTime:.15}),hiss=new ConstantSourceNode(ctx,{offset:1e-5});ear={ctx,wire,out:new MediaStreamAudioDestinationNode(ctx,{channelCount:1})};real.call(wire,ear.out);window.sing=notes=>{const o=new OscillatorNode(ctx,{type:'sawtooth'}),g=new GainNode(ctx,{gain:.2});notes.forEach((n,k)=>o.frequency.setValueAtTime(440*2**((n-69)/12),ctx.currentTime+k*.5));real.call(o,g);real.call(g,ear.out);o.start();o.stop(ctx.currentTime+notes.length*.5);};real.call(hiss,ear.out);hiss.start();}return ear;};
 AudioNode.prototype.connect=function(to,...more){if(to===this.context.destination&&this.context instanceof window.AudioContext)real.call(this,hear(this.context).wire);return real.call(this,to,...more);};
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async want=>{window.wants.push(want.audio);return hear(window.theContext).out.stream.clone();}}});
};
const foot=(h,word)=>h.p.tap('#dialogFoot button:text-is("'+word+'")'),title=(h,want)=>h.p.waitForFunction(t=>document.getElementById('dialog').open&&document.getElementById('dialogTitle').textContent===t,want,{timeout:8000}),sings=(h,least=2)=>h.p.waitForFunction(least=>{const [,m,s]=/● (\d+):(\d+)/.exec(document.getElementById('ideaActs').textContent)??[];return s!==undefined&&m*60+ +s>=least;},least,{timeout:15000}),sung=h=>h.p.waitForFunction(()=>document.querySelector('#ideaSheet h2')&&/Voice/.test(document.querySelector('#ideaSheet h2').textContent),null,{timeout:15000});

const tests={
 async 'Clankbox plugins · a song with a plugin from a file says on a phone that it needs the computer, and the rest plays'(open){
  const p=createProject(true),c=makeChannel('openInstrument'),kick=makeChannel('kick'),plugin={sha:'a'.repeat(64),file:'some.wclap.tar.gz',size:9,id:'some.synth',name:'Some Synth',author:'Somebody',licence:'MIT',late:0,whole:true,sound:''};
  Object.assign(c,{id:1,plugin,knobs:[[3,.5]],state:'AAAA'});kick.id=2;const q=makePattern('One',[c,kick],16);p.channels=[c,kick];p.patterns=[q];p.pattern=q.id;p.playlist.clips=[];q.notes[1]=[pianoNote(60,0,4,.8)];const doc=toDocument(p,'From the computer',[]);
  const h=await open();await h.start();await h.p.setInputFiles('#loadProjectFile',{name:'s.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))});
  await title(h,'Needs your computer');const said=await h.p.textContent('#content');assert(said.includes('Some Synth')&&said.includes('Nothing in the song is lost'),said);await h.shot('needs the computer');await foot(h,'Continue');await h.wait(300);await h.tap(...lane(0,3));
  const now=(await h.newest()).project.channels.find(x=>x.id===1);assert.deepEqual([now.plugin,now.knobs,now.state],[plugin,[[3,.5]],'AAAA'],'the phone lost something of the plugin');assert.deepEqual(h.errors,[]);
 },
 async 'Clankbox 1.6 · a voice on a phone: headphones, ten clicks, a longer song, then sing, move it, keep it, and one more take'(open){
  const h=await open(site,room),{p}=h,inside=async why=>assert(await p.evaluate(()=>[...document.querySelectorAll('#dialog[open],#ideaSheet:not([hidden]),#ideaActs button,#ideaTop button')].every(n=>{const r=n.getBoundingClientRect();return r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;})),why+' leaves the screen');
  await h.start();await h.tap('#ideaTab-song');await h.wait(300);await inside('Song');await h.shot('voice 1 song');await h.tap('#ideaVoice');await title(h,'Headphones?');await inside('the question');await h.shot('voice 2 headphones');await foot(h,'With a cable');
  await title(h,'Ten clicks first');await inside('Measure');await h.shot('voice 3 measure');await foot(h,'Measure');await p.waitForSelector('#voiceGo',{timeout:20000});await h.shot('voice 4 measured');
  const {shift}=JSON.parse(await p.evaluate(()=>localStorage.getItem('clankbox.voice')));assert(shift.cable===shift.none&&shift.bluetooth===undefined&&shift.cable<-90&&shift.cable>-260,'measured '+JSON.stringify(shift));
  await p.tap('#voiceGo');await title(h,'A short song');await inside('the short song');await h.shot('voice 5 short');await foot(h,'Repeat it');await sings(h);await inside('singing');await h.shot('voice 6 singing');assert.equal((await p.evaluate(()=>window.wants)).at(-1).echoCancellation,false);
  await h.tap('#voiceDone');await sung(h);await h.wait(300);await inside('the recording');await h.shot('voice 7 kept');assert(!await p.evaluate(()=>document.getElementById('phonePlay').dataset.playing==='true'),'the song goes on');
  let doc=await h.newest(),[clip]=doc.project.playlist.clips.filter(c=>c.type==='audio');validateDocument(doc);assert.equal(doc.project.playlist.clips.filter(c=>c.type==='pattern').length,8);assert(clip&&Math.abs(clip.start)<1e-6&&clip.length>1.8,'the clip '+JSON.stringify(clip));
  await h.say('Earlier');await h.say('Earlier');await h.say('Later');await h.say('Later');await h.say('Later');doc=await h.newest();const step=60/doc.project.tempo/4,now=doc.project.playlist.clips.find(c=>c.id===clip.id);assert(Math.abs(now.start*step-now.offset-(clip.start*step-clip.offset)-.01)<1e-6,'10 ms later: '+JSON.stringify([clip,now]));
  await h.say('Voice alone');await p.waitForFunction(()=>document.getElementById('phonePlay').dataset.playing==='true',null,{timeout:4000});await h.say('With the beat');await h.wait(300);assert(await p.evaluate(()=>[...document.querySelectorAll('#ideaSheet button.on')].map(b=>b.textContent).includes('With the beat')&&document.getElementById('phonePlay').dataset.playing==='true'),'the beat came and all stopped');await h.say('Later');await h.say('Earlier');await h.wait(200);assert(await p.evaluate(()=>document.getElementById('phonePlay').dataset.playing==='true'),'moving it stopped it');await h.say('Keep');await h.wait(200);assert(!await p.evaluate(()=>document.getElementById('phonePlay').dataset.playing==='true'),'it goes round without its window');await h.shot('voice 9 in the song');assert(!await p.evaluate(()=>[...document.querySelectorAll('#phoneNotice>*')].some(n=>n.getClientRects().length)),'a notice stands there');await h.tap('#ideaTakes');await h.say('Again');/* It ends by itself where the first one does, soon after 2 s. */await sings(h,1);await h.tap('#voiceDone');await sung(h);await h.wait(300);await inside('two takes');await h.shot('voice 8 takes');
  doc=await h.newest();[clip]=doc.project.playlist.clips.filter(c=>c.type==='audio');validateDocument(doc);assert.equal(clip.takes.length,2);assert.equal(clip.sampleId,clip.takes[1]);await h.say('1');doc=await h.newest();assert.equal(doc.project.playlist.clips.find(c=>c.type==='audio').sampleId,clip.takes[0]);
  await h.say('Keep');await p.tap('#phoneShare');await p.waitForFunction(()=>document.getElementById('dialog').open,null,{timeout:5000});await h.wait(700);await inside('Share');await h.shot('voice 10 share');await p.evaluate(()=>document.getElementById('dialog').close());await h.wait(200);await h.tap('#ideaTakes');
  await h.say('Take it out');doc=await h.newest();assert(!doc.project.playlist.clips.some(c=>c.type==='audio'),'it is still there');await p.tap('#ideaTop [data-history=Undo]');doc=await h.newest();assert(doc.project.playlist.clips.some(c=>c.type==='audio'),'Undo');
 },
 async 'Clankbox 1.7 · what there is to say about a recording stands in its window, and nothing lies over the buttons'(open){
  const h=await open(site,room),{p}=h;await p.evaluate(()=>localStorage.setItem('clankbox.voice','{"headphones":"cable","shift":{"cable":0}}'));await h.start();await h.tap('#ideaTab-song');await h.wait(300);
  await p.evaluate(()=>{const get=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async want=>{await get(want);const c=new AudioContext();return c.createMediaStreamDestination().stream;};});
  await h.tap('#ideaVoice');await title(h,'A short song');await foot(h,'Repeat it');await sings(h);await h.tap('#voiceDone');await sung(h);await h.wait(300);await h.shot('voice 12 silent');
  assert.match(await p.evaluate(()=>document.querySelector('#ideaSheet .voiceRemark')?.textContent??'nothing'),/It is silent/);
  const covered=await p.evaluate(()=>[...document.querySelectorAll('#ideaSheet button')].filter(b=>{const r=b.getBoundingClientRect(),over=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !b.contains(over);}).map(b=>b.textContent));assert.deepEqual(covered,[],'covered');
  assert(await p.evaluate(()=>{const t=document.getElementById('toast');return t.hidden||![...document.querySelectorAll('#ideaSheet button')].some(b=>{const r=b.getBoundingClientRect(),q=t.getBoundingClientRect();return r.left<q.right&&q.left<r.right&&r.top<q.bottom&&q.top<r.bottom;});}),'the message lies over a button');
 },
 async 'Clankbox 1.6 · a voice on a phone is tuned, and what was sung stays as a take'(open){
  const h=await open(site,room),{p}=h;await h.start();await p.evaluate(()=>{localStorage.setItem('clankbox.voice','{"headphones":"cable","shift":{"cable":0}}');});await h.tap('#ideaTab-song');await h.wait(300);await h.tap('#ideaVoice');await title(h,'A short song');await foot(h,'Repeat it');await sings(h,0);await p.evaluate(()=>window.sing([57.3,59.7,62.3,63.7,62.3,60.4]));await h.wait(3300);await h.tap('#voiceDone');await sung(h);
  await h.say('Tune');await title(h,'Tune voice');await p.waitForSelector('#dialogFoot button:text-is("Keep"):not(:disabled)',{timeout:20000});await h.wait(200);await h.shot('voice 11 tune');assert(await p.evaluate(()=>{const r=document.getElementById('dialog').getBoundingClientRect();return r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;}),'it leaves the screen');assert(await p.evaluate(()=>{const a=document.querySelector('.tunePicture').getBoundingClientRect(),b=document.getElementById('content').getBoundingClientRect();return a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1;}),'the picture is cut off');
  await p.tap('#content button:text-is("Hard")');await h.wait(200);await h.shot('voice 11 hard');await foot(h,'With the beat');await p.waitForSelector('#dialogFoot button.on:text-is("With the beat")',{timeout:20000});await p.tap('#content button:text-is("Robot")');await h.wait(1500);await h.shot('voice 11 robot');assert(await p.evaluate(()=>[...document.querySelectorAll('#dialogFoot button.on')].map(b=>b.textContent).join()==='With the beat'),'Robot stopped it');await foot(h,'Keep');await p.waitForFunction(()=>!document.getElementById('dialog').open&&!document.getElementById('ideaSheet').hidden,null,{timeout:20000});await h.shot('voice 12 tuned');
  const doc=await h.newest(),[clip]=doc.project.playlist.clips.filter(c=>c.type==='audio');validateDocument(doc);assert.equal(clip.takes?.length,2);assert.equal(clip.sampleId,clip.takes[1]);assert.match(clip.name,/^Voice 1 · Tuned$/);
 },
 async 'Clankbox 1.6 · a voice with Bluetooth asks for no clicks, without headphones the song is taken out, and leaving the page or the turn keeps it'(open){
  const h=await open(site,room),{p}=h,voices=async()=>{const doc=await h.newest();validateDocument(doc);return doc.project.playlist.clips.filter(c=>c.type==='audio').length;};await h.start();await h.tap('#ideaTab-song');await h.wait(300);
  await h.tap('#ideaVoice');await title(h,'Headphones?');await foot(h,'Bluetooth');await title(h,'A short song');await foot(h,'Repeat it');await sings(h);await h.tap('#ideaTab-drums');await h.wait(1200);assert.match(await text(p,'toast'),/Voice 1 is in your song/);assert(await p.evaluate(()=>document.getElementById('ideaSheet').hidden),'a window on Drums');await h.tap('#ideaTab-song');await h.wait(300);assert.equal(await voices(),1,'another page');
  await h.tap('#ideaTakes');await h.say('Earlier');assert.equal(JSON.parse(await p.evaluate(()=>localStorage.getItem('clankbox.voice'))).shift.bluetooth,-10,'Bluetooth learns');await h.say('Keep');
  await p.evaluate(()=>localStorage.setItem('clankbox.voice','{"headphones":"none","shift":{"none":-75}}'));await p.reload();await p.waitForFunction(()=>!document.getElementById('goOn').hidden||!document.getElementById('start').hidden);await h.wait(500);await h.start(await p.evaluate(()=>document.getElementById('goOn').getClientRects().length?'#goOn':'#start'));
  await h.tap('#ideaTab-song');await h.wait(300);await h.tap('#ideaVoice');await sings(h);assert.equal((await p.evaluate(()=>window.wants)).at(-1).echoCancellation,true);
  await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;});const left=Date.now();await sung(h);assert(Date.now()-left<3000,'another app did not end it');assert.equal(await voices(),2,'another app');
  if(!h.turned){
   const [width,height]=ways[h.how];await h.say('Keep');await h.tap('#ideaVoice');await sings(h);await p.setViewportSize({width:height,height:width});await h.wait(1500);assert(await p.evaluate(()=>document.getElementById('micPanel').hidden),'it goes on under the player');await p.setViewportSize({width,height});await h.wait(400);assert.equal(await voices(),3,'turned upright');
  }
 },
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
 async 'Clankbox 1.4 · the arpeggiator on a phone: on, another order, off, and back as it was'(open){
  const h=await open();await h.start();await h.tap('#ideaTab-melody');await h.wait(300);await h.tap('#ideaSound');await h.wait(200);const arp=async()=>{const doc=await h.newest();validateDocument(doc);return [doc.project.channels.map(c=>c.app.arp).filter(Boolean),doc.needs.length];};
  await h.shot('sound of a melody');await h.say('Up');let [[a],needs]=await arp();assert.equal(a.on&&a.mode,'Up');assert.equal(needs,1);
  await h.say('Random');[[a]]=await arp();assert.equal(a.mode,'Random');await h.say('Held notes');[[a],needs]=await arp();assert.equal(a.on,false);assert.equal(needs,0);
  await h.say('Chord');await h.say('As it was');assert.deepEqual(await arp(),[[],0]);await h.say('Done');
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
  // The page draws with the next picture, which a busy computer may bring late. As in `shows`: it says how late, and after two seconds it is a failure.
  const row=async want=>{const t=Date.now();let now;while((now=await blocks())!==want&&Date.now()-t<2000)await h.wait(20);if(Date.now()-t>=100)console.log('  late: '+h.how+' · the song '+want+' after '+(Date.now()-t+120)+' ms');assert.equal(now,want);};
  await h.tap('#ideaNew');await h.shot('a new part');await h.say('Copy Part A into this song');assert.equal(await p.evaluate(()=>document.querySelector('#ideaWhat .on').textContent),'Part B');await h.tap(...lane(1,6));
  await h.tap('#ideaTab-song');await h.wait(300);await row('AB');assert.equal(await p.evaluate(()=>document.getElementById('ideaWhat').textContent),'Your song, from left to right');await h.tap('#ideaAdd');await h.shot('what comes next');await h.say('Part A again');await row('ABA');
  await h.tap(['.ideaBlock',1]);await h.shot('song');
  // The window of a phone changes its size by itself now and then. A finger that is down then still presses what it began on.
  const s=await h.spot('#ideaActs button:nth-child(1)');await p.evaluate(()=>{window.firstAct=document.querySelector('#ideaActs button');});await p.evaluate(()=>window.dispatchEvent(new Event('resize')));await p.evaluate(()=>{const n=document.getElementById('projectName');n.textContent=n.textContent+'';});await h.wait(150);assert(s&&await p.evaluate(()=>window.firstAct.isConnected),'the buttons were made anew');
  await h.say('Again');await row('ABBA');await h.say('Later →');await row('ABAB');await h.say('Remove');await row('ABA');
  await p.click('#ideaTop [data-history=Undo]');await h.wait(200);await row('ABAB');await h.tap(['.ideaBlock',3]);await h.say('Change only this one');assert.equal(await p.evaluate(()=>document.querySelector('#ideaWhat .on').textContent),'Part C');
  await h.tap('#ideaTab-song');await h.wait(250);await row('ABAC');const doc=await h.newest();validateDocument(doc);assert.deepEqual(doc.project.playlist.clips.map(c=>c.start).sort((a,b)=>a-b),[0,16,32,48]);
  // The song goes on where the part stands, and Song plays all of it.
  assert(await p.evaluate(()=>document.getElementById('phonePlay').textContent.trim()==='Stop'),'it stopped');await p.waitForFunction(()=>/^00[34]:/.test(document.getElementById('time').textContent),null,{timeout:20000});await p.waitForFunction(()=>document.querySelectorAll('.ideaBlock')[2]?.classList.contains('now')||document.querySelectorAll('.ideaBlock')[3]?.classList.contains('now'),null,{timeout:9000});
 },
 async 'Show me how: every step done by hand'(open){
  const h=await open();await h.start();const {p}=h,step=n=>p.waitForFunction(n=>document.querySelector('#ideaTip span')?.textContent===n+' of 8',n,{timeout:6000}).then(()=>h.shot('show me '+n));
  await h.tap('#phonePlay');await h.say('Show me how');await h.shot('show me how');await h.say('Everything, step by step');await step(1);await h.tap('#phonePlay');await step(2);await h.tap(...lane(1,3));await step(3);await h.hold(...lane(3,6));await h.say('Done');await step(4);await h.tap(['.padName',0]);
  await h.move(await h.spot('#ideaField',.4,.5),await h.spot('#ideaField',.8,.4));await h.say('Done');await step(5);await h.tap('#ideaTab-melody');await step(6);const rows=await toneRows(p);
  const free=await p.evaluate(([rows,turned])=>{const t=document.getElementById('ideaTip').getBoundingClientRect();return rows.filter(k=>{const r=document.querySelectorAll('.toneLane')[k].getBoundingClientRect();return turned?r.left>=t.right:r.bottom<=t.top;}).length;},[rows,h.turned]);assert(free>=3,'the tip leaves '+free+' rows free');await h.tap(['.toneLane',rows[2]],.4);await step(7);await h.tap('#ideaTab-song');await step(8);await h.tap('#ideaAdd');await h.say('Part A again');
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
 async 'Tap it in: a loose rhythm comes into the boxes, tidied up'(open){
  const h=await open();await h.start();const {p}=h,strip=()=>p.evaluate(()=>[...document.querySelectorAll('#ideaTapBoxes i')].map(n=>n.classList.contains('on')?'x':'.').join('')),named=()=>p.evaluate(()=>document.querySelector('#ideaPad b').textContent);
  const landed=()=>p.waitForFunction(()=>!document.querySelector('#ideaTapBoxes b')&&[...document.querySelectorAll('#ideaSheet.tap .ideaPick:last-child button')].every(b=>!b.disabled),null,{timeout:6000});
  // Taps at the given moments, in ms from `zero`, with two thumbs that take turns.
  const drum=async(zero,moments)=>{const s=await h.spot('#ideaPad'),r=await h.spot('#ideaPad',.3);let k=0;for(const m of moments){const q=k++%2?r:s;await h.wait(Math.max(0,zero+m-Date.now()));await h.touch('touchStart',q.x,q.y,zero+m);await h.wait(40);await h.touch('touchEnd');}};
  const step=60000/118/4,round=()=>p.evaluate(()=>new Promise(ok=>{let was=null;const look=()=>{const now=[...document.querySelectorAll('#ideaTapBoxes i')].findIndex(n=>n.classList.contains('now'));if(now===0&&was>0)ok(Date.now());else{was=now;requestAnimationFrame(look);}};look();}));
  await h.tap('#ideaTap');assert.equal(await named(),'Snare','the first sound that has nothing yet');await h.shot('tap it in');const count=()=>p.evaluate(()=>Number(document.getElementById('historyCount').textContent)),steps=await count();
  // Along with the beat, each tap up to 25 ms off, and all of them late.
  const loose=[20,-15,25,-20,10];await drum(await round(),[3,6,10,13,14].map((b,i)=>b*step+45+loose[i]));await h.shot('taps wait');await landed();assert.equal(await strip(),'...x..x...x..xx.','along with the beat');await h.shot('taps landed');assert.equal(await count(),steps+1,'one Undo for all of it');await h.newest();
  await h.say('Later →');assert.equal(await strip(),'....x..x...x..xx');await h.say('← Earlier');await h.say('Looser');assert.equal(await strip(),'...x..x...x..xx.','looser stands in the same boxes');let doc=await h.newest();for(let k=0;k<20&&!doc.project.patterns[0].notes[doc.project.channels[1].id].length;k++){await h.wait(200);doc=(await h.saved())[0].doc;}validateDocument(doc);const snare=doc.project.channels[1].id,of=d=>[d.project.patterns[0].tracks[snare].filter(s=>s.on).length,d.project.patterns[0].notes[snare].filter(n=>n.start%1).length];assert(of(doc)[1]>0,'nothing is loose');
  await h.say('Straighter');assert(!/x/.test([...await strip()].filter((c,i)=>i%2).join('')),'straighter '+await strip());await h.say('Tidy');assert.equal(await strip(),'...x..x...x..xx.');assert.equal(await count(),steps+1,'still one Undo');
  await h.say('Start over');assert.equal(await strip(),'.'.repeat(16));assert.equal(await count(),steps);
  // Over a row that is full: the old hits go, and Undo brings them back.
  await h.say('Kick');assert.equal(await strip(),'x...x...x...x...');await drum(await round(),[0,6,8].map(b=>b*step+30));await landed();assert.equal(await strip(),'x.....x.x.......');await h.say('Done');await h.shows(0,'x.....x.x.......');await p.click('#ideaTop [data-history=Undo]');await h.wait(200);await h.shows(0,'x...x...x...x...');
  // Closed in the middle of a rhythm.
  await h.tap('#ideaTap');await drum(await round(),[4*step+30,12*step+30]);await h.say('Done');await h.shows(1,'....x.......x...');doc=await h.newest();assert.deepEqual(of(doc),[2,0]);assert.equal(doc.project.patterns[0].tracks[snare][4].velocity,.85);
 },
 async '1.3: Tap it in through Bluetooth: a tap right after the first ones have landed keeps its box'(open){
  // The sound comes 0.35 s late, and so do the taps of somebody who plays along with it.
  const late=.35,h=await open(undefined,()=>{const own=AudioContext.prototype.getOutputTimestamp;AudioContext.prototype.getOutputTimestamp=function(){const t=own.call(this);return {contextTime:Math.max(0,t.contextTime-.35),performanceTime:t.performanceTime};};});await h.start();const {p}=h,step=60000/118/4;
  await h.tap('#ideaTap');const s=await h.spot('#ideaPad'),zero=await p.evaluate(()=>new Promise(ok=>{let was=null;const look=()=>{const now=[...document.querySelectorAll('#ideaTapBoxes i')].findIndex(n=>n.classList.contains('now'));if(now===0&&was>0)ok(Date.now());else{was=now;requestAnimationFrame(look);}};look();}));
  for(const box of [4,13]){const at=zero+box*step+late*1000+20;await h.wait(Math.max(0,at-Date.now()));await h.touch('touchStart',s.x,s.y,at);await h.wait(40);await h.touch('touchEnd');}
  await h.say('Done');await h.shows(1,'....x........x..');
 },
 async 'Tap it in without a beat: the rhythm counts, and then it plays'(open){
  const h=await open();await h.start();const {p}=h,playing=()=>p.evaluate(()=>document.getElementById('phonePlay').textContent.trim()==='Stop');await h.tap('#ideaMenu');await h.say('New beat');await p.waitForFunction(()=>!document.querySelector('.padLane i.on'),null,{timeout:5000});await h.wait(400);assert(!await playing());
  for(const slow of [1,1.2]){
   await h.tap('#ideaTap');const s=await h.spot('#ideaPad'),zero=Date.now()+100,loose=[0,18,-15,12];for(const [i,b] of [0,4,8,12].entries()){const at=zero+b*127*slow+loose[i];await h.wait(Math.max(0,at-Date.now()));await h.touch('touchStart',s.x,s.y,at);await h.wait(40);await h.touch('touchEnd');}
   await p.waitForFunction(()=>document.getElementById('phonePlay').textContent.trim()==='Stop',null,{timeout:6000});await h.say('Done');await h.shows(slow===1?0:1,'x...x...x...x...','at a speed of '+slow);await h.tap('#phonePlay');assert(!await playing());
  }
 },
 async '1.3: a song is there once, also when its first recovery copy comes in the middle of its first save'(open){
  const h=await open();const {p}=h,fresh=()=>p.waitForFunction(()=>document.getElementById('projectName').textContent==='Untitled',null,{timeout:5000});
  // The song saves itself within 0.1 s after the first change. The first recovery copy is then written right behind it.
  await p.evaluate(()=>{const put=IDBObjectStore.prototype.put,later=window.setTimeout.bind(window),held=[];window.crossed=0;window.setTimeout=(f,ms,...a)=>ms===100&&!window.crossed?held.push(f):later(f,ms,...a);IDBObjectStore.prototype.put=function(...a){const out=put.apply(this,a);if(this.name==='projects'&&!window.crossed++)queueMicrotask(()=>{const t=Date.now();while(Date.now()-t<5);held.forEach(f=>f());});return out;};});
  await h.start();await h.tap(...lane(1,5));await h.wait(2300);assert.equal(await p.evaluate(()=>window.crossed),1,'one save');
  await h.tap('#ideaMenu');await h.say('New beat');await fresh();await h.wait(300);
  await p.reload();await p.waitForFunction(()=>document.getElementById('goOn')&&!document.getElementById('goOn').hidden,null,{timeout:20000});await h.start('#goOn');await h.shows(1,'.....x..........');
  await h.tap('#ideaMenu');await h.say('New beat');await fresh();await h.wait(300);assert.deepEqual((await h.saved()).map(r=>r.doc.name),['First beat']);
 },
 async '1.3: a change in the middle of the first save is not lost'(open){
  const h=await open();const {p}=h,last=()=>p.evaluate(async()=>{for(const {name} of await indexedDB.databases()){const db=await new Promise(ok=>{const r=indexedDB.open(name);r.onsuccess=()=>ok(r.result);});if(!db.objectStoreNames.contains('sessions')){db.close();continue;}const r=await new Promise(ok=>{const q=db.transaction('sessions').objectStore('sessions').get('last');q.onsuccess=()=>ok(q.result);});db.close();if(r)return r;}});
  // The first save takes 0.6 s, and the recovery copies of that time come behind it.
  await p.evaluate(()=>{const put=IDBObjectStore.prototype.put,later=window.setTimeout.bind(window),held=[];window.saves=0;window.setTimeout=(f,ms,...a)=>ms===100&&!window.over?held.push(f):later(f,ms,...a);IDBObjectStore.prototype.put=function(...a){const out=put.apply(this,a);if(this.name==='projects'&&!window.saves++){const store=this,t=performance.now(),stay=()=>{if(performance.now()-t<600)store.get('none').onsuccess=stay;else{window.over=true;held.forEach(f=>f());}};window.busy=true;stay();}return out;};});
  await h.start();await h.tap(...lane(1,5));await p.waitForFunction(()=>window.busy,null,{timeout:4000,polling:20});await h.tap(...lane(2,9));
  // Right after the save the copy knows its song and holds both changes. Then the second save is through as well.
  await p.waitForFunction(()=>window.over,null,{timeout:4000,polling:10});await h.wait(150);const r=await last(),on=r.doc.project.channels.slice(1,3).map((c,k)=>r.doc.project.patterns[0].tracks[c.id][[5,9][k]].on),[song]=await h.saved();
  assert.deepEqual(on,[true,true],'the copy lost a change');assert.equal(r.key,song.key,'the copy does not know its song');
  await h.wait(2300);const all=await h.saved();assert.equal(all.length,1);assert(all[0].doc.project.patterns[0].tracks[all[0].doc.project.channels[2].id][9].on);
 },
 async 'a new beat that nobody touches is kept nowhere'(open){
  const h=await open();await h.start();const {p}=h,name=()=>p.evaluate(()=>document.getElementById('projectName').textContent);await h.tap(...lane(1,5));await h.wait(2000);
  for(let k=0;k<2;k++){await h.tap('#ideaMenu');await h.say('New beat');await p.waitForFunction(()=>document.getElementById('projectName').textContent==='Untitled'&&!document.querySelector('.padLane i.on'),null,{timeout:5000});await h.wait(2500);}
  assert.deepEqual((await h.saved()).map(r=>r.doc.name),['First beat']);assert.equal(await name(),'Untitled');
  await p.reload();await p.waitForFunction(()=>document.getElementById('goOn')&&!document.getElementById('goOn').hidden,null,{timeout:20000});await h.start('#goOn');assert.equal(await name(),'First beat','it goes on with the last real song');await h.shows(1,'.....x..........');
  // From the first change on it is a song like every other.
  await h.tap('#ideaMenu');await h.say('New beat');await p.waitForFunction(()=>document.getElementById('projectName').textContent==='Untitled',null,{timeout:5000});await h.wait(300);await h.tap(...lane(2,3));await h.wait(2300);assert.deepEqual((await h.saved(2)).map(r=>r.doc.name).sort(),['First beat','My beat 1']);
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
 async 'Clankbox 1.6 · a quick tap whose end is heard late is still a tap, on a full box, an empty one and a note'(open){
  const h=await open();await h.start();const {p}=h,closed=()=>p.evaluate(()=>document.getElementById('ideaSheet').hidden),steps=()=>p.evaluate(()=>Number(document.getElementById('historyCount').textContent)),late=async(...where)=>{const s=await h.spot(...where),t=Date.now();await h.touch('touchStart',s.x,s.y,t);await h.wait(700);await h.cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[],timestamp:(t+90)/1000});await h.wait(400);assert(await closed(),'a window is open');};
  for(const want of ['x','.','x']){const n=await steps();await late(...lane(1,6));assert.equal((await h.boxes(1))[6],want);assert.equal(await steps(),n+1,'one step for Undo');}
  await h.tap('#ideaTab-melody');await h.wait(300);const row=(await toneRows(p))[2],notes=()=>p.evaluate(k=>document.querySelectorAll('.toneLane')[k].children.length,row);for(const want of [1,0,1]){await late(['.toneLane',row],.3);assert.equal(await notes(),want,'notes');}
  await h.hold(['.toneLane',row],.3);assert(!await closed(),'a finger that stays opens the window');
 },
 // From here to the next remark: what a first-time tester found in 1.2, on a real list of 14 steps.
 async '1.2.1: a second tap on Again hits nothing else, and the buttons stay where they are'(open){
  const h=await open();await h.start();const {p}=h,acts=()=>p.evaluate(()=>[...document.querySelectorAll('#ideaActs button')].map(b=>{const r=b.getBoundingClientRect();return [b.textContent,Math.round(r.x),Math.round(r.y)].join();}).join('|')),count=()=>p.evaluate(()=>document.querySelectorAll('.ideaBlock').length);
  await h.tap('#ideaTab-song');await h.wait(300);await h.tap(['.ideaBlock',0]);await h.wait(150);const at=await h.spot(['#ideaActs button',await p.evaluate(()=>[...document.querySelectorAll('#ideaActs button')].findIndex(b=>b.textContent==='Again'))]),before=await acts();
  await p.touchscreen.tap(at.x,at.y);await h.wait(60);await p.touchscreen.tap(at.x,at.y);await h.wait(700);assert.equal(await p.evaluate(()=>document.getElementById('idea-song').hidden),false,'the second tap left the page');assert.equal(await count(),2,'a double tap is one tap');assert.equal(await acts(),before,'the buttons moved');
  for(let k=0;k<2;k++){await p.touchscreen.tap(at.x,at.y);await h.wait(650);}assert.equal(await count(),4,'four times as long, always on the same place');assert.equal(await acts(),before);await h.shot('song buttons');
  // Opening a part with a double tap puts nothing into it.
  const marks=()=>p.evaluate(()=>document.getElementById('historyCount').textContent),was=await marks();const b=await h.spot('#ideaActs button');await p.touchscreen.tap(b.x,b.y);await h.wait(60);await p.touchscreen.tap(b.x,b.y);await h.wait(600);assert.equal(await p.evaluate(()=>document.getElementById('idea-drums').hidden),false);assert.equal(await marks(),was,'the second tap set a box');
 },
 async '1.2.1: Drums and Melody open the part that was worked on, whatever the song plays'(open){
  const h=await open();await h.start();const {p}=h,part=()=>p.evaluate(()=>(document.querySelector('#ideaWhat .ideaPart.on')??document.getElementById('ideaParts')).textContent),plays=letter=>p.waitForFunction(letter=>document.querySelector('.ideaBlock.now b')?.textContent===letter,letter,{timeout:15000,polling:30});
  await h.tap('#ideaNew');await p.evaluate(()=>[...document.querySelectorAll('#ideaSheet button')].find(b=>/^Copy Part A/.test(b.textContent)).click());await h.wait(200);await h.tap(...lane(1,6));assert.equal(await part(),'Part B');
  if(!await p.evaluate(()=>document.getElementById('phonePlay').textContent.trim()==='Stop'))await h.tap('#phonePlay');
  for(const page of ['drums','melody']){await h.tap('#ideaTab-song');await plays('A');await h.wait(150);await h.tap('#ideaTab-'+page);await h.wait(200);assert.equal(await p.evaluate(()=>document.querySelector(document.getElementById('idea-drums').hidden?'#ideaParts':'#ideaWhat .on').textContent),'Part B',page+' shows another part');}
 },
 async '1.2.1: the bar that plays has a light, and a bar that was changed comes next'(open){
  const long=structuredClone(night),h=await open(site+'#'+(await makeLink(long)).split('#')[1]);await h.start('#openLink');const {p}=h,bars=()=>p.evaluate(()=>[...document.querySelectorAll('#ideaBars button')].map(b=>b.classList.contains('now')?'n':'.').join(''));
  const n=(await bars()).length;assert(n>=3,'bars '+n);const bar=k=>p.waitForFunction(k=>document.querySelectorAll('#ideaBars button')[k].classList.contains('now'),k,{timeout:20000,polling:'raf'});
  await h.tap(['#ideaBars button',0]);await bar(1);const seen=await p.evaluate(()=>{const s=getComputedStyle(document.querySelector('#ideaBars button.now'),':before');return [s.content!=='none',parseFloat(s.width)];});assert(seen[0]&&seen[1]>=7,'no light '+seen);await h.shot('bar light');
  await h.tap(...lane(0,1));
  // The boxes of the light, one after the other: no box is left out and none comes twice when it goes to the changed bar.
  const run=await p.evaluate(()=>new Promise(ok=>{const list=[];let was='';const t=performance.now(),look=()=>{const b=[...document.querySelectorAll('#ideaBars button')].findIndex(b=>b.classList.contains('now'));if(String(b)!==was){was=String(b);list.push([b,performance.now()]);}if(list.length>=3||performance.now()-t>9000)ok(list);else requestAnimationFrame(look);};look();}));
  assert.deepEqual(run.map(r=>r[0]),[1,0,1],'it goes '+run.map(r=>r[0]+1).join(' → '));const long1=run[2][1]-run[1][1],want=60000/144*4;assert(Math.abs(long1-want)<120,'the changed bar lasts '+long1.toFixed(0)+' ms instead of '+want.toFixed(0));
 },
 async '1.2.1: a tap beside a window only closes it, and every window has Done'(open){
  const h=await open();await h.start();const {p}=h,closed=()=>p.evaluate(()=>document.getElementById('ideaSheet').hidden),marks=()=>p.evaluate(()=>document.getElementById('historyCount').textContent+[...document.querySelectorAll('.padLane i')].map(n=>n.classList.contains('on')?'x':'.').join('')),done=()=>p.evaluate(()=>{const b=[...document.querySelectorAll('#ideaSheet button')].find(b=>b.textContent==='Done');if(!b)return false;const r=b.getBoundingClientRect(),q=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return b===q||b.contains(q);});
  const hold=()=>h.hold(...lane(0,0)),ways=[['a hit',hold,()=>h.spot(...lane(1,3))],['the menu',()=>h.tap('#ideaMenu'),()=>h.spot(...lane(1,14))],['a new part',()=>h.tap('#ideaNew'),()=>h.spot(...lane(3,15))],['a hit, on Undo',hold,()=>h.spot('#ideaTop [data-history=Undo]')]];
  await h.tap(...lane(4,0));const was=await marks();
  for(const [name,open_,beside] of ways){await open_();assert(!await closed(),name+' did not open');assert(await done(),name+' has no Done that can be seen');const s=await beside();assert(await p.evaluate(({x,y})=>!document.elementFromPoint(x,y).closest('#ideaSheet'),s),name+': the place is not beside it');await p.touchscreen.tap(s.x,s.y);await h.wait(250);assert(await closed(),name+' stays open');assert.equal(await marks(),was,name+': the tap beside it changed the beat');}
  await hold();await h.say('Done');assert(await closed());assert.equal(await marks(),was);await h.tap(...lane(1,13));assert.notEqual(await marks(),was,'the next tap works again');
  await h.tap('#ideaTab-melody');await h.tap('#ideaParts');assert(await done(),'Which part? has no Done');await h.say('Done');await h.hold(['.toneLane',(await toneRows(p))[2]],.3);assert(await done(),'a note has no Done');await h.say('Done');await h.tap('#ideaTab-song');await h.tap('#ideaAdd');assert(await done(),'What comes next? has no Done');
 },
 async '1.2.1: two fingers, one lands early: nothing is set'(open){
  const h=await open();await h.start();const {p,cdp}=h,state=()=>p.evaluate(()=>document.getElementById('historyCount').textContent+[...document.querySelectorAll('.padLane i')].map(n=>n.classList.contains('on')?'x':'.').join('')),was=await state(),send=(type,list)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:list.map(([id,s])=>({id,x:s.x,y:s.y}))});
  const a=await h.spot(...lane(1,6)),b=await h.spot(...lane(1,9)),go=(s,q,part)=>({x:s.x+(q.x-s.x)*part,y:s.y+(q.y-s.y)*part}),far=await h.spot(...lane(1,1)),wide=await h.spot(...lane(1,14));
  // The first rests, the first already swipes, the first has rested so long that a window opened.
  for(const [name,early] of [['it rests',async()=>{await h.wait(200);return a;}],['it swipes',async()=>{for(let k=1;k<=4;k++){await send('touchMove',[[1,go(a,far,k/8)]]);await h.wait(16);}return go(a,far,.5);}],['it has rested long',async()=>{await h.wait(600);return a;}]]){
   await send('touchStart',[[1,a]]);const at=await early();await send('touchStart',[[1,at],[2,b]]);for(let k=1;k<=6;k++){await send('touchMove',[[1,go(at,far,k/6)],[2,go(b,wide,k/6)]]);await h.wait(16);}
   await send('touchEnd',[[2,wide]]);await h.wait(30);await send('touchEnd',[]);await h.wait(300);
   // Two fingers that spread look closer. That is only another view, so the whole bar has to be as it was.
   if(await h.p.evaluate(()=>document.getElementById('ideaCloser').getAttribute('aria-pressed')==='true')){await h.tap('#ideaCloser');await h.wait(200);}
   assert.equal(await state(),was,name+': two fingers changed the beat');assert(await p.evaluate(()=>document.getElementById('ideaSheet').hidden),name+': a window stays');
  }
  // Two thumbs that take turns still count, also when one is down a little longer.
  const c=await h.spot(...lane(1,2)),d=await h.spot(...lane(4,8));await send('touchStart',[[1,c]]);await h.wait(110);await send('touchStart',[[1,c],[2,d]]);await h.wait(40);await send('touchEnd',[[2,d]]);await h.wait(60);await send('touchEnd',[]);await h.wait(200);assert.equal((await h.boxes(1))[2]+(await h.boxes(4))[8],'xx','two thumbs');
  await h.tap(...lane(1,5));assert.equal((await h.boxes(1))[5],'x','one finger works as before');
 },
 async '1.2.1: a new name is there although one leaves at once'(open){
  const h=await open();await h.start();const {p}=h;await h.tap(...lane(1,5));await h.newest();
  for(const [name,pause] of [['Kitchen Beat',0],['Second Name',150]]){
   await h.tap('#ideaMenu');await h.say('Rename');await p.fill('#dialog input',name);await p.tap('#dialogFoot button');await h.wait(pause);await p.reload();await p.waitForFunction(()=>document.getElementById('goOn')&&!document.getElementById('goOn').hidden,null,{timeout:20000});assert.match(await text(p,'goOn'),new RegExp(name),'after '+pause+' ms');await h.start('#goOn');assert.equal(await text(p,'projectName'),name);
  }
  assert.deepEqual((await h.saved()).map(r=>r.doc.name).length,1,'one song, not two');
 },
 async '1.2.1: a new beat of my own from the plus, and the song from the link stays in My songs'(open){
  const h=await open(site+'#'+(await makeLink(night)).split('#')[1]);await h.start('#openLink');const {p}=h;await h.tap('#ideaNew');await h.shot('a new beat or part');assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('#ideaSheet button')].map(b=>b.textContent).filter(t=>t!=='Done')),['A new beat of my own','Copy '+await p.evaluate(()=>document.querySelector('#ideaWhat .on').textContent)+' into this song','An empty part in this song']);
  await h.say('A new beat of my own');await p.waitForFunction(()=>document.getElementById('projectName').textContent==='Untitled'&&!document.querySelector('.padLane i.on'),null,{timeout:6000});assert.deepEqual((await h.saved()).map(r=>r.doc.name),['Night Stocker']);await h.tap(...lane(0,0));await h.wait(2300);assert.deepEqual((await h.saved(2)).map(r=>r.doc.name).sort(),['My beat 1','Night Stocker']);
  // The beat of the first visit as well, although nobody changed it. An empty one is not promised.
  const g=await open();await g.start();await g.tap('#ideaNew');await g.say('A new beat of my own');await g.p.waitForFunction(()=>document.getElementById('projectName').textContent==='Untitled',null,{timeout:6000});assert.deepEqual((await g.saved()).map(r=>r.doc.name),['First beat']);
  await g.wait(300);await g.tap('#ideaNew');assert(!/stays in My songs/.test(await text(g.p,'ideaSheet')));await g.say('A new beat of my own');await g.wait(600);assert.equal((await g.saved()).length,1);
 },
 async '1.2.1: a message covers no name of a part'(open){
  const h=await open();await h.start();const {p}=h,over=()=>p.evaluate(()=>{const t=document.getElementById('toast');if(t.hidden)return 'no message';const r=t.getBoundingClientRect();return [...document.querySelectorAll('#ideaTop button,#ideaBars button,#ideaActs button')].filter(b=>b.getClientRects().length).filter(b=>{const q=b.getBoundingClientRect();return q.left<r.right&&q.right>r.left&&q.top<r.bottom&&q.bottom>r.top;}).map(b=>b.textContent).join();});
  await h.tap('#ideaNew');await p.evaluate(()=>[...document.querySelectorAll('#ideaSheet button')].filter(b=>b.textContent!=='Done').at(-1).click());await h.wait(200);await h.shot('message on Drums');assert.equal(await over(),'');
  await h.tap('#ideaTab-song');await h.tap(['.ideaBlock',0]);await p.evaluate(()=>{const t=document.getElementById('toast');t.textContent='A recording runs across here. Use a computer.';t.hidden=false;});await h.shot('message on Song');assert.equal(await over(),'');
  await h.say('Show me how');await h.say('Everything, step by step');await h.wait(300);assert(await p.evaluate(()=>document.getElementById('toast').hidden),'an old message lies over the first step');
 },
 async '1.3: two fingers look closer and back, and change nothing'(open){
  const h=await open(site+'#'+(await makeLink(night)).split('#')[1]);await h.start('#openLink');const {p,cdp}=h,cells=()=>p.evaluate(()=>[document.querySelector('.padLane').children.length,document.querySelector('.padLane i').getBoundingClientRect()].map((q,i)=>i?Math.max(q.width,q.height):q)),names=()=>p.evaluate(()=>[...document.querySelectorAll('#ideaBars button')].map(b=>b.textContent).join()),count=()=>text(p,'historyCount'),send=(type,list)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:list.map(([id,s])=>({id,x:s.x,y:s.y}))});
  const mix=(a,b,k)=>({x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k}),two=async(a0,a1,b0,b1,late=0)=>{await send('touchStart',[[1,a0]]);await h.wait(late);await send('touchStart',[[1,a0],[2,b0]]);for(let k=1;k<=10;k++){await send('touchMove',[[1,mix(a0,a1,k/10)],[2,mix(b0,b1,k/10)]]);await h.wait(16);}await send('touchEnd',[[2,b1]]);await h.wait(20);await send('touchEnd',[]);await h.wait(300);};
  const was=await count(),before=JSON.stringify((await p.evaluate(()=>document.querySelectorAll('.padLane i.on').length))),[n,wide]=await cells();assert.equal(n,16);
  // On the right half, so the right half stays in sight. The fingers may land one after the other, and lie one above the other.
  const at=(row,i)=>h.spot(...lane(row,i));await two(await at(1,11),await at(1,8),await at(1,12),await at(1,15),180);const [m,wider]=await cells();assert.equal(m,8,'spreading');assert(wider>wide*1.7||h.how==='small','a box of '+wide+' is now '+wider);assert.equal((await names()).split(',')[1],'1b');assert.equal(await p.evaluate(()=>document.querySelector('#ideaBars .on').textContent),'1b');await h.shot('look closer');
  assert.equal(await count(),was,'the fingers changed the song');
  // What one taps here is the right box of the bar.
  await h.tap(...lane(1,3,8));assert.equal(await count(),String(Number(was)+1));const p8=n=>h.spot(...lane(2,n,8));await two(await p8(0),await p8(3),await p8(7),await p8(4));assert.equal((await cells())[0],16,'pinching');assert.equal((await h.boxes(1))[11],'x','the tap went to box 12');assert.equal(await count(),String(Number(was)+1));
  await two(await at(0,7),await h.spot(['.padLane',0],7.5/16,.1),await at(1,7),await h.spot(['.padLane',4],7.5/16,.9));assert.equal((await cells())[0],8,'one finger above the other');
  // The button and the menu say it with words.
  await h.say('Whole bar');assert.equal((await cells())[0],16);await h.say('Closer');assert.equal((await cells())[0],8);await h.tap('#ideaMenu');await h.say('See the whole bar');assert.equal((await cells())[0],16);assert.equal(before,JSON.stringify(await p.evaluate(()=>document.querySelectorAll('.padLane i.on').length-1)));
  await h.tap('#ideaTab-melody');await h.wait(250);const rows=await toneRows(p),t=(k,x)=>h.spot(['.toneLane',rows[k]],x),undo=await count();await two(await t(1,.3),await t(1,.1),await t(2,.4),await t(2,.7),180);assert.equal(await p.evaluate(()=>document.getElementById('ideaCloser').textContent),'Whole bar');await h.shot('look closer at a melody');assert.equal(await count(),undo);await h.tap('#ideaTab-drums');assert.equal((await cells())[0],8,'the other page looks as closely');
  // Tap it in shows a whole bar.
  await h.tap('#ideaTap');assert.equal(await p.evaluate(()=>document.querySelectorAll('#ideaTapBoxes i').length),16);
 },
 async '1.3: the first beat has a button for looking closer, and a changed half bar does not cut the bar'(open){
  const h=await open();await h.start();const {p}=h;await h.tap('#ideaMenu');await h.say('Look closer');assert.equal(await p.evaluate(()=>document.querySelector('.padLane').children.length),8);await h.shot('first beat closer');
  if(!await p.evaluate(()=>document.getElementById('phonePlay').textContent.trim()==='Stop'))await h.tap('#phonePlay');
  await p.waitForFunction(()=>document.querySelectorAll('#ideaBars button')[1].classList.contains('now'),null,{timeout:8000,polling:'raf'});await h.tap(['#ideaBars button',0]);await h.tap(...lane(1,3,8));
  const steps=await p.evaluate(()=>new Promise(ok=>{const list=[],t=performance.now(),look=()=>{const b=[...document.querySelectorAll('#ideaBars button')].findIndex(b=>b.classList.contains('now'));if(b>=0&&b!==list.at(-1))list.push(b);if(performance.now()-t>4500)ok(list);else requestAnimationFrame(look);};look();}));assert(steps.length>=4&&steps.every((b,i)=>!i||b!==steps[i-1]),'halves '+steps);
 },
 async '1.3: Show me how answers one question, and the music goes on'(open){
  const h=await open();await h.start();const {p}=h,playing=()=>p.evaluate(()=>document.getElementById('phonePlay').textContent.trim()==='Stop'),tip=()=>p.evaluate(()=>document.querySelector('#ideaTip b')?.textContent??''),ask=async question=>{await h.say('Show me how');await h.say(question);await h.wait(250);},over=()=>p.waitForFunction(()=>!document.getElementById('ideaTip')&&document.getElementById('toast').textContent==='That’s it.',null,{timeout:6000}).then(()=>p.evaluate(()=>{document.getElementById('toast').textContent='';}));
  if(!await playing())await h.tap('#phonePlay');
  await ask('How do I add a note?');assert.equal(await tip(),'Now the melody');await h.tap('#ideaTab-melody');await h.wait(300);assert.equal(await tip(),'Tap an empty place');await h.shot('one question');const rows=await toneRows(p);await h.tap(['.toneLane',rows[0]],.4);await over();
  await ask('How do I make a note longer?');assert.equal(await tip(),'Swipe to the right');await h.move(await h.spot(['.toneLane',rows[1]],.3),await h.spot(['.toneLane',rows[1]],.6));await over();
  await ask('How do I change a sound?');assert.equal(await tip(),'Tap here');await h.tap('#ideaSound');await h.move(await h.spot('#ideaField',.4,.5),await h.spot('#ideaField',.8,.4));await h.say('Done');await over();
  await ask('How do I look closer?');assert.equal(await tip(),'Spread two fingers');await h.say('Skip');await over();
  await h.tap('#ideaTab-song');await ask('How do I send it to somebody?');assert.equal(await tip(),'Tap here');await h.shot('how to send it');await h.tap('#phoneShare');await over();assert(await p.evaluate(()=>document.getElementById('dialog').open));await p.keyboard.press('Escape');assert(await playing(),'the music stopped');
  // The menu opens the same list.
  await h.wait(200);await h.tap('#ideaMenu');await h.say('Help');assert.equal(await p.evaluate(()=>document.querySelectorAll('#ideaSheet button').length),8);await h.say('How do I sing to it?');await h.wait(250);assert.equal(await tip(),'Make it a song');await h.tap('#ideaTab-song');await h.wait(300);assert.equal(await tip(),'Tap Voice');await h.tap('#ideaVoice');await p.waitForFunction(()=>document.getElementById('dialogTitle').textContent==='Headphones?');
 },
 async '1.3: the line of Melody shows all its sounds, and Redo is in the menu'(open){
  const h=await open();await h.start();const {p}=h;await h.tap('#ideaTab-melody');await h.wait(300);await h.shot('melody line');
  assert.deepEqual(await p.evaluate(turned=>{const box=document.getElementById('ideaWhat').getBoundingClientRect();return [...document.querySelectorAll('#ideaWhat button')].filter(b=>{const r=b.getBoundingClientRect();return turned?r.bottom>box.bottom+1:r.right>box.right+1;}).map(b=>b.textContent);},h.turned),[],'cut off');
  await h.tap(['.toneLane',(await toneRows(p))[3]],.1);const rows=await toneRows(p),notes=async()=>melody(await h.newest()).reduce((n,[,l])=>n+l.length,0),was=await notes();await h.say('3 notes at once');await h.tap(['.toneLane',rows[1]],.6);const more=await notes();assert(more>=was+2,'from '+was+' to '+more);
  await p.click('#ideaTop [data-history=Undo]');await h.wait(200);assert.equal(await notes(),was);await h.tap('#ideaMenu');await h.shot('menu with Redo');await h.say('Redo: Add note on Melody');assert.equal(await notes(),more);await h.tap('#ideaMenu');assert(await p.evaluate(()=>[...document.querySelectorAll('#ideaSheet button')].find(b=>b.textContent==='Redo').disabled));
 },
 async '1.3: during Show me how only the lit place works, and its own buttons'(open){
  const h=await open();await h.start();const {p}=h,TOUR_=async()=>{await h.say('Show me how');if(await p.evaluate(()=>!document.getElementById('ideaTip')&&!document.getElementById('ideaSheet').hidden))await h.say('Everything, step by step');await p.waitForFunction(()=>document.getElementById('ideaTip'),null,{timeout:4000});},state=()=>p.evaluate(()=>[document.getElementById('historyCount').textContent,document.getElementById('idea-drums').hidden,document.getElementById('ideaSheet').hidden,document.querySelectorAll('.padLane i.on').length].join()),title=()=>p.evaluate(()=>document.querySelector('#ideaTip b')?.textContent);
  await h.tap(...lane(1,7));if(await p.evaluate(()=>document.getElementById('phonePlay').textContent.trim()==='Stop'))await h.tap('#phonePlay');await TOUR_();const was=await state(),first=await title();assert.equal(first,'Press Play');
  // The tip lies over some of them. What cannot be tapped there needs no test.
  for(const query of ['#ideaTop [data-history=Undo]','#ideaTab-drums','#ideaTab-melody','#ideaTab-song','#ideaMenu','#ideaNew','#phoneShare',['.padName',0],lane(0,2)[0]]){const s=await h.spot(query);if(await p.evaluate(({x,y})=>!!document.elementFromPoint(x,y)?.closest('#ideaTip'),s))continue;await p.touchscreen.tap(s.x,s.y);await h.wait(200);assert.equal(await state(),was,'a tap on '+query+' did something');assert.equal(await title(),first);}
  await h.tap('#ideaTab-song');assert(await p.evaluate(()=>document.getElementById('ideaHole').classList.contains('blink')),'the lit place does not answer');await h.shot('only the lit place');
  await h.tap('#phonePlay');await p.waitForFunction(()=>document.querySelector('#ideaTip b')?.textContent==='Tap a box',null,{timeout:4000});await h.say('Stop');assert(!await p.evaluate(()=>document.getElementById('ideaTip')));await h.tap('#ideaTab-song');assert.equal(await p.evaluate(()=>document.getElementById('idea-song').hidden),false,'after Stop everything works again');
 },
 async '1.3: Undo works on the page where the last change was, and says so elsewhere'(open){
  const h=await open();await h.start();const {p}=h,count=async()=>Number(await text(p,'historyCount')),undo='#ideaTop [data-history=Undo]',grey=()=>p.evaluate(()=>document.querySelector('#ideaTop [data-history=Undo]').classList.contains('elsewhere')),said=()=>text(p,'toast'),shown=()=>p.evaluate(()=>!document.getElementById('toast').hidden);
  await h.tap(...lane(1,7));await h.tap('#ideaTab-song');await h.wait(200);const n=await count();assert(await grey());await h.shot('Undo elsewhere');await h.tap(undo);assert.equal(await count(),n);assert(await shown());assert.equal(await said(),'Your last change was on Drums.');
  await h.tap(['.ideaBlock',0]);await h.say('Again');assert(!await grey());await h.tap(undo);await h.wait(150);assert.equal(await count(),n);assert(await grey(),'the step before belongs to Drums');await h.tap('#ideaTab-drums');await h.wait(150);assert(!await grey());await h.tap(undo);await h.wait(150);assert.equal(await count(),n-1);await h.shows(1,'.'.repeat(16));
  // The tempo belongs to no page.
  await h.tap('#ideaMenu');await h.say('Faster');await h.wait(300);await h.say('Done');const m=await count();assert(m>=n,'the tempo is a step');assert(await grey());await h.tap(undo);assert.equal(await count(),m);assert.match(await said(),/in the menu/);await h.tap('#ideaMenu');assert(!await shown(),'the message lies over the menu');const words=await p.evaluate(()=>[...document.querySelectorAll('#ideaSheet button')].find(b=>/^Undo/.test(b.textContent)).textContent);assert.match(words,/^Undo: \S.*tempo/i);await h.shot('Undo in the menu');await h.say(words);await h.wait(200);assert.equal(await count(),m-1);
  // And where it was.
  await h.tap('#ideaTab-drums');await h.tap(...lane(1,2));await h.tap('#ideaMenu');await h.say('Undo: Add hit on Drums');await h.shows(1,'.'.repeat(16));
 },
 async '1.3: full screen comes back with the next tap after saving a file'(open){
  if(open.how==='turned')return;// A page that Clankbox turns itself has no full screen.
  const h=await open(undefined,()=>{let now=null;Object.defineProperty(document,'fullscreenEnabled',{configurable:true,get:()=>true});window.asked=0;Object.defineProperty(document,'fullscreenElement',{configurable:true,get:()=>now});Element.prototype.requestFullscreen=async function(){window.asked++;now=document.documentElement;document.dispatchEvent(new Event('fullscreenchange'));};document.exitFullscreen=async()=>{now=null;document.dispatchEvent(new Event('fullscreenchange'));};window.showSaveFilePicker=async()=>{now=null;document.dispatchEvent(new Event('fullscreenchange'));throw new DOMException('','AbortError');};});
  const {p}=h;await h.start();await h.wait(200);if(!await p.evaluate(()=>!!document.fullscreenElement)){await h.tap('#ideaMenu');await h.say('Full screen');}await h.wait(200);const was=await p.evaluate(()=>asked);assert(await p.evaluate(()=>!!document.fullscreenElement));
  await p.evaluate(()=>document.getElementById('saveFile').click());await h.wait(400);assert(!await p.evaluate(()=>!!document.fullscreenElement));await h.tap(...lane(1,3));await h.wait(200);assert.equal(await p.evaluate(()=>asked),was+1,'full screen does not come back');
  // Whoever leaves it on purpose is not asked again.
  await p.evaluate(()=>document.exitFullscreen());await h.tap(...lane(1,4));await h.wait(200);assert.equal(await p.evaluate(()=>asked),was+1);
 },
 async 'Share, My songs, the volume and the tempo'(open){
  const h=await open();await h.start();const {p}=h;await h.tap(...lane(1,5));await h.tap('#ideaMenu');const loud=await h.p.evaluate(()=>Number(document.querySelector('#ideaSheet [role=slider]').getAttribute('aria-valuenow')));
  await h.move(await h.spot('#ideaSheet .ideaTrack',.7),await h.spot('#ideaSheet .ideaTrack',.2));const soft=await p.evaluate(()=>Number(document.querySelector('#ideaSheet [role=slider]').getAttribute('aria-valuenow')));assert(soft<loud,'the volume went from '+loud+' to '+soft);
  await h.say('Faster');const doc=await h.newest();assert.equal(doc.project.tempo,122);await h.tap('#ideaMenu');await h.tap('#ideaMenu');await h.say('My songs');await p.waitForFunction(()=>document.getElementById('dialog').open&&document.getElementById('dialog').textContent.includes('First beat'));await h.shot('my songs');await p.keyboard.press('Escape');await h.wait(300);
  await h.say('Share');await p.waitForFunction(()=>document.getElementById('dialog').open,null,{timeout:4000});await h.wait(200);await h.shot('share');
  const out=await p.evaluate(()=>{const r=document.getElementById('dialog').getBoundingClientRect();return [r.left>=-1,r.top>=-1,r.right<=innerWidth+1,r.bottom<=innerHeight+1];});assert.deepEqual(out,[true,true,true,true],'the window stands outside the screen');
 },
 async '1.3: Surprise me stands in the menu and changes one or two boxes, another idea each time, and Undo'(open){
  const h=await open();await h.start();const all=async()=>{const out=[];for(let k=0;k<5;k++)out.push(await h.boxes(k));return out;},far=(a,b)=>a.reduce((n,row,k)=>n+[...row].filter((c,i)=>(c==='.')!==(b[k][i]==='.')).length,0),was=await all();
  const surprise=async()=>{await h.tap('#ideaMenu');await h.say('Surprise me');await h.wait(200);};
  assert.equal(await h.p.evaluate(()=>[...document.querySelectorAll('#ideaTop button')].filter(b=>/Surprise|drop/.test(b.textContent)).length),0,'it stands above the boxes');
  // From another page it goes to the drums, because that is where one sees what changed.
  await h.tap('#ideaTab-melody');await surprise();await h.shot('surprise');const one=await all();assert([1,2].includes(far(was,one)),'changed '+far(was,one));assert.deepEqual(one.map(r=>r.slice(0,4)),was.map(r=>r.slice(0,4)),'the first beat stays');
  await surprise();const two=await all();assert([1,2].includes(far(was,two)),'the second one stands on top: '+far(was,two));assert.notDeepEqual(two,one);validateDocument(await h.newest());
  await h.tap('#ideaMenu');await h.say('Undo: Surprise on Drums');await h.wait(200);assert.deepEqual(await all(),one);await h.p.click('#ideaTop [data-history=Undo]');await h.wait(200);assert.deepEqual(await all(),was);
 },
 async '1.3: Tap it in first shows how it goes, and a tap ends that'(open){
  const h=await open();await h.start();const {p}=h,words=()=>p.evaluate(()=>document.querySelector('#ideaPad span').textContent),count=()=>p.evaluate(()=>document.getElementById('historyCount').textContent),steps=await count();
  await p.evaluate(()=>{window.lights=[];new MutationObserver(()=>{const pad=document.getElementById('ideaPad'),on=!!pad?.classList.contains('lit');if(on!==!!window.isLit){window.isLit=on;if(on)window.lights.push(performance.now());}}).observe(document.getElementById('ideaSheet'),{subtree:true,childList:true,attributes:true,attributeFilter:['class']});});
  await h.tap('#ideaTap');const from=Date.now();assert.equal(await words(),'Tap a rhythm like this');await p.waitForFunction(()=>window.isLit,null,{timeout:2000,polling:20});await h.shot('the example');
  await p.waitForFunction(()=>/^Tap a rhythm here/.test(document.querySelector('#ideaPad span').textContent),null,{timeout:5000});const took=Date.now()-from,lights=await p.evaluate(()=>window.lights.map(t=>t-window.lights[0]));
  assert(took>1200&&took<4500,'it took '+took);assert.equal(lights.length,4);const beat=lights[3]/3;assert(Math.abs(beat-60000/118)<60&&Math.abs(lights[1]-beat)<90&&Math.abs(lights[2]-2.5*beat)<90,'it lit up at '+lights.map(Math.round));
  assert(!await p.evaluate(()=>!!document.querySelector('#ideaTapBoxes i.on,#ideaTapBoxes b')||window.isLit),'the example went into the boxes');assert.equal(await count(),steps,'the example changed the song');
  // Whoever knows it already just taps.
  await h.say('Done');await h.tap('#ideaTap');assert.equal(await words(),'Tap a rhythm like this');await h.tap('#ideaPad');assert.match(await words(),/^Go on\./);await p.waitForFunction(()=>document.querySelectorAll('#ideaTapBoxes i.on').length===1,null,{timeout:6000});assert(!await p.evaluate(()=>window.isLit));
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
  const h=await open();await h.start();const {p}=h;for(let k=0;k<7;k++){await h.tap('#ideaNew');await h.say('An empty part in this song');}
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
const friendly=(await makeLink(friend)).split('#')[1],text=(p,id)=>p.evaluate(id=>{const n=document.getElementById(id);return id==='toast'&&!n.getClientRects().length?'':n.textContent.trim();},id),plays=(p,id='phonePlay')=>p.waitForFunction(id=>document.getElementById('overlay').hidden&&document.getElementById(id).textContent.trim()==='Stop',id,{timeout:20000});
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
   await two('touchStart',30);for(let k=1;k<=8;k++){await two('touchMove',30+k*8);await wait(16);}await two('touchEnd');await wait(300);assert.equal((await h.boxes(1)).length,8,how+': spreading does not look closer');await h.tap('#ideaCloser');await wait(200);assert.equal(await h.boxes(1),was,how);assert.equal(await edits(p),n,how);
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
