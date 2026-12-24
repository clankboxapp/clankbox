// Clankbox 1.0.1: what the owner and a first-time tester found in 1.0. Sizes are tried on the
// shipped page in a frame. ship.mjs follows the second recipe of Help and holds the real mouse.
import * as limits from '../core/limits.js';
import {Project,createProject,makePattern,patternById,patternClip,stateMark,toDocument} from '../core/project.js';
import {newAutomation} from '../core/automation.js';
import {engine} from '../engine/audio-engine.js';
import {encodeWav} from '../engine/export.js';
import {library} from '../storage/library.js';
import {$} from '../ui/dom.js';
import {displayed,held,showDock,showPane} from '../ui/dock.js';
import {examples} from '../ui/example-songs.js';
import {exportPanel} from '../ui/export.js';
import {renderMixer,selectStrip} from '../ui/mixer.js';
import {pickPattern} from '../ui/patterns.js';
import {arrangement,plTool,plX,plY,playlistVisible,songCanvas,songSeek,songX,songY} from '../ui/playlist.js';
import {autosave,checkDirty,loadDocument as open,openFile,openRequested,projectDocument,saveProject,sessionName,showProjects,switchingProject} from '../ui/projects.js';
import {backupDue,noteLibraryChange,reviewBefore,storageState,updateStorageNotice} from '../ui/storage.js';
import {masterFader,masterKnob,setMode,startAudio} from '../ui/transport.js';

