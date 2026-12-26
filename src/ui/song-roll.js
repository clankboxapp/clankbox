// The whole song in the Piano Roll. It is for looking and listening: the notes of the chosen channel over the
// whole Timeline, as they are heard. A double-click on a note opens its pattern there, in the normal view.
import {blend,canvasFont,colors,fade,sizes,textOn} from '../theme.js';
import {clamp} from '../core/math.js';
import {Project,barSize,beatSize,patternById,performanceSettings} from '../core/project.js';
import {songNotes,songParts} from '../core/song-notes.js';
import {engine} from '../engine/audio-engine.js';
import {noteName} from '../storage/library.js';
import {$,canvas2d,toast,toggle} from './dom.js';
import {drag,moveView} from './controls.js';
import {current} from './dock.js';
import {count,timingOf} from './steps-or-notes.js';
import {inputOff,inputOn} from './live.js';
import {PLAYED} from './note-box.js';
import {pickPattern} from './patterns.js';
import {SILENT,songSeek} from './playlist.js';
import {drawKeys,keyLabel,keyY,layoutRoll,pitchScroll,roll,rollPoint,syncEditors,timeScroll,timeX} from './piano-roll.js';

// Clips at the same time get a row each above the notes, up to this many.
const ROWS=4,ROW=15,LABEL=44;
const song={notes:new Map(),length:1,parts:[],heard:0,stamp:'',mark:null,byKeys:false,at:null,longest:0};
const mine=()=>song.notes.get(current().id)??[];
export const songSpan=()=>Math.max(barSize(),Math.ceil(song.length/barSize())*barSize());
export const songShown=()=>mine();
const sounds=c=>!!engine.buses.get(c.id)?.audible;
// The notes are read again after an edit, a new score, or a change of what sounds, and never only to draw them.
const stampNow=()=>[engine.scoreTurn,Project.tempo,Project.swing,Project.numerator,...Project.channels.map(sounds)].join();
export function songEdited(){song.stamp='';}
export const songFresh=()=>song.stamp===stampNow();
export function readSong(){
 const {length,notes}=songNotes(timingOf);
 song.length=length;song.notes=notes;song.stamp=stampNow();
 for(const list of notes.values())list.sort((a,b)=>a.start-b.start||a.key-b.key);
 readParts();
}
export function readParts(){
 const {parts,heard,rows}=songParts(mine(),ROWS);song.parts=parts;song.heard=heard;
 song.longest=mine().reduce((most,n)=>Math.max(most,n.length),0);
 roll.ruler=sizes.ruler+rows*ROW;
 const was=song.mark;song.mark=was&&(mine().find(n=>n.id===was.id&&n.start===was.start&&n.pattern===was.pattern)??null);
}
// The Pattern view and the Song view each keep their own zoom and place.
const views={pattern:null,song:null};let views_of=null;
const keep=()=>({zoom:roll.zoom,h:roll.h,manualHeight:roll.manualHeight,manualWidth:roll.manualWidth,x:timeScroll.scrollLeft,y:pitchScroll.scrollTop});
export function showWhole(on){
 if(on===roll.whole)return;
 if(views_of!==Project.history){views.pattern=views.song=null;views_of=Project.history;}
 views[roll.whole?'song':'pattern']={...keep(),of:current().id};
 roll.whole=on;song.mark=null;song.at=null;roll.box=null;roll.ruler=sizes.ruler;
 $('roll').classList.toggle('whole',on);toggle($('rollOne'),!on);toggle($('rollWhole'),on);
 const back=views[on?'song':'pattern'],same=back?.of===current().id;
 Object.assign(roll,{manualHeight:!!back?.manualHeight&&same,manualWidth:!!back?.manualWidth,open:!same,center:null});
 if(back){roll.zoom=back.zoom;if(same)roll.h=back.h;}
 if(on)readSong();
 $('pianoCanvas').setAttribute('aria-label',on?'The whole song, for looking and listening':'Piano Roll grid');
 $('pianoCanvas').title=on?'Double-click a note to open its pattern. Drag to move the view. Click the ruler to play from there.':PATTERN_TITLE;
 sayTip();layoutRoll();
 if(back&&same){pitchScroll.scrollTop=back.y;timeScroll.scrollLeft=back.x;roll.top=pitchScroll.scrollTop;}
}
let PATTERN_TITLE='';
const TIP='Double-click a note to open its pattern · Drag to move the view · Click the ruler to play from there · ← and → go from note to note';
const barAt=t=>'bar '+(Math.floor(t/barSize()+1e-9)+1)+', beat '+(Math.floor((t+1e-9)%barSize()/beatSize())+1);
function sayTip(){
 if(!roll.whole)return;
 const n=song.mark;
 $('rollTip').textContent=n?keyLabel(n.key)+' · '+barAt(n.start)+' · '+n.pattern.name+(song.byKeys?' · Enter opens the pattern':' · Double-click opens the pattern'):TIP;
}
export const lookOnly=()=>toast('Song is for looking and listening. Double-click a note to change it in its pattern.');
// As many bars between two lines as leave them this far apart.
const spaced=(unit,least)=>unit*2**Math.max(0,Math.ceil(Math.log2(least/(unit*roll.step))));
const unitHere=()=>roll.step>=24?1:roll.step*beatSize()>=24?beatSize():barSize();
export function drawSong(g,w,h){
 const left=roll.gutter,top=roll.ruler,c=current(),from=(timeScroll.scrollLeft)/roll.step,to=from+(w-left)/roll.step,end=song.length;
 drawKeys(g,w,h);
 g.save();g.beginPath();g.rect(left,top,w-left,h-top);g.clip();
 const unit=unitHere(),bars=spaced(barSize(),24),fine=unit===barSize()?bars:unit;
 for(let t=Math.floor(from/fine)*fine;t<=Math.min(to,songSpan());t+=fine){
  g.fillStyle=t%barSize()===0&&t%bars===0?colors.quiet:t%beatSize()===0?colors.beatLine:colors.stepLine;g.fillRect(Math.round(timeX(t)),top,1,h);
 }
 // Notes are sorted by start. Those that begin before the view can still reach into it.
 const each=(list,longest,fn)=>{
  let a=0,b=list.length;while(a<b){const m=a+b>>1;if(list[m].start<from-longest)a=m+1;else b=m;}
  for(;a<list.length&&list[a].start<to;a++){
   const n=list[a],y=keyY(n.key)+1;
   if(n.start+n.length>=from&&y<=h&&y+roll.h>=top)fn(n,timeX(n.start),y,Math.max(2,n.length*roll.step-1));
  }
 };
 const tall=Math.max(2,roll.h-3);
 if($('ghosts').checked){
  g.fillStyle=colors.soft;
  for(const other of Project.channels)if(other!==c&&sounds(other))each(song.notes.get(other.id)??[],Infinity,(n,x,y,wide)=>{if(!n.step)g.fillRect(x,y,wide,tall);});
 }
 for(const {clip,start,quiet} of song.parts){
  const x=Math.round(timeX(start));if(quiet||x<left||x>w)continue;
  g.fillStyle=patternById(clip.patternId).color;g.fillRect(x,top,1,h);
 }
 g.globalAlpha=sounds(c)?1:.45;
 const shades=new Map(),shade=v=>{const k=Math.round(v*20);if(!shades.has(k))shades.set(k,blend(c.color,colors.scaleRow,.7+.3*k/20));return shades.get(k);};
 each(mine(),song.longest,(n,x,y,wide)=>{
  if(n.step){
   // Steps are outlines here too. Where they are too narrow for one, they are filled.
   g.fillStyle=wide<5?c.color:fade(c.color,.1+.35*n.velocity);g.fillRect(x,y,wide,tall);
   if(wide>=5){g.strokeStyle=c.color;g.setLineDash(n.chance<1?[4,3]:[]);g.strokeRect(x+.5,y+.5,wide-1,tall-1);g.setLineDash([]);}
  }else{
   const shown=shade(n.velocity);g.fillStyle=shown;g.fillRect(x,y,wide,tall);
   if(wide>LABEL&&roll.h>=13){g.fillStyle=textOn(shown);g.fillText(noteName(n.key),x+5,y+roll.h/2+2.5);}
  }
  if(n===song.mark){g.strokeStyle=colors.text;g.lineWidth=2;g.strokeRect(x,y,wide,tall);g.lineWidth=1;}
 });
 g.globalAlpha=1;
 const edge=Math.round(timeX(end));if(edge<w){g.fillStyle=colors.shade;g.fillRect(edge,top,w-edge,h);g.fillStyle=colors.main;g.fillRect(edge,top,1,h);}
 g.restore();
 drawHead(g,w,from,to,end);
 if(!mine().length)sayEmpty(g,w,h);
 const muted=!sounds(c),patterns=new Set(song.parts.slice(0,song.heard).map(p=>p.clip.patternId)).size;
 $('rollStat').textContent=count(mine().length,'note','notes')+' in '+count(song.heard,'clip','clips')+' of '+count(patterns,'pattern','patterns')+(muted?' · Muted':'');
}
function drawHead(g,w,from,to,end){
 const left=roll.gutter,top=roll.ruler,bars=spaced(barSize(),35),beats=roll.step*beatSize()>=35;
 g.fillStyle=colors.night;g.fillRect(0,0,w,top);
 g.font=canvasFont();g.fillStyle=colors.quiet;g.fillText('Song',7,13);
 g.save();g.beginPath();g.rect(left,0,w-left,top);g.clip();
 const step=beats?beatSize():bars;
 for(let t=Math.floor(from/step)*step;t<=Math.min(to,songSpan());t+=step){
  const x=timeX(t),bar=t%barSize()===0;
  g.fillStyle=t>=end?colors.line:bar?colors.text:colors.quiet;g.fillRect(Math.round(x),bar?0:9,1,sizes.ruler-(bar?0:9));
  if(t<end)g.fillText(Math.floor(t/barSize()+1)+(beats?'.'+(Math.floor(t%barSize()/beatSize())+1):''),x+5,13);
 }
 g.font=canvasFont(sizes.textSmall,700);
 for(const {clip,start,end,row,quiet} of song.parts){
  const x=timeX(start),stop=timeX(end)-1,p=patternById(clip.patternId);
  if(stop<left||x>w)continue;
  const y=sizes.ruler+row*ROW,at=Math.max(x,left),wide=Math.max(2,stop-at),shown=quiet?blend(p.color,colors.night,SILENT):p.color;
  g.fillStyle=shown;g.fillRect(at,y,wide,ROW-2);
  // The name stays in sight as long as its clip does.
  if(wide>18){g.save();g.beginPath();g.rect(at,y,wide-3,ROW-2);g.clip();g.fillStyle=textOn(shown);g.fillText(p.name,at+5,y+10.5);g.restore();}
  if(x>=left){g.fillStyle=colors.text;g.fillRect(Math.round(x),y,2,ROW-2);}
 }
 g.restore();
}
function sayEmpty(g,w,h){
 const text=Project.playlist.clips.some(c=>c.type==='pattern')?current().name+' plays nowhere in the Timeline.':'The Timeline is empty. Place patterns there and they show here.';
 g.font=canvasFont(sizes.textSize,700);const wide=g.measureText(text).width+20,x=roll.gutter+Math.max(6,(w-roll.gutter-wide)/2),y=roll.ruler+(h-roll.ruler)/2;
 g.fillStyle=colors.panel;g.fillRect(x,y-16,wide,28);g.fillStyle=colors.text;g.fillText(text,x+10,y+3);
}
// The play line. When it was in sight, the view turns its page with it.
export function drawSongLine(){
 if(!songFresh()){syncEditors();return;}
 const on=Project.mode==='song'&&engine.state!=='stopped'&&engine.frames.length;
 const at=on?(engine.frames.origin||0)+engine.at(engine.ctx?.currentTime||0)%engine.frames.length:null;
 const room=$('rollSurface').clientWidth-roll.gutter,seen=t=>t!==null&&timeX(t)>=roll.gutter&&timeX(t)<=roll.gutter+room;
 if(engine.playing&&seen(song.at)&&at!==null&&!seen(at))timeScroll.scrollLeft=at*roll.step;
 song.at=at;
 const x=at===null?-1:timeX(at);if(roll.lastCursor===x)return;roll.lastCursor=x;
 const canvas=$('rollCursor'),g=canvas2d(canvas);if(at===null)return;
 g.save();g.beginPath();g.rect(roll.gutter,roll.ruler,canvas.clientWidth,canvas.clientHeight);g.clip();g.fillStyle=fade(colors.night,PLAYED);
 if(sounds(current()))for(const n of mine()){if(n.start>at)break;if(at<n.start+n.length)g.fillRect(timeX(n.start),keyY(n.key)+1,Math.max(2,n.length*roll.step-1),Math.max(2,roll.h-3));}
 g.restore();if(x<roll.gutter)return;
 g.fillStyle=colors.text;g.fillRect(Math.round(x),0,2,canvas.clientHeight);g.beginPath();g.moveTo(x-5,0);g.lineTo(x+5,0);g.lineTo(x,8);g.fill();
}
const noteUnder=p=>mine().findLast(n=>n.key===p.key&&p.t>=n.start&&p.t<=n.start+Math.max(n.length,4/roll.step));
export function songGesture(e){
 e.preventDefault();
 const p=rollPoint(e);
 if(e.button===1){moveView(e,timeScroll,pitchScroll);return;}
 if(e.button)return;
 if(p.y<roll.ruler){
  if(p.x<roll.gutter)return;
  const go=t=>{song.at=null;songSeek(clamp(Math.round(t/unitHere())*unitHere(),0,song.length-.0001));},first=Math.round(p.t/unitHere());let last=p.t;go(p.t);
  drag(e,ev=>{last=rollPoint(ev).t;},()=>{if(Math.round(last/unitHere())!==first)go(last);});return;
 }
 if(p.x<roll.gutter){
  const token='vertical'+e.pointerId;let key=p.key;inputOn(token,key,performanceSettings.velocity,'screen');
  drag(e,ev=>{const next=rollPoint(ev).key;if(next!==key){inputOff(token);key=next;inputOn(token,key,performanceSettings.velocity,'screen');}},()=>inputOff(token));return;
 }
 const n=noteUnder(p);
 moveView(e,timeScroll,pitchScroll,()=>{mark(n,false);if(n)engine.hit(current(),n.velocity,n.key-60);});
}
export function songHover(p){$('pianoCanvas').style.cursor=p.x<roll.gutter||p.y<roll.ruler||noteUnder(p)?'pointer':'grab';}
function mark(n,byKeys){song.mark=n??null;song.byKeys=byKeys;sayTip();$('pianoCanvas').repaint();}
export function openAtNote(n=song.mark){
 if(!n)return;
 showWhole(false);pickPattern(n.pattern.id);syncEditors();
 roll.selection=new Set([n.id]);roll.caret=n.at;
 // Its place in the pattern, in sight.
 const room=$('rollSurface').clientWidth-roll.gutter,x=n.at*roll.step,y=(127-n.key)*roll.h,tall=$('rollSurface').clientHeight-roll.ruler;
 if(x<timeScroll.scrollLeft||x+roll.step>timeScroll.scrollLeft+room)timeScroll.scrollLeft=Math.max(0,x-room/3);
 if(y<pitchScroll.scrollTop||y+roll.h>pitchScroll.scrollTop+tall)pitchScroll.scrollTop=Math.max(0,y-tall/2);
 $('pianoCanvas').repaint();
}
export function openUnder(e){const p=rollPoint(e);if(p.y>=roll.ruler&&p.x>=roll.gutter)openAtNote(noteUnder(p));}
function walk(way){
 const list=mine();if(!list.length)return;
 const start=timeScroll.scrollLeft/roll.step,i=song.mark?list.indexOf(song.mark)+way:way>0?Math.max(0,list.findIndex(n=>n.start>=start)):list.length-1;
 const n=list[clamp(i,0,list.length-1)],room=$('rollSurface').clientWidth-roll.gutter,x=timeX(n.start)-roll.gutter,y=keyY(n.key);
 if(x<0||x>room-20)timeScroll.scrollLeft=Math.max(0,n.start*roll.step-room/3);
 if(y<roll.ruler||y+roll.h>$('rollSurface').clientHeight)pitchScroll.scrollTop=Math.max(0,(127-n.key)*roll.h-($('rollSurface').clientHeight-roll.ruler)/2);
 mark(n,true);engine.hit(current(),n.velocity,n.key-60);
}
// What the keys do here. Keys that edit notes only say where to go.
export function songKey(key){
 if(key==='enter')return song.mark&&song.byKeys?()=>openAtNote():null;
 return {arrowleft:()=>walk(-1),arrowright:()=>walk(1),arrowup:()=>{pitchScroll.scrollTop-=roll.h*2;},arrowdown:()=>{pitchScroll.scrollTop+=roll.h*2;},
  delete:lookOnly,backspace:lookOnly,q:lookOnly,v:()=>{}}[key];
}
export function installSongRoll(){
 PATTERN_TITLE=$('pianoCanvas').title;
 $('rollOne').onclick=()=>showWhole(false);$('rollWhole').onclick=()=>showWhole(true);toggle($('rollOne'),true);toggle($('rollWhole'),false);
}
