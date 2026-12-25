// Clankbox on a phone, on the same song and the same engine. Sideways it is an instrument for
// two thumbs, upright a player. Where the phone does not turn its picture, the instrument stands
// turned on the upright page. It only changes what a thumb changes here, nothing else in the song.
import * as limits from '../core/limits.js';
import {blend,colors,corners,sizes} from '../theme.js';
import {clamp,range} from '../core/math.js';
import {Project,barSize,beatSize,byId,opensIn,patternById,performanceSettings} from '../core/project.js';
import {capabilities,instrumentFor} from '../core/registry.js';
import {channelState,inside,usesNotes} from '../core/steps-or-notes.js';
import {barAfter,barFilled,copyBar} from '../core/copy-bar.js';
import {guessScale,scales} from '../core/scale.js';
import {padNames} from '../core/pads.js';
import {linksWork} from '../core/song-link.js';
import {noteName} from '../storage/library.js';
import {engine} from '../engine/audio-engine.js';
import {$,btn,canvas2d,el,options,paths,pct,tint,toast,toggle} from './dom.js';
import {modal,popup,tip} from './controls.js';
import {act} from '../core/journal.js';
import {commitEdit} from './history.js';
import {activeColumn,activePattern,current,displayed,setDisplayed,setHeld} from './dock.js';
import {drawGraph,hold,paint,renderRack,selectChannel,stayOn,updateMute,updateStep} from './rack.js';
import {pickPattern} from './patterns.js';
import {laneLayout} from './note-box.js';
import {inputOff,inputOn,releaseInputs} from './live.js';
import {paintTransport,setMode,setTempo,startAudio} from './transport.js';
import {notesChanged} from './piano-roll.js';
import {syncDirty} from './projects.js';
import {songSeek} from './playlist.js';
import {linkWaiting,showOnStart} from './song-link.js';
import {safe} from './browser.js';

// A finger that stays for HOLD ms sets how hard a step hits. One that leaves again before SLOW ms, without having moved, was a slow tap.
const HOLD=260,SLOW=450,TWICE=500,SLIP=10,TRAVEL=150,LIGHTS=12,SWIPE=45,GLOW=1400;
// How much of a pattern the grid shows. It belongs to the phone and not to the song.
const VIEWS=['close','normal','whole'],CLOSE=8,WHOLE=64,viewNames={close:'Close',normal:'Normal',whole:'Whole pattern'};
let on=false,tab='beat',page=0,part=0,zoom='normal',dirty=true,rows=[],lit=-1,scale=null,scaleOf=null,octave=null,entries=[],entry=-1,wide=false,turned=false;
export const onPhone=()=>on;
// Something of the song or the transport is different. Drawn with the next picture.
export const touchPhone=()=>{dirty=true;};
const small=matchMedia('(pointer:coarse)');
const wanted=()=>small.matches&&(innerWidth<600||Math.min(screen.width,screen.height)<600);
const pattern=()=>patternById(displayed);
// What the screen shows at once: a bar, or as many short ones as make half a bar of four quarters.
const pageSize=()=>{const size=barSize();return size*Math.ceil(8/size);};
const pages=p=>Math.ceil(p.length/pageSize());
// What stands on the screen now: from which step on, and how many. Whole bars, or the parts of one.
const closeUp=()=>{const size=pageSize();return size%CLOSE&&size/2<=CLOSE&&size%2===0?size/2:CLOSE;};
const together=()=>Math.max(1,Math.floor(WHOLE/pageSize()));
function seen(p,how=zoom){
 const size=pageSize(),bar=page*size,first=how==='whole'?Math.floor(page/together())*together()*size:how==='close'?bar+part*closeUp():bar,
  span=how==='whole'?together()*size:how==='close'?Math.min(closeUp(),bar+size-first):size;
 return {first,span,count:Math.min(span,p.length-first)};
}
// Whoever changes something hears it again and again: the pattern on the screen repeats. Only somebody who chose Song keeps the
// song, and then the screen stays with the pattern they changed. Both belong to the open song and are saved nowhere.
let songOf=null,chosen=false,worked=false,loopOff=false,notesOf=null,picked=null;
function sameSong(){if(songOf!==Project.history){songOf=Project.history;chosen=worked=loopOff=false;notesOf=picked=null;}}
export const keepsView=()=>{sameSong();return on&&worked;};
// The player goes along with the song, and so does the instrument while it records.
export const followsSong=()=>on&&(!wide||Project.record);
export function workOn(id){
 sameSong();worked=true;
 if(Project.mode!=='song')return;
 if(chosen){hold(id);return;}
 const p=patternById(id),size=pageSize(),{first,count}=seen(p);
 engine.change(()=>{loopOff=!Project.loop;Project.loop=true;Project.mode='pat';Project.pattern=id;},false,true,at=>{
  if(!engine.playing)return first;
  const frame=engine.frame(at),i=frame&&!frame.empty?frame.i:Math.floor(at);
  return (frame?.pattern?.id===id&&i>=first&&i<first+count?i:Math.min(first+i%size,p.length-1))+at%1;
 });
 setHeld(false);if(displayed!==id)setDisplayed(id);syncDirty();paintTransport();
 if(opensIn(Project)==='song')toast('“'+p.name+'” repeats now. Tap Song to hear everything.');
}
function chooseMode(key){
 sameSong();chosen=key==='song';
 if(chosen&&loopOff){loopOff=false;engine.change(()=>{Project.loop=false;});}
 if(chosen&&worked&&Project.pattern!==displayed)Project.pattern=displayed;
 setMode(key);if(chosen)setHeld(worked);dirty=true;
}
// Afterwards the first new note is on the screen, whichever bar the take ended in.
export function showTake({pattern:p,note}){
 if(!on||!Project.patterns.includes(p))return;
 sameSong();worked=true;if(Project.mode==='song'&&engine.state==='stopped')Project.pattern=p.id;else hold(p.id);
 if(displayed!==p.id)setDisplayed(p.id);goTo(Math.floor(note.start/pageSize()));
}
const partsOf=p=>Math.ceil(Math.min(pageSize(),p.length-page*pageSize())/closeUp());
const tool=(id,glyph,title,action)=>{const b=btn('',title,action,'icon',glyph);b.id=id;return b;};

