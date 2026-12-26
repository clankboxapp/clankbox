// Wave Synth: one processor for each note. The loops are short and each does one thing, because that is what a browser makes
// fast. What moves is worked out every STEP samples, and levels, places and cutoffs glide from one value to the next.
// Every look at sampleRate goes through the browser and is slow. Here it is read once.
const RATE=sampleRate,STEP=32,TWO32=4294967296,STRIDE=TABLE_LEVELS*TABLE_SIZE,MASK=TABLE_SIZE-1,SHIFT=32-Math.log2(TABLE_SIZE),PART=1/2**SHIFT,FRACTION=2**SHIFT-1;
const MASTER=.5,WIDE=60,SINE=Float64Array.from({length:4097},(_,i)=>Math.sin(2*Math.PI*i/4096));
const T=Object.fromEntries(TARGETS.map((k,i)=>[k,i])),tables=new Map();
class WaveTable extends AudioWorkletProcessor{
 constructor({processorOptions:{id,drop,data,frames}}){super();if(drop!==null)tables.delete(drop);tables.set(id,{data,frames});}
 process(){return false;}
}
// Like tanh, and cheaper.
const soft=x=>{if(x>3)return 1;if(x<-3)return -1;const q=x*x;return x*(27+q)/(27+9*q);};
const unit=x=>x<0?0:x>1?1:x;
class WaveNote extends AudioWorkletProcessor{
 static get parameterDescriptors(){
  const k=(name,defaultValue)=>({name,defaultValue,automationRate:'k-rate'});
  return [k('frequency',440),{name:'detune',defaultValue:0,automationRate:'a-rate'},k('vol',.7),k('aPos',0),k('bPos',0),k('aLevel',.7),k('bLevel',.7),k('f1Cut',6000),k('f1Res',.15),k('f2Cut',200),k('f2Res',.15)];
 }
 constructor({processorOptions:p}){
  super();this.p=p;this.on=false;this.age=0;this.gone=-1;this.done=false;this.fresh=true;
  let x=p.seed>>>0;const random=()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/TWO32;};for(let i=0;i<4;i++)random();
  this.osc=p.osc.map(o=>{const n=o.voices;return {...o,n,table:tables.get(o.table),run:Int32Array.from({length:n},()=>random()*o.phase*TWO32|0),place:Float64Array.from({length:n},(_,i)=>n>1?i/(n-1)*2-1:0),
   ratio:new Float64Array(n),l:new Float64Array(n),r:new Float64Array(n),cents:-1,pos:0};});
  this.filters=p.filters.map(f=>({...f,s:new Float64Array(8),g:0,k:0,push:1}));
  // Filter 1, filter 2, both of them, past them: left and right of each. Only those that something goes to are used.
  this.bus=Array.from({length:8},()=>new Float64Array(128));this.used=[false,false,false,false];
  for(const o of p.osc)if(o.on)this.used[o.to]=true;if(p.sub)this.used[p.sub.to]=true;this.hiss=p.noise.level>0||p.links.some(l=>l[1]===T.noiseLevel);if(this.hiss)this.used[p.noise.to]=true;
  this.source=new Float64Array(9);this.add=new Float64Array(TARGETS.length);this.source[5]=p.velocity;this.source[6]=p.key;this.source[7]=random()*2-1;
  this.lfo=new Float64Array(3);this.held=new Float64Array(3);this.amp=0;this.deep=0;this.subLevel=0;this.noiseLevel=0;this.za=x|1;this.zb=Math.imul(x,48271)|1;this.na=0;this.nb=0;
 }
 envelope(j,t,after){
  const e=this.p.env[j];if(after>=0)return after>=e.r?0:this.held[j]*Math.exp(-5*after/e.r)*(1-after/e.r);
  return this.held[j]=t<e.a?t/e.a:e.s+(1-e.s)*Math.exp(-5*(t-e.a)/e.d);
 }
 // Sources stand in the order of SOURCES: envelopes 2 and 3, the LFOs, velocity, key, random, envelope 1.
 control(len){
  const {p,source:s,add}=this,t=(this.age+len)/RATE,after=this.gone<0?-1:Math.max(0,this.age+len-this.gone)/RATE;
  s[8]=this.envelope(0,t,after);s[0]=this.envelope(1,t,after);s[1]=this.envelope(2,t,after);
  for(let j=0;j<3;j++){
   const {hz,curve,start}=p.lfo[j];let x=this.lfo[j]+hz*len/RATE;x=start===2?Math.min(1,x):x-Math.floor(x);this.lfo[j]=x;
   const at=x*256,i=Math.min(255,at|0);s[2+j]=curve[i]+(curve[i+1]-curve[i])*(at-i);
  }
  add.fill(0);for(const [from,to,amount] of p.links)add[to]+=s[from]*amount;
 }
 oscillator(o,j,hz,pos,level,from,to){
  const {add}=this,table=o.table,len=to-from;if(!table||!o.on)return;
  const k=j?T.bPos:T.aPos,semi=add[k+4],fine=add[k+3],wide=unit(o.detune+add[k+5])*WIDE,pan=Math.max(-1,Math.min(1,o.pan+add[k+2])),n=o.n,{data,frames}=table;
  if(wide!==o.cents){o.cents=wide;for(let v=0;v<n;v++)o.ratio[v]=2**(wide*o.place[v]/1200);}
  hz*=2**((o.semi+semi+(o.fine+fine)/100)/12);
  const end=unit(pos+add[k])*(frames-1),first=this.fresh,q0=first?end:o.pos,dq=(end-q0)/len,loud=Math.max(0,Math.min(1.5,level+add[k+1]))/Math.sqrt(n);o.pos=end;
  const L=this.bus[o.to*2],R=this.bus[o.to*2+1];
  for(let v=0;v<n;v++){
   const f=hz*o.ratio[v],turn=(Math.max(-1,Math.min(1,pan+o.spread*o.place[v]))+1)*Math.PI/4,l1=loud*Math.cos(turn)*Math.SQRT2,r1=loud*Math.sin(turn)*Math.SQRT2;
   let l=first?l1:o.l[v],r=first?r1:o.r[v];const dl=(l1-l)/len,dr=(r1-r)/len;o.l[v]=l1;o.r[v]=r1;
   // Harmonics may go a little over half the rate. What folds back lies above 16 kHz.
   let half=0;while(half<TABLE_LEVELS&&(1024>>half)*f>.66*RATE)half++;
   const step=f/RATE*TWO32|0;let run=o.run[v];
   if(half===TABLE_LEVELS){o.run[v]=run+Math.imul(step,len)|0;continue;}
   const base=half*TABLE_SIZE;let q=q0;
   if(dq===0||frames===1){
    // The place stands still.
    const a=Math.max(0,Math.min(q|0,frames-2)),m=q-a,A=a*STRIDE+base,B=frames===1?A:A+STRIDE;
    for(let i=from;i<to;i++){
     const n0=run>>>SHIFT,n1=n0+1&MASK,x=(run&FRACTION)*PART,u=data[A+n0],w=data[B+n0],c=u+(data[A+n1]-u)*x,y=c+(w+(data[B+n1]-w)*x-c)*m;
     L[i]+=y*l;R[i]+=y*r;l+=dl;r+=dr;run=run+step|0;
    }
   }else for(let i=from;i<to;i++){
    const a=Math.min(q|0,frames-2),m=q-a,A=a*STRIDE+base,B=A+STRIDE,n0=run>>>SHIFT,n1=n0+1&MASK,x=(run&FRACTION)*PART,u=data[A+n0],w=data[B+n0],c=u+(data[A+n1]-u)*x,y=c+(w+(data[B+n1]-w)*x-c)*m;
    L[i]+=y*l;R[i]+=y*r;l+=dl;r+=dr;q+=dq;run=run+step|0;
   }
   o.run[v]=run;
  }
 }
 // A state variable filter for both sides, with a soft drive in front.
 filter(f,cut,res,push,L,R,from,to){
  const {s,kind}=f,len=to-from,first=this.fresh,four=kind===1,g1=Math.tan(Math.PI*Math.min(.45*RATE,Math.max(20,cut))/RATE),k1=(four?.765:1.414)*.035**res,p1=1+23*push*push;
  let g=first?g1:f.g,k=first?k1:f.k,p=first?p1:f.push;const dg=(g1-g)/len,dk=(k1-k)/len,dp=(p1-p)/len;f.g=g1;f.k=k1;f.push=p1;
  if(p>1||p1>1)for(let i=from;i<to;i++){p+=dp;const back=1/Math.sqrt(p);L[i]=soft(L[i]*p)*back;R[i]=soft(R[i]*p)*back;}
  const low=kind<2||kind===4?1:0,high=kind>=3?1:0,band=kind===2?1:0;
  for(let stage=0;stage<(four?2:1);stage++){
   const o=stage*4;let a=s[o],b=s[o+1],c=s[o+2],d=s[o+3],G=g,K=stage?1.848:k;const dK=stage?0:dk;
   for(let i=from;i<to;i++){
    G+=dg;K+=dK;const a1=1/(1+G*(G+K)),a2=G*a1,a3=G*a2,x=L[i],y=R[i],bk=band*Math.max(K,.3);
    let v3=x-b,v1=a1*a+a2*v3,v2=b+a2*a+a3*v3;a=2*v1-a;b=2*v2-b;L[i]=low*v2+bk*v1+high*(x-K*v1-v2);
    v3=y-d;v1=a1*c+a2*v3;v2=d+a2*c+a3*v3;c=2*v1-c;d=2*v2-d;R[i]=low*v2+bk*v1+high*(y-K*v1-v2);
   }
   s[o]=a;s[o+1]=b;s[o+2]=c;s[o+3]=d;
  }
 }
 begin(at,frame){
  const {p}=this;this.on=true;this.age=0;
  // A scheduled note knows its place in the song. By hand, the clock counts.
  const seconds=(p.song>=0?p.song:frame+at)/RATE;for(let j=0;j<3;j++)if(p.lfo[j].start===0){const x=seconds*p.lfo[j].hz;this.lfo[j]=x-Math.floor(x);}
 }
 process(inputs,[out],par){
  if(this.done)return false;
  const key=inputs[0]?.[0],n=out[0].length,{p,bus,used,add}=this,X=out[0],Y=out[1];let begin=0;
  if(!this.on){
   begin=n;if(key)for(let i=0;i<n;i++)if(key[i]>0){begin=i;break;}
   // It waits until its note is well under way. After that, a key that Stop took back can no longer open.
   if(begin===n)return !!key||currentTime<p.start+1;
   this.begin(begin,currentFrame);
  }
  if(this.gone<0)for(let i=begin;i<n;i++)if(!(key?.[i]>0)){this.gone=this.age+i-begin;break;}
  if(bus[0].length<n)this.bus=bus.map(()=>new Float64Array(n));
  for(let j=0;j<4;j++)if(used[j]||j<2){this.bus[2*j].fill(0);this.bus[2*j+1].fill(0);}
  const [L1,R1,L2,R2,L3,R3,L4,R4]=this.bus,bend=par.detune,pitch=par.frequency[0];
  for(let from=begin;from<n;){
   const to=Math.min(n,(Math.floor(from/STEP)+1)*STEP),len=to-from;this.control(len);
   const hz=pitch*2**((bend[from]??bend[0])/1200);
   this.oscillator(this.osc[0],0,hz,par.aPos[0],par.aLevel[0],from,to);this.oscillator(this.osc[1],1,hz,par.bPos[0],par.bLevel[0],from,to);
   if(p.sub){
    const L=bus[p.sub.to*2],R=bus[p.sub.to*2+1],step=hz*p.sub.ratio/RATE*4096,end=Math.max(0,p.sub.level+add[T.subLevel]);let q=this.deep,g=this.fresh?end:this.subLevel;const dg=(end-g)/len;
    if(step<2048)for(let i=from;i<to;i++){const a=q|0,y=(SINE[a]+(SINE[a+1]-SINE[a])*(q-a))*g;L[i]+=y;R[i]+=y;g+=dg;q+=step;if(q>=4096)q-=4096;}
    this.deep=q;this.subLevel=end;
   }
   if(this.hiss){
    const L=bus[p.noise.to*2],R=bus[p.noise.to*2+1],end=unit(p.noise.level+add[T.noiseLevel]),tone=unit(p.noise.tone+add[T.noiseTone]),c=tone>=1?1:1-Math.exp(-2*Math.PI*Math.min(.45*RATE,150*130**tone)/RATE);
    let {za,zb,na,nb}=this,g=this.fresh?end:this.noiseLevel;const dg=(end-g)/len;
    for(let i=from;i<to;i++){za=Math.imul(za,1664525)+1013904223|0;zb=Math.imul(zb,1664525)+1013904223|0;na+=(za*4.656612873077393e-10-na)*c;nb+=(zb*4.656612873077393e-10-nb)*c;L[i]+=na*g;R[i]+=nb*g;g+=dg;}
    this.za=za;this.zb=zb;this.na=na;this.nb=nb;this.noiseLevel=end;
   }
   if(used[2])for(let i=from;i<to;i++){L1[i]+=L3[i];R1[i]+=R3[i];L2[i]+=L3[i];R2[i]+=R3[i];}
   const [f1,f2]=this.filters;
   if(f1.on)this.filter(f1,par.f1Cut[0]*f1.track*2**add[T.f1Cut],unit(par.f1Res[0]+add[T.f1Res]),unit(f1.drive+add[T.f1Drive]),L1,R1,from,to);
   if(!p.beside)for(let i=from;i<to;i++){L2[i]+=L1[i];R2[i]+=R1[i];}
   if(f2.on)this.filter(f2,par.f2Cut[0]*f2.track*2**add[T.f2Cut],unit(par.f2Res[0]+add[T.f2Res]),unit(f2.drive+add[T.f2Drive]),L2,R2,from,to);
   if(p.beside)for(let i=from;i<to;i++){L2[i]+=L1[i];R2[i]+=R1[i];}
   if(used[3])for(let i=from;i<to;i++){L2[i]+=L4[i];R2[i]+=R4[i];}
   const end=this.source[8]*Math.max(0,par.vol[0]+add[T.vol])*MASTER;let a=this.amp;const da=(end-a)/len;
   for(let i=from;i<to;i++){a+=da;X[i]=L2[i]*a;Y[i]=R2[i]*a;}
   this.amp=end;this.fresh=false;this.age+=len;from=to;
  }
  if(this.gone>=0&&this.age-this.gone>=p.env[0].r*RATE)this.done=true;
  return true;
 }
}
registerProcessor('clankerstudio-wavetable',WaveTable);
registerProcessor('clankerstudio-wave',WaveNote);
