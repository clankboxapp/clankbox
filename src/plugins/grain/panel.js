import {instrumentFor} from '../../core/registry.js';
import {channelTarget,targetInfo} from '../../core/automation.js';
import {Project,byId} from '../../core/project.js';
import {starter} from '../../core/starter.js';
import {clamp} from '../../core/math.js';
import {colors,fade} from '../../theme.js';
import {engine} from '../../engine/audio-engine.js';
import {library,noteName} from '../../storage/library.js';
import {$,btn,canvas2d,el,tint,toggle} from '../../ui/dom.js';
import {actionButton,drag,fieldControl,formatTimeParam,modal} from '../../ui/controls.js';
import {commitEdit} from '../../ui/history.js';
import {loadForPlacement,safe,showPicker} from '../../ui/browser.js';
import {openWindow,windowFoot} from '../../ui/oscillators.js';
import {presetTools} from '../../ui/presets.js';
import {LONGEST,picture} from './engine.js';
import {soundOf} from './plugin.js';

const percent=v=>Number((v*100).toFixed(1))+'%',MOST_SEEN=160,BARS=430;
const texts={travel:v=>v?Number(v.toFixed(2))+'×':'Still',density:v=>Number(v.toPrecision(3))+' /s',tune:v=>(v>0?'+':'')+Number(v.toFixed(2))+' st',tone:v=>v>=1000?Number((v/1000).toPrecision(3))+' kHz':Math.round(v)+' Hz',root:noteName};
// The sound a cloud is made of. Its key comes with it, where the library knows one.
export async function takeSound(c,item,label='Load sound into Grain Cloud'){
 await loadForPlacement(item.id);if(byId(c.id)!==c)throw new Error('That channel was removed.');
 engine.change(()=>{
  for(const v of engine.voices)if(v.channel===c)v.stop(engine.ctx.currentTime);
  Object.assign(c,instrumentFor(c).withSound(item));engine.invalidateScore();
 });
 commitEdit(label);library.evict(item.id);
}
const own=c=>!starter.has(c.sampleId);
export default function grainEditor(c,colorFocus=false){
 const def=instrumentFor(c),title=def.label;
 if(colorFocus){
  const box=modal(title),color=el('input');color.type='color';color.value=c.color;color.title='Channel color';
  box.append(color);actionButton('Apply color',()=>{c.color=color.value;commitEdit('Recolor channel');});color.focus();return;
 }
 const box=openWindow(c,title,'grainEditor','acid'),dialog=$('dialog'),panel=el('div','windowBody grainPanel'),refreshers=[];
 tint(panel,c.color,'accent');panel.dataset.instrument=def.id;box.append(panel);
 // A preset brings the sound it was made for, unless there is one of your own. That one and its key stay.
 presetTools(box,def,()=>Object.fromEntries(Object.keys(def.params).map(k=>[k,c[k]])),async(values,factory)=>{
  const name=def.presets.find(p=>Object.keys(p.values).every(k=>p.values[k]===values[k]))?.name,wanted=factory&&!own(c)&&soundOf[name]?starter.get('factory:1:'+soundOf[name]):null;
  if(wanted)await loadForPlacement(wanted.id);if(byId(c.id)!==c)return;
  engine.change(()=>{Object.assign(c,values,wanted?{sampleId:wanted.id,root:wanted.rootNote??60}:{root:c.root});engine.invalidateScore();});
  commitEdit('Load '+def.label+' preset');dialog.editor?.refresh();engine.hit(c);
 },(key,a,b)=>key==='root'||a===b);
 const edited=()=>{const pick=box.querySelector('.presetTools select');if(pick)pick.value='';};
 // What you hold with your hands follows the knob. The notes of the song take it from their next one on.
 const mine=()=>[...engine.voices].filter(v=>v.channel===c&&!v.cancelled&&!v.scheduled&&v.param);
 const set=(key,v)=>{
  engine.change(()=>c[key]=v);if(key!=='root')edited();
  if(def.automated.includes(key)||key==='freeze')for(const voice of mine()){const p=voice.param(key),now=engine.ctx.currentTime;p.cancelScheduledValues(now);p.setValueAtTime(key==='freeze'?+(v==='On'):v,now);}
 };
 const canvas=el('canvas','bandPicture');canvas.setAttribute('role','img');canvas.title='Drag to choose the place. Each dot is a grain that sounds now';
 canvas.setAttribute('aria-label','The sound and the grains that are taken from it. The knob Place below moves the place.');
 canvas.onpointerdown=e=>{
  if(e.button)return;e.preventDefault();const r=canvas.getBoundingClientRect(),was=c.spot,take=ev=>{const v=clamp(Number(((ev.clientX-r.left)/r.width).toFixed(3)),0,1);if(v!==c.spot)set('spot',v);for(const f of refreshers)f();};
  take(e);drag(e,take,()=>{if(c.spot!==was)commitEdit('Move the cloud');});
 };
 const row=el('div','grainSound'),name=el('strong','grow'),load=btn('Load sound','Choose a sound, or open a file of your own',()=>{
  // Come back to this window whether a sound was chosen or not.
  const back=()=>{if(byId(c.id)===c&&!dialog.open)grainEditor(c);};
  dialog.classList.remove('patch','grainEditor');showPicker(safe(async([item])=>{await takeSound(c,item);back();}));dialog.addEventListener('close',()=>setTimeout(back),{once:true});
 },'','folder'),freeze=btn('Freeze','Hold the cloud where it is now',()=>{set('freeze',c.freeze==='On'?'Off':'On');commitEdit(c.freeze==='On'?'Freeze the cloud':'Let the cloud move');for(const f of refreshers)f();});
 row.append(name,load,freeze,btn('Hear it','Play a chord',()=>{if(!engine.ctx)return;const at=engine.soon();for(const k of [0,7,12])engine.instruments.get(c.id)?.trigger(k+(c.root>72?c.root-24:c.root<48?c.root:60),.8,at,2.2);},'primary'));
 const dials=el('div','dials grainDials'),choices=el('div','pluckChoices');dials.setAttribute('aria-label','Sound');panel.append(canvas,row,dials,choices);
 refreshers.push(()=>{const item=library.item(c.sampleId),there=library.cache.has(c.sampleId);name.textContent=there?item?.name??'Sound':'This sound is missing: '+(Project.samples.find(s=>s.id===c.sampleId)?.name??item?.name??'load another one');toggle(freeze,c.freeze==='On');});
 for(const [key,p] of Object.entries(def.params)){
  if(key==='freeze')continue;
  const cell=el('div','control');cell.dataset.param=key;
  if(p.options){
   const group=el('div','segments'),show=()=>[...group.children].forEach((b,i)=>b.setAttribute('aria-checked',String(p.options[i]===c[key])));group.setAttribute('role','radiogroup');group.setAttribute('aria-label',p.full);
   for(const v of p.options){const b=btn(v,p.full+' '+v+' • '+p.help,()=>{if(c[key]===v)return;set(key,v);commitEdit('Change '+p.full);show();});b.setAttribute('role','radio');group.append(b);}
   cell.append(el('span','caps',p.label),group);choices.append(cell);refreshers.push(show);continue;
  }
  dials.append(cell);const target=channelTarget(c,key),format=texts[key]??(p.unit==='%'?percent:formatTimeParam);
  refreshers.push(fieldControl(cell,{...p,format,get:()=>c[key],set:v=>set(key,v),reset:p.default,action:'Adjust '+p.full,target:targetInfo(target,Project)?target:null}).refresh);
 }
 // The sound behind, the place and its surroundings in the middle, and each grain as a dot that goes out as it does.
 let shape=null,dots=[],heads=new Map();
 const bars=()=>{
  const buffer=library.cache.get(c.sampleId)?.normal;if(!buffer)return null;if(shape?.buffer===buffer)return shape;
  const n=Math.min(buffer.length,Math.ceil(LONGEST*buffer.sampleRate)),d=buffer.getChannelData(0),list=new Float32Array(BARS),step=Math.max(1,Math.floor(n/BARS/64));let top=1e-6;
  for(let i=0;i<BARS;i++){let most=0;for(let k=Math.floor(i*n/BARS);k<(i+1)*n/BARS;k+=step)most=Math.max(most,Math.abs(d[k]));list[i]=most;top=Math.max(top,most);}
  return shape={buffer,list:list.map(v=>v/top)};
 };
 picture.id=c.id;picture.see=(voice,{head,grains})=>{
  const at=performance.now();heads.set(voice,head);
  for(let i=0;i<grains.length;i+=5)dots.push({x:grains[i],wide:grains[i+1],y:grains[i+2],high:grains[i+3],long:grains[i+4]*1000,at});
  if(dots.length>MOST_SEEN)dots=dots.slice(-MOST_SEEN);
 };
 const paint=()=>{
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w)return;const g=canvas2d(canvas,w,h),middle=h/2,now=performance.now(),s=bars();
  const far=c.scatter**2*w,x=c.spot*w;g.fillStyle=fade(c.color,.14);g.fillRect(x-far,0,2*far,h);
  g.fillStyle=fade(c.color,.5);if(s)for(let i=0;i<BARS;i++){const tall=Math.max(1,s.list[i]*(h-16));g.fillRect(i*w/BARS,middle-tall/2,Math.max(1,w/BARS-.6),tall);}
  g.fillStyle=colors.text;g.fillRect(x-1,0,2,h);
  for(const [v] of heads)if(v.cancelled||v.end<(engine.ctx?.currentTime??0))heads.delete(v);
  g.fillStyle=c.freeze==='On'?colors.text:c.color;for(const head of heads.values()){const at=head*w;g.beginPath();g.moveTo(at-5,0);g.lineTo(at+5,0);g.lineTo(at,8);g.fill();}
  dots=dots.filter(d=>now-d.at<d.long+120);
  for(const d of dots){const age=(now-d.at)/(d.long+120),size=3+5*Math.min(1,d.long/300);g.fillStyle=fade(d.high?colors.text:c.color,Math.max(0,1-age));g.beginPath();g.arc((d.x+d.wide*Math.min(1,age))*w,middle+d.y*(h-22),size*(1-.5*age),0,2*Math.PI);g.fill();}
 };
 const tick=()=>{if(!dialog.open||!panel.isConnected){if(picture.id===c.id&&!document.querySelector('.grainPanel'))picture.id=null;return;}paint();requestAnimationFrame(tick);};
 const refresh=()=>{for(const r of refreshers)r();paint();};
 dialog.editor={channel:c,refresh(){refresh();box.querySelector('.presetTools').refresh();}};
 refresh();windowFoot(c,null,'Held notes follow the knobs.');requestAnimationFrame(tick);
}
