// A cloud: many short pieces of one sound at once. Each piece draws its place, its side and its way from the seed of its note, so a
// song plays the same again and again. The sounds come once for each page or export, and a note names the one it plays.
const clouds=new Map(),GRAINS=28,WINDOW=512,DRAWS=5,TELL=1024;
// How a piece begins and ends: soft as a hill, hard with short edges, plucked with a sharp start.
const edges={Soft:x=>.5-.5*Math.cos(2*Math.PI*x),Hard:x=>Math.min(1,x*12,(1-x)*12),Plucked:x=>Math.min(1,x*40)*(1-x)**2};
for(const [name,f] of Object.entries(edges))edges[name]=Float32Array.from({length:WINDOW+2},(_,i)=>i>=WINDOW?0:f(i/WINDOW));
class GrainSound extends AudioWorkletProcessor{
 constructor({processorOptions:{id,drop,...sound}}){super();if(drop)clouds.delete(drop);clouds.set(id,sound);}
 process(){return false;}
}
class GrainNote extends AudioWorkletProcessor{
 static get parameterDescriptors(){
  const k=(name,defaultValue)=>({name,defaultValue,automationRate:'k-rate'});
  return [k('frequency',440),k('detune',0),k('spot',.3),k('travel',0),k('scatter',.1),k('size',.1),k('density',40),k('tune',0),k('tone',18000),k('freeze',0)];
 }
 constructor({processorOptions:p}){
  super();this.p=p;this.sound=clouds.get(p.sound);this.seed=p.seed>>>0;this.on=false;this.wait=0;this.moved=0;this.count=0;this.news=[];this.since=0;this.head=0;
  const n=GRAINS;this.at=new Float64Array(n);this.step=new Float64Array(n);this.turn=new Float64Array(n);this.by=new Float64Array(n);this.gl=new Float32Array(n);this.gr=new Float32Array(n);
  this.edge=edges[p.edge]??edges.Soft;this.low=new Float64Array(4);
 }
 draw(){let t=this.seed=(this.seed+0x6d2b79f5)>>>0;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;}
 // One more piece, `at` samples into this block. It always draws the same number of times, so that a knob never shifts the rest.
 begin(par,at,ratio){
  const {p,sound}=this,{length}=sound.data[0],[where,side,up,back,when]=Array.from({length:DRAWS},()=>this.draw());
  const apart=sampleRate/Math.max(.5,Math.min(par.density[0],(GRAINS-4)/par.size[0]));this.wait+=apart*(.5+when);
  if(this.count>=GRAINS)return;
  const high=up<p.sparkle,step=ratio*(high?2:1),turned=back<p.back,span=Math.min(length-4,par.size[0]*sampleRate*step),pieces=span/step;
  // Around the place of the cloud, and folded back at both ends of the sound.
  let from=this.head+(where-.5)*2*par.scatter[0]**2*length;const room=Math.max(1,length-span-4);from=Math.abs(from%(2*room));if(from>room)from=2*room-from;
  const i=this.count++,pan=(side-.5)*p.width,turn=(pan+.5)*Math.PI/2;
  this.at[i]=1+from+(turned?span:0);this.step[i]=turned?-step:step;this.by[i]=WINDOW/pieces;this.turn[i]=-at*this.by[i];this.gl[i]=Math.cos(turn)*Math.SQRT2;this.gr[i]=Math.sin(turn)*Math.SQRT2;
  if(p.watch)this.news.push(from/length,span/length,pan,high?1:0,pieces/sampleRate);
 }
 process([own],[out],par){
  const key=own?.[0],n=out[0].length,{p,sound}=this;let i=0;
  if(!sound)return false;
  if(!this.on){if(!key)return currentTime<p.start+1;while(i<n&&!(key[i]>0))i++;if(i===n)return true;this.on=true;this.moved=0;}
  else if(!key)return false;
  const [L,R]=out,{length}=sound.data[0],rate=sound.rate/sampleRate,ratio=Math.min(8,Math.max(1/64,rate*par.frequency[0]/p.hz*2**((par.detune[0]/100+par.tune[0])/12)));
  const travel=par.freeze[0]>.5?0:par.travel[0]*rate,bend=this.ratio?ratio/this.ratio:1;this.ratio=ratio;if(bend!==1)for(let g=0;g<this.count;g++)this.step[g]*=bend;
  const place=at=>{const x=par.spot[0]*length+at;return x-Math.floor(x/length)*length;};
  // Where the cloud stands for each piece that begins in this block.
  for(let at=i;;){const rest=n-at;if(this.wait>=rest){this.wait-=rest;break;}at+=Math.max(0,this.wait);this.wait=0;this.head=place(this.moved+travel*(at-i));this.begin(par,Math.floor(at),ratio);}
  this.moved+=travel*(n-i);this.head=place(this.moved);
  const a=sound.data[0],b=sound.data[1]??a,{edge}=this;
  for(let g=0;g<this.count;g++){
   let x=this.at[g],w=this.turn[g];const s=this.step[g],by=this.by[g],gl=this.gl[g],gr=this.gr[g],end=Math.min(n,w<0?n:Math.ceil((WINDOW-w)/by));let k=w<0?Math.round(-w/by):0;if(w<0)w=0;
   for(;k<end;k++,x+=s,w+=by){
    const j=Math.floor(x);if(j<1||j>length-3)continue;const f=x-j,v=w|0,e=edge[v]+(edge[v+1]-edge[v])*(w-v);
    const q0=a[j-1],q1=a[j],q2=a[j+1],q3=a[j+2],c1=.5*(q2-q0),c2=q0-2.5*q1+2*q2-.5*q3,c3=.5*(q3-q0)+1.5*(q1-q2);L[k]+=e*gl*(((c3*f+c2)*f+c1)*f+q1);
    if(a===b){R[k]+=e*gr*(((c3*f+c2)*f+c1)*f+q1);continue;}
    const r0=b[j-1],r1=b[j],r2=b[j+1],r3=b[j+2],d1=.5*(r2-r0),d2=r0-2.5*r1+2*r2-.5*r3,d3=.5*(r3-r0)+1.5*(r1-r2);R[k]+=e*gr*(((d3*f+d2)*f+d1)*f+r1);
   }
   this.at[g]=x;this.turn[g]=w;
  }
  for(let g=0;g<this.count;)if(this.turn[g]>=WINDOW-1e-6){const z=--this.count;for(const list of [this.at,this.step,this.turn,this.by,this.gl,this.gr])list[g]=list[z];}else g++;
  // Many pieces at once are louder than one: by the square of their number when they agree, and when they don't by the number.
  const size=par.size[0],many=.5*Math.min(GRAINS-4,par.density[0]*size),off=(Math.abs(ratio/rate-par.travel[0]*(par.freeze[0]>.5?0:1))*size+par.scatter[0]**2*length/sound.rate+p.sparkle+p.back)*1000,same=1/(1+off*off),sum=many*(1-same)+many*many*same;
  const gain=sound.gain*(1+sum*sum)**-.25,from=this.gain??gain;this.gain=gain;
  const cut=Math.min(.49*sampleRate,par.tone[0]),open=cut>=17900,t=Math.tan(Math.PI*cut/sampleRate),a1=1/(1+t*(t+1.3)),low=this.low;
  for(let c=0;c<2;c++){const o=out[c];let s1=low[2*c],s2=low[2*c+1];
   for(let k=0;k<n;k++){let y=o[k]*(from+(gain-from)*k/n);const v3=y-s2,v1=a1*s1+a1*t*v3,v2=s2+t*v1;s1=2*v1-s1;s2=2*v2-s2;if(!open)y=v2;o[k]=y;}
   low[2*c]=Math.abs(s1)<1e-15?0:s1;low[2*c+1]=Math.abs(s2)<1e-15?0:s2;}
  // For the picture only. An export never asks for it.
  if(p.watch&&(this.since+=n)>=TELL){this.port.postMessage({head:this.head/length,grains:Float32Array.from(this.news)});this.news=[];this.since=0;}
  return true;
 }
}
registerProcessor('clankerstudio-grainsound',GrainSound);
registerProcessor('clankerstudio-grain',GrainNote);
