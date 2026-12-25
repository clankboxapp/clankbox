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
import {drawPhone,firstBeat,setPhone} from '../ui/phone.js';
import {go,openSheet,closeSheet} from '../ui/phone-pages.js';
import {projectDocument,showProjects} from '../ui/projects.js';
import {bigSong} from './big-song.js';
import {audit} from './audit.js';
import {firstVisitor} from './shipped-page.js';

const nightStocker=JSON.parse(nightText),lockedSong=JSON.parse(lockedText);
// The shipped page as a phone sees it: a frame of that size that says it is touched with fingers.
async function phonePage(until,use){
 const frame=document.createElement('iframe'),key='clankerstudio.dock.theme',kept=localStorage.getItem(key);
 const says=document.createElement('script');says.textContent="{const real=matchMedia.bind(window);window.matchMedia=q=>q==='(pointer:coarse)'?{matches:true,addEventListener(){}}:real(q);for(const [k,of] of [['width','innerWidth'],['height','innerHeight']])Object.defineProperty(screen,k,{configurable:true,get:()=>window[of]});}";
 const at=id=>frame.contentDocument.getElementById(id),drawn=async()=>{for(let i=0;i<4;i++)await new Promise(ok=>frame.contentWindow.requestAnimationFrame(ok));};
 const size=async(w,h)=>{frame.style.width=w+'px';frame.style.height=h+'px';await drawn();};
 frame.style.cssText='position:fixed;left:0;top:0;z-index:99;border:0;width:390px;height:844px;visibility:visible';const back=await firstVisitor();
 try{
  frame.srcdoc=(await (await fetch('index.html')).text()).replace('<head>',()=>'<head>'+says.outerHTML);document.body.append(frame);
  await until(()=>at('phonePlayer')&&at('projectName').textContent==='First beat'&&frame.contentWindow.getComputedStyle(at('phone')).visibility==='visible','the phone screen in a frame',20000);await frame.contentDocument.fonts.ready;
  await use({at,size,drawn,doc:()=>frame.contentDocument,view:()=>frame.contentWindow});
 }finally{frame.remove();await back();useTheme(themeNames[0]);if(kept===null)localStorage.removeItem(key);else localStorage.setItem(key,kept);}
}
// A small speaker plays hardly anything below 450 Hz. Two filters in a row, and then the loudest 50 ms in dB.
function onPhone(x,rate){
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
    for(const w of ['menu','mix','add','new','parts']){openSheet(w);drawPhone();}closeSheet();same('the small windows');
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
 await test('Clankbox 1.2 · the phone reads well in all themes and sizes, upright, sideways and turned',()=>phonePage(until,async({at,size,drawn,doc,view})=>{
  const wrong=[],q=s=>doc().querySelector(s),all=s=>[...doc().querySelectorAll(s)],box=n=>n.getBoundingClientRect(),mode=()=>doc().documentElement.dataset.phone,seen=n=>n.getClientRects().length>0;
  const look=(where,root)=>{// The buttons of the pages have a word and no outline. So the word has to be readable, and that is the rule for text.
   for(const line of audit(root))if(!line.startsWith('edge')||root===at('dialog'))wrong.push(where+' · '+line);if(doc().documentElement.scrollWidth>view().innerWidth)wrong.push(where+' · wider than the screen');};
  const large=(where,nodes,w,h)=>{for(const n of nodes){const r=box(n);if(r.width&&(r.width<w-.5||r.height<h-.5))wrong.push(where+' · '+(n.id||n.textContent||n.className)+' is '+r.width.toFixed(1)+' × '+r.height.toFixed(1));}};
  const press=(root,word)=>{const b=[...root.querySelectorAll('button')].find(b=>b.textContent.trim()===word&&seen(b));assert(b,'there is no '+word);b.click();};
  assert(mode()==='tall','an upright phone shows '+mode());assert(/^Clankbox 1\.2/.test(at('startVersion').textContent)&&!/Phone \d/.test(at('wake').textContent),'the start window says '+at('wake').textContent);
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
    at('ideaMenu').click();await drawn();look(where+'menu',at('ideaSheet'));press(at('ideaSheet'),'Mix');await drawn();look(where+'mix',at('ideaSheet'));press(at('ideaSheet'),'Done');
    q('.padName').click();await drawn();look(where+'a drum sound',at('ideaSheet'));press(at('ideaSheet'),'Done');
    await page('melody');at('ideaSound').click();await drawn();look(where+'a melody sound',at('ideaSheet'));press(at('ideaSheet'),'Done');at('ideaParts').click();await drawn();look(where+'the parts',at('ideaSheet'));at('ideaParts').click();
    await page('song');q('.ideaBlock').click();await drawn();look(where+'a chosen part',at('phone'));q('.ideaBlock').click();await drawn();at('ideaAdd').click();await drawn();look(where+'what comes next',at('ideaSheet'));at('ideaAdd').click();
    at('phoneShare').click();await until(()=>at('dialog').open&&!at('dialogFoot').lastChild.disabled,'the link');look(where+'Share',at('dialog'));at('dialog').close();
    at('openProject').click();await until(()=>at('dialog').open&&/Example songs/.test(at('content').textContent),'My songs');await drawn();look(where+'My songs',at('dialog'));assert(at('dialogTitle').textContent==='My songs'&&!/drop|JSON|Project/.test(at('content').textContent),'My songs says '+at('content').textContent);at('dialog').close();
    at('ideaTab-drums').click();[...all('#ideaTop button')].find(b=>b.textContent==='Show me how').click();await until(()=>at('ideaTip'),'Show me how');look(where+'Show me how',at('ideaTip'));press(at('ideaTip'),'Stop');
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
