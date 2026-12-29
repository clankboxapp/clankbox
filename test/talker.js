// A made-up person who talks, whose pitch is known at every moment. Words of vowels that slide into each other, an "s" or a "t"
// between them, and a pitch that falls and rises like speech. With `room` it is recorded across a room that hisses.
import {hzOf} from '../src/core/pitch.js';
const VOWELS={a:[730,1090,2440],e:[530,1840,2480],i:[280,2250,2900],o:[570,840,2410],u:[310,870,2240]},WORDS=['ao','sia','tue','oi','sae','iou','tao','eia','suo','aie'];
export function talk({rate=48000,middle=45,room=false,snr=10,words=WORDS}={}){
 let seed=11;const noise=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32-.5,out=[],truth=[],state=[0,0,0,0,0,0],smooth=[700,1100,2400];let phase=0,hiss=0;
 const add=(n,voiced,formants,note,level)=>{for(let i=0;i<n;i++){
  const t=i/n,edge=Math.min(1,i/(.012*rate),(n-i)/(.012*rate)),v=voiced?note(t):0;let x=noise()*.02;
  if(voiced){phase=(phase+hzOf(v)/rate)%1;x+=((phase<.6?Math.sin(Math.PI*phase/.6)**2*(1-phase/1.5):0)-.25);}
  let y=0;x*=edge*level;
  formants.forEach((f,k)=>{smooth[k]+=(f-smooth[k])*(1-Math.exp(-1/(.02*rate)));const wide=[80,110,160][k],r=Math.exp(-Math.PI*wide/rate),c=2*r*Math.cos(2*Math.PI*smooth[k]/rate),q=(1-r)*x+c*state[2*k]-r*r*state[2*k+1];state[2*k+1]=state[2*k];state[2*k]=q;y+=q*[1,.6,.35][k];});
  out.push(y);truth.push(edge>=1?v:0);
 }};
 const quiet=s=>add(Math.round(s*rate),false,smooth.slice(),null,0),hissing=(s,level)=>{const n=Math.round(s*rate);for(let i=0;i<n;i++){const w=noise();out.push((w-hiss)*level*Math.sin(Math.PI*i/n));hiss=w;truth.push(0);}};
 quiet(.2);
 words.forEach((word,k)=>{
  const vowels=[...word].filter(c=>VOWELS[c]),up=middle+[2,-1,3,0,-2,4,1,-3,2,-1][k%10];if(word[0]==='s')hissing(.11,.12);if(word[0]==='t'){quiet(.05);hissing(.02,.3);}
  vowels.forEach((v,i)=>add(Math.round((.13+.05*(i===vowels.length-1))*rate),true,VOWELS[v],t=>up+1.5-(i+t)/vowels.length*4+.4*Math.sin(9*(i+t)),1));quiet(k%4===3?.25:.06);
 });
 quiet(.2);let sound=Float32Array.from(out);
 if(room){
  // Some early echoes and a tail of half a second, made of four rings of echoes.
  const wet=new Float32Array(sound.length);for(const [ms,g] of [[29.7,.77],[37.1,.72],[41.1,.7],[43.7,.68]]){const n=Math.round(ms/1000*rate),ring=new Float32Array(sound.length);for(let i=0;i<ring.length;i++){ring[i]=sound[i]+(i>=n?g*ring[i-n]:0);wet[i]+=ring[i]*.09;}}
  let power=0,low=0,all=0;for(let i=0;i<sound.length;i++){wet[i]+=sound[i];power+=wet[i]**2;}
  const air=Float32Array.from(wet,()=>{low=.96*low+noise();const v=low+.3*noise();all+=v*v;return v;}),k=Math.sqrt(power/all)*10**(-snr/20);sound=wet.map((v,i)=>v+k*air[i]);
 }
 return {sound,truth:Float32Array.from(truth)};
}
