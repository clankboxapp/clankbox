// A string: a wave that runs to the end and back and loses a little each time. How much, and how much more of its high tones,
// is Ring and Bright. A few filters that hold back low tones for longer than high ones make it stiff, like a bar of metal.
const STAGES=4,PIECE=32;
class PluckNote extends AudioWorkletProcessor{
 static get parameterDescriptors(){
  const k=(name,defaultValue)=>({name,defaultValue,automationRate:'k-rate'});
  return [k('frequency',220),{name:'detune',defaultValue:0,automationRate:'a-rate'},k('ring',3),k('bright',.5),k('wait',0)];
 }
 constructor({processorOptions:p}){
  super();this.p=p;this.on=false;this.left=0;this.held=0;this.damp=null;this.stopped=false;this.t=0;this.told='';
  this.line=new Float32Array(2**Math.ceil(Math.log2(sampleRate/16+8)));this.slow=0;this.ax=0;this.ay=0;this.sx=new Float64Array(STAGES);this.sy=new Float64Array(STAGES);this.quiet=0;
  this.whole=100;this.part=0;this.gain=0;this.soft=0;this.stiff=0;
 }
 // Sets the string to a pitch. Every filter in it takes time, which the line gives back, so that it is in tune.
 tune(hz,ring,bright,damped){
  const name=hz+' '+ring+' '+bright+' '+damped;if(name===this.told)return;this.told=name;
  const w=2*Math.PI*hz/sampleRate,period=sampleRate/hz,long=damped?.07:ring*(hz/220)**-.35,share=damped?.5:Math.min(.97,.012*85**bright),top=2*Math.PI*Math.min(sampleRate*.4,Math.max(2500,hz*5))/sampleRate;
  const size=(d,w)=>(1-d)/Math.sqrt(1+d*d-2*d*Math.cos(w)),want=10**(-3/hz*(1/(long*share)-1/long));
  let lo=0,hi=.97;for(let i=0;i<22;i++){const d=(lo+hi)/2;if(size(d,top)/size(d,w)>want)lo=d;else hi=d;}
  const d=this.soft=(lo+hi)/2;
  // What stands still in the string must not outlive its tones by much.
  this.gain=Math.min(.99998,10**(-3/(long*2*hz)),10**(-3/(long*hz))/size(d,w));
  let late=Math.atan2(d*Math.sin(w),1-d*Math.cos(w))/w;
  // One filter with `a` waits (1+a)/(1-a) samples at the bottom. Together they may fill less than half of the string.
  const most=Math.max(1,Math.min(12,period*.45/STAGES)),a=this.stiff=this.p.metal>0?(this.p.metal*(most-1))/(this.p.metal*(most-1)+2):0,turn=c=>(w-2*Math.atan2(c*Math.sin(w),1+c*Math.cos(w)))/w;
  if(a)late+=STAGES*turn(-a);
  const rest=Math.max(2.3,period-late);this.whole=Math.floor(rest-.3);const part=rest-this.whole;
  // The filter that gives the rest of a sample, exact at the pitch itself.
  let l=-.6,h=.6;for(let i=0;i<22;i++){const c=(l+h)/2;if(turn(c)>part)l=c;else h=c;}this.part=(l+h)/2;
 }
 process([own],[[out]],par){
  const key=own?.[0],n=out.length,{p}=this;let i=0;
  if(!this.on){
   if(!key)return currentTime<p.start+1;while(i<n&&!(key[i]>0))i++;if(i===n)return true;
   this.on=true;this.left=this.held=Math.round(par.wait[0]*sampleRate);
  }
  const cents=par.detune;
  while(i<n){
   let end=Math.min(n,i+PIECE);
   // The key is let go, and the hand comes down as much later as the string came later.
   if(p.stops&&this.damp===null)for(let k=i;k<end;k++)if(!(key?.[k]>0)){this.damp=this.held+k-i;break;}
   if(this.damp>0){if(this.damp<end-i)end=i+this.damp;this.damp-=end-i;}
   if(this.left>0){const rest=Math.min(this.left,end-i);this.left-=rest;i+=rest;if(i===end)continue;}
   this.tune(par.frequency[0]*2**((cents[i]??cents[0])/1200),par.ring[0],par.bright[0],this.stopped);if(this.damp===0)this.stopped=true;
   const strong=this.ringOn(out,i,end);i=end;
   this.quiet=strong<2e-5&&this.t>p.excite.length?this.quiet+1:0;if(this.quiet>60)return false;
  }
  return true;
 }
 // The string itself, for the samples from one place to another. Gives the largest of them.
 ringOn(out,from,to){
  const {line,whole,part,gain,stiff,sx,sy}=this,{excite}=this.p,mask=line.length-1,open=1-this.soft;let {t,slow,ax,ay}=this,most=0;
  for(let i=from;i<to;i++,t++){
   let x=line[(t-whole)&mask];const f=part*(x-ay)+ax;ax=x;ay=f;x=f;
   if(stiff)for(let k=0;k<STAGES;k++){const y=stiff*(sy[k]-x)+sx[k];sx[k]=x;sy[k]=y;x=y;}
   slow+=(x-slow)*open;let y=slow*gain;if(t<excite.length)y+=excite[t];if(y<1e-15&&y>-1e-15)y=0;
   line[t&mask]=out[i]=y;if(y>most)most=y;else if(-y>most)most=-y;
  }
  this.t=t;this.slow=slow;this.ax=ax;this.ay=ay;return most;
 }
}
registerProcessor('clankerstudio-pluck',PluckNote);
