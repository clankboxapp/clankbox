// The three pages of the phone: Drums, Melody and Song. A tap puts something there, the next one takes it away, a swipe
// fills or makes longer, and a finger that stays opens more. Everything is written into the song as the computer knows it:
// steps, notes, patterns and clips. What has no place here stays in the song as it is.
import * as limits from '../core/limits.js';
import {blend,channelColors,colors,corners,sizes} from '../theme.js';
import {clamp,range} from '../core/math.js';
import {Project,barSize,beatSize,byId,makePattern,newId,newStep,patternById,patternClip,pianoNote} from '../core/project.js';
import {capabilities,instrumentFor,synthKinds} from '../core/registry.js';
import {kitDrums,kitNames,kitSound,useKit} from '../core/kits.js';
import {channelEvents,channelState,inside} from '../core/steps-or-notes.js';
import {clipSpan,copyRun,roundNow} from '../core/clips.js';
import {canEcho,dropEcho,echoAmount,setEcho} from '../core/echo.js';
import {guessScale,scales} from '../core/scale.js';
import {partOf,surprise} from '../core/surprise.js';
import {noteName} from '../storage/library.js';
import {engine} from '../engine/audio-engine.js';
import {$,btn,canvas2d,el,paths,pct,tint,toast,toggle} from './dom.js';
import {commitEdit,travelHistory} from './history.js';
import {activeColumn,activePattern,displayed,setDisplayed} from './dock.js';
import {paintTransport,setTempo} from './transport.js';
import {syncDirty} from './projects.js';
import {arpOf} from '../core/arp.js';
import {setArp} from './arp.js';
import {newBeat,nothingYet,nowSong,phoneMenu,redraw,turnWords,turnedPage} from './phone.js';
import {safe} from './browser.js';
import {recordVoice,voiceLine} from './voice.js';
import {drawLine,drawRecordings,recordingLine,recordings,voiceSheet} from './phone-voice.js';
import {drawTap,installTap,leaveTap,tapSheet} from './tap-in.js';

// Two fingers that land within BOTH ms belong together and set nothing. Later ones are two thumbs that take turns.
// A finger that stays for HOLD ms opens more. One that moves SLIP pixels is a swipe.
export const LOUD=.85;
const HOLD=380,BOTH=70,LATE=30,PATIENCE=150,SLIP=9,NOTE=.82,ROWS=8,ROW=34,PADS=8,LEVELS=['Once','Twice','3 times','4 times'],LONG=[1,2,4,8,16];
// The part and bar on Drums and Melody, while Song or the player shows what plays. And a bar that shall come next.
let work=null,next=null;
let page='drums',bar=0,voice=null,chosen=-1,rows=[],lanes=[],blocks=[],press=null,sheet='',scale=null,chords=new Map(),kinds=new Map(),padsSeen=new Map(),lit=-1;
export const songPage=()=>page==='song';
// `first` is a finger that rests while a second one is down, `both` are fingers that belong together, and `kept` one that has opened a window and is still there.
let first=null,both=null,kept=null,acted=-Infinity;
const TWICE=500;let lastAct='';
export const pressing=()=>press!==null||first!==null;
export const barOnScreen=()=>bar;
export function showBar(i){if(bar!==i){bar=i;redraw();}}
const pattern=()=>patternById(displayed)??Project.patterns[0];
// One view holds a bar. A long one is cut into equal views and short ones share a view, so that a box always has room for a thumb.
const LEAST=8,MOST=20;
function wholeSize(n){
 if(n<LEAST)return n*Math.ceil(LEAST/n);
 let cut=1;while(n/cut>MOST||n%cut)cut++;return n/cut;
}
// Looking closer: half as many boxes, twice as wide. Five boxes stay whole, and so does a bar of seven or eleven.
let close=false;
const FEWEST=3,halfSize=n=>{const size=wholeSize(n);let cut=2;while(cut<=size/FEWEST&&size%cut)cut++;return cut<=size/FEWEST?size/cut:size;};
export const viewSize=(n=barSize())=>close?halfSize(n):wholeSize(n);
export const canLook=()=>halfSize(barSize())<wholeSize(barSize()),lookingClose=()=>close;
// `x` is the place that stays in sight, in steps.
export function lookCloser(want,x=bar*viewSize()){
 if(want===close||want&&!canLook())return;
 if(sheet)closeSheet();close=want;const p=pattern(),there=clamp(Math.floor(x/viewSize()),0,bars(p)-1);
 bar=there;redraw();if(want)told('closer');
}
export function viewName(i,n=barSize()){const size=viewSize(n),at=i*size;return Math.floor(at/n)+1+(size<n?'abcdefghijklmnopqrstuvwxyz'[at%n/size]??'':'');}
const bars=p=>Math.max(1,Math.ceil(p.length/viewSize()));
const count=(p,at=bar)=>Math.min(viewSize(),p.length-at*viewSize());

/* Places on the screen, which may stand turned */
const along=(node,e)=>{const r=node.getBoundingClientRect();return turnedPage()?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width;};
const below=(node,e)=>{const r=node.getBoundingClientRect();return turnedPage()?(r.right-e.clientX)/r.width:(e.clientY-r.top)/r.height;};
const moved=e=>{const x=e.clientX-press.x,y=e.clientY-press.y;return turnedPage()?[y,-x]:[x,y];};

/* What belongs where. Decided once for each sound of the open song, and saved nowhere. */
function percussive(c){
 if(kinds.has(c.id))return kinds.get(c.id);
 const def=instrumentFor(c);let drum=true;
 if(def&&def.id!=='drumPads'){
  const {pitched,targets}=capabilities(c);drum=!pitched;
  if(targets)drum=c.targets.every(id=>{const q=byId(id);return !q||percussive(q);});
  if(def.id==='sampler'){
   const keys=new Set();for(const p of Project.patterns)for(const e of channelEvents(p,c.id))keys.add(Math.round(e.key??limits.STEP_KEY+(e.pitch??0)));
   drum=keys.size<2&&(c.end??0)-(c.start??0)<1.2;
  }
 }
 kinds.set(c.id,drum);return drum;
}
export const drumRows=()=>Project.channels.filter(c=>instrumentFor(c)&&percussive(c)).flatMap(c=>{
 if(instrumentFor(c).id!=='drumPads')return [{id:String(c.id),c,key:null,name:c.name}];
 // A pad that has played once keeps its row, also when somebody takes out its last hit.
 const used=padsSeen.get(c.id)??new Set();padsSeen.set(c.id,used);for(const p of Project.patterns)for(const n of p.notes[c.id])used.add(n.key);
 const pads=c.kit.pads.filter(pad=>pad.layers.length),shown=pads.filter(pad=>used.has(pad.key));
 return (shown.length?shown:pads.slice(0,PADS)).map(pad=>({id:c.id+'/'+pad.key,c,key:pad.key,name:pad.name||'Pad '+(pad.key-47)}));
});
const voices=()=>Project.channels.filter(c=>instrumentFor(c)&&!percussive(c));
const letter=i=>(i>25?String.fromCharCode(64+Math.floor(i/26)):'')+String.fromCharCode(65+i%26);
// The name from the computer stays. Only "Pattern 1" is nothing that somebody chose.
export const partName=p=>/^(Pattern \d+|Part [A-Z]+)( copy)*$/.test(p.name)?'Part '+letter(Project.patterns.indexOf(p)):p.name;

/* Changing the song */
export const edit=change=>engine.change(()=>{engine.invalidateScore();change();});
function done(label){
 commitEdit(label);redraw();
 // What was changed in a bar that does not play is heard next. See toBar.
 const n=musicBar(),at=Math.floor(bar*viewSize()/n);
 if(page!=='song'&&sheet!=='mix'&&sheet!=='kit'&&!sheet.startsWith('sound')&&engine.playing&&pattern().length>n&&Math.floor(activeColumn/n)!==at)next=at;
}
// Shortly before the bar line the clock goes to the same moment before the changed bar. So nothing is cut and no beat is missing.
const SOON=.4;
// For that moment the clock stands at the end of another bar. The light does not follow it there.
let hop=null,shone=-1;
// A bar as one hears it, however much of it stands on the screen. Very short ones go together.
const musicBar=()=>Math.max(barSize(),wholeSize(barSize()));
function toBar(){
 if(next===null)return;
 const p=pattern(),n=musicBar(),all=Math.ceil(p.length/n);if(!engine.playing||Project.mode!=='pat'||Project.pattern!==displayed||next>=all){next=null;return;}
 const at=engine.at(engine.ctx.currentTime)%p.length,here=Math.floor(at/n),rest=Math.min((here+1)*n,p.length)-at;
 if(here===next){next=null;return;}
 if((here+1)%all===next||rest>SOON||rest<.05)return;
 const to=next;next=null;hop={step:(to*n-1+p.length)%p.length,until:performance.now()+400};engine.change(()=>{},false,true,at=>{const left=Math.min((here+1)*n,p.length)-at%p.length;return left>0&&left<1?(to*n-left+p.length)%p.length:at%p.length;});
}
const hear=(c,key=limits.STEP_KEY,velocity=LOUD)=>{if(!engine.playing&&engine.ctx)engine.hit(c,velocity,key-limits.STEP_KEY);};
// The part repeats on Drums and Melody, the song plays on Song. The beat goes on without a gap.
let wasLoop=null;
export function playWhat(song=page==='song'){
 const want=song&&Project.playlist.clips.some(c=>c.type==='pattern')?'song':'pat';
 if(Project.mode===want&&(want==='song'||Project.pattern===displayed&&Project.loop))return;
 const id=displayed,{clips}=Project.playlist;
 engine.change(()=>{
  if(want==='pat'){if(Project.mode==='song')wasLoop=Project.loop;Project.loop=true;Project.pattern=id;}
  else if(wasLoop!==null){Project.loop=wasLoop;wasLoop=null;}
  Project.mode=want;
 },false,true,at=>{
  if(!engine.playing)return 0;
  if(want==='song'){const clip=clips.filter(c=>c.patternId===id).sort((a,b)=>a.start-b.start)[0];return clip?clip.start-(engine.frames.origin||0)+at%Math.min(clip.length,patternById(id).length):0;}
  // The same moment for the step and for what is left of it.
  const frame=engine.frame(at);
  return ((frame&&!frame.empty?frame.i:Math.floor(at))%pattern().length)+at%1;
 });
 syncDirty();paintTransport();
}
export function keepWork(){work={part:displayed,at:bar*viewSize()};}
export function backToWork(){if(work&&patternById(work.part)){if(displayed!==work.part)setDisplayed(work.part);bar=Math.min(Math.floor(work.at/viewSize()),bars(pattern())-1);}}
export function openPart(id){
 next=null;
 if(displayed!==id){setDisplayed(id);bar=0;findNotes();}
 keepWork();
 if(Project.mode==='pat')engine.change(()=>{Project.pattern=id;},false,true,at=>engine.playing?at%patternById(id).length:0);
 syncDirty();redraw();
}
// Which bars of the part have something on this page.
function fullBars(p){
 const c=page==='melody'?voiceOf():null,list=page==='melody'?c?tones(p,c):[]:Project.channels.filter(percussive).flatMap(q=>tones(p,q));
 return new Set(list.map(t=>Math.floor(t.start/viewSize())));
}
// A sound that begins later shows where it begins, not an empty bar.
function findNotes(){if(page==='song')return;const full=fullBars(pattern());if(full.size&&!full.has(bar))bar=Math.min(...full);}
export function go(to){
 closeSheet();const was=page;next=null;if(was!=='song'&&to==='song')keepWork();page=to;chosen=-1;if(was==='song'&&to!=='song')backToWork();bar=Math.min(bar,bars(pattern())-1);findNotes();
 for(const b of document.querySelectorAll('.ideaTab'))b.setAttribute('aria-pressed',String(b.dataset.page===page));
 for(const key of ['drums','melody','song'])$('idea-'+key).hidden=key!==page;
 playWhat();redraw();told(to);
}
export function newSong(){
 closeSheet();kinds=new Map();padsSeen=new Map();chords=new Map();rows=[];lanes=[];blocks=[];bar=0;voice=null;chosen=-1;wasLoop=null;work=null;next=null;scale=guessScale(Project);
 // The same song may open again. Its rows are new all the same.
 for(const id of ['idea-drums','idea-melody','ideaLine'])$(id).dataset.key='';
}

