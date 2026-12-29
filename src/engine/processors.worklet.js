// SPECS is injected from the built-in registry before module registration.
const at=(p,i)=>p.length===1?p[0]:p[i];
const amp=db=>Math.pow(10,db/20);
const tau=2*Math.PI;
// The processors are plain objects, so that the Finisher can run several of
// them in a row. host() puts one on the audio thread.
class StereoProcessor{
 constructor(){this.closed=false;this.report=false;}
}
function host(name,Core){
 registerProcessor(name,class extends AudioWorkletProcessor{
  static get parameterDescriptors(){return SPECS[name];}
  constructor({processorOptions}={}){
   super();const core=this.core=new Core(processorOptions);core.port=this.port;
   this.port.onmessage=({data})=>{if(data==='close')core.closed=true;else if(data==='read')core.report=true;else core.take?.(data);};
  }
  process(inputs,outputs,p){return this.core.process(inputs,outputs,p);}
 });
}

// Where the song is, see src/engine/place.js. The newest entry that has begun counts, and one without steps says that nothing plays.
const places=[];
const place=entry=>{places.push(entry);if(places.length>8)places.shift();};
function placeAt(frame){for(let i=places.length-1;i>=0;i--)if(places[i].from<=frame)return places[i].step?places[i]:null;return null;}
// The first frame in between where that may change.
function nextPlace(from,to){let first=Infinity;for(const p of places)if(p.from>from&&p.from<to)first=Math.min(first,p.from);return first;}
registerProcessor('clankerstudio-place',class extends AudioWorkletProcessor{
 constructor({processorOptions}={}){super();if(processorOptions)place(processorOptions);this.port.onmessage=({data})=>place(data);}
 process(){return false;}
});

// The microphone, in pieces of 2048 frames with the frame each one begins at. When it gives nothing, silence keeps the time.
registerProcessor('clankerstudio-mic',class extends AudioWorkletProcessor{
 constructor(){super();this.open=true;this.sound=null;this.at=0;this.from=0;this.peak=0;this.heard=false;this.port.onmessage=()=>{this.send();this.port.postMessage('end');this.open=false;};}
 send(){if(!this.at)return;const sound=this.sound.slice(0,this.at);this.port.postMessage({from:this.from,sound,peak:this.peak},[sound.buffer]);this.at=this.peak=0;}
 process([[input]],[[out]]){
  if(input)this.heard=true;if(!this.open||!this.heard)return this.open;
  this.sound??=new Float32Array(2048);if(!this.at)this.from=currentFrame;
  const n=out.length;for(let i=0;i<n;i++){const v=input?input[i]:0,a=v<0?-v:v;this.sound[this.at+i]=v;if(a>this.peak)this.peak=a;}
  this.at+=n;if(this.at+n>2048)this.send();return true;
 }
});

// Direct form II transposed, normalized by a0. The two shelf filters use
// alpha = sin(w)/(2 Q) so that their resonance is adjustable too. Steeper
// types run up to four stages. Returns the number of stages in use.
const OFF=0,LOW_PASS=1,BAND_PASS=2,HIGH_PASS=3,NOTCH=4,LOW_SHELF=5,PEAK=6,HIGH_SHELF=7;
const flatBand=(type,gain)=>!type||(type>=LOW_SHELF&&!gain);
function coefficients(b,type,hz,gain,q,steep){
 if(flatBand(type,gain)){b.set([1,0,0,0,0]);return 1;}
 const w=tau*Math.min(hz,sampleRate*.49)/sampleRate,c=Math.cos(w);
 let b0,b1,b2,a0,a1,a2;
 if(type>=LOW_SHELF){
  const a=Math.sin(w)/(2*q),A=amp(gain/2),s=2*Math.sqrt(A)*a,h=A+1,l=A-1;
  if(type===LOW_SHELF){
   b0=A*(h-l*c+s);b1=2*A*(l-h*c);b2=A*(h-l*c-s);
   a0=h+l*c+s;a1=-2*(l+h*c);a2=h+l*c-s;
  }else if(type===PEAK){
   b0=1+a*A;b1=-2*c;b2=1-a*A;a0=1+a/A;a1=-2*c;a2=1-a/A;
  }else{
   b0=A*(h+l*c+s);b1=-2*A*(l+h*c);b2=A*(h+l*c-s);
   a0=h-l*c+s;a1=2*(l-h*c);a2=h-l*c-s;
  }
  b[0]=b0/a0;b[1]=b1/a0;b[2]=b2/a0;b[3]=a1/a0;b[4]=a2/a0;return 1;
 }
 // A band-pass section falls 6 dB per octave on each side, so it needs twice
 // the sections. Widen each so the cascade keeps the chosen -3 dB width.
 const stages=type===NOTCH?1:(steep?2:1)*(type===BAND_PASS?2:1);
 if(type===BAND_PASS)q*=Math.sqrt(2**(1/stages)-1);
 for(let j=0;j<stages;j++){
  // Fourth-order Butterworth pair. Width then lifts only the sharper section,
  // leaving the level at the cutoff equal for both slopes.
  const r=stages===2&&type!==BAND_PASS?(j?q*1.8477590650225735:.5411961001461969):q;
  const a=Math.sin(w)/(2*r);
  if(type===LOW_PASS){b0=b2=(1-c)/2;b1=1-c;}
  else if(type===HIGH_PASS){b0=b2=(1+c)/2;b1=-1-c;}
  else if(type===NOTCH){b0=b2=1;b1=-2*c;}
  else{b0=a;b1=0;b2=-a;}
  a0=1+a;
  b.set([b0/a0,b1/a0,b2/a0,-2*c/a0,(1-a)/a0],j*5);
 }
 return stages;
}
class StudioEQ extends StereoProcessor{
 constructor(){
  super();
  this.rebuilds=0;
  this.bands=Array.from({length:7},(_,i)=>({b:new Float64Array(20),state:new Float64Array(16),stages:1,
   hz:'b'+i+'Hz',gain:'b'+i+'Gain',q:'b'+i+'Q',type:'b'+i+'Type',slope:'b'+i+'Slope'}));
 }
 // Later sections stay out of the main loop, which every band runs.
 steeper({b,state:z,stages},out,i){
  for(let s=1;s<stages;s++)for(let ch=0;ch<2;ch++){
   const c=s*5,x=out[ch][i],j=s*4+ch*2,y=b[c]*x+z[j];
   z[j]=b[c+1]*x-b[c+3]*y+z[j+1];z[j+1]=b[c+2]*x-b[c+4]*y;
   out[ch][i]=y;
  }
 }
 process(inputs,outputs,p){
  if(this.closed)return false;
  const input=inputs[0],out=outputs[0],solo=p.solo[0];
  for(let ch=0;ch<2;ch++)if(input[ch])out[ch].set(input[ch]);
  for(let k=0;k<7;k++){
   const band=this.bands[k],b=band.b,z=band.state;
   const hz=p[band.hz],gain=p[band.gain],q=p[band.q],steep=p[band.slope][0];
   const type=solo&&solo!==k+1?OFF:p[band.type][0];
   const varying=hz.length>1||gain.length>1||q.length>1;
   const changed=band.f!==hz[0]||band.g!==gain[0]||band.r!==q[0]||type!==band.shape||steep!==band.steep;
   if(!varying&&!changed&&flatBand(type,gain[0]))continue;
   let steeper=band.stages>1;
   for(let i=0;i<out[0].length;i++){
    if(varying||(!i&&changed)){
     const f=at(hz,i),g=at(gain,i),r=at(q,i);
     if(band.f!==f||band.g!==g||band.r!==r||type!==band.shape||steep!==band.steep){
      const stages=coefficients(b,type,f,g,r,steep);this.rebuilds++;
      band.f=f;band.g=g;band.r=r;band.shape=type;band.steep=steep;
      if(flatBand(type,g))z.fill(0);
      else if(stages<band.stages)z.fill(0,stages*4);
      band.stages=stages;steeper=stages>1;
     }
     if(!varying&&flatBand(type,g))break;
    }
    for(let ch=0;ch<2;ch++){
     const x=out[ch][i],j=ch*2,y=b[0]*x+z[j];
     z[j]=b[1]*x-b[3]*y+z[j+1];z[j+1]=b[2]*x-b[4]*y;
     out[ch][i]=y;
    }
    if(steeper)this.steeper(band,out,i);
   }
  }
  if(this.report){this.port.postMessage({bands:this.bands.map(b=>b.b.slice(0,b.stages*5)),rebuilds:this.rebuilds});this.report=false;}
  return true;
 }
}