export async function firstUpdateChecks({test,assert,until,nap,loadDocument}){
 const close=()=>{$('menu').hidden=true;$('licenceReview')?.close();if($('dialog').open)$('dialog').close();};
 const load=async(p,name='Update')=>{await loadDocument(toDocument(p,name,[]));close();$('toast').hidden=true;$('toast').textContent='';};
 const press=(text,box=$('dialog'))=>[...box.querySelectorAll('button')].find(b=>b.textContent.trim()===text).click();
 async function onPage(use){
  const frame=document.createElement('iframe'),key='clankerstudio.dock',kept=localStorage.getItem(key);
  const doc=()=>frame.contentDocument,at=id=>doc().getElementById(id),drawn=async()=>{for(let i=0;i<4;i++)await new Promise(ok=>frame.contentWindow.requestAnimationFrame(ok));};
  const size=async(w,h)=>{frame.style.width=w+'px';frame.style.height=h+'px';await drawn();};
  frame.style.cssText='position:fixed;left:0;top:0;z-index:99;border:0;width:1920px;height:945px;visibility:visible';
  try{
   localStorage.removeItem(key);frame.src='index.html';document.body.append(frame);
   await until(()=>doc()?.getElementById('rows')?.children.length===9&&at('start'),'the app in a frame',20000);
   at('start').click();await until(()=>at('overlay').hidden,'audio in the frame');await doc().fonts.ready;
   await use({at,doc,size,drawn,box:n=>n.getBoundingClientRect(),style:n=>frame.contentWindow.getComputedStyle(n)});
  }finally{frame.remove();if(kept===null)localStorage.removeItem(key);else localStorage.setItem(key,kept);}
 }
 await test('Clankbox 1.0.1 · 64 steps fit at 1920, and a pattern that does not fit says so beside the steps',()=>onPage(async({at,size,drawn,box})=>{
  const wrong=[],scroller=at('rackScroller'),length=async n=>{[...at('lengths').children].find(b=>b.textContent===String(n)).click();if(at('dialog').open)at('dialogFoot').firstChild.click();await drawn();assert(at('marks').children.length===n,'length '+n);};
  const last=()=>box(at('marks').lastChild).right;
  for(const [w,h] of [[1920,945],[1920,1080],[2560,1200],[1366,768],[1536,730]])for(const n of [16,64,128,256]){
   await size(w,h);await length(n);scroller.scrollLeft=0;await drawn();
   const inside=box(scroller).left+scroller.clientLeft+scroller.clientWidth,fits=last()<=inside+.5,name=n+' steps at '+w+' × '+h;
   if(w>=1920&&n<=64&&!fits)wrong.push(name+' do not fit: '+Math.round(last())+' of '+Math.round(inside));
   if(scroller.classList.contains('more')===fits)wrong.push(name+(fits?' fit and it says more':' do not fit and nothing says so'));
   if(fits&&scroller.clientWidth<scroller.offsetWidth-20)wrong.push(name+' lose room');
   if(fits)continue;
   // The shade stands on the border, where no step can be.
   if(scroller.offsetWidth-scroller.clientWidth<12)wrong.push(name+': the shade covers steps');
   scroller.scrollLeft=1e5;await drawn();
   if(scroller.classList.contains('more')||last()>inside+.5)wrong.push(name+' at the end: '+scroller.className+' '+Math.round(last())+' of '+Math.round(inside));
  }
  assert(!wrong.length,wrong.join(' | '));
 }));
 await test('Clankbox 1.0.1 · the F keys stand on the panel buttons from 1800 wide, and the longest names still fit',()=>onPage(async({at,doc,size,box,style})=>{
  const wrong=[],bar=doc().querySelector('.topbar'),keys=[...doc().querySelectorAll('.tabs kbd')];
  assert(keys.map(k=>k.textContent).join()==='F8,F5,F6,F7,F9,F4','keys '+keys.map(k=>k.textContent));
  at('historyCount').textContent='200';at('saveNow').classList.add('unsaved');at('micTime').textContent='● 00:12:34';
  for(const w of [1366,1536,1799,1800,1850,1919,1920,2560])for(const name of ['Night Stocker','WWWWWWWWWWWWWWWWWWWWWWWW'])for(const recording of [false,true]){
   at('projectName').textContent=name;at('micPanel').hidden=!recording;await size(w,900);
   const shown=keys.map(k=>k.getClientRects().length>0&&box(k).width>5),want=w>=1800&&!recording,what=w+(recording?' recording ':' ')+name.slice(0,6);
   if(shown.some(s=>s!==want))wrong.push(what+': keys '+shown);
   if(bar.scrollWidth>bar.clientWidth+1||box(at('help')).right>w)wrong.push(what+': '+(bar.scrollWidth-bar.clientWidth)+' too wide');
   if(want)for(const k of keys)if(box(k).right>box(k.parentNode).right-3||Number(style(k).opacity)>=1)wrong.push(what+': '+k.textContent+' sticks out or is as loud as the name');
  }
  assert(!wrong.length,[...new Set(wrong)].slice(0,8).join(' | '));
 }));
 await test('Clankbox 1.0.1 · a double-click on the Master goes to the level the song was opened with',async()=>{
  const fader=()=>$('mixStrip0').querySelector('.vertical'),twice=n=>n.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
  try{
   showPane('mixer');
   for(const [what,level] of [['Night Stocker',null],['a level between two steps',.8123],['a new song',limits.MASTER_LEVEL]]){
    if(level===null)await open(examples[0].song(),null,null,true);
    else{const p=createProject(true);p.master.volume=level;await load(p);}
    close();renderMixer();selectStrip(0,true);const opened=level??1;
    assert(Project.master.volume===opened&&!checkDirty(),what+' opened at '+Project.master.volume);
    for(const [name,control] of [['knob',()=>masterKnob],['panel fader',()=>masterFader],['strip 0',fader]]){
     control().wheelSpec.update(.3);assert(Project.master.volume===.3,'not moved');twice(control());
     assert(Project.master.volume===opened,what+', '+name+' went to '+Project.master.volume+' and not '+opened);
     for(const c of [masterKnob,masterFader,fader()])assert(Number(c.getAttribute('aria-valuenow'))===opened,name+' left another control at '+c.getAttribute('aria-valuenow'));
    }
   }
   // Nothing about it is in the song.
   assert(!/opened/i.test(JSON.stringify(projectDocument())),'saved with the song');
  }finally{showPane('rack');}
 });
 await test('Clankbox 1.0.1 · a song with something on its Timeline opens in Song, every other one in Pattern, and recovery keeps the choice',async()=>{
  const stores=['projects','sessions'],kept=await Promise.all(stores.map(s=>library.entries(s)));
  const clean=(what,mode)=>{assert(Project.mode===mode&&$(mode).classList.contains('on'),what+' opened in '+Project.mode);assert(!checkDirty()&&!Project.history.past.length,what+' counts as changed');};
  const opened=async(target,name,...rest)=>{openRequested(target,...rest);if($('dialogTitle').textContent==='Unsaved changes'&&$('dialog').open)press('Discard');await until(()=>sessionName===name&&!switchingProject,name);close();};
  const doc=(name,mode,change=()=>{},blank=false)=>{const p=createProject(blank);p.mode=mode;change(p);return toDocument(p,name,[]);};
  try{
   for(const {name,song} of examples){await opened(song,name);clean(name,'song');}
   await opened(()=>doc('Untitled','pat',undefined,true),'Untitled');clean('a blank song','pat');
   for(const mode of ['pat','song']){
    await opened(doc('Clips '+mode,mode),'Clips '+mode);clean('clips, saved in '+mode,'song');
    await opened(doc('None '+mode,mode,undefined,true),'None '+mode);clean('no clips, saved in '+mode,'pat');
    // Automation alone makes no sound. The app calls such a Timeline empty.
    await opened(doc('Lane '+mode,mode,p=>{p.playlist.clips=[newAutomation(9001,{kind:'strip',id:0,key:'volume'},0,0,16,.5)];},true),'Lane '+mode);clean('only automation, saved in '+mode,'pat');
   }
   await openFile(new File([JSON.stringify(doc('From a file','pat'))],'a.json'));await until(()=>sessionName==='From a file'&&!switchingProject,'the file');close();clean('a file','song');
   // Saved in Pattern, opened, a recovery copy written by itself: that is no unsaved work.
   setMode('pat');const key=await saveProject('Mine');await opened((await library.read('projects',key)).doc,'Mine',key);clean('a saved song','song');
   await autosave(true);let last=await library.read('sessions','last');await opened(last.doc,'Mine',last.key,last);clean('a copy of saved work','song');
   for(const mode of ['pat','song']){
    setMode(mode);const copy={updated:Date.now(),state:'unsaved',doc:doc('Kept','pat'),key:null,id:'x'+mode,from:[]};copy.doc.project.mode=mode;
    await opened(copy.doc,'Kept',null,copy);assert(Project.mode===mode,'recovery changed '+mode+' to '+Project.mode);assert(checkDirty(),'recovered work counts as saved');
   }
  }finally{close();await library.write(stores,s=>stores.forEach((name,i)=>{s(name).clear();for(const [k,v] of kept[i])s(name).put(v,k);}));}
 });
 // One press of the mouse on the Timeline.
 async function mouse(from,to,options={},look=()=>{}){
  const old=songCanvas.setPointerCapture,r=songCanvas.getBoundingClientRect();songCanvas.setPointerCapture=()=>{};
  const send=(type,[x,y],more={})=>songCanvas.dispatchEvent(new PointerEvent(type,{clientX:r.left+x,clientY:r.top+y,button:0,buttons:type==='pointerup'?0:1,pointerId:5,bubbles:true,cancelable:true,...options,...more}));
  try{
   send('pointerdown',from);look('down');
   if(from!==to)for(let i=1;i<=6;i++)send('pointermove',[from[0]+(to[0]-from[0])*i/6,from[1]+(to[1]-from[1])*i/6]);
   look('moved');send(options.cancel?'pointercancel':'pointerup',to);await nap(30);
  }finally{songCanvas.setPointerCapture=old;}
 }
 await test('Clankbox 1.0.1 · on the Timeline a click places one clip, a drag moves the view, and Ctrl and drag paints a row',async()=>{
  const clips=()=>Project.playlist.clips,at=(t,track)=>[songX(t)+3,songY(track)+25],edits=()=>Project.history.past.length;
  const p=createProject(true);p.playlist.clips=[patternClip(p.patterns[0],0,0)];await load(p);
  try{
   showDock({mode:'single',first:'arrange',active:'arrange'});playlistVisible(true);$('clipSnap').value='bar';plTool('Draw');await nap(60);
   const view=()=>[plX.scrollLeft,plY.scrollTop].map(Math.round),same=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<=1);
   // A click: nothing on the way down, one clip when the button is released.
   await mouse(at(20,2),at(20,2),{},when=>assert(clips().length===1,'a clip appeared at '+when));
   assert(clips().length===2&&clips()[1].start===16&&clips()[1].track===2&&arrangement.selected.size===1&&edits()===1,'click '+JSON.stringify(clips().slice(1)));
   assert(arrangement.track===2,'the clicked track is not chosen');
   // A shaking hand still clicks. A click where a clip starts already adds none, and a broken-off one neither.
   await mouse(at(36,2),at(36,2).map(v=>v+1));assert(clips().length===3,'a click with a small move');
   await mouse(at(52,3),at(52,3),{cancel:true});assert(clips().length===3,'a cancelled click');
   // A drag moves the view sideways and up and down, places nothing and leaves everything else.
   const before=stateMark(),chosen=[...arrangement.selected].join(),count=edits();
   plX.scrollLeft=0;plY.scrollTop=0;await nap(40);const [a,b]=[[500,220],[320,150]];let hand='';
   await mouse(a,b,{},when=>{if(when==='moved')hand=songCanvas.style.cursor;});await nap(40);
   const max=[plX.scrollWidth-plX.clientWidth,plY.scrollHeight-plY.clientHeight],far=[180,70].map((v,i)=>Math.min(v,max[i]));
   assert(same(view(),far)&&far[0]>50&&far[1]>20,'the view is at '+view()+' and not '+far);assert(/^grab/.test(hand),'the pointer is '+hand);
   assert(songCanvas.style.cursor!==hand,'the hand stays');
   await mouse(b,a);await nap(40);assert(same(view(),[0,0]),'back at '+view());
   assert(stateMark()===before&&edits()===count&&[...arrangement.selected].join()===chosen,'moving the view changed the song or the selection');
   // Ctrl: a row, as a drag did before.
   await mouse(at(1,5),at(16*4+2,5),{ctrlKey:true});const row=clips().filter(c=>c.track===5).map(c=>c.start);
   assert(row.join()==='0,16,32,48,64'&&edits()===count+1,'row '+row);
   // Shift still selects, a clip still moves.
   await mouse(at(18,4),at(40,6),{shiftKey:true});assert(clips().length===8&&arrangement.selected.size>=2,'Shift selected '+arrangement.selected.size);
   arrangement.selected.clear();const moved=clips()[1].id;await mouse(at(20,2),at(20,3));assert(clips().find(c=>c.id===moved).track===3,'a clip does not move');
   // The middle button, with every tool, also on a clip.
   for(const tool of ['Draw','Select','Split','Erase']){
    plTool(tool);plX.scrollLeft=0;plY.scrollTop=0;await nap(40);const mark=stateMark(),point=at(3,0);
    await mouse([point[0]+200,point[1]+60],[point[0]+80,point[1]+10],{button:1,buttons:4});await nap(40);assert(view()[0]>50&&view()[1]>20&&stateMark()===mark&&!arrangement.box,tool+' with the middle button: '+view());
   }
   const stop=new MouseEvent('mousedown',{button:1,bubbles:true,cancelable:true});songCanvas.dispatchEvent(stop);assert(stop.defaultPrevented,'the browser starts its own scrolling');
   // Select on empty space still draws its box.
   plTool('Select');plX.scrollLeft=0;plY.scrollTop=0;await nap(40);await mouse(at(66,0),at(1,1));assert(arrangement.selected.size===1&&same(view(),[0,0]),'the box selected '+arrangement.selected.size);
   plTool('Draw');assert(/move the view/.test($('plHint').textContent)&&/moves the view/.test($('clipDraw').title),'nothing says it');
  }finally{plTool('Draw');showDock({mode:'single',first:'rack',active:'rack'});}
 });
 await test('Clankbox 1.0.1 · live · the pattern someone edits while the song plays stays, and the other one is not touched',async()=>{
  const p=createProject(true),[a]=p.patterns,b=makePattern('Second',p.channels);p.patterns.push(b);
  // Half a second for each pattern.
  p.tempo=240;p.playlist.clips=Array.from({length:8},(_,i)=>patternClip(i%2?b:a,0,i*16));p.playlist.region=[0,128];p.mode='song';
  const now=()=>engine.frame(engine.at(engine.ctx.currentTime))?.pattern.id,on=q=>Object.values(patternById(q.id).tracks).flat().filter(s=>s.on).length;
  const box=i=>$('rows').children[2].querySelector('[data-i="'+i+'"]');
  const pointer=(type,node,i)=>{const r=box(i).getBoundingClientRect();node.dispatchEvent(new PointerEvent(type,{clientX:r.left+r.width/2,clientY:r.top+4,button:0,pointerId:7,bubbles:true,cancelable:true}));};
  try{
   await load(p);showPane('rack');setMode('song');await startAudio(true);
   // Nobody touches it: it follows.
   for(const q of [b,a,b])await until(()=>now()===q.id&&displayed===q.id,'following '+q.name,6000);
   assert(!held&&$('toast').hidden,'it said “'+$('toast').textContent+'”');
   // Pressed in one pattern, moved while the other one starts, released later.
   await until(()=>now()===a.id&&displayed===a.id,'the first pattern',6000);
   const steps=box(0).parentNode,capture=steps.setPointerCapture;steps.setPointerCapture=()=>{};
   pointer('pointerdown',box(0),0);await until(()=>now()===b.id,'the change of pattern',6000);await nap(80);
   pointer('pointermove',steps,3);await nap(30);pointer('pointerup',steps,3);steps.setPointerCapture=capture;
   assert(on(a)===4&&on(b)===0,'steps '+on(a)+' and '+on(b));
   assert(held&&displayed===a.id&&!$('toast').hidden&&$('toast').textContent==='“Pattern 1” stays open here until you press Play again.','it said “'+$('toast').textContent+'”');
   // Through more changes, with clicks and with the keyboard. Said once.
   $('toast').hidden=true;let seen=0;
   for(let i=8;i<14;i++){const was=now();box(i).click();await until(()=>now()!==was,'the next pattern',6000);await nap(40);seen+=now()===b.id;assert(displayed===a.id&&$('pattern').value===String(a.id),'the grid changed to '+displayed);}
   assert(on(a)===10&&on(b)===0&&seen>=2,'steps '+on(a)+' and '+on(b));assert($('toast').hidden,'it said it again');
   assert(now()!==b.id||[...$('rows').querySelectorAll('.stepHead')].every(h=>h.hidden),'a frame runs through a pattern that is silent');
   // A click on the ruler is no new start. Choosing another pattern stays with that one.
   songSeek(4);await nap(60);assert(held&&engine.playing,'seeking let it go');
   pickPattern(b.id);await nap(700);assert(displayed===b.id&&held,'the chosen pattern left');
   box(5).click();assert(on(b)===1&&on(a)===10,'the chosen pattern was not the one edited');
   engine.halt();await nap(60);assert(displayed===b.id,'Stop left the pattern');
   // Playing again follows again.
   await startAudio(true);assert(!held,'still held');for(const q of [a,b])await until(()=>displayed===q.id&&now()===q.id,'following again '+q.name,6000);
   // Paused counts as well, and a new song starts free.
   engine.halt(true);pickPattern(a.id);await nap(60);assert(displayed===a.id&&held,'paused: '+displayed);
   await load(createProject());assert(!held,'the next song is held');
   setMode('pat');box(1).click();assert(!held&&$('toast').hidden,'in Pattern it said '+$('toast').textContent);
  }finally{engine.halt();setMode('pat');}
 });
 async function sound(name,freq){
  const rate=engine.ctx.sampleRate,b=engine.ctx.createBuffer(2,Math.round(rate/10),rate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=.4*Math.sin(2*Math.PI*freq*i/rate);
  return library.add(await encodeWav(b,16),{name,folder:'My Samples'});
 }
 await test('Clankbox 1.0.1 · the question about a sound is plain, is asked once, and a sound that needs a credit keeps its notice',async()=>{
  const items=[],asked=()=>document.querySelector('#licenceReview[open]')?.textContent??'',look=()=>items.map(i=>library.item(i.id));let went=0;
  const go=(list=look())=>{went=0;reviewBefore(list,()=>went++);},click=text=>press(text,document.querySelector('#licenceReview[open]'));
  try{
   items.push(await sound('Door.wav',311),await sound('Lid.wav',322),await sound('Pan.wav',333),await sound('Cup.wav',344));
   go(look().slice(0,1));assert(/^Did you make this sound yourself\?/.test(asked())&&asked().includes('Door.wav')&&!/CC-BY|licen|unknown/i.test(asked()),'one sound: '+asked());
   assert(document.activeElement.textContent==='Cancel','Enter would answer for you');click('Cancel');assert(!went&&library.item(items[0].id).licence==='unknown','Cancel answered');
   go(look().slice(0,1));click('Yes, I made it');assert(went===1&&!asked()&&library.item(items[0].id).licence==='own','Yes: '+went+' '+asked());
   await until(async()=>(await library.read('samples',items[0].id))?.licence==='own','the answer in the storage');
   go(look().slice(0,1));assert(went===1&&!asked(),'asked again after Yes');
   // Not mine: the full notice now and every time, without the question.
   go(look().slice(1,2));click('No');assert(!went&&/unknown · Lid\.wav/.test(asked()),'No: '+asked());click('Continue');assert(went===1&&!asked(),'after the notice');
   go(look().slice(1,2));assert(/^Review sample licences/.test(asked())&&/Lid\.wav/.test(asked()),'the second time: '+asked());click('Cancel');assert(!went,'cancelled and written');
   await until(async()=>(await library.read('settings','notMine'))?.includes(library.item(items[1].id).hash),'the other answer in the storage');
   // Several at once, one of them with a credit.
   await library.edit(items[1].id,{licence:'CC-BY',author:'Composer'});
   go();assert(/^Did you make these sounds yourself\?/.test(asked())&&!/Lid|Composer|Door/.test(asked()),'several: '+asked());click('Not all of them');
   const boxes=[...document.querySelector('#licenceReview[open]').querySelectorAll('input')];assert(boxes.length===2&&boxes.every(b=>!b.checked),'boxes');boxes[0].click();click('Continue');
   assert(/CC-BY · Lid\.wav · Composer/.test(asked())&&/unknown · Cup\.wav/.test(asked())&&!/Pan|Door/.test(asked()),'the notice: '+asked());click('Continue');assert(went===1,'not written');
   assert(look().map(i=>i.licence).join()==='own,CC-BY,own,unknown','licences '+look().map(i=>i.licence));
   // A song that still says unknown about a sound of yours does not ask again.
   go([{...library.item(items[0].id),licence:'unknown'}]);assert(went===1,'an older song asks again: '+asked());
  }finally{close();for(const i of items)await library.remove(i.id).catch(()=>{});storageState.notMine.clear();await library.write(['settings'],s=>s('settings').delete('notMine'));}
 });
 await test('Clankbox 1.0.1 · Projects says in plain words where the songs are, and Recover last session what it brings back',async()=>{
  const kept=await library.entries('sessions'),{persistent}=storageState,p=createProject(true);
  try{
   for(const [state,want] of [['unsaved',/^Brings back work that was not saved: “Lost”, from .*2026/],['saved',/^Opens “Lost”, from .*\. It was saved\.$/],['discarded',/^Brings back changes you chose not to save: “Lost”/]]){
    await library.write(['sessions'],s=>{s('sessions').clear();s('sessions').put({updated:Date.UTC(2026,11,23,20,15),id:'lost',state,doc:toDocument(p,'Lost',[])},'last');});
    await showProjects();await until(()=>$('dialog').querySelector('.recoverRow'),'the recovery');const row=$('dialog').querySelector('.recoverRow');
    assert(want.test(row.querySelector('small').textContent),state+': '+row.textContent);assert(row.querySelector('button').textContent==='Recover last session','the button');
    const text=$('content').textContent;assert(!/persist|writer|quota|evict|denied|unavailable/i.test(text),'technical words: '+text);assert(/kept in this browser, on this computer/.test(text),'where the songs are: '+text);close();
   }
   for(const [said,button] of [['denied',true],['granted',false]]){
    storageState.persistent=said;const {persisted}=navigator.storage??{};if(navigator.storage)navigator.storage.persisted=async()=>said==='granted';
    try{await showProjects();await until(()=>/kept in this browser/.test($('content').textContent),'the words');const b=[...$('content').querySelectorAll('button')].find(x=>x.textContent==='Protect my songs');assert(!b.hidden===button&&/may delete them/.test($('content').textContent)===button,said+': '+$('content').textContent);}
    finally{if(navigator.storage){delete navigator.storage.persisted;if(persisted&&navigator.storage.persisted!==persisted)navigator.storage.persisted=persisted;}close();}
   }
  }finally{storageState.persistent=persistent;close();await library.write(['sessions'],s=>{s('sessions').clear();for(const [k,v] of kept)s('sessions').put(v,k);});}
 });
 await test('Clankbox 1.0.1 · the backup notice can be closed and comes back with a new sound or after a week',async()=>{
  const {lastBackup,addedAt,closedAt}=storageState,items=[],bar=$('storageNotice'),shut=()=>[...bar.querySelectorAll('button')].find(b=>/^Close this notice/.test(b.title));
  const shown=()=>{updateStorageNotice();return !bar.hidden&&/^Library backup due/.test(bar.textContent);};
  try{
   storageState.closedAt=0;storageState.lastBackup=0;items.push(await sound('Notice.wav',411));await until(()=>backupDue()&&shown()&&shut(),'the notice');
   await nap(5);shut().click();assert(bar.hidden&&!shown()&&backupDue(),'it stays');
   await until(async()=>await library.read('settings','noticeClosed')===storageState.closedAt,'closed in the storage');
   // Changed credits are no new sound.
   await library.edit(items[0].id,{author:'Me'});assert(!shown(),'changed credits brought it back');
   storageState.closedAt=Date.now()-limits.NOTICE_REST-1;storageState.closedAt=Math.max(storageState.closedAt,1);assert(shown(),'not back after a week');
   shut().click();assert(!shown(),'closed again');await nap(5);items.push(await sound('Another.wav',433));assert(shown(),'not back with a new sound');
   // Other messages have no such button.
   storageState.error='Autosave failed · test';updateStorageNotice();assert(!shut(),'a failure can be waved away');storageState.error='';
  }finally{
   storageState.error='';for(const i of items)await library.remove(i.id).catch(()=>{});Object.assign(storageState,{lastBackup,addedAt,closedAt});await library.write(['settings'],s=>s('settings').delete('noticeClosed'));updateStorageNotice();
  }
 });
}
