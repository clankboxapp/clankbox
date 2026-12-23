import {canvasFont,channelColors,colors,sizes,textOn} from '../theme.js';
import {clamp} from '../core/math.js';
import {effectTarget} from '../core/automation.js';
import {effectTypes} from '../plugins.js';
import {engine} from '../engine/audio-engine.js';
import {commitEdit} from './history.js';
import {btn,el,options,tabColor,toggle,tint} from './dom.js';
import {drag,fieldControl,popup,tip} from './controls.js';

// The seven-band panel. The graph tokens and the rows below it edit the same
// slot values, so either one can be used on its own.
const SPAN=48,BANDS=7;
const graphHz=t=>20*1000**t,graphX=hz=>Math.log10(hz/20)/3;
const hasLevel=type=>['Low shelf','Peak','High shelf'].includes(type);
const hasSlope=type=>['Low-pass','Band-pass','High-pass'].includes(type);
const hzText=v=>v>=1000?(v/1000).toFixed(2)+' kHz':Math.round(v)+' Hz';
const dbText=v=>(v>0?'+':'')+v.toFixed(1)+' dB';
// Bandwidth in octaves of a section with quality factor q, and its inverse.
const octaves=q=>2*Math.asinh(1/(2*q))/Math.LN2;
const quality=width=>1/(2*Math.sinh(width*Math.LN2/2));
const tokenColor=k=>Object.values(channelColors)[[0,2,3,5,7,9,10][k]];