class Lookahead extends StereoProcessor{
 constructor(){
  super();const n=this.n=Math.ceil(.01*sampleRate)+2;
  this.left=new Float32Array(n);this.right=new Float32Array(n);
  this.peaks=new Float32Array(n);this.queue=new Float64Array(n);
  this.head=0;this.count=0;this.frame=0;this.reduction=1;this.minimum=1;this.input=this.output=0;
 }
 process(inputs,outputs,p){
  if(this.closed)return false;
  const input=inputs[0],out=outputs[0],n=this.n,queue=this.queue,peaks=this.peaks;
  for(let i=0;i<out[0].length;i++){
   const t=this.frame++,write=t%n,d=Math.round(at(p.lookahead,i)*sampleRate/1000);
   const l=this.left[write]=input[0]?.[i]??0,r=this.right[write]=input[1]?.[i]??0;
   const peak=peaks[write]=Math.max(Math.abs(l),Math.abs(r));
   // Monotone peak queue. Retain the maximum over the delayed sample
   // and its complete future window. Rebuild only when delay increases.
   if(d>this.delay){this.count=0;this.head=0;}
   const first=d>this.delay?Math.max(0,t-d):t;this.delay=d;
   while(this.count&&queue[this.head]<t-d){this.head=(this.head+1)%n;this.count--;}
   for(let j=first;j<=t;j++){
    while(this.count&&peaks[queue[(this.head+this.count-1)%n]%n]<=peaks[j%n])this.count--;
    queue[(this.head+this.count++)%n]=j;
   }
   const threshold=at(p.threshold,i),ceiling=at(p.ceiling,i),release=at(p.release,i);
   if(threshold!==this.threshold){this.threshold=threshold;this.floor=amp(threshold);}
   if(ceiling!==this.ceiling){this.ceiling=ceiling;this.cap=amp(ceiling)*(1-1e-7);}
   if(release!==this.release){this.release=release;this.rate=1-Math.exp(-1000/(release*sampleRate));}
   const max=Math.max(peak,peaks[queue[this.head]%n]);
   const ceilingLimited=!p.makeup[0]&&this.cap<this.floor;
   const level=ceilingLimited?this.cap:this.floor;
   const target=level/Math.max(level,max);
   // While the ceiling sets the detector level, release toward the gain
   // the current window permits. Releasing toward unity between successive
   // peaks pins each peak to the cap. Preserve the other modes exactly.
   const releaseTarget=ceilingLimited?target:1;
   this.reduction=Math.min(target,this.reduction+(releaseTarget-this.reduction)*this.rate);
   this.minimum=Math.min(this.minimum,this.reduction);
   const read=(write+n-d)%n,gain=p.makeup[0]?this.reduction*this.cap/this.floor:this.reduction;
   // Use the very same read head, including during lookahead automation.
   outputs[1][0][i]=this.left[read];outputs[1][1][i]=this.right[read];
   out[0][i]=Math.max(-this.cap,Math.min(this.cap,this.left[read]*gain));
   out[1][i]=Math.max(-this.cap,Math.min(this.cap,this.right[read]*gain));
   this.input=Math.max(this.input,Math.abs(this.left[read]),Math.abs(this.right[read]));
   this.output=Math.max(this.output,Math.abs(out[0][i]),Math.abs(out[1][i]));
  }
  if(this.report){
   this.port.postMessage({reduction:-20*Math.log10(this.minimum),input:this.input,output:this.output,frames:this.delay});
   this.minimum=1;this.input=this.output=0;this.report=false;
  }
  return true;
 }
}

// Feed-forward compressor. The detector listens to its own input or to a key
// from another insert. Smoothing acts on the dB above the threshold: instant
// rise then Release, followed by Attack. Ratios below 1 push loud parts up.
const KNEES=[0,6,12,18],KNEE_SOFT=Float32Array.of(3);
class Compressor extends StereoProcessor{
 constructor(){
  super();const n=this.n=Math.ceil(KEY_DELAY*sampleRate)+1;
  this.main=[new Float32Array(n),new Float32Array(n)];this.key=[new Float32Array(n),new Float32Array(n)];
  this.t=0;this.over=0;this.env=0;this.clear();
 }
 clear(){this.input=this.output=this.keyPeak=this.reduction=0;}
 process(inputs,outputs,p){
  if(this.closed)return false;
  const n=this.n,keyed=p.sidechain[0]>0,main=inputs[0],side=keyed?inputs[1]:main;
  const wait=p.mainDelay[0],keyWait=keyed?p.keyDelay[0]:wait;
  const knee=KNEES[p.knee[0]],vintage=p.knee[0]===2,out=outputs[0],dry=outputs[1];
  for(let i=0;i<out[0].length;i++){
   const w=this.t,r=(w+n-wait)%n,kr=(w+n-keyWait)%n;
   this.t=w+1===n?0:w+1;
   this.main[0][w]=main[0]?.[i]??0;this.main[1][w]=main[1]?.[i]??0;
   this.key[0][w]=side[0]?.[i]??0;this.key[1][w]=side[1]?.[i]??0;
   const left=this.main[0][r],right=this.main[1][r];
   const level=Math.max(Math.abs(this.key[0][kr]),Math.abs(this.key[1][kr]));
   const threshold=at(p.threshold,i),attack=at(p.attack,i),release=at(p.release,i),gain=at(p.gain,i);
   if(threshold!==this.threshold||knee!==this.knee){this.threshold=threshold;this.knee=knee;this.floor=amp(threshold-knee/2);}
   if(attack!==this.attack){this.attack=attack;this.rise=attack?1-Math.exp(-1000/(attack*sampleRate)):1;}
   if(release!==this.release){this.release=release;this.fall=1-Math.exp(-1000/(release*sampleRate));}
   if(gain!==this.gain){this.gain=gain;this.makeup=amp(gain);}
   let over=0;
   if(level>this.floor){
    const d=20*Math.log10(level)-threshold;
    over=d>=knee/2?d:(d+knee/2)**2/(2*knee);
   }
   if(over>=this.over)this.over=over;
   // Vintage recovers quickly from deep reduction, then eases out slowly.
   else this.over+=(over-this.over)*this.fall*(vintage?.35+.65*Math.min(1,this.over/10):1);
   this.env+=(this.over-this.env)*this.rise;
   if(this.over<1e-5&&this.env<1e-5)this.over=this.env=0;
   let g=this.makeup;
   if(this.env){
    // Cap upward gain so that a ratio below 1 cannot run away.
    const cut=Math.max(-24,this.env*(1-1/at(p.ratio,i)));
    g*=amp(-cut);
    if(Math.abs(cut)>Math.abs(this.reduction))this.reduction=cut;
   }
   out[0][i]=left*g;out[1][i]=right*g;dry[0][i]=left;dry[1][i]=right;
   this.input=Math.max(this.input,Math.abs(left),Math.abs(right));
   this.output=Math.max(this.output,Math.abs(out[0][i]),Math.abs(out[1][i]));
   if(level>this.keyPeak)this.keyPeak=level;
  }
  if(this.report){
   this.port.postMessage({reduction:this.reduction,input:this.input,output:this.output,key:this.keyPeak,frames:wait});
   this.clear();this.report=false;
  }
  return true;
 }
}

