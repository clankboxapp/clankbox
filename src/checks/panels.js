// Phase 27.7: the panels and the top bar, and the processors that Hexa Synth leaves behind.
// Sizes are tried on the shipped page in a frame, as in look.js and windows.js.
import {firstPicture,firstVisitor} from './shipped-page.js';
import {engine} from '../engine/audio-engine.js';
import {Project,createProject,pianoNote,toDocument} from '../core/project.js';
import {instrumentRegistry} from '../plugins.js';
import {$} from '../ui/dom.js';
import {settings} from '../ui/instrument.js';
import {putEffect} from '../ui/mixer.js';
import {drawRoll,openAt,roll} from '../ui/piano-roll.js';
import {addChannel,selectChannel} from '../ui/rack.js';
import {syncMasterDisplay} from '../ui/status.js';
import {laneLayout} from '../ui/note-box.js';
import {projectDocument} from '../ui/projects.js';
import {showPane} from '../ui/dock.js';
import neonRefill from '../../test/songs/06 Neon Refill.json';
import twoCansDeep from '../../test/songs/11 Two Cans Deep.json';
import {close,songMaker} from './wrong-sound.js';

export async function panelChecks({test,assert,nap,until,loadDocument}){
 // Runs `use` on the shipped page, which holds Night Stocker or Night Shift, in a frame of any size.
 async function onPage(use){
  const back=await firstVisitor(),frame=document.createElement('iframe'),keys=['clankerstudio.dock'],kept=keys.map(k=>localStorage.getItem(k));
  const doc=()=>frame.contentDocument,at=id=>doc().getElementById(id),drawn=async()=>{for(let i=0;i<3;i++)await new Promise(ok=>frame.contentWindow.requestAnimationFrame(ok));};
  const size=async(w,h)=>{frame.style.width=w+'px';frame.style.height=h+'px';await drawn();};
  frame.style.cssText='position:fixed;left:0;top:0;z-index:99;border:0;width:1366px;height:768px;visibility:visible';
  try{
   for(const k of keys)localStorage.removeItem(k);frame.src='index.html';document.body.append(frame);
   await until(()=>doc()?.getElementById('rows')?.children.length&&firstPicture(doc()),'the app in a frame',20000);
   at('start').click();await until(()=>at('overlay').hidden,'audio in the frame');await doc().fonts.ready;
   await use({at,doc,size,drawn,box:n=>n.getBoundingClientRect(),style:n=>frame.contentWindow.getComputedStyle(n)});
  }finally{frame.remove();await back();keys.forEach((k,i)=>kept[i]===null?localStorage.removeItem(k):localStorage.setItem(k,kept[i]));}
 }
 const sizes=[[1366,768],[1366,640],[1093,614],[1920,1080],[2560,1200]];
 await test('Phase 27.7 · U11 the panel buttons say their names from 1920 wide, and the timer of a recording leaves Help on the page',()=>onPage(async({at,doc,size,box,style})=>{
  const wrong=[],tabs=[...doc().querySelectorAll('.tabs button')];
  for(const [w,h] of sizes){
   await size(w,h);const named=tabs.every(b=>parseFloat(style(b).fontSize)>9&&b.scrollWidth<=b.clientWidth+1);
   if(named!==(w>=1920)||w<1920&&tabs.some(b=>parseFloat(style(b).fontSize)))wrong.push('names at '+w+': '+named);
   at('projectName').textContent='A song with a very long name that is cut';at('micTime').textContent='● 00:00';
   for(const hidden of [true,false]){
    at('micPanel').hidden=hidden;const right=Math.max(...[...doc().querySelector('.topbar').children].map(n=>box(n).right));
    if(right>w)wrong.push((hidden?'Help':'Help beside the timer')+' ends at '+Math.round(right)+' of '+w);
   }
   at('micPanel').hidden=true;
  }
  assert(!wrong.length,wrong.join(', '));
 }));
 await test('Phase 27.7 · U12 the Mixer lines up, hidden panels have no lit button, and solo dims the strips it silences',()=>onPage(async({at,doc,size,drawn,box,style})=>{
  const wrong=[];at('viewMixer').click();
  for(const [w,h] of sizes){
   await size(w,h);const [a,b]=[0,1].map(i=>at('mixStrip'+i));
   // The last line of the strip is a text on Master and a menu on the others.
   for(const part of ['.trackLabel','.stripCore','.stripCore .vertical','.mixDb','.fxStatus',null]){
    const [x,y]=[a,b].map(s=>box(part?s.querySelector(part):s));
    if(Math.abs(x.top-y.top)>.6||Math.abs(x.bottom-y.bottom)>.6)wrong.push((part??'strip')+' at '+w+' × '+h+': '+[x.top,y.top,x.bottom,y.bottom].map(Math.round));
   }
  }
  const lit=()=>['Browser','Master'].map(n=>at('view'+n).classList.contains('on')).join();
  await size(1366,768);if(lit()!=='false,false')wrong.push('lit over the Mixer '+lit());
  // Each fader has its mark where it stands at 0 dB.
  for(const id of [0,1]){const f=at('mixStrip'+id).querySelector('.vertical'),m=box(f.querySelector('.zeroMark')),r=box(f),y=(r.bottom-(m.top+m.bottom)/2)/r.height;if(Math.abs(y-1/(id?1.6:1.25))>.01)wrong.push('0 dB of strip '+id+' at '+y);}
  const dim=()=>[0,1,2,17].map(i=>at('mixStrip'+i).classList.contains('silent')).join();
  if(dim()!=='false,false,false,false')wrong.push('dim at first '+dim());
  at('mixStrip2').querySelector('.solo').click();await drawn();if(dim()!=='false,true,false,false')wrong.push('dim with solo '+dim());
  if(style(at('mixStrip1').querySelector('.stripCore canvas')).opacity!=='0.5')wrong.push('no dimming to see');
  at('mixStrip2').querySelector('.solo').click();await drawn();if(dim()!=='false,false,false,false')wrong.push('dim after solo '+dim());
  at('viewMixer').click();await drawn();if(lit()!=='true,true')wrong.push('lit after the Mixer '+lit());
  assert(!wrong.length,wrong.join(', '));
 }));
 await test('Phase 27.7 · the Piano Roll opens on its notes, whole, also in split view, and leaves a scroll by hand alone',async()=>{
  // Every note is whole or out of sight, and as many as fit are in sight.
  const seen=(keys,room,{h,top})=>keys.filter(k=>(127-k)*h>=top&&(127-k)*h+h<=top+room),cut=(keys,room,{h,top})=>keys.filter(k=>(127-k)*h<top+room&&(127-k)*h+h>top).length-seen(keys,room,{h,top}).length;
  const heights=n=>Array.from({length:n-8},(_,i)=>n-i),pluck=[64,60,69,60,65,69,67,72,76,71,74,67];
  for(const room of [112,144,200,472])for(const keys of [pluck,[60],[0,127],[36,37,38,60,61,62,84,85],[0,1,2],[125,126,127]]){
   const at=openAt(keys,room,heights(room>300?19:13),9),span=Math.max(...keys)-Math.min(...keys)+1,all=span*9<=room;
   assert(!cut(keys,room,at),'a cut note of '+keys+' in '+room+' px: '+JSON.stringify(at));assert(seen(keys,room,at).length===keys.length||!all&&seen(keys,room,at).length,'out of sight '+keys+' in '+room+' px: '+JSON.stringify(at));
  }
  await onPage(async({at,doc,size,drawn})=>{
   const wide=()=>{const c=at('pianoCanvas'),g=c.getContext('2d'),scale=c.width/c.clientWidth,x=Math.round((54+(c.clientWidth-54)/16*2.5)*scale);
    // The colour of a note, read down one column of the third step, right of the names.
    const d=g.getImageData(x,0,1,c.height).data,runs=[];let from=null;
    for(let y=0;y<=c.height;y++){const on=y<c.height&&d[4*y]>200&&d[4*y+1]>90&&d[4*y+1]<150&&d[4*y+2]>200;if(on&&from===null)from=y;if(!on&&from!==null){runs.push([from/scale,y/scale]);from=null;}}
    return runs;};
   // Night Shift has the chord, whichever song the page started with.
   at('openProject').click();await until(()=>at('content').querySelector('[title="Open Night Shift"]'),'the example songs');at('content').querySelector('[title="Open Night Shift"]').click();
   await until(()=>at('projectName').textContent==='Night Shift'&&!at('dialog').open,'Night Shift');await drawn();
   const row=[...doc().querySelectorAll('.row')].find(r=>r.textContent.includes('Glass Pluck'));row.querySelector('.noteBox').click();await drawn();
   const single=wide();assert(single.length===3,'the first chord in one panel '+JSON.stringify(single));
   at('layoutSwitch').click();const [mode,first,second]=at('content').querySelectorAll('select');mode.value='rows';mode.dispatchEvent(new Event('change'));first.value='rack';second.value='roll';
   [...at('dialogFoot').querySelectorAll('button'),...at('content').querySelectorAll('button')].find(b=>b.textContent==='Apply layout').click();await drawn();
   const split=wide(),tall=split.map(([a,b])=>b-a);assert(split.length===3&&Math.max(...tall)-Math.min(...tall)<1.1,'the first chord in split view '+JSON.stringify(split));
   // A scroll by hand stays, whatever happens to the window after it.
   const pitch=at('pitchScroll');pitch.scrollTop=300;await drawn();
   // The pitch in the middle, as the rows may get another height.
   const middle=()=>(pitch.scrollTop+(at('rollSurface').clientHeight-18)/2)/((pitch.firstChild.offsetHeight-18)/128),was=middle();
   await size(1366,740);await size(1366,768);assert(Math.abs(middle()-was)<.3,'the scroll moved from '+was+' to '+middle());
  });
 });
 await test('Phase 27.7 · a row with steps and notes has one tall name with both words in it, and white edges when selected',async()=>{
  await songMaker(loadDocument)([{type:'kick',steps:[1]},{type:'tripleOsc',steps:[2],notes:[[60,1,2]]}]);close();
  const [plain,both]=Project.channels.map(c=>$('row'+c.id)),name=both.querySelector('.name'),tag=name.querySelector('.bothTag'),box=n=>n.getBoundingClientRect();
  selectChannel(Project.channels[1]);
  assert(tag?.textContent==='Steps + notes'&&both.querySelectorAll('.bothTag').length===1,'the words are not in the name');
  const n=box(name),t=box(tag),p=box(both.querySelector('.audition')),range=document.createRange();range.selectNodeContents(tag);const words=box(range);
  assert(n.height>box(plain.querySelector('.name')).height+12&&Math.abs(n.height-p.height)<1&&n.bottom<=box(both).bottom,'heights '+[n.height,p.height]);
  assert(words.right<=n.right-1&&words.bottom<=n.bottom-1&&t.top>n.top,'the words are cut off at '+[words.right,n.right]);
  // A click on the words opens the conversions, one on the name does not.
  const menu=()=>!$('menu').hidden&&$('menu').textContent.includes('Steps and notes'),click=y=>name.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:n.left+40,clientY:y}));
  click(n.top+4);const first=menu();click((t.top+t.bottom)/2);assert(!first&&menu(),'the menu of the words');document.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
  const white=getComputedStyle(name).borderTopColor;assert(getComputedStyle(both.querySelector('.notePreview')).borderTopColor===white&&getComputedStyle(plain.querySelector('.name')).borderTopColor!==white,'the edge of the notes box');
 });
 await test('Phase 28.3 · every key of the Piano Roll has its name at every size, and black keys are shorter',async()=>{
  await songMaker(loadDocument)([{type:'tripleOsc',notes:[[60,0,2]]},{type:'drumPads'}]);const write=CanvasRenderingContext2D.prototype.fillText,said=[];
  try{
   for(const c of Project.channels){
    selectChannel(c);showPane('roll');await nap(80);
    for(const size of [11,14,19,40]){
     roll.h=size;said.length=0;CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...more){if(x===7&&text!=='Pitch')said.push([String(text),y]);return write.call(this,text,x,y,...more);};
     drawRoll();CanvasRenderingContext2D.prototype.fillText=write;
     const at=said.map(s=>s[1]).sort((a,b)=>a-b);assert(at.length>5&&at.every((y,i)=>!i||Math.abs(y-at[i-1]-size)<.01),c.name+' rows of '+size+' px: '+at.length+' names, not one a row');
     assert(said.every(([text])=>text.length>1),c.name+' an empty name');
    }
   }
  }finally{CanvasRenderingContext2D.prototype.fillText=write;roll.h=19;drawRoll();}
 });
 await test('Phase 27.7 · note lanes show every note of a chord apart, follow pitch, and give way before steps do',async()=>{
  const wrong=[];let chords=0;
  // Every pattern of the songs with the densest chords, in a full lane and in the lowest one.
  for(const text of [neonRefill,twoCansDeep,JSON.stringify(projectDocument('Night Shift',createProject()))]){
   const {name,project}=JSON.parse(text);
   for(const q of project.patterns)for(const [id,notes] of Object.entries(q.notes))if(notes.length)for(const h of [52,54,34,21]){
    const {bar,at}=laneLayout(notes,h),say=x=>wrong.push(name+' '+q.name+' '+id+' in '+h+' px: '+x);let single=true;
    for(const a of notes){
     if(at.get(a.key)<1-.01||at.get(a.key)+bar>h-1+.01)say(a.key+' leaves the lane');
     for(const b of notes)if(a.key>b.key){
      // Five notes at once fill the lowest lane. Keys that never sound together may share a height there.
      if(at.get(a.key)>at.get(b.key)-(h>21?.01:-.01))say(a.key+' is not above '+b.key);
      if(a.start<b.start+b.length&&b.start<a.start+a.length){single=false;chords++;if(at.get(b.key)-at.get(a.key)<bar+.99)say(a.key+' touches '+b.key);}
     }
    }
    if(bar<3||bar>9||single&&bar!==9)say('bars of '+bar);
   }
  }
  // A bass note under a close chord: pitch alone would lay the upper two on each other.
  const wide=laneLayout([36,72,73].map(key=>pianoNote(key,0,4)),34);assert(wide.at.get(72)-wide.at.get(73)>=wide.bar+.99,'a second above a bass '+JSON.stringify([...wide.at]));
  assert(chords>50&&!wrong.length,chords+' pairs, '+[...new Set(wrong)].slice(0,6).join(' | '));
  // The same six rows with less and less room.
  await songMaker(loadDocument)([...Array.from({length:3},()=>({type:'kick',steps:[1]})),{type:'tripleOsc',notes:[[60,0,2],[64,0,2]]},{type:'tripleOsc',notes:[[60,4,2]]},{type:'tripleOsc',steps:[2],notes:[[60,1,2]]}]);showPane('rack');
  const box=$('rackScroller'),rows=()=>Project.channels.map(c=>$('row'+c.id).getBoundingClientRect().height),flex=box.style.flex;
  try{
   for(const [room,want] of [[400,[29,60,60,84]],[18+87+130,null],[120,[29,29,29,53]]]){
    box.style.flex='none';box.style.height=room+'px';const read=()=>{const [a,,,...lanes]=rows(),all=rows().reduce((x,y)=>x+y,18);return {a,lanes,fits:want?[a,...lanes].join()===want.join():a===29&&all<=room&&all>=room-3};};
    // The lanes change when the browser reports the new size, which may take a while on a busy machine.
    await until(()=>read().fits,'the lanes',3000).catch(()=>{});const {a,lanes,fits}=read();
    if(!fits)wrong.push(room+' px: '+[a,...lanes]);
    const c=Project.channels[3],view=$('row'+c.id).querySelector('canvas');if(Math.abs(view.height/devicePixelRatio-view.clientHeight)>1)wrong.push('the picture is '+view.height+' for '+view.clientHeight);
   }
  }finally{box.style.flex=flex;box.style.height='';}
  assert(!wrong.length,wrong.join(' | '));
 });
 await test('Phase 27.7 · a fault text in the Master panel takes two lines, and no window cuts off the hint of its name box',async()=>{
  await loadDocument(toDocument(createProject(),'Faults',[]));close();putEffect(0,0,'limiter');
  const effect=engine.mixer.strips[0].path.effects[0],badge=$('limiter'),was=effect.fault;
  try{
   effect.fault='stopped';syncMasterDisplay();assert(badge.textContent==='Limiter not working · 1 fault',badge.textContent);
   const range=document.createRange(),lines=new Set();range.selectNodeContents(badge);
   for(const r of range.getClientRects())if(r.height>4)lines.add(Math.round((r.top+r.bottom)/2/6));
   assert(badge.clientHeight<=2*16+6&&badge.scrollWidth<=badge.clientWidth&&lines.size<=3,'takes '+badge.clientHeight+' px, '+badge.scrollWidth+' of '+badge.clientWidth);
  }finally{effect.fault=was;syncMasterDisplay();}
  const cut=[],g=document.createElement('canvas').getContext('2d');let boxes=0;
  for(const d of Object.values(instrumentRegistry)){
   if(d.id==='sampler'||d.id==='layer')continue;
   addChannel(d.id);settings(Project.channels.at(-1));await nap(20);
   for(const input of $('dialog').querySelectorAll('.presetTools input[type=text],#patchBar input[type=text]')){
    if(!input.checkVisibility())continue;
    const s=getComputedStyle(input),room=input.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight);g.font=s.fontWeight+' '+s.fontSize+' '+s.fontFamily;
    boxes++;if(!input.placeholder||g.measureText(input.placeholder).width>room+.5)cut.push(d.id+' “'+input.placeholder+'” in '+Math.round(room)+' px');
   }
   close();
  }
  assert(boxes>10&&!cut.length,boxes+' boxes, cut: '+cut.join(', '));
 });
 await test('Phase 27.7 · W29 a note that Stop takes back leaves no processor of Hexa Synth behind',async()=>{
  const ctx=engine.ctx,census=async()=>{
   const node=new AudioWorkletNode(ctx,'clankerstudio-test-census');node.connect(ctx.destination);
   try{node.port.postMessage('start');await nap(400);const {runs,blocks}=await new Promise(ok=>{node.port.onmessage=e=>ok(e.data);node.port.postMessage('stop');});return Object.fromEntries(Object.entries(runs).map(([k,n])=>[k,n/blocks]));}finally{node.disconnect();node.port.close();}
  };
  await songMaker(loadDocument)([{type:'hexa',steps:[0,1,2,3,4]},{type:'tripleOsc',set:{hq:'Off'},steps:[0,1,2,3,4]}],{change:p=>{p.tempo=300;}});
  await engine.play();await nap(200);engine.halt(true);
  const settled=ctx.currentTime+1.6;await until(()=>ctx.currentTime>settled,'the first notes to end');const before=await census();
  for(let i=0;i<20;i++){engine.position=0;await engine.play();await nap(20);engine.halt(true);}
  await until(()=>!engine.voices.size,'the voices to end');const end=ctx.currentTime+1.6;await until(()=>ctx.currentTime>end,'the processors to end');
  const after=await census();assert(after.hexa-before.hexa<.5&&after.tripleOsc-before.tripleOsc<.5,'still running '+JSON.stringify({before,after}));
 });
}