/* Drums */
const notesIn=(p,row,i)=>p.notes[row.c.id].filter(n=>n.start>=i&&n.start<i+1&&(row.key===null||n.key===row.key));
const stepOf=(p,row,i)=>row.key===null?p.tracks[row.c.id][i]:null;
// How often a sound plays in a box, and how loud it is there.
export function inBox(p,row,i){
 const step=stepOf(p,row,i),notes=notesIn(p,row,i),times=notes.length+(step?.on?1:0);
 return {times,velocity:times?Math.max(step?.on?step.velocity:0,...notes.map(n=>n.velocity)):0};
}
const usualKey=c=>{const notes=Project.patterns.flatMap(p=>p.notes[c.id]);return notes.length?notes[0].key:limits.STEP_KEY;};
export function setBox(p,row,i,on,velocity=LOUD){
 const {c}=row,step=stepOf(p,row,i);
 if(!on){if(step)step.on=false;const gone=new Set(notesIn(p,row,i));if(gone.size)p.notes[c.id]=p.notes[c.id].filter(n=>!gone.has(n));return;}
 if(inBox(p,row,i).times)return;
 if(row.key!==null||channelState(p,c.id)==='notes')p.notes[c.id].push(pianoNote(row.key??usualKey(c),i,1,velocity));else step.on=true;
}
// More than once in a box: a step knows no such thing, short notes do. The computer shows them as notes.
function setTimes(p,row,i,times,velocity){
 const key=notesIn(p,row,i)[0]?.key??(row.key??limits.STEP_KEY);setBox(p,row,i,false);
 if(times===1){setBox(p,row,i,true,velocity);const step=stepOf(p,row,i);if(step?.on)step.velocity=velocity;return;}
 for(let k=0;k<times;k++)p.notes[row.c.id].push(pianoNote(key,i+k/times,1/times,k?Math.max(.05,velocity*.8):velocity));
}
function buildDrums(list){
 const box=$('idea-drums').firstChild,n=viewSize();
 rows=list.map((row,k)=>{
  const node=el('div','padRow'),name=btn('',row.name+', change the sound',()=>{hear(row.c,row.key??limits.STEP_KEY);openSheet('sound:'+row.c.id);},'padName'),lane=el('div','padLane'),shown=Object.hasOwn(paths,row.c.type)?row.c.type:'sampler';
  name.append(btn('','',null,'',shown).firstChild,el('span','',row.name));lane.dataset.row=k;lane.setAttribute('role','group');lane.setAttribute('aria-label',row.name);
  const cells=range(n).map(j=>{const cell=el('i',Math.floor(j/beatSize())%2?'odd':'');lane.append(cell);return cell;});
  node.append(name,lane);tint(node,row.c.color);return {...row,node,lane,cells,drawn:[]};
 });
 box.replaceChildren(...rows.map(r=>r.node));lit=-1;
}
const rowsKey=list=>list.map(r=>[r.id,r.name,r.c.color,r.c.type].join()).join('|')+'/'+viewSize()+'/'+barSize()+'/'+beatSize();
function drawDrums(p){
 const list=drumRows(),key=rowsKey(list),box=$('idea-drums');
 if(box.dataset.key!==key){box.dataset.key=key;buildDrums(list);}
 const room=box.clientHeight,least=sizes.phoneTouch+4,fit=Math.max(1,Math.floor(room/least)),pitch=rows.length<=fit?Math.min(room/Math.max(1,rows.length),64):room/(Math.max(1,Math.floor(room/least-.4))+.5);
 box.firstChild.style.setProperty('--row-height',(pitch-4).toFixed(2)+'px');
 const solo=Project.channels.some(c=>c.solo),first=bar*viewSize(),shown=count(p);
 for(const row of rows){
  row.c=byId(row.c.id)??row.c;row.node.classList.toggle('silent',row.c.mute||solo&&!row.c.solo);
  row.cells.forEach((cell,j)=>{
   const {times,velocity}=j<shown?inBox(p,row,first+j):{times:0,velocity:-1},mark=times+'/'+velocity;if(row.drawn[j]===mark)return;
   row.drawn[j]=mark;cell.classList.toggle('on',times>0);cell.classList.toggle('none',j>=shown);cell.style.setProperty('--level',times?clamp(velocity,.12,1):0);
   if(times>1)cell.dataset.times='×'+times;else delete cell.dataset.times;
  });
 }
}

// One or two boxes change, and Undo takes it back. Once more is another idea for the same beat, not one on top of it.
let idea=null;
export function surpriseMe(){
 const p=pattern(),list=rows,n=count(p),first=bar*viewSize(),again=idea&&idea.entry===Project.history.past.at(-1)&&idea.part===p.id&&idea.bar===bar,was=again?idea.was:structuredClone({tracks:p.tracks,notes:p.notes});
 let picks=[];
 edit(()=>{
  if(again)for(const id of new Set(list.map(r=>r.c.id))){p.tracks[id]=structuredClone(was.tracks[id]);p.notes[id]=structuredClone(was.notes[id]);}
  const say=()=>surprise(list.map(row=>({part:partOf(row.key===null?row.c.type:'',row.name),boxes:Array.from({length:n},(_,j)=>inBox(p,row,first+j).times>0)})),beatSize());
  const sign=l=>l.map(q=>q.row+'/'+q.box).sort().join();for(let k=0;k<5&&(!picks.length||again&&sign(picks)===idea.sign);k++)picks=say();
  for(const {row,box,on,velocity} of picks)setBox(p,list[row],first+box,on,velocity);
  // A step that was silent keeps the loudness it had. Here the new one counts.
  for(const {row,box,on,velocity} of picks)if(on){const step=stepOf(p,list[row],first+box);if(step?.on)step.velocity=velocity;}
  idea={was,part:p.id,bar,sign:sign(picks)};
 });
 if(!picks.length){idea=null;toast('Put in a few boxes first.');redraw();return;}
 done('Surprise');idea.entry=Project.history.past.at(-1);
 for(const {row,box} of picks){const cell=list[row].cells[box];cell.classList.remove('fresh');void cell.offsetWidth;cell.classList.add('fresh');}
 if(!engine.playing)picks.filter(q=>q.on).slice(0,1).forEach(q=>hear(list[q.row].c,list[q.row].key??limits.STEP_KEY,q.velocity));
}