// An orthonormal eight-channel Hadamard feedback matrix. For a path of
// length D seconds, gain 10^(-3D/RT60) loses 60 dB in RT60 seconds.
const OPEN=20000;
class Hall extends StereoProcessor{
 constructor(){
  super();
  this.lengths=[.0297,.0329,.0371,.0411,.0437,.0479,.0531,.0593];
  this.n=1;while(this.n<sampleRate*.13)this.n*=2;
  this.lines=Array.from({length:8},()=>new Float32Array(this.n));
  this.pre=[new Float32Array(this.n*2),new Float32Array(this.n*2)];
  this.t=0;this.hp=new Float64Array(2);this.lp=new Float64Array(8);
  this.v=new Float64Array(8);this.delay=new Float64Array(8);this.g=new Float64Array(8);
  this.goal=new Float64Array(8);this.feedback=new Float64Array(8);this.quiet=0;
  this.smooth=1-Math.exp(-1/(.005*sampleRate));
  this.phase=new Float64Array(8);this.running=false;
  this.shade=new Float64Array(5);this.dim=new Float64Array(4);
  this.blur=0;this.m=1;while(this.m<sampleRate*.013)this.m*=2;
  this.passes=[[.0047,.0036,.0127,.0093],[.0051,.0033,.0119,.0098]].map(list=>
   list.map(s=>({d:Math.round(s*sampleRate),ring:new Float32Array(this.m)})));
 }
 // 0 to half turns the 2 × 2 mixers from separate echoes to full mixing. Every
 // angle keeps the energy, so Decay still holds. Above half blends in all-pass
 // smearing at equal power.
 spread(goal){
  const from=this.diffusion,d=from===undefined||Math.abs(goal-from)<1e-4?goal:from+(goal-from)*this.smooth;
  this.diffusion=d;this.turn=d<.5;
  this.cos=Math.SQRT2*Math.cos(Math.PI*d/2);this.sin=Math.SQRT2*Math.sin(Math.PI*d/2);
  const wet=Math.max(0,2*d-1);
  if(wet&&!this.blur)for(const side of this.passes)for(const a of side)a.ring.fill(0);
  this.blur=Math.sin(wet*Math.PI/2);this.clear=Math.cos(wet*Math.PI/2);
 }
 smear(side,x,t){
  const mask=this.m-1;let y=x;
  for(const {d,ring} of this.passes[side]){
   const old=ring[(t-d)&mask],w=y-.65*old;ring[t&mask]=w;y=.65*w+old;
  }
  return x*this.clear+y*this.blur;
 }
 // Two-pole low-pass. Starts settled on the present sample to avoid a click.
 darken(side,x,start){
  const b=this.shade,z=this.dim,j=side*2;
  if(start){z[j+1]=(b[2]-b[4])*x;z[j]=(b[1]-b[3])*x+z[j+1];}
  const y=b[0]*x+z[j];z[j]=b[1]*x-b[3]*y+z[j+1];z[j+1]=b[2]*x-b[4]*y;return y;
 }
 process(inputs,outputs,p){
  if(this.closed)return false;
  const out=outputs[0],input=inputs[0],mask=this.n-1,pm=this.n*2-1,v=this.v;
  for(let i=0;i<out[0].length;i++){
   const l=input[0]?.[i]??0,r=input[1]?.[i]??0;
   if(!this.running){
    if(!l&&!r)continue;
    this.running=true;this.size=this.diffusion=this.high=undefined;this.quiet=0;
   }
   const size=at(p.size,i),decay=at(p.decay,i),damp=at(p.damping,i),cut=at(p.lowcut,i);
   // Refresh targets at most once per 16 frames. Slew fractional read
   // heads and smooth feedback per sample, even for abrupt hold points.
   if(this.size===undefined||(!(this.t&15)&&(size!==this.size||decay!==this.decay))){
    const first=this.size===undefined;
    this.size=size;this.decay=decay;
    for(let j=0;j<8;j++){
     const samples=this.goal[j]=Math.round(this.lengths[j]*sampleRate*size)|1;
     this.feedback[j]=Math.exp(-6.907755278982137*samples/(sampleRate*decay));
     if(first){this.delay[j]=samples;this.g[j]=this.feedback[j];}
    }
   }
   if(damp!==this.damp){this.damp=damp;this.tone=1-Math.exp(-tau*damp/sampleRate);}
   if(cut!==this.cut){this.cut=cut;this.low=1-Math.exp(-tau*cut/sampleRate);}
   const t=this.t++,pre=Math.round(at(p.predelay,i)*sampleRate/1000);
   this.hp[0]+=(l-this.hp[0])*this.low;this.hp[1]+=(r-this.hp[1])*this.low;
   let left=l-this.hp[0],right=r-this.hp[1];
   const high=at(p.highcut,i),goal=at(p.diffusion,i);
   if(high<OPEN){
    const start=!(this.high<OPEN);
    if(high!==this.high)coefficients(this.shade,LOW_PASS,high,0,Math.SQRT1_2,false);
    left=this.darken(0,left,start);right=this.darken(1,right,start);
   }
   this.high=high;
   if(goal!==this.diffusion)this.spread(goal);
   this.pre[0][t&pm]=left;this.pre[1][t&pm]=right;
   left=this.pre[0][(t-pre)&pm]*.35;right=this.pre[1][(t-pre)&pm]*.35;
   if(this.blur){left=this.smear(0,left,t);right=this.smear(1,right,t);}
   const depth=at(p.modulation,i)*sampleRate*.0008;
   for(let j=0;j<8;j++){
    const line=this.lines[j];
    let x;
    const delta=this.goal[j]-this.delay[j];
    if(delta)this.delay[j]+=Math.max(-.125,Math.min(.125,delta));
    this.g[j]+=(this.feedback[j]-this.g[j])*this.smooth;
    if(depth||delta){
     let phase=this.phase[j]+(.21+j*.043)/sampleRate;
     if(phase>=1)phase--;
     this.phase[j]=phase;
     const d=this.delay[j]+depth*(4*Math.abs(phase-.5)-1),k=d|0;
     const a=line[(t-k)&mask];x=a+(line[(t-k-1)&mask]-a)*(d-k);
    }else x=line[(t-this.delay[j])&mask];
    this.lp[j]+=(x-this.lp[j])*this.tone;
    v[j]=this.lp[j]*this.g[j];
   }
   const mid=(v[0]+v[2]-v[4]-v[6])*.35;
   const side=(v[1]-v[3]+v[5]-v[7])*.35*at(p.width,i);
   out[0][i]=mid+side;out[1][i]=mid-side;
   for(let stride=1;stride<8;stride*=2){
    for(let a=0;a<8;a+=2*stride)for(let j=a;j<a+stride;j++){
     const u=v[j],w=v[j+stride];
     if(this.turn){v[j]=this.cos*u+this.sin*w;v[j+stride]=this.sin*u-this.cos*w;}
     else{v[j]=u+w;v[j+stride]=u-w;}
    }
   }
   // A whole pre-delay ring below -90 dBFS also covers every FDN line.
   // This prevents a quiet gap between early reflections from killing a tail.
   let peak=Math.max(Math.abs(l),Math.abs(r),Math.abs(mid+side),Math.abs(mid-side));
   for(let j=0;j<8;j++){
    const write=this.lines[j][t&mask]=v[j]*.3535533905932738+(j&1?right:left)*(j&4?-1:1);
    peak=Math.max(peak,Math.abs(write));
   }
   if(peak>=.0000316227766)this.quiet=0;
   else if(++this.quiet>pm)this.running=false;
  }
  if(this.report){this.port.postMessage({idle:!this.running});this.report=false;}
  return true;
 }
}

