const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
const range = n => Array.from({length:n},(_,i)=>i);
const pad = (n,len=2) => String(n).padStart(len,'0');
function parameterAxis(min,max,step,scale){
 if(scale==='log'){
  const offset=min>0?0:step-min,base=min+offset,span=Math.log((max+offset)/base);
  return {unit:v=>Math.log((v+offset)/base)/span,value:t=>base*Math.exp(span*t)-offset};
 }
 return {unit:v=>(v-min)/(max-min),value:t=>min+t*(max-min)};
}
 // The anchor maps straight sixteenths to audio time. Swing displaces odd hits
 // by up to half a step. The inverse map keeps pause/resume phase continuous.
 // Pairs count from the start of the song. A loop region that starts at an odd
 // `origin` starts inside one: its first step comes late, in every pass. Until then
 // the position stands still. Where the end cuts a pair, the last step is straight.
const swung=(step,len,odd)=>step>=0&&(len%2||odd)?step%len:step;
function warp(step,len,swing,origin=0){
  const odd=origin%2,local=swung(step,len,odd);
  if((len+odd)%2&&local>=len-1)return step;
  const x=local+odd,r=x-Math.floor(x/2)*2,width=1+swing*.5;
  return step-r+(r<=1?r*width:width+(r-1)*(2-width));
 }
function unwarp(step,len,swing,origin=0){
  const odd=origin%2,local=swung(step,len,odd);
  if(odd&&local>=0&&local<=swing*.5)return step-local;
  if((len+odd)%2&&local>=len-1)return step;
  const x=local+odd,r=x-Math.floor(x/2)*2,width=1+swing*.5;
  return step-r+(r<=width?r/width:1+(r-width)/(2-width));
 }
// Where a sound ends. The end of a region is not the late start of its next pass.
const warpEnd=(step,len,swing,origin=0)=>warp(origin%2?step-1e-9:step,len,swing,origin);
// The position of a sound that does not swing, at a time in straight steps. One
// before the first step of a region is `early` by that many steps.
function unswung(time,len,swing,origin=0){
 const pos=unwarp(time,len,swing,origin),early=warp(pos,len,swing,origin)-time;
 return early>1e-9?{pos,early}:{pos};
}
// A whole number of 32 bits that depends on nothing but these whole numbers.
export function hashOf(...parts){
 let x=0x9e3779b9;
 for(const part of parts){
  x=Math.imul(x^part,0x21f0aaad);x^=x>>>15;
  x=Math.imul(x,0x735a2d97);x=(x^(x>>>15))+0x9e3779b9|0;
 }
 x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);
 return (x^(x>>>16))>>>0;
}
// The same as an even number from 0 to 1.
export const drawFor=(...parts)=>hashOf(...parts)/4294967296;
// A step with a chance sounds when this is below it. `at` counts steps from the start of the song.
export const stepDraw=(at,pattern,clip,channel,i)=>drawFor(Math.round(at*4096),pattern.id,clip?.id||0,channel.id,i);
// Neighbouring seeds, such as two hits of one key, start far apart in a stream.
export function mixSeed(seed){
 let x=Math.imul(seed^(seed>>>16),0x7feb352d);
 x=Math.imul(x^(x>>>15),0x846ca68b);
 return x^x>>>16;
}
// The sample a sound starts on. Halfway between two is always the earlier one,
// so rounding of the clock cannot move a hit from one playback to the next.
export const frameAt=(time,rate)=>Math.round(time*rate-1e-3);
export {clamp,range,pad,parameterAxis,warp,unwarp,warpEnd,unswung};