/* Melody */
const voiceOf=()=>{const list=voices(),c=list.find(c=>c.id===voice)??list.find(c=>channelState(pattern(),c.id)!=='empty')??list.find(c=>Project.patterns.some(p=>channelState(p,c.id)!=='empty'))??list[0];voice=c?.id??null;return c;};
// Notes and steps in one list. A step stands for itself and is taken out as one.
const tones=(p,c)=>channelEvents(p,c.id).map(e=>e.step?{step:e.step,key:Math.round(e.key),start:e.start,length:1,velocity:e.velocity}:{note:e,key:e.key,start:e.start,length:e.length,velocity:e.velocity});
function playsChords(c){
 if(!chords.has(c.id)){
  const at=new Map();for(const p of Project.patterns)for(const n of p.notes[c.id]){const k=p.id+'/'+n.start;at.set(k,(at.get(k)??0)+1);}
  chords.set(c.id,at.size?[...at.values()].filter(n=>n>2).length>at.size/2:/chord|pad|keys/i.test(c.name));
 }
 return chords.get(c.id);
}
const pentatonic=()=>scales[scale.mode==='Major'?'Major pentatonic':'Minor pentatonic'];
// Only notes that go together, and a row more for every other one that the song has already.
function keysOf(c){
 const used=Project.patterns.flatMap(p=>tones(p,c).map(t=>t.key)),fits=new Set(pentatonic().map(d=>(d+scale.root)%12)),keys=new Set(used);
 for(let k=24;k<=96;k++)if(fits.has(k%12))keys.add(k);
 return [...keys].filter(k=>k>=0&&k<=limits.MIDI_MAX).sort((a,b)=>b-a);
}
function middle(p,c){
 const own=tones(p,c).map(t=>t.key),all=own.length?own:Project.patterns.flatMap(q=>tones(q,c).map(t=>t.key)).sort((a,b)=>a-b);
 return all.length?(Math.min(...all)+Math.max(...all))/2:/bass|808|sub/i.test(c.name)||c.type==='bass'?41:65;
}
function drawMelody(p){
 const c=voiceOf(),box=$('idea-melody'),list=box.firstChild;if(!c){list.replaceChildren(el('p','ideaLine','This song has no sound for a melody yet.'));lanes=[];box.dataset.key='';return;}
 const keys=keysOf(c),key=[c.id,c.color,keys.join(),viewSize(),barSize(),beatSize(),displayed].join('/'),shown=clamp(Math.floor(box.clientHeight/(close?ROW*1.3:ROW)),3,ROWS),tall=box.clientHeight/shown;
 list.style.setProperty('--row-height',tall.toFixed(2)+'px');tint(list,c.color);
 if(box.dataset.key!==key){
  const was=lanes[0]?.node.offsetHeight||tall,keep=box.dataset.key?.split('/')[0]===String(c.id)&&lanes.length?lanes[Math.round(box.scrollTop/was)]?.key:null;box.dataset.key=key;
  lanes=keys.map((k,i)=>{
   const node=el('div','toneRow'),name=btn(noteName(k),'Play '+noteName(k),()=>engine.ctx&&engine.hit(byId(c.id),NOTE,k-limits.STEP_KEY),'toneKey'),lane=el('div','toneLane');
   name.classList.toggle('root',(k-scale.root)%12===0);lane.dataset.lane=i;lane.style.setProperty('--boxes',viewSize());lane.style.setProperty('--beats',viewSize()/beatSize()/2);node.append(name,lane);return {key:k,node,lane,drawn:''};
  });
  const head=el('i');head.id='ideaHead';head.hidden=true;list.replaceChildren(...lanes.map(l=>l.node),head);
  const at=keep===null||keep===undefined?-1:keys.findIndex(k=>k<=keep),mid=keys.findIndex(k=>k<=middle(p,c));box.scrollTop=(at>=0?at:Math.max(0,mid-Math.floor(shown/2)))*tall;
 }
 const n=viewSize(),first=bar*n,all=tones(p,c).filter(t=>t.start<first+n&&t.start+t.length>first);
 for(const lane of lanes){
  const own=all.filter(t=>t.key===lane.key),mark=first+'/'+own.map(t=>[t.start,t.length,t.velocity].join()).join('|');if(lane.drawn===mark)continue;
  lane.drawn=mark;lane.lane.replaceChildren(...own.map(t=>{
   const from=Math.max(t.start,first)-first,to=Math.min(t.start+t.length,first+n)-first,node=el('i','tone'+(t.start<first?' before':''));
   node.style.left=from/n*100+'%';node.style.width=(to-from)/n*100+'%';node.style.setProperty('--level',clamp(t.velocity,.3,1));return node;
  }));
 }
}
const toneAt=(p,c,key,x)=>tones(p,c).filter(t=>t.key===key&&t.start<=x&&x<Math.max(t.start+t.length,Math.floor(t.start)+1)).at(-1);
// With Chord on, one tap makes three notes and takes out all that begin together.
const together=(p,c,t)=>chords.get(c.id)?tones(p,c).filter(q=>Math.abs(q.start-t.start)<1e-6):[t];
function takeOut(p,c,list){
 for(const t of list)if(t.step)t.step.on=false;
 const gone=new Set(list.map(t=>t.note).filter(Boolean));p.notes[c.id]=p.notes[c.id].filter(n=>!gone.has(n));
}
function putNote(p,c,lane,start,length=1){
 const i=lanes.indexOf(lane),scaleRows=lanes.filter(l=>pentatonic().some(d=>(d+scale.root)%12===l.key%12)),at=scaleRows.indexOf(lane);
 const keys=chords.get(c.id)&&at>=0?[at,at-2,at-4].map(k=>scaleRows[k]?.key).filter(k=>k!==undefined):[lanes[i].key];
 const made=keys.filter(k=>!toneAt(p,c,k,start)).map(k=>pianoNote(k,start,Math.min(length,p.length-start),NOTE));p.notes[c.id].push(...made);return made;
}
function setLength(p,c,list,length){
 return list.map(t=>{
  let {note}=t;if(!note){t.step.on=false;note=pianoNote(t.key,t.start,1,t.velocity);p.notes[c.id].push(note);}
  // Not over the next one of the same height.
  const next=Math.min(p.length,...p.notes[c.id].filter(n=>n.key===note.key&&n.start>note.start+1e-6).map(n=>n.start));
  note.length=clamp(length,.0625,next-note.start);return {note,key:note.key,start:note.start,length:note.length,velocity:note.velocity};
 });
}

/* One finger on the boxes, the same on Drums and Melody */
function spot(e,lane=press?.lane){
 const p=pattern(),x=clamp(along(lane,e),0,.99999)*viewSize()+bar*viewSize();return {p,x:Math.min(x,p.length-.00001),i:Math.min(Math.floor(x),p.length-1)};
}
function down(e){
 if(e.button!==0)return;
 // The first finger of all: whatever is left of older ones is over.
 if(e.isPrimary)first=both=kept=null;
 // A second finger. What a swipe or a long hold of the first one has set is taken back. If the first one only rests, it
 // may be a thumb that takes turns with this one, or the start of a spread. That shows when one of them moves or leaves.
 if(both){both.add(e.pointerId);return;}
 if(press?.way||kept?.id!==undefined&&kept.id!==e.pointerId){both=new Set([(press??kept).id,e.pointerId]);takeBack();return;}
 const other=press;if(other){clearTimeout(other.timer);if(first||e.timeStamp-other.since<BOTH){both=new Set([other.id,e.pointerId,...(first?[first.id]:[])]);letGo();first?.lane.classList.remove('held');first=null;return;}first=other;press=null;}
 if(performance.now()-acted<TWICE)return;
 const lane=e.target.closest?.('.padLane,.toneLane');if(!lane){if(first)press={id:e.pointerId,since:e.timeStamp,x:e.clientX,y:e.clientY,lane:e.currentTarget,way:'',empty:true};return;}
 closeSheet();
 press={id:e.pointerId,since:e.timeStamp,x:e.clientX,y:e.clientY,lane,way:'',drum:lane.dataset.row!==undefined};
 const {i,x}=spot(e);Object.assign(press,{from:i,at:i,exact:x});if(!first)rests(press);
 lane.classList.add('held');
}
// A phone that was busy hears of a finger that has left only after this clock. So one more frame goes by, and longer
// when the clock itself came late. Otherwise a quick tap would open the window of a hold.
function rests(mine){
 const due=performance.now()+HOLD,open=()=>{if(press===mine&&!mine.way)stays();};
 mine.timer=setTimeout(()=>{if(performance.now()>due+LATE)mine.timer=setTimeout(open,PATIENCE);else requestAnimationFrame(open);},HOLD);
}
function letGo(back=false){
 if(!press)return null;
 const was=press;clearTimeout(was.timer);was.lane.classList.remove('held');press=null;
 if(back&&was.changed)done(was.drum?'Fill boxes':'Change note');return was;
}
// Everything back to how it was before this finger came.
function takeBack(){
 const {before,c}=press??kept,p=pattern();letGo();if(kept){closeSheet();kept=null;if(before)travelHistory(false);redraw();return;}
 if(before)edit(()=>{p.tracks[c.id]=before.steps;p.notes[c.id]=before.notes;});redraw();
}
const copyRow=(p,c)=>structuredClone({steps:p.tracks[c.id],notes:p.notes[c.id]});
function stays(){
 const {id,x,y,since}=press,{drum,lane,from,exact}=letGo(),p=pattern();kept={id,x,y,since,drum,lane,from,exact,before:false};navigator.vibrate?.(12);
 if(drum){
  const row=rows[Number(lane.dataset.row)];
  if(!inBox(p,row,from).times){edit(()=>setBox(p,row,from,true));hear(row.c,row.key??limits.STEP_KEY);done('Add hit');kept.before=true;}
  openSheet('hit:'+lane.dataset.row+':'+from);
 }else{
  const c=voiceOf(),line=lanes[Number(lane.dataset.lane)];let t=toneAt(p,c,line.key,exact);
  if(!t){edit(()=>putNote(p,c,line,from));hear(c,line.key,NOTE);done('Add note');kept.before=true;t=toneAt(p,c,line.key,from);}
  if(t)openSheet('note:'+line.key+':'+t.start);
 }
}
function slide(e){
 if(kept?.id===e.pointerId&&kept.other!==undefined&&Math.hypot(e.clientX-kept.x,e.clientY-kept.y)>SLIP){both=new Set([kept.id,kept.other]);takeBack();return;}
 if(first&&(e.pointerId===first.id||e.pointerId===press?.id)){
  // Two fingers that are down and move are no taps.
  const q=e.pointerId===first.id?first:press;if(Math.hypot(e.clientX-q.x,e.clientY-q.y)<SLIP)return;
  both=new Set([first.id,press?.id]);first.lane.classList.remove('held');first=null;letGo();return;
 }
 if(!press||e.pointerId!==press.id||press.empty)return;
 const [x,y]=moved(e);
 if(!press.way){
  if(Math.hypot(x,y)<SLIP)return;
  // Up and down belongs to the list.
  if(Math.abs(y)>=Math.abs(x)){letGo();return;}
  press.way='x';clearTimeout(press.timer);press.at=null;
  const p=pattern();press.c=press.drum?rows[Number(press.lane.dataset.row)].c:voiceOf();press.before=copyRow(p,press.c);
  if(press.drum){press.row=rows[Number(press.lane.dataset.row)];press.on=!inBox(p,press.row,press.from).times;}
  else{
   const c=voiceOf(),line=lanes[Number(press.lane.dataset.lane)],t=toneAt(p,c,line.key,press.exact);press.c=c;
   if(t)press.list=together(p,c,t);else{edit(()=>{press.list=putNote(p,c,line,press.from).map(note=>({note,key:note.key,start:note.start,length:1}));});hear(c,line.key,NOTE);}
  }
 }
 const {p,i}=spot(e);if(i===press.at)return;
 if(press.drum){
  // Also the boxes that a quick finger jumps over.
  const last=press.at??press.from,[a,b]=[Math.min(last,i),Math.max(last,i)];
  edit(()=>{for(let k=a;k<=b;k++)setBox(p,press.row,k,press.on);});
 }else if(press.list.length)edit(()=>{press.list=setLength(p,press.c,press.list,Math.max(1,i-Math.floor(press.list[0].start)+1));});
 press.at=i;press.changed=true;redraw();
}
function up(e){
 if(kept?.id===e.pointerId){
  const was=kept;kept=null;
  // It was a quick tap, and the phone only heard of its end after the clock. The time it really was down counts.
  if(!both&&e.timeStamp-was.since<HOLD&&/^(hit|note)/.test(sheet)){closeSheet();if(!was.before)tapped(was);return;}
 }
 if(both){both.delete(e.pointerId);if(!both.size)both=null;return;}
 // The thumb that came first has left, or the other one. What stays down goes on alone, without the window of a hold.
 if(first?.id===e.pointerId){const mine=first,other=press;first=null;press=mine;up(e);press=other;return;}
 if(!press||e.pointerId!==press.id)return;
 const {way,drum,lane,from,exact,changed,empty}=letGo();press=first;first=null;if(empty)return;
 if(way){if(changed){done(drum?'Fill boxes':'Change note');told(drum?'box':'note');if(!drum)told('longer');}return;}
 tapped({drum,lane,from,exact});
}
function tapped({drum,lane,from,exact}){
 const p=pattern();
 if(drum){
  const row=rows[Number(lane.dataset.row)],on=!inBox(p,row,from).times;edit(()=>setBox(p,row,from,on));
  if(on)hear(row.c,row.key??limits.STEP_KEY);done(on?'Add hit':'Take out hit');if(on)told('box');
 }else{
  const c=voiceOf(),line=lanes[Number(lane.dataset.lane)],t=toneAt(p,c,line.key,exact);
  if(t){edit(()=>takeOut(p,c,together(p,c,t)));done('Take out note');}
  else{edit(()=>putNote(p,c,line,from));hear(c,line.key,NOTE);done('Add note');told('note');}
 }
}
// Two fingers that go apart look closer, and together again they show the whole bar. The boxes under them are made anew then,
// so each finger is listened to where it landed.
const APART=1.3,FAR=24;let spread=null;
function pinch(e){
 const list=[...e.touches].slice(0,2);if(!spread||list.length<2)return;if(e.cancelable)e.preventDefault();
 const far=Math.hypot(list[0].clientX-list[1].clientX,list[0].clientY-list[1].clientY),want=!close;if(Math.abs(far-spread.far)<FAR)return;
 if(want?far<spread.far*APART:far>spread.far/APART){if(want?far<spread.far:far>spread.far)spread.far=far;return;}
 spread.far=far;if(sheet)closeSheet();
 // What is between the two fingers stays in sight.
 lookCloser(want,spread.x);
}
function spreads(box,e){
 if(tour>=0&&steps[tour]?.[0]!=='closer')return;
 if(e.touches.length!==2||sheet&&!kept){if(e.touches.length>2)spread=null;return;}
 const [a,b]=e.touches,lane=box.querySelector('.padLane,.toneLane');if(!lane)return;
 spread={far:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),x:(bar+clamp((along(lane,a)+along(lane,b))/2,0,.99999))*viewSize()};
 for(const {target} of [a,b]){target.addEventListener('touchmove',pinch,{passive:false});const gone=()=>{spread=null;target.removeEventListener('touchmove',pinch);for(const type of ['touchend','touchcancel'])target.removeEventListener(type,gone);};for(const type of ['touchend','touchcancel'])target.addEventListener(type,gone);}
}
function installFingers(box){
 box.addEventListener('touchstart',e=>spreads(box,e),{passive:true});
 box.addEventListener('pointerdown',down);box.addEventListener('pointermove',slide);box.addEventListener('pointerup',up);
 // The browser takes the finger to scroll. What a swipe has done by then stays.
 box.addEventListener('pointercancel',e=>{
  if(kept?.id===e.pointerId)kept=null;
  if(both){both.delete(e.pointerId);if(!both.size)both=null;return;}
  if(first){const id=first.id===e.pointerId?press?.id:first.id;first.lane.classList.remove('held');first=null;letGo();both=new Set([id]);return;}
  if(press?.id===e.pointerId)letGo(true);
 });
 box.addEventListener('touchmove',e=>{if(press?.way&&e.cancelable)e.preventDefault();},{passive:false});
 box.addEventListener('contextmenu',e=>e.preventDefault());
}

