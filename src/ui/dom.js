import {colors,contrast,textOn} from '../theme.js';
import {LEGACY_BANK_EXTENSION} from '../environment.js';
import {db} from '../engine/shared.js';

// Project data contains only plain values. Audio resources and view state live separately.
const $ = id => document.getElementById(id);
const gainText = v => v<=0 ? '−∞ dB' : (v>1?'+':'')+db(v).toFixed(1)+' dB';
const pct = v => Math.round(v*100)+'%';
const semis = v => (v>0?'+':'')+Number(v.toFixed(2))+' st';
// UI utilities. User-provided names are always inserted as text.
const paths={
 playlist:'M3 4v16M7 5h9v3H7zM12 11h9v3h-9zM7 17h6v3H7z',
 save:'M4 3h13l4 4v14H4ZM8 3v6h8V3M8 20v-7h9v7',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 link:'M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-6-6l-1.5 1.5M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 6 6l1.5-1.5',
 power:'M12 3v9M7 6a8 8 0 1 0 10 0',
 whole:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
 turn:'M8 3h6a1 1 0 0 1 1 1v9M8 3a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h2M12 14h8a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1M18 5a5 5 0 0 1 3 5M21 10l1.5-2M21 10l-2-1.5',
 undo:'M9 5 3 11l6 6M4 11h10a7 7 0 0 1 7 7v1',redo:'M15 5l6 6-6 6m5-6H10a7 7 0 0 0-7 7v1',
 hand:'M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-6.5a1.5 1.5 0 0 1 3 0V11m0-5a1.5 1.5 0 0 1 3 0v6m0-3a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7h-1.5a6 6 0 0 1-5-2.6L4.3 14a1.6 1.6 0 0 1 2.6-1.9L8 13.5',
 melody:'M10 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM21 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM10 18V6l11-2v11',parts:'M2 7h6v10H2zM10 7h6v10h-6zM21 9v6M18 12h5',
 piano:'M2 5h20v14H2ZM7 5v14m5-14v14m5-14v14M6 5h2v8H6zM16 5h2v8h-2z',
 synth:'M2 14q3-16 7-2t7-2q3-8 6 1M2 19h20',
 mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6',
 sampler:'M2 11v2M5 8v8M9 3v18M13 6v12M17 9v6M21 10v4',
 play:'M6 4v16l14-8Z',pause:'M6 5h4v14H6zM14 5h4v14h-4z',stop:'M5 5h14v14H5z',
 loop:'M19 8l-3-3m3 3-3 3m3-3H7a4 4 0 0 0-4 4m2 4 3 3m-3-3 3-3m-3 3h12a4 4 0 0 0 4-4',
 metro:'M4 20 9 4h5l5 16H4Zm7-5 8-12M7 15h9',
 layout:'M3 4h18v16H3zM12 4v16M3 9h9',
 drumPads:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
 rack:'M3 4h18v6H3zM3 14h18v6H3zM7 7h.5M7 17h.5M12 7h5M12 17h5',
 library:'M4 4v16M9 4v16M14 5l5 14M3 8h2m3 0h2m5 1 2-.7',
 folder:'M3 6a1 1 0 0 1 1-1h6l2 2h8a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM3 10h18',
 levels:'M4 20v-6m0-5V4m8 16v-9m0-5V4m8 16v-3m0-5V4M2 10h4v4H2zM10 6h4v4h-4zM18 12h4v4h-4z',
 graph:'M4 19V9m5 10V4m6 15v-7m5 7V7',
 speaker:'M3 9h4l5-5v16l-5-5H3ZM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
 keyboard:'M2 5h20v14H2ZM5 9h.5M9 9h.5M13 9h.5M17 9h.5M5 12h.5M9 12h.5M13 12h.5M17 12h.5M8 15h8',
 collapse:'M15 6l-6 6 6 6',search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
 arrow:'M2 12h19M14 5l7 7-7 7',previous:'M15 6l-6 6 6 6',next:'M9 6l6 6-6 6',plus:'M5 12h14M12 5v14',close:'M6 6l12 12M6 18 18 6',reset:'M4 5v5h5M4 10a8 8 0 1 1 1 6',
 tools:'M4 8h8m4 0h4M4 16h4m4 0h8M12 6h4v4h-4zM8 14h4v4H8z',
 fault:'M12 3L22 20H2ZM12 10v4M12 17v.1',
 shield:'M12 3 4 6v6q1 6 8 9 7-3 8-9V6ZM9 12l2 2 4-5',
 kick:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM3 21l3-4m15 4-3-4M12 17v-4m-1-1h2',
 snare:'M3 9q9 4 18 0v7q-9 5-18 0ZM3 9q9-5 18 0M7 11v6m10-6v6M7 2l6 6m4-6-6 6',
 clap:'M3 11l6 9h7l4-8m-12 3L4 7m8 7L7 4m8 9-4-10m7 9-3-7',
 closed:'M3 11q9-5 18 0ZM3 14h18M12 5v3m0 6v6',
 open:'M3 8q9-5 18 0ZM3 15q9-4 18 0ZM12 3v3m0 9v6',
 tom:'M5 7q7-5 14 0v10q-7 5-14 0ZM5 7q7 5 14 0M8 10v8m8-8v8',
 perc:'M4 5q5-3 10 0L12 19H6ZM4 6q5 3 10 0m2 5h5l-1 8h-4',
 bass:'M2 12q5-16 10 0t10 0M2 18q5-8 10 0t10 0',
 rim:'M4 15q8-6 16 0v3q-8 4-16 0ZM6 4l12 12M18 4 6 16',
 cowbell:'M9 5h6l5 13H4ZM10 5V3h4v2M5 16h14',
 crash:'M3 9q7-6 18 1L3 9ZM12 5v15m-5 1 5-4 5 4',
 ride:'M2 10q10-6 20 0ZM12 6v14m-6 1 6-4 6 4',
 shaker:'M4 13 13 4q2-2 5 1l1 1q3 3 1 5l-9 9q-2 2-5-1l-1-1q-3-3-1-5ZM6 11l7 7m-2-12 7 7',
 layer:'M2 8l10-5 10 5-10 5ZM3 13l9 5 9-5M3 17l9 5 9-5'
};
function icon(name){
 const filled=['play','pause','stop','record','more'].includes(name);
 const shape=name==='record'?'<circle cx="12" cy="12" r="8"/>':name==='more'?
  [5,12,19].map(x=>'<circle cx="'+x+'" cy="12" r="2"/>').join(''):'<path d="'+paths[name]+'"/>';
 return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(filled?'currentColor':'none')+'" stroke="'+(filled?'none':'currentColor')+'" stroke-width="'+(name==='graph'?3:2)+'" stroke-linecap="round" stroke-linejoin="round">'+shape+'</svg>';
}
function el(tag,cls='',text=''){
 const node=document.createElement(tag);node.className=cls;node.textContent=text;return node;
}
function btn(label,title,action,cls='',glyph){
 const b=el('button',cls,label);b.title=title;
 if(glyph)b.insertAdjacentHTML('afterbegin',icon(glyph));
 if(!label)b.setAttribute('aria-label',title);
 if(action)b.onclick=action;
 return b;
}
function toggle(b,active){
 b.classList.toggle('on',active);b.setAttribute('aria-pressed',String(active));
}
function options(select,items,value){
 select.replaceChildren(...items.map(([v,label])=>new Option(label,v)));
 select.value=String(value);
}
let toastTimeout;
// An open window lies above the page, and nothing inside a closed one can be seen. So the message goes where people look.
function placeToast(){
 const host=$('dialog').open?$('dialog'):document.body;
 if($('toast').parentNode!==host)host.append($('toast'));
}
// `action` is [label, function] or a list of them, offered as buttons for a little longer.
function toast(msg,action=null,time=action?9000:3100){
 placeToast();
 $('toast').textContent=msg;$('toast').hidden=false;
 for(const [label,run] of action?Array.isArray(action[0])?action:[action]:[])$('toast').append(' ',btn(label,label,()=>{$('toast').hidden=true;run();}));
 clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>$('toast').hidden=true,time);
}
// A colour that anyone may have picked, and the text colour that reads on it.
// A colour of the theme comes as a function, so that it follows a switch.
const tinted=new WeakMap();
const known=(node,name,color)=>{if(!tinted.has(node))tinted.set(node,new Map());tinted.get(node).set(name,color);return typeof color==='function'?color():color;};
function tint(node,color,name='c'){
 const now=known(node,name,color);node.style.setProperty('--'+name,now);node.style.setProperty('--on-'+name,textOn(now));
}
// After a switch of the theme: the dark that text and marks stand on is another one.
function tintAgain(){
 for(const node of document.querySelectorAll('[style*="--on-"],[style*="--tab"]'))for(const [name,color] of tinted.get(node)??[])name==='tab'?tabColor(node,color):tint(node,color,name);
}
function canvas2d(canvas,width=canvas.clientWidth,height=canvas.clientHeight){
 const dpr=window.devicePixelRatio||1;
 const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr));
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 const g=canvas.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,width,height);return g;
}

