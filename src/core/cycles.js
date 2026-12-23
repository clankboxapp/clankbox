// Single-cycle shapes for an oscillator. The whole sound becomes one cycle of
// CYCLE points, saved in the song as 16-bit PCM text: "name:base64".
import {CYCLE,CYCLE_FLOOR,CYCLE_SILENCE,CYCLE_SOURCE} from './limits.js';
import {clamp} from './math.js';

const HARMONICS=CYCLE/2-1;
// Cosine and sine amounts of each harmonic. Rotation avoids a trig call per point.
function harmonics(data,count){
 const n=data.length,a=new Float64Array(count+1),b=new Float64Array(count+1);
 for(let k=1;k<=count;k++){
  const step=2*Math.PI*k/n,cs=Math.cos(step),sn=Math.sin(step);
  let c=1,s=0,x=0,y=0;
  for(let i=0;i<n;i++){
   x+=data[i]*c;y+=data[i]*s;
   const next=c*cs-s*sn;s=s*cs+c*sn;c=next;
  }
  a[k]=2*x/n;b[k]=2*y/n;
 }
 return {a,b};
}
function shape({a,b}){
 const out=new Float64Array(CYCLE);
 for(let k=1;k<a.length;k++){
  if(!a[k]&&!b[k])continue;
  for(let i=0;i<CYCLE;i++){const w=2*Math.PI*(k*i%CYCLE)/CYCLE;out[i]+=a[k]*Math.cos(w)+b[k]*Math.sin(w);}
 }
 return out;
}
function encode(name,data){
 let peak=0;for(const x of data)peak=Math.max(peak,Math.abs(x));
 if(!(peak>1e-5)||!Number.isFinite(peak))throw new Error('Nothing audible was found in that sound. Choose another one.');
 let bytes='';
 for(const x of data){const v=Math.round(clamp(x/peak,-1,1)*32767)&65535;bytes+=String.fromCharCode(v&255,v>>8);}
 return (name.replace(/:/g,' ').trim().slice(0,60)||'Loaded shape')+':'+btoa(bytes);
}
const format=new RegExp('^[^:]{1,60}:[A-Za-z0-9+/]{'+(Math.ceil(CYCLE*2/3)*4-1)+'}=$');
export const validCycle=text=>typeof text==='string'&&(text===''||format.test(text));
export const cycleName=text=>text.slice(0,Math.max(0,text.indexOf(':')));
export function cycleSamples(text){
 const bytes=atob(text.slice(text.indexOf(':')+1)),out=new Float32Array(CYCLE);
 for(let i=0;i<CYCLE;i++){const v=bytes.charCodeAt(2*i)|bytes.charCodeAt(2*i+1)<<8;out[i]=(v<<16>>16)/32767;}
 return out;
}
const spectra=new Map();
export function cycleSpectrum(text){
 let result=spectra.get(text);
 if(!result){
  if(spectra.size>=24)spectra.delete(spectra.keys().next().value);
  result=harmonics(cycleSamples(text),HARMONICS);spectra.set(text,result);
 }
 return result;
}
// The first audible part of a sound that starts with silence. Others are whole.
function audible(channels){
 const n=channels[0].length;let peak=0;
 for(const data of channels)for(const x of data)peak=Math.max(peak,Math.abs(x));
 const loud=i=>channels.some(data=>Math.abs(data[i])>peak*CYCLE_FLOOR);
 let from=0;while(from<n&&!loud(from))from++;
 if(from===n||from<CYCLE_SILENCE)return channels;
 let to=from+1;
 for(let i=to;i<n&&i-to<CYCLE_SILENCE;i++)if(loud(i))to=i+1;
 return channels.map(data=>data.subarray(from,to));
}
// Rebuild the cycle from its harmonics. This resamples any length without
// smearing the join between the end and the start.
export function makeCycle(name,channels){
 channels=audible(channels);
 const length=channels[0].length,size=Math.min(length,CYCLE_SOURCE),mono=new Float64Array(size);
 for(let i=0;i<size;i++){
  const from=Math.floor(i*length/size),to=Math.max(from+1,Math.floor((i+1)*length/size));
  let sum=0;for(const data of channels)for(let j=from;j<to;j++)sum+=data[j];
  mono[i]=sum/(channels.length*(to-from));
 }
 if(size<8)throw new Error('That sound is too short for a wave shape.');
 return encode(name,shape(harmonics(mono,Math.min(HARMONICS,Math.floor((size-1)/2)))));
}

const formants=(...peaks)=>k=>peaks.reduce((sum,[hz,width,level])=>sum+level*Math.exp(-(((k*130-hz)/width)**2)),0)+.12/k;
const pulse=width=>k=>[2*Math.sin(Math.PI*k*width)/(Math.PI*k)*Math.cos(Math.PI*k*width),2*Math.sin(Math.PI*k*width)**2/(Math.PI*k)];
const partials=table=>k=>table[k]??0;
const recipes={
 Organ:partials({1:1,2:.8,3:.55,4:.42,6:.3,8:.36,10:.12,12:.1,16:.14}),
 Hollow:k=>k%2?.9/k**1.25:0,
 'Vowel A':formants([730,170,1],[1090,160,.62],[2440,240,.2]),
 'Vowel O':formants([430,130,1],[820,140,.42],[2500,260,.06]),
 'Pulse 25%':pulse(.25),
 'Pulse 12%':pulse(.12),
 'Bell-ish':partials({1:1,3:.18,4:.5,7:.34,11:.24,15:.16,20:.1,26:.06}),
 Glass:partials({1:1,2:.06,5:.3,9:.22,14:.15,22:.08}),
 Reed:k=>k<30?(k%2?1:.35)/k**.7*Math.exp(-k/9):0,
 'Soft saw':k=>Math.exp(-k/14)/k
};
let built;
export function factoryCycles(){
 return built??=Object.entries(recipes).map(([name,level])=>{
  const a=new Float64Array(HARMONICS+1),b=new Float64Array(HARMONICS+1);
  for(let k=1;k<=HARMONICS;k++){const v=level(k);[a[k],b[k]]=Array.isArray(v)?v:[0,v];}
  return encode(name,shape({a,b}));
 });
}
