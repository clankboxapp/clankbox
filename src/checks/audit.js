import {colors,contrast} from '../theme.js';

// Reads a finished screen the way a user sees it. Returns one line for every
// text that is hard to read, edge that is hard to see, control that is cut
// off or overlapped, and icon without a name. Works on any document of the app.
const parse=text=>{
 const m=/^rgba?\(([^)]+)\)$/.exec(text);
 if(m){const v=m[1].split(/[\s,/]+/).filter(Boolean).map(Number);return [v[0],v[1],v[2],v[3]??1];}
 const s=/^color\(srgb ([^)]+)\)$/.exec(text);
 if(s){const v=s[1].split(/[\s/]+/).filter(Boolean).map(Number);return [v[0]*255,v[1]*255,v[2]*255,v[3]??1];}
 return [0,0,0,0];
};
const over=(a,b)=>a.slice(0,3).map((v,i)=>v*a[3]+b[i]*(1-a[3]));
const hex=c=>'#'+c.slice(0,3).map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
const parsed=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
const interactive='button,select,input,textarea,summary,[role=slider],[role=separator]';
// `fit` is how much smaller than drawn a plugin window is shown. Its knobs and
// letters may shrink with it.
export function audit(root,{skip='',geometry=true,fit=1,count}={}){
 const doc=root.ownerDocument??root,view=doc.defaultView,found=new Set(),styles=new Map();
 const css=n=>{let s=styles.get(n);if(!s)styles.set(n,s=view.getComputedStyle(n));return s;};
 const label=n=>{const c=n.closest('[id]');return (n.id?'#'+n.id:(c?'#'+c.id.replace(/\d+$/,'N')+' ':'')+n.tagName.toLowerCase()+(n.className&&typeof n.className==='string'?'.'+n.className.trim().split(/\s+/).join('.'):''));};
 const say=(kind,n,text)=>found.add(kind+' · '+label(n)+' · '+text);
 // The colour behind an element. Opacity of the element itself is applied by the caller.
 const behind=n=>{
  const layers=[];
  for(let p=n;p;p=p.parentElement){const c=parse(css(p).backgroundColor);if(c[3]>0)layers.push(c);if(c[3]===1)break;}
  return layers.reduceRight((under,c)=>over(c,under),parsed(colors.night));
 };
 // Cuts nothing off. An element without a box of its own (`display:contents`) cannot, whatever its overflow says.
 const open=s=>s.display==='contents'||s.overflowX==='visible'&&s.overflowY==='visible';
 const dim=n=>{let o=1;for(let p=n;p;p=p.parentElement)o*=Number(css(p).opacity);return o;};
 const shown=n=>{
  if(skip&&n.closest(skip))return false;
  const r=n.getBoundingClientRect();if(!r.width||!r.height||css(n).visibility==='hidden')return false;
  // What lies folded away in a closed <details> still has a place on the page.
  if(!n.checkVisibility())return false;
  // Scrolled or cut away: what is left is what the user sees.
  for(let p=n.parentElement;p;p=p.parentElement){
   const s=css(p);if(open(s))continue;
   const q=p.getBoundingClientRect();if(r.right<=q.left+1||r.left>=q.right-1||r.bottom<=q.top+1||r.top>=q.bottom-1)return false;
  }
  return true;
 };
 // What lies on top of an element must belong to it. Tried at the given parts of its box.
 const covered=(n,r,places)=>{
  if(css(n).pointerEvents==='none')return null;
  for(const [fx,fy] of places){
   const x=r.left+r.width*fx,y=r.top+r.height*fy,hit=doc.elementFromPoint(x,y);
   if(!hit||n.contains(hit)||hit.contains(n)||hit.closest('label')?.contains(n)||hit.closest('.left,#ruler,.fxSearch,.resize,.black')||!root.contains(hit))continue;
   let seen=true;
   for(let p=n;p&&seen;p=p.parentElement){const s=css(p);if(open(s))continue;const c=p.getBoundingClientRect(),line=side=>p===n?0:parseFloat(s['border'+side+'Width']);
    // The browser cuts at the inside of the border, and the shade beside the steps is one.
    seen=x>c.left+line('Left')&&x<c.right-line('Right')&&y>c.top+line('Top')&&y<c.bottom-line('Bottom');}
   if(seen)return hit;
  }
  return null;
 };
 const leaves=n=>{
  const range=doc.createRange();range.selectNodeContents(n);const t=range.getBoundingClientRect(),r=n.getBoundingClientRect();
  return t.width>0&&(t.left<r.left-1||t.right>r.right+1||t.top<r.top-1||t.bottom>r.bottom+1);
 };
 const walk=doc.createTreeWalker(root,view.NodeFilter.SHOW_TEXT);
 for(let t=walk.nextNode();t;t=walk.nextNode()){
  const n=t.parentElement,text=t.textContent.trim();
  if(!text||/^(SCRIPT|STYLE|OPTION|OPTGROUP|TITLE|TEXTAREA)$/.test(n.tagName)||!shown(n))continue;
  const s=css(n);if(parseFloat(s.fontSize)<1)continue;
  const back=behind(n),front=parse(s.color);front[3]*=dim(n);
  const ratio=contrast(hex(over(front,back)),hex(back));
  if(ratio<4.5)say('text '+ratio.toFixed(1),n,text.slice(0,30));
  if(geometry){
   const range=doc.createRange();range.selectNodeContents(t);const by=covered(n,range.getBoundingClientRect(),[[.03,.5],[.5,.5],[.97,.5]]);
   if(by)say('text covered',n,text.slice(0,30)+' by '+label(by));
  }
  if(parseFloat(s.fontSize)<11.4*fit)say('small text '+s.fontSize,n,text.slice(0,30));
 }
 const controls=[...root.querySelectorAll(interactive)].filter(shown);
 if(count)count.controls=controls.length;
 for(const n of controls){
  const s=css(n),r=n.getBoundingClientRect();
  if(n.matches('select,input:not([type=checkbox]):not([type=color]):not([type=range]),textarea')){
   const back=behind(n),front=parse(s.color);front[3]*=dim(n);const ratio=contrast(hex(over(front,back)),hex(back));
   if(ratio<4.5)say('text '+ratio.toFixed(1),n,(n.value||'').slice(0,20));
  }
  const name=n.getAttribute('aria-label')||n.labels?.[0]?.textContent.trim()||n.textContent.trim()||n.title;
  if(!name)say('no name',n,'');
  // Unreadable without a word: an icon alone needs a tooltip.
  const words=[...n.childNodes].some(c=>c.textContent.trim()&&(c.nodeType===3?parseFloat(s.fontSize)>1:parseFloat(css(c).fontSize)>1&&css(c).display!=='none'));
  if(n.tagName==='BUTTON'&&!words&&!n.title)say('icon without tooltip',n,name||'');
  // What counts is the area that answers, which may be larger than the picture.
  if(n.matches('.knob')){
   const own=view.getComputedStyle(n,'::before'),zoom=r.width/(n.offsetWidth||1),reach=(side,size)=>Math.max(side,own.content==='none'?0:(parseFloat(size)||0)*zoom);
   const w=reach(r.width,own.width),h=reach(r.height,own.height);if(w<23.5*fit||h<23.5*fit)say('knob '+w.toFixed(0)+' × '+h.toFixed(0),n,name||'');
  }
  if(n.matches('button,select,input:not([type=checkbox]),textarea')&&!n.disabled){
   const border=parse(s.borderTopColor),wide=Math.max(parseFloat(s.borderTopWidth),parseFloat(s.borderBottomWidth)),fill=parse(s.backgroundColor);
   const outside=behind(n.parentElement),o=dim(n),edge=wide&&border[3]?[...border.slice(0,3),border[3]*o]:null;
   const best=Math.max(edge?contrast(hex(over(edge,outside)),hex(outside)):0,fill[3]?contrast(hex(over([...fill.slice(0,3),fill[3]*o],outside)),hex(outside)):0);
   // A control without edge and fill shows only its text or icon, which the text rule covers.
   if((edge||fill[3])&&best<3)say('edge '+best.toFixed(1),n,(name||'').slice(0,30));
  }
 }
 if(!geometry)return [...found];
 for(const n of root.querySelectorAll('button,label,h2,h3,output,.caps,small,span,strong,select')){
  if(!shown(n))continue;
  const s=css(n);
  if(n.scrollWidth>n.clientWidth+1&&n.clientWidth&&s.overflowX!=='visible'&&!n.matches('canvas')){
   if(!n.matches('.name,.label,.sampleName,.fxName,.details,.trackLabel,.layerName,#projectName,.phoneTitle span,#dialogTitle,#laneName,#hint,#rollTip,#plHint,#mixHelp,.mixHeader strong,.pad strong,.fileRow *,.sampleTransport,.sourceBar .grow'))say('cut off',n,n.textContent.trim().slice(0,40));
  }
  if(n.matches('button')&&s.overflowX==='visible'&&parseFloat(s.fontSize)>1&&leaves(n))say('text leaves the button',n,n.textContent.trim().slice(0,40));
 }
 const boxes=controls.filter(n=>!n.matches('.black')&&!n.closest('#trackTitles')).map(n=>[n,n.getBoundingClientRect()]);
 for(let i=0;i<boxes.length;i++){
  const [a,r]=boxes[i];
  for(let p=a.parentElement;p;p=p.parentElement){
   const s=css(p),q=p.getBoundingClientRect();if(/auto|scroll/.test(s.overflowX+s.overflowY))break;
   if(s.overflowX==='hidden'&&(r.right>q.right+1||r.left<q.left-1)||s.overflowY==='hidden'&&(r.bottom>q.bottom+1||r.top<q.top-1)){say('cut by its panel',a,(a.title||a.textContent).slice(0,30));break;}
  }
  const by=covered(a,r,[[.5,.5],[.12,.5],[.88,.5],[.5,.12],[.5,.88]]);
  if(by)say('covered',a,(a.getAttribute('aria-label')||a.title||'').slice(0,30)+' by '+label(by));
  // Only what no scroll bar can bring back counts as outside.
  if(r.right>view.innerWidth+1||r.left<-1||r.bottom>view.innerHeight+1){
   let p=a.parentElement;while(p&&!/auto|scroll/.test(css(p).overflowX+css(p).overflowY))p=p.parentElement;
   if(!p||p===doc.documentElement||p===doc.body)say('outside the window',a,(a.title||a.textContent).slice(0,30));
  }
  for(let k=i+1;k<boxes.length;k++){
   const [b,q]=boxes[k];
   if(r.right-q.left<=1.5||q.right-r.left<=1.5||r.bottom-q.top<=1.5||q.bottom-r.top<=1.5||a.contains(b)||b.contains(a))continue;
   const x=(Math.max(r.left,q.left)+Math.min(r.right,q.right))/2,y=(Math.max(r.top,q.top)+Math.min(r.bottom,q.bottom))/2,top=doc.elementFromPoint(x,y);
   // Hidden under a sticky head, or cut away by a scroll box.
   if(!top||!(a.contains(top)||b.contains(top)||top.contains(a)||top.contains(b)))continue;
   if([a,b].some(n=>{for(let p=n.parentElement;p;p=p.parentElement){const s=css(p);if(s.overflowX!=='visible'||s.overflowY!=='visible'){const c=p.getBoundingClientRect();if(x<c.left||x>c.right||y<c.top||y>c.bottom)return true;}if(s.position==='sticky')return true;}return false;}))continue;
   say('overlap',a,'and '+label(b));
  }
 }
 for(const n of root.querySelectorAll('.topbar,.toolbar,.heading,.rollTools,#arrangeTools,.foot,.inputControls'))if(shown(n)&&n.scrollWidth>n.clientWidth+1)say('row too wide',n,n.scrollWidth+' in '+n.clientWidth);
 return [...found];
}