let fingers=0,tallness=0,lastWidth=0,low=false,settling=null;
const LOW=350,NARROW=700,SETTLE=400;
function countFingers(e){
 fingers=e.touches.length;clearTimeout(settling);
 if(!fingers&&on&&tallness!==innerHeight)settling=setTimeout(()=>{if(!fingers)layout();},SETTLE);
}
// A keyboard on the screen makes an upright window wide, and that is no turn.
const typing=()=>document.activeElement?.matches?.('input:not([type=range]),textarea');
function layout(){
 const flat=innerWidth>innerHeight&&!(typing()&&!wide);if(flat)turned=false;
 // The bar with the address comes and goes. The screen follows it only while no finger is down, so nothing moves away under a tap.
 if(!fingers||Math.abs(innerWidth-lastWidth)>1){tallness=innerHeight;lastWidth=innerWidth;document.documentElement.style.setProperty('--view-high',tallness+'px');}
 const next=flat||turned,{dataset}=document.documentElement;
 if(on)dataset.phone=next?'wide':'tall';else delete dataset.phone;
 const across=flat?innerWidth:tallness;low=next&&(flat?tallness:innerWidth)<LOW;document.documentElement.toggleAttribute('data-low',on&&low);document.documentElement.toggleAttribute('data-narrow',on&&across<NARROW);
 document.documentElement.toggleAttribute('data-turned',on&&turned);$('phoneTempo').readOnly=turned;
 if(next===wide)return;
 wide=next;$('phoneDesk').hidden=!wide;$('phonePlayer').hidden=wide;endPress();releaseInputs();dirty=true;roomForToast();
}
// Sideways a message stands over the volume, so that no step is under it.
function roomForToast(){if(on&&wide)document.documentElement.style.setProperty('--toast-wide',$('phoneBar').offsetWidth+'px');}
function turn(to){turned=to;$('menu').hidden=true;layout();}
const canFill=()=>Boolean(document.fullscreenEnabled&&document.documentElement.requestFullscreen);
const fill=()=>document.documentElement.requestFullscreen({navigationUI:'hide'});
// In full screen some phones hold a page on its side by themselves. Then their own lists stand the right way round too.
// Everywhere else, and where that is refused, the picture is turned.
async function turnForMe(){
 $('playerTurn').inert=true;
 try{
  if(canFill()&&screen.orientation?.lock){
   await fill();await screen.orientation.lock('landscape');
   for(let k=0;k<20&&!wide;k++)await new Promise(ok=>setTimeout(ok,50));
  }
 }catch{}finally{$('playerTurn').inert=false;}
 if(on&&!wide)turn(true);
}
export function setPhone(want){
 if(on===want){if(on)layout();return;}
 on=want;if(!on)turned=false;layout();$('phone').hidden=!on;$('phone').inert=$('studio').inert;
 (on?$('phoneNotice'):$('studio')).insertBefore($('storageNotice'),on?null:document.querySelector('.toolbar'));
 // Later sound costs less than a gap. Edits are heard at once all the same.
 engine.leastAhead=on?limits.LOOKAHEAD_PHONE:limits.LOOKAHEAD_MIN;engine.latencyHint=on?'balanced':'interactive';
 if(on&&navigator.audioSession)navigator.audioSession.type='playback';
 showOnStart();
 dirty=true;releaseInputs();if(!on)renderRack();
}
// What the first tap does. A song that came with a link waits for its own button.
export const playsAtOnce=()=>on&&!linkWaiting();

function show(name,own=false){
 if(name==='notes'&&tab!=='notes'&&!own)toMelody();
 if(name!==tab)picked=null;
 tab=name;dirty=true;releaseInputs(s=>s.source==='screen');
 for(const b of $('phoneTabs').children)toggle(b,b.dataset.tab===tab);
 for(const key of ['beat','notes','song'])$('phone-'+key).hidden=key!==tab;
 $('phonePattern').hidden=tab==='song';
}
// Notes opens with the channel somebody last used there, or else with the first one that plays a melody.
function toMelody(){
 sameSong();
 const list=Project.channels.filter(c=>instrumentFor(c)&&capabilities(c).pitched&&keysOf(c)!=='pads'),c=byId(notesOf)??list.find(c=>Project.patterns.some(p=>p.notes[c.id].length))??list[0];
 if(c&&c!==current()){octave=null;selectChannel(c);}
}
function goTo(to,at=0){page=to;part=at;dirty=true;}
// The next bar, the next part of one or the next bars, whichever the screen shows.
function goOn(by){
 const p=pattern(),n=pages(p),most=together();
 if(zoom==='whole'&&tab==='beat'||zoom==='whole'&&tab==='notes'){const to=(Math.floor(page/most)+by)*most;if(to>=0&&to<n)goTo(to);return;}
 if(zoom==='close'&&tab==='beat'){
  if(part+by>=0&&part+by<partsOf(p)){goTo(page,part+by);return;}
  if(page+by>=0&&page+by<n){goTo(page+by);if(by<0)part=partsOf(p)-1;}return;
 }
 if(page+by>=0&&page+by<n)goTo(page+by);
}
// `step` and `row` are what a pinch was around, and `y` is where that was on the grid.
let keepRow=null;
function zoomTo(next,step=null,row=null,y=0){
 if(!next||next===zoom)return;
 zoom=next;if(step!==null){const size=pageSize();page=clamp(Math.floor(step/size),0,pages(pattern())-1);part=next==='close'?Math.floor((step-page*size)/closeUp()):0;}else part=0;
 keepRow=row===null?null:{row,y};dirty=true;act('Phone view '+viewNames[zoom]);
}
function copyOn(){
 // A second tap right after the first one would copy the copy.
 const now=performance.now();if(now-copied<TWICE)return;copied=now;
 const p=pattern(),size=pageSize(),bar=page,next=(bar+1)*size;
 if(!barFilled(p,next,size)){copyTo(p,bar,bar+1);return;}
 const after=barAfter(p,size),box=modal('Copy bar '+barName(bar));box.append(el('p','','Bar '+barName(bar+1)+' has something in it.'));
 const choice=(label,help,to,kind)=>btn(label,help,()=>{if(performance.now()-now<TWICE)return;$('dialog').close();copyTo(p,bar,to);},kind);
 $('dialogFoot').append(choice('Replace bar '+barName(bar+1),'Put the copy there instead',bar+1),...(after===null?[]:[choice('Add as bar '+barName(after/size),'Put the copy at the end',after/size,'primary')]));
 $('dialogFoot').lastChild.focus();
}
let copied=-Infinity;
const barName=i=>i*Math.ceil(8/barSize())+1;
function copyTo(p,bar,to){
 const size=pageSize(),used=Project.playlist.clips.some(c=>c.patternId===p.id);let made=null;
 stayOn();engine.change(()=>{made=copyBar(p,bar*size,size,to*size);});
 if(!made){toast('This is the last bar a pattern can have.');return;}
 commitEdit('Copy bar '+barName(bar)+' to bar '+barName(to));renderRack(p.id);goTo(to);
 toast('Copied to bar '+barName(to)+'.'+(made.grew&&used?' In the song, '+p.name+' keeps its old length.':''));
}

