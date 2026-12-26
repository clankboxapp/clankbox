// The wave tables of Wave Synth, all worked out here. A table is a row of
// frames, a frame is one cycle. Each cycle exists several times, every one with
// half the harmonics of the last, so that high notes stay clean.
import {TABLE_FRAMES,TABLE_LEVELS,TABLE_SIZE} from './table-size.js';
const TOP=TABLE_SIZE/2,TAU=2*Math.PI,near=(h,at,width)=>Math.exp(-(((h-at)/width)**2));
const mixed=(list,t)=>{const x=t*(list.length-1),i=Math.min(list.length-2,Math.floor(x)),m=x-i;return h=>list[i](h)*(1-m)+list[i+1](h)*m;};
const sine=h=>h===1?1:0,saw=h=>1/h,square=h=>h%2?1.27/h:0,triangle=h=>h%2?(h%4===1?.81:-.81)/h**2:0;
// The mouth: three bumps of loud harmonics. A cycle is thought of as 110 Hz.
const mouth=(...bumps)=>h=>bumps.reduce((s,[hz,level,width])=>s+level*near(h*110,hz,width),0)*h**-.35+(h===1?.5:0);
const ah=mouth([730,1,130],[1090,.6,150],[2440,.25,220]),ee=mouth([270,1,90],[2290,.45,200],[3010,.3,260]),oh=mouth([570,1,110],[840,.6,120],[2410,.12,220]),oo=mouth([300,1,90],[870,.25,120],[2240,.06,220]);
// Each table gives, for a place t from 0 to 1, a level for every harmonic, or
// with `wave` the cycle itself for x from 0 to 1.
export const TABLES={
 'Basics':{harmonics:t=>mixed([sine,triangle,saw,square],t)},
 'Pulse':{harmonics:t=>{const w=.5-.47*t;return h=>Math.sin(Math.PI*h*w)*1.27/h;}},
 'Bright to dark':{harmonics:t=>{const top=2+400*(1-t)**3;return h=>saw(h)/(1+(h/top)**4);}},
 'Vowels':{harmonics:t=>mixed([oo,oh,ah,ee],t)},
 'Throat':{harmonics:t=>{const a=3+22*t,b=9+38*t*t;return h=>saw(h)*(.12+1.6*near(h,a,2+a*.18)+1.1*near(h,b,2+b*.14));}},
 'Growl':{wave:t=>x=>Math.sin(TAU*x+(1+7*t)*Math.sin(TAU*2*x)*(.6+.4*Math.sin(TAU*x)))*(1-.35*t)+.45*t*Math.sin(TAU*3*x+4*t*Math.sin(TAU*x))},
 'Fold':{wave:t=>x=>Math.sin((1+9*t)*Math.sin(TAU*x)+.6*t)},
 'Sync':{wave:t=>x=>{const y=x*(1+6*t)%1;return (1-2*y)*(1-x**6);}},
 'Glass':{harmonics:t=>{const list=[1,2,4,7,11,16,23,31];return h=>{const i=list.indexOf(h);return i<0?0:Math.exp(-((i-t*6)**2)/3.2)+(h===1?.4:0);};}},
 'Organ':{harmonics:t=>{const list=[1,2,3,4,6,8,10,12,16];return h=>{const i=list.indexOf(h);return i<0?0:Math.min(1,Math.max(0,1+t*9-i))/(1+i*.22);};}},
 'Comb':{harmonics:t=>h=>saw(h)*Math.abs(Math.cos(Math.PI*h*(.03+.22*t)))**1.5},
 'Hollow':{harmonics:t=>h=>saw(h)*(h%2?1:1-t)*(1-t*.75*near(h,3,.8))*(h>1&&h%5===0?1+2*t:1)},
 'Broken':{harmonics:t=>{return h=>{const r=Math.sin(h*127.1+Math.floor(t*7.99)*3.7)*43758.5453,z=r-Math.floor(r);return h>64?0:z**(1+3*t)/h**.8*(h===1?1.6:1);};}},
 'Steps':{wave:t=>x=>{const n=Math.round(32-28*t);return Math.round(Math.sin(TAU*Math.floor(x*n)/n)*n/2)/(n/2);}}
};
// A fast transform in place. Forward turns samples into parts, and the other way round when `back` is 1.
const COS=Float64Array.from({length:TOP},(_,k)=>Math.cos(TAU*k/TABLE_SIZE)),SIN=Float64Array.from({length:TOP},(_,k)=>Math.sin(TAU*k/TABLE_SIZE));
function transform(re,im,back){
 const n=TABLE_SIZE;
 for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j|=bit;if(i<j){let x=re[i];re[i]=re[j];re[j]=x;x=im[i];im[i]=im[j];im[j]=x;}}
 for(let half=1,skip=TOP;half<n;half*=2,skip/=2)for(let k=0;k<half;k++){
  const c=COS[k*skip],s=back?SIN[k*skip]:-SIN[k*skip];
  for(let i=k;i<n;i+=2*half){const j=i+half,a=re[j]*c-im[j]*s,b=re[j]*s+im[j]*c;re[j]=re[i]-a;im[j]=im[i]-b;re[i]+=a;im[i]+=b;}
 }
}
// The sine and cosine part of every harmonic of one cycle.
function parts(cycle){
 const re=Float64Array.from(cycle),im=new Float64Array(TABLE_SIZE);transform(re,im,0);
 return h=>[-2*im[h]/TABLE_SIZE,2*re[h]/TABLE_SIZE];
}
// `frames` is a list of functions that give the sine and cosine part of harmonic h. Two cycles fit into one transform.
function build(frames){
 const data=new Float32Array(frames.length*TABLE_LEVELS*TABLE_SIZE),a=new Float64Array(TOP),b=new Float64Array(TOP),re=new Float64Array(TABLE_SIZE),im=new Float64Array(TABLE_SIZE);
 frames.forEach((part,f)=>{
  let power=0,peak=0;const whole=f*TABLE_LEVELS*TABLE_SIZE;
  for(let h=1;h<TOP;h++){[a[h],b[h]]=part(h);power+=a[h]**2+b[h]**2;}
  for(let level=0;level<TABLE_LEVELS;level+=2){
   re.fill(0);im.fill(0);
   for(const [k,turn] of [[level,0],[level+1,1]])for(let h=1,top=Math.min(TOP>>k,TOP-1);h<=top&&k<TABLE_LEVELS;h++){
    const x=b[h]/2,y=-a[h]/2,m=TABLE_SIZE-h;
    if(turn){re[h]-=y;im[h]+=x;re[m]+=y;im[m]+=x;}else{re[h]+=x;im[h]+=y;re[m]+=x;im[m]-=y;}
   }
   transform(re,im,1);data.set(re,whole+level*TABLE_SIZE);if(level+1<TABLE_LEVELS)data.set(im,whole+(level+1)*TABLE_SIZE);
  }
  // Frames are about equally loud. A very thin one stays quieter, or its peak would be too high.
  for(let i=0;i<TABLE_SIZE;i++)peak=Math.max(peak,Math.abs(data[whole+i]));
  const gain=Math.min(LOUD/Math.sqrt(power/2||1),PEAK/(peak||1));for(let i=whole;i<whole+TABLE_LEVELS*TABLE_SIZE;i++)data[i]*=gain;
 });
 return {data,frames:frames.length};
}
const LOUD=.4,PEAK=1.8;
export function builtTable(name){
 const {harmonics,wave}=TABLES[name];
 return build(Array.from({length:TABLE_FRAMES},(_,f)=>{
  const t=f/(TABLE_FRAMES-1);if(harmonics){const level=harmonics(t);return h=>[level(h),0];}
  const at=wave(t);return parts(Float64Array.from({length:TABLE_SIZE},(_,i)=>at(i/TABLE_SIZE)));
 }));
}
// A table from cycles of TABLE_SIZE samples.
export const tableOf=cycles=>build(cycles.map(parts));