/* Song */
const NEAR=1e-6,endOf=c=>c.start+clipSpan(c);
// The song from left to right, cut wherever no pattern goes across. Silence between them is a piece as well.
function stretches(){
 const list=Project.playlist.clips.filter(c=>c.type==='pattern').sort((a,b)=>a.start-b.start||a.track-b.track),out=[];let end=0;
 for(const c of list){
  if(out.length&&c.start<end-NEAR){const last=out.at(-1);last.list.push(c);end=last.to=Math.max(end,endOf(c));continue;}
  if(c.start>end+NEAR)out.push({from:end,to:c.start,list:[]});
  out.push({from:c.start,to:endOf(c),list:[c]});end=endOf(c);
 }
 return out;
}
const within=b=>Project.playlist.clips.filter(c=>c.start>=b.from-NEAR&&endOf(c)<=b.to+NEAR);
// A recording or an automation clip that goes over this place, or two halves of one sound on both sides of it.
function runsOver(x){
 const {clips}=Project.playlist,left=c=>c.start<x-NEAR;
 return clips.some(c=>c.type!=='pattern'&&left(c)&&endOf(c)>x+NEAR||c.follow&&clips.some(q=>q.id===c.follow&&left(q)!==left(c)));
}
function arrange(label,places,change){
 if(places.some(runsOver)){toast('A recording runs across here. Use a computer.');return false;}
 nowSong();engine.change(()=>{engine.invalidateScore();change();},false,true);done(label);return true;
}
const push=(from,by,but=new Set())=>{for(const c of Project.playlist.clips)if(!but.has(c)&&c.start>=from-NEAR)c.start+=by;};
function again(k){
 const b=blocks[k],long=b.to-b.from;
 if(arrange('Repeat part',[b.from,b.to],()=>{const copy=copyRun(within(b)).map(c=>({...c,start:c.start+long}));push(b.to,long);Project.playlist.clips.push(...copy);}))chosen=k+1;
}
function swap(k,by){
 const [a,b]=by<0?[blocks[k-1],blocks[k]]:[blocks[k],blocks[k+1]];if(!a||!b)return;
 if(arrange('Move part',[a.from,a.to,b.to],()=>{const one=within(a),two=within(b);for(const c of one)c.start+=b.to-b.from;for(const c of two)c.start-=a.to-a.from;}))chosen=k+by;
}
function remove(k){
 const b=blocks[k];if(blocks.length<2){toast('A song needs one part.');return;}
 if(arrange('Remove part',[b.from,b.to],()=>{const gone=new Set(within(b));Project.playlist.clips=Project.playlist.clips.filter(c=>!gone.has(c));push(b.to,b.from-b.to);}))chosen=-1;
}
const songEnd=()=>stretches().at(-1)?.to??0;
const trackOf=id=>Project.playlist.clips.filter(c=>c.type==='pattern'&&c.patternId===id).sort((a,b)=>b.start-a.start)[0]?.track??0;
const append=p=>{nowSong();Project.playlist.clips.push(patternClip(p,trackOf(p.id),songEnd()));};
function addPart(p){
 if(runsOver(songEnd())){toast('A recording runs on here. Use a computer.');return;}
 engine.change(()=>{engine.invalidateScore();append(p);},false,true);chosen=-1;done('Add part');showEnd();told('added');
}
const copyOf=p=>{const copy=structuredClone(p);copy.id=newId();for(const list of Object.values(copy.notes))for(const n of list)n.id=newId();return copy;};
const partColors=['tangerine','sky','lime','orchid','lemon','aqua','coral','grape'];
function named(p){const used=new Set(Project.patterns.map(q=>q.name));let n=Project.patterns.length+1;while(used.has('Pattern '+n))n++;p.name='Pattern '+n;p.color=channelColors[partColors[Project.patterns.length%partColors.length]];return p;}
// A new part also comes to the end of the song, together with the one it was made from.
function newPart(from){
 const p=named(from?copyOf(from):makePattern('',Project.channels,pattern().length)),old=pattern();
 engine.change(()=>{engine.invalidateScore();Project.patterns.push(p);if(!Project.playlist.clips.some(c=>c.type==='pattern'))append(old);if(!runsOver(songEnd()))append(p);},false,true);
 commitEdit('New part');openPart(p.id);toast('This is '+partName(p)+', at the end of your song.');told('added');
}
// The same part stands elsewhere too. This makes one of its own out of it.
function onlyHere(k,id){
 const old=patternById(id),p=named(copyOf(old));p.length=old.length;
 engine.change(()=>{engine.invalidateScore();Project.patterns.push(p);for(const c of blocks[k].list)if(c.patternId===id)c.patternId=p.id;},false,true);
 commitEdit('Make part its own');openPart(p.id);go('drums');toast(partName(p)+' only plays here.');
}
function changePart(k,own){
 const ids=[...new Set(blocks[k].list.map(c=>c.patternId))],pick=id=>{if(own)onlyHere(k,id);else{openPart(id);go('drums');}};
 if(ids.length===1)pick(ids[0]);else openSheet('which:'+k+(own?':own':''));
}
// A picture of what plays in it: hits above, notes below.
function miniature(canvas,b){
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const g=canvas2d(canvas,w,h),long=b.to-b.from,x=w/long,drums=Project.channels.filter(percussive).map(c=>c.id),y=Math.min(16,h*.55/Math.max(1,drums.length));g.fillStyle=colors.text;
 for(const clip of b.list){
  const p=patternById(clip.patternId);if(!p)continue;
  for(let start=clip.start-clip.offset%p.length;start<endOf(clip);start+=p.length)for(const c of Project.channels){
   const row=drums.indexOf(c.id);
   for(const t of channelEvents(p,c.id)){
    const at=start+t.start;if(at<clip.start-NEAR||at>=endOf(clip))continue;
    const from=(at-b.from)*x,wide=Math.max(1.5,(row<0?Math.min(t.length||1,endOf(clip)-at):1)*x-1);
    g.fillRect(from,row<0?h-2-(clamp(t.key??60,24,96)-24)/72*h*.4:row*y+1,wide,row<0?3:Math.max(1.5,y*.7));
   }
  }
 }
 drawRecordings(g,b.from,b.to,w,h,colors.wave);
}
function showEnd(){requestAnimationFrame(()=>{const line=$('ideaLine');line.scrollLeft=line.scrollWidth;});}
function drawSong(){
 blocks=stretches();if(chosen>=blocks.length)chosen=-1;
 const line=$('ideaLine'),acts=$('ideaActs'),at=line.scrollLeft,records=!!voiceLine(),key=chosen+'/'+records+'/'+blocks.map(b=>[b.from,b.to,...b.list.map(c=>{const p=patternById(c.patternId);return [c.id,c.patternId,partName(p),p.color];})].join()).join('|');
 // The same buttons stay while nothing about them changed. A new one under a finger would lose the tap.
 if(line.dataset.key===key){blocks.forEach((b,k)=>{b.node=line.children[k];b.canvas=b.node.querySelector('canvas');miniature(b.canvas,b);});return;}
 line.dataset.key=key;
 line.replaceChildren(...blocks.map((b,k)=>{
  const ids=[...new Set(b.list.map(c=>c.patternId))].map(patternById),long=(b.to-b.from)/barSize(),node=el('button','ideaBlock'+(b.list.length?'':' rest')+(k===chosen?' chosen':''));
  node.onclick=()=>{chosen=chosen===k?-1:k;redraw();};tint(node,ids[0]?.color??colors.soft);
  const name=ids.length?ids.map(p=>partName(p).replace(/^Part (?=[A-Z]+$)/,'')).join(' + '):'Silence';node.setAttribute('aria-label',(ids.length?ids.map(partName).join(' and '):'Silence')+', '+(k+1)+' of '+blocks.length);
  const canvas=el('canvas'),run=el('span','ideaRun');run.append(el('i'));node.append(el('b','',name),el('small','',long===1?'1 bar':Number(long.toFixed(2))+' bars'),canvas,run);b.node=node;b.canvas=canvas;return node;
 }),Object.assign(btn('+ Add a part','Add a part at the end',()=>openSheet('add'),'ideaAdd'),{id:'ideaAdd'}));
 for(const b of blocks)miniature(b.canvas,b);
 line.scrollLeft=at;
 if(records){recordingLine(acts);return;}
 if(chosen<0){acts.replaceChildren(el('span','',blocks.length?'Tap a part to repeat, move or change it.':'Your song is empty. Add the first part.'));return;}
 const b=blocks[chosen],k=chosen,elsewhere=b.list.some(c=>Project.playlist.clips.some(q=>q!==c&&q.type==='pattern'&&q.patternId===c.patternId));
 // All of them always, each in its place. A second tap at once is meant for the first one, whatever has happened since.
 const act=(label,help,can,run,type)=>{const node=btn(label,help,()=>{const now=performance.now();if(lastAct===label&&now-acted<TWICE)return;lastAct=label;acted=now;run();redraw();},type);node.disabled=!can;return node;},along=acts.scrollLeft;
 acts.replaceChildren(act('Change its beat','Open this part',b.list.length>0,()=>changePart(k,false),'primary'),act('Change only this one','Make a copy that only plays here',elsewhere,()=>changePart(k,true)),act('Again','Play it twice',true,()=>again(k)),
  act('← Earlier','Move it to the left',k>0,()=>swap(k,-1)),act('Later →','Move it to the right',k<blocks.length-1,()=>swap(k,1)),act('Remove','Take it out of the song',true,()=>remove(k)));acts.scrollLeft=along;
}
// Play starts with the part that is chosen.
export const startAt=()=>page==='song'&&chosen>=0?blocks[chosen]?.from??0:null;

