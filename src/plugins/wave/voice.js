// What one note of Wave Synth needs from the channel, worked out on the main thread. No DOM and no audio nodes.
import {LFOS,ENVELOPES,FILTER_KINDS,RATE_BARS,RATE_QUARTERS,REACH,ROUTES,BOTH_SIDES,SOURCES,TARGETS,shapeAt,waveParams} from './plugin.js';

// The curve of an LFO as 257 values, the last one being the end of the round.
const curves=new Map();
export function curveOf(shape){
 const key=JSON.stringify(shape);let curve=curves.get(key);
 if(!curve){curve=Float32Array.from({length:257},(_,i)=>shapeAt(shape,i/256));curves.set(key,curve);if(curves.size>64)curves.delete(curves.keys().next().value);}
 return curve;
}
// Rounds in a second. `quarter` is the length of a quarter note, `bar` the quarters of a bar.
export const lfoHz=(c,n,quarter,bar)=>{const rate=c['l'+n+'Rate'];return c['l'+n+'Sync']==='On'?1/(quarter*(RATE_BARS[rate]?RATE_BARS[rate]*bar:RATE_QUARTERS[rate])):c['l'+n+'Hz'];};
export const tableId=(c,k)=>c[k+'Table']==='Own'&&c[k+'Own']?'own '+c[k+'Own']:c[k+'Table']==='Own'?'Basics':c[k+'Table'];
export function waveOptions(c,note,velocity,seed,{quarter,bar}){
 const osc=k=>({table:tableId(c,k),on:c[k+'On']==='On',voices:c[k+'Voices'],phase:c[k+'Phase'],to:ROUTES.indexOf(c[k+'To']),
  pan:c[k+'Pan'],semi:c[k+'Semi'],fine:c[k+'Fine'],detune:c[k+'Detune'],spread:c[k+'Spread']});
 const filter=n=>{const k='f'+n;return {on:c[k+'On']==='On',kind:FILTER_KINDS.indexOf(c[k+'Kind']),drive:c[k+'Drive'],track:2**(c[k+'Key']*(note-60)/12)};};
 return {seed,velocity,key:Math.max(-1,Math.min(1,(note-60)/60)),osc:[osc('a'),osc('b')],filters:[filter(1),filter(2)],beside:c.order==='Side by side',
  sub:c.subOn==='On'?{level:c.subLevel,ratio:2**c.subOct,to:ROUTES.indexOf(c.subTo)}:null,noise:{level:c.noiseLevel,tone:c.noiseTone,to:ROUTES.indexOf(c.noiseTo)},
  env:Array.from({length:ENVELOPES},(_,i)=>({a:c['e'+(i+1)+'A'],d:c['e'+(i+1)+'D'],s:c['e'+(i+1)+'S'],r:c['e'+(i+1)+'R']})),
  lfo:Array.from({length:LFOS},(_,i)=>({hz:lfoHz(c,i+1,quarter,bar),curve:curveOf(c['l'+(i+1)+'Shape']),start:['With song','Each note','Once'].indexOf(c['l'+(i+1)+'Start'])})),
  links:c.links.filter(l=>l.amount).map(l=>[SOURCES.indexOf(l.from),TARGETS.indexOf(l.to),l.amount*(REACH[l.to]??1)])};
}
// Where a connection takes its knob, from 0 to 1: LFOs, Key and Random go to both sides, the others to one.
export function movement(c,link){
 const p=waveParams[link.to],at=p.scale==='log'?Math.log(c[link.to]/p.min)/Math.log(p.max/p.min):(c[link.to]-p.min)/(p.max-p.min);
 const far=link.amount*(REACH[link.to]??1)/(p.scale==='log'?Math.log2(p.max/p.min):p.max-p.min),hold=x=>Math.max(0,Math.min(1,x));
 return BOTH_SIDES.includes(link.from)?[hold(at-Math.abs(far)),hold(at+Math.abs(far))]:[hold(Math.min(at,at+far)),hold(Math.max(at,at+far))];
}
// How much a filter lets through at `hz`, 1 being all of it.
export function filterLevel(kind,cut,res,hz){
 const w=hz/cut,part=(k,top)=>Math.abs(top)/Math.hypot(1-w*w,k*w),k=(kind==='Low 24'?.765:1.414)*.035**res;
 return kind==='Low 12'?part(k,1):kind==='Low 24'?part(k,1)*part(1.848,1):kind==='Band'?part(k,Math.max(k,.3)*w):kind==='High 12'?part(k,w*w):part(k,1-w*w);
}
