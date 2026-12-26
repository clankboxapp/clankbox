import {channelColors,colors,fade} from '../../theme.js';
import {range} from '../../core/math.js';
import {barSize} from '../../core/project.js';
import {effectTarget} from '../../core/automation.js';
import {engine} from '../../engine/audio-engine.js';
import {btn,el,options,tint,toast,toggle} from '../../ui/dom.js';
import {fieldControl,popup} from '../../ui/controls.js';
import {curveView} from '../../ui/curve.js';
import {commitEdit} from '../../ui/history.js';
import {LEVELS,PATTERNS,POINTS,TIMES,lineAt,open,straight} from './curves.js';
import stutter from './plugin.js';

const SVG='http://www.w3.org/2000/svg',same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const nameOf=(list,line)=>Object.keys(list).find(k=>same(list[k],line));
const lineOf=(s,x)=>Math.min(x,lineAt(s,x));
// Which lines a pattern has, in words.
const about=p=>[nameOf(TIMES,p.time)??'Drawn',...(same(p.level,LEVELS.Open)?[]:[nameOf(LEVELS,p.level)??'volume drawn'])].join(', ');
let kept=null;
// Twelve buttons with a small picture of their lines, and the two lines of the chosen one, large.
export default function stutterPanel(panel,fx){
 const v=fx.values,defs=stutter.params,box=el('div','stutter'),row=el('div','stutterPatterns'),refresh=[];
 const current=()=>Math.min(PATTERNS,Math.max(1,Math.round(v.pattern)))-1,pattern=()=>v.patterns[current()];
 const sent=()=>engine.mixer.sync(),show=()=>{for(const f of refresh)f();};
 // The picker of presets shows none any more.
 const edited=()=>{const pick=panel.querySelector('.presetTools select');if(pick)pick.value='';};
 const change=(fn,action)=>{fn();sent();edited();show();if(action)commitEdit(action);};
 const choose=i=>{if(current()!==i)change(()=>v.pattern=i+1,'Choose Stutter pattern '+(i+1));};
 row.setAttribute('role','group');row.setAttribute('aria-label','Patterns');
 range(PATTERNS).forEach(i=>{
  const b=btn('','',()=>choose(i),'stutterPattern'),svg=document.createElementNS(SVG,'svg'),loud=document.createElementNS(SVG,'path'),line=document.createElementNS(SVG,'path');
  svg.setAttribute('viewBox','0 0 32 18');svg.setAttribute('aria-hidden','true');loud.setAttribute('class','loud');line.setAttribute('class','line');svg.append(loud,line);b.append(svg,el('span','',String(i+1)));let drawn=null;
  b.oncontextmenu=e=>{e.preventDefault();popup(e,[['Copy pattern '+(i+1),()=>{kept=structuredClone(v.patterns[i]);toast('Pattern '+(i+1)+' copied.');}],
   ...(kept?[['Paste here',()=>change(()=>v.patterns[i]=structuredClone(kept),'Paste Stutter pattern')]]:[]),['Make it straight',()=>change(()=>v.patterns[i]={time:straight(),level:open()},'Clear Stutter pattern '+(i+1))]]);};
  refresh.push(()=>{
   const p=v.patterns[i];toggle(b,current()===i);if(drawn===p.time&&b.level===p.level)return;drawn=p.time;b.level=p.level;
   const path=(s,at)=>range(49).map(k=>(k?'L':'M')+(k/48*32).toFixed(1)+' '+(17-16*at(s,k/48)).toFixed(1)).join('');
   line.setAttribute('d',path(p.time,lineOf));loud.setAttribute('d',path(p.level,lineAt)+'L32 18L0 18Z');
   b.title='Pattern '+(i+1)+': '+about(p)+' • Click to play it • Right-click to copy or clear it';b.setAttribute('aria-label','Pattern '+(i+1)+', '+about(p));
  });row.append(b);
 });
 const rest=el('p','infoLine');box.append(row,rest);tint(box,channelColors.mint);
 refresh.push(()=>{const p=pattern();rest.hidden=!same(p.time,straight())||!same(p.level,open());rest.textContent='Pattern '+(current()+1)+' lets the sound pass. Choose another one.';});
 const views=[],graph=(key,label,list,css,color,more)=>{
  const head=el('div','stutterHead'),pick=el('select');pick.title='Begin with a ready line';pick.setAttribute('aria-label',label+' of the pattern');
  const put=(s,action)=>change(()=>{pattern()[key]=s;},action);
  pick.onchange=()=>{if(!list[pick.value])return;put(structuredClone(list[pick.value]),'Change '+label.toLowerCase()+' of the pattern');canvas.begin();};
  const canvas=curveView({className:css,color,points:()=>pattern()[key],put,commit:commitEdit,low:0,high:1,most:POINTS,name:label+' of the pattern',
   grid:()=>v.length==='1 bar'?barSize():v.length==='2 bars'?Math.min(64,2*barSize()):16,...more});
  head.append(el('span','caps',label),pick);box.append(head,canvas);views.push(canvas);
  refresh.push(()=>{const now=nameOf(list,pattern()[key]);options(pick,[...(now?[]:[['','Drawn']]),...Object.keys(list).map(k=>[k,k])],now??'');canvas.speak();canvas.repaint();});
 };
 let head=-1;const playhead=(g,X,Y,w,h)=>{if(head<0)return;g.fillStyle=fade(colors.text,.7);g.fillRect(Math.round(X(head)),8,1.5,h-16);};
 graph('time','Time',TIMES,'stutterTime',channelColors.mint,{at:lineOf,tall:x=>x,rise:16,under:(g,X,Y,w,h)=>{
  // Above the straight line is what has not been played yet.
  g.fillStyle=fade(colors.line,.35);g.beginPath();g.moveTo(X(0),Y(0));g.lineTo(X(1),Y(1));g.lineTo(X(0),Y(1));g.closePath();g.fill();
  g.strokeStyle=colors.line;g.setLineDash([3,4]);g.beginPath();g.moveTo(X(0),Y(0));g.lineTo(X(1),Y(1));g.stroke();g.setLineDash([]);playhead(g,X,Y,w,h);
 }});
 graph('level','Volume',LEVELS,'stutterLevel',channelColors.lemon,{at:lineAt,under:playhead});
 const controls=el('div','fxParams stutterKnobs');box.append(controls);
 const control=(key,format,wide)=>{
  const {label,min,max,step,scale,default:reset}=defs[key],cell=el('div','control');controls.append(cell);
  const c=fieldControl(cell,{label,min,max,step,scale,reset,format,get:()=>v[key],set:x=>change(()=>v[key]=x),action:'Adjust Stutter '+label,target:effectTarget(fx,key)});refresh.push(()=>c.refresh());
 };
 control('pattern',x=>String(Math.round(x)));
 const cell=el('div','control choice'),length=el('select');length.title='Length • How much of the song one pattern takes';length.setAttribute('aria-label','Length');
 length.onchange=()=>change(()=>v.length=length.value,'Change Stutter length');refresh.push(()=>options(length,defs.length.options.map(x=>[x,x]),v.length));cell.append(el('span','caps','Length'),length);controls.append(cell);
 control('smooth',x=>Number(x.toPrecision(3))+' ms');
 panel.append(box);
 // Asked for in every picture while the panel is open.
 panel.live=stats=>{const x=stats?.on&&engine.playing?stats.x:-1;if(x===head&&views.every(c=>c.wide===c.clientWidth))return;head=x;for(const c of views){c.wide=c.clientWidth;c.repaint();}};
 show();
}
