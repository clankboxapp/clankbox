import {instrumentFor} from '../../core/registry.js';
import {channelTarget,targetInfo} from '../../core/automation.js';
import {Project} from '../../core/project.js';
import {guessScale,scales} from '../../core/scale.js';
import {clamp} from '../../core/math.js';
import {colors,fade} from '../../theme.js';
import {engine} from '../../engine/audio-engine.js';
import {$,btn,canvas2d,el,tint} from '../../ui/dom.js';
import {actionButton,drag,fieldControl,formatTimeParam,modal} from '../../ui/controls.js';
import {commitEdit} from '../../ui/history.js';
import {openWindow,windowFoot} from '../../ui/oscillators.js';
import {instrumentPresetTools} from '../../ui/presets.js';

const percent=v=>Number((v*100).toFixed(1))+'%',waitText=v=>v?Math.round(v*1000)+' ms':'Off',MARGIN=26;
// A chord as a hand holds it, in the key of the song: its root low, then up across six strings.
function chordKeys(){const {root,mode}=guessScale(Project),low=40+((root-4)%12+12)%12,third=scales[mode].includes(4)?4:3;return [0,7,12,12+third,19,24].map(k=>low+k);}
export default function pluckEditor(c,colorFocus=false){
 const def=instrumentFor(c),title=def.label;
 if(colorFocus){
  const box=modal(title),color=el('input');color.type='color';color.value=c.color;color.title='Channel color';
  box.append(color);actionButton('Apply color',()=>{c.color=color.value;commitEdit('Recolor channel');});color.focus();return;
 }
 const box=openWindow(c,title,'pluckEditor','acid'),dialog=$('dialog'),panel=el('div','windowBody pluckPanel'),refreshers=[];
 instrumentPresetTools(box,c);tint(panel,c.color,'accent');panel.dataset.instrument=def.id;box.append(panel);
 const edited=()=>{const pick=box.querySelector('.presetTools select');if(pick)pick.value='';};
 const set=(key,v)=>{engine.change(()=>c[key]=v);edited();};
 // The string itself: take it where you want to pluck it, and how far you pull says how hard.
 const canvas=el('canvas','bandPicture'),{place,hard}=def.params;
 canvas.setAttribute('role','img');canvas.title='Pull the string and let go. Where you take it is Place, how far you pull is Force';canvas.setAttribute('aria-label','The string. The knobs Place and Force below change the same things.');
 const play=(keys,long=2.4)=>{if(engine.ctx)for(const k of keys)engine.instruments.get(c.id)?.trigger(k,.8,now,long);};let now=0;
 const pluckNow=(keys,long)=>{if(!engine.ctx)return;now=engine.soon();play(keys,long);};
 let pull=null;const ends=w=>[MARGIN,w-MARGIN];
 canvas.onpointerdown=e=>{
  if(e.button)return;e.preventDefault();const r=canvas.getBoundingClientRect(),was={place:c.place,hard:c.hard};
  const take=ev=>{
   const [a,b]=ends(r.width),x=clamp((b-(ev.clientX-r.left))/(b-a),0,1),far=Math.abs(ev.clientY-r.top-r.height/2)/(r.height/2-12);
   const share=clamp(Number(Math.min(x,1-x).toFixed(3)),place.min,place.max),strong=clamp(Number(far.toFixed(3)),hard.min,hard.max);
   pull={x:clamp(ev.clientX-r.left,a+4,b-4),y:clamp(ev.clientY-r.top,10,r.height-10)};if(share!==c.place)set('place',share);if(strong!==c.hard)set('hard',strong);for(const f of refreshers)f();
  };
  take(e);drag(e,take,()=>{pull=null;pluckNow([chordKeys()[2]]);if(was.place!==c.place||was.hard!==c.hard)commitEdit('Pull the string');});
 };
 const tries=el('div','pluckTry');tries.append(el('span','caps','Try it'),
  btn('Low string','Pluck a low note',()=>pluckNow([chordKeys()[0]])),btn('High string','Pluck a high note',()=>pluckNow([chordKeys()[5]])),
  btn('Chord','Strum a chord in the key of your song',()=>pluckNow(chordKeys(),3),'primary'));
 const dials=el('div','dials pluckDials'),choices=el('div','pluckChoices');dials.setAttribute('aria-label','Sound');panel.append(canvas,tries,dials,choices);
 for(const [key,p] of Object.entries(def.params)){
  const cell=el('div','control');cell.dataset.param=key;
  if(p.options){
   const row=el('div','segments'),show=()=>[...row.children].forEach((b,i)=>b.setAttribute('aria-checked',String(p.options[i]===c[key])));row.setAttribute('role','radiogroup');row.setAttribute('aria-label',p.full);
   for(const v of p.options){const b=btn(v,p.full+' '+v+' • '+p.help,()=>{if(c[key]===v)return;set(key,v);commitEdit('Change '+p.full);show();});b.setAttribute('role','radio');row.append(b);}
   cell.append(el('span','caps',p.label),row);choices.append(cell);refreshers.push(show);show();continue;
  }
  dials.append(cell);const target=channelTarget(c,key),format=key==='strum'?waitText:p.unit==='%'?percent:formatTimeParam;
  refreshers.push(fieldControl(cell,{...p,format,get:()=>c[key],set:v=>set(key,v),reset:p.default,action:'Adjust '+p.full,target:targetInfo(target,Project)?target:null}).refresh);
 }
 // The strings that sound swing, the low ones slower and wider, as far as they still ring.
 const paint=()=>{
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w)return;const g=canvas2d(canvas,w,h),[a,b]=ends(w),middle=h/2,t=engine.ctx?.currentTime??0;
  const wide=(.35+.5*c.size)*(b-a)*.55,tall=h*(.42+.4*c.size);g.fillStyle=fade(c.color,.05+.2*c.body);g.beginPath();g.roundRect(b-wide,middle-tall/2,wide+14,tall,tall*.3);g.fill();
  g.fillStyle=fade(colors.night,.75);g.beginPath();g.arc(b-wide*.62,middle,tall*.2,0,2*Math.PI);g.fill();
  g.fillStyle=colors.quiet;g.fillRect(a-3,middle-14,3,28);g.fillRect(b,middle-14,3,28);
  const px=b-c.place*(b-a);g.lineWidth=1.5+c.metal*3;g.strokeStyle=c.color;g.lineCap='round';
  if(pull){g.beginPath();g.moveTo(a,middle);g.lineTo(pull.x,pull.y);g.lineTo(b,middle);g.stroke();}
  else{
   const heard=[...engine.voices].filter(v=>v.channel===c&&v.node&&!v.cancelled&&v.start<=t&&v.end>t).slice(-6),lines=heard.length?heard:[null];
   for(const v of lines){
    const age=v?t-v.start:0,over=v?.releaseTime<t&&c.after==='Stop'?Math.exp(-(t-v.releaseTime)*25):1,swing=v?(h*.3)*Math.exp(-age*3/c.ring)*over*Math.cos(age*(26+v.note*.5))*(1.3-v.note/127):0;
    g.beginPath();g.moveTo(a,middle);for(let i=1;i<=40;i++){const x=i/40;g.lineTo(a+x*(b-a),middle+swing*(Math.sin(Math.PI*x)+.35*Math.sin(2*Math.PI*x)*Math.cos(age*31)));}g.stroke();
   }
   g.fillStyle=colors.text;g.beginPath();g.arc(px,middle,5+c.hard*5,0,2*Math.PI);g.fill();
  }
 };
 const tick=()=>{if(!dialog.open||!panel.isConnected)return;paint();requestAnimationFrame(tick);};
 const refresh=()=>{for(const r of refreshers)r();paint();};
 dialog.editor={channel:c,refresh(){refresh();box.querySelector('.presetTools').refresh();}};
 refresh();windowFoot(c);requestAnimationFrame(tick);
}
