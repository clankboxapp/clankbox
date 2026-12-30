// Takes the lower part out with a low-pass and leaves the rest: the input, as late as the filter is, minus the lower part. So
// both together are always the input itself, at every border and while one moves.
class Split{
 constructor(size){
  this.n=size;this.ring=[new Float32Array(size),new Float32Array(size)];this.t=0;this.wait=0;this.late=0;this.waits=new Float64Array(0);
  this.b=new Float64Array(10);this.z=[new Float64Array(4),new Float64Array(4)];
 }
 // How late the filter is, in frames, for low sounds.
 static lateness(hz){return SPLIT_LATE/(2*Math.tan(Math.PI*hz/sampleRate));}
 aim(hz){
  const late=Split.lateness(hz),goal=this.goal=Math.ceil(late);
  if(!this.wait)this.wait=goal;
  const now=Math.min(late,this.wait-(this.wait>goal?GLIDE*16:0));
  if(now!==this.late){this.late=now;coefficients(this.b,LOW_PASS,Math.atan(SPLIT_LATE/(2*now))*sampleRate/Math.PI,0,Math.SQRT1_2,true);}
 }
 read(ring,back){
  const whole=Math.floor(back),f=back-whole,i=(this.t+this.n-whole)%this.n;
  return f?ring[i]+(ring[(i+this.n-1)%this.n]-ring[i])*f:ring[i];
 }
 // Every 16 frames the border is looked at again.
 run(input,hz,lower,rest,frames){
  const b=this.b;if(this.waits.length<frames)this.waits=new Float64Array(frames);
  for(let i=0;i<frames;i++){
   if(!(i&15))this.aim(at(hz,i));
   // A new border moves the delay by one frame in 64, which nobody hears as a change of pitch.
   if(this.wait!==this.goal)this.wait=this.wait<this.goal?Math.min(this.goal,this.wait+GLIDE):Math.max(this.goal,this.wait-GLIDE);
   this.waits[i]=this.wait;
   for(let ch=0;ch<2;ch++){
    const ring=this.ring[ch],z=this.z[ch];ring[this.t]=input[ch]?.[i]??0;
    const x=this.read(ring,this.wait-this.late),y=b[0]*x+z[0];z[0]=b[1]*x-b[3]*y+z[1];z[1]=b[2]*x-b[4]*y;
    const low=b[5]*y+z[2];z[2]=b[6]*y-b[8]*low+z[3];z[3]=b[7]*y-b[9]*low;
    lower[ch][i]=low;rest[ch][i]=this.read(ring,this.wait)-low;
   }
   if(++this.t===this.n)this.t=0;
  }
  // A filter that rings out must not linger on tiny numbers, which run slowly.
  for(const z of this.z)if(Math.abs(z[0])+Math.abs(z[1])+Math.abs(z[2])+Math.abs(z[3])<1e-18)z.fill(0);
 }
}
class Late{
 constructor(size){this.n=size;this.ring=[new Float32Array(size),new Float32Array(size)];this.t=0;}
 run(input,waits,more,out,frames){
  const n=this.n;
  for(let i=0;i<frames;i++){
   const wait=waits[0][i]+(waits[1]?.[i]??0)+more,whole=Math.floor(wait),f=wait-whole;
   for(let ch=0;ch<2;ch++){
    const ring=this.ring[ch];ring[this.t]=input[ch]?.[i]??0;
    const j=(this.t+n-whole)%n;out[ch][i]=f?ring[j]+(ring[(j+n-1)%n]-ring[j])*f:ring[j];
   }
   if(++this.t===n)this.t=0;
  }
 }
}
const BANDS=['low','mid','high'],PICTURE=2048,GLIDE=1/64;
class Multiband extends StereoProcessor{
 constructor(){
  super();
  const size=hz=>Math.ceil(Split.lateness(hz))+4,first=size(LOWEST),second=size(HIGHEST);
  this.ahead=Math.round(LOOKAHEAD*sampleRate);
  this.one=new Split(first);this.two=new Split(second);this.lowLate=new Late(second);this.dry=new Late(first+second+this.ahead);
  this.press=BANDS.map(()=>new Compressor());this.limiter=new Lookahead();
  this.open=new Float64Array(3).fill(1);this.slew=1/(.01*sampleRate);this.none=Float32Array.of(0);
  this.wait=Float32Array.of(this.ahead*1000/sampleRate);
  this.picture=new Float32Array(PICTURE);this.p=0;this.cut=new Float64Array(3);this.top=new Float64Array(3);
 }
 process(inputs,outputs,p){
  if(this.closed)return false;
  const input=inputs[0],out=outputs[0],n=out[0].length,none=this.none;
  if(this.frames!==n){
   const pair=()=>[new Float32Array(n),new Float32Array(n)];this.frames=n;
   this.rest=pair();this.early=pair();this.bands=[pair(),pair(),pair()];this.pressed=BANDS.map(()=>[pair(),pair()]);this.sum=pair();this.spare=pair();
  }
  const [low,mid,high]=this.bands,{sum}=this;
  this.one.run(input,p.low,this.early,this.rest,n);this.two.run(this.rest,p.high,mid,high,n);this.lowLate.run(this.early,[this.two.waits],0,low,n);
  this.dry.run(input,[this.one.waits,this.two.waits],this.ahead,outputs[1],n);
  sum[0].fill(0);sum[1].fill(0);
  const alone=BANDS.some(k=>p[k+'Solo'][0]);
  BANDS.forEach((key,k)=>{
   const press=this.press[k],made=this.pressed[k],heard=p[key+'Mute'][0]||(alone&&!p[key+'Solo'][0])?0:1;
   press.process([this.bands[k]],made,{threshold:p[key+'Threshold'],ratio:p[key+'Ratio'],gain:p[key+'Gain'],attack:p[key+'Attack'],release:p[key+'Release'],
    knee:KNEE_MIDDLE,sidechain:none,mainDelay:none,keyDelay:none});
   const [l,r]=made[0];let g=this.open[k];
   for(let i=0;i<n;i++){
    if(g!==heard)g=heard?Math.min(1,g+this.slew):Math.max(0,g-this.slew);
    sum[0][i]+=l[i]*g;sum[1][i]+=r[i]*g;
   }
   this.open[k]=g;this.cut[k]=Math.max(this.cut[k],press.reduction);this.top[k]=Math.max(this.top[k],press.input);press.clear();
  });
  const push=p.loudness;let louder=amp(push[0]);
  for(let i=0;i<n;i++){if(push.length>1)louder=amp(push[i]);sum[0][i]*=louder;sum[1][i]*=louder;}
  // At 0 dB the limiter is off, and a sound above full scale stays as it is.
  const top=p.ceiling.some(v=>v>=0)?p.ceiling.map(v=>v>=0?60:v):p.ceiling;
  this.limiter.process([sum],[out,this.spare],{threshold:top,ceiling:top,release:LIMIT_RELEASE,lookahead:this.wait,makeup:none});
  for(let i=0;i<n;i++){this.picture[this.p]=(out[0][i]+out[1][i])/2;this.p=(this.p+1)%PICTURE;}
  if(this.report){
   const picture=new Float32Array(PICTURE);picture.set(this.picture.subarray(this.p));picture.set(this.picture.subarray(0,this.p),PICTURE-this.p);
   this.port.postMessage({picture,cut:[...this.cut],top:[...this.top],limit:-20*Math.log10(this.limiter.minimum),frames:Math.round(this.one.wait+this.two.wait+this.ahead)},[picture.buffer]);
   this.cut.fill(0);this.top.fill(0);this.limiter.minimum=1;this.report=false;
  }
  return true;
 }
}
const KNEE_MIDDLE=Float32Array.of(1),LIMIT_RELEASE=Float32Array.of(90);
host('clankerstudio-multiband',Multiband);