/* Beat */
let press=null;
// How far down a finger is on the instrument, which may stand turned.
const down=e=>turned?-e.clientX:e.clientY;
function level(at){
 const {c,i,step,y,from}=press,v=Math.round(clamp(from+(y-at)/TRAVEL,.05,1)*100)/100;
 if(v!==step.velocity){engine.change(()=>{step.velocity=v;});updateStep(c,i);dirty=true;}
 const r=press.cell.getBoundingClientRect();tip(turned?{clientX:r.right+4,clientY:r.top+30}:{clientX:r.left-20,clientY:r.top-14},pct(v));
}
// The browser sends a click after a long press as well, sometimes a good while later. "done" stays until the next finger,
// so that this click does not take the step away again.
function endPress(e){
 if(!press||press.done||e&&e.pointerId!==press.id)return;
 clearTimeout(press.timer);
 if(press.held){
  const {c,i,step,was,from}=press,slow=e?.type==='pointerup'&&was.on&&step.velocity===from&&!press.moved&&performance.now()-press.since<SLOW;
  $('tip').hidden=true;press={done:true};
  if(slow){paint(c,i,false);dirty=true;}else{commitEdit('Edit step Velocity');drawGraph();}
 }else press=null;
}
// A second finger or a swipe takes back what the first finger began, before it is an edit.
function dropPress(){
 if(!press||press.done)return;
 clearTimeout(press.timer);
 if(press.held){const {c,i,step,was}=press;engine.change(()=>{Object.assign(step,was);});updateStep(c,i);$('tip').hidden=true;drawGraph();dirty=true;}
 press=null;
}
function stepPress(e){
 const cell=e.target.closest('.phoneStep');if(!cell||e.button!==0||press)return;
 const c=byId(Number(cell.closest('.phoneRow').dataset.id)),i=Number(cell.dataset.i);
 if(gesture)return;
 press={id:e.pointerId,x:e.clientX,at:e.clientY,y:down(e),cell,c,i,held:false,since:performance.now(),timer:setTimeout(()=>{if(holdStep())navigator.vibrate?.(12);},HOLD)};
}
function holdStep(){
 const {c,i}=press,was={...pattern().tracks[c.id][i]};clearTimeout(press.timer);if(!was.on)paint(c,i,true,false);else stayOn();
 const step=pattern().tracks[c.id][i];if(!step.on){press=null;return false;}
 Object.assign(press,{held:true,step,was,from:step.velocity});level(press.y);dirty=true;return true;
}
// Where the list has nothing to scroll, up and down on a step that is on can only mean how hard it hits.
const upDown=(x,y)=>turned?Math.abs(x-press.x)>Math.abs(y-press.at):Math.abs(y-press.at)>Math.abs(x-press.x);
const sets=(x,y)=>{const list=$('phone-beat');return list.scrollHeight<=list.clientHeight+1&&pattern().tracks[press.c.id][press.i]?.on&&upDown(x,y);};
function installSteps(box){
 document.addEventListener('pointerdown',()=>{if(press?.done)press=null;},true);
 box.addEventListener('pointerdown',stepPress);
 box.addEventListener('pointermove',e=>{
  if(!press||press.done||e.pointerId!==press.id)return;
  const far=Math.hypot(e.clientX-press.x,e.clientY-press.at);
  if(!press.held&&far>SLIP){if(gesture||!sets(e.clientX,e.clientY)){endPress(e);return;}holdStep();}
  if(press?.held){press.moved||=far>SLIP/2;level(down(e));}
 });
 for(const type of ['pointerup','pointercancel'])box.addEventListener(type,endPress);
 // The list must not scroll under a finger that sets how hard a step hits.
 box.addEventListener('touchmove',e=>{
  const t=e.touches[0];if(!press||press.done||!e.cancelable||e.touches.length>1)return;
  if(press.held||Math.hypot(t.clientX-press.x,t.clientY-press.at)>SLIP/2&&sets(t.clientX,t.clientY))e.preventDefault();
 },{passive:false});
 box.addEventListener('click',e=>{
  const cell=e.target.closest('.phoneStep');if(!cell||press&&!(press.done&&!e.detail))return;
  const c=byId(Number(cell.closest('.phoneRow').dataset.id)),i=Number(cell.dataset.i);
  if(gesture)return;
  paint(c,i,!pattern().tracks[c.id][i].on);dirty=true;
 });
 box.addEventListener('keydown',e=>{
  const cell=e.target.closest('.phoneStep'),by={ArrowUp:.05,ArrowDown:-.05}[e.key];if(!cell||!by)return;
  const c=byId(Number(cell.closest('.phoneRow').dataset.id)),i=Number(cell.dataset.i),step=pattern().tracks[c.id][i];if(!step.on)return;
  e.preventDefault();stayOn();engine.change(()=>{step.velocity=Math.round(clamp(step.velocity+by,.05,1)*100)/100;});updateStep(c,i);commitEdit('Edit step Velocity');
 });
}
// Two fingers change the view, and one that goes sideways turns the page. Neither sets a step.
let gesture=null;
const across=t=>turned?t.clientY:t.clientX,below=t=>turned?-t.clientX:t.clientY;
function installGestures(box,around,views){
 let from=null;
 const spread=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY),end=()=>{gesture=null;from=null;};
 // A new view builds new steps. The old ones still get the fingers that came down on them, but no longer pass them on.
 const lost=e=>{if(!e.currentTarget.isConnected)on[e.type](e);};
 box.addEventListener('touchstart',e=>{
  const t=e.touches;for(const type in on)e.target.addEventListener(type,lost,{passive:false});
  if(t.length===2){dropPress();gesture='pinch';from={far:spread(t),x:(across(t[0])+across(t[1]))/2,y:(below(t[0])+below(t[1]))/2};if(e.cancelable)e.preventDefault();}
  else if(t.length===1){gesture=null;from={x:across(t[0]),y:below(t[0]),top:box.scrollTop,time:e.timeStamp};}
 },{passive:false});
 const on={touchmove(e){
  const t=e.touches;if(!from)return;
  if(gesture==='pinch'){
   if(e.cancelable)e.preventDefault();if(t.length<2)return;
   const ratio=spread(t)/from.far,at=views.indexOf(views.includes(zoom)?zoom:'normal'),next=ratio>1.35?views[at-1]:ratio<.74?views[at+1]:null;
   if(next){zoomTo(next,...around(from.x,from.y));from.far=spread(t);}else if(ratio>1.35||ratio<.74)from.far=spread(t);
  }
 },touchend(e){
  if(gesture==='pinch'){if(e.cancelable)e.preventDefault();if(!e.touches.length)setTimeout(end);return;}
  const t=e.changedTouches[0];if(!from||!t||press?.held||press?.done){if(e.cancelable)e.preventDefault();from=null;return;}
  const x=across(t)-from.x,y=below(t)-from.y;if(Math.abs(x)>SWIPE&&Math.abs(x)>1.6*Math.abs(y)&&Math.abs(box.scrollTop-from.top)<8){dropPress();goOn(x<0?1:-1);if(e.cancelable)e.preventDefault();}
  from=null;
 },touchcancel(){dropPress();end();}};
 for(const type in on)box.addEventListener(type,on[type],{passive:false});
}
// A finger along the page would take the browser back to the page before. style.css says which way each list
// scrolls, and that alone keeps the page. But then browsers lose a quick tap right after the swipe, so it is stopped here as well.
function installStay(){
 let from=null;
 document.addEventListener('touchstart',e=>{
  const t=e.touches[0],node=e.target;from=null;if(!on||e.touches.length>1||node.closest?.('input,select,textarea'))return;
  const list=node.closest?.('.phoneView,#phonePlayer,#wake,#content,#menu');from={x:t.clientX,y:t.clientY,list,scrolls:list?getComputedStyle(list).touchAction.includes('pan-x')?'x':'y':'',way:''};
 },{passive:true,capture:true});
 document.addEventListener('touchmove',e=>{
  if(!from||e.touches.length>1)return;
  const t=e.touches[0],x=t.clientX-from.x,{list}=from;
  if(!from.way){
   from.way=Math.abs(x)>Math.abs(t.clientY-from.y)?'x':'y';
   // A turned list scrolls along the page. At its end the finger would be the browser's again.
   if(from.way==='x'&&from.scrolls==='x'&&(x>0?list.scrollTop>=list.scrollHeight-list.clientHeight-1:list.scrollTop<=0))from.way='end';
  }
  if(from.way!==from.scrolls&&e.cancelable)e.preventDefault();
 },{passive:false,capture:true});
}
// The step and the row under a place on the screen, given along and across the instrument.
function placeOn(x,y){
 const r=(rows[0]?.lane??$('phonePicture')).getBoundingClientRect(),left=turned?r.top:r.left,width=turned?r.height:r.width,{first,span,count}=seen(pattern());
 const step=first+clamp(Math.floor((x-left)/width*span),0,count-1),list=$('phone-beat').getBoundingClientRect(),top=turned?-list.right:list.top;
 const row=rows.findIndex(q=>{const b=q.node.getBoundingClientRect(),from=turned?-b.right:b.top;return y<from+(turned?b.width:b.height);});
 return [step,row<0?null:row,y-top];
}
function buildRow(c){
 const node=el('div','phoneRow'),known=instrumentFor(c);node.dataset.id=c.id;tint(node,c.color);
 const name=btn(c.name,'Play '+c.name,()=>{selectChannel(c);dirty=true;if(known)engine.hit(c);},'phoneName',known&&Object.hasOwn(paths,c.type)?c.type:'synth');
 const mute=btn('','Mute '+c.name,()=>{engine.change(()=>{c.mute=!c.mute;engine.sync();});updateMute();commitEdit('Mute '+c.name);},'phoneMute','speaker');
 const lane=el('div','phoneLane');node.append(name,mute,lane);
 return {c,type:c.type,name:c.name,color:c.color,node,mute,lane,play:name,kind:'',first:-1,count:0,cells:[],drawn:[],canvas:null};
}
function cells(row,count,first){
 if(row.kind!=='steps'||row.count!==count){
  row.lane.replaceChildren(...row.cells=range(count).map(()=>{const b=el('button','phoneStep');b.append(el('i'));return b;}));row.count=count;row.kind='steps';row.canvas=null;row.first=-1;
 }
 const track=pattern().tracks[row.c.id],beat=beatSize();
 row.cells.forEach((b,j)=>{
  const i=first+j,step=track[i],key=step.on?step.velocity:-1;
  if(row.first===first&&row.drawn[j]===key)return;
  row.drawn[j]=key;b.dataset.i=i;b.classList.toggle('active',step.on);b.classList.toggle('odd',Math.floor(j/beat)%2===1);
  b.style.setProperty('--level',step.on?step.velocity:0);b.setAttribute('aria-pressed',String(step.on));
  b.setAttribute('aria-label',row.c.name+', step '+(i+1)+(step.on?', '+pct(step.velocity):''));
 });
 row.first=first;
}
function picture(canvas,c,p,from,span,mark=null){
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const g=canvas2d(canvas,w,h),step=w/span,beat=beatSize(),list=p.notes[c.id].filter(n=>inside(p,n)),shown=list.filter(n=>n.start<from+span&&n.start+n.length>from);
 for(let i=0;i<span;i+=beat){g.fillStyle=blend(c.color,colors.night,i/beat%2?.1:.18);g.fillRect(i*step,0,beat*step+1,h);}
 if(!shown.length)return;
 // One height for the whole pattern, so that a part does not jump when the bar turns.
 const {bar:tall,at}=laneLayout(list,h);
 for(const n of shown){
  const x=(Math.max(n.start,from)-from)*step+1,end=(Math.min(n.start+n.length,from+span)-from)*step-1;
  g.fillStyle=blend(c.color,colors.night,.6+.4*n.velocity);g.beginPath();g.roundRect(x,at.get(n.key),Math.max(3,end-x),tall,Math.min(corners.small,tall/2));g.fill();
  if(n.id===mark){g.strokeStyle=colors.text;g.lineWidth=2;g.stroke();}
 }
}
// All bars of a row as a picture. Its steps are too small to hit, so a tap opens the bar.
function stepsPicture(canvas,c,p,from,span,count){
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const g=canvas2d(canvas,w,h),step=w/span,beat=beatSize(),size=pageSize(),track=p.tracks[c.id];
 for(let i=0;i<count;i++){
  const s=track[from+i],x=i*step,edge=i%size===0?2:.5;
  g.fillStyle=s.on?blend(c.color,colors.night,.45+.55*s.velocity):Math.floor(i%size/beat)%2?colors.hover:colors.stepOff;
  g.beginPath();g.roundRect(x+edge,2,Math.max(1,step-edge-.5),h-4,Math.min(corners.hair,step/3));g.fill();
 }
}
function wholeLane(row,p,first,span,count,notes){
 if(row.kind!=='whole'){
  row.canvas=el('canvas');const open=btn('',row.c.name+', the whole pattern. Open a bar',e=>{
   if(gesture)return;
   const r=open.getBoundingClientRect(),at=e.detail?(turned?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width):0,now=seen(pattern());zoomTo('normal',e.detail?now.first+clamp(Math.floor(at*now.span),0,now.count-1):page*pageSize());
  },'phoneNotes');open.append(row.canvas);row.lane.replaceChildren(open);row.cells=[];row.kind='whole';
 }
 if(notes)picture(row.canvas,row.c,p,first,span);else stepsPicture(row.canvas,row.c,p,first,span,count);
}
function notesLane(row,p,first,count){
 if(row.kind!=='notes'){
  row.canvas=el('canvas');const open=btn('','Notes of '+row.c.name+'. Open the keyboard',()=>{if(gesture)return;selectChannel(row.c);notesOf=row.c.id;octave=null;show('notes',true);},'phoneNotes');
  open.append(row.canvas);row.lane.replaceChildren(open);row.cells=[];row.kind='notes';
 }
 picture(row.canvas,row.c,p,first,count);
}
// All rows fit where they can. Otherwise the last one is cut in half, so that everybody sees there is more.
const rowGap=()=>low?sizes.phoneGapLow:sizes.phoneGap;
function rowPitch(lines){
 const room=$('phone-beat').clientHeight,least=(sizes.phoneStep+rowGap())*(zoom==='close'?2.1:1);if(!room||!lines)return least;
 return lines*least<=room?Math.min(room/lines,1.4*least):room/(Math.max(1,Math.floor(room/least-.4))+.5);
}
function drawBeat(p){
 const list=$('phone-beat').firstChild,same=rows.length===Project.channels.length&&rows.every((r,k)=>{const c=Project.channels[k];return r.c===c&&r.name===c.name&&r.color===c.color&&r.type===c.type;});
 if(!same){rows=Project.channels.map(buildRow);list.replaceChildren(...rows.map(r=>r.node),here);lit=-1;}
 const {first,span,count}=seen(p),whole=zoom==='whole',full=Math.ceil(span/Math.ceil(span/16)),lines=whole?1:Math.ceil(Math.min(span,p.length)/full),solo=Project.channels.some(c=>c.solo&&instrumentFor(c));
 for(const row of rows)row.cells[lit]?.classList.remove('now');
 lit=-1;
 list.style.setProperty('--across',full);list.style.setProperty('--row-height',(rowPitch(rows.length*lines)*lines-rowGap()).toFixed(2)+'px');
 for(const row of rows){
  const {c}=row,silent=c.mute||solo&&!c.solo||!instrumentFor(c);
  row.node.classList.toggle('chosen',c===current());row.node.classList.toggle('silent',silent);row.node.classList.toggle('both',channelState(p,c.id)==='both');toggle(row.mute,c.mute);
  const notes=usesNotes(p,c)||channelState(p,c.id)==='notes';
  if(whole)wholeLane(row,p,first,span,count,notes);else if(notes)notesLane(row,p,first,count);else cells(row,count,first);
 }
 if(keepRow){const {row,y}=keepRow,node=rows[row]?.node;keepRow=null;if(node)$('phone-beat').scrollTop=node.offsetTop-list.offsetTop+node.offsetHeight/2-y;}
 shownHere=null;
}
// In the whole pattern a line goes over all rows. The other views light one step of each row.
const here=el('i');here.id='phoneHere';here.hidden=true;let shownHere='';
function light(){
 const p=pattern(),{first,span,count}=seen(p),step=activePattern===displayed&&activeColumn>=first&&activeColumn<first+count?activeColumn-first:-1,at=zoom==='whole'?-1:step,line=zoom==='whole'&&step>=0?step+'/'+span:'';
 if(line!==shownHere){shownHere=line;here.hidden=!line;if(line){const lane=rows[0]?.lane;if(lane)here.style.transform='translateX('+(lane.offsetLeft+step/span*lane.offsetWidth).toFixed(1)+'px)';}}
 if(at===lit)return;
 for(const row of rows){row.cells[lit]?.classList.remove('now');row.cells[at]?.classList.add('now');}
 lit=at;
}