// 31-tap Blackman half-band FIR, split into its sixteen even taps and
// single nonzero odd tap. Matched interpolation + decimation delay = 15 frames.
const half=new Float64Array(16);
let sum=0;
for(let j=0;j<16;j++){
 const k=2*j-15,w=.42+.5*Math.cos(Math.PI*k/15)+.08*Math.cos(2*Math.PI*k/15);
 half[j]=Math.sin(Math.PI*k/2)*w/(Math.PI*k);sum+=half[j];
}
for(let j=0;j<16;j++)half[j]*=.5/sum;
function shape(x,curve){
 if(curve===0)return Math.tanh(x);
 if(curve===1)return x/Math.sqrt(1+x*x);
 if(curve===2)return 1-Math.abs(x+1-4*Math.floor((x+1)/4)-2);
 return Math.max(-1,Math.min(1,x));
}
class Shaper extends StereoProcessor{
 constructor(){
  super();this.t=0;
  this.channels=Array.from({length:2},()=>({raw:new Float32Array(16),x:new Float32Array(16),even:new Float32Array(16),odd:new Float32Array(16),tone:0}));
 }
 process(inputs,outputs,p){
  if(this.closed)return false;
  const out=outputs[0],input=inputs[0],curve=p.curve[0],over=p.oversample[0];
  for(let i=0;i<out[0].length;i++){
   const t=this.t++&15,drive=at(p.drive,i),tone=at(p.tone,i),level=at(p.output,i),bias=at(p.bias,i);
   if(drive!==this.drive){this.drive=drive;this.boost=amp(drive);}
   if(level!==this.level){this.level=level;this.trim=amp(level);}
   if(tone!==this.tone){this.tone=tone;this.rate=1-Math.exp(-tau*tone/sampleRate);}
   const dc=shape(bias,curve);
   for(let ch=0;ch<2;ch++){
    const s=this.channels[ch],raw=s.raw[t]=input[ch]?.[i]??0,x=s.x[t]=raw*this.boost;
    outputs[1][ch][i]=over?s.raw[(t-15)&15]:raw;
    let y;
    if(over){
     let a=0;
     for(let j=0;j<16;j++)a+=half[j]*s.x[(t-j)&15];
     s.even[t]=shape(2*a+bias,curve)-dc;
     s.odd[t]=shape(s.x[(t-7)&15]+bias,curve)-dc;
     y=.5*s.odd[(t-8)&15];
     for(let j=0;j<16;j++)y+=half[j]*s.even[(t-j)&15];
    }else y=shape(x+bias,curve)-dc;
    s.tone+=this.rate*(y-s.tone);out[ch][i]=s.tone*this.trim;
   }
  }
  return true;
 }
}
// One knob over a chain of the processors above: two shelves, Compressor,
// Soft clipper and Lookahead limiter. Each row holds a mode's settings at full
// Amount. At zero every stage passes its input through unchanged.
const MODES=[
 {threshold:-20,squeeze:.45,push:4.5,attack:25,release:250,drive:4,wet:.3,low:0,high:0},
 {threshold:-22,squeeze:.5,push:4.5,attack:20,release:220,drive:8,wet:.6,low:2.5,high:-1.5},
 {threshold:-24,squeeze:.6,push:9,attack:8,release:120,drive:6,wet:.5,low:0,high:0},
 {threshold:-20,squeeze:.45,push:4.5,attack:20,release:200,drive:5,wet:.35,low:-.5,high:4.5}
];
const FINISH=['threshold','ratio','push','attack','release','drive','trim','wet','ceiling'];
class Finisher extends StereoProcessor{
 constructor(){
  super();
  this.compressor=new Compressor();this.shaper=new Shaper();this.limiter=new Lookahead();
  this.delay=15+Math.round(FINISHER_LOOKAHEAD*sampleRate/1000);
  this.dry=[new Float32Array(this.delay),new Float32Array(this.delay)];this.t=0;
  this.weight=new Float64Array(4);this.slew=1/(.03*sampleRate);
  this.shelves=[[LOW_SHELF,150,'low'],[HIGH_SHELF,7000,'high']].map(([type,hz,key])=>
   ({type,hz,key,b:new Float64Array([1,0,0,0,0]),z:new Float64Array(4)}));
  const none=Float32Array.of(0);
  this.one={};this.many={};
  for(const key of FINISH)this.one[key]=new Float32Array(1);
  this.fixed={none,release:Float32Array.of(120),lookahead:Float32Array.of(FINISHER_LOOKAHEAD),
   tone:Float32Array.of(20000),soft:Float32Array.of(1),on:Float32Array.of(1)};
  this.peakIn=this.peakOut=this.cut=0;
 }
 // Settings for one frame. Mode changes glide between the rows.
 settle(set,i,amount){
  const w=this.weight,mix=key=>w[0]*MODES[0][key]+w[1]*MODES[1][key]+w[2]*MODES[2][key]+w[3]*MODES[3][key];
  set.threshold[i]=mix('threshold');set.attack[i]=mix('attack');set.release[i]=mix('release');
  // Squeeze is the share of the dB above Threshold to remove. Make-up returns
  // what a peak at -6 dBFS loses, so more Amount is never quieter.
  const squeeze=mix('squeeze')*amount,drive=mix('drive')*amount;
  set.ratio[i]=1/(1-squeeze);set.push[i]=mix('push')*amount-squeeze*(set.threshold[i]+6);
  // The soft clip leaves a sample at half scale where it is.
  set.drive[i]=drive;set.trim[i]=10*Math.log10(1+.25*amp(2*drive))-drive;set.wet[i]=mix('wet')*amount;
  // The limiter arrives over the first 5% of the knob.
  set.ceiling[i]=-.5+24*Math.max(0,1-20*amount);
  if(!(i&15))for(const s of this.shelves){
   const gain=mix(s.key)*amount;
   if(gain!==s.gain){s.gain=gain;coefficients(s.b,s.type,s.hz,gain,Math.SQRT1_2,false);}
  }
 }
 process(inputs,outputs,p){
  if(this.closed)return false;
  const input=inputs[0],out=outputs[0],dry=outputs[1],frames=out[0].length,fixed=this.fixed,w=this.weight;
  if(this.frames!==frames){
   this.frames=frames;const pair=()=>[new Float32Array(frames),new Float32Array(frames)];
   for(const key of FINISH)this.many[key]=new Float32Array(frames);
   this.toned=pair();this.pressed=[pair(),pair()];this.warmed=[pair(),pair()];this.limited=[out,pair()];
  }
  const mode=p.mode[0];
  if(this.mode===undefined)w[mode]=1;
  this.mode=mode;
  const gliding=w[mode]!==1,moving=gliding||p.amount.length>1,set=moving?this.many:this.one;
  if(moving||p.amount[0]!==this.amount||this.moved){
   for(let i=0;i<(moving?frames:1);i++){
    if(gliding)for(let j=0;j<4;j++)w[j]=j===mode?Math.min(1,w[j]+this.slew):Math.max(0,w[j]-this.slew);
    this.settle(set,i,this.amount=at(p.amount,i));
   }
  }
  this.moved=moving;
  for(let ch=0;ch<2;ch++){
   const from=input[ch],to=this.toned[ch];
   for(let i=0;i<frames;i++)to[i]=from?.[i]??0;
   for(const {b,z} of this.shelves){
    const j=ch*2;
    for(let i=0;i<frames;i++){
     const x=to[i],y=b[0]*x+z[j];z[j]=b[1]*x-b[3]*y+z[j+1];z[j+1]=b[2]*x-b[4]*y;to[i]=y;
    }
    // A fading filter must not linger on tiny numbers, which run slowly.
    if(Math.abs(z[j])<1e-20&&Math.abs(z[j+1])<1e-20)z[j]=z[j+1]=0;
   }
  }
  const {none,on}=fixed,{pressed,warmed,limited,compressor,limiter}=this;
  compressor.process([this.toned,none],pressed,{threshold:set.threshold,ratio:set.ratio,gain:set.push,attack:set.attack,
   release:set.release,knee:KNEE_SOFT,sidechain:none,mainDelay:none,keyDelay:none});
  this.shaper.process([pressed[0]],warmed,{drive:set.drive,output:set.trim,bias:none,tone:fixed.tone,curve:fixed.soft,oversample:on});
  for(let ch=0;ch<2;ch++){
   const wet=warmed[0][ch],clean=warmed[1][ch];
   for(let i=0;i<frames;i++)wet[i]=clean[i]+(wet[i]-clean[i])*at(set.wet,i);
  }
  limited[0]=out;
  limiter.process([warmed[0]],limited,{threshold:set.ceiling,ceiling:set.ceiling,release:fixed.release,lookahead:fixed.lookahead,makeup:none});
  for(let i=0;i<frames;i++){
   for(let ch=0;ch<2;ch++){
    const x=dry[ch][i]=this.dry[ch][this.t];this.dry[ch][this.t]=input[ch]?.[i]??0;
    this.peakIn=Math.max(this.peakIn,Math.abs(x));this.peakOut=Math.max(this.peakOut,Math.abs(out[ch][i]));
   }
   if(++this.t===this.delay)this.t=0;
  }
  this.cut=Math.max(this.cut,compressor.reduction-20*Math.log10(limiter.minimum));
  compressor.clear();limiter.minimum=1;
  if(this.report){
   this.port.postMessage({reduction:this.cut,input:this.peakIn,output:this.peakOut,frames:this.delay});
   this.peakIn=this.peakOut=this.cut=0;this.report=false;
  }
  return true;
 }
}
host('clankerstudio-finisher',Finisher);
host('clankerstudio-eq7',StudioEQ);
host('clankerstudio-limiter2',Lookahead);
host('clankerstudio-compressor2',Compressor);
host('clankerstudio-hall',Hall);
host('clankerstudio-shape',Shaper);

