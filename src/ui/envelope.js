import {canvas2d,el,pointIn} from './dom.js';
import {drag} from './controls.js';

// A titled group with one envelope as a graph. Drag its points: across for a
// time, down for Sustain. stages() returns the current values, and controls()
// the knob of each stage, so a drag uses the range, automation and undo of the
// knob. The caller adds the knobs and calls refresh() after a change.
export function envelopeView(title,color,stages,controls){
 const section=el('section','box envelopeView'),canvas=el('canvas');
 section.setAttribute('aria-label',title);canvas.title='Drag a point to shape the '+title.toLowerCase()+'.';
 section.append(el('h3','',title),canvas);
 // Square roots keep short stages visible beside long ones.
 function points(){
  const w=canvas.clientWidth,h=canvas.clientHeight,s=stages(),low=h-5,held=low-(h-10)*s.sustain;
  const widths=[s.attack,s.hold||0,s.decay,.3,s.release].map(Math.sqrt),scale=(w-8)/widths.reduce((a,b)=>a+b);
  let x=4;
  const at=[5,5,held,held,low].map((y,i)=>[x+=widths[i]*scale,y]);
  return {at,scale,low,h};
 }
 section.refresh=canvas.repaint=()=>{
  const w=canvas.clientWidth;
  if(w<20)return;
  const {at,low}=points(),g=canvas2d(canvas);
  g.beginPath();g.moveTo(4,low);for(const p of at)g.lineTo(...p);
  g.strokeStyle=color;g.lineWidth=1.5;g.stroke();g.globalAlpha=.15;g.fillStyle=color;g.fill();g.globalAlpha=1;
  for(const i of stages().hold===undefined?[0,2,4]:[0,1,2,4]){g.beginPath();g.arc(...at[i],2.5,0,Math.PI*2);g.fill();}
 };
 canvas.onpointerdown=e=>{
  if(e.button!==0)return;
  const from=pointIn(canvas,e),{at,scale,h}=points(),start=stages();
  const names=['attack','hold','decay',null,'release'];
  let best=0,near=Infinity;
  at.forEach(([x,y],i)=>{
   // A point under another stays reachable from its right side.
   const d=Math.hypot(from.x-x,from.y-y)-i*.01;
   if(names[i]&&controls()[names[i]]&&d<near){near=d;best=i;}
  });
  const name=names[best],knobs=controls();
  drag(e,ev=>{
   const fine=ev.shiftKey?.1:1,to=pointIn(canvas,ev),root=Math.max(0,Math.sqrt(start[name]||0)+(to.x-from.x)*fine/scale);
   knobs[name].wheelSpec.update(root*root);
   if(name==='decay')knobs.sustain.wheelSpec.update(start.sustain+(from.y-to.y)*fine/(h-10));
  },undefined,'Shape '+title.toLowerCase());
 };
 return section;
}
