import {blend,canvasFont,colors,fade,sizes,textOn} from '../theme.js';
import * as limits from '../core/limits.js';
import {clamp,range} from '../core/math.js';
import {Project,barSize,beatSize,byId,newId,patternById,performanceSettings,pianoNote,newStep} from '../core/project.js';
import {engine} from '../engine/audio-engine.js';
import {commitEdit} from './history.js';
import {paintTransport} from './transport.js';
import {$,el,canvas2d,options,pct,toast,toggle,tint,keyNames,copies,erases} from './dom.js';
import {current,displayed,dock,hidePane,resizer,selected,showPane} from './dock.js';
import {actionButton,applyDialog,field,modal,drag,moveView,popup,wheelDelta} from './controls.js';
import {pickPattern} from './patterns.js';
import {noteName} from '../storage/library.js';
import {panText,reflectNotes,reflectSteps,renderRack,selectChannel,stayOn} from './rack.js';
import {layoutPlaylist} from './playlist.js';
import {settings} from './instrument.js';
import {inputOff,inputOn,isKeyDown,startPlaying} from './live.js';
import {padNames} from '../core/pads.js';
import {instrumentFor} from '../core/registry.js';
import {pitchRoom,placeSteps,shiftStep,readSteps,stepsFit} from '../core/step-notes.js';
import {songDraft} from './typing.js';
import {scales} from '../core/scale.js';
import {channelState} from '../core/steps-or-notes.js';
import {boxesBack,convertNotes,convertSteps,gateNotes,timingOf} from './steps-or-notes.js';
import {PLAYED} from './note-box.js';
import {arpKeys,installArp,paintArp} from './arp.js';
import {arpOf} from '../core/arp.js';
import {drawSong,drawSongLine,installSongRoll,openUnder,readParts,readSong,showWhole,songFresh,songGesture,songHover,songShown,songSpan} from './song-roll.js';

// Piano roll coordinates are in sixteenths and MIDI pitches, independent of zoom.
const intervals={Single:[0],Maj:[0,4,7],Min:[0,3,7],'7th':[0,4,7,10],Maj7:[0,4,7,11],Min7:[0,3,7,10],Sus2:[0,2,7],Sus4:[0,5,7],Dim:[0,3,6],Aug:[0,4,8]};
const roll={visible:false,whole:false,tool:'draw',before:'draw',h:19,zoom:1,step:50,gutter:sizes.rollKeys,ruler:sizes.ruler,selection:new Set(),
 lastLength:null,clipboard:[],caret:0,focus:null,center:60,open:true,top:0,box:null,lastCursor:null,song:null,manualHeight:false,manualWidth:false,viewportHeight:0,viewportWidth:0};