/* The small windows. The button that opened one closes it again. */
export function closeSheet(){
 if(!sheet)return;
 if(sheet==='tap')leaveTap();
 // A recording goes round only as long as its window is there.
 if(roundNow())engine.halt();
 sheet='';$('ideaSheet').hidden=true;$('ideaSheet').replaceChildren();$('ideaSheet').className='';$('ideaMenu').setAttribute('aria-expanded','false');later();
}
// After Undo a window would go on showing what was taken back, so it closes. Tap it in draws itself anew, and its Start over is an Undo.
export const closeOld=()=>{if(sheet!=='tap')closeSheet();};
export function choices(names,on,pick){
 const box=el('div','ideaPick');names.forEach((name,i)=>{const b=btn(name,name,()=>{pick(i);[...box.children].forEach((q,k)=>toggle(q,k===i));});toggle(b,i===on);box.append(b);});return box;
}
// A slider of our own: the browser's does not follow a finger on a turned page.
export function slider(label,get,set,end,max=1){
 const box=el('div','ideaSlide'),track=el('div','ideaTrack');track.append(el('i'));box.append(el('span','',label),track);track.tabIndex=0;track.setAttribute('role','slider');track.setAttribute('aria-label',label);
 const show=()=>{const v=clamp(get()/max,0,1);track.style.setProperty('--v',v*100+'%');track.setAttribute('aria-valuenow',Math.round(v*100));track.setAttribute('aria-valuetext',pct(get()));};
 let held=false;const put=e=>{set(clamp((along(track,e)-.04)/.92,0,1)*max);show();};
 track.onpointerdown=e=>{e.preventDefault();held=true;track.setPointerCapture(e.pointerId);put(e);};track.onpointermove=e=>{if(held)put(e);};
 track.onpointerup=track.onpointercancel=()=>{if(held){held=false;end();}};
 track.onkeydown=e=>{const by={ArrowLeft:-.05,ArrowDown:-.05,ArrowRight:.05,ArrowUp:.05}[e.key];if(!by)return;e.preventDefault();set(clamp(get()/max+by,0,1)*max);show();end();};
 show();box.refresh=show;return box;
}
export function openSheet(what){
 if(sheet===what){closeSheet();return;}
 // A message that asks nothing would only lie over the window.
 if(!$('toast').querySelector('button'))$('toast').hidden=true;
 closeSheet();if(what==='tap')lookCloser(false);sheet=what;const box=$('ideaSheet'),[kind,a,b]=what.split(':');box.hidden=false;
 if(kind==='menu'){$('ideaMenu').setAttribute('aria-expanded','true');phoneMenu(box);}
 if(kind==='sound')soundSheet(box,byId(Number(a)));
 if(kind==='hit')hitSheet(box,rows[Number(a)],Number(b));
 if(kind==='mix')mixSheet(box);
 if(kind==='kit')kitSheet(box);
 if(kind==='tap')tapSheet(box);
 if(kind==='voice')voiceSheet(box,Number(a));
 if(kind==='help')helpSheet(box);
 if(kind==='note')noteSheet(box,Number(a),Number(b));
 if(kind==='parts'){box.append(el('h2','','Which part?'));for(const p of Project.patterns)box.append(partButton(p,partName(p),()=>{closeSheet();openPart(p.id);}));}
 if(kind==='new')box.append(el('h2','','Something new'),btn('A new beat of my own','Start an empty beat with the same sounds',()=>{closeSheet();newBeat();},'primary'),...(nothingYet()?[]:[el('p','','This song stays in My songs.')]),btn('Copy '+partName(pattern())+' into this song','Start a new part with a copy',()=>{closeSheet();newPart(pattern());}),btn('An empty part in this song','Start a new part with nothing in it',()=>{closeSheet();newPart(null);}));
 if(kind==='add'){
  box.append(el('h2','','What comes next?'));for(const p of Project.patterns)box.append(partButton(p,partName(p)+(trackOfAny(p)?' again':''),()=>{closeSheet();addPart(p);}));
  box.append(btn('A new part','Start with a copy of the last one',()=>{const last=blocks.at(-1)?.list[0];closeSheet();newPart(patternById(last?.patternId)??pattern());redraw();showEnd();}));
 }
 if(kind==='which'){box.append(el('h2','','Which one?'));for(const id of new Set(blocks[Number(a)].list.map(c=>c.patternId)))box.append(partButton(patternById(id),partName(patternById(id)),()=>{closeSheet();if(b)onlyHere(Number(a),id);else{openPart(id);go('drums');}}));}
 // Every window can be closed where one sees it. The large ones have their own Done.
 const title=box.querySelector(':scope>h2');if(title&&!(kind==='voice'&&recordings().length)){const head=el('div','ideaFoot ideaHead');title.replaceWith(head);head.append(title,btn('Done','Close',closeSheet));}
}
const trackOfAny=p=>Project.playlist.clips.some(c=>c.patternId===p.id);
function partButton(p,label,action){const b=btn(label,label,action,'ideaPart on');tint(b,p.color);return b;}
const toRight=(box,i)=>box.classList.toggle('right',i-bar*viewSize()<viewSize()*.44);
function hitSheet(box,row,i){
 const p=pattern(),now=inBox(p,row,i);let {velocity}=now,times=Math.max(1,now.times);toRight(box,i);
 const loud=slider('Quiet to loud',()=>velocity,v=>{velocity=Math.max(.05,Math.round(v*100)/100);edit(()=>{const step=stepOf(p,row,i);if(step?.on)step.velocity=velocity;notesIn(p,row,i).forEach((n,k)=>{n.velocity=k?Math.max(.05,velocity*.8):velocity;});});redraw();},()=>{hear(row.c,row.key??limits.STEP_KEY,velocity);done('Change loudness');});
 box.append(el('h2','',row.name),loud,el('p','','Play it'),choices(LEVELS,times-1,k=>{times=k+1;edit(()=>setTimes(p,row,i,times,velocity));done('Play it '+LEVELS[k].toLowerCase());}),btn('Take it out','Empty this box',()=>{edit(()=>setBox(p,row,i,false));done('Take out hit');closeSheet();}));learned('box');told('hold');
}
function noteSheet(box,key,start){
 const p=pattern(),c=voiceOf(),now=()=>together(p,c,toneAt(p,c,key,start)??{start});toRight(box,start);const first=toneAt(p,c,key,start);if(!first){closeSheet();return;}
 let long=Math.max(1,Math.ceil(first.length-1e-6)),short=first.length<Math.ceil(first.length)-.4;const put=()=>{edit(()=>setLength(p,c,now(),short?Math.max(.4,long*.35):long));hear(c,key,NOTE);done('Change length');};
 const fits=LONG.filter(n=>n<=p.length-first.start);
 box.append(el('h2','',noteName(key)),el('p','','How many boxes long'),choices(fits.map(String),fits.indexOf(long),i=>{long=fits[i];put();}),choices(['Full','Short and bouncy'],short?1:0,i=>{short=i===1;put();}),
  slider('Quiet to loud',()=>toneAt(p,c,key,start)?.velocity??NOTE,v=>{edit(()=>{for(const t of now())(t.note??t.step).velocity=Math.max(.05,Math.round(v*100)/100);});redraw();},()=>{hear(c,key,toneAt(p,c,key,start)?.velocity);done('Change loudness');}),
  btn('Take it out','Take this note out',()=>{edit(()=>takeOut(p,c,now()));done('Take out note');closeSheet();}));learned('note');told('hold');
}