function eqPanel(panel,fx,edit){
 const defs=effectTypes.eq7.params,values=fx.values,rows=el('div','fxParams seven'),bands=[];
 const canvas=el('canvas');canvas.id='eqCurve';canvas.classList.add('tall');canvas.dataset.wheel='band';
 canvas.title='Drag a numbered band for frequency and level • Wheel changes its width • Right-click for its type • Shift-click to solo • Alt-click or double-click to reset';
 const set=(key,v)=>{values[key]=v;engine.mixer.sync();};
 const soloed=k=>values.solo==='Band '+(k+1);
 const solo=k=>edit((soloed(k)?'Unsolo':'Solo')+' EQ band '+(k+1),()=>values.solo=soloed(k)?'None':'Band '+(k+1));
 const setType=(k,type)=>edit('Set EQ band '+(k+1)+' to '+type,()=>values['b'+k+'Type']=type);
 const reset=k=>edit('Reset EQ band '+(k+1),()=>{
  for(const key of Object.keys(defs))if(key.startsWith('b'+k))values[key]=defs[key].default;
  if(soloed(k))values.solo='None';
 });
 const names=el('div','eqBand eqNames');names.setAttribute('aria-hidden','true');
 names.append(...['','Type','Freq.','Level','Width','Slope'].map(text=>el('span','caps',text)));rows.append(names);
 for(let k=0;k<BANDS;k++){
  const id='b'+k,type=values[id+'Type'],row=el('div','eqBand');
  row.classList.toggle('dim',type==='Off'||(values.solo!=='None'&&!soloed(k)));
  tint(row,tokenColor(k));
  const head=el('div','eqHead'),pick=el('select');tabColor(row,tokenColor(k));
  const number=btn(String(k+1),(soloed(k)?'Play all bands again':'Solo band '+(k+1)+' • Mutes the other bands'),()=>solo(k),'eqSolo');
  toggle(number,soloed(k));
  options(pick,defs[id+'Type'].options.map(v=>[v,v]),type);
  pick.title='Band '+(k+1)+' type • Choose what this band does to the sound';pick.setAttribute('aria-label',defs[id+'Type'].label);
  pick.onchange=()=>setType(k,pick.value);head.append(number,pick);row.append(head);
  const add=(key,caption,config)=>{
   const cell=el('div','control'),spec=defs[id+key];
   const control=fieldControl(cell,{label:spec.label,min:spec.min,max:spec.max,step:spec.step,scale:spec.scale,reset:spec.default,
    get:()=>values[id+key],set:v=>set(id+key,v),action:'Adjust '+spec.label.toLowerCase(),target:effectTarget(fx,id+key),...config});
   cell.querySelector('.caps').textContent=caption;row.append(cell);return control;
  };
  const q=defs[id+'Q'],near=(a,b)=>Number(a.toPrecision(3))===Number(b.toPrecision(3)),normal=octaves(q.default);
  const band={
   hz:add('Hz','Freq.',{format:hzText}),
   level:add('Gain','Level',{format:dbText,help:hasLevel(type)?undefined:'Shelves and peaks only. This type ignores it'}),
   width:add('Q','Width',{min:.12,max:Number(octaves(q.min).toFixed(2)),step:.01,scale:'log',reset:normal,
    get:()=>octaves(values[id+'Q']),format:v=>v.toFixed(2)+' oct',
    // Rounding the display must not move a band off its exact default.
    set:v=>set(id+'Q',near(v,normal)?q.default:clamp(Number(quality(v).toFixed(4)),q.min,q.max))})
  };
  band.level.closest('.control').classList.toggle('unused',!hasLevel(type));
  const slope=el('select');slope.title='Band '+(k+1)+' slope • '+(hasSlope(type)?'How steeply the sound falls away':'Pass types only');
  slope.setAttribute('aria-label',defs[id+'Slope'].label);slope.disabled=!hasSlope(type);
  options(slope,defs[id+'Slope'].options.map(v=>[v,v.replace('/oct','')]),values[id+'Slope']);
  slope.onchange=()=>edit('Change EQ band '+(k+1)+' slope',()=>values[id+'Slope']=slope.value,false);
  const last=el('div','control');last.append(el('span','caps','Slope'),slope);row.append(last);
  bands.push(band);rows.append(row);
 }
 const place=k=>[graphX(values['b'+k+'Hz']),hasLevel(values['b'+k+'Type'])?.5-values['b'+k+'Gain']/SPAN:.5];
 function hit(e){
  const box=canvas.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top;
  let best=17,found=-1;
  for(let k=0;k<BANDS;k++){
   const [a,b]=place(k),d=Math.hypot(x-a*box.width,y-b*box.height);
   if(d<=best){best=d;found=k;}
  }
  return found;
 }
 canvas.wheelSpec=e=>{
  const k=hit(e);
  return k<0?null:{...bands[k].width.wheelSpec,identity:'eq'+fx.id+'/'+k};
 };
 canvas.onpointerdown=e=>{
  const k=e.button===0?hit(e):-1;
  if(k<0)return;
  e.preventDefault();e.stopPropagation();
  if(e.altKey){reset(k);return;}
  const box=canvas.getBoundingClientRect(),id='b'+k,shifted=e.shiftKey;
  let [x,y]=place(k),px=e.clientX,py=e.clientY,moved=false;
  drag(e,ev=>{
   if(!moved&&Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<3)return;
   moved=true;
   const fine=ev.shiftKey?.15:1;
   x=clamp(x+(ev.clientX-px)*fine/box.width,0,1);y=clamp(y+(ev.clientY-py)*fine/box.height,.5-18/SPAN,.5+18/SPAN);
   px=ev.clientX;py=ev.clientY;
   bands[k].hz.wheelSpec.update(graphHz(x));
   if(hasLevel(values[id+'Type']))bands[k].level.wheelSpec.update((.5-y)*SPAN);
   tip(ev,'Band '+(k+1)+'  '+hzText(values[id+'Hz'])+(hasLevel(values[id+'Type'])?'  '+dbText(values[id+'Gain']):''));
  },()=>{
   if(moved)commitEdit('Move EQ band '+(k+1));
   else if(shifted)solo(k);
  });
 };
 canvas.ondblclick=e=>{const k=hit(e);if(k>=0)reset(k);};
 canvas.oncontextmenu=e=>{
  e.preventDefault();e.stopPropagation();
  const k=hit(e);
  if(k<0)return;
  popup(e,['Band '+(k+1)+' type',...defs['b'+k+'Type'].options.map(type=>type===values['b'+k+'Type']?['✓ '+type,()=>setType(k,type),'on']:[type,()=>setType(k,type)]),
   [soloed(k)?'Unsolo band':'Solo band',()=>solo(k)],['Reset band',()=>reset(k)]]);
 };
 canvas.tokens=(g,w,h)=>{
  g.font=canvasFont(sizes.textSmall,700);g.textAlign='center';
  for(let k=0;k<BANDS;k++){
   const [x,y]=place(k),off=values['b'+k+'Type']==='Off'||(values.solo!=='None'&&!soloed(k));
   g.globalAlpha=off?.35:1;g.fillStyle=tokenColor(k);
   // A can with its lid. The soloed one has a white edge.
   const left=x*w-9,top=clamp(y*h-12,0,h-24);
   g.beginPath();g.roundRect(left,top,18,24,4);g.fill();
   g.fillStyle=colors.can;g.fillRect(left+3,top,12,4);
   g.strokeStyle=soloed(k)?colors.text:colors.ink;g.lineWidth=soloed(k)?2.5:1.5;g.beginPath();g.roundRect(left,top,18,24,4);g.stroke();
   g.fillStyle=textOn(tokenColor(k));g.fillText(String(k+1),x*w,top+18);
  }
  g.globalAlpha=1;g.textAlign='start';
 };
 panel.append(canvas,rows);
}
export {eqPanel,octaves};
