import {canvasFont,colors,sizes} from '../theme.js';
import * as limits from '../core/limits.js';
import {clamp,pad,range} from '../core/math.js';
import {Project,byId,soundSlots,makeChannel,newId,newStep,patternById,selectedPattern} from '../core/project.js';
import {library} from '../storage/library.js';
import {engine} from '../engine/audio-engine.js';
import {nameWith} from '../core/free-name.js';
import {commitEdit} from './history.js';
import {pluginPicker} from './plugin-picker.js';
import {capabilities,instrumentFor} from '../core/registry.js';
import {loadSounds,showPicker} from './browser.js';
import {releaseInputs} from './live.js';
import {$,btn,canvas2d,el,options,paths,pct,semis,toast,toggle,tint} from './dom.js';
import {drawRoll,openRoll,patternHere,seekRoll,syncEditors} from './piano-roll.js';
import {activeColumn,current,displayed,graphVisible,held,selected,setActiveColumn,setActivePattern,
 setDisplayed,setHeld,setSelected,showPane,views,zoom} from './dock.js';
import {layoutPlaylist} from './playlist.js';
import {askName,confirmAction,drag,parameter,popup} from './controls.js';
import {channelKnob,settings} from './instrument.js';
import {instrumentRegistry,unavailableName} from '../plugins.js';
import {macroEditor} from './macros.js';
import {channelFX} from './mixer.js';
import {tellFault} from './status.js';
import {channelState,inside,usesNotes} from '../core/steps-or-notes.js';
import {clearViews,drawView,drawViews,forgetView,laneRows,noteView,stepWidth} from './note-box.js';
import {USES_NOTES,boxesBack,convertNotes,convertSteps,count,gateSteps,turnedToNotes,usesNotesHere} from './steps-or-notes.js';
import {practice,recordStep} from './live.js';
import {syncDirty} from './projects.js';
import {onPhone,touchPhone,workOn} from './phone.js';

// While a song plays, the pattern on the screen follows it. Whoever edits or picks one
// stays with it until Play, or the next click would land in another pattern.
export function hold(id){
 if(Project.mode!=='song'||engine.state==='stopped')return;
 if(Project.pattern!==id){Project.pattern=id;syncDirty();}
 if(held)return;
 setHeld(true);if(!onPhone())toast('“'+patternById(id).name+'” stays open here until you press Play again.');
}
export function stayOn(id=displayed){if(onPhone())workOn(id);else hold(id);if(held&&displayed!==id)showPattern(id);}