/* Mix: a tall fader for each sound */
function fader(c){
 const box=el('div','ideaFader'),track=el('div','ideaRise'),of=()=>byId(c.id)??c,most=limits.CHANNEL_GAIN;track.append(el('i'));tint(box,c.color);
 track.tabIndex=0;track.setAttribute('role','slider');track.setAttribute('aria-orientation','vertical');track.setAttribute('aria-label','Volume of '+c.name);
 const show=()=>{const v=clamp(of().volume/most,0,1);track.style.setProperty('--v',v);track.setAttribute('aria-valuenow',Math.round(v*100));track.setAttribute('aria-valuetext',pct(of().volume));};
 const set=v=>{engine.change(()=>{of().volume=Math.round(clamp(v,0,1)*most*200)/200;engine.sync();});show();},end=()=>done('Adjust '+c.name+' volume');
 // It goes on from where it stands, so a finger that lands somewhere else changes nothing. Sideways belongs to the list.
 let from=null;
 track.onpointerdown=e=>{from={at:below(track,e),x:e.clientX,y:e.clientY,v:of().volume/most,way:false};track.setPointerCapture(e.pointerId);};
 track.onpointermove=e=>{
  if(!from)return;if(!from.way){if(Math.hypot(e.clientX-from.x,e.clientY-from.y)<SLIP)return;from.way=true;from.at=below(track,e);}
  set(from.v+(from.at-below(track,e))/.8);
 };
 track.onpointerup=track.onpointercancel=()=>{if(from?.way)end();from=null;};
 track.onkeydown=e=>{const by={ArrowDown:-.05,ArrowLeft:-.05,ArrowUp:.05,ArrowRight:.05}[e.key];if(!by)return;e.preventDefault();set(of().volume/most+by);end();};
 const both=['mute','solo'].map(key=>{const b=btn(key==='mute'?'Mute':'Solo',(key==='mute'?'Silence ':'Hear only ')+c.name,()=>{engine.change(()=>{of()[key]=!of()[key];engine.sync();});toggle(b,of()[key]);done((key==='mute'?'Mute ':'Solo ')+c.name);});b.setAttribute('aria-label',b.textContent+' '+c.name);toggle(b,of()[key]);return b;});
 show();box.append(el('b','',c.name),track,...both);return box;
}
function kitSheet(box){
 const keep=kitDrums(Project).map(c=>[c.id,{decay:c.decay,tone:c.tone,drive:c.drive}]),is=want=>kitDrums(Project).every(c=>Object.entries(want(c)??{}).every(([k,v])=>c[k]===v));
 const names=['As it was',...kitNames],on=kitNames.findIndex(name=>is(c=>kitSound(name,c.type)))+1;
 box.append(el('h2','','Drum kit'),el('p','','Other sounds for all drums. What you tapped stays.'),choices(names,on,i=>{
  engine.change(()=>{engine.invalidateScore();if(i)useKit(Project,names[i]);else for(const [id,sound] of keep)Object.assign(byId(id)??{},sound);});
  done(i?'Use the kit '+names[i]:'Drums as they were');if(i&&engine.ctx&&!engine.playing)engine.previewKit(names[i]);
 }),btn('Done','Close',closeSheet,'primary'));
}
function mixSheet(box){
 box.classList.add('mix');const list=el('div');list.id='ideaMix';list.append(...Project.channels.filter(c=>instrumentFor(c)).map(fader));
 const head=el('div','ideaFoot');head.append(el('h2','','Mix'),btn('Done','Close',closeSheet,'primary'));box.append(head,list);
}

/* The coloured field. It moves settings that the sound has anyway, so the song needs nothing new. */
// Up may move two of them. The number is the most that sounds good.
const FIELDS={
 synth:{x:['cutoff'],y:[['q',14],['noise',.25]]},tripleOsc:{x:['cutoff'],y:[['q',14]],open:['filterOn','Off','On']},
 fmDuo:{x:['init'],y:[['modCoarse',9]]},hexa:{x:['f1Cut'],y:[['f1Res',.85]]},wave:{x:['f1Cut'],y:[['f1Res',.7],['f1Drive',.5]],open:['f1On','Off','On']},sampler:{x:['cutoff'],y:[['resonance',12]],open:['filter','off','lowpass']}
};
// Three characters for each drum: decay, tone, drive. A kick needs some drive, or a small speaker plays nothing of it.
const CHARACTERS={
 kick:{Round:[.38,.55,.42],Punch:[.2,.8,.5],Boom:[.95,.45,.5]},snare:{Crisp:[.2,.62,.12],Fat:[.36,.4,.34],Dry:[.09,.55,.08]},clap:{Room:[.24,.52,.1],Hall:[.6,.45,.12],Snap:[.09,.7,.16]},
 closed:{Tight:[.065,.65,.03],Loose:[.13,.55,.06],Tick:[.035,.85,.02]},open:{Open:[.38,.6,.04],Long:[.85,.55,.05],Chip:[.16,.75,.1]}
};
function fieldOf(c){
 const def=instrumentFor(c);if(def.kit)return {x:['tone'],y:[['drive',1]],words:true};
 if(FIELDS[def.id])return {...FIELDS[def.id],words:true};
 const free=Object.entries(def.params).filter(([k,p])=>!p.options&&!p.data&&!p.cycle&&!k.includes('.')&&Number.isFinite(p.min)&&Number.isFinite(p.max)).map(([k])=>k);
 return free.length?{x:[free[0]],y:free[1]?[[free[1],Infinity]]:[],words:false}:null;
}
const unit=(v,{min,max,scale})=>clamp(scale==='log'?Math.log(Math.max(v,min)/min)/Math.log(max/min):(v-min)/(max-min),0,1);
const value=(u,{min,max,scale,integer,step})=>{const v=scale==='log'?min*(max/min)**u:min+u*(max-min);return clamp(integer?Math.round(v):scale==='log'?Number(v.toPrecision(3)):Number((Math.round(v/step)*step).toFixed(5)),min,max);};
// A plugin may keep its settings in a place of their own on the channel.
// The sounds of an Advanced Synth, those for this voice first. Below this key a voice is a bass.
const LOW=50;
function forVoice(presets,c,key){
 const kind=playsChords(c)?'Chords':/bass/i.test(c.name)||key<LOW?'Bass':'Lead',order=[...synthKinds[kind],...Object.values(synthKinds).flat()];
 return [...presets].sort((a,b)=>order.indexOf(a.name)-order.indexOf(b.name));
}
export const settingsOf=c=>{const {valueKey}=instrumentFor(c);return valueKey?c[valueKey]:c;};
function soundSheet(box,c){
 if(!c){closeSheet();return;}
 const def=instrumentFor(c),map=fieldOf(c),{params}=def,stack=el('div','ideaStack'),own=()=>settingsOf(byId(c.id)??c),keep=structuredClone(Object.fromEntries(Object.keys(params).map(k=>k.split('.')[0]).filter(k=>k in own()).map(k=>[k,own()[k]]))),{volume,route}=c,mixer=structuredClone(Project.mixer);
 const middleKey=()=>percussive(c)?limits.STEP_KEY:Math.round(middle(pattern(),c)),play=(always=false)=>{if(engine.ctx&&(always||!engine.playing))engine.hit(byId(c.id)??c,LOUD,middleKey()-limits.STEP_KEY);};
 box.classList.add('wide');const head=el('div','ideaFoot');head.append(el('h2','',c.name));let place=()=>{};
 if(map){
  const top=([k,most])=>({...params[k],max:Math.min(most,params[k].max)}),field=el('div'),dot=el('i'),closed=map.open&&own()[map.open[0]]===map.open[1];field.id='ideaField';
  let x=closed?1:unit(own()[map.x[0]],params[map.x[0]]),y=map.y.length?unit(own()[map.y[0][0]],top(map.y[0])):0,from=null;
  place=()=>{dot.style.left=10+x*80+'%';dot.style.top=88-y*74+'%';};place.again=()=>{x=map.open&&own()[map.open[0]]===map.open[1]?1:unit(own()[map.x[0]],params[map.x[0]]);y=map.y.length?unit(own()[map.y[0][0]],top(map.y[0])):0;place();};
  for(const [name,value_] of [['--field-a',channelColors.blueberry],['--field-b',channelColors.sky],['--field-c',channelColors.lemon],['--field-d',colors.error]])field.style.setProperty(name,value_);
  for(const [word,where] of map.words?[['Dark','fieldLeft'],['Bright','fieldRight'],...(map.y.length?[['Dirty','fieldTop']]:[])]:[[params[map.x[0]].label,'fieldRight'],...(map.y.length?[[params[map.y[0][0]].label,'fieldTop']]:[])])field.append(el('span',where,word));
  field.setAttribute('role','group');field.setAttribute('aria-label','Slide a finger to change the sound');
  // Up moves each setting from where it was, so a finger that only goes sideways changes nothing else.
  const put=e=>{
   x=clamp((along(field,e)-.1)/.8,0,1);const to=clamp((.88-below(field,e))/.74,0,1);if(Math.abs(to-from.y)>.03)from.up=true;if(from.up)y=to;
   engine.change(()=>{
    if(map.open&&own()[map.open[0]]===map.open[1])own()[map.open[0]]=map.open[2];
    for(const k of map.x)own()[k]=value(x,params[k]);
    if(from.up)map.y.forEach(([k,most],i)=>{const p=top([k,most]),was=from.values[i],u=unit(was,p);own()[k]=value(y>=from.y?u+(1-u)*(from.y<1?(y-from.y)/(1-from.y):0):u*(from.y?y/from.y:0),p);});
   });place();
  };
  field.onpointerdown=e=>{e.preventDefault();from={y,values:map.y.map(([k])=>own()[k]),up:false};field.setPointerCapture(e.pointerId);put(e);};
  field.onpointermove=e=>{if(from)put(e);};field.onpointerup=field.onpointercancel=e=>{if(!from)return;from=null;done('Shape '+c.name);if(e.type==='pointerup')play();told('shape');};
  const more=btn('Hear it','Play it once',()=>play(true),'primary');more.id='ideaHear';head.append(more);field.append(dot);place();box.append(field);
 }
 stack.append(head);
 const three=CHARACTERS[def.id],same=v=>Object.entries(v).every(([k,q])=>JSON.stringify(own()[k])===JSON.stringify(q));
 const kinds_=three?[...Object.entries(three).map(([name,[decay,tone,drive]])=>({name,values:{decay,tone,drive}})),...kitNames.map(name=>({name,values:kitSound(name,def.id)}))]:def.id==='drumPads'||def.id==='sampler'||def.id==='layer'?[]:def.id==='synth'?forVoice(def.presets,c,middleKey()):def.presets;
 if(kinds_.length)stack.append(Object.assign(choices(kinds_.map(k=>k.name),kinds_.findIndex(k=>same(k.values)),i=>{
  engine.change(()=>{engine.invalidateScore();Object.assign(own(),structuredClone(kinds_[i].values));});place.again?.();done('Choose '+kinds_[i].name);play();
 }),{className:'ideaPick'+(kinds_.length>3?' many':'')}));
 if(!map)stack.append(el('p','','This sound can be changed on a computer. Its volume works here too.'));
 const moving=map&&Project.playlist.clips.some(q=>q.type==='automation'&&q.target.kind==='channel'&&q.target.id===c.id&&[...map.x,...map.y.map(([k])=>k)].includes(q.target.key));
 if(moving)stack.append(el('p','','The song moves this sound by itself while it plays.'));
 const loud=slider('Volume',()=>c.volume,v=>engine.change(()=>{c.volume=Math.round(v*200)/200;engine.sync();}),()=>{done('Adjust '+c.name+' volume');play();},limits.CHANNEL_GAIN);
 const now=()=>byId(c.id)??c,echo=canEcho(Project,c)?slider('Echo',()=>echoAmount(Project,now()),v=>engine.change(()=>{setEcho(Project,now(),Math.round(v*50)/50);engine.sync();}),()=>{
  if(!echoAmount(Project,now()))engine.change(()=>{dropEcho(Project,now());engine.sync();});done('Echo of '+c.name);play();
 }):c.type==='layer'||def.outputs?.(c).size?null:el('p','','No mixer track is free for an echo.');
 const foot=el('div','ideaPick'),mute=btn(c.mute?'Switch on':'Switch off','Mute this sound or not',()=>{engine.change(()=>{c.mute=!c.mute;engine.sync();});mute.textContent=c.mute?'Switch on':'Switch off';done((c.mute?'Switch off ':'Switch on ')+c.name);});
 foot.append(mute,btn('As it was','Back to how it was when you opened this',()=>{
  engine.change(()=>{engine.invalidateScore();Object.assign(own(),structuredClone(keep));const mine=now();for(const id of new Set([mine.route,route]))if(id)Project.mixer[id-1]=structuredClone(mixer[id-1]);mine.route=route;mine.volume=volume;if(arpBefore)mine.app.arp=structuredClone(arpBefore);else delete mine.app.arp;engine.sync();});done('Sound as it was');sheet='';openSheet('sound:'+c.id);play();
 }),btn('Done','Close',closeSheet,'primary'));
 const arpBefore=structuredClone(c.app.arp);
 // The arpeggiator, for sounds that play notes. Speed, octaves and the rest wait on the computer.
 if(!percussive(c)&&!def.kit){
  const orders=['Up','Down','Random','Chord'],on=arpOf(now()),names=['Held notes',...orders];
  stack.append(Object.assign(choices(names,on?orders.indexOf(on.mode)+1:0,i=>{setArp(now(),i?{on:true,mode:orders[i-1]}:{on:false});done(i?'Arpeggio '+orders[i-1]:'Switch arpeggiator off');}),{id:'ideaArp',className:'ideaPick many'}));
 }
 stack.append(loud,...(echo?[echo]:[]),foot);box.append(stack);
}