/* Notes */
const keysOf=c=>instrumentFor(c)?.id==='drumPads'?'pads':'keys';
function startOctave(c){
 const keys=Project.patterns.flatMap(p=>p.notes[c.id].map(n=>n.key)).sort((a,b)=>a-b);
 return clamp(keys.length?Math.floor(keys[keys.length>>1]/12)-1:4,0,8);
}
function buildKeys(){
 const c=current(),box=$('phoneKeys'),list=[];releaseInputs(s=>s.source==='screen');
 if(keysOf(c)==='pads'){
  const names=[...padNames(c)].sort((a,b)=>a[0]-b[0]);box.style.setProperty('--across',4);
  for(const [key,name] of names)list.push([key,name,false]);
  if(!names.length)box.replaceChildren(el('p','infoLine','These pads have no sounds yet. Add them on a computer.'));
 }else{
  const steps=scales[scale.mode];box.style.setProperty('--across',steps.length===12?6:steps.length);
  // The low notes are at the bottom, as on the Piano Roll.
  const across=steps.length===12?6:steps.length,all=range(3).flatMap(o=>steps.map(d=>12*(octave+o)+scale.root+d)).filter(k=>k<=limits.MIDI_MAX);
  for(let i=Math.ceil(all.length/across)-1;i>=0;i--)for(const key of all.slice(i*across,(i+1)*across))list.push([key,noteName(key),(key-scale.root)%12===0]);
 }
 if(!list.length)return;
 box.replaceChildren(...list.map(([key,name,root])=>{
  const b=el('button','phoneKey'+(root?' root':''),name);b.dataset.pitch=key;b.setAttribute('aria-label','Play '+name);
  b.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();b.setPointerCapture(e.pointerId);inputOn('pointer'+e.pointerId,key,performanceSettings.velocity,'screen');};
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>inputOff('pointer'+e.pointerId);
  b.onkeydown=e=>{if((e.key==='Enter'||e.code==='Space')&&!e.repeat){e.preventDefault();e.stopPropagation();inputOn('phoneKey',key,performanceSettings.velocity,'screen');}};
  b.onkeyup=b.onblur=()=>inputOff('phoneKey');return b;
 }));
}
// The note nearest to a tap in the picture. A second tap on it lets go of it again.
const drawn=p=>seen(p,zoom==='whole'?'whole':'normal');
function pickNote(e){
 if(gesture||Project.record)return;
 const p=pattern(),c=current(),canvas=$('phonePicture'),r=canvas.getBoundingClientRect(),w=canvas.clientWidth,h=canvas.clientHeight,{first,count}=drawn(p);
 const x=turned?e.clientY-r.top:e.clientX-r.left,y=turned?r.right-e.clientX:e.clientY-r.top,list=p.notes[c.id].filter(n=>inside(p,n)),step=w/count;if(!list.length)return;
 const {bar:tall,at}=laneLayout(list,h),far=n=>{const from=(n.start-first)*step,to=from+n.length*step;return Math.hypot(Math.max(from-x,0,x-to),Math.max(at.get(n.key)-y,0,y-at.get(n.key)-tall));};
 const near=list.filter(n=>n.start<first+count&&n.start+n.length>first).sort((a,b)=>far(a)-far(b))[0];
 picked=near&&near.id!==picked?near.id:null;dirty=true;
}
function deleteNote(){
 const p=pattern(),c=current(),id=picked;picked=null;dirty=true;if(!p.notes[c.id].some(n=>n.id===id))return;
 stayOn();p.notes[c.id]=p.notes[c.id].filter(n=>n.id!==id);notesChanged();commitEdit('Delete note');
}
let keysFor='';
function drawNotes(p){
 const c=current();notesOf=c.id;if(Project.record||!p.notes[c.id].some(n=>n.id===picked&&inside(p,n)))picked=null;
 if(scaleOf!==Project.history){scaleOf=Project.history;scale=guessScale(Project);octave=null;}
 if(octave===null)octave=startOctave(c);
 const playable=Project.channels.filter(q=>instrumentFor(q)&&(capabilities(q).pitched||capabilities(q).targets||keysOf(q)==='pads'||q===c)),list=$('phoneChannel');
 const names=playable.map(q=>[q.id,q.name]);if(list.dataset.names!==JSON.stringify(names)){options(list,names,c.id);list.dataset.names=JSON.stringify(names);}list.value=String(c.id);tint(list,c.color);
 $('phoneRoot').value=scale.root;$('phoneMode').value=scale.mode;for(const n of [$('phoneRoot'),$('phoneMode'),$('phoneOctave')])n.hidden=keysOf(c)==='pads'||picked!==null&&n!==$('phoneOctave');$('phoneDelete').hidden=picked===null;
 const key=[c.id,c.type,scale.root,scale.mode,octave,keysOf(c)==='pads'?JSON.stringify([...padNames(c)]):''].join('/');
 if(key!==keysFor){keysFor=key;buildKeys();}
 tint($('phone-notes'),c.color);
 const {first,count}=drawn(p);picture($('phonePicture'),c,p,first,count,picked);
 toggle($('phoneRecord'),Project.record);$('phoneRecord').lastChild.textContent=Project.record?'Recording':'Record';
}
function record(){
 sameSong();
 if(!Project.record&&Project.mode==='song'){
  // Into the pattern on the screen, not into the one the song begins with.
  if(!engine.playing){pickPattern(displayed);chooseMode('pat');toast('Recording into '+pattern().name);}else if(!chosen)workOn(displayed);
 }
 const was=engine.playing;$('record').click();if(Project.record&&!was)startAudio(true);dirty=true;
}

