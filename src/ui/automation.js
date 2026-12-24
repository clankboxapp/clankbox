import {colors} from '../theme.js';
import * as limits from '../core/limits.js';
import {clamp} from '../core/math.js';
import {Project,barSize,newId} from '../core/project.js';
import {$,btn,canvas2d,el,options,pct,toast} from './dom.js';
import {parseEntry} from '../core/value-entry.js';
import {actionButton,drag,editable,flushWheel,modal} from './controls.js';
import {arrangement,drawPlaylist,editPlaylist,plGrid,plTool,playlistVisible,songCanvas,
 songPosition,songX,songY} from './playlist.js';
import {newAutomation,targetInfo} from '../core/automation.js';
import {clipSpan} from '../core/clips.js';

const targetLabel=t=>(t.pluginId||t.kind)+' #'+t.id+' · '+t.key;
function createAutomation(target){
 flushWheel();
 const info=targetInfo(target,Project);
 if(!info){toast('This parameter is unavailable.');return;}
 const start=clamp(songPosition(),0,limits.SONG_LIMIT),length=barSize(),pl=Project.playlist;
 const available=i=>!pl.clips.some(c=>c.track===i&&c.start<start+length&&c.start+clipSpan(c)>start);
 const free=pl.tracks.findIndex((track,i)=>available(i)&&!track.mute);
 const track=free<0?arrangement.track:free;
 const clip=newAutomation(newId(),target,track,start,length,info.axis.unit(info.value));
 if($('dialog').open)$('dialog').close();
 editPlaylist('Create automation clip',()=>{
  pl.clips.push(clip);arrangement.selected=new Set([clip.id]);arrangement.track=track;
 });
 playlistVisible(true);plTool('Draw');
 // The view stays where it is, so a clip outside it says where to look.
 const seen=songX(start)>=0&&songX(start)<songCanvas.clientWidth-8&&songY(track)>=arrangement.top&&songY(track)+arrangement.h<=songCanvas.clientHeight;
 drawPlaylist();toast('Automation · '+info.label+' · '+(seen?'':'Bar '+(Math.floor(start/barSize())+1)+' on '+pl.tracks[track].name+', outside the view · ')+'Double-click the clip to edit');
}
function drawAutomation(g,clip,x,y,w,h,color,selected=-1){
 const X=p=>x+w*p.step/clip.length,Y=p=>y+h*(1-p.value);
 const points=clip.points;
 g.save();g.strokeStyle=color;g.lineWidth=selected<0?1.6:2;
 g.beginPath();g.moveTo(x,Y(points[0]));
 for(const [i,p] of points.entries()){
  if(points[i-1]?.curve==='hold')g.lineTo(X(p),Y(points[i-1]));
  g.lineTo(X(p),Y(p));
 }
 g.lineTo(x+w,Y(points.at(-1)));g.stroke();
 for(const [i,p] of points.entries()){
  g.fillStyle=i===selected?colors.text:color;
  g.beginPath();g.arc(X(p),Y(p),selected<0?2:i===selected?6:4,0,Math.PI*2);g.fill();
 }
 g.restore();
}
function automationEditor(clip){
 const dialog=$('dialog'),box=modal('Automation'),canvas=el('canvas'),tools=el('div','flex');
 dialog.classList.add('automation');canvas.id='laneCanvas';
 canvas.title='Click to add · Drag to move · Shift for fine movement · Right-click to remove';
 const status=el('output','grow'),curve=btn('','Toggle the segment after the selected point',()=>{
  const p=clip.points[index];p.curve=p.curve==='hold'?'linear':'hold';finish('Change automation curve');
 });
 const snap=el('select');snap.title='Point snap in song steps';
 options(snap,[['grid','Timeline snap'],['1','1/16'],['0.5','1/32'],['0','Free']],'1');
 const level=el('output');
 editable(level,{label:'point value',range:'the control’s own range',text:()=>level.dataset.value,render:()=>{level.textContent='';draw();},enter:typed=>{
  const info=targetInfo(clip.target,Project),unit=info?.spec.unit||'';
  const parsed=parseEntry(info?typed.replace(unit,''):typed,info?unit==='Hz'?'hz':'':'%',info?info.spec.min:0,info?info.spec.max:1);
  if(!parsed)return false;
  clip.points[index].value=clamp(info?info.axis.unit(parsed.value):parsed.value,0,1);
  if(parsed.clamped)toast('Clamped to the range of this control');
  finish('Type automation value');return true;
 }});
 status.id='laneValue';curve.id='laneCurve';tools.append(status,snap,curve);
 box.append(tools,canvas,el('p','infoLine',canvas.title+'. Select the left point to toggle its outgoing segment. Each clip holds ' +limits.POINTS_MIN+'–'+limits.POINTS_MAX+' points.'));
 const idle=targetInfo(clip.target,Project)?.idle;
 if(idle)box.prepend(el('p','warning','This automation has no effect now. '+idle));
 let index=0;
 const inset=14;
 function draw(){
  const info=targetInfo(clip.target,Project);
  $('dialogTitle').textContent=info?'Automation · '+info.label:'Inactive · '+targetLabel(clip.target);
  index=clamp(index,0,clip.points.length-1);
  const point=clip.points[index],spec=info?.spec;
  const value=info?Number(info.axis.value(point.value).toPrecision(4))+' '+(spec.unit||''):pct(point.value);
  if(!level.querySelector('input')){
   level.textContent=level.dataset.value=value;
   status.replaceChildren('Point '+(index+1)+' / '+clip.points.length+' · Step '+Number(point.step.toFixed(3))+' · ',level);
  }
  curve.disabled=index===clip.points.length-1;
  curve.textContent=curve.disabled?'Last point':point.curve==='linear'?'Segment · Linear':'Segment · Hold';
  const g=canvas2d(canvas),w=canvas.clientWidth-inset*2,h=canvas.clientHeight-inset*2;
  if(w<=0||h<=0)return;
  const step=snap.value==='grid'?plGrid():Number(snap.value)||1;
  const lines=Math.ceil(clip.length/step),stride=Math.max(1,Math.ceil(lines/100));
  g.fillStyle=colors.soft;
  for(let i=0;i<=lines;i+=stride)g.fillRect(inset+i*step/clip.length*w,inset,1,h);
  for(let i=0;i<=4;i++)g.fillRect(inset,inset+h*i/4,w,1);
  drawAutomation(g,clip,inset,inset,w,h,colors.wave,index);
 }
 function finish(label){editPlaylist(label,()=>{});draw();}
 snap.onchange=draw;
 canvas.onpointerdown=e=>{
  if(e.button!==0&&e.button!==2)return;
  e.preventDefault();flushWheel();
  const rect=canvas.getBoundingClientRect(),w=rect.width-2*inset,h=rect.height-2*inset;
  const x=e.clientX-rect.left-inset,y=e.clientY-rect.top-inset,points=clip.points;
  let nearest=11,hit=-1;
  points.forEach((p,i)=>{
   const d=Math.hypot(x-w*p.step/clip.length,y-h*(1-p.value));
   if(d<nearest){nearest=d;hit=i;}
  });
  if(e.button===2){
   if(hit<0)return;
   if(points.length<=limits.POINTS_MIN){toast('Keep at least two automation points.');return;}
   points.splice(hit,1);index=Math.max(0,hit-1);finish('Delete automation point');return;
  }
  const grid=snap.value==='grid'?plGrid():Number(snap.value);
  const snapped=(n,fine)=>clamp(!fine&&grid?Math.round(n/grid)*grid:n,0,clip.length);
  const step=snapped(x/w*clip.length,e.shiftKey);
  if(hit<0)hit=points.findIndex(p=>Math.abs(p.step-step)<1e-7);
  const added=hit<0;
  if(added){
   if(points.length>=limits.POINTS_MAX){toast('Maximum '+limits.POINTS_MAX+' points per clip.');return;}
   hit=points.findIndex(p=>p.step>step);if(hit<0)hit=points.length;
   points.splice(hit,0,{step,value:clamp(1-y/h,0,1),curve:points[hit-1]?.curve||'linear'});
  }
  index=hit;
  const p=points[index],before={...p},epsilon=Math.min(1e-6,clip.length/1000);
  draw();
  drag(e,ev=>{
   const factor=ev.shiftKey?.1:1;
   const next=snapped(before.step+(ev.clientX-e.clientX)*clip.length/w*factor,ev.shiftKey);
   p.step=clamp(next,index?Math.min(before.step,points[index-1].step+epsilon):0,
    index<points.length-1?Math.max(before.step,points[index+1].step-epsilon):clip.length);
   p.value=clamp(before.value+(e.clientY-ev.clientY)*factor/h,0,1);
   draw();drawPlaylist();
  },()=>{
   if(added||p.value!==before.value||p.step!==before.step)finish(added?'Add automation point':'Move automation point');
  });
 };
 dialog.editor={lane:true,refresh(){
  const next=Project.playlist.clips.find(c=>c.id===clip.id);
  if(!next){dialog.close();return;}
  clip=next;draw();
 }};
 canvas.repaint=draw;const observer=new ResizeObserver(draw);observer.observe(canvas);
 dialog.addEventListener('close',()=>{observer.disconnect();dialog.classList.remove('automation');},{once:true});
 actionButton('Done',()=>{});draw();
}

export {automationEditor,createAutomation,drawAutomation,targetLabel};