/* The line above the page */
function drawTop(p){
 const box=$('ideaWhat'),tools=$('ideaTools'),c=page==='melody'?voiceOf():null,key=[page,page==='song'&&[!!voiceLine(),recordings().length>0],box.parentNode.offsetWidth,displayed,c?.id,chords.get(c?.id),Project.patterns.map(q=>[q.id,partName(q),q.color]).join('|'),voices().map(q=>[q.id,q.name,q.color]).join('|')].join('/');
 if(box.dataset.key!==key){
  box.dataset.key=key;
  tools.replaceChildren();
  if(page==='drums'){
   box.replaceChildren(...Project.patterns.map(q=>{const b=btn(partName(q),'Show '+partName(q),()=>{closeSheet();openPart(q.id);},'ideaPart'+(q.id===p.id?' on':''));tint(b,q.color);return b;}));
   tools.append(Object.assign(btn('+','A new beat or a new part',()=>openSheet('new')),{id:'ideaNew'}),Object.assign(btn('Tap it in','Tap a rhythm with your finger',()=>openSheet('tap')),{id:'ideaTap'}));
  }else if(page==='melody'){
   const part=btn(partName(p),'Choose another part',()=>openSheet('parts'),'ideaPart on');part.id='ideaParts';tint(part,p.color);
   const list=voices().map(q=>{const b=btn(q.name,'Show '+q.name,()=>{closeSheet();voice=q.id;findNotes();redraw();},'ideaPart'+(q.id===c?.id?' on':''));tint(b,q.color);return b;});
   if(c)playsChords(c);
   box.replaceChildren(part,...list);tools.replaceChildren(...(c?[Object.assign(btn('Change the sound','Change the sound of '+c.name,()=>openSheet('sound:'+c.id)),{id:'ideaSound'})]:[]));
   // The names of the sounds come first.
   if(c&&box.scrollWidth>box.clientWidth+1)$('ideaSound').textContent='Sound';
  }else{
   box.replaceChildren(el('span','','Your song, from left to right'));
   if(!voiceLine())tools.append(...(recordings().length?[Object.assign(btn('Recordings','Listen to what you sang, and choose a take',()=>openSheet('voice')),{id:'ideaTakes'})]:[]),
    Object.assign(btn('Voice','Record your voice while the song plays, from the chosen part on',safe(()=>{told('sing');return recordVoice({from:startAt()??0});}),'','mic'),{id:'ideaVoice'}));
  }
  [...box.querySelectorAll('.ideaPart.on')].at(-1)?.scrollIntoView?.({block:'nearest',inline:'nearest'});
 }
 // Which bar of a long part stands here.
 const n=bars(p),strip=$('ideaBars'),row=$('ideaBarRow'),closer=$('ideaCloser'),three=$('ideaChord'),many=page==='song'?0:n;
 // A small phone keeps the height for its rows. There the menu has Look closer as well.
 row.hidden=!many||n<2&&page==='drums'&&$('phoneDesk').offsetHeight<ROOMY;strip.hidden=!many;
 closer.hidden=!canLook();closer.textContent=close?'Whole bar':'Closer';closer.setAttribute('aria-pressed',String(close));three.hidden=!c;if(c)toggle(three,!!chords.get(c.id));
 const cut=many+'/'+viewSize()+'/'+barSize();if(strip.dataset.many!==cut){strip.dataset.many=cut;strip.replaceChildren(...range(many).map(i=>btn(viewName(i),'Show bar '+viewName(i),()=>{closeSheet();bar=i;redraw();})));}
 if(many){const full=fullBars(p);[...strip.children].forEach((b,i)=>{toggle(b,i===bar);b.classList.toggle('full',full.has(i));});}
}
const ROOMY=350;
// A gesture that nobody sees needs a word, until somebody has done it once.
const heldKey='clankbox.phone.held';
const knows=what=>{try{return (localStorage.getItem(heldKey)??'').split(' ').includes(what);}catch{return true;}};
function learned(what){if(!knows(what))try{localStorage.setItem(heldKey,((localStorage.getItem(heldKey)??'')+' '+what).trim());}catch{}redraw();}
function drawHint(){
 const line=$('ideaHint'),text=turnWords()||(page==='drums'&&!knows('box')?'Hold a box to make it softer, louder or a quick roll.':page==='melody'&&voice!==null&&!knows('note')?'Hold a note to make it longer, shorter or softer.':'');
 line.hidden=!text;if(line.textContent!==text)line.textContent=text;
}
export function drawPages(fresh){
 const p=pattern();if(!p)return;
 toBar();
 if(bar>=bars(p)){bar=bars(p)-1;fresh=true;}
 if(fresh){drawTop(p);drawHint();if(page==='drums')drawDrums(p);else if(page==='melody')drawMelody(p);else drawSong();
  // A message stands low, above the buttons of Song, and never over the names of the parts.
  document.documentElement.style.setProperty('--toast-low',(page==='song'?Math.max(6,$('phoneDesk').offsetHeight-place($('ideaActs'),$('phoneDesk')).y+6):6)+'px');}
 const n=viewSize(),playing=activePattern===displayed&&activeColumn>=0&&engine.playing?activeColumn:-1,here=hop&&playing===hop.step&&performance.now()<hop.until?shone:playing,at=Math.floor(here/n)===bar?here%n:-1;
 shone=here;
 if(page!=='song')[...$('ideaBars').children].forEach((b,i)=>b.classList.toggle('now',here>=0&&Math.floor(here/n)===i));
 if(sheet==='tap')drawTap(fresh,at);
 if(page==='drums'&&at!==lit){for(const row of rows){row.cells[lit]?.classList.remove('now');row.cells[at]?.classList.add('now');}lit=at;}
 if(page==='melody'){const head=$('ideaHead');if(head){head.hidden=at<0;if(at>=0&&lanes[0]){const {lane}=lanes[0];head.style.transform='translateX('+(lane.offsetLeft+at/n*lane.offsetWidth).toFixed(1)+'px)';head.style.width=lane.offsetWidth/n+'px';}}}
 if(page==='song'){
  drawLine();
  const step=Project.mode==='song'&&engine.state!=='stopped'&&engine.ctx?(engine.frames.origin||0)+engine.at(engine.ctx.currentTime)%engine.frames.length:-1;
  for(const b of blocks){const part=step>=b.from&&step<b.to?(step-b.from)/(b.to-b.from):0;b.node?.classList.toggle('now',part>0);b.node?.style.setProperty('--run',part);}
 }
}