/* Song */
function playSong(from){chooseMode('song');songSeek(from);startAudio(true);}
function drawSong(){
 const box=$('phoneSong'),clips=Project.playlist.clips.filter(c=>c.type==='pattern').sort((a,b)=>a.start-b.start||a.track-b.track),at=new Map();
 for(const c of clips){if(!at.has(c.start))at.set(c.start,[]);at.get(c.start).push(c);}
 entries=[...at].map(([start,list])=>({start,end:Math.max(...list.map(c=>c.start+c.length)),list}));entry=-1;
 const alone=opensIn(Project)!=='song';$('phoneSongPlay').hidden=alone;$('phoneStudio').hidden=alone;
 box.replaceChildren(...entries.map(({start,end,list})=>{
  const names=[...new Set(list.map(c=>patternById(c.patternId)?.name))].join(' + '),first=Math.floor(start/barSize())+1,long=Math.max(1,Math.round((end-start)/barSize()));
  const b=btn('','Play from bar '+first,()=>playSong(start),'phoneClip');tint(b,patternById(list[0].patternId)?.color??colors.line);
  b.append(el('span','phoneAt',String(first)),el('span','grow',names),el('small','',long===1?'1 bar':long+' bars'));return b;
 }));
 if(alone)box.append(el('p','infoLine','This beat is one pattern. On a computer you can build a whole song from several.'));
}
function lightSong(){
 const step=Project.mode==='song'&&engine.state!=='stopped'?(engine.frames.origin||0)+Math.floor(engine.at(engine.ctx?.currentTime||0))%engine.frames.length:-1;
 const now=step<0?-1:entries.findLastIndex(e=>e.start<=step&&step<e.end);if(now===entry)return;
 const box=$('phoneSong');box.children[entry]?.classList.remove('now');entry=now;
 if(now>=0){box.children[now].classList.add('now');box.children[now].scrollIntoView({block:'nearest'});}
}

