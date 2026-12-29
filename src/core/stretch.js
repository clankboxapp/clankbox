// Longer or shorter without another pitch, and higher or lower without another length. Works on a whole sound, so it can look
// ahead. The sound is taken apart into its frequencies in overlapping windows, and these are laid closer or wider (a phase
// vocoder). Two things keep it whole. The frequencies around a peak turn together with it, in both channels, so a tone stays one
// tone in its place. And around a hit nothing is stretched, and no window looks past it, so a drum keeps its edge and is heard
// once. The steps are generators, like those in pitch.js.
import {clamp} from './math.js';
import {findPitch,mono,movePitch} from './pitch.js';

// How a sound is taken apart. Windows of 85 ms suit a beat and a whole song. Twice as long tells the notes of a low chord apart, but
// is slower at a hit. A single voice keeps its colour when its pitch moves.
export const WAYS=['beat','chords','voice'];
// A hit keeps so much before and after it as it is, in seconds. Weaker ones than STRONG are none.
const BEFORE=.012,AFTER=.08,EDGE=.002,STRONG=.05,TAPS=16,PHASES=512,tools={};
// All that depends on the size of the windows, four over each other. The transform works in place.
export function toolsFor(SIZE){
 if(tools[SIZE])return tools[SIZE];
 const HALF=SIZE/2,BITS=Math.log2(SIZE),cos=Float64Array.from({length:HALF},(_,i)=>Math.cos(2*Math.PI*i/SIZE)),sin=Float64Array.from({length:HALF},(_,i)=>Math.sin(2*Math.PI*i/SIZE)),window=Float64Array.from({length:SIZE},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/SIZE));
 const swap=Uint16Array.from({length:SIZE},(_,i)=>{let r=0;for(let b=0;b<BITS;b++)r|=(i>>b&1)<<BITS-1-b;return r;});
 function fft(re,im){
  for(let i=0;i<SIZE;i++){const j=swap[i];if(i<j){const a=re[i],b=im[i];re[i]=re[j];im[i]=im[j];re[j]=a;im[j]=b;}}
  for(let half=1,step=HALF;half<SIZE;half*=2,step/=2)for(let k=0,t=0;k<half;k++,t+=step){
   const c=cos[t],s=-sin[t];for(let i=k,j=k+half;i<SIZE;i+=2*half,j+=2*half){const a=re[j]*c-im[j]*s,b=re[j]*s+im[j]*c;re[j]=re[i]-a;im[j]=im[i]-b;re[i]+=a;im[i]+=b;}
  }
 }
 return tools[SIZE]={SIZE,HALF,HOP:SIZE/4,window,fft};
}
// Which moment of the sound is heard when, as pairs of [in, out] in samples. Every hit lies exactly where it belongs.
function timeMap(length,out,rate,hits,SIZE){
 const ratio=out/length,all=[[-SIZE,-SIZE],[0,0]],places=[0,...hits,length];
 hits.forEach((h,i)=>{const near=k=>Math.min(1,ratio)*(places[k+1]-places[k]),a=Math.min(BEFORE*rate,.15*near(i)),b=Math.min(AFTER*rate,.6*near(i+1));all.push([h-a,h*ratio-a],[h+b,h*ratio+b]);});
 all.push([length,out],[length+SIZE,out+SIZE]);return all;
}
// `ratio` is how much longer. `hits` come from findHits() in chop.js.
export function* stretch(channels,rate,ratio,{hits=[],way='beat'}={}){
 const {SIZE,HALF,HOP,window,fft}=toolsFor(way==='chords'?8192:4096),length=channels[0].length,total=Math.max(1,Math.round(length*ratio));if(total===length)return channels.map(c=>c.slice());
 const strong=hits.filter(h=>h.strength>=STRONG).map(h=>h.at*rate).filter(h=>h>EDGE*rate&&h<length-EDGE*rate),map=timeMap(length,total,rate,strong,SIZE);
 const out=channels.map(()=>new Float32Array(total)),weight=new Float32Array(total),edge=Math.max(1,Math.round(EDGE*rate)),[left,right=null]=channels;
 const now=[new Float64Array(SIZE),new Float64Array(SIZE)],before=[new Float64Array(SIZE),new Float64Array(SIZE)],last=[new Float64Array(SIZE),new Float64Array(SIZE)],part=[new Float64Array(SIZE),new Float64Array(SIZE)];
 const size=new Float64Array(HALF+1),turn=[new Float64Array(HALF+1).fill(1),new Float64Array(HALF+1)],next=[new Float64Array(HALF+1),new Float64Array(HALF+1)],shape=new Float64Array(SIZE),fresh=new Uint8Array(HALF+1);
 // The spectrum of a window. Both channels go through one transform, as the two parts of a complex number.
 const look=(to,from,w=window)=>{const [re,im]=to;for(let i=0,k=from;i<SIZE;i++,k++){const v=w[i],inside=k>=0&&k<length;re[i]=inside?left[k]*v:0;im[i]=right&&inside?right[k]*v:0;}fft(re,im);};
 // What each frequency has in both channels together.
 const power=(s,k)=>{const n=SIZE-k&SIZE-1;return (s[0][k]**2+s[1][k]**2+s[0][n]**2+s[1][n]**2)/2;};
 let at=0,seen=null,hit=-1;
 for(let to=-HALF,count=0;to<total+HALF;to+=HOP){
  if(++count%32===0)yield clamp(to/total,0,1);
  while(at<map.length-2&&map[at+1][1]<=to)at++;
  const [a,b]=map[at],[c,d]=map[at+1],middle=d>b?a+(to-b)*(c-a)/(d-b):a,from=Math.round(middle)-HALF;
  // The hits this window may not look past, and whether it is the first one that holds a new hit.
  while(hit+1<strong.length&&map[2+2*(hit+1)][0]<=middle)hit++;
  const held=hit>=0&&middle<=map[3+2*hit][0],low=held?strong[hit-1]:strong[hit],high=strong[hit+1],first=held&&seen!==hit;if(held)seen=hit;
  look(now,from);
  if(first){
   // What is louder after the hit than before it starts anew. A bass that goes on underneath does not.
   look(part,Math.round(strong[hit])-SIZE);look(before,Math.round(strong[hit])-edge);for(let k=0;k<=HALF;k++)fresh[k]=power(before,k)>2*power(part,k)?1:0;
  }
  look(before,from-HOP);
  for(let k=0;k<=HALF;k++)size[k]=power(now,k);
  // Each peak turns on from where it was, by as much as it turns in the sound itself in that time. Its surroundings follow.
  for(let k=0;k<=HALF;){
   let p=k;while(p<HALF&&!(size[p]>=size[p+1]&&size[p]>=(size[p-1]??0)))p++;
   let e=p+1;while(e<=HALF&&size[e]<=size[e-1])e++;
   let x=1,y=0;
   if(count>1&&!(first&&fresh[p])){
    const n=SIZE-p&SIZE-1;let u=last[0][p]*before[0][p]+last[1][p]*before[1][p]+last[0][n]*before[0][n]+last[1][n]*before[1][n],v=last[1][p]*before[0][p]-last[0][p]*before[1][p]-last[1][n]*before[0][n]+last[0][n]*before[1][n];
    const r=Math.hypot(u,v);if(r>1e-20){u/=r;v/=r;}else{u=1;v=0;}
    x=turn[0][p]*u-turn[1][p]*v;y=turn[0][p]*v+turn[1][p]*u;const s=Math.hypot(x,y)||1;x/=s;y/=s;
   }
   for(let i=k;i<e;i++){next[0][i]=x;next[1][i]=y;}k=e;
  }
  for(const i of [0,1]){turn[i].set(next[i]);last[i].set(now[i]);}
  // Not past a hit on either side.
  let use=now,w=window;const l=low===undefined?-1:low-from+edge,h=high===undefined?SIZE:high-from-edge;
  if(l>0||h<SIZE){w=shape;for(let i=0;i<SIZE;i++)w[i]=window[i]*clamp((i-l)/edge+1,0,1)*clamp((h-i)/edge+1,0,1);look(part,from,w);use=part;}
  // Upper half and lower half of the spectrum turn in opposite directions, so both channels stay real.
  const [re,im]=use;
  for(let k=0;k<SIZE;k++){const up=k<=HALF,i=up?k:SIZE-k,x=turn[0][i],y=up?turn[1][i]:-turn[1][i],real=k===0||k===HALF,p=re[k],q=im[k];if(real)continue;re[k]=p*x-q*y;im[k]=p*y+q*x;}
  fft(im,re);
  for(let i=Math.max(0,HALF-to),k=to-HALF+i;i<SIZE&&k<total;i++,k++){const v=w[i];weight[k]+=v*v;out[0][k]+=re[i]/SIZE*v;if(right)out[1][k]+=im[i]/SIZE*v;}
 }
 for(let k=0;k<total;k++)if(weight[k]>1e-4)for(const o of out)o[k]/=weight[k];
 return out;
}
// Reads a sound faster or slower, like a record. A sharp filter keeps out what would lie above the highest frequency.
export function* readAt(channels,speed,frames){
 const top=Math.min(1,1/speed)*.97,reach=Math.ceil(TAPS/top),width=2*reach,table=new Float32Array((PHASES+1)*width);
 for(let p=0;p<=PHASES;p++){let sum=0;for(let i=0;i<width;i++){const x=i-reach+1-p/PHASES,w=Math.abs(x)<reach?.42+.5*Math.cos(Math.PI*x/reach)+.08*Math.cos(2*Math.PI*x/reach):0,s=x?Math.sin(Math.PI*x*top)/(Math.PI*x):top;sum+=table[p*width+i]=s*w;}for(let i=0;i<width;i++)table[p*width+i]/=sum;}
 const out=channels.map(()=>new Float32Array(frames)),length=channels[0].length;
 for(let k=0;k<frames;k++){
  if(k%16384===16383)yield k/frames;
  const x=k*speed,n=Math.floor(x),f=(x-n)*PHASES,p=Math.floor(f),g=f-p,row=p*width,first=n-reach+1;
  for(let c=0;c<out.length;c++){let s=0;const all=channels[c];for(let i=Math.max(0,-first);i<width&&first+i<length;i++)s+=all[first+i]*(table[row+i]+g*(table[row+width+i]-table[row+i]));out[c][k]=s;}
 }
 return out;
}
const share=function*(steps,from,to){for(;;){const {done,value}=steps.next();if(done)return value;yield from+(to-from)*value;}};
// Another length and another pitch in one go. As `voice` a single voice keeps its colour, so it does not sound smaller or bigger.
export function* remake(channels,rate,{ratio=1,pitch=0,way='beat',hits=[]}){
 let sound=channels;
 if(way==='voice'&&pitch){const found=yield* share(findPitch(mono(channels),rate),0,.4);sound=yield* share(movePitch(channels,rate,found,new Float32Array(found.length).fill(pitch)),.4,.6);if(ratio===1)return sound;return yield* share(stretch(sound,rate,ratio,{hits,way}),.6,1);}
 const speed=2**(pitch/12),frames=Math.max(1,Math.round(channels[0].length*ratio));
 sound=yield* share(stretch(channels,rate,ratio*speed,{hits,way}),0,pitch?.85:1);
 return pitch?yield* share(readAt(sound,sound[0].length/frames,frames),.85,1):sound;
}
export const shiftPitch=(channels,rate,pitch,more)=>remake(channels,rate,{pitch,...more});