const pitchScroll=$('pitchScroll'),timeScroll=$('timeScroll');
const patternHere=()=>patternById(displayed);
const notesHere=()=>patternHere().notes[selected];
const visibleNotes=()=>notesHere().filter(n=>n.start<patternHere().length);
const selectedNotes=()=>visibleNotes().filter(n=>roll.selection.has(n.id));
// The open channel's rack steps, as notes that edit the steps themselves.
const stepNotes=()=>readSteps(patternHere(),selected,timingOf(current()));
const selectedSteps=()=>stepNotes().filter(n=>roll.selection.has(n.id));
const stepsOnly=()=>!visibleNotes().length&&stepNotes().length>0;
// Clipboard commands work on notes. With steps alone, say where to go.
function needNotes(message){
 toast(stepsOnly()||selectedSteps().length&&!selectedNotes().length?
  'This works on notes, not on Beat Grid steps. Use Edit → Convert steps to notes.':message);
}
const rollSpan=()=>Math.max(limits.MAX_STEPS,16*barSize());
// Line snaps to the finest grid line drawn. A subdivision is drawn once its
// lines are at least LINE_SPACING pixels apart: bars, beats, steps, then
// halves, quarters and eighths of a step.
const LINE_SPACING=24;
// The roll opens with the whole pattern in sight, as long as a step keeps this width. So steps have their lines from here on.
const LEAST_STEP=11;
// Rows may shrink to this many pixels when that shows every note at once, or the two octaves that are always in sight.
const LEAST_ROW=7,MOST_ROW=19,OCTAVES=24;
function lineUnit(){
 const levels=[1,.5,.25,.125];
 if(roll.step<LEAST_STEP-.01)return roll.step*beatSize()>=LINE_SPACING?beatSize():barSize();
 return levels.findLast(unit=>unit*roll.step>=LINE_SPACING)??1;
}
const snapUnit=()=>$('noteSnap').value==='line'?lineUnit():Number($('noteSnap').value);
// Recording quantize follows the menu, but Line never goes coarser than a step.
const recordUnit=()=>$('noteSnap').value==='line'?Math.min(1,lineUnit()):snapUnit();
const snapAt=(time,unit=snapUnit())=>unit?Math.round(time/unit)*unit:time;
const gestureUnit=e=>e.altKey?0:snapUnit();
const scaleDegree=n=>(n-Number($('scaleRoot').value)+1200)%12;
const inScale=n=>scales[$('scaleMode').value].includes(scaleDegree(n));
function keyInScale(n){
 n=clamp(n,0,limits.MIDI_MAX);
 if(!$('magnet').checked||inScale(n))return n;
 for(let d=1;d<12;d++){
  if(n-d>=0&&inScale(n-d))return n-d;
  if(n+d<=limits.MIDI_MAX&&inScale(n+d))return n+d;
 }
 return n;
}
// Drum pads name their keys. Other instruments show the note.
let padKeys=null;
const keyLabel=n=>padKeys?.get(n)??noteName(n);
function readKeys(){
 padKeys=instrumentFor(current())?.id==='drumPads'?padNames(current()):null;roll.gutter=padKeys?sizes.rollKeysNamed:sizes.rollKeys;
}
const blackKey=n=>[1,3,6,8,10].includes(n%12);
const keyY=key=>roll.ruler+(limits.MIDI_MAX-key)*roll.h-pitchScroll.scrollTop;
const timeX=t=>roll.gutter+t*roll.step-timeScroll.scrollLeft;
function rollPoint(e){
 const rect=$('pianoCanvas').getBoundingClientRect();
 const x=e.clientX-rect.left,y=e.clientY-rect.top;
 return {x,y,t:(x-roll.gutter+timeScroll.scrollLeft)/roll.step,
  key:clamp(limits.MIDI_MAX-Math.floor((y-roll.ruler+pitchScroll.scrollTop)/roll.h),0,limits.MIDI_MAX)};
}
// Move remembers the tool before it, so the same key goes back.
const moveNotesTool=()=>rollTool(roll.tool==='move'?roll.before:'move');
function rollTool(tool){
 if(tool==='move'&&roll.tool!=='move')roll.before=roll.tool;
 roll.tool=tool;
 for(const type of ['draw','paint','select','erase','move'])toggle($(type+'Notes'),tool===type);
 $('rollTip').textContent=tool==='move'?'Drag anywhere to move the view · No note changes · V goes back to the last tool':(tool==='draw'?keyNames('Drag sideways to draw or resize, up or down to move the view · Shift-drag selects · Ctrl-drag copies · Right-click erases'):
  tool==='paint'?'Drag to repeat notes along the grid · Drag selected notes to move them · Shift-drag selects · Right-click erases':tool==='select'?keyNames('Drag a selection box · Shift-click toggles a note · Ctrl-drag copies'):'Drag across notes to erase')+
  (tool==='erase'?'':' · Alt bypasses snap');
}
function syncEditors(){
 const c=current(),p=patternHere();
 const choices=Project.channels.map(ch=>[ch.id,ch.name]);
 for(const id of ['rollChannel','liveChannel'])options($(id),choices,c.id);
 options($('rollPattern'),Project.patterns.map(p=>[p.id,p.name]),p.id);
 tint($('roll'),c.color);tint($('livePanel'),c.color);
 // Another song opens in the Pattern view.
 if(roll.song!==Project.history&&roll.whole)showWhole(false);
 if(roll.whole){songChanged();return;}
 const identity=p.id+'/'+selected;
 // A zoom by hand holds for the song it was made in.
 if(roll.song!==Project.history){roll.song=Project.history;roll.manualHeight=roll.manualWidth=false;roll.open=true;}
 if(roll.focus!==identity){
  roll.selection.clear();roll.caret=0;roll.box=null;roll.focus=identity;
  roll.open=true;timeScroll.scrollLeft=0;
 }
 reflectNotes();paintArp();layoutRoll();
}
// While the song plays, the pattern shown changes. The Song view stays as it is then.
let drawn='';
function songChanged(){
 if(songFresh())readParts();else readSong();
 const now=selected+'/'+songSpan();
 if(now!==drawn){drawn=now;roll.open=!roll.manualHeight;}
 reflectNotes();layoutRoll();
}
function openRoll(c=current()){
 showWhole(false);selectChannel(c);showPane('roll','rack');syncEditors();
}
function closeRoll(){
 if(roll.visible)hidePane('roll');else if(dock.mode==='single')showPane('rack');
}
// Where the roll opens: row height and scroll position with every note in view
// and the middle of them in the middle. When they cannot all fit, as many as
// possible, and none of them cut by an edge.
export function openAt(keys,room,rowHeights,least){
 if(!keys.length)keys=[60];
 const high=Math.max(...keys),low=Math.min(...keys),rows=high-low+1,top=key=>(limits.MIDI_MAX-key),end=limits.MIDI_KEYS;
 // A row of air above and below, unless that would cost a note.
 const [normal]=rowHeights,h=Math.min(normal,Math.max(Math.floor(room/(rows+2)),Math.min(least,Math.floor(room/rows))));
 const inside=(top,h)=>clamp(top,0,Math.max(0,end*h-room));
 if(h>=least)return {h,top:inside(Math.round((top(high)+rows/2)*h-room/2),h)};
 const middle=top(high)+rows/2;let best=null;
 for(const h of rowHeights)for(let row=top(high);row<=top(low)+1;row++)for(const at of [row*h,row*h-room]){
  if(at!==inside(at,h))continue;
  const cut=keys.some(k=>top(k)*h<at+room&&top(k)*h+h>at&&!(top(k)*h>=at&&top(k)*h+h<=at+room));
  const seen=keys.filter(k=>top(k)*h>=at&&top(k)*h+h<=at+room).length,off=Math.abs((at+room/2)/h-middle);
  if(!cut&&(!best||seen>best.seen||seen===best.seen&&h===best.h&&off<best.off))best={h,top:at,seen,off};
 }
 return best??{h:normal,top:inside(Math.round(middle*normal-room/2),normal)};
}
const usualRow=room=>clamp(Math.floor(room/OCTAVES),LEAST_ROW,MOST_ROW);
function placeRoll(room){
 const shown=roll.whole?songShown():visibleNotes().length?visibleNotes():stepNotes(),far=($('rollSurface').clientWidth-roll.gutter)/roll.step;
 const near=shown.filter(n=>n.start<far),normal=roll.manualHeight?roll.h:usualRow(room);
 const at=openAt((near.length?near:shown).map(n=>n.key),room,roll.manualHeight?[normal]:range(normal-LEAST_ROW+1).map(i=>normal-i),roll.manualHeight?normal:LEAST_ROW);
 roll.h=at.h;return at.top;
}
function layoutRoll(){
 if(!roll.visible)return;
 const width=$('rollSurface').clientWidth,height=$('rollSurface').clientHeight;
 if(!width||!height)return;
 // Another height, such as that of a split view: the roll opens again as long as nobody has
 // scrolled or zoomed it. After that, the pitch at the center stays where it is.
 const taller=roll.viewportHeight&&height!==roll.viewportHeight;
 if(taller&&!roll.open&&!roll.manualHeight&&Math.abs(pitchScroll.scrollTop-roll.top)<1.5)roll.open=true;
 else if(roll.center===null&&taller){
  roll.center=(limits.MIDI_MAX+.5)-(pitchScroll.scrollTop+(roll.viewportHeight-roll.ruler)/2)/roll.h;
 }
 roll.viewportHeight=height;readKeys();
 if(!roll.manualHeight&&!roll.open&&taller)roll.h=usualRow(height-roll.ruler);
 const n=roll.whole?songSpan():rollSpan();
 const basis=Math.max(14,(width-roll.gutter)/16),len=roll.whole?n:patternHere().length,offset=timeScroll.scrollLeft/roll.step,refit=!roll.manualWidth&&(roll.open||width!==roll.viewportWidth);
 if(refit)roll.zoom=len<=16?1:roll.whole?(width-roll.gutter-14)/len/basis:clamp((width-roll.gutter-14)/len,LEAST_STEP,basis)/basis;
 roll.viewportWidth=width;
 roll.zoom=clamp(roll.zoom,(width-roll.gutter-14)/n/basis,10);
 roll.step=basis*roll.zoom;
 timeScroll.firstChild.style.width=Math.ceil(n*roll.step)+'px';if(refit)timeScroll.scrollLeft=offset*roll.step;
 const top=roll.open?placeRoll(height-roll.ruler):null;
 pitchScroll.firstChild.style.height=(limits.MIDI_KEYS*roll.h+roll.ruler)+'px';
 if(roll.open){
  pitchScroll.scrollTop=top;roll.top=pitchScroll.scrollTop;roll.open=false;roll.center=null;
 }else if(roll.center!==null){
  pitchScroll.scrollTop=((limits.MIDI_MAX+.5)-roll.center)*roll.h-(height-roll.ruler)/2;
  roll.center=null;
 }
 drawRoll();
}
function zoomRoll(factor,vertical=false){
 if(vertical){
  roll.manualHeight=true;
  roll.center=(limits.MIDI_MAX+.5)-(pitchScroll.scrollTop+($('rollSurface').clientHeight-roll.ruler)/2)/roll.h;
  roll.h=clamp(Math.round(roll.h*factor),LEAST_ROW,40);
 }else{
  roll.manualWidth=true;
  const offset=timeScroll.scrollLeft/roll.step;
  roll.zoom*=factor;layoutRoll();
  timeScroll.scrollLeft=offset*roll.step;
 }
 layoutRoll();
}
const fitter=g=>(text,room)=>{
 if(g.measureText(text).width<=room)return text;
 while(text&&g.measureText(text+'…').width>room)text=text.slice(0,-1);
 return text+'…';
};
// The rows of the scale and the keys at the left.
function drawKeys(g,w,h){
 const left=roll.gutter,top=roll.ruler,color=current().color,fit=fitter(g);
 g.fillStyle=colors.night;g.fillRect(0,0,w,h);
 g.font=canvasFont();
 for(let key=0;key<=limits.MIDI_MAX;key++){
  const y=keyY(key);
  if(y>=h||y+roll.h<=top)continue;
  const black=blackKey(key),root=scaleDegree(key)===0;
  g.fillStyle=root?colors.chosen:inScale(key)?colors.scaleRow:colors.otherRow;
  g.fillRect(left,y,w-left,roll.h-1);
  // White keys go all the way across, black ones are shorter and lie between them.
  const down=isKeyDown(key),short=black?Math.round((left-1)*.72):left-1,face=down?colors.on:root?color:black?colors.ink:colors.keyWhite;
  g.fillStyle=black?colors.keyWhite:face;g.fillRect(0,y,left-1,roll.h-1);
  if(black){
   g.fillStyle=colors.line;g.fillRect(short,y+Math.floor(roll.h/2)-1,left-1-short,1);
   g.fillStyle=face;g.fillRect(0,y,short,roll.h-1);
  }
  g.fillStyle=textOn(face);
  if(root||key%12===0||roll.h>=11||padKeys?.has(key)){
   g.font=canvasFont(roll.h>=15?sizes.textSmall:9.5,key%12===0||root?700:500);
   g.fillText(padKeys?fit(keyLabel(key),short-12):noteName(key),7,y+roll.h/2+(roll.h>=15?3.5:3));
  }
 }
}
function drawRoll(){
 if(!roll.visible)return;
 const canvas=$('pianoCanvas'),w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 readKeys();
 const g=canvas2d(canvas,w,h),left=roll.gutter,top=roll.ruler,len=patternHere().length,fit=fitter(g),color=current().color;
 if(roll.whole){drawSong(g,w,h);roll.lastCursor=null;drawSongLine();return;}
 drawKeys(g,w,h);
 g.font=canvasFont();
 g.save();g.beginPath();g.rect(left,top,w-left,h-top);g.clip();
 const line=$('noteSnap').value==='line',grid=snapUnit()||1,span=rollSpan();
 // Only the lines in view. With Line, beats show only once they are apart enough.
 const first=Math.max(0,Math.floor((timeScroll.scrollLeft-roll.gutter)/roll.step/grid)),last=Math.min(span/grid+.001,(timeScroll.scrollLeft+w)/roll.step/grid+1);
 for(let i=first;i<=last;i++){
  const t=i*grid,x=Math.round(timeX(t));
  if(x<left||x>w)continue;
  g.fillStyle=colors.stepLine;g.fillRect(x,top,1,h);
 }
 for(let t=0;t<=span;t+=line&&grid>=barSize()?barSize():beatSize()){
  const x=Math.round(timeX(t));
  g.fillStyle=t%barSize()===0?colors.quiet:colors.beatLine;g.fillRect(x,top,1,h);
 }
 const played=arpOf(current())?arpKeys(patternHere(),current()):null;
 function paint(n,ghost=false){
  const x=timeX(n.start),y=keyY(n.key)+1,width=Math.max(3,Math.min(n.length,len-n.start)*roll.step-1.5);
  if(x>w||x+width<left||y>h||y+roll.h<top||n.start>=len)return;
  const chosen=!ghost&&roll.selection.has(n.id);
  const shown=ghost?colors.soft:blend(color,colors.scaleRow,played?.32:.7+.3*n.velocity);
  g.fillStyle=shown;g.fillRect(x,y,width,roll.h-3);
  if(ghost)return;
  g.fillStyle=textOn(shown);
  if(width>34&&roll.h>=13&&!played)g.fillText(padKeys?fit(keyLabel(n.key),width-12):noteName(n.key),x+5,y+roll.h/2+2.5);
  if(width>10){g.fillStyle=fade(colors.ink,.5);g.fillRect(x+width-3,y,3,roll.h-3);}
  if(chosen){g.strokeStyle=colors.text;g.lineWidth=2;g.strokeRect(x,y,width,roll.h-3);g.lineWidth=1;}
 }
 if($('ghosts').checked)for(const c of Project.channels){
  if(c.id!==selected)for(const n of patternHere().notes[c.id])paint(n,true);
 }
 for(const n of visibleNotes())paint(n);
 // With the arpeggiator on, the written notes are dim and what it plays is bright on top.
 if(played)for(const n of played){
  const x=timeX(n.start),y=keyY(n.key)+1,width=Math.max(3,n.length*roll.step-1.5);
  if(x<=w&&x+width>=left&&y<=h&&y+roll.h>=top){g.fillStyle=blend(color,colors.scaleRow,.7+.3*n.note.velocity);g.fillRect(x,y+2,width,Math.max(2,roll.h-7));}
 }
 // Steps go on top as outlines, so a note on the same key and start still shows.
 // A dashed outline is a step that does not always play.
 const steps=stepNotes();
 for(const n of steps){
  const x=timeX(n.start)+.5,y=keyY(n.key)+1.5,width=Math.max(3,Math.min(n.length,len-n.start)*roll.step-2.5),chance=n.step.chance;
  if(x>w||x+width<left||y>h||y+roll.h<top)continue;
  const chosen=roll.selection.has(n.id),next=steps.find(s=>s.start>n.start&&s.key===n.key);
  g.fillStyle=color;g.globalAlpha=.1+.35*n.velocity;g.fillRect(x,y,width,roll.h-4);
  g.globalAlpha=1;g.strokeStyle=chosen?colors.text:color;g.lineWidth=chosen?2.5:1;
  g.setLineDash(chance<1?[4,3]:[]);g.strokeRect(x,y,width,roll.h-4);g.setLineDash([]);g.lineWidth=1;
  const room=Math.min(width,next?(next.start-n.start)*roll.step:width)-6;
  if(room>20&&roll.h>=13){
   const text=fit('step'+(chance<1?' '+pct(chance)+' chance':'')+' · '+keyLabel(n.key)+' · '+pct(n.velocity),room);
   g.fillStyle=colors.night;g.fillRect(x+2,y+1,g.measureText(text).width+4,roll.h-6);
   g.fillStyle=colors.text;g.fillText(text,x+4,y+roll.h/2+2);
  }
 }
 const edge=Math.round(timeX(len));
 if(edge<w){
  g.fillStyle=colors.shade;g.fillRect(edge,top,w-edge,h);
  g.fillStyle=colors.main;g.fillRect(edge,top,1,h);
 }
 if(roll.box){
  const {x,y,width,height}=roll.box;
  g.fillStyle=fade(colors.on,.13);g.strokeStyle=colors.on;g.fillRect(x,y,width,height);g.strokeRect(x,y,width,height);
 }
 g.restore();
 g.fillStyle=colors.night;g.fillRect(0,0,w,top);
 g.fillStyle=colors.quiet;g.fillText('Pitch',7,13);
 for(let t=0;t<span;t++){
  const x=timeX(t);
  if(x<left-1||x>=w)continue;
  const strong=t%beatSize()===0;
  g.fillStyle=t>=len?colors.line:strong?colors.text:colors.quiet;
  if(roll.step>=28||strong&&(roll.step*beatSize()>=35||t%barSize()===0&&Math.floor(t/barSize())%Math.ceil(35/(barSize()*roll.step))===0))g.fillText(strong?Math.floor(t/barSize()+1)+'.'+(Math.floor(t%barSize()/beatSize())+1):String(t+1),x+5,16);
  g.fillRect(Math.round(x),strong?0:13,1,strong?top:5);
 }
 const cx=timeX(roll.caret);
 if(cx>=left){g.fillStyle=colors.text;g.fillRect(cx,top-4,2,4);}
 $('rollStat').textContent=selectedNotes().length+selectedSteps().length+' selected / '+visibleNotes().length+' notes'+(steps.length?' · '+steps.length+(steps.length===1?' step':' steps'):'');
 drawNoteLane();roll.lastCursor=null;drawRollCursor();
}
function drawRollCursor(){
 if(!roll.visible)return;
 if(roll.whole){drawSongLine();return;}
 const phase=engine.at(engine.ctx?.currentTime||0),frame=engine.frame(phase);
 const at=engine.state==='stopped'||!frame||frame.pattern.id!==displayed?null:frame.i+phase%1,x=at===null?-1:timeX(at);
 if(roll.lastCursor===x)return;
 roll.lastCursor=x;
 const canvas=$('rollCursor'),g=canvas2d(canvas);
 if(at===null)return;
 // A note that plays keeps its colour and is a little darker.
 const len=patternHere().length;g.save();g.beginPath();g.rect(roll.gutter,roll.ruler,canvas.clientWidth,canvas.clientHeight);g.clip();g.fillStyle=fade(colors.night,PLAYED);
 for(const n of visibleNotes())if(n.start<=at&&at<n.start+n.length)g.fillRect(timeX(n.start),keyY(n.key)+1,Math.max(3,Math.min(n.length,len-n.start)*roll.step-1.5),roll.h-3);
 g.restore();
 if(x<roll.gutter)return;
 g.fillStyle=colors.text;g.fillRect(Math.round(x),0,2,canvas.clientHeight);
 g.beginPath();g.moveTo(x-5,0);g.lineTo(x+5,0);g.lineTo(x,8);g.fill();
}
function laneGroups(){
 const groups=new Map(),steps=$('noteProperty').value==='pan'?[]:stepNotes();
 for(const n of [...visibleNotes(),...steps]){
  if(!groups.has(n.start))groups.set(n.start,[]);
  groups.get(n.start).push(n);
 }
 const bars=[];
 for(const [start,notes] of groups){
  const size=clamp(roll.step*.74/notes.length,3,13);
  notes.sort((a,b)=>a.key-b.key).forEach((note,i)=>bars.push({note,x:timeX(start)-sizes.rollKeys+i*size,width:size-1}));
 }
 return bars;
}
function drawNoteLane(){
 const canvas=$('noteLane'),w=canvas.clientWidth,h=canvas.clientHeight;
 const g=canvas2d(canvas,w,h),pan=$('noteProperty').value==='pan',zero=pan?h/2:h-6;
 g.fillStyle=colors.stepLine;
 for(let i=0;i<=patternHere().length;i+=beatSize())g.fillRect(timeX(i)-sizes.rollKeys,0,1,h);
 g.fillRect(0,zero,w,1);
 for(const {note,x,width} of laneGroups()){
  const y=pan?zero-note.pan*(h/2-6):zero-note.velocity*(h-12);
  g.fillStyle=current().color;
  g.globalAlpha=roll.selection.size&&!roll.selection.has(note.id)?.35:.8;
  g.fillRect(x,Math.min(zero,y),width,Math.abs(y-zero));g.fillStyle=colors.text;g.fillRect(x,y-1,width,2);
 }
 g.globalAlpha=1;
}
function notesChanged(){
 engine.invalidateScore();engine.change(()=>{});reflectNotes();drawRoll();
}
function selectAllNotes(){
 stayOn();if(stepsOnly())needNotes();
 roll.selection=new Set(visibleNotes().map(n=>n.id));drawRoll();
}
function deleteNotes(){
 const ids=roll.selection,steps=selectedSteps();
 if(steps.length){engine.change(()=>{for(const n of steps)n.step.on=false;});reflectSteps();}
 patternHere().notes[selected]=notesHere().filter(n=>!ids.has(n.id));ids.clear();notesChanged();
 commitEdit('Delete notes');
}
const startOf=list=>Math.min(...list.map(n=>n.start)),endOf=list=>Math.max(...list.map(n=>n.start+n.length));
function copyNotes(){
 const list=selectedNotes();
 if(!list.length){needNotes('Select one or more notes first.');return;}
 roll.clipboard=structuredClone(list);
 // The exact end, not the nearest grid line. Paste then continues the phrase.
 roll.caret=endOf(list);
 drawRoll();
}
// Add copies of the list, moved so that it starts at `at`. Grow the pattern
// when they pass its end. Past the longest pattern, change nothing.
function placeCopies(list,at,label,told=''){
 const p=patternHere(),shift=at-startOf(list),end=endOf(list)+shift;
 if(end>limits.MAX_STEPS+1e-9){toast('The copies would pass step '+limits.MAX_STEPS+', the longest pattern. Nothing was changed.');return;}
 stayOn(p.id);
 const said=gateNotes(current(),p,said=>placeCopies(list,at,label,said));
 if(said===null)return;
 const copies=list.map(n=>({...n,id:newId(),start:n.start+shift}));
 notesHere().push(...copies);roll.selection=new Set(copies.map(n=>n.id));roll.caret=end;
 const old=p.length;
 if(extendFor(p,end)){
  const gone=dropHidden(p,old,copies);
  renderRack(p.id);layoutPlaylist();
  const clips=Project.playlist.clips.some(c=>c.patternId===p.id)?' Its Timeline clips keep their old length.':'';
  if(gone||clips)told+=(told||said?' ':'')+p.name+' is now '+p.length+' steps long.'+gone+clips;
 }
 if(told||said)toast(said+told,said?boxesBack(current(),p):null);
 notesChanged();commitEdit(label);
}
function pasteNotes(){
 if(!roll.clipboard.length){needNotes('Copy notes first.');return;}
 placeCopies(roll.clipboard,roll.caret,'Paste notes');
}
// The distance is the phrase rounded up to a whole step, or to a whole beat
// when it is longer than one. The copy clipboard stays as it is.
function repeatNotes(){
 const chosen=selectedNotes(),list=chosen.length||selectedSteps().length?chosen:visibleNotes();
 if(!list.length){needNotes('Draw notes to repeat first.');return;}
 const beat=beatSize();
 let distance=Math.max(1,Math.ceil(endOf(list)-startOf(list)-1e-9));
 if(distance>beat)distance=Math.ceil(distance/beat)*beat;
 placeCopies(list,startOf(list)+distance,'Repeat notes');
}
function modifyNotes(fn){
 const list=selectedNotes();
 if(!list.length){needNotes(keyNames('Select notes first, or press Ctrl+A.'));return;}
 for(const n of list)fn(n);
 notesChanged();
}
function transposeNotes(amount){
 const list=selectedNotes(),steps=selectedSteps();
 if(!list.length&&!steps.length){toast(stepsOnly()?'Click a step to select it first.':keyNames('Select notes first, or press Ctrl+A.'));return;}
 for(const n of list)n.key=clamp(n.key+amount,0,limits.MIDI_MAX);
 if(steps.length){engine.change(()=>{for(const n of steps)shiftStep(n.step,amount);});reflectSteps();}
 notesChanged();commitEdit('Transpose notes');
}
function quantizeNotes(){
 const unit=snapUnit()||1;
 modifyNotes(n=>{
  const len=patternHere().length;
  n.start=clamp(snapAt(n.start,unit),0,len-unit);
  n.length=clamp(snapAt(n.length,unit),unit,len-n.start);
 });
 commitEdit('Quantize notes');
}
function humanizeNotes(){
 modifyNotes(n=>{
  // A note that hangs over the end stays there.
  n.start=clamp(n.start+(Math.random()-.5)*.17,0,Math.max(n.start,patternHere().length-n.length));
  n.velocity=clamp(n.velocity+(Math.random()-.5)*.16,.03,1);
 });
 commitEdit('Humanize notes');
}
function seekRoll(t){
 const playing=engine.playing,p=patternHere(),frames=engine.frames;
 const index=Math.floor(engine.at(engine.ctx.currentTime))%frames.length;
 let position=clamp(t,0,p.length-.001);
 if(Project.mode==='song'){
  // A region or a split clip may start with any step of the pattern.
  // Prefer this occurrence and never seek outside the active arrangement.
  const expected=index-frames[index].i+Math.floor(position);
  let best=-1,distance=Infinity;
  for(let i=0;i<frames.length;i++){
   const f=frames[i];
   if(f.empty||f.pattern!==p||f.i!==Math.floor(position))continue;
   if(Math.abs(i-expected)<distance){distance=Math.abs(i-expected);best=i;}
  }
  if(best<0){toast('This step is outside the active song range. Switch to Pattern to play it.');return;}
  position=best+position%1;
 }
 engine.halt();engine.position=position;engine.state='paused';
 if(playing)startPlaying();else paintTransport();
}
function noteAt(point){
 const under=n=>n.key===point.key&&point.t>=n.start&&point.t<=n.start+Math.max(n.length,3/roll.step);
 const note=visibleNotes().findLast(under),step=stepNotes().findLast(under);
 return step&&(!note||step.start>note.start)?step:note;
}
function extendFor(p,end){
 if(end<=p.length+1e-9)return false;
 const rounded=Math.ceil((end-1e-9)/barSize())*barSize();
 const length=limits.PATTERN_LENGTHS.find(n=>n>=rounded)??limits.MAX_STEPS;
 for(const track of Object.values(p.tracks))while(track.length<length)track.push(newStep());
 p.length=length;
 return true;
}
// Shortening a pattern keeps the notes past its new end. When a new phrase
// makes it grow again, those old notes must not sound among the new ones.
function dropHidden(p,old,added){
 const fresh=new Set(added);let count=0;
 for(const [id,list] of Object.entries(p.notes)){
  const kept=list.filter(n=>n.start<old||fresh.has(n));
  count+=list.length-kept.length;p.notes[id]=kept;
 }
 return count?' '+count+(count===1?' hidden note was':' hidden notes were')+' removed.':'';
}
// `reach` is where the edited notes ended before. A note can hang over the end
// of a shortened pattern, and touching it without going further changes no length.
function finishNotes(p,notes,reach=0){
 if(p!==patternHere())return;
 const old=p.length,end=endOf(notes);
 const further=end>reach+1e-9||notes.some(n=>n.start>=old);
 if(further&&extendFor(p,end)){
  const gone=dropHidden(p,old,notes);
  renderRack(p.id);
  if(gone){
   const tell=()=>toast(p.name+' is now '+p.length+' steps long.'+gone);
   // A message inside the note dialog would close with it.
   if($('dialog').open)$('dialog').addEventListener('close',tell,{once:true});else tell();
  }
 }
 notesChanged();
}
function editNote(n){
 const p=patternHere(),box=modal('Note · '+noteName(n.key)),inputs={};
 for(const [key,label,min,max,step] of [
  ['start','Start (steps from zero)',0,limits.MAX_STEPS-limits.MIN_NOTE,'any'],
  ['length','Length (steps)',limits.MIN_NOTE,limits.MAX_STEPS,'any'],
  ['key','MIDI key',0,limits.MIDI_MAX,1],['velocity','Velocity',0,1,'any'],['pan','Pan',-1,1,'any']
 ]){
  const input=field(box,label,el('input'));
  Object.assign(input,{type:'number',min,max,step,required:true,value:n[key],name:key});
  inputs[key]=input;
 }
 actionButton('Apply',()=>{
  for(const input of Object.values(inputs))if(!input.reportValidity())return false;
  const data=Object.fromEntries(Object.entries(inputs).map(([k,i])=>[k,i.valueAsNumber]));
  if(data.start+data.length>limits.MAX_STEPS){
   toast('The note must end by step '+limits.MAX_STEPS);return false;
  }
  if(p!==patternHere()||!notesHere().includes(n))return;
  if(n.length!==data.length)roll.lastLength=data.length;
  const reach=n.start+n.length;
  Object.assign(n,data);finishNotes(p,[n],reach);commitEdit('Edit note');
 });
 box.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('dialogFoot').firstChild.click();}};
 $('dialog').addEventListener('close',()=>{box.onkeydown=null;},{once:true});
 inputs.start.focus();songDraft(Object.values(inputs),applyDialog);
}
function pianoGesture(e){
 if(![0,1,2].includes(e.button))return;
 if(roll.whole){songGesture(e);return;}
 e.preventDefault();
 if(e.button===1){moveView(e,timeScroll,pitchScroll);return;}
 const p=patternHere(),id=selected,origin=rollPoint(e),len=p.length;
 const valid=()=>displayed===p.id&&selected===id&&roll.visible;
 if(origin.y<roll.ruler){
  if(origin.x>=roll.gutter){
   roll.caret=clamp(snapAt(origin.t,gestureUnit(e)),0,len);
   seekRoll(roll.caret);drawRoll();
  }
  return;
 }
 if(origin.x<roll.gutter){
  const token='vertical'+e.pointerId;
  let key=origin.key;
  inputOn(token,key,performanceSettings.velocity,'screen');
  drag(e,ev=>{
   const next=rollPoint(ev).key;
   if(next!==key){inputOff(token);key=next;inputOn(token,key,performanceSettings.velocity,'screen');}
  },()=>inputOff(token));
  return;
 }
 if(roll.tool==='move'){if(e.button===0)moveView(e,timeScroll,pitchScroll);return;}
 const hit=noteAt(origin);
 if(!hit&&roll.tool==='draw'&&!e.button&&!e.shiftKey){drawOrMove(e,origin);return;}
 stayOn();
 if(erases(e)||roll.tool==='erase'){
  function erase(point){
   if(!valid())return;
   const target=noteAt(point);
   if(!target)return;
   if(target.step){engine.change(()=>{target.step.on=false;});roll.selection.delete(target.id);reflectSteps();drawRoll();return;}
   const list=notesHere();list.splice(list.indexOf(target),1);roll.selection.delete(target.id);notesChanged();
  }
  erase(origin);drag(e,ev=>erase(rollPoint(ev)),undefined,'Erase notes');return;
 }
 if(!hit&&(roll.tool==='select'||e.shiftKey)){
  const initial=e.shiftKey?[...roll.selection]:[];
  roll.selection=new Set(initial);roll.caret=clamp(snapAt(origin.t,gestureUnit(e)),0,len);drawRoll();
  drag(e,ev=>{
   if(!valid())return;
   const point=rollPoint(ev);
   roll.box={x:origin.x,y:origin.y,width:point.x-origin.x,height:point.y-origin.y};
   const lo=Math.min(origin.key,point.key),hi=Math.max(origin.key,point.key);
   const left=Math.min(origin.t,point.t),right=Math.max(origin.t,point.t);
   roll.selection=new Set(initial);
   for(const n of [...visibleNotes(),...stepNotes()])if(n.key>=lo&&n.key<=hi&&n.start<right&&n.start+n.length>left)roll.selection.add(n.id);
   drawRoll();
  },()=>{roll.box=null;drawRoll();});
  return;
 }
 // Paint goes over notes that are there, except those that are selected: it takes hold of them, and never of their edge.
 const over=roll.tool==='paint'&&!roll.selection.has(hit?.id);
 if(!hit||over){const note=drawNew(e,origin,p);if(note)drag(e,note.move,note.end,note.action);return;}
 engine.hit(current(),hit.velocity,hit.key-60);
 if(e.shiftKey){
  if(roll.selection.has(hit.id))roll.selection.delete(hit.id);else roll.selection.add(hit.id);
  drawRoll();return;
 }
 if(!roll.selection.has(hit.id))roll.selection=new Set([hit.id]);
 if(hit.step&&copies(e)){drawRoll();needNotes('Steps are not copied. Use Edit → Convert steps to notes.');return;}
 const resizing=roll.tool!=='paint'&&!copies(e)&&!hit.step&&origin.x>=timeX(hit.start+hit.length)-Math.min(8,hit.length*roll.step*.35);
 let targets=selectedNotes();
 const before=structuredClone(targets);
 let duplicate=copies(e);
 // Steps move with the selection, from step to step and never onto another.
 const track=p.tracks[id],base=structuredClone(track),picked=resizing||duplicate?[]:selectedSteps().map(n=>n.index);
 const [down,up]=picked.length?pitchRoom(picked.map(i=>base[i])):[-Infinity,Infinity];
 let moved=[0,0];
 const left=Math.min(...before.map(n=>n.start)),right=Math.max(...before.map(n=>n.start+n.length));
 const low=Math.min(...before.map(n=>n.key)),high=Math.max(...before.map(n=>n.key));
 const shortest=Math.min(...before.map(n=>n.length));
 roll.caret=hit.start;drawRoll();
 drag(e,ev=>{
  if(!valid())return;
  const point=rollPoint(ev);
  if(duplicate){
   if(Math.abs(point.x-origin.x)+Math.abs(point.y-origin.y)<3)return;
   targets=before.map(n=>({...n,id:newId()}));notesHere().push(...targets);
   roll.selection=new Set(targets.map(n=>n.id));duplicate=false;
  }
  const distance=picked.length?Math.round(point.t-origin.t):snapAt(point.t-origin.t,gestureUnit(ev));
  let dx=clamp(distance,resizing?Math.min(shortest,Math.max(limits.MIN_NOTE,gestureUnit(ev)))-shortest:-left,Math.max(0,limits.MAX_STEPS-right));
  const dy=clamp(keyInScale(point.key)-origin.key,Math.max(-low,down),Math.min(limits.MIDI_MAX-high,up));
  if(picked.length){
   if(!stepsFit(base,picked,dx))dx=moved[0];
   if(dx!==moved[0]||dy!==moved[1]){
    engine.change(()=>placeSteps(track,base,picked,dx,dy));
    for(const i of picked)roll.selection.delete('step'+(i+moved[0]));
    for(const i of picked)roll.selection.add('step'+(i+dx));
    moved=[dx,dy];reflectSteps();
   }
  }
  targets.forEach((n,i)=>{
   if(resizing)n.length=before[i].length+dx;
   else{n.start=before[i].start+dx;n.key=before[i].key+dy;}
  });
  drawRoll();
 },()=>{
  if(resizing)roll.lastLength=hit.length;
  // Copies are new notes, wherever their originals ended.
  finishNotes(p,targets,copies(e)&&!duplicate?0:right);
 },resizing?'Resize note':copies(e)?'Duplicate notes':'Move note');
}
// New notes from here on. What the drag does with them comes back, or null where none began.
function drawNew(e,origin,p){
 stayOn(p.id);const id=selected,len=p.length,valid=()=>displayed===p.id&&selected===id&&roll.visible;
 if(origin.t>=limits.MAX_STEPS){toast('Maximum pattern length is '+limits.MAX_STEPS+' steps');return null;}
 const unit=gestureUnit(e),size=roll.lastLength??1;
 const start=clamp(unit?Math.floor(origin.t/unit)*unit:origin.t,0,limits.MAX_STEPS-limits.MIN_NOTE);
 const added=[],paint=roll.tool==='paint',chord=intervals[$('chord').value];
 roll.selection.clear();roll.caret=start;
 function stamp(t,key){
  const root=keyInScale(key);
  for(const interval of chord){
   const pitch=root+interval;
   if(pitch>limits.MIDI_MAX||paint&&notesHere().some(n=>(n.start<p.length||added.includes(n))&&n.key===pitch&&Math.abs(n.start-t)<1e-7))continue;
   const n=pianoNote(pitch,t,Math.min(size,limits.MAX_STEPS-t),performanceSettings.velocity);
   notesHere().push(n);added.push(n);roll.selection.add(n.id);
   engine.hit(current(),n.velocity,pitch-60);
  }
 }
 const said=gateNotes(current(),p,told=>{
  if(!valid())return;
  stamp(start,origin.key);finishNotes(p,added);commitEdit('Draw note');toast(told);
 });
 if(said===null)return null;
 if(said)toast(said,boxesBack(current(),p));
 stamp(start,origin.key);
 const spacing=unit||1;
 let last=0,lastKey=origin.key;
 notesChanged();
 return {move(ev){
  if(!valid())return;
  const point=rollPoint(ev);
  if(paint){
   const next=clamp(Math.floor((point.t-start)/spacing+1e-8),Math.ceil(-start/spacing),
    Math.floor((limits.MAX_STEPS-limits.MIN_NOTE-start)/spacing));
   const count=Math.abs(next-last);
   if(!count&&point.key===lastKey)return;
   for(let i=1;i<=Math.max(1,count);i++){
    const t=start+(last+i*Math.sign(next-last))*spacing;
    stamp(t,Math.round(lastKey+(point.key-lastKey)*i/Math.max(1,count)));
   }
   last=next;lastKey=point.key;
   const starts=added.map(n=>n.start);
   for(const n of added)n.length=Math.min(n.length,...starts.filter(t=>t>n.start+1e-7).map(t=>t-n.start));
  }else{
   if(Math.abs(point.x-origin.x)<3)return;
   const grid=gestureUnit(ev),end=grid?Math.ceil(point.t/grid)*grid:point.t;
   for(const n of added)n.length=clamp(end-start,Math.max(limits.MIN_NOTE,grid),limits.MAX_STEPS-start);
  }
  drawRoll();
 },end(){
  if(added.length){
   if(!paint)roll.lastLength=added[0].length;
   finishNotes(p,added);
  }
 },action:paint?'Paint notes':chord.length>1?'Stamp chord':'Draw note'};
}
// Draw on an empty place. Clearly up or down moves the view. Everything else is a note: a click, a drag along the
// time, and a press that rests for a moment. It is decided once, and stays so until the button is let go.
const DECIDE=6,REST=150,STEEP=1.7;
function drawOrMove(e,origin){
 const p=patternHere(),canvas=e.currentTarget,top=pitchScroll.scrollTop,cursor=canvas.style.cursor;let way='',note=null;
 const begin=()=>{clearTimeout(rest);way='note';if(roll.visible&&roll.tool==='draw')note=drawNew(e,origin,p);};
 const rest=setTimeout(()=>{if(!way)begin();},REST);
 drag(e,ev=>{
  const x=ev.clientX-e.clientX,y=ev.clientY-e.clientY;
  if(!way&&Math.hypot(x,y)>=DECIDE){
   if(Math.abs(y)>STEEP*Math.abs(x)){way='view';clearTimeout(rest);canvas.style.cursor='grabbing';}else begin();
  }
  if(way==='view')pitchScroll.scrollTop=top-y;else note?.move(ev);
 },ev=>{
  if(!way&&ev.type==='pointerup')begin();
  clearTimeout(rest);if(way==='view')canvas.style.cursor=cursor;
  if(note){note.end();commitEdit(note.action);}
 });
}
let rollObserver;

