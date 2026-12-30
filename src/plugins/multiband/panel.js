import {canvasFont,channelColors,colors,fade,sizes} from '../../theme.js';
import {clamp} from '../../core/math.js';
import {effectTarget} from '../../core/automation.js';
import {toolsFor} from '../../core/stretch.js';
import {engine} from '../../engine/audio-engine.js';
import {btn,canvas2d,el,tabColor,tint,toggle} from '../../ui/dom.js';
import {drag,fieldControl,tip} from '../../ui/controls.js';
import {commitEdit} from '../../ui/history.js';
import multiband,{BANDS} from './plugin.js';

const COLORS=[channelColors.tangerine,channelColors.mint,channelColors.grape],FLOOR=-60,NEAR=9;
const xOf=hz=>Math.log10(hz/20)/3,hzOf=x=>20*1000**x,yOf=level=>clamp(level/FLOOR,0,1);
const hzText=v=>v>=1000?(v/1000).toFixed(2)+' kHz':Math.round(v)+' Hz',dbText=v=>(v>0?'+':'')+v.toFixed(1)+' dB',msText=v=>Number(v.toPrecision(3))+' ms';
const loud=x=>20*Math.log10(Math.max(1e-6,x));
// The picture shows what comes out, the two borders, and for each band its threshold, its level and how much it is pressed.
export default function multibandPanel(panel,fx,edit){
 const v=fx.values,defs=multiband.params,knobs={},canvas=el('canvas','bandPicture');
 canvas.title='Drag a border sideways, or the line of a band up and down for its threshold • Double-click a line to reset it';canvas.setAttribute('role','img');
 canvas.setAttribute('aria-label','Sound after the effect, with three bands. The knobs below change the same things.');
 const put=(key,x)=>{v[key]=x;engine.mixer.sync();paint();};
 const knob=(parent,key,caption,format)=>{
  const {label,help,min,max,step,scale,default:reset}=defs[key],cell=el('div','control');parent.append(cell);
  knobs[key]=fieldControl(cell,{label,help,caption,min,max,step,scale,reset,format,get:()=>v[key],set:x=>put(key,x),action:'Adjust Multiband '+label.toLowerCase(),
   target:multiband.automated.includes(key)?effectTarget(fx,key):null});
 };
 const rows=el('div','fxParams bandRows'),names=el('div','bandRow bandNames');names.setAttribute('aria-hidden','true');
 names.append(...['','','Thresh.','Ratio','Attack','Release','Gain'].map(t=>el('span','caps',t)));rows.append(names);
 const quiet=k=>v[BANDS[k][0]+'Mute']==='On'||(BANDS.some(([b])=>v[b+'Solo']==='On')&&v[BANDS[k][0]+'Solo']!=='On');
 BANDS.forEach(([key,label],k)=>{
  const row=el('div','bandRow');tint(row,COLORS[k]);tabColor(row,COLORS[k]);row.classList.toggle('dim',quiet(k));
  const flip=(what,text,title)=>{const on=v[key+what]==='On',b=btn(text,title,()=>edit((on?'Un':'')+what.toLowerCase()+' '+label.toLowerCase()+' band',()=>v[key+what]=on?'Off':'On'),'bandSwitch');b.setAttribute('aria-label',label+' '+what.toLowerCase());toggle(b,on);return b;};
  const pair=el('span','bandPair');pair.append(flip('Solo','S','Hear only this band'),flip('Mute','M','Silence this band'));row.append(el('strong','',label),pair);
  knob(row,key+'Threshold','Threshold',x=>x.toFixed(1));knob(row,key+'Ratio','Ratio',x=>x.toFixed(1)+':1');knob(row,key+'Attack','Attack',msText);knob(row,key+'Release','Release',msText);knob(row,key+'Gain','Gain',x=>(x>0?'+':'')+x.toFixed(1));
  rows.append(row);
 });
 const last=el('div','fxParams bandLast');knob(last,'low','Low border',hzText);knob(last,'high','High border',hzText);knob(last,'loudness','Loudness',dbText);knob(last,'ceiling','Ceiling',x=>x<0?dbText(x):'Off');
 panel.append(canvas,rows,last);
 const {window,fft}=toolsFor(2048),re=new Float64Array(2048),im=new Float64Array(2048),line=new Float32Array(160).fill(FLOOR);
 const cut=[0,0,0],top=[FLOOR,FLOOR,FLOOR];let limit=0,seen=null;
 const edges=()=>[0,xOf(v.low),xOf(v.high),1];
 function listen(stats){
  for(let i=0;i<2048;i++){re[i]=stats.picture[i]*window[i];im[i]=0;}fft(re,im);
  const rate=engine.ctx.sampleRate;
  for(let i=0;i<line.length;i++){
   // Every column holds the strongest tone within it, lifted by 3 dB an octave, so that a finished mix looks level.
   const a=hzOf(i/line.length)*2048/rate,b=Math.max(a+1,hzOf((i+1)/line.length)*2048/rate);let most=0;
   for(let j=Math.max(1,Math.floor(a));j<b&&j<1024;j++)most=Math.max(most,re[j]*re[j]+im[j]*im[j]);
   const now=10*Math.log10(most/262144+1e-12)+3*Math.log2(Math.max(1,a)*rate/2048/1000)+6;line[i]=Math.max(now,line[i]-1.6);
  }
  for(let k=0;k<3;k++){cut[k]=Math.max(stats.cut[k],cut[k]*.86);top[k]=Math.max(loud(stats.top[k]),top[k]-1.6);}
  limit=Math.max(stats.limit,limit*.86);
 }
 function paint(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w)return;
  const g=canvas2d(canvas,w,h),e=edges();g.font=canvasFont(sizes.textSmall,700);
  const words=(text,x,y,align)=>{g.textAlign=align;g.lineWidth=3;g.strokeStyle=colors.night;g.strokeText(text,x,y);g.fillStyle=colors.text;g.fillText(text,x,y);};
  for(let k=0;k<3;k++){
   const a=e[k]*w,b=e[k+1]*w,off=quiet(k);g.globalAlpha=off?.3:1;
   g.fillStyle=fade(COLORS[k],.12);g.fillRect(a,0,b-a,h);
   g.fillStyle=fade(COLORS[k],.75);const y=yOf(top[k])*h;g.fillRect(b-6,y,3,h-y);
   // What is taken away hangs from the top.
   const taken=clamp(cut[k]/24,0,1)*h;g.fillStyle=fade(COLORS[k],.3);g.fillRect(a+1,0,b-a-2,taken);if(taken>1){g.fillStyle=COLORS[k];g.fillRect(a+1,taken-2,b-a-2,2);}
  }
  g.globalAlpha=1;g.beginPath();g.moveTo(0,h);for(let i=0;i<line.length;i++)g.lineTo((i+.5)/line.length*w,yOf(line[i])*h);g.lineTo(w,h);g.closePath();
  g.fillStyle=fade(colors.text,.14);g.fill();g.strokeStyle=fade(colors.text,.8);g.lineWidth=1.5;g.stroke();
  for(let k=0;k<3;k++){
   const a=e[k]*w,b=e[k+1]*w,y=clamp(yOf(v[BANDS[k][0]+'Threshold'])*h,1,h-1);g.strokeStyle=COLORS[k];g.lineWidth=2;g.setLineDash([5,3]);g.beginPath();g.moveTo(a+2,y);g.lineTo(b-2,y);g.stroke();g.setLineDash([]);
   if(cut[k]>=.05&&b-a>48)words('−'+cut[k].toFixed(1)+' dB',(a+b)/2,h-6,'center');
  }
  for(const x of [e[1]*w,e[2]*w]){g.fillStyle=colors.text;g.fillRect(x-1,0,2,h);g.beginPath();g.roundRect(x-4,h/2-9,8,18,3);g.fill();}
  if(limit>=.05)words('Limiter −'+limit.toFixed(1)+' dB',w-10,13,'right');
  g.textAlign='start';
 }
 const hit=e=>{
  const box=canvas.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top,at=edges().map(t=>t*box.width);
  const near=[1,2].filter(i=>Math.abs(x-at[i])<=NEAR).sort((a,b)=>Math.abs(x-at[a])-Math.abs(x-at[b]))[0];if(near)return near===1?'low':'high';
  const k=x<at[1]?0:x<at[2]?1:2,key=BANDS[k][0]+'Threshold';return Math.abs(y-yOf(v[key])*box.height)<=NEAR?key:null;
 };
 canvas.onpointermove=e=>{const on=hit(e);canvas.style.cursor=!on?'':on in {low:1,high:1}?'ew-resize':'ns-resize';};
 canvas.onpointerdown=e=>{
  const key=e.button===0?hit(e):null;if(!key)return;e.preventDefault();e.stopPropagation();
  const box=canvas.getBoundingClientRect(),border=key==='low'||key==='high',{min,max,step}=defs[key];let moved=false,px=e.clientX,py=e.clientY,x=xOf(v[key]),y=v[key]/FLOOR;
  drag(e,ev=>{
   if(!moved&&Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<3)return;moved=true;const fine=ev.shiftKey?.15:1;
   x+=(ev.clientX-px)*fine/box.width;y+=(ev.clientY-py)*fine/box.height;px=ev.clientX;py=ev.clientY;
   const to=border?hzOf(x):y*FLOOR;put(key,clamp(Number((Math.round(to/step)*step).toFixed(3)),min,max));knobs[key].refresh();
   tip(ev,defs[key].label+'  '+(border?hzText:dbText)(v[key]));
  },()=>{if(moved)commitEdit('Adjust Multiband '+defs[key].label.toLowerCase());});
 };
 canvas.ondblclick=e=>{const key=hit(e);if(!key||v[key]===defs[key].default)return;put(key,defs[key].default);knobs[key].refresh();commitEdit('Reset Multiband '+defs[key].label.toLowerCase());};
 // Asked for in every picture while the panel is open.
 panel.live=stats=>{if(stats?.picture&&stats!==seen){seen=stats;listen(stats);}paint();};
}