/* Upright: the player */
// What sounds in the bar that plays, as lights in the window of the machine.
let shone='',lights=[];
function drawPlayer(p){
 $('playerName').textContent=$('projectName').textContent;
 const playing=engine.playing;for(const b of [$('playerPlay')]){toggle(b,playing);if(b.dataset.playing!==String(playing)){b.dataset.playing=playing;b.replaceChildren(...btn(playing?'Stop':'Play','',null,'',playing?'stop':'play').childNodes);}}
 const size=pageSize(),first=page*size,count=Math.min(size,p.length-first),solo=Project.channels.some(c=>c.solo&&instrumentFor(c));shone='';
 // A message stands over the lights, where no button is.
 document.documentElement.style.setProperty('--toast-top',Math.max(8,Math.round($('playerLights').getBoundingClientRect().top)+8)+'px');
 lights=Project.channels.filter(c=>instrumentFor(c)).map(c=>{
  const row=new Float32Array(count);if(c.mute||solo&&!c.solo)return {c,row};
  if(channelState(p,c.id)!=='notes')p.tracks[c.id].slice(first,first+count).forEach((s,i)=>{if(s.on)row[i]=s.velocity;});
  if(channelState(p,c.id)!=='steps')for(const n of p.notes[c.id])if(inside(p,n))for(let i=Math.max(0,Math.floor(n.start-first));i<Math.min(count,n.start+n.length-first);i++)row[i]=Math.max(row[i],n.velocity);
  return {c,row};
 }).filter(({c})=>usesAnything(c)).slice(0,LIGHTS);
}
const usesAnything=c=>Project.patterns.some(p=>channelState(p,c.id)!=='empty');
function shine(){
 const canvas=$('playerLights'),w=canvas.clientWidth,h=canvas.clientHeight,at=activePattern===displayed?activeColumn-page*pageSize():-1,key=[at,w,h,colors.night].join();
 if(key===shone||!w||!h)return;
 shone=key;const g=canvas2d(canvas,w,h),count=lights[0]?.row.length??16,x=w/count,y=h/Math.max(4,lights.length),gap=Math.min(4,x/6);
 lights.forEach(({c,row},k)=>row.forEach((v,i)=>{
  const now=i===at,grow=now&&v?gap/2:0;
  g.fillStyle=v?blend(now?colors.text:c.color,now?c.color:colors.night,now?.45:.35+.5*v):now?colors.hover:colors.stepOff;
  g.beginPath();g.roundRect(i*x+gap/2-grow,k*y+gap/2-grow,x-gap+2*grow,y-gap+2*grow,Math.min(corners.small,x/4));g.fill();
 }));
}