function installPianoRoll(){
 $('pianoCanvas').repaint=drawRoll;
 $('noteLane').onpointerdown=e=>{
  if(![0,2].includes(e.button))return;
  const key=$('noteProperty').value,rect=$('noteLane').getBoundingClientRect(),scope=roll.focus;
  const bars=laneGroups();
  if(!bars.length)return;
  const center=b=>b.x+b.width/2;
  let last=null;
  function edit(ev){
   if(roll.focus!==scope)return;
   const x=ev.clientX-rect.left,ratio=clamp((rect.bottom-6-ev.clientY)/Math.max(1,rect.height-12),0,1);
   const target=bars.reduce((a,b)=>Math.abs(center(a)-x)<Math.abs(center(b)-x)?a:b);
   const reset=n=>key==='pan'?0:n.step?newStep().velocity:.82;
   const value=e.button===2?reset(target.note):key==='pan'?2*ratio-1:ratio;
   for(const b of bars){
    if(b===target||(last!==null&&center(b)>=Math.min(last,x)&&center(b)<=Math.max(last,x)))b.note[key]=e.button===2?reset(b.note):value;
   }
   if(bars.some(b=>b.note.step))reflectSteps();
   last=x;
   $('rollTip').textContent=noteName(target.note.key)+' · '+(key==='pan'?panText(value):pct(value));
   drawRoll();
  }
  e.preventDefault();stayOn();edit(e);drag(e,edit,notesChanged,'Edit note '+key);
 };
 $('pianoCanvas').onpointerdown=pianoGesture;
 // Otherwise the browser starts its own scrolling.
 $('pianoCanvas').onmousedown=e=>{if(e.button===1)e.preventDefault();};
 $('pianoCanvas').ondblclick=e=>{
  if(roll.whole){openUnder(e);return;}
  const point=rollPoint(e);
  if(point.y<roll.ruler||point.x<roll.gutter)return;
  const n=noteAt(point);if(n&&!n.step)editNote(n);
 };
 $('pianoCanvas').onpointermove=e=>{
  if(e.buttons)return;
  const point=rollPoint(e);if(roll.whole){songHover(point);return;}
  const hit=noteAt(point);
  $('pianoCanvas').style.cursor=point.x<roll.gutter||point.y<roll.ruler?'pointer':
   roll.tool==='move'?'grab':roll.tool==='erase'?'not-allowed':!hit||roll.tool==='paint'&&!roll.selection.has(hit.id)?'crosshair':
   roll.tool!=='paint'&&!hit.step&&point.x>=timeX(hit.start+hit.length)-Math.min(8,hit.length*roll.step*.35)?'ew-resize':'move';
 };
 for(const canvas of [$('pianoCanvas'),$('noteLane')])canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  if(copies(e))zoomRoll(1.25**wheelDelta(e));
  else if(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))timeScroll.scrollLeft+=(e.deltaX||e.deltaY)*(e.deltaMode===1?roll.h:1);
  else pitchScroll.scrollTop+=e.deltaY*(e.deltaMode===1?roll.h:1);
 },{passive:false});
 options($('noteSnap'),[['line','Line'],[4,'1/4'],[2,'1/8'],[1,'1/16'],[.5,'1/32'],[4/3,'1/8 T'],[2/3,'1/16 T'],[1/3,'1/32 T'],[0,'None']],'line');
 options($('chord'),Object.keys(intervals).map(n=>[n,n]),'Single');
 options($('scaleRoot'),range(12).map(n=>[n,noteName(n+60).slice(0,-1)]),9);
 options($('scaleMode'),Object.keys(scales).map(n=>[n,n]),'Minor');
 for(const id of ['noteSnap','scaleRoot','scaleMode','ghosts','noteProperty'])$(id).onchange=drawRoll;
 for(const tool of ['draw','paint','select','erase','move'])$(tool+'Notes').onclick=()=>rollTool(tool);
 $('repeatNotes').onclick=repeatNotes;
 $('rollActions').onclick=()=>popup($('rollActions'),[
  [keyNames('Select all   Ctrl+A'),selectAllNotes],[keyNames('Copy   Ctrl+C'),copyNotes],[keyNames('Paste   Ctrl+V'),pasteNotes],
  [keyNames('Repeat   Ctrl+B'),repeatNotes],
  [channelState(patternHere(),selected)==='both'&&selectedSteps().length?'Convert selected steps to notes':'Convert steps to notes',()=>convertSteps()],
  ['Convert notes to steps',()=>convertNotes()],
  ['Delete selected   Del',deleteNotes,'danger']
 ]);
 $('quantize').onclick=quantizeNotes;
 $('human').onclick=humanizeNotes;
 for(const [id,amount] of [['transposeDown',-1],['transposeUp',1],['octDown',-12],['octUp',12]])$(id).onclick=()=>transposeNotes(amount);
 for(const [id,factor,vertical] of [['zoomIn',1.25,false],['zoomOut',.8,false],['zoomUp',1.2,true],['zoomDown',.833,true]])$(id).onclick=()=>zoomRoll(factor,vertical);
 timeScroll.onscroll=pitchScroll.onscroll=drawRoll;
 resizer('rollGrip','rollLane','--noteLane',55,260,-1,true);
 rollObserver=new ResizeObserver(layoutRoll);
 rollObserver.observe($('rollSurface'));
 rollObserver.observe($('noteLane'));
 $('viewRoll').onclick=()=>roll.visible&&dock.mode==='single'?closeRoll():openRoll();
 $('viewRack').onclick=()=>showPane('rack');
 $('toRoll').onclick=()=>openRoll();
 $('closeRoll').onclick=closeRoll;
 $('editSound').onclick=()=>settings(current());
 $('rollPattern').onchange=e=>pickPattern(Number(e.target.value));
 for(const id of ['rollChannel','liveChannel'])$(id).onchange=e=>{selectChannel(byId(Number(e.target.value)));e.target.blur();};
 rollTool('draw');installSongRoll();installArp();
}

export {rollTool,blackKey,copyNotes,deleteNotes,drawKeys,drawRoll,keyY,layoutRoll,rollPoint,timeX,keyLabel,drawRollCursor,installPianoRoll,moveNotesTool,notesChanged,openRoll,
 pasteNotes,patternHere,pitchScroll,quantizeNotes,roll,seekRoll,selectAllNotes,
 recordUnit,repeatNotes,snapAt,snapUnit,stepNotes,syncEditors,timeScroll,transposeNotes,zoomRoll};
