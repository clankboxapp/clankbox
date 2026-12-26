// The phone: what its pages do to a song, to its sound and to the screen. test/phone.mjs adds real touches at real sizes.
import nightText from '../songs/Night Stocker.json';
import lockedText from '../../test/locked/v9.json';
import {DENOMINATORS,SIGNATURE_MAX} from '../core/limits.js';
import {Project,barSize,createProject,makeChannel,makePattern,patternClip,pianoNote,toDocument} from '../core/project.js';
import {instrumentFor} from '../core/registry.js';
import {dropEcho,echoAmount,setEcho} from '../core/echo.js';
import {themeNames,useTheme} from '../theme.js';
import {library} from '../storage/library.js';
import {engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {$} from '../ui/dom.js';
import {drawPhone,firstBeat,keptAll,saveFirst,setPhone} from '../ui/phone.js';
import {go,openSheet,closeSheet} from '../ui/phone-pages.js';
import {projectDocument,showProjects} from '../ui/projects.js';
import {travelHistory} from '../ui/history.js';
import {bigSong} from './big-song.js';
import {audit} from './audit.js';
import {firstVisitor,ownSongs} from './shipped-page.js';

const nightStocker=JSON.parse(nightText),lockedSong=JSON.parse(lockedText);
// The shipped page as a phone sees it: a frame of that size that says it is touched with fingers.
async function phonePage(until,use){
 const frame=document.createElement('iframe'),key='clankerstudio.dock.theme',kept=localStorage.getItem(key);
 const says=document.createElement('script');says.textContent="{const real=matchMedia.bind(window);window.matchMedia=q=>q==='(pointer:coarse)'?{matches:true,addEventListener(){}}:real(q);for(const [k,of] of [['width','innerWidth'],['height','innerHeight']])Object.defineProperty(screen,k,{configurable:true,get:()=>window[of]});}";
 const at=id=>frame.contentDocument.getElementById(id),drawn=async()=>{for(let i=0;i<4;i++)await new Promise(ok=>frame.contentWindow.requestAnimationFrame(ok));};
 const size=async(w,h)=>{frame.style.width=w+'px';frame.style.height=h+'px';await drawn();};
 frame.style.cssText='position:fixed;left:0;top:0;z-index:99;border:0;width:390px;height:844px;visibility:visible';const back=await firstVisitor(),tidy=await ownSongs();
 try{
  frame.srcdoc=(await (await fetch('index.html')).text()).replace('<head>',()=>'<head>'+says.outerHTML);document.body.append(frame);
  await until(()=>at('phonePlayer')&&at('projectName').textContent==='First beat'&&frame.contentWindow.getComputedStyle(at('phone')).visibility==='visible','the phone screen in a frame',20000);await frame.contentDocument.fonts.ready;
  await use({at,size,drawn,doc:()=>frame.contentDocument,view:()=>frame.contentWindow});
 }finally{frame.remove();await back();await tidy();useTheme(themeNames[0]);if(kept===null)localStorage.removeItem(key);else localStorage.setItem(key,kept);}
}
// A small speaker plays hardly anything below 450 Hz. Two filters in a row, and then the loudest 50 ms in dB.
export function onPhone(x,rate){
 for(const q of [.541,1.307]){
  const w=2*Math.PI*450/rate,a=Math.sin(w)/(2*q),c=Math.cos(w),g=(1+c)/2,k=1+a;let x1=0,x2=0,y1=0,y2=0;
  x=x.map(v=>{const y=(g*(v-2*x1+x2)+2*c*y1-(1-a)*y2)/k;x2=x1;x1=v;y2=y1;y1=y;return y;});
 }
 const n=Math.round(.05*rate);let best=0,sum=0;x.forEach((v,i)=>{sum+=v*v-(i>=n?x[i-n]**2:0);best=Math.max(best,sum/n);});return 10*Math.log10(best+1e-12);
}

export async function phonePageChecks({test,assert,until,loadDocument}){
 await test('Clankbox 1.2 · an echo leaves the sound itself as loud as it was, and going back leaves nothing',async()=>{
  const p=createProject(true),c=makeChannel('snare');p.channels=[c];for(const q of p.patterns){q.tracks={[c.id]:Array.from({length:q.length},(_,i)=>({on:i===0,velocity:.8,pitch:0,chance:1}))};q.notes={[c.id]:[]};}
  p.playlist.clips=[];p.mode='pat';
  try{
   for(const route of [0,2]){
    c.route=route;await loadDocument(toDocument(p,'Echo',[]));const mine=()=>Project.channels[0],hear=async()=>{engine.sync();engine.invalidateScore();const b=await renderAudio('pattern');return [0,1].map(i=>b.getChannelData(i).slice());};
    const before=await hear(),mixer=JSON.stringify(Project.mixer),rate=engine.ctx.sampleRate,first=Math.floor(.75*60/Project.tempo*rate)-256;
    // The Delay asks for its time at the very start, so the first echo is 3/16 later.
    assert(setEcho(Project,mine(),1),'no track');const now=await hear();let far=0,echo=0,peak=0;
    for(let i=0;i<2;i++)for(let k=0;k<now[i].length;k++){const d=Math.abs(now[i][k]-before[i][k]);peak=Math.max(peak,Math.abs(before[i][k]));if(k<first)far=Math.max(far,d);else echo=Math.max(echo,d);}
    assert(far<peak*1e-4,'output '+route+': the sound itself moved by '+far+' of '+peak);assert(echo>peak*.15,'output '+route+': the echo is only '+echo+' of '+peak);
    setEcho(Project,mine(),0);assert(echoAmount(Project,mine())===0&&dropEcho(Project,mine())&&mine().route===route&&JSON.stringify(Project.mixer)===mixer,'something stayed in the mixer');
    // Two renders of the same song differ by the last bit of a number.
    const back=await hear(),off=Math.max(...back.map((s,i)=>s.reduce((n,v,k)=>Math.max(n,Math.abs(v-before[i][k])),0)));assert(off<peak*1e-5,'it sounds different afterwards by '+off);
   }
  }finally{await loadDocument(toDocument(createProject(true),'Afterwards',[]));}
 });
 await test('Clankbox 1.2 · every sound of the first beat is heard on a small speaker',async()=>{
  const wrong=[];
  try{
   for(const [name,key,least] of [['Kick',60,-33],['Snare',60,-33],['Clap',60,-36],['Hat',60,-36],['Open hat',60,-36],['Bass',41,-34],['Chords',65,-38],['Lead',65,-34]]){
    await loadDocument(firstBeat());const c=Project.channels.find(c=>c.name===name);for(const q of Project.channels)Project.patterns[0].tracks[q.id].forEach((s,i)=>{s.on=q===c&&i===0;s.pitch=key-60;});
    Project.mode='pat';Project.pattern=Project.patterns[0].id;engine.sync();engine.invalidateScore();const b=await renderAudio('pattern'),dB=onPhone(Array.from(b.getChannelData(0)),b.sampleRate);if(dB<least)wrong.push(name+' '+dB.toFixed(1)+' dB');
   }
   assert(!wrong.length,'too quiet: '+wrong.join(', '));
  }finally{await loadDocument(toDocument(createProject(true),'Afterwards',[]));}
 });

 // The promise of the phone: a song from the computer that somebody only looks at is the same afterwards, value by value.
 const text=()=>JSON.stringify({...projectDocument('Same'),savedBy:''}),shown=sel=>[...document.querySelectorAll(sel)].filter(n=>n.getClientRects().length);
 const phone=use=>async()=>{try{await use();}finally{engine.halt();closeSheet();if($('dialog').open)$('dialog').close();setPhone(false);await loadDocument(toDocument(createProject(true),'Afterwards',[]));}};
 await test('Clankbox 1.2 · a song that is only looked at on a phone stays the same, value by value',phone(async()=>{
  const mixed=createProject();mixed.patterns[0].notes[mixed.channels[0].id].push(pianoNote(60,3,2));mixed.numerator=7;mixed.denominator=8;mixed.channels[1].solo=true;mixed.loop=false;
  // The locked song has recordings, automation, layers, pads and a lot of tracks. It is the one that has everything.
  const kinds=lockedSong.project.playlist.clips.map(c=>c.type);assert(['pattern','audio','automation'].every(k=>kinds.includes(k))&&new Set(lockedSong.project.playlist.clips.map(c=>c.track)).size>3,'the locked song has too little: '+kinds);
  for(const [name,doc] of [['the big song',toDocument(bigSong(),'Big',[])],['Night Stocker',nightStocker],['the locked song',lockedSong],['mixed',toDocument(mixed,'Mixed',[])]]){
   await loadDocument(structuredClone(doc));if($('dialog').open)$('dialog').close();
   const before=text();let boxes=0,tones=0;setPhone(true);drawPhone();assert(!$('phone').hidden&&text()===before,name+': opening the phone changes it');
   const same=where=>{if(text()!==before){const a=JSON.parse(before).project,b=JSON.parse(text()).project;throw Error(name+', '+where+': '+Object.keys(a).filter(k=>JSON.stringify(a[k])!==JSON.stringify(b[k])).join()+' changed');}};
   const everyBar=read=>{for(const b of shown('#ideaBars button').length?shown('#ideaBars button'):[null]){b?.click();drawPhone();read();}};
   for(const playing of [false,true]){
    if(playing){$('phonePlay').click();await until(()=>engine.playing,name+' plays');}
    go('drums');drawPhone();const parts=()=>shown('#ideaWhat .ideaPart');
    for(let k=0;k<Math.min(3,Project.patterns.length);k++){parts()[k].click();drawPhone();everyBar(()=>{boxes+=shown('.padLane i.on').length;});same('Drums');}
    for(const c of Project.channels.filter(c=>instrumentFor(c)).slice(0,playing?3:40)){openSheet('sound:'+c.id);drawPhone();closeSheet();}same('the windows of the sounds');
    go('melody');drawPhone();for(let k=1;k<Math.min(playing?3:30,shown('#ideaWhat .ideaPart').length);k++){shown('#ideaWhat .ideaPart')[k].click();drawPhone();everyBar(()=>{tones+=shown('.tone').length;});}same('Melody');
    go('song');drawPhone();const blocks=shown('.ideaBlock').length;assert(blocks||!Project.playlist.clips.some(c=>c.type==='pattern'),name+' has no parts on Song');for(let k=0;k<Math.min(4,blocks);k++){shown('.ideaBlock')[k].click();drawPhone();}same('Song');
    for(const w of ['menu','mix','kit','add','new','parts']){openSheet(w);drawPhone();}closeSheet();same('the small windows');
    // A song that ends by itself may have stopped by now.
    if(playing&&engine.playing)$('phonePlay').click();
   }
   assert(boxes&&tones,name+': '+boxes+' boxes and '+tones+' notes seen');go('drums');setPhone(false);same('back on the big screen');
   const {mode,loop,pattern}=JSON.parse(before).project;assert(Project.mode===mode&&Project.loop===loop&&Project.pattern===pattern,name+': the computer gets '+[Project.mode,Project.loop,Project.pattern]);
  }
 }));
 await test('Clankbox 1.2 · one box and its Undo change that box and nothing else, in the largest songs too',phone(async()=>{
  for(const [name,doc] of [['the big song',toDocument(bigSong(),'Big',[])],['the locked song',lockedSong]]){
   await loadDocument(structuredClone(doc));if($('dialog').open)$('dialog').close();setPhone(true);go('drums');drawPhone();
   const before=JSON.parse(text()),lane=shown('.padLane')[0],r=lane.getBoundingClientRect(),n=lane.children.length,cell=[...lane.children].findIndex(c=>!c.classList.contains('on'));assert(cell>=0,name+': no empty box');
   const at={bubbles:true,cancelable:true,pointerId:7,button:0,clientX:r.left+(cell+.5)/n*r.width,clientY:r.top+r.height/2};lane.dispatchEvent(new PointerEvent('pointerdown',at));lane.dispatchEvent(new PointerEvent('pointerup',at));drawPhone();assert(lane.children[cell].classList.contains('on'),name+': the box stays empty');
   const after=JSON.parse(text()),differ=[];const walk=(a,b,path)=>{if(a&&b&&typeof a==='object'&&typeof b==='object'){for(const k of new Set([...Object.keys(a),...Object.keys(b)]))walk(a[k],b[k],[...path,k]);}else if(a!==b)differ.push(path.join('.'));};walk(before,after,[]);
   assert(differ.length&&differ.every(p=>/^project\.patterns\.\d+\.(tracks|notes)\./.test(p))&&new Set(differ.map(p=>p.split('.').slice(0,6).join('.'))).size===1,name+' changed '+differ.slice(0,6));
   $('ideaTop').querySelector('[data-history=Undo]').click();drawPhone();assert(text()===JSON.stringify(before),name+': Undo leaves something');
  }
 }));
 // Leaving the song asks for the place that comes 6 ms from now. A step may begin within those, and then it must not play twice.
 await test('Clankbox 1.2 · one box of time: from Song to Drums no step plays twice or is left out',phone(async()=>{
  await loadDocument(firstBeat());setPhone(true);go('song');assert(Project.mode==='song','the song does not play as a song');
  const {change}=engine,wrong=[];let to=null,now=0;
  Object.defineProperties(engine,{playing:{configurable:true,get:()=>true},at:{configurable:true,value:()=>now}});engine.change=(edit,restart,immediate,goal)=>{to=goal;};
  try{
   go('drums');const long=Project.patterns.find(p=>p.id===Project.pattern).length;
   for(let n=1;n<long;n++)for(const early of [.004,.02,.5]){now=n+early-.047;const got=to(n+early);if(Math.abs(got-n-early)>1e-6)wrong.push((n+early)+' goes to '+got);}
  }finally{delete engine.playing;delete engine.at;delete engine.change;}
  assert(engine.change===change,'the engine stays changed');assert(!wrong.length,wrong.length+' places: '+wrong.slice(0,3).join(', '));
 }));
 await test('Clankbox 1.2 · every time signature has boxes for a thumb and shows all of a part',phone(async()=>{
  const root=$('phone');setPhone(true);
  // The size of a small phone on its side.
  root.style.cssText='width:740px;height:320px;right:auto;bottom:auto';document.documentElement.dataset.phone='wide';$('phoneDesk').hidden=false;$('phonePlayer').hidden=true;
  try{
   for(const bottom of DENOMINATORS)for(const top of [1,2,3,5,7,11,13,SIGNATURE_MAX])for(const length of [16,256]){
    const p=createProject(true);p.numerator=top;p.denominator=bottom;p.patterns[0]=makePattern('Long',p.channels,length);p.pattern=p.patterns[0].id;p.patterns[0].tracks[p.channels[0].id].forEach(s=>{s.on=true;});await loadDocument(toDocument(p,'Odd',[]));go('drums');drawPhone();
    const name=top+'/'+bottom+', '+length+' steps',views=shown('#ideaBars button'),names=new Set(views.map(b=>b.textContent));let seen=0;assert(names.size===views.length,name+': two views have one name');
    for(const b of views.length?views:[null]){b?.click();drawPhone();const cells=[...shown('.padLane')[0].children];seen+=cells.filter(c=>c.classList.contains('on')).length;const wide=cells[0].getBoundingClientRect().width+4;assert(wide>=25,name+': a box of '+wide.toFixed(1)+' px');}
    assert(seen===length,name+': '+seen+' boxes seen');
   }
  }finally{root.style.cssText='';}
 }));
 await test('Clankbox 1.1 · Safari says once that it can delete a saved song, and offers no link for a song with own sounds',async()=>{
  const key='clankbox.keepNote.test',as=agent=>Object.defineProperty(navigator,'userAgent',{configurable:true,get:()=>agent}),names=()=>[...$('toast').querySelectorAll('button')].map(b=>b.textContent).join(),note=/Safari can delete songs you don’t open for a week/;
  const safari='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',before=await library.entries('projects'),{persisted}=navigator.storage??{};
  const save=async()=>{$('toast').hidden=true;$('toast').textContent='';$('saveNow').click();if($('dialog').open)$('dialog').querySelector('[data-save]')?.click()??[...$('dialog').querySelectorAll('button')].find(b=>b.textContent.trim()==='Save')?.click();await until(()=>/^Saved/.test($('toast').textContent),'the save');return $('toast').textContent;};
  const list=async()=>{await showProjects();await until(()=>/kept in this browser/.test($('content').textContent)&&$('content').querySelector('.fileRow'),'the list');const text=$('content').textContent;$('dialog').close();return text;};
  try{
   localStorage.removeItem(key);await loadDocument(toDocument(createProject(true),'Kept',[]));assert(!note.test(await save())&&!note.test(await list()),'this browser is warned');
   as(safari);if(navigator.storage)navigator.storage.persisted=async()=>true;
   assert(note.test(await save())&&names()==='Copy link,Save to file','the first save says '+$('toast').textContent);assert(!note.test(await save()),'it says so twice');
   const text=await list();assert(text.match(/Safari can delete/g)?.length===1&&!/browser keeps them until/.test(text),'the list says '+text.slice(0,300));
   localStorage.removeItem(key);const p=createProject(true),c=Object.assign(makeChannel('sampler'),{sampleId:'my own',zones:[],start:0,end:1,loopStart:0,loopEnd:1});p.channels.push(c);
   for(const q of p.patterns){q.tracks[c.id]=structuredClone(q.tracks[p.channels[0].id]);q.notes[c.id]=[];}
   const doc=toDocument(p,'Own sound',[{id:'my own',name:'Rain',author:'',source:'',licence:'own',tags:[],rootNote:null}]);
   await loadDocument(doc);if($('dialog').open)$('dialog').close();assert(note.test(await save())&&names()==='Save to file'&&!/Copy link/.test($('toast').textContent),'with an own sound: '+$('toast').textContent+' '+names());
  }finally{
   delete navigator.userAgent;if(navigator.storage){delete navigator.storage.persisted;if(persisted&&navigator.storage.persisted!==persisted)navigator.storage.persisted=persisted;}localStorage.removeItem(key);$('toast').hidden=true;if($('dialog').open)$('dialog').close();
   const old=new Set(before.map(([k])=>k));for(const [k] of await library.entries('projects'))if(!old.has(k))await library.write(['projects'],s=>s('projects').delete(k));await loadDocument(toDocument(createProject(true),'Afterwards',[]));
  }
 });
 await test('Clankbox 1.2.1 · live · Tap it in writes only the row and the bars that were tapped in, and one Undo takes it back',async()=>{
  const p=createProject(true),snare=makeChannel('snare'),keys=makeChannel('closed'),kit=makeChannel('drumPads'),q=p.patterns[0];p.channels=[snare,keys,kit];q.length=32;q.tracks={};q.notes={};
  for(const c of p.channels){q.tracks[c.id]=Array.from({length:32},()=>({on:false,velocity:.4,pitch:0,chance:1}));q.notes[c.id]=[];}
  for(const i of [0,3,20])q.tracks[snare.id][i].on=true;q.notes[keys.id]=[pianoNote(55,2,1,.6),pianoNote(55,18,1,.6)];const [one,two]=kit.kit.pads.filter(pad=>pad.layers.length);assert(one&&two,'the kit has no two pads');q.notes[kit.id]=[pianoNote(one.key,1,1,.5),pianoNote(two.key,2,1,.5)];p.playlist.clips=[];p.mode='pat';
  try{
   await loadDocument(toDocument(p,'Taps',[]));setPhone(true);go('drums');if(engine.playing)engine.halt();drawPhone();const song=()=>JSON.stringify([Project.channels,Project.patterns,Project.mixer]),before=song(),part=()=>Project.patterns[0],on=c=>part().tracks[c.id].flatMap((s,i)=>s.on?[i+'/'+s.velocity]:[]).join(),notes=c=>part().notes[c.id].map(n=>n.key+'/'+n.start).sort().join();
   const tap=async(row,bar)=>{[...$('ideaBars').children][bar].click();openSheet('tap');[...document.querySelectorAll('#ideaSheet .many button')][row].click();$('ideaPad').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,button:0,pointerId:1}));closeSheet();await until(()=>engine.playing,'it plays what was tapped');engine.halt();drawPhone();};
   const past=Project.history.past.length,others=c=>Project.channels.filter(o=>o.id!==c.id).map(o=>on(o)+notes(o)).join('|');
   const rest=others(snare);await tap(0,1);assert(on(snare)==='0/0.4,3/0.4,16/0.85','the steps are '+on(snare));assert(others(snare)===rest,'another sound changed');assert(Project.history.past.length===past+1,'more than one step for Undo');
   travelHistory(false);assert(song()===before,'Undo leaves something behind');
   // A sound that is written as notes stays notes, at its own height. A pad leaves the other pads alone.
   await tap(1,1);assert(on(keys)===''&&notes(keys)==='55/16,55/2','the notes are '+notes(keys));travelHistory(false);assert(song()===before,'Undo after notes');
   const names=[...document.querySelectorAll('.padName')].map(n=>n.textContent);await tap(2,0);assert(notes(kit)===[one.key+'/0',two.key+'/2'].sort().join(),names+': the pads are '+notes(kit));travelHistory(false);assert(song()===before,'Undo after pads');
   // The last hit of a pad goes, and its row stays, so that one can put it back.
   const lane=document.querySelectorAll('.padLane')[2],r=lane.children[1].getBoundingClientRect(),at={bubbles:true,cancelable:true,button:0,pointerId:1,clientX:r.left+r.width/2,clientY:r.top+r.height/2};for(const type of ['pointerdown','pointerup'])lane.dispatchEvent(new PointerEvent(type,at));drawPhone();assert(notes(kit)===two.key+'/2'&&[...document.querySelectorAll('.padName')].map(n=>n.textContent).join()===names.join(),'the row of an empty pad is gone');
  }finally{engine.halt();closeSheet();setPhone(false);await loadDocument(toDocument(createProject(true),'Afterwards',[]));}
 });
 // Every step of the part has one hit. So the steps that sound, in the order of time, say what was left out or came twice.
 await test('Clankbox 1.2.1 · live · the changed bar comes next, on time, and no step is lost or comes twice',async()=>{
  const heard=[],wrong=[];
  try{
   for(const swing of [0,.5]){
    const p=createProject(true),c=makeChannel('closed'),q=p.patterns[0];p.channels=[c];q.length=64;q.tracks={[c.id]:Array.from({length:64},()=>({on:true,velocity:.8,pitch:0,chance:1}))};q.notes={[c.id]:[]};p.playlist.clips=[];p.mode='pat';p.tempo=150;p.swing=swing;
    await loadDocument(toDocument(p,'Bars',[]));setPhone(true);go('drums');drawPhone();
    engine.play();const name=swing?'with swing':'straight';await until(()=>engine.playing&&engine.instruments.get(c.id),'it plays');heard.length=0;
    const one=engine.instruments.get(c.id),real=one.trigger;one.trigger=(...a)=>{const voice=real.apply(one,a);heard.push({voice,at:a[2]});return voice;};
    const bars=()=>[...$('ideaBars').children],press=()=>{const lane=document.querySelector('.padLane'),r=lane.children[5].getBoundingClientRect(),at={bubbles:true,cancelable:true,button:0,isPrimary:true,pointerId:1,clientX:r.left+r.width/2,clientY:r.top+r.height/2};for(const type of ['pointerdown','pointerup'])lane.dispatchEvent(new PointerEvent(type,at));};
    // While the second bar plays, a box of the first one is changed. The third would come next.
    await until(()=>bars()[1].classList.contains('now'),'the second bar',9000);assert(!bars()[0].classList.contains('now'));bars()[0].click();press();assert(!Project.patterns[0].tracks[c.id][5].on,'the box was not changed');
    await until(()=>bars()[0].classList.contains('now'),name+': the first bar',2500);await until(()=>bars()[1].classList.contains('now'),name+': the second bar again',4000);await until(()=>!bars()[1].classList.contains('now'),name+': the bar after it',4000);engine.halt();
    const steps=heard.filter(h=>!h.voice.cancelled).map(h=>({step:h.voice.event?.step,at:h.at})).sort((a,b)=>a.at-b.at),from=steps.findIndex(s=>s.step===24),list=steps.slice(from,from+8+15+16);
    const want=[...Array(8).keys()].map(i=>i+24).concat([...Array(16).keys()].filter(i=>i!==5),[...Array(16).keys()].map(i=>i+16));
    if(list.map(s=>s.step).join()!==want.join())wrong.push(name+': the steps are '+list.map(s=>s.step).join());
    const beat=60/150/4;for(let i=1;i<list.length;i++){const n=(list[i].step-list[i-1].step+64)%64,gap=list[i].at-list[i-1].at,far=list[i].step===0?1:n,off=Math.abs(gap-far*beat);if(off>(swing?.5*beat:.002))wrong.push(name+': '+list[i-1].step+' to '+list[i].step+' takes '+(gap*1000).toFixed(1)+' ms');}
   }
   assert(!wrong.length,wrong.join('; '));
  }finally{engine.halt();setPhone(false);await loadDocument(toDocument(createProject(true),'Afterwards',[]));}
 });
 await test('Clankbox 1.2.1 · live · a rhythm that was saved and is then moved is saved again',async()=>{
  const before=new Set((await library.entries('projects')).map(([k])=>k)),fresh=async()=>(await library.entries('projects')).filter(([k])=>!before.has(k)).map(([,r])=>r.doc),press=text=>[...$('ideaSheet').querySelectorAll('button')].find(b=>b.textContent===text).click();
  try{
   await loadDocument(firstBeat());setPhone(true);drawPhone();go('drums');openSheet('tap');$('ideaPad').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,cancelable:true,button:0,pointerId:1}));
   await until(()=>![...$('ideaSheet').querySelectorAll('button')].some(b=>b.disabled),'the tap in its box',6000);await saveFirst();assert(keptAll(),'the rhythm was not saved');
   for(const what of ['Later →','Later →','← Earlier','Start over']){
    press(what);assert(!keptAll(),what+' looks as if it were saved already');await saveFirst();const [doc,more]=await fresh();
    assert(doc&&!more&&keptAll()&&JSON.stringify([doc.project.patterns[0].tracks,doc.project.patterns[0].notes])===JSON.stringify([Project.patterns[0].tracks,Project.patterns[0].notes]),'the saved song is not the one on the screen after '+what);
   }
  }finally{engine.halt();closeSheet();setPhone(false);for(const [k] of await library.entries('projects'))if(!before.has(k))await library.write(['projects'],s=>s('projects').delete(k));await loadDocument(toDocument(createProject(true),'Afterwards',[]));}
 });
 await test('Clankbox 1.2 · the phone reads well in all themes and sizes, upright, sideways and turned',()=>phonePage(until,async({at,size,drawn,doc,view})=>{
  const wrong=[],q=s=>doc().querySelector(s),all=s=>[...doc().querySelectorAll(s)],box=n=>n.getBoundingClientRect(),mode=()=>doc().documentElement.dataset.phone,seen=n=>n.getClientRects().length>0;
  const look=(where,root)=>{// The buttons of the pages have a word and no outline. So the word has to be readable, and that is the rule for text.
   for(const line of audit(root))if(!line.startsWith('edge')||root===at('dialog'))wrong.push(where+' · '+line);if(doc().documentElement.scrollWidth>view().innerWidth)wrong.push(where+' · wider than the screen');};
  const large=(where,nodes,w,h)=>{for(const n of nodes){const r=box(n);if(r.width&&(r.width<w-.5||r.height<h-.5))wrong.push(where+' · '+(n.id||n.textContent||n.className)+' is '+r.width.toFixed(1)+' × '+r.height.toFixed(1));}};
  const press=(root,word)=>{const b=[...root.querySelectorAll('button')].find(b=>b.textContent.trim()===word&&seen(b));assert(b,'there is no '+word);b.click();};
  assert(mode()==='tall','an upright phone shows '+mode());assert(/^Clankbox \d+\.\d/.test(at('startVersion').textContent)&&!/Phone \d/.test(at('wake').textContent),'the start window says '+at('wake').textContent);
  look('the start window',at('wake'));at('start').click();await until(()=>at('overlay').hidden&&at('playerPlay').textContent.trim()==='Stop','the song after one tap');
  assert(at('playerWords').textContent==='Turn your phone to make beats'&&at('playerTurn').querySelector('button').textContent==='Turn it for me','upright it says '+at('playerTurn').textContent);
  const lamps=()=>at('playerLights').toDataURL(),first=lamps();await until(()=>lamps()!==first,'lights that move with the beat');
  await size(844,390);await until(()=>mode()==='wide'&&q('.padLane i.now')&&at('phonePlay').textContent.trim()==='Stop','the pages, still playing');at('phonePlay').click();
  for(const theme of themeNames){
   useTheme(theme);doc().documentElement.dataset.theme=theme;const most=theme===themeNames[0];
   for(const [w,h] of most?[[390,844],[360,740],[360,640],[320,568]]:[[390,844]]){
    await size(w,h);at('toast').hidden=true;await drawn();look(theme+' '+w+' player',at('phone'));large(w+' player',all('#phonePlayer button'),40,40);
    if(at('phonePlayer').scrollHeight>at('phonePlayer').clientHeight+1&&h>600)wrong.push(w+' player · does not fit');
   }
   for(const [w,h] of most?[[844,390],[844,320],[740,360],[740,300],[667,375],[932,430]]:[[844,390]]){
    await size(w,h);const where=theme+' '+w+'×'+h+' ';
    const page=async name=>{at('ideaTab-'+name).click();at('toast').hidden=true;await drawn();look(where+name,at('phone'));};
    await page('drums');large(where+'drums',all('#ideaTop button,#ideaRail button').filter(b=>!b.closest('#ideaWhat')),39,39);if(all('.padRow').filter(r=>box(r).bottom<=box(at('idea-drums')).bottom+1).length<4)wrong.push(where+' · too few rows');
    at('ideaNew').click();await drawn();look(where+'a new part',at('ideaSheet'));at('ideaNew').click();
    at('ideaTap').click();await drawn();look(where+'Tap it in',at('ideaSheet'));large(where+'Tap it in',all('#ideaSheet button'),39,39);{const r=box(at('ideaPad'));if(r.width<300||r.height<80)wrong.push(where+' · the button for taps is '+Math.round(r.width)+' × '+Math.round(r.height));if(at('ideaSheet').scrollHeight>at('ideaSheet').clientHeight+1)wrong.push(where+' · Tap it in does not fit');}
    at('ideaPad').dispatchEvent(new (view().PointerEvent)('pointerdown',{bubbles:true,cancelable:true,button:0}));await until(()=>!at('ideaSheet').querySelector('button:disabled'),'the tap in its box');await drawn();look(where+'after a tap',at('ideaSheet'));press(at('ideaSheet'),'Start over');press(at('ideaSheet'),'Done');if(at('phonePlay').textContent.trim()==='Stop')at('phonePlay').click();
    at('ideaMenu').click();await drawn();look(where+'menu',at('ideaSheet'));press(at('ideaSheet'),'Mix');await drawn();look(where+'mix',at('ideaSheet'));press(at('ideaSheet'),'Done');at('ideaCloser').click();await drawn();look(where+'looking closer',at('phone'));if(q('.padLane').children.length!==8)wrong.push(where+' · looking closer shows '+q('.padLane').children.length);at('ideaCloser').click();at('ideaMenu').click();press(at('ideaSheet'),'Drum kit');await drawn();look(where+'drum kit',at('ideaSheet'));large(where+'drum kit',all('#ideaSheet button'),39,39);press(at('ideaSheet'),'Done');
    q('.padName').click();await drawn();look(where+'a drum sound',at('ideaSheet'));press(at('ideaSheet'),'Done');
    await page('melody');at('ideaSound').click();await drawn();look(where+'a melody sound',at('ideaSheet'));press(at('ideaSheet'),'Done');at('ideaParts').click();await drawn();look(where+'the parts',at('ideaSheet'));at('ideaParts').click();
    await page('song');q('.ideaBlock').click();await drawn();look(where+'a chosen part',at('phone'));q('.ideaBlock').click();await drawn();at('ideaAdd').click();await drawn();look(where+'what comes next',at('ideaSheet'));at('ideaAdd').click();
    at('phoneShare').click();await until(()=>at('dialog').open&&!at('dialogFoot').lastChild.disabled,'the link');look(where+'Share',at('dialog'));at('dialog').close();
    at('openProject').click();await until(()=>at('dialog').open&&/Example songs/.test(at('content').textContent),'My songs');await drawn();look(where+'My songs',at('dialog'));assert(at('dialogTitle').textContent==='My songs'&&!/drop|JSON|Project/.test(at('content').textContent),'My songs says '+at('content').textContent);at('dialog').close();
    at('ideaTab-drums').click();[...all('#ideaTop button')].find(b=>b.textContent==='Show me how').click();await drawn();look(where+'the questions',at('ideaSheet'));large(where+'the questions',all('#ideaSheet button'),39,39);press(at('ideaSheet'),'Everything, step by step');await until(()=>at('ideaTip'),'Show me how');look(where+'Show me how',at('ideaTip'));press(at('ideaTip'),'Stop');
   }
  }
  // Turned by the button, on a phone that does not turn the page. The same pages, a quarter turn to the right.
  for(const [w,h] of [[390,844],[390,664],[360,640]]){
   await size(w,h);await drawn();at('playerTurn').querySelector('button').click();at('ideaTab-drums').click();await drawn();const where=w+' × '+h+' turned';
   assert(mode()==='wide'&&at('phone').offsetWidth===h&&at('phone').offsetHeight===w,where+': '+at('phone').offsetWidth+' × '+at('phone').offsetHeight);
   for(const n of all('#phoneDesk button')){const r=box(n);if(r.width&&!n.closest('.phoneView,#ideaWhat')&&(r.left<-1||r.top<-1||r.right>w+1||r.bottom>h+1))wrong.push(where+' · '+(n.id||n.title)+' leaves the screen');}
   const [a,b]=[...q('.padLane').children].slice(0,2).map(box);if(b.top<=a.top||Math.abs(b.left-a.left)>1)wrong.push(where+' · the boxes do not go down the page');
   at('phoneShare').click();await until(()=>at('dialog').open&&!at('dialogFoot').lastChild.disabled,'the link');const d=box(at('dialog'));if(d.height<d.width||d.left<0||d.top<0||d.right>w||d.bottom>h)wrong.push(where+' · Share stands at '+[d.left,d.top,d.width,d.height].map(Math.round));at('dialog').close();
   at('ideaMenu').click();await drawn();press(at('ideaSheet'),'Turn it back');await drawn();assert(mode()==='tall','it does not turn back');
  }
  assert(!wrong.length,wrong.length+' · '+[...new Set(wrong)].slice(0,60).join(' | '));
 }));
}