/* Always there */
// The small button goes through the same views as two fingers. Close shows nothing more in Notes.
const nextView=()=>tab==='notes'?zoom==='whole'?'normal':'whole':{normal:'close',close:'whole',whole:'normal'}[zoom];
function drawFrame(p){
 $('phoneTitle').lastChild.textContent=$('projectName').textContent;
 $('phoneSave').classList.toggle('unsaved',$('saveNow').classList.contains('unsaved'));
 for(const key of ['pat','song'])toggle($('phonePlay_'+key),Project.mode===key);
 // Without a Timeline there is no song to choose.
 $('phonePlay_pat').parentNode.hidden=opensIn(Project)!=='song';
 const playing=engine.playing;toggle($('phonePlay'),playing);if($('phonePlay').dataset.playing!==String(playing)){
  $('phonePlay').dataset.playing=playing;const b=btn(playing?'Stop':'Play','',null,'',playing?'stop':'play');$('phonePlay').replaceChildren(...b.childNodes);
 }
 if(document.activeElement!==$('phoneTempo'))$('phoneTempo').value=Project.tempo;
 const list=$('phonePick'),names=JSON.stringify(Project.patterns.map(q=>[q.id,q.name]));
 if(list.dataset.names!==names){options(list,JSON.parse(names),p.id);list.dataset.names=names;}list.value=String(p.id);tint(list,p.color);
 const n=pages(p),box=$('phoneBars'),least=n>4?3:4,first=Math.floor(page/least)*least,shown=range(Math.min(least,n-first)).map(i=>first+i),many=Math.ceil(8/barSize()),key=[n,first,many].join('/');
 if(box.dataset.key!==key){
  box.dataset.key=key;
  box.replaceChildren(...(n>4?[btn('','Earlier bars',()=>goTo(Math.max(0,first-1)),'icon','previous')]:[]),
   ...(n>1?shown.map(i=>{const at=i*many+1,b=btn(String(at),'Show bar '+at,()=>goTo(i));b.dataset.bar=i;return b;}):[]),
   ...(n>4?[btn('','Later bars',()=>goTo(Math.min(n-1,first+least)),'icon','next')]:[]));
 }
 const all=zoom==='whole'&&tab!=='song',from=Math.floor(page/together())*together();for(const b of box.querySelectorAll('[data-bar]')){const i=Number(b.dataset.bar);toggle(b,all?i>=from&&i<from+together():i===page);}
 $('phoneZoom').dataset.view=zoom;$('phoneZoom').title='View: '+viewNames[zoom]+'. Show '+viewNames[nextView()];$('phoneZoom').setAttribute('aria-label',$('phoneZoom').title);$('phoneZoom').hidden=$('phoneCopy').hidden=tab==='song';
 const c=current();$('phoneBar').firstChild.textContent=c.name;tint($('phoneBar'),c.color);
 const slider=$('phoneVolume');slider.setAttribute('aria-label',c.name+' volume');if(document.activeElement!==slider||!slider.moving)slider.value=c.volume;
 slider.style.setProperty('--v',slider.value/limits.CHANNEL_GAIN*100+'%');$('phoneLevel').textContent=pct(c.volume);toggle($('phoneMute'),c.mute);
}
let shownPattern=null,shownBeat=-1;
export function drawPhone(){
 if(!on)return;
 const p=pattern();if(!p)return;
 if(shownPattern!==p.id){shownPattern=p.id;dirty=true;}
 const here=activePattern===displayed&&activeColumn>=0?Math.floor(activeColumn/pageSize()):-1;
 // The player goes along with the song. The instrument stays where somebody works.
 if(!wide&&here>=0&&here!==page){page=here;part=0;dirty=true;}
 // A take is seen while it is played.
 if(wide&&tab==='notes'&&Project.record&&engine.playing&&here>=0&&here!==page)goTo(here);
 if(page>=pages(p)){page=pages(p)-1;part=0;dirty=true;}
 if(part>=partsOf(p)){part=0;dirty=true;}
 if(!wide){if(dirty){dirty=false;drawPlayer(p);}shine();return;}
 if(dirty){dirty=false;drawFrame(p);if(tab==='beat')drawBeat(p);else if(tab==='notes')drawNotes(p);else drawSong();}
 if(tab==='beat')light();
 if(tab==='notes'){const head=$('phoneNow'),{first,count}=drawn(p),now=activePattern===displayed&&activeColumn>=first&&activeColumn<first+count,at=now?engine.at(engine.ctx.currentTime)%1+activeColumn-first:-1;head.hidden=at<0;if(at>=0)head.style.transform='translateX('+(at/count*$('phonePicture').clientWidth).toFixed(1)+'px)';}
 if(tab==='song')lightSong();
 // The bar that plays has a mark, also while another one stays on the screen.
 if(here!==shownBeat){shownBeat=here;for(const b of $('phoneBars').querySelectorAll('[data-bar]'))b.classList.toggle('now',Number(b.dataset.bar)===here);}
}