/* Show me how: people do each step themselves, on the song that is open */
const TOUR=[
 ['play','#phonePlay','Press Play','You can change everything while it plays.'],
 ['box','.padRow:nth-child(2)','Tap a box','Every box is a moment. Fill a few and listen. Tap again to take one out.'],
 ['hold','.padRow:nth-child(4),.padRow:last-child','Hold a box','Keep your finger on one. You can make it quieter, or turn it into a quick roll.'],
 ['shape','.padRow:nth-child(1) .padName','Tap a name','Then slide a finger over the coloured field. Right is bright, up is dirty.'],
 ['melody','#ideaTab-melody','Now the melody','Tap here.'],
 ['note','#idea-melody','Tap to add a note','Higher rows sound higher. Swipe to the right to make a note longer. They all fit together.'],
 ['song','#ideaTab-song','Make it a song','Tap here.'],
 ['added','#ideaAdd','Add a part','A part can come again, or change a little. That is a whole song.']
];
// One question at a time, for whoever wants to know just that.
const toMelody=TOUR.find(s=>s[0]==='melody'),QUESTIONS=[
 ['How do I add a note?',()=>[...(page==='melody'?[]:[toMelody]),['note','#idea-melody','Tap an empty place','Higher rows sound higher. Tap the note again to take it out.']]],
 ['How do I make a note longer?',()=>[...(page==='melody'?[]:[toMelody]),['longer','#idea-melody','Swipe to the right','Start on a note, or on an empty place. You can also hold a note and choose how long it is.']]],
 ['How do I change a sound?',()=>[page==='melody'&&voiceOf()?['shape','#ideaSound','Tap here','Choose another sound, or slide a finger over the coloured field.']:['shape','.padRow:nth-child(1) .padName','Tap a name','Choose another sound, or slide a finger over the coloured field.']]],
 ['How do I look closer?',()=>[['closer',page==='melody'?'#idea-melody':'#idea-drums','Spread two fingers','You see half as many boxes, and they are larger. Pinch to see the whole bar again.']]],
 ['How do I sing to it?',()=>[...(page==='song'?[]:[TOUR.find(s=>s[0]==='song')]),['sing','#ideaVoice','Tap Voice','You hear a bar of clicks, then your song. Sing, and tap Done.']]],
 ['How do I send it to somebody?',()=>[['send','#phoneShare','Tap here','You get a link. Whoever opens it hears your song and can change it.']]]
];
function helpSheet(box){
 box.append(el('h2','','Show me how'),btn('Everything, step by step','Every step once, on this song',()=>startTour(),'primary'),...QUESTIONS.map(([text,steps])=>btn(text,text,()=>startTour(steps))));
}
let tour=-1,timer=0,waits=false,steps=TOUR;
export const touring=()=>tour>=0;
// The music goes on. Whoever hears it already need not press Play.
export function startTour(some=null){
 closeSheet();$('toast').hidden=true;stopTour();if(!some||page==='song'&&some!==QUESTIONS.at(-1)[1])go('drums');
 if(!some){lookCloser(false);bar=0;}else if(some===QUESTIONS[3][1])lookCloser(false);
 steps=some?.()??TOUR.slice(engine.playing?1:0);tour=0;redraw();requestAnimationFrame(()=>requestAnimationFrame(showTour));
}
function stopTour(){tour=-1;clearTimeout(timer);for(const id of ['ideaHole','ideaTip'])$(id)?.remove();}
function showTour(){
 for(const id of ['ideaHole','ideaTip'])$(id)?.remove();
 if(tour<0)return;if(tour>=steps.length){const all=steps.at(-1)===TOUR.at(-1);stopTour();toast(all?'That’s all of it. Have fun!':'That’s it.');return;}
 const [what,query,head,text]=steps[tour],desk=$('phoneDesk'),target=desk.querySelector(query);if(!target){tour++;showTour();return;}
 const box=place(target,desk),W=desk.offsetWidth,H=desk.offsetHeight,hole=el('div'),tip=el('div'),foot=el('div','ideaFoot');hole.id='ideaHole';tip.id='ideaTip';tip.setAttribute('role','status');
 Object.assign(hole.style,{left:box.x-4+'px',top:box.y-4+'px',width:box.w+8+'px',height:box.h+8+'px'});
 foot.append(btn('Stop','End this',stopTour),el('span','',steps.length>1?tour+1+' of '+steps.length:''),btn('Skip','Go to the next one',()=>{if(what==='melody'||what==='song'){go(what);return;}tour++;showTour();},'primary'));
 tip.append(el('b','',head),el('p','',text),foot);if(box.w>W*.6)tip.classList.add('wide');desk.append(hole,tip);
 const w=tip.offsetWidth,h=tip.offsetHeight;let x=box.x+box.w+14,y=box.y+box.h/2-h/2;
 if(box.w>W*.6){x=(W-w)/2;y=box.y+box.h+10;if(y+h>H)y=box.h>H*.5?H-h-10:box.y-h-10;}else if(x+w>W)x=box.x-w-14;
 tip.style.left=clamp(x,6,Math.max(6,W-w-6))+'px';tip.style.top=clamp(y,6,Math.max(6,H-h-6))+'px';
}
function place(node,root){
 let x=0,y=0;for(let n=node;n&&n!==root;n=n.offsetParent){x+=n.offsetLeft;y+=n.offsetTop;if(n!==node){x-=n.scrollLeft;y-=n.scrollTop;}}
 const view=node.closest('.phoneView');if(view&&view!==node&&!view.contains(node.offsetParent)){x-=view.scrollLeft;y-=view.scrollTop;}
 return {x,y,w:node.offsetWidth,h:node.offsetHeight};
}
export function told(what){
 if(tour<0||steps[tour]?.[0]!==what)return;
 tour++;clearTimeout(timer);for(const id of ['ideaHole','ideaTip'])$(id)?.remove();
 // Somebody is in a small window. The next step waits until it is closed.
 if(what==='hold'||what==='shape'){waits=true;return;}
 timer=setTimeout(showTour,{box:1800,note:1800,longer:1800,closer:1800,send:0,play:900}[what]??150);
}
function later(){if(waits){waits=false;clearTimeout(timer);timer=setTimeout(showTour,200);}}
export function refreshTour(){if(tour>=0&&!waits)showTour();}

export function buildPages(side){
 const drums=el('div','phoneView'),melody=el('div','phoneView'),song=el('div'),bars_=el('div'),row=el('div'),line=el('div'),acts=el('div');
 drums.id='idea-drums';melody.id='idea-melody';song.id='idea-song';bars_.id='ideaBars';bars_.setAttribute('role','group');bars_.setAttribute('aria-label','Bars');row.id='ideaBarRow';
 row.append(Object.assign(btn('Closer','Half as many boxes, twice as large',()=>lookCloser(!close)),{id:'ideaCloser'}),bars_,Object.assign(btn('3 notes at once','One tap makes three notes that fit',()=>{const c=voiceOf();chords.set(c.id,!chords.get(c.id));redraw();}),{id:'ideaChord'}));line.id='ideaLine';acts.id='ideaActs';
 drums.append(el('div'));melody.append(el('div'));installFingers(drums);installFingers(melody);song.append(line,acts);const hint=el('p');hint.id='ideaHint';hint.setAttribute('role','status');side.append(row,drums,melody,song,hint);installTap();
 new ResizeObserver(()=>{redraw();refreshTour();}).observe(side);
}
// While Show me how is on, only the place it points at works, and its own buttons. A tap anywhere else lights that place up.
function blocked(e){
 if(tour<0||e.target.closest('#ideaTip,#ideaSheet'))return false;
 const list=[steps[tour],...($('ideaTip')?[]:[steps[tour-1]])].filter(Boolean);
 return !list.some(([what,query])=>$('phoneDesk').querySelector(query)?.contains(e.target)||what==='closer'&&e.target.closest('#ideaCloser'));
}
function lightUp(){const hole=$('ideaHole');if(!hole)return;hole.classList.remove('blink');void hole.offsetWidth;hole.classList.add('blink');}
export const editPlace=()=>/^(menu|mix|kit)/.test(sheet)?'menu':page,showsNow=()=>page;
// A tap beside a small window closes it and does nothing else. Only the column on the left works all the time.
let beside=false;
export function closeBeside(e){
 beside=false;if(blocked(e)){beside=true;e.stopPropagation();e.preventDefault();if(sheet)closeSheet();else lightUp();return;}
 if(!sheet)return;
 // On the window itself the second finger may well mean the window. If the first one moves as well, it was a spread. See slide.
 if(kept&&kept.id!==e.pointerId&&e.target.closest('#ideaSheet'))kept.other=e.pointerId;
 if(e.target.closest('#ideaSheet,#ideaRail,#ideaTip'))return;
 beside=true;e.stopPropagation();e.preventDefault();
 // The finger that opened it is still there: then this is the second one of two that belong together.
 if(kept&&kept.id!==e.pointerId){both=new Set([kept.id,e.pointerId]);takeBack();}else closeSheet();
}
// The click that belongs to that tap.
export function clickBeside(e){if(beside&&e.detail||blocked(e)){beside=false;e.stopImmediatePropagation();e.preventDefault();}}
