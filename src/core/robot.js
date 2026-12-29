// Speech and singing on given notes. It needs no pitch from the voice, so it works for every word, for rap and for a whisper. The
// voice only says how loud each part of the spectrum is. The tone comes from an oscillator for each note, and what hisses stays as
// it was, so that words can be understood. Generators, like those in pitch.js.
import {clamp} from './math.js';
import {FRAME,hzOf,loudness} from './pitch.js';
import {toolsFor} from './stretch.js';

// Windows of 21 ms at 48 kHz: short enough for a "t". The colour of a voice is taken WIDE Hz wide, wider further up.
const SIZE=1024,WIDE=140,WIDER=.07,HISS_FROM=3200,HISS_FULL=5200,GLIDE=.006;
const between=(v,a,b)=>{const x=clamp((v-a)/(b-a),0,1);return x*x*(3-2*x);};

// `line` holds what sounds from when on: [{at, notes}] with `at` in seconds and notes as MIDI keys, sorted.
function* tones(line,rate,length){
 const out=new Float32Array(length),most=Math.max(1,...line.map(l=>l.notes.length)),voices=Array.from({length:most},()=>({phase:0,level:0,step:0})),soft=1-Math.exp(-1/(GLIDE*rate));let k=0;
 const set=()=>{const {notes}=line[k];voices.forEach((v,i)=>{v.goal=i<notes.length?1/Math.sqrt(notes.length):0;if(i<notes.length)v.step=hzOf(notes[i])/rate;});};set();
 for(let i=0;i<length;i++){
  if(i%48000===47999)yield i/length;
  while(k+1<line.length&&line[k+1].at*rate<=i){k++;set();}
  let sum=0;
  for(const v of voices){
   v.level+=(v.goal-v.level)*soft;if(!v.step||v.level<1e-5)continue;
   v.phase+=v.step;if(v.phase>=1)v.phase-=1;
   // A saw whose corner is rounded by one sample on each side, so that it does not fold back.
   const p=v.phase,d=v.step;let s=2*p-1;if(p<d){const x=p/d;s-=x+x-x*x-1;}else if(p>1-d){const x=(p-1)/d;s-=x*x+x+x+1;}
   sum+=s*v.level;
  }
  out[i]=sum;
 }
 return out;
}
// How strong the spectrum is around each frequency, without the single tones of the voice.
function colour(re,im,half,reach,sum,to){
 sum[0]=0;for(let k=0;k<=half;k++)sum[k+1]=sum[k]+re[k]*re[k]+im[k]*im[k];
 for(let k=0;k<=half;k++){const a=Math.max(0,k-reach[k]),b=Math.min(half,k+reach[k]);to[k]=(sum[b+1]-sum[a])/(b-a+1);}
}
export function* robotVoice(channels,rate,line){
 const length=channels[0].length;if(!length||!line.length)return channels.map(c=>c.slice());
 const {HALF,window,fft}=toolsFor(SIZE),HOP=SIZE/4,make=tones(line,rate,length);let tone;for(;;){const {done,value}=make.next();if(done){tone=value;break;}yield value*.2;}
 const reach=Uint16Array.from({length:HALF+1},(_,k)=>Math.max(1,Math.round((WIDE+WIDER*k*rate/SIZE)*SIZE/rate))),sum=new Float64Array(HALF+2),mine=new Float64Array(HALF+1),its=new Float64Array(HALF+1);
 const v=[new Float64Array(SIZE),new Float64Array(SIZE)],t=[new Float64Array(SIZE),new Float64Array(SIZE)],out=channels.map(()=>new Float32Array(length)),weight=new Float32Array(length);
 // The room between the words goes down a little. As a tone it would hum.
 const power=loudness(channels[0],rate),sorted=power.slice().sort(),quiet=sorted[Math.floor(sorted.length*.05)]??0,loud=sorted[Math.floor(sorted.length*.95)]??0,open=Math.max(Math.min(quiet*4,loud*.02),loud*3e-4);
 const total=Math.ceil((length+SIZE)/HOP);let hiss=0;
 for(let w=0;w<total;w++){
  if(w%64===63)yield .2+.8*w/total;
  const from=w*HOP-HALF,at=power.length?power[clamp(Math.round((from+HALF)/rate/FRAME),0,power.length-1)]:loud,gate=at>=open?1:Math.max(.05,Math.sqrt(at/(open||1)));
  for(let i=0;i<SIZE;i++){const k=from+i;t[0][i]=k>=0&&k<length?tone[k]*window[i]:0;t[1][i]=0;}fft(t[0],t[1]);colour(t[0],t[1],HALF,reach,sum,its);
  for(let c=0;c<channels.length;c++){
   for(let i=0;i<SIZE;i++){const k=from+i;v[0][i]=k>=0&&k<length?channels[c][k]*window[i]:0;v[1][i]=0;}fft(v[0],v[1]);colour(v[0],v[1],HALF,reach,sum,mine);
   // An "s" has most of its strength far up. There the voice itself is heard, elsewhere the tone in its colour.
   let low=0,high=0;for(let k=1;k<=HALF;k++){const p=v[0][k]**2+v[1][k]**2;if(k*rate/SIZE<3000)low+=p;else high+=p;}
   if(!c)hiss=between(high/(low+high+1e-20),.25,.6);
   for(let k=0;k<=HALF;k++){
    const own=hiss*between(k*rate/SIZE,HISS_FROM,HISS_FULL),g=(1-own)*Math.sqrt(mine[k]/(its[k]+1e-12))*gate;
    const re=t[0][k]*g+v[0][k]*own*gate,im=t[1][k]*g+v[1][k]*own*gate,n=SIZE-k&SIZE-1;v[0][k]=re;v[1][k]=im;v[0][n]=re;v[1][n]=-im;
   }
   v[1][0]=0;v[1][HALF]=0;fft(v[1],v[0]);
   for(let i=Math.max(0,-from);i<SIZE&&from+i<length;i++)out[c][from+i]+=v[0][i]/SIZE*window[i];
  }
  for(let i=Math.max(0,-from);i<SIZE&&from+i<length;i++)weight[from+i]+=window[i]**2;
 }
 for(const o of out)for(let i=0;i<length;i++)if(weight[i]>1e-4)o[i]/=weight[i];
 return out;
}