// The mark on the dark tab of every knob inside. A colour too dark for it stays white.
function tabColor(node,color){const now=known(node,'tab',color);node.style.setProperty('--tab',contrast(now,colors.ink)>=3?now:colors.text);}
// Where a pointer is inside an element, in the element's own pixels. A plugin
// window that is shown smaller has fewer pixels on screen than it is drawn with.
function pointIn(node,e){
 const r=node.getBoundingClientRect(),scale=r.width?node.offsetWidth/r.width:1;
 return {x:(e.clientX-r.left)*scale,y:(e.clientY-r.top)*scale};
}

// On a Mac the Cmd key does what Ctrl does elsewhere, and Ctrl with a click is its right click.
const onMac=()=>/^Mac/.test(navigator.platform),copies=e=>e.ctrlKey||e.metaKey;
// So a Ctrl-click there copies like Cmd and never erases, whichever button the browser calls it.
const erases=e=>e.button===2&&!(onMac()&&e.ctrlKey);
const keyNames=text=>onMac()?text.replace(/Ctrl \/ Cmd|Ctrl/g,'Cmd'):text;
function installDom(){
 if(onMac()){
  for(const n of document.querySelectorAll('[title*=Ctrl]'))n.title=keyNames(n.title);
  for(const id of ['plHint','rollTip'])$(id).textContent=keyNames($(id).textContent);
 }
 document.getElementById('bankFile').accept+=','+LEGACY_BANK_EXTENSION;
 document.querySelectorAll('[data-icon]').forEach(el=>el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)));
}

export {$,btn,canvas2d,copies,el,erases,gainText,icon,installDom,keyNames,onMac,options,paths,pct,placeToast,pointIn,semis,tabColor,tint,tintAgain,toast,toggle};
