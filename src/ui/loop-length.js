// How long a loop is, in bars and tempo: a list with what fits, the best guess first, and a tempo to type. Chop and Stretch ask for it.
import * as limits from '../core/limits.js';
import {clamp} from '../core/math.js';
import {beatsFit,guessLoop,loopAt,quietAfter,BEATS_MOST} from '../core/chop.js';
import {el} from './dom.js';
import {field} from './controls.js';

const near=(a,b)=>Math.abs(a-b)<.05,show=bpm=>Math.round(bpm*10)/10;
export const lengthName=(beats,bpm)=>(beats%4?beats+(beats===1?' beat':' beats'):beats/4+(beats===4?' bar':' bars'))+' · '+show(bpm)+' BPM';
// `most` is the most beats that can be used. `say` tells why a tempo cannot be. After start() `now` is what was chosen: beats, bpm and length in seconds.
export function loopLength(row,{change,say=()=>{},most=Infinity}){
 const list=field(row,'Length of the loop',el('select')),typed=field(row,'Its tempo',el('input'));Object.assign(typed,{type:'number',min:limits.TEMPO_MIN,max:limits.TEMPO_MAX,step:.1});
 let all=[],rest=null,seconds=0,song=0;const picker={now:null,list,typed,start,go};list.disabled=typed.disabled=true;
 const choice=(beats,bpm)=>({beats,bpm,length:beats*60/bpm});
 function fill(groups,at){
  all=[];list.replaceChildren();
  for(const [name,items] of groups){
   if(!items.length)continue;const box=el('optgroup');box.label=name;
   for(const c of items){const o=el('option','',lengthName(c.beats,c.bpm)+(near(c.bpm,song)?', like your song':''));o.value=all.length;all.push(c);box.append(o);}
   list.append(box);
  }
  pick(all.indexOf(at));
 }
 function pick(i){picker.now=all[i];list.value=i;typed.value=show(picker.now.bpm);}
 let groups=[];
 function start(channels,rate,tempo,hits,songTempo=tempo,known=0){
  seconds=channels[0].length/rate;rest=quietAfter(channels,rate);song=songTempo;const best=guessLoop(channels,rate,tempo,hits);if(!best)return null;
  const same=(a,b)=>a.beats===b.beats&&(near(a.bpm,b.bpm)||!best.fades),fit=length=>beatsFit(length).filter(b=>b<=most).map(b=>choice(b,b*60/length)),others=best.fades?fit(best.length).filter(c=>!same(c,best)):[],whole=fit(seconds).filter(c=>!same(c,best));
  groups=[['Best guess',[best]],['Without the end that fades',others],[best.fades?'The whole sound':'Or',whole]];fill(groups,best);list.disabled=typed.disabled=false;
  // A tempo that is known already is no guess.
  if(known&&Math.abs(known-picker.now.bpm)>1e-9)type(known);return picker.now;
 }
// Back to a choice that `now` was before.
 function go(choice){const at=all.indexOf(choice);if(at<0)fill([['Your tempo',[choice]],...groups],choice);else pick(at);}
 list.onchange=()=>{pick(Number(list.value));change();};
 typed.onchange=()=>{if(!Number.isFinite(typed.valueAsNumber))typed.value=show(picker.now.bpm);else if(type(show(typed.valueAsNumber)))change();};
 function type(value){
  const bpm=clamp(value,limits.TEMPO_MIN,limits.TEMPO_MAX),beats=loopAt(seconds,bpm,rest,4)||loopAt(seconds,bpm,rest,1)||Math.max(1,Math.ceil(seconds*bpm/60-.1));
  if(beats>most){typed.value=show(picker.now.bpm);say('At '+show(bpm)+' BPM this sound has '+Math.ceil(beats/4)+' bars, and a pattern holds '+most/4+'. Put it into the Timeline, split off the part you want, and chop that.');return false;}
  const mine=choice(beats,bpm);fill([['Your tempo',[mine]],...groups],mine);return true;
 }
 return picker;
}
export {BEATS_MOST};