function selectChannel(c){
 if(selected===c.id)return;
 setSelected(c.id);
 for(const row of $('rows').children)row.classList.toggle('selected',Number(row.dataset.id)===selected);
 drawGraph();syncEditors();
}
function addChannel(type,source=null){
 const c=source?structuredClone(source):makeChannel(type);
 if(source){
  c.id=newId();c.name=nameWith(c.name,' copy');c.solo=false;
  let skipped=0;
  for(const macro of c.macros)macro.mappings=macro.mappings.filter(({target})=>{
   if(target.kind==='channel'&&target.id===source.id){target.id=c.id;return true;}
   skipped++;return false;
  });
  // Its clips in the Timeline move the original, and a copy of such a clip would do so too.
  const moved=Project.playlist.clips.some(({target})=>target?.kind==='channel'&&target.id===source.id);
  const said=[...(skipped?['Kept '+skipped+' shared macro destination(s) on the original channel only.']:[]),...(moved?['The copy has no automation. Right-click one of its knobs to make some.']:[])];
  if(said.length)toast(said.join(' '),null,moved?6000:3100);
 }
 insertChannel(c,source);
 // An instrument that plays a sound fetches it first. Until then it is silent.
 const wanted=capabilities(c).refs.map(key=>c[key]).filter(id=>library.item(id)&&!library.cache.has(id));
 if(wanted.length)loadSounds(wanted).then(()=>{if(byId(c.id)!==c)return;renderRack();if($('dialog').editor?.channel===c)$('dialog').editor.refresh();});
 if(!source&&instrumentRegistry[type].openOnAdd)settings(c);
}
function insertChannel(c,source=null){return insertChannels([c],source,source?'Clone channel':'Add channel');}
function insertChannels(list,source,label){
 const c=list.at(-1);
 engine.change(()=>{
  engine.invalidateScore();Project.channels.push(...list);
  for(const p of Project.patterns)for(const c of list){
   p.tracks[c.id]=source?structuredClone(p.tracks[source.id]):range(p.length).map(newStep);
   p.notes[c.id]=source?p.notes[source.id].map(n=>({...n,id:newId()})):[];
  }
  engine.sync();
 });
 setSelected(c.id);showPane('rack');renderRack();
 commitEdit(label);
 $('rackScroller').scrollTop=$('rackScroller').scrollHeight;tellFault(c);
 return c;
}
function removeChannel(c){
 if(Project.channels.length<2){toast('Keep at least one channel in the Beat Grid.');return;}
 confirmAction('Delete channel','Delete '+c.name+' and its steps in every pattern?',()=>{
  releaseInputs(s=>s.channel===c);
  engine.change(()=>{
   engine.invalidateScore();Project.channels=Project.channels.filter(q=>q.id!==c.id);
   for(const q of Project.channels)if(capabilities(q).targets)q.targets=q.targets.filter(id=>id!==c.id);
   for(const p of Project.patterns){delete p.tracks[c.id];delete p.notes[c.id];}
   engine.sync();
  });
  setSelected(Project.channels[0].id);library.evict();renderRack();commitEdit('Delete channel');
 });
}
function routes(){
 return range(limits.FIRST_RETURN).map(i=>[i,i?'Insert '+pad(i):'Master']);
}
function routeChannel(c,i){c.route=i;engine.sync();renderRack();commitEdit('Route '+c.name);}
function context(c,e){
 e.preventDefault();selectChannel(c);
 popup(e,[
  ['Instrument settings',()=>settings(c)],
  ['Macro knobs',()=>macroEditor(c)],
  ['Open Piano Roll',()=>openRoll(c)],...conversions(c),
  ...(instrumentFor(c)?.id==='sampler'?[['Replace sample',()=>showPicker(c)]]:[]),
  ['Rename',()=>askName('Rename channel',c.name,name=>{c.name=name;renderRack();commitEdit('Rename channel');})],
  ['Change color',()=>settings(c,true)],
  ['Clone channel',()=>addChannel(c.type,c)],
  ['Send to mixer track  ›',()=>popup(e,routes().map(([i,label])=>[label,()=>routeChannel(c,i)]))],
  ['Delete channel',()=>removeChannel(c),'danger']
 ]);
}
// What this channel can become in the shown pattern.
function conversions(c){
 const p=patternById(displayed),state=channelState(p,c.id);
 return [...(['steps','both'].includes(state)?[['Convert steps to notes',()=>{stayOn(p.id);convertSteps(c,p);}]]:[]),
  ...(['notes','both'].includes(state)?[['Convert notes to steps',()=>{stayOn(p.id);convertNotes(c,p);}]]:[])];
}
const panText=v=>v===0?'Center':Math.round(Math.abs(v)*100)+'% '+(v<0?'L':'R');
function audition(c){
 selectChannel(c);
 if(!Project.record||!engine.playing){engine.hit(c);return;}
 const now=engine.ctx.currentTime,pos=engine.at(now);
 if(practice(now)){engine.hit(c);return;}
 const index=Math.round(pos);
 const frame=engine.frame(index)||engine.frame(Math.floor(pos));
 if(!frame||frame.empty){engine.hit(c);toast('Place a pattern here to record steps.');return;}
 const pending=(engine.warp(index)>engine.phaseAt(now)+.006/engine.stepSeconds||now<engine.countEnd-.006)&&engine.frame(index);
 const pitch=recordStep(c,frame.pattern,frame.i);
 // If the quantized event is still ahead, the scheduler is its monitor.
 if(!pending)engine.hit(c,1,pitch);
 if(displayed===frame.pattern.id)updateStep(c,frame.i);
 drawGraph();
}
function fillTools(){
 const c=current(),p=patternById(displayed);
 function edit(fn,adds=true){
  stayOn(p.id);if(adds&&!gateSteps(c,p))return;
  engine.change(()=>{const track=p.tracks[c.id];for(let i=0;i<p.length;i++)fn(track[i],i);});
  renderRack();commitEdit('Edit steps');
 }
 popup($('tools'),[c.name,
  ...[1,2,4,8].map(n=>[n===1?'Fill every step':'Fill every '+n+' steps',()=>edit((s,i)=>s.on=i%n===0)]),
  ['Randomize hits',()=>edit(s=>s.on=Math.random()<.35)],
  ['Clear steps',()=>edit(s=>Object.assign(s,newStep()),false),'danger']]);
}
function gridSize(){
 const n=patternById(displayed).length;
 $('grid').style.setProperty('--n',n);$('grid').classList.toggle('long',n>32);
 $('grid').style.setProperty('--gridWidth',Math.round(n*(zoom===1&&n===64?sizes.stepFit:sizes.stepLeast)*zoom)+'px');
}
// Whether the steps are wider than the panel, and whether some are hidden at the right.
function showMore(){
 const box=$('rackScroller'),wide=box.classList.contains('wide'),room=box.clientWidth+(wide?sizes.moreSteps:0);
 const needs=parseFloat(getComputedStyle($('grid')).minWidth)>room+.5;
 if(needs!==wide)box.classList.toggle('wide',needs);
 box.classList.toggle('more',needs&&box.scrollLeft+box.clientWidth<box.scrollWidth-12);
}
// A row of empty steps, kept to be copied.
let blankRow=el('div');
function blankSteps(n){
 if(blankRow.children.length!==n)blankRow.replaceChildren(...range(n).map(i=>{const b=el('button','step');b.dataset.i=i;return b;}));
 return blankRow.cloneNode(true).childNodes;
}
// Chrome needs three times as long for a style of its own on each button as for a class,
// so whole percentages, which is what the app writes, are classes.
function installLevels(){
 const sheet=el('style');sheet.textContent=range(101).map(v=>'.v'+v+'{--level:'+v/100+'}').join('');document.head.append(sheet);
}
function setLevel(b,step){
 const whole=Math.round(step.velocity*100),name=step.on&&Math.abs(step.velocity*100-whole)<1e-6?'v'+whole:'';
 if(b.level!==name){if(b.level)b.classList.remove(b.level);if(name)b.classList.add(name);b.level=name;}
 if(step.on&&!name)b.style.setProperty('--level',step.velocity);else if(b.style.length)b.removeAttribute('style');
}
// Steps that still show what was there before. In a big song a new pattern changes
// thousands, so those in view come first and the others over the next frames.
const AT_ONCE=300,PER_FRAME=150;
let waiting=[];
function updateSteps(cells){
 if(cells.length>AT_ONCE){
  const box=$('rackScroller'),wide=stepWidth()||1,first=box.scrollLeft/wide-1,last=first+box.clientWidth/wide+1,top=box.scrollTop,seen=new Map();
  const inView=([c,i])=>{
   if(!seen.has(c.id)){const row=$('row'+c.id);seen.set(c.id,row.offsetTop+row.offsetHeight>top&&row.offsetTop<top+box.clientHeight);}
   return i>=first&&i<=last&&seen.get(c.id);
  };
  // Taken from the end, row by row, so what is in view stands last.
  const near=[],far=[];for(const cell of cells)(inView(cell)?near:far).push(cell);
  waiting=[...far.reverse(),...near.reverse()];
 }else{waiting=[];for(const cell of cells)updateStep(...cell);}
}
function drawWaiting(){for(let n=0;n<PER_FRAME&&waiting.length;n++)updateStep(...waiting.pop());}
const stepsWaiting=()=>waiting.length;
// The list of the Beat Grid. The pattern shown may have been made a moment ago. A song
// that plays comes here at every change of pattern, so the same list is not built again.
function listPatterns(){
 const list=$('pattern'),now=Project.patterns;
 if(list.options.length!==now.length||now.some((p,i)=>list.options[i].value!==String(p.id)||list.options[i].text!==p.name))options(list,now.map(p=>[p.id,p.name]),displayed);
 else list.value=String(displayed);
}
// Another pattern of the same length. Only what differs is drawn, and no control is built again.
function showPattern(id){
 const pattern=patternById(id),previous=patternById(displayed);
 if(!previous||pattern.length!==previous.length||$('marks').children.length!==pattern.length||$('rows').children.length!==Project.channels.length){renderRack(id);return;}
 const old=new Map();for(const [c,i] of waiting){if(!old.has(c.id))old.set(c.id,new Set());old.get(c.id).add(i);}
 setDisplayed(id);setActivePattern(null);
 listPatterns();tint($('pattern'),pattern.color);
 const cells=[];
 for(const c of Project.channels)if($('track'+c.id)&&laneKind(pattern,c)!=='notes')for(let j=0;j<pattern.length;j++){
  const a=previous.tracks[c.id][j],b=pattern.tracks[c.id][j];
  if(a.on!==b.on||a.velocity!==b.velocity||a.pitch!==b.pitch||a.chance!==b.chance||old.get(c.id)?.has(j))cells.push([c,j]);
 }
 updateSteps(cells);syncEditors();drawGraph();
}
// The frame around the step that plays. One element for each row moves over the steps,
// so that Chrome does not draw thousands of them again at every step.
const heads=new Map();
function moveHeads(i=activeColumn,pattern=patternById(displayed)){
 const row=heads.size&&i>=0?$('track'+[...heads.keys()][0]):null,cell=row?.children[i];let x=0,wide=0;
 if(cell){const r=cell.getBoundingClientRect(),left=row.getBoundingClientRect().left;x=Math.round(r.left)-Math.round(left);wide=Math.round(r.right)-Math.round(r.left);}
 for(const [id,head] of heads){
  if(head.hidden!==!cell)head.hidden=!cell;if(!cell)continue;
  head.style.transform='translateX('+x+'px)';if(head.wide!==wide){head.wide=wide;head.style.width=wide+'px';}
  head.classList.toggle('hit',!!pattern?.tracks[id][i]?.on&&!$('row'+id).classList.contains('muted'));
 }
}
function updateStep(c,i){
 touchPhone();
 const b=$('track'+c.id)?.children[i];
 if(!b)return;
 const step=patternById(displayed).tracks[c.id][i];
 b.classList.toggle('active',step.on);setLevel(b,step);
 b.setAttribute('aria-pressed',String(step.on));
 b.title=c.name+' • Step '+(i+1)+' • '+(step.on?'On':'Off')+' • '+pct(step.velocity)+' • '+semis(step.pitch)+' • '+pct(step.chance)+' chance';
 b.setAttribute('aria-label',b.title);
}
function paint(c,i,value,individual=true){
 stayOn();selectChannel(c);
 if(value&&!gateSteps(c,patternById(displayed)))return;
 engine.change(()=>patternById(displayed).tracks[c.id][i].on=value);
 updateStep(c,i);drawGraph();drawRoll();
 if(individual)commitEdit('Toggle step');
}
function stepGesture(e,c){
 if(![0,2].includes(e.button)||!e.target.classList.contains('step'))return;
 e.preventDefault();selectChannel(c);
 const pattern=patternById(displayed),track=pattern.tracks[c.id],group=e.currentTarget;
 let previous=Number(e.target.dataset.i);
 const value=e.button===0&&!track[previous].on;
 paint(c,previous,value,false);
 drag(e,ev=>{
  if(displayed!==pattern.id)return;
  const rect=group.getBoundingClientRect();
  const i=clamp(Math.floor((ev.clientX-rect.left)/(rect.width-13)*pattern.length),0,pattern.length-1);
  if(previous===i)return;
  const lo=Math.min(i,previous),hi=Math.max(i,previous);
  engine.change(()=>{for(let j=lo;j<=hi;j++)track[j].on=value;});
  for(let j=lo;j<=hi;j++)updateStep(c,j);
  previous=i;drawGraph();drawRoll();
 },undefined,value?'Paint steps':'Erase steps');
}
function updateMute(){
 touchPhone();
 const solo=Project.channels.some(c=>c.solo&&instrumentFor(c));
 for(const c of Project.channels){
  const row=$('row'+c.id);
  row.classList.toggle('muted',!instrumentFor(c)||c.mute||(solo&&!c.solo));
  for(const key of ['mute','solo'])toggle(row.querySelector('.'+key),c[key]);
 }
}
// Note lanes give way when the rows have too little room, down to the height of a
// step. Steps never shrink.
function fitLanes(){
 const {notes,both}=laneRows(),box=$('rackScroller'),grid=$('grid');
 const room=box.clientHeight-sizes.ruler-(Project.channels.length-notes-both)*sizes.row-grid.querySelectorAll('.turned').length*sizes.rowBack;let less=0;
 const lane=(full,by)=>Math.max(sizes.step,full-by),tall=by=>notes*(lane(sizes.noteBox,by)+sizes.rowNotes-sizes.noteBox)+both*(lane(sizes.preview,by)+sizes.rowBoth-sizes.preview);
 if(box.clientHeight)while(tall(less)>room&&less<sizes.preview-sizes.step)less++;
 const noteBox=lane(sizes.noteBox,less),preview=lane(sizes.preview,less);
 for(const [name,v] of [['note-box',noteBox],['row-notes',noteBox+sizes.rowNotes-sizes.noteBox],['preview',preview],['row-both',preview+sizes.rowBoth-sizes.preview]])grid.style.setProperty('--'+name,v+'px');
}
// One row right of the channel name: buttons, a box with the notes, or both.
function laneKind(p,c){return channelState(p,c.id)==='both'?'both':usesNotes(p,c)?'notes':'steps';}
function fillLane(c,p,kind){
 const row=$('row'+c.id),lane=row.querySelector('.lane');
 row.dataset.kind=kind;forgetView(c.id);heads.delete(c.id);lane.replaceChildren();row.querySelector('.bothTag')?.remove();
 const back=kind==='notes'&&turnedToNotes(c,p)?boxesBack(c,p):null;row.classList.toggle('turned',!!back);
 if(kind!=='notes'){
  const group=el('div','steps');group.id='track'+c.id;
  group.append(...blankSteps(p.length));group.onpointerdown=e=>stepGesture(e,c);
  // Enter and Space on a step. A click with the mouse is a gesture.
  group.onclick=e=>{const i=Number(e.target.dataset.i);if(e.detail===0&&e.target.classList.contains('step'))paint(c,i,!patternById(displayed).tracks[c.id][i].on);};
  const head=el('i','stepHead');head.hidden=true;heads.set(c.id,head);
  lane.append(group,head);for(let i=0;i<p.length;i++)updateStep(c,i);
 }
 if(kind==='steps')return;
 const box=kind==='notes'?btn('','',()=>openRoll(c),'noteBox'):el('div','notePreview');
 box.append(...noteView(c,p,kind));lane.append(box);
 if(back)lane.append(btn(back[0],'These steps became notes. Turn the notes of '+c.name+' back into steps',back[1],'boxesBack'));
 if(kind==='both'){
  // Part of the name button, which is taller here. A click on it says what to do.
  const tag=el('small','bothTag','Steps + notes');tag.title='This channel plays its steps and its notes in this pattern. Click to convert them';
  row.querySelector('.channel .name').append(tag);
 }
}
function nameBox(c,p){
 const box=$('row'+c.id).querySelector('.noteBox');if(!box)return;
 const text=c.name+', '+count(p.notes[c.id].filter(n=>inside(p,n)).length,'note','notes')+'. Open the Piano Roll';
 box.title=text;box.setAttribute('aria-label',text);
}
// After any change of notes or steps. Only rows that changed their kind are built again.
function reflectNotes(){
 touchPhone();
 const p=patternById(displayed);let step=null;
 if(!p)return;
 let built=false;
 for(const c of Project.channels){
  const row=$('row'+c.id),kind=laneKind(p,c);
  if(row&&row.dataset.kind!==kind){fillLane(c,p,kind);built=true;}
 }
 if(built)fitLanes();
 for(const c of Project.channels){
  const row=$('row'+c.id);if(!row)continue;
  if(row.dataset.kind==='steps')continue;
  nameBox(c,p);step??=stepWidth();drawView(c.id,step,p);
 }
}
function reflectSteps(c=current()){
 for(let i=0;i<patternById(displayed).length;i++)updateStep(c,i);
 drawGraph();
}
function renderRack(patternId){
 touchPhone();
 const playingFrame=engine.playing&&Project.mode==='song'&&!held?engine.frame(engine.at(engine.ctx.currentTime)):null;
 const p=patternById(patternId)||playingFrame?.pattern||selectedPattern();
 waiting=[];setDisplayed(p.id);setActiveColumn(-1);setActivePattern(null);
 listPatterns();
 tint($('pattern'),p.color);
 for(const b of $('lengths').children)toggle(b,Number(b.textContent)===p.length);
 gridSize();
 $('marks').replaceChildren(...range(p.length).map(i=>btn(String(i+1),'Seek to step '+(i+1),()=>{
  seekRoll(i);
 },'mark'+(i%4===0?' beat':''))));
 $('rows').replaceChildren();clearViews();heads.clear();
 Project.channels.forEach((c,index)=>{
  const row=el('div','row'+(c.id===selected?' selected':''));row.id='row'+c.id;row.dataset.id=c.id;tint(row,c.color);
  const left=el('div','left');left.oncontextmenu=e=>context(c,e);
  left.addEventListener('pointerdown',()=>selectChannel(c),true);
  for(const key of ['mute','solo']){
   left.append(btn(key==='mute'?'M':'S',(key==='mute'?'Mute ':'Solo ')+c.name,()=>{
    engine.change(()=>{c[key]=!c[key];engine.sync();});updateMute();commitEdit((key==='mute'?'Mute ':'Solo ')+c.name);
   },'mini '+key));
  }
  left.append(parameter(channelKnob(c,'volume')),parameter(channelKnob(c,'pan')));
  const route=el('select','route');route.title='Mixer output • 00 goes directly to master';
  route.setAttribute('aria-label',c.name+' mixer output');
  options(route,routes().map(([i])=>[i,pad(i)]),c.route);
  route.onchange=()=>routeChannel(c,Number(route.value));left.append(route);
  const channel=el('div','channel');
  const def=instrumentFor(c);
  const lost=def&&(def.capabilities.refs.some(key=>!library.cache.has(c[key]))||def.id==='drumPads'&&soundSlots(c).some(slot=>!library.cache.has(slot.sampleId)));
  if(!def||lost){channel.classList.add('lost');channel.title=def?'Missing sample · Double-click to replace':unavailableName(c);}
  channel.append(btn('','Play '+c.name+(index<8?' ('+(index+1)+')':''),()=>audition(c),'audition',def&&Object.hasOwn(paths,c.type)?c.type:'synth'),
    btn(c.name,'Select '+c.name+' • Double-click for settings • Right-click for menu',e=>{
     selectChannel(c);
     // Some browsers send a click on a part of a button to the button itself, so the place counts too.
     const tag=e.currentTarget.querySelector('.bothTag'),at=tag?.getBoundingClientRect();
     if(tag&&(e.target===tag||e.clientY>=at.top&&e.clientY<=at.bottom))popup(tag,['Steps and notes',...conversions(c),'Both play in this pattern.']);
    },'name'));
  if(!def){
   channel.firstChild.disabled=true;channel.lastChild.title=unavailableName(c);
   channel.lastChild.textContent='⚠ '+c.name;
  }
  channel.lastChild.ondblclick=()=>settings(c);
  channel.append(btn('FX','Open the mixer insert for '+c.name,()=>channelFX(c),'fxJump'));
  left.append(channel);
  row.append(left,el('div','lane'));$('rows').append(row);fillLane(c,p,laneKind(p,c));
 });
 fitLanes();showMore();updateMute();drawGraph();syncEditors();
}
const graphParams={
 velocity:{min:0,max:1,reset:.85,label:'Velocity',format:pct},
 pitch:{min:-24,max:24,reset:0,label:'Pitch',format:semis},
 chance:{min:0,max:1,reset:1,label:'Probability',format:pct}
};
function graphGeometry(){
 const box=$('graphBox'),rect=box.getBoundingClientRect(),marks=$('marks');
 const first=marks.firstChild.getBoundingClientRect(),second=marks.children[1].getBoundingClientRect();
 const spacing=second.left-first.left;
 const start=first.left-rect.left+first.width/2-spacing/2;
 const gutter=Math.max(0,$('ruler').firstChild.getBoundingClientRect().right-rect.left);
 return {w:box.clientWidth,h:box.clientHeight,spacing,start,gutter};
}
// A song that plays draws the graph at every step, for the lit column. A channel with notes has none.
function drawGraphColumn(){if(!usesNotes(patternById(displayed),current()))drawGraph();}
function drawGraph(){
 if(!graphVisible||!views.Rack||!$('marks').firstChild)return;
 const c=current(),p=patternById(displayed),track=p.tracks[c.id],key=$('laneMode').value;
 const {min,max}=graphParams[key],canvas=$('graph'),idle=usesNotes(p,c);
 const {w,h,spacing,start,gutter}=graphGeometry();
 if(h<1||w<1)return;
 $('laneName').replaceChildren(el('i','swatch'),c.name);tint($('laneName'),c.color);
 canvas.style.width=w+'px';canvas.style.height=h+'px';
 const g=canvas2d(canvas,w,h),top=6,bottom=h-12;
 if(idle){
  g.font=canvasFont(sizes.textSize);g.textAlign='center';g.fillStyle=colors.quiet;
  g.fillText(USES_NOTES,w/2,h/2+4);return;
 }
 const y=v=>top+(max-v)/(max-min)*(bottom-top);
 g.font=canvasFont();g.textAlign='right';g.fillStyle=colors.quiet;
 for(const v of [min,(min+max)/2,max]){
  g.fillText(graphParams[key].format(v),gutter-14,y(v)+3);
  g.fillStyle=colors.soft;g.fillRect(gutter,y(v),w-gutter,1);g.fillStyle=colors.quiet;
 }
 g.save();g.beginPath();g.rect(gutter,0,w-gutter,h);g.clip();
 for(let i=0;i<p.length;i++){
  const step=track[i],x=start+(i+.5)*spacing,yy=y(step[key]),size=clamp(spacing*.42,4,24);
  g.fillStyle=i===activeColumn?colors.hover:colors.night;g.fillRect(x-spacing*.48,0,spacing*.96,h);
  g.globalAlpha=step.on?1:.35;g.fillStyle=step.on?c.color:colors.line;
  g.fillRect(x-size/2,Math.min(yy,y(0)),size,Math.abs(yy-y(0)));
  g.globalAlpha=step.on?1:.45;g.fillRect(x-size/2-1,yy-2,size+2,4);
  g.globalAlpha=1;
 }
 g.restore();
}

