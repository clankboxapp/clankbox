import {canvasFont,channelColors,colors} from '../theme.js';
import {instrumentFor} from '../core/registry.js';
import {channelTarget,targetInfo} from '../core/automation.js';
import {Project} from '../core/project.js';
import {clamp} from '../core/math.js';
import {FILTER_TYPES,HARMONICS,LOCKS,OPS,PASTES,attenuateGibbs,filterMagnitude,lockedBy,operatorTable,
 pasteHarmonics,randomPhases,smoothHarmonics,toSines} from '../core/hexa.js';
import {engine} from '../engine/audio-engine.js';
import {$,el,btn,options,canvas2d,pointIn,tabColor,tint,toggle} from './dom.js';
import {actionButton,drag,fieldControl,formatTimeParam,modal,popup,tip} from './controls.js';
import {instrumentPresetTools} from './presets.js';
import {openWindow,windowFoot} from './oscillators.js';
import {commitEdit} from './history.js';
import {songField} from './typing.js';

const SOURCES=[['env','Envelope'],['lfo','LFO'],['key','Key'],['vel','Velocity'],['mx','Mod X'],['my','Mod Y'],['rand','Random'],['uni','Unison']];
const opColors=['fizz','tangerine','lemon','mint','sky','grape'].map(name=>channelColors[name]);
// What each window remembers while it is open: the tab, the articulation in
// view and the harmonics view. Locks belong to the editor, not the patch.
const view={tab:'main',page:'FM',target:{},source:{},range:0,lock:'None',locks:{}};
let copied=null;
const percent=v=>Number((v*100).toFixed(1))+'%';
function hexaEditor(c,colorFocus=false){
 const def=instrumentFor(c),title=def.label;
 if(colorFocus){
  const box=modal(title),color=el('input');color.type='color';color.value=c.color;color.title='Channel color';
  box.append(color);actionButton('Apply color',()=>{c.color=color.value;commitEdit('Recolor channel');});
  color.focus();return;
 }
 const box=openWindow(c,title,'hexaEditor','hexa'),dialog=$('dialog'),refreshers=[],painters=[];
 instrumentPresetTools(box,c);
 const panel=el('div','windowBody hexaPanel');tint(panel,c.color,'accent');panel.dataset.instrument='hexa';
 const tabs=el('div','hexaTabs'),page=el('div','hexaPage'),middle=el('div','hexaMiddle'),matrixBox=el('section','box hexaMatrix'),low=el('div','hexaLow');
 middle.append(matrixBox,low);panel.append(tabs,middle,page);box.append(panel);
 const clearPreset=()=>{const picker=box.querySelector('.presetTools select');if(picker)picker.value='';};
 const repaint=()=>{for(const paint of painters)paint();};
 const edit=(fn,action)=>{engine.change(fn);clearPreset();repaint();if(action)commitEdit(action);};
 // A knob, switch or menu bound to a flat parameter.
 const control=(parent,key)=>{
  const p=def.params[key],cell=el('div','control');cell.dataset.param=key;parent.append(cell);
  const set=value=>edit(()=>c[key]=value);
  if(p.options&&p.options[0]==='Off'&&p.options.length===2){
   const b=btn(p.label,p.full+' • '+p.help,()=>{set(c[key]==='On'?'Off':'On');commitEdit('Switch Hexa Synth '+p.full);refresh();},'hexaSwitch');
   b.refresh=()=>toggle(b,c[key]==='On');cell.classList.add('switchCell');
   cell.append(b);refreshers.push(b);return b;
  }
  if(p.options){
   const input=el('select');input.title=p.full+' • '+p.help;input.setAttribute('aria-label',p.full);
   input.refresh=()=>options(input,p.options.map(v=>[v,v]),c[key]);
   input.onchange=()=>{set(input.value);commitEdit('Change Hexa Synth '+p.full);input.blur();refresh();};
   cell.append(el('span','caps',p.label),input);refreshers.push(input);return input;
  }
  const target=channelTarget(c,key);
  const format=key==='uniOrd'?v=>v<=1?'Off':String(v):key==='fxOrd'?v=>v?String(v):'Off':p.unit==='%'?percent:
   p.unit==='s'?formatTimeParam:p.unit==='×'?v=>Number(v.toFixed(4))+'×':v=>Number(v.toFixed(2))+(p.unit?' '+p.unit:'');
  const k=fieldControl(cell,{...p,format,get:()=>c[key],set,reset:p.default,
   action:'Adjust Hexa Synth '+p.full,target:targetInfo(target,Project)?target:null});
  refreshers.push(k);return k;
 };
 // A knob for one number inside a data field. Writes copy the field.
 const dataKnob=(parent,{label,full=label,help,min=-1,max=1,step=.001,get,set,format=percent,reset=0,cls='',name})=>{
  const cell=el('div','control '+cls);if(name)cell.dataset.cell=name;parent.append(cell);
  const k=fieldControl(cell,{label,full,help,min,max,step,scale:'linear',reset,get,set:v=>edit(()=>set(v)),format,action:'Adjust Hexa Synth '+full});
  refreshers.push(k);return k;
 };
 // A titled box. Its controls share the width of the row under the title.
 const row=(parent,title,cls='',help='')=>{
  const s=el('section','box '+cls),line=el('div','dials'),h=el('h3','',title);s.setAttribute('aria-label',title);if(help)h.title=help;
  s.append(h,line);parent.append(s);line.box=s;return line;
 };
 function refresh(){for(const r of refreshers)r.refresh?.();repaint();}

 const pages={main:mainPage,fx:fxPage,f1:filterPage};
 for(let n=1;n<=OPS;n++)pages['op'+n]=()=>operatorPage(n);
 const tabList=[['main','Main'],...Array.from({length:OPS},(_,i)=>['op'+(i+1),'Op '+(i+1)]),['f1','Filter 1'],['fx','FX']];
 for(const [id,label] of tabList){
  const b=btn(label,'Show '+label.replace('Op','operator'),()=>show(id),'hexaTab');b.dataset.tab=id;
  if(/^op/.test(id)){const chip=el('i','chip');tint(chip,opColors[id[2]-1]);b.prepend(chip);}
  tabs.append(b);
 }
 function show(id){
  view.tab=id;refreshers.length=0;painters.length=0;page.replaceChildren();low.replaceChildren();panel.dataset.page=id.replace(/\d/,'');
  tabColor(page,/^op/.test(id)?opColors[id[2]-1]:colors.text);tabColor(low,/^op/.test(id)?opColors[id[2]-1]:colors.text);
  for(const b of tabs.children)toggle(b,b.dataset.tab===id);
  pages[id]();matrix();refresh();
 }
 function mainPage(){
  const top=el('div','hexaPair'),master=row(top,'Master','big');for(const k of ['vol','lfo','masterPitch'])control(master,k);
  const mod=row(top,'Modulation','big hexaXY'),pad=el('canvas','xyPad');pad.title='Drag to set Mod X and Mod Y';mod.append(pad);
  const x=control(mod,'modX'),y=control(mod,'modY');control(mod,'smooth');page.append(top);
  const envelopes=el('div','hexaPair even');page.append(envelopes);
  const env=row(envelopes,'Volume envelopes','','Added to every volume envelope that is on');for(const s of ['Att','Dec','Sus','Rel'])control(env,'gVol'+s);
  const flt=row(envelopes,'Filter envelopes','','Added to every cutoff and resonance envelope that is on');for(const s of ['Att','Dec','Sus','Rel'])control(flt,'gFlt'+s);
  const uni=row(page,'Unison');for(const k of ['uniOrd','uniPan','uniVol','uniPitch','uniSub','uniPhase','uniEnv','uniOsc'])control(uni,k);
  const misc=row(page,'Voice','hexaVoice');for(const k of ['random','monoKey','globalPitch','center','gibbs','porta','portaTime','soften'])control(misc,k);
  pad.onpointerdown=e=>{
   if(e.button!==0)return;
   const r=pad.getBoundingClientRect();
   const set=ev=>{x.wheelSpec.update(clamp((ev.clientX-r.left)/r.width,0,1));y.wheelSpec.update(clamp((r.bottom-ev.clientY)/r.height,0,1));paintPad();};
   set(e);drag(e,set,undefined,'Move Hexa Synth Mod X and Y');
  };
  const paintPad=()=>{
   const w=pad.clientWidth,h=pad.clientHeight,g=canvas2d(pad);
   g.strokeStyle=colors.soft;g.beginPath();g.moveTo(w/2,0);g.lineTo(w/2,h);g.moveTo(0,h/2);g.lineTo(w,h/2);g.stroke();
   g.fillStyle=colors.wave;g.beginPath();g.arc(c.modX*w,(1-c.modY)*h,8,0,7);g.fill();
  };
  painters.push(pad.repaint=paintPad);
  const info=row(low,'Info','hexaInfo');
  for(const [key,label,size] of [['name','Name',60],['author','Author',60],['comments','Comments',1000]]){
   const input=el(key==='comments'?'textarea':'input');if(key!=='comments')input.type='text';input.maxLength=size;input.title=label+' of this patch';input.placeholder=label;input.setAttribute('aria-label',label);input.dataset.info=key;
   input.refresh=()=>{if(document.activeElement!==input)input.value=c.info[key];};
   songField(input,()=>c.info[key]).onchange=()=>{edit(()=>c.info={...c.info,[key]:input.value.slice(0,size)},'Edit Hexa Synth patch info');};
   info.append(input);refreshers.push(input);
  }
 }
 function operatorPage(n){
  const k='op'+n,color=opColors[n-1],shapeRow=row(low,'Shape','hexaShape');
  const preview=el('canvas','shapeView');preview.title='The shape after harmonics and modifiers';
  const flags=el('div','shapeFlags');shapeRow.append(preview);shapeRow.box.append(flags);
  for(const f of ['Half','Even','Abs'])control(flags,k+f);
  for(const m of ['Sh','Tn','Sk','Sn','Fl','Ns'])control(shapeRow,k+m);
  painters.push(preview.repaint=()=>{
   const table=operatorTable(c,n),w=preview.clientWidth,h=preview.clientHeight,g=canvas2d(preview);
   let peak=0;for(const v of table)peak=Math.max(peak,Math.abs(v));peak=peak||1;
   g.strokeStyle=colors.soft;g.beginPath();g.moveTo(0,h/2);g.lineTo(w,h/2);g.stroke();
   g.strokeStyle=color;g.lineWidth=2.5;g.beginPath();
   for(let x=0;x<=w;x++)g.lineTo(x,h/2-table[Math.min(table.length-1,Math.floor(x/w*table.length))]/peak*(h/2-3));
   g.stroke();
  });
  const pitch=row(page,'Pitch and level','hexaPitch'),switches=el('div','switches');
  for(const m of ['Ratio','Offset','Phs','Global','Limit','Center','Declick','Vol','Pe'])control(/^(Global|Limit|Center|Declick)$/.test(m)?switches:pitch,k+m);
  pitch.append(switches);
  harmonicsEditor(n);
  articulationEditor(k,[['Pan','Pan'],['Vol','Volume'],['Pitch','Pitch'],['Phase','Phase']],color);
 }
 function harmonicsEditor(n){
  const key='op'+n+'Harm',color=opColors[n-1],section=row(page,'Harmonics','hexaHarm').box,canvas=el('canvas','harmView'),bar=el('div','harmTools');
  canvas.title='Drag to draw harmonic levels (top) and phases (bottom). Right-drag draws a line. Alt+click clears, Ctrl+click locks.';
  section.lastChild.remove();section.append(bar,canvas);
  const locks=view.locks[n]??=new Array(HARMONICS).fill(false);
  const rangeSel=el('select'),lockSel=el('select');
  rangeSel.title='Choose which harmonics to show';lockSel.title='Lock harmonics against editing';
  rangeSel.setAttribute('aria-label','Harmonics view');lockSel.setAttribute('aria-label','Lock harmonics');
  options(rangeSel,[[0,'1 to 128'],[1,'1 to 32'],[2,'33 to 64'],[3,'65 to 96'],[4,'97 to 128']],view.range);
  options(lockSel,LOCKS.map(m=>[m,'Lock: '+m[0].toLowerCase()+m.slice(1)]),view.lock);
  rangeSel.onchange=()=>{view.range=Number(rangeSel.value);rangeSel.blur();paint();};
  lockSel.onchange=()=>{view.lock=lockSel.value;lockSel.blur();paint();};
  const editable=h=>!lockedBy(view.lock,h,c[key].a,locks);
  const apply=(next,action)=>edit(()=>c[key]=next,action);
  const more=btn('Commands','Harmonics commands',e=>popup(e.currentTarget,[
   ['Convert shape to sine harmonics',()=>apply(toSines(c,n),'Convert to sine harmonics')],
   ['Reset',()=>apply({a:[1,...new Array(HARMONICS-1).fill(0)],p:new Array(HARMONICS).fill(0)},'Reset harmonics')],
   ['Reset phases',()=>apply({a:c[key].a.slice(),p:new Array(HARMONICS).fill(0)},'Reset harmonic phases')],
   ['Randomize phases',()=>apply(randomPhases(c[key],Date.now()),'Randomize harmonic phases')],
   ['Attenuate Gibbs phenomenon',()=>apply(attenuateGibbs(c[key]),'Attenuate Gibbs')],
   ['Smooth up soft',()=>apply(smoothHarmonics(c[key],false,editable),'Smooth harmonics')],
   ['Smooth up hard',()=>apply(smoothHarmonics(c[key],true,editable),'Smooth harmonics')],
   ['Copy',()=>{copied=structuredClone(c[key]);}],
   'Paste',...PASTES.map(mode=>[mode,()=>{if(copied)apply(pasteHarmonics(mode,c[key],copied,editable),'Paste harmonics · '+mode);}])
  ]),'harmMore');
  bar.append(rangeSel,lockSel,more);
  const span=()=>view.range?[32*(view.range-1),32*view.range]:[0,HARMONICS];
  const split=.66;
  const amp=v=>v>0?clamp((Math.log10(v)+3)/3,0,1):0,unamp=y=>y<=0?0:10**(y*3-3);
  function paint(){
   const w=canvas.clientWidth,h=canvas.clientHeight,g=canvas2d(canvas),[from,to]=span(),bw=w/(to-from),top=h*split,{a,p}=c[key];
   for(let i=from;i<to;i++){
    const x=(i-from)*bw,octave=Math.log2(i+1)%1===0;
    g.fillStyle=octave?colors.stepOff:colors.section;g.fillRect(x,0,bw-.5,h);
    const locked=!editable(i);
    g.fillStyle=locked?colors.line:color;
    const v=amp(a[i]);if(v)g.fillRect(x,top*(1-v),Math.max(1,bw-1),top*v);
    if(a[i]>0){g.fillStyle=locked?colors.soft:colors.wave;g.fillRect(x,top+2,Math.max(1,bw-1),(h-top-2)*p[i]);}
   }
   g.fillStyle=colors.line;g.fillRect(0,top,w,1.5);
  }
  painters.push(canvas.repaint=paint);
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
   const r=canvas.getBoundingClientRect(),[from,to]=span();
   const at=ev=>{
    const x=clamp((ev.clientX-r.left)/r.width,0,.9999),y=(ev.clientY-r.top)/r.height;
    return {h:from+Math.floor(x*(to-from)),phase:y>split,level:clamp((split-y)/split,0,1),turn:clamp((y-split)/(1-split),0,1)};
   };
   const first=at(e);
   if(e.ctrlKey||e.metaKey){locks[first.h]=!locks[first.h];paint();return;}
   if(e.altKey){if(editable(first.h)){const next=structuredClone(c[key]);next.a[first.h]=0;apply(next,'Clear harmonic');}return;}
   const line=e.button===2;
   const set=ev=>{
    const now=at(ev),next=structuredClone(c[key]);
    const lo=Math.min(first.h,now.h),hi=Math.max(first.h,now.h);
    for(let h=line?lo:now.h;h<=(line?hi:now.h);h++){
     if(!editable(h))continue;
     const t=hi>lo?(h-first.h)/(now.h-first.h):1,frac=line?t:1;
     if(first.phase){
      const value=line?first.turn+(now.turn-first.turn)*frac:now.turn;next.p[h]=Math.round(value*1000)/1000;
     }else{
      const value=line?first.level+(now.level-first.level)*frac:now.level;next.a[h]=Math.round(unamp(value)*1e4)/1e4;
     }
    }
    engine.change(()=>c[key]=next);clearPreset();repaint();
    $('dialog').append($('tip'));tip(ev,'Harmonic '+(now.h+1)+' · '+(first.phase?Math.round(next.p[now.h]*360)+'°':percent(next.a[now.h])));
   };
   set(e);drag(e,set,undefined,'Draw harmonics');
  };
 }
 // Envelope, LFO and mapping curves of one target.
 function articulationEditor(prefix,targets,color){
  const section=row(page,'Articulation','hexaArt').box,tbar=el('div','segment artTargets'),sbar=el('div','segment artSources');
  const canvas=el('canvas','artView'),knobs=el('div','dials artKnobs'),head=el('div','artHead'),curve=el('div','artCurve');
  head.append(tbar);curve.append(canvas,knobs);section.lastChild.remove();section.append(head,sbar,curve);
  let target=view.target[prefix]??targets[0][0],source=view.source[prefix]??'env';
  const key=()=>prefix+'Art'+target,sourceName=()=>SOURCES.find(([id])=>id===source)[1],unipolar=()=>target==='Vol',lo=()=>unipolar()?0:-1;
  for(const [id,label] of targets){
   const b=btn(label,'Edit the '+label+' articulation',()=>{target=view.target[prefix]=id;build();},'artTarget');
   b.dataset.target=id;tbar.append(b);
  }
  for(const [id,label] of SOURCES){
   const b=btn(label,'',()=>{source=view.source[prefix]=id;build();},'artSource');b.dataset.source=id;sbar.append(b);
  }
  const enable=btn('Use this curve','Use this curve • Off leaves it out of the sound and keeps its shape','','artEnable');
  enable.onclick=()=>{const a=structuredClone(c[key()]);a[source].on=!a[source].on;edit(()=>c[key()]=a,'Switch Hexa Synth '+sourceName());build();};
  head.append(enable);
  const field=(name,label,full,min,max,help)=>dataKnob(knobs,{label,full,help,min,max,reset:source==='env'||name==='spd'||name==='pw'?.5:0,name:prefix+'.'+name,
   get:()=>c[key()][source][name],set:v=>{const a=structuredClone(c[key()]);a[source][name]=v;c[key()]=a;}});
  function build(){
   for(const b of tbar.children)toggle(b,b.dataset.target===target);
   for(const b of sbar.children){const used=!!c[key()][b.dataset.source]?.on;toggle(b,b.dataset.source===source);b.classList.toggle('used',used);b.title='Edit the '+b.textContent+' curve • '+(used?'In use':'Not in use');}
   toggle(enable,c[key()][source].on);
   const old=new Set(knobs.querySelectorAll('[role=slider]'));
   for(let i=refreshers.length-1;i>=0;i--)if(old.has(refreshers[i]))refreshers.splice(i,1);
   knobs.replaceChildren();
   if(source==='env'){
    field('att','Attack','Attack',0,1,'Stretch the attack. 50% is as drawn.');field('dec','Decay','Decay',0,1,'Stretch the decay. 50% is as drawn.');
    field('sus','Sustain','Sustain',0,1,'Scale the sustain level. 50% is as drawn.');field('rel','Release','Release',0,1,'Stretch the release. 50% is as drawn.');
   }else if(source==='lfo'){
    field('spd','Speed','LFO speed',0,1,'Set the LFO speed, from 0.05 to 20 Hz.');field('tens','Tension','LFO tension',-1,1,'Bend the LFO shape.');
    field('sk','Skew','LFO skew',-1,1,'Skew each half of the LFO.');field('pw','Balance','LFO balance, also called pulse width',.02,.98,'Balance the two halves of the LFO.');
   }
   for(const k of knobs.querySelectorAll('[role=slider]'))k.refresh?.();
   paint();
  }
  const pad=8;
  function geometry(){
   const w=canvas.clientWidth,h=canvas.clientHeight,a=c[key()][source];
   const span=source==='env'?Math.max(.5,a.t[3]*1.15):source==='lfo'?Math.max(2,a.t[1]*1.5):1;
   const X=v=>pad+v/span*(w-2*pad),Y=v=>pad+(1-(v-lo())/(1-lo()))*(h-2*pad);
   const iX=x=>clamp((x-pad)/(w-2*pad),0,1)*span,iY=y=>clamp(1-(y-pad)/(h-2*pad),0,1)*(1-lo())+lo();
   const nodes=source==='env'?a.t.map((t,i)=>[t,a.y[i]]):source==='lfo'?a.t.map((t,i)=>[t,a.y[i]]):a.y.map((y,i)=>[i/4,y]);
   return {w,h,a,span,X,Y,iX,iY,nodes};
  }
  function paint(){
   const {w,h,a,span,X,Y,nodes}=geometry(),g=canvas2d(canvas);
   g.strokeStyle=colors.soft;g.beginPath();g.moveTo(0,Y(0));g.lineTo(w,Y(0));g.stroke();
   g.globalAlpha=a.on?1:.45;
   if(source==='lfo'){
    g.strokeStyle=colors.wave;g.lineWidth=1;g.beginPath();
    for(let x=0;x<=w;x++){
     const t=(x-pad)/(w-2*pad)*span,lv=a.t[1]>0&&t<a.t[1]?a.y[0]+(a.y[1]-a.y[0])*t/a.t[1]:a.y[1];
     let ph=(.05*400**a.spd*t)%1;if(ph<0)ph=0;
     let u=ph<a.pw?.5*ph/a.pw:.5+.5*(ph-a.pw)/(1-a.pw);
     if(a.sk){const half=u<.5?0:.5;u=half+.5*((u-half)*2)**(2**(-1.5*a.sk));}
     let s=Math.sin(2*Math.PI*u);if(a.tens)s=Math.sign(s)*Math.abs(s)**(2**(-2*a.tens));
     g.lineTo(x,unipolar()?Y(1-lv*(1-(s+1)/2)):Y(lv*s));
    }
    g.stroke();
   }
   g.strokeStyle=source==='lfo'?colors.main:color;g.lineWidth=2.5;g.beginPath();
   for(const [t,y] of nodes)g.lineTo(X(t),Y(y));
   if(source==='lfo')g.lineTo(w,Y(nodes[1][1]));
   g.stroke();
   g.fillStyle=colors.text;for(const [t,y] of nodes){g.beginPath();g.arc(X(t),Y(y),4,0,7);g.fill();}
   if(source==='env'&&a.s>=0){
    const x=X(a.t[a.s]);g.setLineDash([3,3]);g.strokeStyle=colors.quiet;g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke();g.setLineDash([]);
    g.fillStyle=colors.quiet;g.font=canvasFont();g.fillText('S',x+3,12);
   }
   g.globalAlpha=1;
  }
  painters.push(canvas.repaint=paint);
  canvas.title='Drag points to shape the curve. Right-click an envelope point to move the sustain marker.';
  canvas.oncontextmenu=e=>{
   e.preventDefault();
   if(source!=='env')return;
   const {X,Y,nodes}=geometry(),at=pointIn(canvas,e);
   const i=nodes.findIndex(([t,y])=>Math.hypot(X(t)-at.x,Y(y)-at.y)<10);
   const mark=s=>{const a=structuredClone(c[key()]);a.env.s=s;edit(()=>c[key()]=a,'Move sustain marker');};
   popup(e,[...(i>0&&i<3?[['Sustain marker here',()=>mark(i)]]:[]),['No sustain marker',()=>mark(-1)]]);
  };
  canvas.onpointerdown=e=>{
   if(e.button!==0)return;
   const {X,Y,nodes}=geometry(),from=pointIn(canvas,e);
   let best=-1,dist=12;
   nodes.forEach(([t,y],i)=>{const d=Math.hypot(X(t)-from.x,Y(y)-from.y);if(d<dist){dist=d;best=i;}});
   if(best<0)return;
   const set=ev=>{
    const {iX,iY}=geometry(),a=structuredClone(c[key()]),part=a[source],to=pointIn(canvas,ev);
    const value=Math.round(iY(to.y)*1000)/1000;
    if(source==='env'){
     part.y[best]=value;
     if(best>0){
      // Later points keep their distance from the one being dragged.
      const t=Math.max(part.t[best-1],Math.round(iX(to.x)*1000)/1000),shift=t-part.t[best];
      for(let i=best;i<4;i++)part.t[i]=Math.min(60,Math.round((part.t[i]+shift)*1000)/1000);
     }
    }else if(source==='lfo'){
     part.y[best]=clamp(Math.abs(value),0,1);
     if(best===1)part.t[1]=Math.round(iX(to.x)*1000)/1000;
    }else part.y[best]=value;
    engine.change(()=>c[key()]=a);clearPreset();paint();
    $('dialog').append($('tip'));tip(ev,source==='env'&&best>0?formatTimeParam(part.t[best])+' · '+percent(part.y[best]):percent(part.y[best]));
   };
   set(e);drag(e,set,undefined,'Shape Hexa Synth '+sourceName()+' curve');
  };
  build();
 }
 function filterPage(){
  const top=row(page,'Filter 1','hexaFilter');
  for(const k of ['f1Type','f1Bw','f1Cut','f1Res','f1CutEnv','f1ResEnv'])control(top,k);
  const svf=row(low,'Filter levels','','Levels of the SVF outputs. Other types do not use them');for(const k of ['f1Low','f1Band','f1High'])control(svf,k);
  const graph=el('canvas','filterGraph');graph.title='Filter 1 response';top.box.append(graph);
  painters.push(graph.repaint=()=>{
   svf.box.classList.toggle('groupOff',c.f1Type!=='SVF');
   const w=graph.clientWidth,h=graph.clientHeight,g=canvas2d(graph),rate=engine.ctx?.sampleRate??48000;
   const f={type:FILTER_TYPES.indexOf(c.f1Type),stages:['Off','x1','x2','x3'].indexOf(c.f1Bw),low:c.f1Low,band:c.f1Band,high:c.f1High,cut:c.f1Cut,res:c.f1Res};
   g.strokeStyle=colors.soft;g.beginPath();g.moveTo(0,h*.4);g.lineTo(w,h*.4);g.stroke();
   g.strokeStyle=colors.wave;g.lineWidth=2.5;g.beginPath();
   for(let x=0;x<=w;x++){const hz=20*1000**(x/w),db=20*Math.log10(Math.max(1e-4,filterMagnitude(f,Math.min(hz,rate*.499),rate)));g.lineTo(x,h*(.4-db/60));}
   g.stroke();
  });
  articulationEditor('f1',[['Cut','Cutoff'],['Res','Resonance']],colors.wave);
 }
 function fxPage(){
  const chorus=row(page,'Chorus','large');for(const k of ['fxOrd','fxDp','fxSp','fxDl','fxSr','fxCr','fxVl'])control(chorus,k);
 }
 // Connections: FM or RM rows for the operators and the Filter 1 send row, then
 // Pan, FX and Out of each operator and of Filter 1. Columns send, rows receive.
 function matrix(){
  matrixBox.replaceChildren();
  const head=el('div','matrixTop'),switcher=el('div','segment matrixSwitch');head.append(el('h3','','Connections'),switcher);
  for(const name of ['FM','RM']){
   const b=btn(name,'Show the '+name+' matrix • '+(name==='FM'?'Frequency modulation':'Ring modulation'),()=>{view.page=name;show(view.tab);matrixBox.querySelector('[data-page='+name+']').focus();},'hexaSwitch');toggle(b,view.page===name);
   b.dataset.page=name;switcher.append(b);
  }
  const grid=el('div','matrixGrid'),from=el('span','matrixFrom','From'),columns=['1','2','3','4','5','6','Pan','FX','Out'],cells=[];matrixBox.append(head,grid);
  grid.append(from,el('span','matrixInto','Into'),...columns.map(h=>el('span','matrixHead',h)));
  const field=view.page==='FM'?'fm':'rm';
  const fmText=v=>(v<0?'−':'')+Number((Math.abs(v)*100).toFixed(1))+'%';
  for(let r=0;r<=OPS;r++){
   const label=r<OPS?'Op '+(r+1):'Filter 1';
   grid.append(el('span','matrixRow',label));
   for(let col=0;col<9;col++){
    let get,set,help,name,full;
    if(col<OPS){
     full='Op '+(col+1)+' into '+label;
     if(r<OPS){
      const i=r*OPS+col;name=field+':'+r+':'+col;full=view.page+' from '+full;
      help=field==='fm'?'Operator '+(col+1)+' modulates the phase of operator '+(r+1)+'. 15.9% is a modulation index of 1. Negative inverts.':
       'Operator '+(col+1)+' multiplies the amplitude of operator '+(r+1)+'. Negative inverts.';
      get=()=>c[field][i];set=v=>{const a=c[field].slice();a[i]=v;c[field]=a;};
     }else{name='send:'+col;help='Send operator '+(col+1)+' to Filter 1. Negative inverts.';get=()=>c.send[col];set=v=>{const a=c.send.slice();a[col]=v;c.send=a;};}
    }else{
     const list=['mpan','mfx','mout'][col-OPS],who=r<OPS?'operator '+(r+1):'Filter 1';name=list+':'+r;full=label+(list==='mpan'?' pan':' to '+columns[col]);
     help=list==='mpan'?'Pan '+who+'.':list==='mfx'?'Send '+who+' to the chorus. Negative inverts.':'Send '+who+' to the output. Negative inverts.';
     get=()=>c[list][r];set=v=>{const a=c[list].slice();a[r]=v;c[list]=a;};
    }
    const cell=dataKnob(grid,{label:columns[col],full,help,get,set,name,format:fmText,cls:'matrixCell'}).closest('.control');
    tabColor(cell,opColors[col<OPS?col:r]??colors.wave);cells.push([cell,get]);
   }
  }
  // A connection at zero is small and shows its number only under the pointer.
  painters.push(()=>{for(const [cell,get] of cells)cell.classList.toggle('zero',get()===0);});
 }
 dialog.editor={channel:c,refresh(){refresh();box.querySelector('.presetTools').refresh();}};
 show(view.tab);
 windowFoot(c);
}
export {hexaEditor};
