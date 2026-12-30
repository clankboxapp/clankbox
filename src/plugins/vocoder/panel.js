import {channelColors,colors,fade} from '../../theme.js';
import {clamp} from '../../core/math.js';
import {stripById} from '../../core/project.js';
import {effectTarget} from '../../core/automation.js';
import {sidechainSource} from '../../core/routing.js';
import {engine} from '../../engine/audio-engine.js';
import {canvas2d,el,options} from '../../ui/dom.js';
import {noteName} from '../../storage/library.js';
import {fieldControl} from '../../ui/controls.js';
import {sidechainOptions} from '../../ui/dynamics.js';
import vocoder from './plugin.js';

const FLOOR=-54,loud=x=>20*Math.log10(Math.max(1e-6,x)),keyName=k=>noteName(k).slice(0,-1);
const signed=(v,digits,unit)=>(v>0?'+':'')+v.toFixed(digits)+unit,msText=v=>Number(v.toPrecision(3))+' ms',pct=v=>Math.round(v*100)+'%';
// The bands move like a mouth: what is spoken low on the left, what hisses on the right.
export default function vocoderPanel(panel,fx,edit,id){
 const v=fx.values,defs=vocoder.params,box=el('div','vocoder'),canvas=el('canvas','bandPicture'),said=el('p','infoLine'),cells={};
 canvas.setAttribute('role','img');canvas.title='The bands of the voice, low ones on the left. The one on the right is what hisses';canvas.setAttribute('aria-label',canvas.title);
 const source=sidechainSource(fx),pick=el('div','fxParams vocoderPick');
 const select=(key,list,title)=>{
  const label=el('label'),input=el('select');options(input,list,v[key]);input.title=title;input.setAttribute('aria-label',defs[key].label);
  input.onchange=()=>{const last=defs[key].label;edit('Change Vocoder '+last.toLowerCase(),()=>v[key]=input.value);document.querySelector('.vocoder select[aria-label="'+last+'"]')?.focus();};
  label.append(el('span','caps',defs[key].label),input);if(source&&key!=='sidechain'){label.classList.add('unused');input.disabled=true;}pick.append(label);
 };
 const same=key=>defs[key].options.map(o=>[o,o]);
 select('sidechain',sidechainOptions(id).map(([value,text])=>[value,value==='None'?'Built-in':text]),'What speaks: the synth in here, or the sound of another insert');
 select('notes',same('notes'),'Which notes the built-in synth plays');select('sound',same('sound'),'The tone of the built-in synth');
 const knobs=el('div','fxParams bandLast');
 const knob=(key,caption,format,ours)=>{
  const {label,help,min,max,step,scale,default:reset}=defs[key],cell=el('div','control');knobs.append(cell);cells[key]=cell;if(ours&&source)cell.classList.add('unused');
  fieldControl(cell,{label,help,caption,min,max,step,scale,reset,format,get:()=>v[key],set:x=>{v[key]=x;engine.mixer.sync();},action:'Adjust Vocoder '+label.toLowerCase(),
   target:vocoder.automated.includes(key)?effectTarget(fx,key):null});
 };
 knob('note','Pitch',noteName,true);knob('thick','Thick',pct,true);knob('glide','Glide',msText,true);knob('formant','Formant',x=>signed(x,1,' st'));
 knob('bands','Bands',String);knob('clarity','Clarity',pct);knob('hiss','Hiss',pct);knob('gate','Gate',x=>x.toFixed(0)+' dB');
 knob('attack','Attack',msText);knob('release','Release',msText);knob('width','Width',pct);knob('level','Level',x=>signed(x,1,' dB'));
 box.append(canvas,pick,knobs,said);panel.append(box);
 let bars=[],hiss=0,seen=null,heard=-1e9,text='';
 const chord=held=>held?(v.notes==='Roots'?held.slice(0,1):held).map(keyName).join(' '):null;
 function tell(){
  const quiet=performance.now()-heard>2500,held=chord(seen?.held);
  const now=source?stripById(source).name+' (Insert '+source+') gives the sound here. Its fader does not matter, so pull it down to hear only the words.':
   quiet?'Put a recording of your voice on this insert and press Play.'+(v.notes==='One note'?'':' The synth finds the chords of your song.'):
   v.notes==='One note'?'Speaks on '+noteName(v.note)+'.':held?'Speaks on '+held+', from the chords of your song.':'No chords in the song yet, so it speaks on '+noteName(v.note)+'.';
  if(now!==text)said.textContent=text=now;
 }
 function paint(){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w)return;
  const g=canvas2d(canvas,w,h),count=bars.length||Math.round(v.bands),room=w-34,step=room/count,middle=h/2,wide=Math.max(2,step*.68);
  const bar=(x,size,wide,color)=>{const tall=Math.max(1.5,size*(h/2-8));g.fillStyle=fade(color,.35+.65*size);g.beginPath();g.roundRect(x,middle-tall,wide,tall*2,Math.min(wide/2,tall));g.fill();};
  for(let b=0;b<count;b++)bar(8+(b+.5)*step-wide/2,bars[b]??0,wide,b<count/3?channelColors.grape:b<count*2/3?channelColors.sky:channelColors.mint);
  g.fillStyle=colors.line;g.fillRect(w-21,10,1,h-20);bar(w-15,hiss,8,channelColors.lemon);
 }
 const height=x=>clamp(1-(loud(x)+6)/(FLOOR+6),0,1);
 panel.live=stats=>{
  if(stats?.bands&&stats!==seen){
   seen=stats;if(bars.length!==stats.bands.length)bars=Array(stats.bands.length).fill(0);
   stats.bands.forEach((x,b)=>{bars[b]=Math.max(height(x*3),bars[b]-.05);});hiss=Math.max(height(stats.hiss*2),hiss-.06);
   if(bars.some(x=>x>.08))heard=performance.now();
  }
  tell();paint();
 };
 tell();
}