function installRack(){
 installLevels();
 $('graph').repaint=drawGraph;
 // The border changes the size again, so it waits for the next picture.
 const more=()=>requestAnimationFrame(showMore);
 new ResizeObserver(()=>{more();drawViews();moveHeads();}).observe($('marks'));
 new ResizeObserver(()=>{more();fitLanes();drawViews();}).observe($('rackScroller'));
 $('add').onclick=()=>pluginPicker('Add Channel',instrumentRegistry,type=>{
  const d=instrumentRegistry[type];
  if(d.add){d.add();return;}
  addChannel(type);
  if(!d.openOnAdd)settings(current());
  engine.hit(current());
 });
 $('tools').onclick=fillTools;
 for(const n of limits.PATTERN_LENGTHS){
  const b=btn(String(n),'Set length to '+n+' steps. Shortening removes steps beyond the new end. Undo restores them.',()=>{
   const p=patternById(displayed);
   if(p.length===n)return;
   const resize=()=>{
    if(!Project.patterns.includes(p))return;
    stayOn(p.id);
    engine.change(()=>{
     for(const track of Object.values(p.tracks)){
      while(track.length<n)track.push(newStep());
      track.length=n;
     }
     p.length=n;
    },true);renderRack();commitEdit('Change pattern length');layoutPlaylist();
   };
   const empty=newStep();
   if(n<p.length&&Object.values(p.tracks).some(t=>t.slice(n).some(step=>Object.keys(empty).some(k=>step[k]!==empty[k])))){
    confirmAction('Shorten pattern','Remove programmed steps after step '+n+' on every channel? Piano Roll notes are kept. Undo restores the steps.',resize);
   }else resize();
  });
  $('lengths').append(b);
 }
 $('laneMode').onchange=drawGraph;
 $('rackScroller').onscroll=()=>{showMore();drawGraph();};
 $('resetGraph').onclick=()=>{
  const p=patternById(displayed),key=$('laneMode').value,c=current();
  if(usesNotes(p,c)){usesNotesHere(c,p);return;}
  stayOn();engine.change(()=>{for(let i=0;i<p.length;i++)p.tracks[c.id][i][key]=graphParams[key].reset;});
  commitEdit('Reset step '+graphParams[key].label);
  for(let i=0;i<p.length;i++)updateStep(c,i);
  drawGraph();
 };
 $('graph').wheelSpec=e=>{
  const {spacing,start,gutter} = graphGeometry(),x=e.clientX-$('graph').getBoundingClientRect().left;
  if(x<gutter||spacing<=0)return null;
  const c=current(),p=patternHere(),i=Math.floor((x-start)/spacing);
  if(i<0||i>=p.length||usesNotes(p,c))return null;
  const key=$('laneMode').value,config=graphParams[key],cell=p.tracks[c.id][i];
  return {...config,identity:cell,step:key==='pitch'?1:.01,label:'Step '+(i+1)+' · '+config.label,
   get:()=>cell[key],update:value=>{
    stayOn(p.id);engine.change(()=>cell[key]=value);updateStep(c,i);drawGraph();
   }};
 };
 $('graph').onpointerdown=e=>{
  if(![0,2].includes(e.button))return;
  const key=$('laneMode').value,config=graphParams[key],c=current(),p=patternById(displayed);
  const {h,spacing,start,gutter} = graphGeometry(),rect=$('graph').getBoundingClientRect();
  if(e.clientX-rect.left<gutter||spacing<=0||usesNotes(p,c))return;
  let prev=null;
  function edit(ev){
   if(displayed!==p.id)return;
   const i=clamp(Math.floor((ev.clientX-rect.left-start)/spacing),0,p.length-1);
   const frac=clamp((h-12-ev.clientY+rect.top)/Math.max(1,h-18),0,1);
   const v=e.button===2?config.reset:config.min+frac*(config.max-config.min);
   const step=p.tracks[c.id][i],from=prev?.i??i;
   engine.change(()=>{
    for(let j=Math.min(i,from);j<=Math.max(i,from);j++){
     const val=i===from?v:prev.v+(v-prev.v)*(j-from)/(i-from);
     p.tracks[c.id][j][key]=Number(val.toFixed(key==='pitch'?0:2));
     updateStep(c,j);
    }
   });
   prev={i,v};$('value').textContent='Step '+(i+1)+' · '+config.format(step[key]);drawGraph();drawRoll();
  }
  e.preventDefault();stayOn();edit(e);drag(e,edit,()=>$('value').textContent='Drag to edit','Edit step '+config.label);
 };
}

export {paint,addChannel,audition,drawGraph,drawGraphColumn,moveHeads,drawWaiting,showPattern,stepsWaiting,graphGeometry,gridSize,insertChannel,insertChannels,installRack,panText,reflectNotes,reflectSteps,
 removeChannel,renderRack,routeChannel,routes,selectChannel,updateMute,updateStep};
