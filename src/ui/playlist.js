import {blend,canvasFont,colors,corners,fade,sizes,textOn} from '../theme.js';
import * as limits from '../core/limits.js';
import {clamp} from '../core/math.js';
import {Project,barSize,beatSize,patternById,patternClip} from '../core/project.js';
import {library,peaksFor,timeLabel} from '../storage/library.js';
import {engine} from '../engine/audio-engine.js';
import {commitEdit} from './history.js';
import {paintTransport} from './transport.js';
import {alignSplits,clipRate,clipSpan,copyRun,detachMoved,placeAudio,requestedRate,songLength,
 sourceStep,splitAt} from '../core/clips.js';
import {$,btn,canvas2d,el,options,toast,toggle,tint,keyNames,copies,erases} from './dom.js';
import {syncDirty} from './projects.js';
import {renderRack,routes} from './rack.js';
import {actionButton,applyDialog,drag,field,modal,moveView,popup,wheelDelta} from './controls.js';
import {dock,hidePane,showPane} from './dock.js';
import {patternTools,pickPattern} from './patterns.js';
import {clearDrop,loadForPlacement,safe} from './browser.js';
import {takesWindow} from './takes.js';
import {tuneWindow} from './tune.js';
import {chopWindow} from './chop.js';
import {fitAll,stretchWindow,unfit} from './stretch.js';
import {voiceBand,voiceSettings} from './voice.js';
import {openRoll} from './piano-roll.js';
import {targetInfo} from '../core/automation.js';
import {channelEvents} from '../core/steps-or-notes.js';
import {startPlaying} from './live.js';
import {automationEditor,drawAutomation,targetLabel} from './automation.js';
import {songDraft,songField} from './typing.js';

// Arrangement coordinates are song steps. Screen state is deliberately outside
// Project so scrolling, tool selection and the play cursor never consume history.
const arrangement={visible:false,tool:'Draw',before:'Draw',px:8,fit:true,h:sizes.trackRow,top:sizes.trackRuler,pattern:Project.pattern,track:0,
 selected:new Set(),clipboard:[],caret:0,box:null,drop:null};
