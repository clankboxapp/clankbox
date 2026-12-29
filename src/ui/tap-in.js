// Tap it in: somebody taps a rhythm on one big button, as loosely as they like. After a short pause it stands in the boxes.
// What the taps mean is found out in core/tap-rhythm.js. Here is the window, and what the song gets.
import {heardLate} from '../core/late.js';
import * as limits from '../core/limits.js';
import {clamp,range} from '../core/math.js';
import {Project,beatSize,patternById,pianoNote} from '../core/project.js';
import {TIDY,alongBeat,onItsOwn,toBoxes} from '../core/tap-rhythm.js';
import {channelState} from '../core/steps-or-notes.js';
import {engine} from '../engine/audio-engine.js';
import {btn,el,tint,toggle} from './dom.js';
import {commitEdit,travelHistory} from './history.js';
import {displayed} from './dock.js';
import {playHere,redraw} from './phone.js';
import {LOUD,barOnScreen,choices,closeSheet,drumRows,edit,inBox,setBox,showBar,viewSize} from './phone-pages.js';

// A rhythm is over after a pause of this many seconds, and later for somebody who taps slowly.
const PAUSE=1,ALONE=1.3,ONE=2.2,LONGEST=2.6,GAPS=2.2;
// `take` is one rhythm, from the first tap until another sound is chosen, "Start over" or the window closes. All of it is one Undo.
let take=null,rowId=null,ui=null,timer=0;
// The window first shows how it goes: the button lights up in this rhythm, in beats. One bar takes about two seconds, in the
// speed of the song or in half or double of it, and never flashes more than three times in one second.
const EXAMPLE=[0,1,2.5,3],BAR=4,LIT=.16;
function startExample(){
 const {ctx}=engine,size=beatSize();let beat=size*engine.stepSeconds,wait=0;if(rowNow().c.mute||!(beat>0))return;
 // Along with the song it begins on a beat that is heard.
 if(ctx&&engine.playing){const x=engine.at(ctx.currentTime)%size;wait=(size-x)%size*engine.stepSeconds+heardLate(ctx);}
 while(beat>=.72)beat/=2;while(beat<.36)beat*=2;
 ui.example={from:performance.now()/1000+wait,beat};
}
function endExample(){if(!ui?.example)return;ui.example=null;ui.pad.classList.remove('lit');draw();}
function drawExample(){
 const {from,beat}=ui.example,x=(performance.now()/1000-from)/beat;if(x>=BAR){endExample();return;}
 ui.pad.classList.toggle('lit',EXAMPLE.some(at=>x>=at&&(x-at)*beat<LIT));
}
const pattern=()=>patternById(displayed);
const rowNow=()=>drumRows().find(r=>r.id===rowId);
const empty=(p,row)=>range(p.length).every(i=>!inBox(p,row,i).times);
const mine=()=>take&&take.song===Project.history&&take.part===displayed&&(!take.entry||Project.history.past.at(-1)===take.entry);
// Whether something else gives the beat.
function company(p,row){
 const solo=Project.channels.some(c=>c.solo);
 return Project.channels.some(c=>!c.mute&&(!solo||c.solo)&&(c!==row.c?channelState(p,c.id)!=='empty':row.key!==null&&p.notes[c.id].some(n=>n.key!==row.key)));
}
// The place that is heard at the moment of the tap. The sound is on its way for a while, and a busy phone hears of a tap late.
function heardAt(e){
 const {ctx}=engine,{contextTime=0,performanceTime=0}=ctx.getOutputTimestamp?.()??{},age=clamp((performance.now()-e.timeStamp)/1000,0,1);
 const now=ctx.currentTime-age,out=contextTime+(e.timeStamp-performanceTime)/1000;
 return contextTime&&performanceTime&&out<=now+.05&&out>now-1?out:now-heardLate(ctx);
}
function tap(e){
 const p=pattern(),row=rowNow();endExample();if(!engine.ctx||!p||!row)return;
 engine.hit(row.c,LOUD,(row.key??limits.STEP_KEY)-limits.STEP_KEY);
 if(take&&(!mine()||take.landed&&!engine.playing))take=null;
 if(!take){
  const {c}=row,notes=p.notes[c.id].filter(n=>row.key===null||n.key===row.key),written=row.key===null&&notes.length>0&&channelState(p,c.id)==='notes';
  take={song:Project.history,part:p.id,was:structuredClone({steps:p.tracks[c.id],notes:p.notes[c.id]}),key:row.key??(written?notes[0].key:null),alone:!engine.playing||!company(p,row),from:barOnScreen()*viewSize(),free:[],along:[],how:1,by:0,landed:false,waits:false,hits:[]};
  // What was in the row would play in between. It is gone with the first tap, and Undo brings it back.
  if(!empty(p,row)){edit(()=>range(p.length).forEach(i=>setBox(p,row,i,false)));commitEdit('Tap it in',take);}
 }
 const free=take.alone&&!take.landed,at=e.timeStamp/1000,list=free?take.free:take.along,place=free?take.from+(at-(take.free[0]??at))/engine.stepSeconds:engine.heardAt(heardAt(e));
 const gap=take.last?at-take.last:0;take.last=at;take.gap=Math.max(take.gap??0,gap<LONGEST?gap:0);
 list.push(free?at:place);take.waits=true;(take.dots??=[]).push(place%p.length);showBar(Math.floor(place%p.length/viewSize()));
 clearTimeout(timer);timer=setTimeout(land,1000*Math.min(LONGEST,Math.max(free?take.free.length>1?ALONE:ONE:PAUSE,take.gap*GAPS)));
 ui.pad.classList.remove('hit');void ui.pad.offsetWidth;ui.pad.classList.add('hit');redraw();
}
// Writes the rhythm into the song, always from what was there before it. Bars without a tap stay as they were.
function write(){
 const p=pattern(),row=rowNow();if(!mine()||!row){take=null;redraw();return;}
 const {c}=row,size=viewSize(),beat=beatSize(),strict=take.how===0,{key}=take;
 const places=[...onItsOwn(take.free,engine.stepSeconds,beat,p.length-take.from,strict).map(x=>x+take.from),...alongBeat(take.along,beat,strict)];
 take.hits=toBoxes(places,{how:take.how,by:take.by,size,length:p.length,beat});
 edit(()=>{
  p.tracks[c.id]=structuredClone(take.was.steps);p.notes[c.id]=structuredClone(take.was.notes);
  for(const first of new Set(take.hits.map(h=>Math.floor(h.box/size)*size)))for(let i=first;i<Math.min(p.length,first+size);i++)setBox(p,row,i,false);
  for(const {box,start} of take.hits){
   if(key!==null||start>box)p.notes[c.id].push(pianoNote(key??limits.STEP_KEY,start,Math.min(1,p.length-start),LOUD));
   else{const step=p.tracks[c.id][box];if(!take.was.steps[box].on)Object.assign(step,{velocity:LOUD,pitch:0,chance:1});step.on=true;}
  }
 });
 commitEdit('Tap it in',take);redraw();
}
// The taps come to rest in their boxes.
export function land(){
 clearTimeout(timer);if(!take?.waits)return;
 const first=!take.landed;take.waits=false;take.landed=true;take.dots=[];write();if(!take||!ui)return;
 if(take.hits.length)showBar(Math.floor(take.hits[0].box/viewSize()));
 // Nothing gave the beat. Now it plays from its start, so that one hears what came out of it.
 if(first&&take.alone){if(engine.playing)engine.halt();playHere();}
 draw();for(const {box} of take.hits)ui.cells[box-barOnScreen()*viewSize()]?.classList.add('fresh');
}
export function leaveTap(){
 land();take=null;ui=null;
}
const change=with_=>{land();if(!take?.landed)return;with_();write();};
function startOver(){
 clearTimeout(timer);if(mine()&&take.entry)travelHistory(false);take=null;redraw();
}
export function tapSheet(box){
 const p=pattern(),rows=drumRows();if(!rows.length){box.append(el('h2','','Tap it in'),el('p','','This song has no drums yet.'));return;}
 // A sound that has nothing yet comes first, so nothing gets lost and a beat grows one sound after the other.
 rowId=(rows.find(r=>empty(p,r)&&!r.c.mute)??rows[0]).id;take=null;box.classList.add('tap');
 const head=el('div','ideaFoot'),names=el('div','ideaPick many'),strip=el('div'),pad=el('button'),foot=el('div','ideaPick');strip.id='ideaTapBoxes';pad.id='ideaPad';pad.type='button';strip.setAttribute('aria-hidden','true');
 for(const r of rows){const b=btn(r.name,'Tap '+r.name,()=>{land();take=null;rowId=r.id;redraw();},'ideaPart');b.dataset.row=r.id;tint(b,r.c.color);names.append(b);}
 head.append(el('h2','','Tap it in'),names,btn('Done','Close',closeSheet,'primary'));
 const cells=range(viewSize()).map(j=>{const cell=el('i',Math.floor(j/beatSize())%2?'odd':'');strip.append(cell);return cell;});
 // The moment the finger lands counts, not the one when it leaves. Two thumbs are two taps.
 pad.append(el('b'),el('span'));pad.onpointerdown=e=>{if(e.button===0){e.preventDefault();tap(e);}};
 pad.onkeydown=e=>{if(e.key!==' '&&e.key!=='Enter')return;e.preventDefault();e.stopPropagation();if(!e.repeat)tap(e);};
 const tidy=choices(TIDY,1,k=>change(()=>{take.how=k;})),by=(label,help,n)=>btn(label,help,()=>change(()=>{take.by+=n;}));
 const after=[...tidy.children,by('← Earlier','Everything one box earlier',-1),by('Later →','Everything one box later',1),btn('Start over','Take these taps out again',startOver)];
 foot.append(...after);box.append(head,strip,pad,foot);ui={names,strip,cells,pad,after,tidy:after.slice(0,TIDY.length),drawn:''};startExample();draw();
 [...names.children].find(b=>b.dataset.row===rowId)?.scrollIntoView?.({block:'nearest',inline:'nearest'});
}
function draw(){
 const p=pattern(),row=rowNow();if(!ui||!p||!row)return;
 for(const b of ui.names.children)toggle(b,b.dataset.row===rowId);
 tint(ui.strip,row.c.color);tint(ui.pad,row.c.color);const size=viewSize(),first=barOnScreen()*size,ready=!!take?.landed,off=row.c.mute;
 ui.cells.forEach((cell,j)=>{const {times,velocity}=first+j<p.length?inBox(p,row,first+j):{times:0},none=first+j>=p.length;if(!times)cell.classList.remove('fresh');cell.classList.toggle('on',times>0);cell.classList.toggle('none',none);cell.style.setProperty('--level',times?clamp(velocity,.12,1):0);});
 for(const dot of ui.strip.querySelectorAll('b'))dot.remove();
 for(const x of take?.dots??[])if(Math.floor(x/size)===barOnScreen()){const dot=el('b');dot.style.left=(x-first+.5)/size*100+'%';ui.strip.append(dot);}
 ui.pad.firstChild.textContent=row.name;ui.pad.lastChild.textContent=off?'This sound is switched off.':take?.waits?'Go on. It comes into the boxes when you stop.':ready?'Tap more to add something.':ui.example?'Tap a rhythm like this':'Tap a rhythm here, as loosely as you like.';
 for(const b of ui.after)b.disabled=!ready;ui.tidy.forEach((b,k)=>toggle(b,k===(take?.how??1)));
}
// With every picture. `at` is the box that plays, or -1.
export function drawTap(fresh,at){
 if(!ui)return;if(ui.example)drawExample();if(fresh)draw();
 if(ui.at!==at){ui.cells[ui.at]?.classList.remove('now');ui.cells[at]?.classList.add('now');ui.at=at;}
}
// Whoever leaves the page in the middle of a rhythm finds it in the boxes.
export function installTap(){addEventListener('visibilitychange',()=>{if(document.hidden)land();},true);}
