// Phase 27: the look. The shipped page is opened in a frame of exactly the size
// under test, so the checks see the same page as a window of that size.
import {Project,createProject,makeChannel,toDocument} from '../core/project.js';
import {instrumentRegistry} from '../core/registry.js';
import {channelColors,colors,contrast} from '../theme.js';
import {$} from '../ui/dom.js';
import {audit} from './audit.js';
import {firstPicture,firstVisitor} from './shipped-page.js';

// Window sizes, and the same ones at 125% scaling, where the page has fewer pixels.
const sizes=[[1366,768],[1366,640],[1600,900],[1920,1080]],scaled=sizes.map(([w,h])=>[Math.floor(w/1.25),Math.floor(h/1.25)]);

export async function lookChecks({test,assert,nap,until,log,loadDocument}){
 let frame=null,back=null;
 const doc=()=>frame.contentDocument,at=id=>doc().getElementById(id),frames=()=>new Promise(ok=>frame.contentWindow.requestAnimationFrame(()=>frame.contentWindow.requestAnimationFrame(ok)));
 async function open(){
  back=await firstVisitor();frame=document.createElement('iframe');frame.style.cssText='position:fixed;left:0;top:0;z-index:99;border:0;width:1366px;height:768px;visibility:visible';
  localStorage.removeItem('clankerstudio.dock');frame.src='index.html';document.body.append(frame);
  await until(()=>doc()?.getElementById('rows')?.children.length&&firstPicture(doc()),'the app in a frame',20000);
  // As a user does it: windows of instruments need the audio engine.
  at('start').click();await until(()=>at('overlay').hidden,'audio in the frame');await doc().fonts.ready;
 }
 const close=async()=>{frame?.remove();frame=null;await back?.();back=null;localStorage.removeItem('clankerstudio.dock');};
 const pane=async id=>{if(!at(id).classList.contains('on'))at(id).click();await frames();};
 async function split(first,second){
  at('layoutSwitch').click();const [mode,a,b]=at('content').querySelectorAll('select');
  mode.value=second?'rows':'single';mode.onchange();a.value=first;if(second)b.value=second;
  at('dialogFoot').lastChild.click();await frames();
 }
 const leave=async()=>{at('closeDialog').click();await frames();};
 // Every place a user works in. Each brings the page there and says what to read.
 const places={
  'split view':async()=>{await split('rack','roll');return 'studio';},
  'Beat Grid and step graph':async()=>{await split('rack');return 'dock';},
  Timeline:async()=>{await pane('viewPlaylist');return 'arrange';},
  Mixer:async()=>{await pane('viewMixer');return 'mixer';},
  'Mixer beside the Beat Grid':async()=>{await split('rack','mixer');return 'dock';},
  'live keys':async()=>{await split('rack','roll');at('viewLive').click();await frames();return 'studio';},
  'Panel layout':async()=>{at('viewLive').click();at('layoutSwitch').click();await frames();return 'dialog';},
  Export:async()=>{await leave();at('exportNow').click();await frames();return 'dialog';},
  Help:async()=>{await leave();at('help').click();await frames();return 'dialog';},
  'Triple Osc':async()=>{await leave();at('add').click();[...at('content').querySelectorAll('.fxResults button')].find(b=>b.textContent.startsWith('Triple Osc')).click();await frames();return 'dialog';},
  'the end':async()=>{await leave();at('undo')?.click();await split('rack');return 'dock';}
 };
 await test('Phase 27 · nothing is cut off, covered or hard to read at any window size',async()=>{
  const wrong=[];await open();
  try{
   for(const [w,h] of [...sizes,...scaled]){
    frame.style.width=w+'px';frame.style.height=h+'px';await frames();await frames();
    for(const [name,go] of Object.entries(places)){
     const root=at(await go());for(const x of audit(root))wrong.push(w+' × '+h+' '+name+': '+x);
     // A style that hides too much takes a control away without a word.
     for(const n of root.querySelectorAll('button[id],select[id],input[id],canvas[id]'))if(!n.closest('[hidden]')&&!n.getClientRects().length)wrong.push(w+' × '+h+' '+name+': gone · #'+n.id);
    }
   }
   // The check itself: a button that sticks out and a dim text are found.
   const probe=doc().createElement('button');probe.textContent='Probe';probe.style.cssText='flex:none;width:2000px;color:'+colors.line;at('newProject').after(probe);
   const seen=audit(at('studio')).join();probe.remove();assert(/row too wide/.test(seen)&&/text \d/.test(seen),'the probe was not found: '+seen);
  }finally{await close();}
  assert(!wrong.length,wrong.length+' findings: '+[...new Set(wrong)].slice(0,12).join(' | '));
 });
 await test('Phase 27 · all nine channels of a new song show at 1366 × 768 in split view',async()=>{
  await open();
  try{
   await split('rack','roll');const box=at('rackScroller').getBoundingClientRect(),rows=[...at('rows').children].map(r=>r.getBoundingClientRect());
   assert(rows.length===9&&rows.every(r=>r.top>=box.top&&r.bottom<=box.bottom+.5),'rows end at '+rows.at(-1).bottom+', the box at '+box.bottom);
   assert(at('pianoCanvas').clientHeight>100,'the Piano Roll has '+at('pianoCanvas').clientHeight+' px left');
  }finally{await close();}
 });
 await test('Phase 27 · unsaved, faulty, muted, lost and disabled things can still be read and told apart without colour',async()=>{
  await open();
  try{
   const row=at('rows').children[0],style=n=>frame.contentWindow.getComputedStyle(n),found=[];
   const see=(name,root)=>{for(const x of audit(root,{geometry:false}))found.push(name+': '+x);};
   at('saveNow').classList.add('unsaved');see('unsaved',at('studio'));assert(frame.contentWindow.getComputedStyle(at('saveNow'),'::after').content!=='none','no dot for unsaved');
   at('saveNow').classList.replace('unsaved','requested');see('requested',at('studio'));at('saveNow').classList.remove('requested');
   row.querySelector('.mute').click();await frames();see('muted',at('rack'));assert(style(at('rows').children[0].querySelector('.name')).textDecorationLine==='line-through','a muted name looks like any other');
   at('rows').children[1].querySelector('.channel').classList.add('lost');see('lost',at('rack'));
   for(const id of ['limiter','record'])at(id).classList.add(id==='limiter'?'fault':'on');see('fault and recording',at('studio'));
   assert(style(at('record').querySelector('.said')).display!=='none','recording says nothing');
   at('storageNotice').hidden=false;if(!at('storageNotice').textContent.trim())at('storageNotice').textContent='Storage is almost full';see('notice',at('storageNotice'));
   for(const n of ['quantize','pat','play'])if(at(n)){at(n).disabled=true;assert(style(at(n)).borderTopStyle==='dashed',n+' looks enabled');at(n).disabled=false;}
   see('disabled',at('studio'));
   for(const cls of ['danger','primary','warning','infoLine']){const n=doc().createElement(cls==='danger'||cls==='primary'?'button':'p');n.className=cls;n.textContent='Words';n.title='Words';at('rack').append(n);see(cls,at('rack'));n.remove();}
   assert(!found.length,[...new Set(found)].slice(0,8).join(' | '));
  }finally{await close();}
 });
 await test('Phase 27 · keyboard focus shows on every kind of control',async()=>{
  await open();
  try{
   const wrong=[],kinds=new Set();
   for(const go of ['split view','Timeline','Mixer','live keys'])for(const n of at(await places[go]()).querySelectorAll('button,select,input,textarea,[tabindex="0"]')){
    const kind=n.tagName+(n.type??'')+n.className.toString().replace(/ (on|selected|current|active|used)\b/g,'')+(n.closest('.panel')?.id??'');
    if(kinds.has(kind)||n.disabled||!n.getClientRects().length)continue;kinds.add(kind);
    n.focus({focusVisible:true,preventScroll:true});if(doc().activeElement!==n||!n.matches(':focus-visible'))continue;
    // A tick box drawn as a switch and the search box show the ring around their frame.
    const ring=[n,n.closest('label.switch'),n.closest('#searchBox')].filter(Boolean).map(x=>frame.contentWindow.getComputedStyle(x)).some(s=>s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>=2);
    if(!ring)wrong.push(kind);
   }
   log('Phase 27 kinds of control with keyboard focus',kinds.size);
   assert(kinds.size>40&&!wrong.length,kinds.size+' kinds, without a ring: '+wrong.join(', '));
  }finally{await close();}
 });
 await test('Phase 27 · the glow switch works at once, is remembered in the browser and is not in the song',async()=>{
  const html=()=>doc().documentElement,shadow=()=>frame.contentWindow.getComputedStyle(at('pat')).boxShadow,key='clankerstudio.dock.glow',before=localStorage.getItem(key);
  const flip=async()=>{at('layoutSwitch').click();const box=at('content').querySelector('input[type=checkbox]');box.click();await leave();return box.checked;};
  try{
   localStorage.removeItem(key);await open();at('pat').classList.add('on');
   assert(html().dataset.glow==='on'&&shadow()!=='none','no glow at first '+shadow());
   const song=JSON.stringify(Project);assert(await flip()===false&&html().dataset.glow==='off'&&shadow()==='none','still glowing '+shadow());
   assert(JSON.stringify(Project)===song&&!/glow/i.test(song),'the song changed');
   await close();await open();at('pat').classList.add('on');assert(shadow()==='none','forgotten after a restart');
   assert(await flip()===true&&shadow()!=='none','does not come back');
   // Reduced motion: the rule comes after the switch, so it wins.
   const rules=[...doc().styleSheets].flatMap(s=>[...s.cssRules]),less=rules.findIndex(r=>/prefers-reduced-motion/.test(r.conditionText??''));
   assert(less>=0&&/--lit: *none/.test(rules[less].cssText)&&rules.findLastIndex(r=>/data-glow/.test(r.selectorText??''))<less,'reduced motion does not end the glow');
  }finally{await close();if(before===null)localStorage.removeItem(key);else localStorage.setItem(key,before);}
 });
 await test('Phase 27 · new channels take the new colours and a saved song keeps its own',async()=>{
  const own=new Set(Object.values(channelColors)),blank=createProject(true);
  assert(blank.channels.length===9&&blank.channels.every(c=>own.has(c.color))&&blank.mixer.every(s=>own.has(s.color))&&blank.playlist.tracks.every(t=>own.has(t.color))&&own.has(blank.patterns[0].color),'an old colour in a new song');
  assert(Object.keys(instrumentRegistry).every(type=>own.has(makeChannel(type).color)),'an old colour in a new channel');
  const old=['#ff845d','#123456','#fefefe'];blank.channels.slice(0,3).forEach((c,i)=>c.color=old[i]);blank.mixer[2].color='#0a0b0c';blank.patterns[0].color='#ac98ff';
  await loadDocument(toDocument(blank,'Colours',[]));
  assert(Project.channels.slice(0,3).every((c,i)=>c.color===old[i])&&Project.mixer[2].color==='#0a0b0c'&&Project.patterns[0].color==='#ac98ff','a saved colour changed');
  const icon=$('rows').children[1].querySelector('.audition'),rgb=getComputedStyle(icon).color.match(/\d+/g).map(Number),shown='#'+rgb.map(v=>v.toString(16).padStart(2,'0')).join('');
  assert(contrast(shown,old[1])>=4.5,'an icon on '+old[1]+' is '+shown);
 });
 await test('Phase 27 · the fonts are in the page and ♯, ∞ and ✓ are drawn',async()=>{
  await document.fonts.ready;
  for(const font of ['Figtree','Bowlby One','Clankbox Letters'])assert([...document.fonts].some(f=>f.family.replace(/["']/g,'')===font&&f.status==='loaded'),font+' is not loaded');
  // A missing sign is drawn as the same box, whatever it is.
  const g=document.createElement('canvas').getContext('2d',{willReadFrequently:true}),draw=(text,font)=>{g.clearRect(0,0,300,150);g.font=font;g.fillText(text,4,60);return g.getImageData(0,0,300,150).data.join();};
  const font='40px '+getComputedStyle(document.body).fontFamily,box=draw('\u{10FFFE}',font),seen=new Set();
  for(const sign of ['♯','∞','✓','−','·','×'])for(const x of [draw(sign,font)]){assert(x!==box&&/[1-9]/.test(x),sign+' is missing');seen.add(x);}
  assert(seen.size===6,'two signs look the same');
  const title='40px '+getComputedStyle(document.querySelector('.logoName')).fontFamily;
  assert(draw('x',title)!==draw('x',"40px 'Bowlby One'"),'the own letter x is not used');
  const asked=performance.getEntriesByType('resource').map(r=>r.name).filter(url=>/^https?:/.test(url)&&!url.startsWith(location.origin));
  assert(!asked.length,'asked the network for '+asked);
 });
}