const plX=$('plHorz'),plY=$('plVert'),songCanvas=$('plCanvas');
const placed=()=>Project.playlist.clips.filter(c=>arrangement.selected.has(c.id));
const plGrid=()=>$('clipSnap').value==='bar'?barSize():$('clipSnap').value==='beat'?beatSize():Number($('clipSnap').value);
const plSnap=t=>Math.max(0,Math.round(t/plGrid())*plGrid());
const plTime=x=>(x+plX.scrollLeft)/arrangement.px;
const songX=t=>t*arrangement.px-plX.scrollLeft;
const songY=i=>arrangement.top+i*arrangement.h-plY.scrollTop;
const trackAt=y=>clamp(Math.floor((y+plY.scrollTop-arrangement.top)/arrangement.h),0,limits.TRACKS-1);
const songPosition=()=>Project.mode==='song'?(engine.frames.origin||0)+engine.at(engine.ctx?.currentTime||0)%engine.frames.length:arrangement.caret;
function clipPoint(e){
 const rect=songCanvas.getBoundingClientRect();
 const x=e.clientX-rect.left,y=e.clientY-rect.top;
 return {x,y,t:plTime(x),track:trackAt(y)};
}
function clipAt(pt){
 return Project.playlist.clips.findLast(c=>c.track===pt.track&&pt.t>=c.start&&pt.t<c.start+clipSpan(c));
}
// Move remembers the tool before it, so the same key goes back.
const moveTool=()=>plTool(arrangement.tool==='Move'?arrangement.before:'Move');
function plTool(tool){
 if(tool==='Move'&&arrangement.tool!=='Move')arrangement.before=arrangement.tool;
 arrangement.tool=tool;
 for(const name of ['Draw','Select','Split','Erase','Move'])toggle($('clip'+name),name===tool);
 $('plHint').textContent={Draw:keyNames('Click to place a clip · Drag to move the view · Ctrl-drag to paint a row or copy · Right edge resizes'),Select:keyNames('Drag a box to select · Shift-click to add · Ctrl+C / V to copy'),Split:'Click inside a clip to split it at the snap line',Erase:'Drag across clips to erase them',Move:'Drag anywhere to move the view · No clip changes · V goes back to the last tool'}[tool];
}
function playlistVisible(on){
 if(on){
  showPane('arrange');layoutPlaylist();
 }else hidePane('arrange');
 paintTransport();
}
// What the view and the song were when the view was fitted last. A resize fits again only while they still are.
const viewNow=()=>{const {past,future}=Project.history;return [past.length,past.at(-1),future.length,arrangement.px,plX.scrollLeft,plY.scrollTop];};
let fitted=[];
function layoutPlaylist(resized){
 if(!arrangement.visible)return;
 const pl=Project.playlist,a=arrangement,w=songCanvas.clientWidth;
 if(!w)return;
 if(!patternById(a.pattern))a.pattern=Project.pattern;
 const p=patternById(a.pattern);
 options($('clipPattern'),Project.patterns.map(p=>[p.id,p.name]),a.pattern);
 tint($('clipPattern'),p.color);
 const span=Math.max(barSize()*2,songLength(),pl.region[1]);
 // Opening a song and the Fit button ask for it once. No edit does.
 const fit=a.fit||resized===true&&viewNow().every((v,i)=>v===fitted[i]);
 if(fit){a.fit=false;a.px=clamp((w-10)/span,.3,48);}
 plX.firstChild.style.width=Math.ceil(Math.max(span+barSize()*8,w/a.px*1.5,plTime(w)+barSize()*4)*a.px)+'px';
 plY.firstChild.style.height=(limits.TRACKS*a.h+a.top)+'px';
 if(fit)fitted=viewNow();
 const titles=$('trackTitles');titles.replaceChildren();
 pl.tracks.forEach((track,i)=>{
  const row=el('div','trackTitle'+(i===a.track?' chosen':''));
  tint(row,track.color);row.append(el('i','swatch'));
  const label=btn(track.name,'Track '+(i+1)+' · '+track.name+' · Double-click for settings',()=>{
   a.track=i;markTrack();
  },'label flat');
  label.ondblclick=()=>trackDialog(i);row.append(label);
  for(const key of ['mute','solo']){
   const b=btn(key==='mute'?'M':'S',(key==='mute'?'Mute ':'Solo ')+track.name,()=>{
    editPlaylist((key==='mute'?'Mute ':'Solo ')+track.name,()=>track[key]=!track[key]);
   },'mini '+key);
   toggle(b,track[key]);row.append(b);
  }
  row.append(btn('','Name, color and audio output',()=>trackDialog(i),'flat icon','more'));
  row.oncontextmenu=e=>{e.preventDefault();trackDialog(i);};
  titles.append(row);
 });
 toggle($('regionBtn'),pl.useRegion&&Project.loop);
 $('songDuration').textContent=timeLabel(songLength()*limits.STEP_TIME/Project.tempo);
 drawPlaylist();
}
function markTrack(){
 [...$('trackTitles').children].forEach((row,i)=>row.classList.toggle('chosen',arrangement.track===i));
}
function trackDialog(i){
 const track=Project.playlist.tracks[i],box=modal('Track '+(i+1));
 const name=field(box,'Name',el('input'));name.type='text';name.maxLength=limits.TRACK_NAME;name.value=track.name;
 const color=field(box,'Color',el('input'));color.type='color';color.value=track.color;
 const output=field(box,'Audio clips to',el('select'));
 options(output,routes(),track.route);
 box.append(el('p','infoLine','Pattern instruments use their own Beat Grid routing.'));
 actionButton('Apply',()=>editPlaylist('Edit Timeline track',()=>{
  track.name=name.value.trim()||track.name;track.color=color.value;track.route=Number(output.value);
 }));
 songDraft([name],applyDialog);
}
function editPlaylist(label,fn,restart=false){
 engine.change(()=>{fn();alignSplits();engine.invalidateScore();},restart&&Project.mode==='song');
 finishPlaylistEdit(label);
}
function finishPlaylistEdit(label){
 commitEdit(label);paintTransport();layoutPlaylist();library.evict();
}
// What a clip shows of its pattern: start, key and length.
function patternMarks(p){
 const marks=[];
 Project.channels.forEach((c,i)=>{
  for(const n of channelEvents(p,c.id))marks.push(n.step?[n.start,38+i*2,.62]:[n.start,n.key,n.length]);
 });
 return marks;
}
// How much is left of the colours of a clip that does not sound.
export const SILENT=.37;
function drawPlaylist(){
 if(!arrangement.visible)return;
 const a=arrangement,pl=Project.playlist,w=songCanvas.clientWidth,h=songCanvas.clientHeight;
 $('clipTempo').disabled=$('clipTakes').disabled=$('clipTune').disabled=$('clipChop').disabled=$('clipStretch').disabled=!placed().some(c=>c.type==='audio');
 const late=unfit().length;$('clipFit').hidden=!late;$('clipFit').textContent=late===1?'Fit 1 clip':'Fit '+late+' clips';
 if(w<1||h<1)return;
 const g=canvas2d(songCanvas,w,h),bs=barSize(),beat=beatSize(),left=plTime(0),right=plTime(w);
 $('trackTitles').style.transform='translateY('+(-plY.scrollTop)+'px)';
 g.fillStyle=colors.night;g.fillRect(0,0,w,h);
 for(let i=0;i<limits.TRACKS;i++){
  const y=songY(i);
  g.fillStyle=i%2?colors.otherRow:colors.section;g.fillRect(0,y,w,a.h-1);
 }
 const stripe=Math.max(1,Math.ceil(36/(bs*a.px)));
 const unit=bs*a.px<12?bs*stripe:beat*a.px<10?bs:a.px<9?beat:1;
 for(let t=Math.floor(left/unit)*unit;t<=right;t+=unit){
  g.fillStyle=t%bs===0?colors.line:t%beat===0?colors.stepLine:colors.stepOff;
  g.fillRect(Math.round(songX(t)),0,1,h);
 }
 // Many clips play the same pattern, so its notes are read once for each picture.
 const marks=new Map(),marksOf=p=>marks.get(p)??marks.set(p,patternMarks(p)).get(p);
 const solo=pl.tracks.some(t=>t.solo);
 const [lo,hi]=arrangement.regionPreview||pl.region;
 if(pl.useRegion&&Project.loop){
  g.fillStyle=fade(colors.on,.06);g.fillRect(songX(lo),0,(hi-lo)*a.px,h);
 }
 g.font=canvasFont(sizes.textSmall,700);
 for(const clip of pl.clips){
  const tr=pl.tracks[clip.track],x=songX(clip.start),y=songY(clip.track)+3;
  const cw=Math.max(3,clipSpan(clip)*a.px-2),ch=a.h-6;
  if(x>w||x+cw<0||y>h||y+ch<a.top)continue;
  const p=patternById(clip.patternId),item=library.item(clip.sampleId);
  const lane=clip.type==='automation',info=lane&&targetInfo(clip.target,Project);
  const missing=lane?!info:!p&&!library.cache.has(clip.sampleId);
  const color=missing?colors.error:lane?colors.wave:p?.color||tr.color,chosen=a.selected.has(clip.id);
  g.save();g.beginPath();g.roundRect(x,y,cw,ch,Math.min(cw/2,corners.strip));g.clip();
  // A clip that does not sound is dim, but its name has to stay readable: a dark strip
  // of the clip's colour, and the name at full strength on it.
  const silent=tr.mute||solo&&!tr.solo,strip=silent?blend(color,colors.night,SILENT):color;
  if(silent)g.globalAlpha=SILENT;
  g.fillStyle=colors.night;g.fillRect(x,y,cw,ch);
  g.globalAlpha=1;g.fillStyle=strip;g.fillRect(x,y,cw,17);
  g.fillStyle=textOn(strip);
  const label=lane?(info?.label||targetLabel(clip.target)):p?.name||(clip.takes?clip.takes.length+' takes · ':'')+(item?.name||clip.name);
  g.fillText((missing?'Missing · ':info?.idle?'No effect · ':lane?'↗ ':clip.syncTempo?'Sync · ':'')+label,Math.max(3,x+6),y+13);
  if(silent)g.globalAlpha=SILENT;
  g.fillStyle=color;
  if(p){
   const period=p.length*a.px,start=x-clip.offset*a.px;
   const from=Math.max(x,0),to=Math.min(x+cw,w);
   const lower=Math.max(0,Math.floor(-start/period));
   for(let offset=start+lower*period;offset<to;offset+=period){
    if(offset>x){g.fillStyle=fade(color,.47);g.fillRect(offset,y+16,1,ch-16);}
    g.fillStyle=color;
    for(const [t,n,len] of marksOf(p)){
     const at=offset+t*a.px,wide=Math.max(1,len*a.px-1);
     if(at<to&&at+wide>from)g.fillRect(at,y+19+clamp((76-n)/48,0,1)*(ch-24),wide,1.7);
    }
   }
  }else if(lane){
   drawAutomation(g,clip,x+3,y+20,Math.max(1,cw-6),ch-24,color);
  }else if(item&&!missing){
   const rangeStart=Math.max(0,Math.floor(x)),rangeEnd=Math.min(w,Math.ceil(x+cw));
   const buffer=library.cache.get(clip.sampleId).normal,peaks=detailedPeaks(buffer);
   for(let col=rangeStart;col<rangeEnd;col++){
    const index=clamp(Math.floor((clip.offset+(col-x)*clip.length/cw)/buffer.duration*peaks.length),0,peaks.length-1);
    const amplitude=Math.max(.6,peaks[index]*(ch-19)/2);
    g.fillRect(col,y+(ch+16)/2-amplitude,1,amplitude*2);
   }
  }
  g.strokeStyle=chosen?colors.text:color;g.lineWidth=chosen?5:2;g.stroke();
  g.fillStyle=colors.quiet;g.fillRect(x+cw-5,y+ch-14,2,10);
  g.restore();
 }
 if(a.box){
  const {x,y,width,height}=a.box;g.fillStyle=fade(colors.on,.13);g.strokeStyle=colors.on;g.fillRect(x,y,width,height);g.strokeRect(x,y,width,height);
 }
 if(a.drop){
  const x=songX(a.drop.t);g.fillStyle=colors.text;g.fillRect(x,songY(a.drop.track),2,a.h);
 }
 g.fillStyle=colors.panel;g.fillRect(0,0,w,a.top);
 g.font=canvasFont(sizes.textSize,700);
 for(let n=Math.floor(left/bs/stripe)*stripe;n<=right/bs;n+=stripe){
  const x=songX(n*bs);g.fillStyle=colors.text;g.fillText(String(n+1),x+5,28);g.fillStyle=colors.line;g.fillRect(x,14,1,a.top-14);
 }
 const col=pl.useRegion&&Project.loop?colors.on:colors.line;
 g.fillStyle=pl.useRegion&&Project.loop?col:colors.stepOff;g.fillRect(songX(lo),0,(hi-lo)*a.px,sizes.loopBar);
 for(const [t,dir] of [[lo,1],[hi,-1]]){
  const x=songX(t);g.fillStyle=col;g.beginPath();g.moveTo(x,0);g.lineTo(x+dir*10,0);g.lineTo(x,sizes.loopBar+3);g.fill();
 }
 $('clipStat').textContent=a.selected.size+' selected · '+pl.clips.length+' clips';
 a.head=null;drawSongHead();
}
const peakCache=new WeakMap();
function detailedPeaks(buffer){
 if(!peakCache.has(buffer))peakCache.set(buffer,peaksFor(buffer,Math.min(buffer.length,8192)));
 return peakCache.get(buffer);
}
function drawSongHead(){
 if(!arrangement.visible)return;
 const x=songX(songPosition()),band=voiceBand();
 if(x===arrangement.head&&!band)return;
 arrangement.head=x;
 const canvas=$('plHead'),g=canvas2d(canvas);
 if(band){
  const y=songY(band.track);g.save();g.beginPath();g.rect(0,arrangement.top,canvas.clientWidth,canvas.clientHeight);g.clip();
  g.fillStyle=colors.error;g.globalAlpha=.55;g.fillRect(songX(band.from),y+2,Math.max(2,band.length*arrangement.px),arrangement.h-4);g.restore();
 }
 g.fillStyle=colors.text;g.fillRect(Math.round(x),15,2,canvas.clientHeight);
 g.beginPath();g.moveTo(x-6,15);g.lineTo(x+6,15);g.lineTo(x,23);g.fill();
}
function zoomSong(factor,x=0){
 const anchor=plTime(x);
 arrangement.fit=false;arrangement.px=clamp(arrangement.px*factor,.3,120);
 layoutPlaylist();plX.scrollLeft=anchor*arrangement.px-x;drawPlaylist();
}
function songSeek(step){
 const pl=Project.playlist;
 const playing=engine.playing;engine.halt();Project.mode='song';
 // Seeking cannot change the transport. Clamp to the active playback span.
 if(Project.loop&&pl.useRegion)step=clamp(step,pl.region[0],pl.region[1]-.0001);
 engine.refreshFrames();
 engine.position=clamp(step-(engine.frames.origin||0),0,engine.frames.length-.0001);
 arrangement.caret=step;engine.state='paused';
 if(playing)startPlaying();else{
  engine.cacheScore();engine.automation.chase(engine.position,engine.ctx.currentTime,true);
  paintTransport();
 }
 drawPlaylist();
}
async function addAudioClip(id,track,start){
 await loadForPlacement(id);
 const item=library.item(id);
 if(!item)throw new Error('That sample is missing. Import it again.');
 editPlaylist('Add audio clip',()=>{
  const clip=placeAudio(item,track,start);arrangement.selected=new Set([clip.id]);
 });
}
// From the menu of a sound, for whoever does not think of dragging it: at the playhead, on the first track with room for all of it.
async function putInTimeline(item){
 await loadForPlacement(item.id);
 // A playhead at the end of the song stands a hair before it.
 const pl=Project.playlist,at=clamp(Math.round(songPosition()*1000)/1000,0,limits.SONG_LIMIT),start=engine.playing?plSnap(at):at,length=item.duration*Project.tempo/limits.STEP_TIME;
 const track=pl.tracks.findIndex((t,i)=>!t.mute&&pl.clips.every(c=>c.track!==i||c.start>=start+length-1e-6||c.start+clipSpan(c)<=start+1e-6));
 if(track<0){toast('Every track has something here. Click another place on the ruler of the Timeline first.');return;}
 playlistVisible(true);await addAudioClip(item.id,track,start);arrangement.track=track;
 if(songX(start)<0||songX(start)>songCanvas.clientWidth-40)plX.scrollLeft=start*arrangement.px;
 if(songY(track)<arrangement.top||songY(track)+arrangement.h>songCanvas.clientHeight)plY.scrollTop=track*arrangement.h;
 drawPlaylist();toast(item.name+' is in the Timeline, at bar '+(Math.floor(start/barSize()+1e-6)+1)+' on '+pl.tracks[track].name+'. Drag it to another place if you like.');
}
function splitClip(clip,step){
 const span=clipSpan(clip);
 if(step<=clip.start||step>=clip.start+span){toast('Choose a snap line inside the clip.');return;}
 editPlaylist('Split clip',()=>{
  const right=splitAt(clip,step);
  if(right)arrangement.selected=new Set([right.id]);
 });
}
function deleteClips(){
 const a=arrangement;
 if(!a.selected.size)return;
 editPlaylist('Delete clips',()=>{
  Project.playlist.clips=Project.playlist.clips.filter(c=>!a.selected.has(c.id));a.selected.clear();
 });
}
function selectClips(){arrangement.selected=new Set(Project.playlist.clips.map(c=>c.id));drawPlaylist();}
function copyClips(){
 const clips=placed();if(!clips.length)return;
 arrangement.clipboard=structuredClone(clips);
 arrangement.caret=Math.ceil(Math.max(...clips.map(c=>c.start+clipSpan(c))));
}
function pasteClips(){
 const a=arrangement,list=a.clipboard;
 if(!list.length)return;
 const first=Math.min(...list.map(c=>c.track)),last=Math.max(...list.map(c=>c.track));
 const dx=plSnap(a.caret)-Math.floor(Math.min(...list.map(c=>c.start))),dy=clamp(a.track-first,-first,limits.TRACKS-1-last);
 const copies=copyRun(list.filter(c=>c.type==='audio'?library.cache.has(c.sampleId):c.type==='automation'||patternById(c.patternId)))
  .map(c=>({...c,start:c.start+dx,track:c.track+dy}));
 if(!copies.length){toast('Clip source unavailable.');return;}
 editPlaylist('Paste clips',()=>{
  Project.playlist.clips.push(...copies);a.selected=new Set(copies.map(c=>c.id));
  a.caret=Math.ceil(Math.max(...copies.map(c=>c.start+clipSpan(c))));
 });
}
function duplicateClips(){if(placed().length){copyClips();pasteClips();}}
function setRegion(left,right){
 if(right-left<beatSize())return;
 const end=right;
 editPlaylist('Set loop region',()=>{
  Project.playlist.region=[left,end];Project.playlist.useRegion=true;Project.loop=true;
 },true);
}
function playlistGesture(e){
 if(![0,1,2].includes(e.button))return;
 e.preventDefault();
 if(e.button===1){moveView(e,plX,plY);return;}
 const a=arrangement,pl=Project.playlist,pt=clipPoint(e),grid=plGrid();
 const snapped=plSnap(pt.t);
 if(pt.y<a.top){
  if(e.button!==0)return;
  if(e.shiftKey){
   drag(e,ev=>{
    const raw=clipPoint(ev).t,t=plSnap(raw);
    a.regionPreview=Math.abs(raw-pt.t)+1e-7>=beatSize()&&Math.abs(t-snapped)>=beatSize()?
     [Math.min(snapped,t),Math.max(snapped,t)]:null;
    drawPlaylist();
   },ev=>{
    const preview=a.regionPreview;a.regionPreview=null;
    if(preview&&ev.type!=='pointercancel')setRegion(...preview);else drawPlaylist();
   });
  }else{
   let destination=snapped;
   songSeek(snapped);
   drag(e,ev=>{destination=plSnap(clipPoint(ev).t);},()=>{
    if(destination!==snapped)songSeek(destination);
   });
  }
  return;
 }
 if(a.tool==='Move'){if(e.button===0)moveView(e,plX,plY);return;}
 const hit=clipAt(pt),many=copies(e),mark=()=>{a.track=pt.track;a.caret=snapped;markTrack();};
 const p=patternById(a.pattern),start=Math.floor(pt.t/grid)*grid;
 const place=x=>{
  if(x<0||pl.clips.some(c=>c.start===x&&c.track===pt.track))return;
  const clip=patternClip(p,pt.track,x);
  pl.clips.push(clip);a.selected.add(clip.id);
 };
 if(!hit&&a.tool==='Draw'&&e.button===0&&!e.shiftKey&&!many){
  moveView(e,plX,plY,()=>{mark();a.selected.clear();place(start);editPlaylist('Paint pattern clips',()=>{});});return;
 }
 mark();
 if(erases(e)||a.tool==='Erase'){
  const erase=point=>{
   const c=clipAt(point);
   if(!c)return;
   pl.clips.splice(pl.clips.indexOf(c),1);a.selected.delete(c.id);drawPlaylist();
  };
  erase(pt);drag(e,ev=>erase(clipPoint(ev)),()=>editPlaylist('Erase clips',()=>{}));return;
 }
 if(a.tool==='Split'){if(hit)splitClip(hit,snapped);return;}
 if(!hit&&(a.tool==='Select'||e.shiftKey)){
  const initial=e.shiftKey?[...a.selected]:[];a.selected=new Set(initial);drawPlaylist();
  drag(e,ev=>{
   const end=clipPoint(ev);a.box={x:pt.x,y:pt.y,width:end.x-pt.x,height:end.y-pt.y};
   const matches=pl.clips.filter(c=>c.track>=Math.min(pt.track,end.track)&&c.track<=Math.max(pt.track,end.track)&&
    c.start<Math.max(pt.t,end.t)&&c.start+clipSpan(c)>Math.min(pt.t,end.t));
   a.selected=new Set([...initial,...matches.map(c=>c.id)]);drawPlaylist();
  },()=>{a.box=null;drawPlaylist();});return;
 }
 if(!hit){
  a.selected.clear();place(start);drawPlaylist();
  drag(e,ev=>{
   const t=clipPoint(ev).t;
   const count=clamp(Math.trunc((t-start)/p.length),-limits.PAINT_LIMIT,limits.PAINT_LIMIT);
   for(let i=1;i<=Math.abs(count);i++)place(start+Math.sign(count)*p.length*i);
   drawPlaylist();
  },()=>editPlaylist('Paint pattern clips',()=>{}));return;
 }
 if(e.shiftKey){
  if(a.selected.has(hit.id))a.selected.delete(hit.id);else a.selected.add(hit.id);
  drawPlaylist();return;
 }
 if(!a.selected.has(hit.id))a.selected=new Set([hit.id]);
 const resize=!copies(e)&&pt.x>=songX(hit.start+clipSpan(hit))-Math.min(9,clipSpan(hit)*a.px*.33);
 let targets=placed(),copy=copies(e);
 const original=structuredClone(targets);
 const lo=Math.min(...targets.map(c=>c.track)),hi=Math.max(...targets.map(c=>c.track)),early=Math.min(...targets.map(c=>c.start));
 let changed=false,moved=false,far=0;
 // Alt moves freely. A pattern clip begins on a step, so a selection with one goes in sixteenths.
 const free=targets.some(c=>c.type==='pattern')?1:0;
 drawPlaylist();
 drag(e,ev=>{
  const end=clipPoint(ev);
  if(!changed&&Math.abs(end.x-pt.x)+Math.abs(end.y-pt.y)<3)return;
  changed=true;
  if(resize){
   const at=!ev.altKey?plSnap(end.t):hit.type==='pattern'?Math.round(end.t):end.t,span=Math.max(1,at-hit.start);
   if(hit.type==='audio'){
    const duration=library.item(hit.sampleId)?.duration||hit.offset+hit.length;
    hit.length=Math.min(duration-hit.offset,span*sourceStep(hit));
   }else{
    if(hit.type==='automation'){
     const before=original.find(c=>c.id===hit.id);
     hit.points=before.points.map(p=>({...p,step:p.step/before.length*span}));
    }
    hit.length=span;
   }
  }else{
   if(copy){
    targets=copyRun(original);pl.clips.push(...targets);
    a.selected=new Set(targets.map(c=>c.id));copy=false;
   }
   const unit=ev.altKey?free:grid,by=end.t-pt.t,dx=unit?Math.max(-Math.floor(early),Math.round(by/unit)*unit):Math.max(-early,by),dy=clamp(end.track-pt.track,-lo,limits.TRACKS-1-hi);
   if(dx||dy)moved=true;far=Math.max(far,Math.abs(end.x-pt.x));
   detachMoved(pl.clips,a.selected);
   targets.forEach((c,i)=>{c.start=original[i].start+dx;c.track=original[i].track+dy;});
  }
  drawPlaylist();
 },()=>{
  if(changed)editPlaylist(resize?'Resize clip':copies(e)?'Copy clips':'Move clips',()=>{});
  // A clip that did not follow the mouse looks stuck. Say why.
  if(far>=6&&!moved&&!copies(e)&&grid>free)toast('Snap is on '+$('clipSnap').selectedOptions[0].text+'. Hold Alt to move freely, or choose a smaller Snap.');
 });
}
function clipTempoEditor(c){
 const clips=(c&&!arrangement.selected.has(c.id)?[c]:placed()).filter(x=>x.type==='audio');
 if(!clips.length)return;
 const first=clips[0];
 const box=modal('Clip tempo · '+(clips.length===1?first.name:clips.length+' audio clips'));
 const sync=field(box,'Sync to project tempo · changes the pitch too',el('input'));sync.type='checkbox';sync.checked=clips.every(x=>x.syncTempo);
 sync.indeterminate=!sync.checked&&clips.some(x=>x.syncTempo);
 const bpm=field(box,'Original BPM',el('input'));bpm.type='number';bpm.min=limits.TEMPO_MIN;bpm.max=limits.TEMPO_MAX;bpm.step=.1;
 bpm.value=first.sourceBpm;
 const summary=el('p','infoLine'),warning=el('p','warning');
 function refresh(){
  const rates=clips.map(clip=>clipRate(clip)),rate=rates[0],pitch=12*Math.log2(rate);
  summary.textContent='Project '+Project.tempo+' BPM · '+(rates.every(v=>v===rate)?rate.toFixed(3)+'× speed · '+(pitch>0?'+':'')+pitch.toFixed(2)+' semitones':'Mixed speeds');
  const count=clips.filter(x=>clipRate(x)!==requestedRate(x)).length;
  warning.hidden=!count;
  warning.textContent=count?'Speed limited to 0.5–2× for '+count+' clip(s). These clips cannot follow the requested tempo exactly.':'';
 }
 sync.onchange=()=>{editPlaylist('Toggle audio tempo sync',()=>clips.forEach(x=>x.syncTempo=sync.checked));refresh();};
 songField(bpm,()=>first.sourceBpm).onchange=()=>{
  const n=Number.isFinite(bpm.valueAsNumber)?clamp(Math.round(bpm.valueAsNumber*10)/10,limits.TEMPO_MIN,limits.TEMPO_MAX):first.sourceBpm;
  editPlaylist('Change original clip tempo',()=>clips.forEach(x=>x.sourceBpm=n));bpm.value=n;refresh();
 };
 if(clips.some(x=>x.sourceBpm!==first.sourceBpm))box.append(el('p','infoLine','Multiple original tempos. The first is shown. Changing it updates every selected audio clip.'));
 box.append(summary,warning,el('p','infoLine','Type the tempo of the recording under Original BPM. With Sync on, the clip plays faster or slower to fit the song. Its pitch changes with the speed, like a record: twice as fast is one octave higher.'));
 refresh();actionButton('Done',()=>{});
}
let plObserver;