// Three plain waveforms for Triple Osc with HQ off: no band-limiting, no
// smoothing, no filter. Addition, multiplication, division and square root
// round the same way in every browser, unlike Math.sin and Math.pow, so the
// output is identical everywhere. One node plays one voice.
function sineWave(p){
 const x=(p<.25?p:p<.75?.5-p:p-1)*6.283185307179586,s=x*x;
 return x*(1+s*(-1/6+s*(1/120+s*(-1/5040+s*(1/362880+s*(-1/39916800+s*(1/6227020800+s*(-1/1307674368000))))))));
}
function octaves(x){
 const whole=Math.round(x),f=(x-whole)*.6931471805599453;
 let sum=1;
 for(let k=14;k;k--)sum=1+sum*f/k;
 for(let k=whole;k>0;k--)sum*=2;
 for(let k=whole;k<0;k++)sum/=2;
 return sum;
}
// The sum of sin(2πkp)/k^1.5 over every k, on the first half of the cycle.
const rounded=[-9.175677993025856,1.0536016280659517,.3624098370696739,.20491648421058173,.13749153487775198,.10071405602614467,
 .07791549156906136,.06260249542950273,.05172593347944542,.04367176096444944,.03751084732079451,.032673710657088406,.02879370387539587];
function roundedSaw(p){
 const x=p>.5?1-p:p,s=x*x;
 let sum=0;
 for(let j=rounded.length-1;j>=0;j--)sum=sum*s+rounded[j];
 sum=6.283185307179586*Math.sqrt(x)+sum*x;
 return p>.5?.85*sum:-.85*sum;
}
class RawOscillators extends AudioWorkletProcessor{
 static get parameterDescriptors(){
  return [{name:'frequency',defaultValue:440,automationRate:'a-rate'},{name:'detune',defaultValue:0,automationRate:'a-rate'}];
 }
 constructor({processorOptions:{rows=[],am=false,start=0}}){
  super();this.am=am;this.start=start;
  this.fade=Math.round(.002*sampleRate);this.level=0;
  this.cents=0;this.factor=1;this.size=0;
  this.rows=rows.map(r=>{
   const pitch=octaves(r.tune/12),gain=r.invert?-r.weight:r.weight,turn=(r.pan+1)/8;
   return {...r,same:!r.cents&&!r.offset,ratio:[pitch*octaves(-r.cents/1200),pitch*octaves(r.cents/1200)],
    gain:[gain*sineWave(.25+turn),gain*sineWave(turn)],phase:[r.start,(r.start+r.offset/360)%1]};
  });
 }
 // The sample at the first frame of a note is the waveform at its start phase.
 wave(row,side,out,n){
  const step=this.step,ratio=row.ratio[side],shape=row.shape;
  if(shape==='Noise'){
   let x=row.seed;
   for(let i=0;i<n;i++)if(step[i]>=0){x=(Math.imul(x,1664525)+1013904223)>>>0;out[i]=x/2147483648-1;}
   row.seed=x;return;
  }
  let p=row.phase[side];
  for(let i=0;i<n;i++){
   if(step[i]<0)continue;
   out[i]=shape==='Saw'?2*p-1:shape==='Square'?p<.5?1:-1:shape==='Triangle'?p<.25?4*p:p<.75?2-4*p:4*p-4:
    shape==='Sine'?sineWave(p):roundedSaw(p);
   p+=step[i]*ratio;p-=Math.floor(p);
  }
  row.phase[side]=p;
 }
 process(inputs,[out],{frequency,detune}){
  // The first input is open while the note lasts. Its edges are exact frames.
  const gate=inputs[0]?.[0],n=out[0].length;
  // The first call may come before the key is connected. A processor that returns
  // false then never runs again, so it waits until the note is well under way.
  if(!gate&&!this.level)return currentTime<this.start+1;
  if(this.size<n){
   this.size=n;
   for(const key of ['step','env','one','two','left','right','modL','modR'])this[key]=new Float64Array(n);
  }
  const {step,env,one,two,left,right,modL,modR}=this;
  left.fill(0);right.fill(0);modL.fill(0);modR.fill(0);
  for(let i=0;i<n;i++){
   const open=gate?.[i]>0;
   this.level=open?Math.min(this.fade,this.level+1):Math.max(0,this.level-1);
   env[i]=this.level/this.fade;
   const cents=detune[i]??detune[0];
   if(cents!==this.cents){this.cents=cents;this.factor=octaves(cents/1200);}
   // A negative step holds the oscillators while no note sounds.
   step[i]=open||this.level?(frequency[i]??frequency[0])*this.factor/sampleRate:-1;
  }
  this.rows.forEach((row,index)=>{
   const [gainL,gainR]=row.gain,mod=this.am&&index===2,l=mod?modL:left,r=mod?modR:right;
   if(!row.weight)return;
   let a=one,b=one;
   if(row.input){
    const source=inputs[row.input];a=source?.[0];b=source?.[1]??a;
    if(!a)return;
   }else{
    this.wave(row,0,one,n);
    if(!row.same&&row.shape!=='Noise'){this.wave(row,1,two,n);b=two;}
   }
   for(let i=0;i<n;i++)if(step[i]>=0){l[i]+=a[i]*gainL;r[i]+=b[i]*gainR;}
  });
  const depth=this.am?this.rows[2].weight:0;
  for(let i=0;i<n;i++){
   out[0][i]=left[i]*env[i]*(1-depth*.5+.5*modL[i]);
   out[1][i]=right[i]*env[i]*(1-depth*.5+.5*modR[i]);
  }
  return this.level>0;
 }
}
registerProcessor('clankerstudio-raw',RawOscillators);

