// Rack steps as the piano roll shows them. The step stays the only record: a
// step note reads and writes it, so the rack and the roll cannot disagree.
import {STEP_KEY,STEP_RANGE as RANGE} from './limits.js';
import {clamp,unwarp,warp} from './math.js';

class StepNote{
 constructor(step,index,length){this.id='step'+index;this.index=index;this.start=index;this.length=length;this.step=step;}
 get key(){return STEP_KEY+Math.round(this.step.pitch);}
 // What the instrument plays. Older songs may hold a pitch between two keys.
 get pitch(){return STEP_KEY+this.step.pitch;}
 get velocity(){return this.step.velocity;}
 set velocity(v){this.step.velocity=v;}
}
// `hold(key)` is how long the instrument holds a step in seconds, or null when
// it plays to its own end. Seconds become steps through the swing. Without timing
// every step is one step long.
export function stepLength(i,key,p,{hold=()=>null,stepSeconds,swing}={}){
 const seconds=hold(key);
 return seconds==null?1:unwarp(warp(i,p.length,swing)+seconds/stepSeconds,p.length,swing)-i;
}
export function readSteps(p,channel,timing){
 const list=[];
 for(let i=0;i<p.length;i++){
  const step=p.tracks[channel][i];
  if(!step.on)continue;
  const n=new StepNote(step,i,1);n.length=stepLength(i,n.key,p,timing);list.push(n);
 }
 return list;
}
// Every picked step must land inside the pattern on a free cell.
export const stepsFit=(base,picked,dx)=>picked.every(i=>base[i+dx]&&(!base[i+dx].on||picked.includes(i+dx)));
export function placeSteps(track,base,picked,dx,dy){
 base.forEach((step,i)=>Object.assign(track[i],step));
 for(const i of picked)track[i].on=false;
 for(const i of picked)Object.assign(track[i+dx],base[i],{pitch:clamp(base[i].pitch+dy,-RANGE,RANGE)});
}
export const pitchRoom=steps=>[-RANGE-Math.min(...steps.map(s=>s.pitch)),RANGE-Math.max(...steps.map(s=>s.pitch))];
export function shiftStep(step,amount){step.pitch=clamp(step.pitch+amount,-RANGE,RANGE);}
