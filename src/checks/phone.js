// Clankbox 1.1, stage 2: the phone screen. test/phone.mjs adds real touches at real sizes.
import nightStocker from '../songs/Night Stocker.json';
import {SIGNATURE_MAX} from '../core/limits.js';
import {Project,barSize,createProject,makeChannel,makePattern,patternClip,pianoNote,toDocument} from '../core/project.js';
import {colors,themeNames,useTheme} from '../theme.js';
import {engine} from '../engine/audio-engine.js';
import {$} from '../ui/dom.js';
import {drawPhone,setPhone,touchPhone} from '../ui/phone.js';
import {projectDocument,showProjects} from '../ui/projects.js';
import {library} from '../storage/library.js';
import {bigSong} from './big-song.js';
import {audit} from './audit.js';
import {firstVisitor} from './shipped-page.js';

// The shipped page as a phone sees it: a frame of that size that says it is touched with fingers.
async function phonePage(until,use){
 const frame=document.createElement('iframe'),key='clankerstudio.dock.theme',kept=localStorage.getItem(key);
 const says=document.createElement('script');says.textContent="{const real=matchMedia.bind(window);window.matchMedia=q=>q==='(pointer:coarse)'?{matches:true,addEventListener(){}}:real(q);for(const [k,of] of [['width','innerWidth'],['height','innerHeight']])Object.defineProperty(screen,k,{configurable:true,get:()=>window[of]});}";
 const at=id=>frame.contentDocument.getElementById(id),drawn=async()=>{for(let i=0;i<4;i++)await new Promise(ok=>frame.contentWindow.requestAnimationFrame(ok));};
 const size=async(w,h)=>{frame.style.width=w+'px';frame.style.height=h+'px';await drawn();};
 frame.style.cssText='position:fixed;left:0;top:0;z-index:99;border:0;width:390px;height:844px;visibility:visible';const back=await firstVisitor();
 try{
  frame.srcdoc=(await (await fetch('index.html')).text()).replace('<head>',()=>'<head>'+says.outerHTML);document.body.append(frame);
  await until(()=>at('phonePlayer')&&at('projectName').textContent==='Night Stocker'&&frame.contentWindow.getComputedStyle(at('phone')).visibility==='visible','the phone screen in a frame',20000);await frame.contentDocument.fonts.ready;
  await use({at,size,drawn,doc:()=>frame.contentDocument,view:()=>frame.contentWindow});
 }finally{frame.remove();await back();useTheme(themeNames[0]);if(kept===null)localStorage.removeItem(key);else localStorage.setItem(key,kept);}
}
export async function phoneChecks({test,assert,until,nap,loadDocument}){
 const text=()=>JSON.stringify({...projectDocument('Same'),savedBy:''}),rows=()=>[...$('phone-beat').querySelectorAll('.phoneRow')],steps=row=>[...row.querySelectorAll('.phoneStep')];
 const tab=name=>{$('phoneTabs').querySelector('[data-tab='+name+']').click();drawPhone();},pick=id=>{$('phonePick').value=String(id);$('phonePick').dispatchEvent(new Event('change'));drawPhone();};
 const undo=()=>$('phone').querySelector('[data-history=Undo]').click();
 const phone=(name,use)=>test('Clankbox 1.1 · '+name,async()=>{try{await use();}finally{engine.halt();if($('dialog').open)$('dialog').close();setPhone(false);Project.record=false;await loadDocument(toDocument(createProject(true),'Afterwards',[]));}});

 await phone('on a phone the largest songs keep everything that it does not show',async()=>{
  const mixed=createProject();mixed.patterns[0].notes[mixed.channels[0].id].push(pianoNote(60,3,2));mixed.numerator=7;mixed.denominator=8;mixed.channels[1].solo=true;
  for(const [name,doc] of [['the big song',toDocument(bigSong(),'Big',[])],['Night Stocker',JSON.parse(nightStocker)],['mixed',toDocument(mixed,'Mixed',[])]]){
   await loadDocument(JSON.parse(JSON.stringify(doc)));const shown=Project.pattern,before=text();setPhone(true);drawPhone();
   assert(!$('phone').hidden&&getComputedStyle($('studio')).display==='none'&&rows().length===Project.channels.length,name+': not the phone screen');
   for(const p of Project.patterns.slice(0,3)){
    pick(p.id);let seen=0;const pages=()=>[...$('phoneBars').querySelectorAll('[data-bar]')];
    for(let n=0;n<40;n++){
     rows().forEach((row,k)=>{const c=Project.channels[k];for(const b of steps(row)){const s=p.tracks[c.id][Number(b.dataset.i)];if(b.classList.contains('active')!==s.on)throw Error(name+': '+c.name+' shows another step '+b.dataset.i);if(!k)seen++;}});
     const next=pages().find(b=>Number(b.dataset.bar)===n+1)??$('phoneBars').querySelector('[title="Later bars"]');if(!next||(n+1)*Math.max(barSize(),8)>=p.length)break;next.click();drawPhone();
    }
    assert(!steps(rows()[0]).length||seen===p.length,name+', '+p.name+': '+seen+' of '+p.length+' steps can be seen');
   }
   tab('notes');for(const o of [...$('phoneChannel').options].slice(0,40)){$('phoneChannel').value=o.value;$('phoneChannel').dispatchEvent(new Event('change'));drawPhone();}
   tab('song');tab('beat');pick(shown);
   assert(text()===before,name+': looking around changed the song');
   // One step more, and nothing else.
   const k=Project.channels.findIndex((c,i)=>steps(rows()[i]).length),c=Project.channels[k],cell=steps(rows()[k])[5],p=Project.patterns.find(q=>q.id===shown),i=Number(cell.dataset.i),was=p.tracks[c.id][i].on;
   cell.click();drawPhone();assert(p.tracks[c.id][i].on===!was&&steps(rows()[k])[5].classList.contains('active')===!was,name+': a tap sets no step');
   // The pattern on the screen repeats from then on, so Song became Pattern.
   const {mode,pattern,loop}=JSON.parse(before).project,same=()=>{const now=JSON.parse(text());Object.assign(now.project,{mode,pattern,loop});return JSON.stringify(now);};
   p.tracks[c.id][i].on=was;assert(Project.mode==='pat'&&same()===before,name+': a tap changed something else');p.tracks[c.id][i].on=!was;
   undo();drawPhone();assert(same()===before&&steps(rows()[k])[5].classList.contains('active')===was,name+': Undo leaves something');
   setPhone(false);assert(same()===before&&!$('studio').hidden&&$('rows').children.length===Project.channels.length,name+': back on the big screen');
  }
 });
 await phone('on a phone every time signature shows all of its steps in rows that fit',async()=>{
  setPhone(true);
  for(const [top,bottom] of [[4,4],[3,4],[5,4],[7,8],[6,8],[12,8],[1,16],[5,16],[SIGNATURE_MAX,4]])for(const length of [16,256]){
   const p=createProject(true);p.numerator=top;p.denominator=bottom;p.patterns[0]=makePattern('Long',p.channels,length);p.pattern=p.patterns[0].id;await loadDocument(toDocument(p,'Odd',[]));drawPhone();
   const row=rows()[0],list=row.parentNode,cells=steps(row),box=row.querySelector('.phoneLane').getBoundingClientRect(),name=top+'/'+bottom+', '+length+' steps';
   assert(cells.length===Math.min(length,barSize()*Math.ceil(8/barSize())),name+': '+cells.length+' steps');
   for(const b of cells){const r=b.getBoundingClientRect();assert(r.height>=27&&r.top>=box.top-1&&r.bottom<=box.bottom+1&&r.right<=box.right+1,name+': step '+b.dataset.i+' is '+r.height+' high or outside its row');}
   assert(list.scrollWidth<=list.clientWidth+1,name+': wider than the screen');
   const lines=new Set(cells.map(b=>b.offsetTop)).size;assert(row.getBoundingClientRect().height<=lines*45,name+': '+lines+' lines in a row of '+row.getBoundingClientRect().height+' px');
  }
 });
 await phone('on a phone volume, mute, tempo, how hard a step hits and the pattern are one edit each',async()=>{
  const p=createProject(true);p.patterns.push({...structuredClone(p.patterns[0]),id:90001,name:'Second'});await loadDocument(toDocument(p,'Edits',[]));setPhone(true);drawPhone();
  const edits=()=>Project.history.past.length,c=Project.channels[1],row=()=>rows()[1];
  row().querySelector('.phoneName').click();drawPhone();assert(row().classList.contains('chosen')&&$('phoneBar').textContent.startsWith(c.name),'the name does not choose the channel');
  let n=edits();const slider=$('phoneVolume');for(const v of [.3,.4,.5]){slider.value=v;slider.dispatchEvent(new Event('input'));}slider.dispatchEvent(new Event('change'));assert(c.volume===.5&&edits()===n+1,'volume '+c.volume+', edits '+(edits()-n));
  row().querySelector('.phoneMute').click();drawPhone();assert(c.mute&&row().classList.contains('silent')&&$('phoneMute').classList.contains('on')&&edits()===n+2,'mute');
  $('phoneTempo').value=133;$('phoneTempo').dispatchEvent(new Event('change'));assert(Project.tempo===133&&edits()===n+3,'tempo');
  const cell=steps(row())[2],r=cell.getBoundingClientRect(),point=(type,y)=>cell.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:5,button:0,clientX:r.left+9,clientY:r.top+y}));
  n=edits();point('pointerdown',20);await nap(480);assert(!$('tip').hidden,'a long press shows no value');point('pointermove',80);point('pointermove',50);point('pointerup',50);await nap(60);cell.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1}));await nap(30);
  const step=Project.patterns[0].tracks[c.id][2];assert(step.on&&Math.abs(step.velocity-(.85-30/150))<.011&&$('tip').hidden,'the step is '+JSON.stringify(step));undo();assert(!Project.patterns[0].tracks[c.id][2].on&&edits()===n,'one Undo does not take the step back');
  // A finger that moves first scrolls the list.
  point('pointerdown',20);point('pointermove',60);await nap(480);assert($('tip').hidden&&edits()===n,'a swipe sets a step');point('pointerup',60);
  pick(90001);steps(row())[0].click();assert(Project.patterns[1].tracks[c.id][0].on&&!Project.patterns[0].tracks[c.id][0].on,'the step went into another pattern');
 });
 await phone('live · on a phone Record writes what the keys play into the pattern on the screen, and the song list plays from a place',async()=>{
  const p=createProject(true),synth=p.channels.find(c=>c.type==='synth');p.patterns.push({...structuredClone(p.patterns[0]),id:90001,name:'Second'});p.playlist.clips=[patternClip(p.patterns[0],0,0),patternClip(p.patterns[1],0,16),patternClip(p.patterns[0],1,16)];p.mode='song';
  await loadDocument(toDocument(p,'Take',[]));setPhone(true);drawPhone();
  tab('song');const clips=[...$('phoneSong').children].map(b=>b.textContent);assert(clips.join('|')==='1Pattern 11 bar|2Pattern 1 + Second1 bar'||clips.join('|')==='1Pattern 11 bar|2Second + Pattern 11 bar','the list says '+clips.join('|'));
  $('phoneSong').children[1].click();await until(()=>engine.playing,'playing');await nap(120);let at=engine.at(engine.ctx.currentTime)%32;assert(at>=15.5&&at<20,'it plays at '+at);engine.halt();
  pick(90001);tab('notes');$('phoneChannel').value=synth.id;$('phoneChannel').dispatchEvent(new Event('change'));drawPhone();
  const keys=[...$('phoneKeys').children];assert(keys.length===21&&keys.every(k=>k.dataset.pitch),'keys '+keys.length);
  $('phoneRecord').click();await until(()=>engine.playing&&Project.record,'recording');assert(Project.mode==='pat'&&Project.pattern===90001,'it records into '+Project.pattern);await until(()=>engine.at(engine.ctx.currentTime)>1,'the first step');
  const key=keys[8],press=type=>key.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:1,button:0}));key.setPointerCapture=()=>{};
  press('pointerdown');await nap(150);assert(key.classList.contains('down'),'the key does not light');press('pointerup');$('phoneRecord').click();$('phonePlay').click();
  const made=Project.patterns[1].notes[synth.id];assert(made.length===1&&made[0].key===Number(key.dataset.pitch)&&!Project.patterns[0].notes[synth.id].length,'recorded '+JSON.stringify(made));
 });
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
 await test('Clankbox 1.1 · on its side a phone shows the rows without scrolling, upright it plays, and all of it reads well in all themes',()=>phonePage(until,async({at,size,drawn,doc,view})=>{
  const wrong=[],q=s=>doc().querySelector(s),all=s=>[...doc().querySelectorAll(s)],box=n=>n.getBoundingClientRect(),mode=()=>doc().documentElement.dataset.phone;
  const look=(where,root)=>{for(const line of audit(root))if(!(line.startsWith('icon without tooltip')&&line.includes('phoneStep')))wrong.push(where+' · '+line);if(doc().documentElement.scrollWidth>view().innerWidth)wrong.push(where+' · wider than the screen');};
  const large=(where,nodes,w,h)=>{for(const n of nodes){const r=box(n);if(r.width&&(r.width<w||r.height<h))wrong.push(where+' · '+(n.id||n.title||n.className)+' is '+r.width.toFixed(1)+' × '+r.height.toFixed(1));}};
  assert(mode()==='tall','an upright phone shows '+mode());
  // Another check may have left a song to go on with.
  assert((at('goOn').hidden?/Tap to play/.test(at('start').textContent):/^Continue “/.test(at('goOn').textContent)&&at('start').textContent.endsWith('Start with the example'))&&!/Space|Click/.test(at('wake').textContent),'the start screen says '+at('wake').textContent);
  look('the start screen',at('wake'));at('start').click();await until(()=>at('overlay').hidden&&at('playerPlay').textContent.trim()==='Stop','the song after one tap');
  const lamps=()=>at('playerLights').toDataURL(),first=lamps();await until(()=>lamps()!==first,'lights that move with the beat');
  // Turned while it plays.
  await size(844,390);await until(()=>mode()==='wide'&&q('.phoneStep.now')&&at('phonePlay').textContent.trim()==='Stop','the instrument, still playing');at('phonePlay').click();
  const page=name=>at('phoneTabs').querySelector('[data-tab='+name+']').click();
  for(const theme of themeNames){
   useTheme(theme);doc().documentElement.dataset.theme=theme;const most=theme===themeNames[0];
   for(const [w,h] of most?[[390,844],[360,740],[320,568]]:[[390,844]]){
    await size(w,h);at('toast').hidden=true;await drawn();look(theme+' '+w+' player',at('phone'));large(w+' player',all('#phonePlayer button'),40,40);
    if(at('phonePlayer').scrollHeight>at('phonePlayer').clientHeight+1&&h>700)wrong.push(w+' player · does not fit');
   }
   for(const [w,h] of most?[[844,390],[844,320],[740,360],[740,300],[667,375],[932,430]]:[[844,390]]){
    await size(w,h);
    for(const name of ['beat','notes','song']){
     page(name);at('toast').hidden=true;await drawn();const where=theme+' '+w+' '+name;look(where,at('phone'));
     large(where,all('#phoneDesk :is(button,select,input):not(.phoneStep,.phoneName,.phoneMute,.phoneNotes,.phoneKey)'),30,h<350?28:34);large(where,all('.phoneStep'),29,h<350?28:27);large(where,all('.phoneKey'),40,h<350?36:40);
     if(name==='beat'){
      const list=at('phone-beat'),b=box(list),full=all('.phoneRow').filter(r=>box(r).bottom<=b.bottom+1).length;
      if(full<(h===390||h===430?9:7))wrong.push(where+' · '+full+' rows');
      if(!at('phoneCopy').innerText.includes('Copy bar')&&w>700)wrong.push(where+' · Copy bar has no name');
      if(full<9&&!all('.phoneRow').some(r=>box(r).top<b.bottom-6&&box(r).bottom>b.bottom+6))wrong.push(where+' · nothing shows that there are more rows');
     }
     if(name==='beat'&&w!==932){
      const next=async view=>{at('phoneZoom').click();await drawn();look(where+' '+view,at('phone'));if(at('phoneZoom').dataset.view!==view)wrong.push(where+' · the button shows '+at('phoneZoom').dataset.view);return all('.phoneRow').filter(r=>box(r).bottom<=box(at('phone-beat')).bottom+1).length;};
      const close=await next('close');if(close<3||close>5||q('.phoneRow').querySelectorAll('.phoneStep').length!==8)wrong.push(where+' · Close has '+close+' rows');large(where+' close',all('.phoneStep'),56,56);
      const whole=await next('whole');if(whole<(h===390||h===430?9:7)||all('.phoneStep').length)wrong.push(where+' · Whole pattern has '+whole+' rows');await next('normal');
     }
     if(name==='notes'&&(at('phoneKeys').children.length<14||box(at('phonePicture')).height<34))wrong.push(where+' · '+at('phoneKeys').children.length+' keys, a picture of '+box(at('phonePicture')).height);
    }
    at('copyLink').click();await until(()=>at('dialog').open&&!at('dialogFoot').lastChild.disabled,'the link');look(theme+' '+w+' Copy link',at('dialog'));at('dialog').close();
   }
  }
  // Turned by the button, on the page of a phone that does not turn. The same instrument, a quarter turn to the right.
  for(const [w,h] of [[390,844],[390,664],[360,640]]){
   await size(w,h);await drawn();[...at('playerTurn').querySelectorAll('button')][0].click();page('beat');await drawn();const where=w+' × '+h+' turned';
   assert(mode()==='wide'&&at('phone').offsetWidth===h&&at('phone').offsetHeight===w,where+': '+at('phone').offsetWidth+' × '+at('phone').offsetHeight);
   for(const n of all('#phoneDesk button,#phoneDesk select')){const r=box(n);if(r.width&&!n.closest('.phoneView')&&(r.left<-1||r.top<-1||r.right>w+1||r.bottom>h+1))wrong.push(where+' · '+(n.id||n.title)+' leaves the screen');}
   const [a,b]=all('.phoneStep').slice(0,2).map(box);if(b.top<=a.top||Math.abs(b.left-a.left)>1)wrong.push(where+' · the steps do not go down the page');
   const full=all('.phoneRow').filter(r=>box(r).left>=box(at('phone-beat')).left-1).length;if(full<(w===390?9:7))wrong.push(where+' · '+full+' rows');
   at('copyLink').click();await until(()=>at('dialog').open&&!at('dialogFoot').lastChild.disabled,'the link');const d=box(at('dialog'));if(d.height<d.width||d.left<0||d.top<0||d.right>w||d.bottom>h)wrong.push(where+' · Copy link stands at '+[d.left,d.top,d.width,d.height].map(Math.round));at('dialog').close();
   at('phoneBack').click();await drawn();assert(mode()==='tall','it does not turn back');
  }
  assert(!wrong.length,wrong.length+' · '+[...new Set(wrong)].slice(0,60).join(' | '));
 }));
}