// Hexa Synth voice. One node per note: unison sub-voices of six operators,
// Filter 1 and the chorus. Operators run from 6 down to 1 in each frame, so a
// higher operator modulates a lower one in the same frame and every other
// route, feedback included, hears the previous frame. Nothing is allocated in
// process(). The chorus clock is the song clock, so chorusing each voice
// apart sums to the same sound as chorusing the mix.
const HEXA_STEP=32,HEXA_TABLE=4096,HEXA_MASK=4095,HEXA_SLOTS=26,HEXA_FADE=96;
const HEXA_SINE=new Float64Array(HEXA_TABLE+1);
for(let i=0;i<=HEXA_TABLE;i++)HEXA_SINE[i]=Math.sin(2*Math.PI*i/HEXA_TABLE);
function hexaSin(x){const f=(x-Math.floor(x))*HEXA_TABLE,i=f|0;return HEXA_SINE[i]+(HEXA_SINE[i+1]-HEXA_SINE[i])*(f-i);}
function hexaCurve(y,at,x){const f=Math.min(4,Math.max(0,x*4)),i=Math.min(3,f|0);return y[at+i]+(y[at+i+1]-y[at+i])*(f-i);}
function hexaPre(t,at,y,yat,s,x){
 const stop=s<0?3:s;
 if(x>=t[at+stop])return y[yat+stop];
 for(let k=0;k<stop;k++)if(x<t[at+k+1]){const d=t[at+k+1]-t[at+k];return y[yat+k]+(y[yat+k+1]-y[yat+k])*(x-t[at+k])/d;}
 return y[yat+stop];
}
// r is the time since the key was released, or −1 while it is held.
function hexaEnv(t,at,y,yat,s,x,r){
 if(s<0||r<0)return hexaPre(t,at,y,yat,s,x);
 let level=hexaPre(t,at,y,yat,s,x-r),from=0;
 for(let k=s;k<3;k++){
  const d=t[at+k+1]-t[at+k];
  if(r<from+d)return level+(y[yat+k+1]-level)*(r-from)/d;
  from+=d;level=y[yat+k+1];
 }
 return y[yat+3];
}
function hexaLfo(phase,tens,sk,pw){
 let u=phase<pw?.5*phase/pw:.5+.5*(phase-pw)/(1-pw);
 if(sk){const half=u<.5?0:.5;u=half+.5*((u-half)*2)**(2**(-1.5*sk));}
 let s=hexaSin(u);
 if(tens)s=Math.sign(s)*Math.abs(s)**(2**(-2*tens));
 return s;
}
class HexaVoice extends AudioWorkletProcessor{
 static get parameterDescriptors(){
  const k=(name,defaultValue)=>({name,defaultValue,automationRate:'k-rate'});
  return [k('frequency',440),{name:'detune',defaultValue:0,automationRate:'a-rate'},k('vol',.8),k('modX',.5),k('modY',.5),
   k('f1Cut',4000),k('f1Res',.2),k('op1Vol',1),k('op2Vol',1),k('op3Vol',1),k('op4Vol',1),k('op5Vol',1),k('op6Vol',1)];
 }
 constructor({processorOptions:p}){
  super();
  this.p=p;this.rate=sampleRate;this.started=false;this.age=0;this.relAge=-1;this.done=false;this.tail=0;this.clock=-1;
  let x=p.spread>>>0;
  const random=()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296;};
  const active=[];for(let o=5;o>=0;o--)if(p.ops[o].active)active.push(o);
  this.active=Int8Array.from(active);
  this.tables=p.ops.map(op=>op.table);
  // Modulator lists per operator, as source index and amount in cycles.
  this.fmFrom=[];this.fmAmt=[];this.rmFrom=[];this.rmAmt=[];
  for(let o=0;o<6;o++){
   const fm=[],fa=[],rm=[],ra=[];
   for(let j=0;j<6;j++){
    if(p.fm[o*6+j]&&p.ops[j].active){fm.push(j);fa.push(p.fm[o*6+j]);}
    if(p.rm[o*6+j]&&p.ops[j].active){rm.push(j);ra.push(p.rm[o*6+j]);}
   }
   this.fmFrom.push(Int8Array.from(fm));this.fmAmt.push(Float64Array.from(fa));
   this.rmFrom.push(Int8Array.from(rm));this.rmAmt.push(Float64Array.from(ra));
  }
  // Unison: each voice has a place x from −1 to 1. A sub level adds a copy
  // of every voice an octave down.
  const u=p.uni,count=u.ord*(u.sub>0?2:1);
  this.count=count;this.merged=u.osc;
  const place=new Float64Array(count),weight=new Float64Array(count);
  this.cents=new Float64Array(count);this.pan=new Float64Array(count);this.gain=new Float64Array(count);this.octave=new Float64Array(count);
  let power=0;
  for(let v=0;v<u.ord;v++){const at=u.ord>1?v/(u.ord-1)*2-1:0;place[v]=at;weight[v]=1-.9*u.vol*Math.abs(at);power+=weight[v]**2;}
  const norm=1/Math.sqrt(power);
  for(let v=0;v<count;v++){
   const main=v%u.ord,sub=v>=u.ord,at=place[main];
   this.cents[v]=u.pitch*p.unisonCents*at;this.pan[v]=u.osc?0:u.pan*at;
   this.gain[v]=weight[main]*norm*(sub?u.sub:1);this.octave[v]=sub?.5:1;
  }
  // Slots: 4 targets for each operator, then CUT and RES.
  const slots=[...p.ops.flatMap(op=>op.art),p.filter.cut,p.filter.res];
  this.slotEnv=new Int8Array(HEXA_SLOTS);this.slotS=new Int8Array(HEXA_SLOTS);this.slotY=new Float64Array(HEXA_SLOTS*4);
  this.slotT=new Float64Array(count*HEXA_SLOTS*4);this.slotStatic=new Float64Array(count*HEXA_SLOTS);
  this.slotLfo=new Int8Array(HEXA_SLOTS);this.lfoArgs=new Float64Array(HEXA_SLOTS*7);
  this.slotMx=new Int8Array(HEXA_SLOTS);this.slotMy=new Int8Array(HEXA_SLOTS);this.curves=new Float64Array(HEXA_SLOTS*10);
  this.unipolar=new Int8Array(HEXA_SLOTS);
  const ev=new Float64Array(count);for(let v=0;v<count;v++)ev[v]=2**(u.env*(random()*2-1)*.5);
  slots.forEach((a,j)=>{
   this.unipolar[j]=a.unipolar?1:0;
   if(a.env){
    this.slotEnv[j]=1;this.slotS[j]=a.env.s;for(let k=0;k<4;k++)this.slotY[j*4+k]=a.env.y[k];
    for(let v=0;v<count;v++){
     const at=(v*HEXA_SLOTS+j)*4,f=a.ev?ev[v]:1;let time=0;
     this.slotT[at]=0;
     for(let k=0;k<3;k++){
      const d=a.env.t[k+1]-a.env.t[k],scaled=k===0||(a.env.s>=0&&k<a.env.s)?d*f:d;
      time+=scaled;this.slotT[at+k+1]=time;
     }
    }
   }
   if(a.lfo){this.slotLfo[j]=1;this.lfoArgs.set([a.lfo.hz,a.lfo.tens,a.lfo.sk,a.lfo.pw,a.lfo.t1,a.lfo.y0,a.lfo.y1],j*7);}
   if(a.mx){this.slotMx[j]=1;this.curves.set(a.mx,j*10);}
   if(a.my){this.slotMy[j]=1;this.curves.set(a.my,j*10+5);}
   for(let v=0;v<count;v++){
    let value=a.stat;
    if(a.uni){const m=hexaCurve(a.uni,0,(place[v%u.ord]+1)/2);value=a.unipolar?value*m:value+m;}
    this.slotStatic[v*HEXA_SLOTS+j]=value;
   }
  });
  // Per voice and operator state.
  const n=count*6;
  for(const key of ['phase','cur','prev','amp','ampStep','phOff','phStep','inc','gL','gR','fL','fR','snd'])this[key]=new Float64Array(n);
  this.noise=new Uint32Array(n);
  for(let i=0;i<n;i++)this.noise[i]=((p.seed^Math.imul(i+1,0x9e3779b9))>>>0)||1;
  this.startPhase=new Float64Array(n);
  for(let v=0;v<count;v++)for(let o=0;o<6;o++){
   const ph=p.ops[o].phs+u.phase*((v%u.ord)*.6180339887%1);
   this.startPhase[v*6+o]=ph-Math.floor(ph);
  }
  // Filter: three stages of two states for each voice, and the merged one.
  this.fState=new Float64Array((count+1)*6);this.fCoef=new Float64Array((count+1)*8);
  this.fOut=new Float64Array((count+1)*3);
  this.size=0;
  // Chorus delay lines on the song clock.
  const fx=p.fx;this.fxOn=fx.ord>0;
  if(this.fxOn){
   let size=1;while(size<.09*sampleRate)size*=2;
   this.ring=[new Float32Array(size),new Float32Array(size)];this.ringMask=size-1;this.write=0;
   this.flangers=new Float64Array(fx.ord*4);
   for(let i=0;i<fx.ord;i++){
    const spread=fx.ord>1?i/(fx.ord-1)*2-1:0;
    this.flangers.set([fx.rate*(1+.5*fx.sr*spread),(fx.delay*(1+.45*fx.sr*spread))*sampleRate,
     fx.depth*(1+.3*fx.sr*spread)*sampleRate,i/fx.ord],i*4);
   }
  }
  this.dc=new Float64Array(4);this.soft=new Float64Array(2);
  this.modX=-1;this.modY=-1;this.opVol=new Float64Array(6);this.fresh=false;
  this.centre=Math.floor((u.ord-1)/2);
 }
 // The value of one slot for a voice at time x, r seconds after release.
 slot(v,j,x,r,mx,my){
  const uni=this.unipolar[j];let value=this.slotStatic[v*HEXA_SLOTS+j];
  if(this.slotEnv[j]){
   const e=hexaEnv(this.slotT,(v*HEXA_SLOTS+j)*4,this.slotY,j*4,this.slotS[j],x,r);
   value=uni?value*e:value+e;
  }
  if(this.slotLfo[j]&&this.p.lfo){
   const a=this.lfoArgs,at=j*7,hz=a[at],t1=a[at+4];
   const level=t1>0&&x<t1?a[at+5]+(a[at+6]-a[at+5])*x/t1:a[at+6];
   const ph=hz*x,shape=hexaLfo(ph-Math.floor(ph),a[at+1],a[at+2],a[at+3]),out=this.p.lfo*level*shape;
   value=uni?value*Math.min(1,Math.max(0,1+.5*(out-Math.abs(this.p.lfo)*level))):value+out;
  }
  if(this.slotMx[j]){const m=hexaCurve(this.curves,j*10,mx);value=uni?value*m:value+m;}
  if(this.slotMy[j]){const m=hexaCurve(this.curves,j*10+5,my);value=uni?value*m:value+m;}
  return uni?Math.max(0,value):Math.min(1,Math.max(-1,value));
 }
 coefficients(at,cut,res){
  const f=this.p.filter,c=this.fCoef,o=at*8,hz=Math.min(.45*sampleRate,Math.max(20,cut)),q=.7071067811865476*32**res;
  if(f.type===0){
   const g=Math.tan(Math.PI*hz/sampleRate),k=1/q,a1=1/(1+g*(g+k));
   c[o]=a1;c[o+1]=g*a1;c[o+2]=g*g*a1;c[o+3]=k;
   return;
  }
  const w=2*Math.PI*hz/sampleRate,cs=Math.cos(w),sn=Math.sin(w),type=f.type;
  const A=10**((res*2-1)*24/40),shelf=type===6||type===8;
  const alpha=shelf?sn/2*Math.SQRT2:type===7?sn/(2*1.4142135623730951):sn/(2*q);
  let b0,b1,b2,a0,a1,a2;
  if(type===1){b0=(1-cs)/2;b1=1-cs;b2=b0;a0=1+alpha;a1=-2*cs;a2=1-alpha;}
  else if(type===2){b0=alpha;b1=0;b2=-alpha;a0=1+alpha;a1=-2*cs;a2=1-alpha;}
  else if(type===3){b0=1;b1=-2*cs;b2=1;a0=1+alpha;a1=-2*cs;a2=1-alpha;}
  else if(type===4){b0=(1+cs)/2;b1=-(1+cs);b2=b0;a0=1+alpha;a1=-2*cs;a2=1-alpha;}
  else if(type===5){b0=1-alpha;b1=-2*cs;b2=1+alpha;a0=1+alpha;a1=-2*cs;a2=1-alpha;}
  else if(type===7){b0=1+alpha*A;b1=-2*cs;b2=1-alpha*A;a0=1+alpha/A;a1=-2*cs;a2=1-alpha/A;}
  else{
   const r=2*Math.sqrt(A)*alpha,s=type===6?1:-1;
   b0=A*((A+1)-s*(A-1)*cs+r);b1=2*s*A*((A-1)-s*(A+1)*cs);b2=A*((A+1)-s*(A-1)*cs-r);
   a0=(A+1)+s*(A-1)*cs+r;a1=-2*s*((A-1)+s*(A+1)*cs);a2=(A+1)+s*(A-1)*cs-r;
  }
  c[o]=b0/a0;c[o+1]=b1/a0;c[o+2]=b2/a0;c[o+3]=a1/a0;c[o+4]=a2/a0;
 }
 // Filter one span of a buffer in place with the coefficients of slot `at`.
 filter(at,buf,from,to){
  const f=this.p.filter,stages=f.stages,c=this.fCoef,o=at*8,s=this.fState,so=at*6;
  if(!stages)return;
  if(f.type===0){
   const a1=c[o],a2=c[o+1],a3=c[o+2],k=c[o+3],lo=f.low,ba=f.band,hi=f.high;
   for(let st=0;st<stages;st++){
    let ic1=s[so+st*2],ic2=s[so+st*2+1];
    for(let i=from;i<to;i++){
     const v0=buf[i],v3=v0-ic2,v1=a1*ic1+a2*v3,v2=ic2+a2*ic1+a3*v3;
     ic1=2*v1-ic1;ic2=2*v2-ic2;
     buf[i]=lo*v2+ba*v1+hi*(v0-k*v1-v2);
    }
    s[so+st*2]=ic1;s[so+st*2+1]=ic2;
   }
   return;
  }
  const b0=c[o],b1=c[o+1],b2=c[o+2],a1=c[o+3],a2=c[o+4];
  for(let st=0;st<stages;st++){
   let z1=s[so+st*2],z2=s[so+st*2+1];
   for(let i=from;i<to;i++){const x=buf[i],y=b0*x+z1;z1=b1*x-a1*y+z2;z2=b2*x-a2*y;buf[i]=y;}
   s[so+st*2]=z1;s[so+st*2+1]=z2;
  }
 }
 process(inputs,[out],params){
  const gate=inputs[0]?.[0],n=out[0].length,p=this.p,rate=this.rate;
  if(this.clock<0)this.clock=typeof currentFrame==='number'?currentFrame:0;
  let clock=this.clock;this.clock+=n;
  if(this.done){out[0].fill(0);out[1].fill(0);return false;}
  if(this.size<n){
   this.size=n;
   for(const key of ['mainL','mainR','fxL','fxR','fin','merge'])this[key]=new Float64Array(n);
  }
  const {mainL,mainR,fxL,fxR,fin,merge}=this;
  mainL.fill(0);mainR.fill(0);fxL.fill(0);fxR.fill(0);merge.fill(0);
  // Exact start and release frames from the key.
  let begin=0;
  if(!this.started){
   begin=n;
   if(gate)for(let i=0;i<n;i++)if(gate[i]>0){begin=i;break;}
   // Waits until its note is well under way, like Triple Osc. After that a key
   // that is gone, because Stop took the note back, can no longer open.
   if(begin===n){out[0].fill(0);out[1].fill(0);return !!gate||currentTime<p.start+1;}
   this.started=true;
   // A scheduled note knows its song frame. Previews keep the context clock.
   if(p.song>=0){clock=p.song-begin;this.clock=clock+n;}
   for(let v=0;v<this.count;v++)for(let o=0;o<6;o++){
    const at=v*6+o,op=p.ops[o];
    this.phase[at]=op.global?(op.baseHz*this.octave[v]*(clock+begin)/rate+op.phs)%1:this.startPhase[at];
    this.cur[at]=this.prev[at]=0;
   }
   this.age=-begin;this.fresh=true;
  }
  if(this.relAge<0){
   for(let i=begin;i<n;i++)if(!(gate?.[i]>0)){this.relAge=this.age+i;break;}
  }
  const age0=this.age,relAge=this.relAge,active=this.active,count=this.count;
  // A fixed -10.5 dB leaves room for chords: eight voices of the Default patch stay below -1 dBFS.
  const vol=params.vol[0]*.3,detune=params.detune;
  const opVol=this.opVol;
  opVol[0]=params.op1Vol[0];opVol[1]=params.op2Vol[0];opVol[2]=params.op3Vol[0];opVol[3]=params.op4Vol[0];opVol[4]=params.op5Vol[0];opVol[5]=params.op6Vol[0];
  // Mod X and Y glide over about 50 ms with Smooth on.
  const glide=p.smooth?1-Math.exp(-n/(.05*rate)):1;
  this.modX=this.modX<0?params.modX[0]:this.modX+(params.modX[0]-this.modX)*glide;
  this.modY=this.modY<0?params.modY[0]:this.modY+(params.modY[0]-this.modY)*glide;
  const mx=this.modX,my=this.modY,cut=params.f1Cut[0],res=params.f1Res[0],f=p.filter;
  for(let from=begin;from<n;){
   const to=Math.min(n,(Math.floor(from/HEXA_STEP)+1)*HEXA_STEP),len=to-from;
   const x=(age0+to)/rate,r=relAge>=0&&age0+to>relAge?(age0+to-relAge)/rate:-1;
   const bend=(detune[from]??detune[0])/100,hz0=params.frequency[0],fresh=this.fresh;this.fresh=false;
   for(let v=0;v<count;v++){
    const base=v*6,vs=v*HEXA_SLOTS;
    const globalBend=p.globalPitch?p.ops[0].pe*this.slot(v,2,x,r,mx,my):0;
    for(let a=0;a<active.length;a++){
     const o=active[a],at=base+o,op=p.ops[o],s=o*4;
     let level=opVol[o]*this.slot(v,s+1,x,r,mx,my);
     if(op.declick)level*=Math.min(1,(age0+to)/HEXA_FADE);
     // Without a volume envelope an operator fades over 2 ms after release.
     if(!this.slotEnv[s+1]&&r>=0)level*=Math.max(0,1-r*rate/HEXA_FADE);
     // A new voice starts at its level and phase offset at time zero.
     if(fresh){this.amp[at]=op.declick?0:opVol[o]*this.slot(v,s+1,0,-1,mx,my);this.phOff[at]=this.slot(v,s+3,0,-1,mx,my);}
     const bendSt=(o&&p.globalPitch?globalBend:0)+op.pe*this.slot(v,s+2,x,r,mx,my);
     const hz=hz0*this.octave[v]*2**((p.pitch+bend+this.cents[v]/100+bendSt)/12)*op.ratio+op.offset;
     this.inc[at]=hz/rate;
     this.ampStep[at]=(level-this.amp[at])/len;
     this.phStep[at]=(this.slot(v,s+3,x,r,mx,my)-this.phOff[at])/len;
     const pan=Math.min(1,Math.max(-1,p.mpan[o]+this.slot(v,s,x,r,mx,my)+this.pan[v])),turn=(pan+1)*Math.PI/4;
     const g=this.gain[v],l=Math.cos(turn)*g,rr=Math.sin(turn)*g;
     this.gL[at]=l*p.mout[o];this.gR[at]=rr*p.mout[o];this.fL[at]=l*p.mfx[o];this.fR[at]=rr*p.mfx[o];this.snd[at]=p.send[o]*g;
    }
    // Operators, highest first.
    const {phase,cur,prev,amp,ampStep,phOff,phStep,inc,gL,gR,fL,fR,snd,noise}=this;
    if(!this.merged)fin.fill(0,from,to);
    const sink=this.merged?merge:fin;
    for(let i=from;i<to;i++){
     let l=0,rr=0,fl=0,fr=0,fi=0;
     for(let a=0;a<active.length;a++){
      const o=active[a],at=base+o,from2=this.fmFrom[o],amt=this.fmAmt[o];
      let pm=phase[at]+phOff[at];
      for(let m=0;m<from2.length;m++){const j=from2[m];pm+=amt[m]*(j>o?cur[base+j]:prev[base+j]);}
      const table=this.tables[o],ff=(pm-Math.floor(pm))*HEXA_TABLE,idx=ff|0;
      let y=table[idx]+(table[(idx+1)&HEXA_MASK]-table[idx])*(ff-idx);
      const ns=p.ops[o].ns;
      if(ns){let z=noise[at];z=(Math.imul(z,1664525)+1013904223)>>>0;noise[at]=z;y=(1-ns)*y+ns*(z/2147483648-1);}
      y*=amp[at];
      const rf=this.rmFrom[o];
      if(rf.length){const ra=this.rmAmt[o];let m=0;for(let q=0;q<rf.length;q++){const j=rf[q];m+=ra[q]*(j>o?cur[base+j]:prev[base+j]);}y*=m;}
      cur[at]=y;
      const next=phase[at]+inc[at];phase[at]=next-Math.floor(next);
      amp[at]+=ampStep[at];phOff[at]+=phStep[at];
      l+=y*gL[at];rr+=y*gR[at];fl+=y*fL[at];fr+=y*fR[at];fi+=y*snd[at];
     }
     for(let a=0;a<active.length;a++){const at=base+active[a];prev[at]=cur[at];}
     mainL[i]+=l;mainR[i]+=rr;fxL[i]+=fl;fxR[i]+=fr;sink[i]+=fi;
    }
    if(!this.merged)this.voiceFilter(v,fin,from,to,x,r,mx,my,cut,res);
   }
   if(this.merged)this.voiceFilter(count,merge,from,to,x,r,mx,my,cut,res);
   from=to;
  }
  if(this.fxOn)this.chorus(begin,n,clock);
  else for(let i=begin;i<n;i++){mainL[i]+=fxL[i];mainR[i]+=fxR[i];}
  // Soften, DC removal, the release fade and the master level.
  const soft=p.soften,dcR=1-2*Math.PI*10/rate;
  for(let i=0;i<n;i++){
   let l=mainL[i],rr=mainR[i];
   const age=age0+i;
   if(i<begin){out[0][i]=out[1][i]=0;continue;}
   if(soft>0&&age<.06*rate){
    const k=1-Math.exp(-2*Math.PI*Math.min(.45*rate,20000*2**(-7*soft*(1-age/(.06*rate)))) /rate);
    this.soft[0]+=(l-this.soft[0])*k;this.soft[1]+=(rr-this.soft[1])*k;l=this.soft[0];rr=this.soft[1];
   }
   if(p.center){
    const d=this.dc,yl=l-d[0]+dcR*d[1],yr=rr-d[2]+dcR*d[3];d[0]=l;d[1]=yl;d[2]=rr;d[3]=yr;l=yl;rr=yr;
   }
   out[0][i]=l*vol;out[1][i]=rr*vol;
  }
  this.age+=n;
  // End once every audible volume envelope has finished, after a short tail.
  const age=this.age,x=age/rate,r=relAge>=0?(age-relAge)/rate:-1;
  let finished=true;
  {
   for(let a=0;a<p.audible.length;a++){
    const j=p.audible[a]*4+1;
    if(!this.slotEnv[j]){if(!(r>=0&&r*rate>=HEXA_FADE)){finished=false;break;}continue;}
    const s=this.slotS[j];
    for(let v=0;v<count&&finished;v++){
     const at=(v*HEXA_SLOTS+j)*4;
     if(s<0?x<this.slotT[at+3]:!(r>=0&&r>=this.slotT[at+3]-this.slotT[at+s]))finished=false;
    }
    if(!finished)break;
   }
  }
  if(finished){this.tail+=n;if(this.tail>=.06*rate)this.done=true;}
  return true;
 }
 voiceFilter(v,buf,from,to,x,r,mx,my,cut,res){
  const f=this.p.filter,at=v,slot=v<this.count?v:this.centre;
  const cutArt=f.cutEnv?this.slot(slot,24,x,r,mx,my):0,resArt=f.resEnv?this.slot(slot,25,x,r,mx,my):0;
  this.coefficients(at,cut*2**(cutArt*f.cutEnv*f.octaves),Math.min(1,Math.max(0,res+resArt*f.resEnv)));
  this.filter(at,buf,from,to);
  const pan=Math.min(1,Math.max(-1,this.p.mpan[6]+(v<this.count?this.pan[v]:0))),turn=(pan+1)*Math.PI/4;
  const l=Math.cos(turn),rr=Math.sin(turn),out=this.p.mout[6],fx=this.p.mfx[6];
  const {mainL,mainR,fxL,fxR}=this;
  for(let i=from;i<to;i++){const y=buf[i];mainL[i]+=y*l*out;mainR[i]+=y*rr*out;fxL[i]+=y*l*fx;fxR[i]+=y*rr*fx;}
 }
 chorus(begin,n,clock){
  const fx=this.p.fx,ord=fx.ord,ringL=this.ring[0],ringR=this.ring[1],mask=this.ringMask,fl=this.flangers,rate=this.rate;
  const {mainL,mainR,fxL,fxR}=this,cross=fx.cr,level=fx.vl,size=mask+1;
  for(let i=0;i<n;i++){
   const w=this.write;ringL[w]=fxL[i];ringR[w]=fxR[i];this.write=(w+1)&mask;
   if(i<begin)continue;
   let wl=0,wr=0;
   if(level){
    const t=(clock+i)/rate;
    for(let k=0;k<ord;k++){
     const at=k*4,ph=fl[at]*t+fl[at+3];
     const dl=fl[at+1]+fl[at+2]*hexaSin(ph),dr=fl[at+1]+fl[at+2]*hexaSin(ph+.25);
     let pos=w-dl+size,ip=Math.floor(pos),fr=pos-ip;
     wl+=ringL[ip&mask]+(ringL[(ip+1)&mask]-ringL[ip&mask])*fr;
     pos=w-dr+size;ip=Math.floor(pos);fr=pos-ip;
     wr+=ringR[ip&mask]+(ringR[(ip+1)&mask]-ringR[ip&mask])*fr;
    }
    wl/=ord;wr/=ord;
   }
   mainL[i]+=fxL[i]+level*(wl+cross*wr);mainR[i]+=fxR[i]+level*(wr+cross*wl);
  }
 }
}
registerProcessor('clankerstudio-hexa',HexaVoice);