function repeat(button,action){
 let timer=null;const stop=()=>{clearTimeout(timer);timer=null;};
 button.onclick=()=>{if(!button.repeated)action();button.repeated=false;};
 button.onpointerdown=e=>{if(e.button!==0)return;button.repeated=false;const again=()=>{button.repeated=true;action();timer=setTimeout(again,90);};timer=setTimeout(again,450);};
 for(const type of ['pointerup','pointercancel','pointerleave'])button.addEventListener(type,stop);
}
function studioLine(){
 const box=el('div','phoneMore'),note=el('span','','The full studio opens on a computer.');note.id='phoneStudio';box.append(note);
 if(linksWork())box.append(btn('Copy link','Copy a link to this song, to open it on a computer',()=>$('copyLink').click(),'','link'));return box;
}
const shareWord=navigator.share?'Share':'Copy link';
export function installPhone(){
 const root=$('phone'),desk=el('div'),player=el('div'),files=()=>{popup(title,[['New Project',()=>$('newProject').click()],['Open Project',()=>$('openProject').click()],
  ['Save to file',()=>$('saveFile').click()],['Export',()=>$('exportNow').click()]]);
  if(turned){const r=title.getBoundingClientRect(),m=$('menu');m.style.left=Math.max(r.left-4,m.offsetHeight+4)+'px';m.style.top=r.top+'px';}
 },head=el('header','phoneHead'),title=btn('','Songs and files',files,'phoneTitle flat');
 desk.id='phoneDesk';desk.hidden=true;player.id='phonePlayer';
 title.id='phoneTitle';title.append(document.querySelector('.topbar .logo').cloneNode(true),el('span'));
 const undo=['Undo','Redo'].map(key=>{const b=btn('',key,null,'icon',key.toLowerCase());b.dataset.history=key;return b;});
 const back=tool('phoneBack','turn','Turn it back',()=>turn(false)),full=tool('phoneFull','whole','Full screen',safe(async()=>{if(document.fullscreenElement)await document.exitFullscreen();else await fill();}));
 document.addEventListener('fullscreenchange',()=>{const now=Boolean(document.fullscreenElement);toggle(full,now);full.title=now?'Leave full screen':'Full screen';full.setAttribute('aria-label',full.title);});head.append(title,...undo,tool('phoneSave','save','Save in this browser',()=>$('saveNow').click()),...(linksWork()?[tool('phoneLink','link',shareWord,()=>$('copyLink').click())]:[]),...(canFill()?[full]:[]),back);
 const notice=el('div');notice.id='phoneNotice';
 const tabs=el('nav','segment');tabs.id='phoneTabs';tabs.setAttribute('aria-label','Screens');
 for(const [key,label] of [['beat','Beat'],['notes','Notes'],['song','Song']]){const b=btn(label,'Show '+label,()=>show(key));b.dataset.tab=key;tabs.append(b);}
 const which=el('div');which.id='phonePattern';const pick=el('select'),barBox=el('div');pick.id='phonePick';pick.setAttribute('aria-label','Pattern');pick.onchange=()=>{page=part=0;pickPattern(Number(pick.value));dirty=true;};
 barBox.id='phoneBars';barBox.setAttribute('role','group');barBox.setAttribute('aria-label','Bars');which.append(pick,barBox);

 installStay();const beat=el('div','phoneView');beat.id='phone-beat';const list=el('div');beat.append(list);installSteps(list);installGestures(beat,placeOn,VIEWS);
 const notes=el('div','phoneView');notes.id='phone-notes';
 const line=el('div','phoneTools'),channel=el('select'),root12=el('select'),mode=el('select'),octaves=el('div','group');channel.id='phoneChannel';channel.setAttribute('aria-label','Channel');
 channel.onchange=()=>{octave=null;selectChannel(byId(Number(channel.value)));dirty=true;};
 root12.id='phoneRoot';root12.setAttribute('aria-label','Key');options(root12,range(12).map(n=>[n,noteName(n+60).slice(0,-1)]),9);root12.onchange=()=>{scale={...scale,root:Number(root12.value)};dirty=true;};
 mode.id='phoneMode';mode.setAttribute('aria-label','Scale');options(mode,Object.keys(scales).map(n=>[n,n]),'Minor');mode.onchange=()=>{scale={...scale,mode:mode.value};dirty=true;};
 octaves.id='phoneOctave';const shift=by=>()=>{octave=clamp(octave+by,0,8);dirty=true;};octaves.append(btn('−','Lower notes',shift(-1),'icon'),btn('+','Higher notes',shift(1),'icon'));
 const rec=btn('','Record what you play into the pattern',record,'','record');rec.id='phoneRecord';rec.append(el('span','','Record'));
 const erase=btn('Delete','Delete the note you tapped',deleteNote);erase.id='phoneDelete';erase.hidden=true;
 line.append(channel,rec,root12,mode,erase,octaves);
 const view=el('div','phonePictureBox'),canvas=el('canvas'),now=el('i');canvas.id='phonePicture';now.id='phoneNow';now.hidden=true;view.append(canvas,now);view.onclick=pickNote;installGestures(view,(x)=>{const r=view.getBoundingClientRect(),q=drawn(pattern()),left=turned?r.top:r.left,width=turned?r.height:r.width;return [q.first+clamp(Math.floor((x-left)/width*q.count),0,q.count-1)];},VIEWS.slice(1));
 const keys=el('div');keys.id='phoneKeys';keys.setAttribute('role','group');keys.setAttribute('aria-label','Keyboard');notes.append(line,view,keys);
 const song=el('div','phoneView');song.id='phone-song';const play=btn('Play song','Play the whole song from the start',()=>playSong(0),'primary','play'),order=el('div');
 play.id='phoneSongPlay';order.id='phoneSong';song.append(play,order,studioLine());

 const strip=el('div');strip.id='phoneBar';const mute=tool('phoneMute','speaker','Mute this channel',()=>{const c=current();engine.change(()=>{c.mute=!c.mute;engine.sync();});updateMute();commitEdit('Mute '+c.name);});
 const volume=el('input'),out=el('output');volume.type='range';volume.id='phoneVolume';volume.min=0;volume.max=limits.CHANNEL_GAIN;volume.step=.005;out.id='phoneLevel';
 volume.oninput=()=>{volume.moving=true;const c=current();engine.change(()=>{c.volume=Number(volume.value);engine.sync();});dirty=true;};
 volume.onchange=()=>{volume.moving=false;commitEdit('Adjust '+current().name+' volume');dirty=true;};
 // The browser's own slider only follows a finger along the page, so a turned one is moved from here.
 let sliding=null;const slide=e=>{const r=volume.getBoundingClientRect();volume.value=clamp((e.clientY-r.top-13)/(r.height-26),0,1)*limits.CHANNEL_GAIN;volume.oninput();};
 volume.addEventListener('pointerdown',e=>{if(!turned||e.button!==0)return;e.preventDefault();sliding=e.pointerId;volume.setPointerCapture(e.pointerId);slide(e);});
 volume.addEventListener('pointermove',e=>{if(sliding===e.pointerId)slide(e);});
 for(const type of ['pointerup','pointercancel'])volume.addEventListener(type,e=>{if(sliding===e.pointerId){sliding=null;volume.onchange();}});
 volume.addEventListener('touchstart',e=>{if(turned&&e.cancelable)e.preventDefault();},{passive:false});
 strip.append(el('strong'),mute,volume,out);

 const foot=el('footer');foot.id='phoneFoot';const modes=el('div','segment');for(const [key,label,help] of [['pat','Pattern','Play the pattern on the screen'],['song','Song','Play the whole song']]){const b=btn(label,help,()=>chooseMode(key));b.id='phonePlay_'+key;modes.append(b);}
 const go=btn('Play','Play or stop',()=>{if(engine.playing)engine.halt();else{setHeld(keepsView());startAudio(true);}dirty=true;},'primary');go.id='phonePlay';
 const tempo=el('div','phoneTempoBox'),less=btn('−','Slower',null,'icon'),number=el('input'),more=btn('+','Faster',null,'icon');
 number.id='phoneTempo';number.type='number';number.inputMode='numeric';number.min=limits.TEMPO_MIN;number.max=limits.TEMPO_MAX;number.setAttribute('aria-label','Tempo');number.onchange=()=>{setTempo(number.valueAsNumber);number.value=Project.tempo;};
 number.onkeydown=e=>{if(e.key==='Enter')number.blur();};
 repeat(less,()=>setTempo(Project.tempo-1));repeat(more,()=>setTempo(Project.tempo+1));
 tempo.append(less,number,more);const copy=btn('','Copy this bar to the next',copyOn,'','copyBar');copy.id='phoneCopy';copy.append(el('span','','Copy bar'));foot.append(tool('phoneZoom','search','View',()=>zoomTo(nextView())),copy,modes,go,tempo);
 const top=el('div','phoneLine'),bottom=el('div','phoneLine');top.append(head,which,tabs);bottom.append(strip,foot);desk.append(top,beat,notes,song,bottom);
 const lamps=el('canvas'),name=el('h2'),start=btn('Play','Play or stop',()=>go.click(),'primary');lamps.id='playerLights';lamps.setAttribute('aria-hidden','true');name.id='playerName';start.id='playerPlay';
 const hint=el('div');hint.id='playerTurn';
 let glow=null;lamps.onclick=()=>{clearTimeout(glow);hint.classList.add('lit');glow=setTimeout(()=>hint.classList.remove('lit'),GLOW);};
 hint.append(document.importNode(btn('','',null,'','turn').firstChild,true),el('p','','Making beats on a phone is an early version. A simpler one is coming.'),btn('Try it anyway','Show the instrument sideways on this screen',turnForMe));
 const logo=document.querySelector('.topbar .logo').cloneNode(true);const offers=el('div');offers.id='playerMore';offers.append(btn('My songs','Open a song you saved here',()=>$('openProject').click(),'','folder'),...(linksWork()?[btn(shareWord,shareWord==='Share'?'Send this song to somebody':'Copy a link to this song',()=>$('copyLink').click(),'','link')]:[]));player.append(logo,name,lamps,start,offers,hint,el('p','infoLine','The full studio opens on a computer.'));
 root.append(notice,desk,player);show('beat');
 new MutationObserver(touchPhone).observe($('saveNow'),{attributes:true,attributeFilter:['class']});
 new MutationObserver(touchPhone).observe($('projectName'),{childList:true,characterData:true,subtree:true});
 new ResizeObserver(()=>{dirty=true;for(const row of rows)row.first=-1;roomForToast();}).observe(root);
 const fits=()=>setPhone(wanted());document.addEventListener('focusout',()=>setTimeout(()=>{if(on)layout();}));for(const type of ['touchstart','touchend','touchcancel'])addEventListener(type,countFingers,{capture:true,passive:true});small.addEventListener('change',fits);addEventListener('resize',fits);
 return fits;
}
