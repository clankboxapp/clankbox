// Acid Bass: one processor for each note, but one line. A note that begins while another one sounds takes over its whole state:
// the place in the wave, the filter and both envelopes. So nothing clicks, and a slide goes on where the last note was.
const RATE2=sampleRate*2,lines=new Map(),clampTo=(x,a,b)=>x<a?a:x>b?b:x;
const bend=x=>{if(x>3)return 1;if(x<-3)return -1;const q=x*x;return x*(27+q)/(27+9*q);};
// A corner rounded over one sample on each side.
const round=(p,d)=>{if(p<d){const x=p/d;return x+x-x*x-1;}if(p>1-d){const x=(p-1)/d;return x*x+x+x+1;}return 0;};
const HALF_A=[.07711507983241622,.4820706250610472,.7968204713315797,.9412514277740471],HALF_B=[.2659685265210946,.6651041532634957,.8841015085506159,.9820054141886075];
class Line{
 constructor(){
  this.phase=0;this.hz=0;this.sweep=0;this.amp=0;this.body=0;this.hit=0;this.warm=0;this.a=this.b=this.c=this.d=0;this.low=0;this.first=true;
  this.xa=new Float64Array(5);this.xb=new Float64Array(5);this.last=0;this.cut=0;this.res=0;this.push=0;this.count=0;
 }
 // Two samples in, one out, without what lies above half the rate.
 half(x,y){
  const {xa,xb}=this;let p=y,q=x;
  for(let k=0;k<4;k++){const u=xa[k],v=xa[k+1],n=u+HALF_A[k]*(p-v);xa[k]=p;p=n;const s=xb[k],t=xb[k+1],m=s+HALF_B[k]*(q-t);xb[k]=q;q=m;}
  xa[4]=p;xb[4]=q;const out=(p+this.last)*.5;this.last=q;return out;
 }
}
class AcidNote extends AudioWorkletProcessor{
 static get parameterDescriptors(){
  const k=(name,defaultValue)=>({name,defaultValue,automationRate:'k-rate'});
  return [k('frequency',110),{name:'detune',defaultValue:0,automationRate:'a-rate'},k('cutoff',400),k('scream',.65),k('sweep',.5),k('fall',.3),k('accent',.6),k('slide',.06),k('drive',.3)];
 }
 constructor({processorOptions:p}){super();this.p=p;this.line=null;this.done=false;this.gone=false;}
 // Input 0 is the key of this note, input 1 the key of the one that takes over.
 process([own,next],[[out]],par){
  if(this.done)return false;const key=own?.[0],later=next?.[0],n=out.length,{p}=this;let i=0;
  if(!this.line){
   if(!key)return currentTime<p.start+1;while(i<n&&!(key[i]>0))i++;if(i===n)return true;
   const there=lines.get(p.slot);lines.delete(p.slot);this.line=there&&there.frame===currentFrame+i?there.line:new Line();this.begin();
  }
  const s=this.line,hz=par.frequency[0],cents=par.detune,accent=p.loud?par.accent[0]:0,slideBy=par.slide[0]>0?1-Math.exp(-1/(par.slide[0]*.35*RATE2)):1;
  // A loud note opens the filter further, falls faster and leaves something behind for the next one.
  const fall=1-Math.exp(-3/((p.loud?Math.min(par.fall[0],par.fall[0]*(1-accent)+.16*accent):par.fall[0])*RATE2)),octaves=par.sweep[0]*5.2,soft=1-Math.exp(-1/(.004*RATE2)),quick=1-Math.exp(-1/(.0012*RATE2)),slow=1-Math.exp(-1/(3.5*RATE2)),off=1-Math.exp(-1/(.007*RATE2)),behind=1-Math.exp(-1/(.09*RATE2));
  const cutTo=par.cutoff[0],resTo=par.scream[0],pushTo=par.drive[0];if(s.first){s.first=false;s.cut=cutTo;s.res=resTo;s.push=pushTo;}
  const square=p.square;let fresh=true,goal=0,g=0,G=0,G2=0,h=0,k=0,safe=0,drive=0,level=0;
  for(;i<n;i++){
   if(later?.[i]>0){lines.set(p.slot,{frame:currentFrame+i,line:s});this.done=true;return false;}
   if(!this.gone&&!(key?.[i]>0))this.gone=true;
   let first=0,y=0;
   s.cut+=(cutTo-s.cut)*soft;s.res+=(resTo-s.res)*soft;s.push+=(pushTo-s.push)*soft;
   s.sweep+=(0-s.sweep)*fall*2;s.warm+=((p.loud?s.sweep*accent:0)-s.warm)*behind*2;s.hit+=(s.sweep-s.hit)*quick*2;
   // What moves slowly is worked out for every fourth sample. Far up the whistle gives way a little, or it would hurt.
   if(s.count--<=0||fresh){
    s.count=3;fresh=false;const open=clampTo(s.cut*2**(s.hit*octaves*(1+.35*accent)+s.warm*1.6*s.res),20,7000);
    goal=hz*2**((cents[i]??cents[0])/1200);g=Math.tan(Math.PI*open/RATE2);G=g/(1+g);G2=G*G;h=1/(1+g);k=4.35*(1-(1-s.res)**1.7)*(1-.28*clampTo((open-2500)/4500,0,1));safe=1/(1+k*G2*G2);drive=1+s.push*s.push*14;level=(1+.55*s.res)/drive**.42;
   }
   for(let half=0;half<2;half++){
    s.hz=s.hz?s.hz+(goal-s.hz)*slideBy:goal;const step=Math.min(.4,s.hz/RATE2);s.phase+=step;if(s.phase>=1)s.phase-=1;
    let x=2*s.phase-1-round(s.phase,step);if(square){let q=s.phase+.52;if(q>=1)q-=1;x=(x-(2*q-1-round(q,step)))*.8;}
    // Four stages in a ring. What comes back is bent, so it screams and does not run away. Its lows stay out of the ring.
    const S=((s.a*G+s.b)*G+s.c)*G*h+s.d*h,ring=(G2*G2*x+S)*safe;s.low+=(ring-s.low)*.004;
    const u=bend((x*.9-k*(ring-s.low*.6))*.8)*1.25;
    let v=(u-s.a)*G,z=v+s.a;s.a=z+v;v=(z-s.b)*G;z=v+s.b;s.b=z+v;v=(z-s.c)*G;z=v+s.c;s.c=z+v;const three=z;v=(z-s.d)*G;z=v+s.d;s.d=z+v;
    const tone=(z*.7+three*.3)*(1+k*.28);y=bend(tone*drive*.9)*level;if(!half)first=y;
   }
   s.body+=(this.gone?-s.body*off*2:(this.top-s.body)*(s.body<this.top?quick:slow)*2);if(!this.gone&&s.body>=this.top*.98)this.top=0;
   out[i]=s.half(first,y)*s.body*p.level*.62;
   if(this.gone&&s.body<1e-5){this.done=true;return false;}
  }
  return true;
 }
 begin(){
  const s=this.line,{p}=this;this.top=(p.loud?1+.5*p.accent:.82);
  if(p.slid){if(p.loud)s.sweep=Math.max(s.sweep,.6);return;}
  s.sweep=1;s.hz=0;
 }
}
registerProcessor('clankerstudio-acid',AcidNote);