function installPlaylist(){
 songCanvas.repaint=drawPlaylist;
 songCanvas.onpointerdown=playlistGesture;
 // Without this the middle button starts the browser's own scrolling.
 songCanvas.onmousedown=e=>{if(e.button===1)e.preventDefault();};
 songCanvas.onpointermove=e=>{
  if(e.buttons)return;
  const pt=clipPoint(e),c=clipAt(pt);
  songCanvas.style.cursor=pt.y<arrangement.top?(e.shiftKey?'ew-resize':'pointer'):
   arrangement.tool==='Move'?'grab':arrangement.tool==='Erase'?'not-allowed':!c||arrangement.tool==='Split'?'crosshair':
   pt.x>=songX(c.start+clipSpan(c))-9?'ew-resize':'move';
 };
 $('clipTempo').onclick=()=>clipTempoEditor();$('clipTakes').onclick=()=>takesWindow();$('clipTune').onclick=()=>tuneWindow();
 $('clipChop').onclick=()=>{const clip=placed().find(c=>c.type==='audio'),item=clip&&library.item(clip.sampleId);if(item)chopWindow(item,clip);};
 $('clipStretch').onclick=()=>{const clip=placed().find(c=>c.type==='audio'),item=clip&&library.item(clip.sampleId);if(item)stretchWindow(item,clip);};$('clipFit').onclick=()=>fitAll();
 songCanvas.ondblclick=e=>{
  const pt=clipPoint(e);
  if(pt.y<arrangement.top)return;
  const c=clipAt(pt);
  if(c?.type==='automation'&&arrangement.tool!=='Split'){automationEditor(c);return;}
  if(c?.type==='audio'&&arrangement.tool!=='Split'){if(c.takes)takesWindow(c);else clipTempoEditor(c);return;}
  if(c?.type==='pattern'&&arrangement.tool!=='Split'){pickPattern(c.patternId);openRoll();}
 };
 $('songStage').addEventListener('wheel',e=>{
  e.preventDefault();
  if(copies(e)){zoomSong(1.25**wheelDelta(e),Math.max(0,e.clientX-songCanvas.getBoundingClientRect().left));return;}
  const unit=e.deltaMode===1?18:e.deltaMode===2?songCanvas.clientHeight:1;
  if(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))plX.scrollLeft+=(e.deltaX||e.deltaY)*unit;
  else plY.scrollTop+=e.deltaY*unit;
 },{passive:false});
 songCanvas.ondragover=e=>{
  if(!e.dataTransfer.types.includes('application/x-clankerstudio-sample'))return;
  e.stopPropagation();e.preventDefault();e.dataTransfer.dropEffect='copy';
  const pt=clipPoint(e);arrangement.drop={track:pt.track,t:plSnap(pt.t)};drawPlaylist();
 };
 songCanvas.ondragleave=()=>{arrangement.drop=null;drawPlaylist();};
 songCanvas.ondrop=safe(async e=>{
  const id=e.dataTransfer.getData('application/x-clankerstudio-sample');
  if(!id)return;
  e.preventDefault();e.stopPropagation();
  const pt=clipPoint(e);arrangement.drop=null;clearDrop();await addAudioClip(id,pt.track,plSnap(pt.t));
 });
 plX.onscroll=()=>{
  if(plX.scrollLeft+plX.clientWidth>plX.scrollWidth-5)plX.firstChild.style.width=plX.scrollWidth+Math.max(500,barSize()*arrangement.px*4)+'px';
  drawPlaylist();
 };
 plY.onscroll=drawPlaylist;
 plObserver=new ResizeObserver(()=>layoutPlaylist(true));
 plObserver.observe($('plView'));
 $('clipPattern').onchange=e=>{
  arrangement.pattern=Number(e.target.value);
  engine.change(()=>Project.pattern=arrangement.pattern,Project.mode==='pat');syncDirty();
  renderRack();layoutPlaylist();plTool('Draw');e.target.blur();
 };
 $('clipPatterns').onclick=()=>patternTools(true);
 $('viewPlaylist').onclick=()=>playlistVisible(!arrangement.visible||dock.mode!=='single');
 $('closePlaylist').onclick=()=>playlistVisible(false);
 $('plFit').onclick=()=>{arrangement.fit=true;plX.scrollLeft=0;layoutPlaylist();};
 $('plZoomIn').onclick=()=>zoomSong(1.25);
 $('plZoomOut').onclick=()=>zoomSong(.8);
 $('clearRegion').onclick=()=>editPlaylist('Clear loop region',()=>{Project.playlist.useRegion=false;},true);
 $('regionBtn').onclick=()=>editPlaylist('Toggle loop region',()=>{
  const pl=Project.playlist;
  if(!(pl.useRegion&&Project.loop)&&pl.region[1]-pl.region[0]<beatSize()){toast('Shift-drag at least one beat on the ruler.');return;}
  pl.useRegion=!(pl.useRegion&&Project.loop);if(pl.useRegion)Project.loop=true;
 },true);
 $('regionSet').onclick=()=>{
  const clips=placed();
  if(clips.length)setRegion(Math.floor(Math.min(...clips.map(c=>c.start))),Math.ceil(Math.max(...clips.map(c=>c.start+clipSpan(c)))));
  else setRegion(0,songLength());
 };
 for(const name of ['Draw','Select','Split','Erase','Move'])$('clip'+name).onclick=()=>plTool(name);
 $('clipActions').onclick=()=>popup($('clipActions'),[
  [keyNames('Select all   Ctrl+A'),selectClips],[keyNames('Copy   Ctrl+C'),copyClips],[keyNames('Paste   Ctrl+V'),pasteClips],
  [keyNames('Duplicate   Ctrl+D'),duplicateClips],[keyNames('Repeat   Ctrl+B'),duplicateClips],['Delete   Del',deleteClips,'danger'],['Voice settings',voiceSettings]
 ]);
 plTool('Draw');
}

export {addAudioClip,arrangement,copyClips,deleteClips,drawPlaylist,drawSongHead,duplicateClips,
 editPlaylist,installPlaylist,layoutPlaylist,putInTimeline,moveTool,pasteClips,placed,plGrid,plTool,plX,plY,playlistVisible,
 selectClips,setRegion,songCanvas,songPosition,songSeek,songX,songY,splitClip,trackDialog,
 zoomSong};
