// The voice says how loud each band is, and the synth gives the sound. Both go through the same bank of filters. The synth is
// another insert, or the one in here, which plays the chords that came with the place of the song.
const MOST=40,PART=16,LOW_END=95,HIGH_END=10500,NOISE_FROM=2900;
// Bands lie closer together where words are told apart: evenly on the scale of the ear.
const ear=hz=>21.4*Math.log10(1+.00437*hz),hzOfEar=e=>(10**(e/21.4)-1)/.00437;
// One oscillator with a corner that is rounded by a sample on each side, so that it does not fold back.
const corner=(p,d)=>{if(p<d){const x=p/d;return x+x-x*x-1;}if(p>1-d){const x=(p-1)/d;return x*x+x+x+1;}return 0;};
class Vocoder extends StereoProcessor{
 constructor(){
  super();const n=this.size=Math.ceil(KEY_DELAY*sampleRate)+PART+1,row=()=>new Float64Array(MOST);
  this.main=[new Float32Array(n),new Float32Array(n)];this.key=new Float32Array(n);this.t=0;this.frame=0;
  this.count=0;this.shift=null;this.hear=Array.from({length:7},row);this.sing=Array.from({length:7},row);
  this.voice=row();this.tone=row();this.gain=row();this.hz=row();this.left=row();this.right=row();this.shown=new Float32Array(MOST);
  this.v=new Float64Array(PART);this.c=new Float64Array(PART);this.hiss=new Float64Array(PART);this.high=new Float64Array(4);this.hb=new Float64Array(5);coefficients(this.hb,HIGH_PASS,NOISE_FROM,0,Math.SQRT1_2,false);
  this.voices=Array.from({length:VOICES},()=>({note:null,level:0,phases:[0,0,0]}));this.held=null;this.begin();
 }
 // After a rest the synth begins as it did the first time, so a word sounds the same whenever it is spoken.
 begin(){
  this.random=77777;this.strong=this.sharp=this.open=this.rush=0;for(const x of [this.high,this.gain,this.voice,this.tone])x.fill(0);
  this.voices.forEach((v,i)=>{v.note=null;v.level=0;v.phases=[.13*i%1,(.37+.29*i)%1,(.71+.17*i)%1];});
 }
 // Two sections for each band, as steep on both sides.
 filters(bank,shift){
  const from=ear(LOW_END),wide=(ear(Math.min(HIGH_END,sampleRate*.45))-from)/this.count;
  for(let b=0;b<this.count;b++){
   const low=hzOfEar(from+b*wide)*shift,high=hzOfEar(from+(b+1)*wide)*shift,middle=Math.sqrt(low*high),w=tau*Math.min(middle,sampleRate*.46)/sampleRate,q=middle/(high-low)*.6436,a=Math.sin(w)/(2*q),a0=1+a;
   bank[0][b]=a/a0;bank[1][b]=-2*Math.cos(w)/a0;bank[2][b]=(1-a)/a0;if(bank===this.hear)this.hz[b]=middle;
  }
 }
 // What the synth in here plays at this frame.
 notes(f,p){
  const note=p.note[0],place=placeAt(f),chords=place?.chords;
  if(p.notes[0]===2)return [note];
  if(chords&&!chords.length)this.held=null;
  if(chords?.length){
   let step=(f-place.anchor)/place.step;if(place.length)step-=Math.floor(step/place.length+1e-9)*place.length;step+=place.origin;
   let k=0;while(k+1<chords.length&&chords[k+1].at<=step+1e-9)k++;this.held=chords[k].keys;
  }
  if(!this.held)return [note];
  const near=this.held.map(k=>k+12*Math.round((note-k)/12)).sort((a,b)=>a-b),root=this.held[0]+12*Math.round((note-12-this.held[0])/12);return p.notes[0]===1?[root]:[root,...near.filter(n=>n!==root)].slice(0,VOICES);
 }
 synth(f,m,out,p){
  const notes=this.notes(f,p),kind=p.sound[0],thick=p.thick[0],soft=1-Math.exp(-m/(.006*sampleRate)),slide=p.glide[0]>0?1-Math.exp(-m*1000/(p.glide[0]*sampleRate)):1;out.fill(0);
  if(kind===2){for(let i=0;i<m;i++)out[i]=this.noise()*.5;return;}
  const apart=2**(thick*22/1200),count=thick>0?3:1,loud=.28/Math.sqrt(count);
  this.voices.forEach((v,k)=>{
   const on=k<notes.length;if(on){v.note=v.note===null||v.level<1e-4?notes[k]:v.note+(notes[k]-v.note)*slide;}
   const from=v.level,to=v.level=v.level+((on?1/Math.sqrt(notes.length):0)-v.level)*soft;if(v.note===null||(from<1e-5&&to<1e-5))return;
   const base=440*2**((v.note-69)/12)/sampleRate;
   for(let o=0;o<count;o++){
    const d=Math.min(.45,base*(o===1?apart:o===2?1/apart:1));let ph=v.phases[o];
    for(let i=0;i<m;i++){
     ph+=d;if(ph>=1)ph-=1;let s=2*ph-1-corner(ph,d);
     if(kind===1){let q=ph+.72;if(q>=1)q-=1;s-=2*q-1-corner(q,d);}
     out[i]+=s*loud*(from+(to-from)*(i+1)/m);
    }
    v.phases[o]=ph;
   }
  });
 }
 noise(){this.random=Math.imul(this.random,1664525)+1013904223>>>0;return this.random/2147483648-1;}
 process(inputs,outputs,p){
  if(this.closed)return false;
  const [out,dry]=outputs,n=out[0].length,{size,v,c,hiss}=this,keyed=p.sidechain[0]>0,wait=p.mainDelay[0],keyWait=p.keyDelay[0];
  // Like in Stutter: the blocks count themselves, and the counter of the browser can only be ahead of them.
  const now=Math.max(this.frame,typeof currentFrame==='number'?currentFrame:0);this.frame=now+n;
  const bands=Math.round(p.bands[0]);if(bands!==this.count){this.count=bands;this.shift=null;for(const bank of [this.hear,this.sing])for(let k=3;k<7;k++)bank[k].fill(0);this.voice.fill(0);this.tone.fill(0);this.gain.fill(0);this.shown.fill(0);this.filters(this.hear,1);}
  // The parts begin at the same samples of the song wherever its blocks fall, so a word begins alike live and in an export.
  const place=placeAt(now),grid=place?((now-Math.round(place.anchor))%PART+PART)%PART:0;
  for(let s=0,m;s<n;s+=m){
   m=Math.min(PART-(grid+s)%PART,n-s);
   const rate=sampleRate/1000,rise=1-Math.exp(-1/(at(p.attack,s)*rate)),fall=1-Math.exp(-1/(at(p.release,s)*rate)),clear=at(p.clarity,s),share=at(p.hiss,s),wide=at(p.width,s),loud=amp(at(p.level,s)),formant=at(p.formant,s);
   if(this.shift===null||Math.abs(formant-this.shift)>1e-4){this.shift=this.shift===null?formant:this.shift+(formant-this.shift)*.08;if(Math.abs(formant-this.shift)<=1e-3)this.shift=formant;this.filters(this.sing,2**(this.shift/12));}
   for(let i=0;i<m;i++){
    const w=this.t,f=s+i,l=inputs[0][0]?.[f]??0,r=inputs[0][1]?.[f]??0;this.t=w+1===size?0:w+1;
    this.main[0][w]=l;this.main[1][w]=r;this.key[w]=keyed?((inputs[1][0]?.[f]??0)+(inputs[1][1]?.[f]??0))*.5:0;
    const a=(w+size-wait)%size,L=this.main[0][a],R=this.main[1][a];dry[0][f]=L;dry[1][f]=R;v[i]=(L+R)*.5;c[i]=this.key[(w+size-keyWait)%size];
   }
   // An "s" or a "t" has most of its strength far up. That share of the voice itself is heard, so that words stay clear.
   let all=0,high=0;const h=this.high,hb=this.hb;
   for(let i=0;i<m;i++){const x=v[i],y=hb[0]*x+h[0];h[0]=hb[1]*x-hb[3]*y+h[1];h[1]=hb[2]*x-hb[4]*y;hiss[i]=y;all+=x*x;high+=y*y;}
   const quick=1-Math.exp(-m/(.004*sampleRate));this.strong+=(all/m-this.strong)*quick;this.sharp+=(high/m-this.sharp)*quick;
   const part=Math.min(1,Math.max(0,(this.sharp/(this.strong+1e-12)-.25)/.35)),rush=part*part*(3-2*part);
   // The room between the words stays quiet. A bank of tones would hum in it.
   const floor=amp(p.gate[0]),goal=this.strong>=floor*floor?1:this.strong/(floor*floor),was=this.open;this.open+=(goal-this.open)*(goal>this.open?quick:quick*.12);const open=this.open,before=this.rush;this.rush=rush;
   const {hear,sing,voice,tone,gain}=this;
   // Without a voice and once all has faded, the bands rest.
   if(this.strong<1e-12&&open<1e-5){
    if(!this.resting){this.resting=true;this.begin();for(let k=3;k<7;k++){hear[k].fill(0);sing[k].fill(0);}}
    for(let i=0;i<m;i++)out[0][s+i]=out[1][s+i]=0;continue;
   }
   this.resting=false;if(!keyed)this.synth(now+s,m,c,p);
   const up=1-Math.exp(-1/(.004*sampleRate)),down=1-Math.exp(-1/(.03*sampleRate)),even=amp(8*clear-4),count=this.count;
   let sum=0;for(let b=0;b<count;b++)sum+=tone[b];const level=Math.max(sum/count,QUIETEST);
   for(let i=0;i<m;i++){const e=(i+1)/m,x=hiss[i]*share*(before+(rush-before)*e)*(was+(open-was)*e)*loud;out[0][s+i]=x;out[1][s+i]=x;}
   for(let b=0;b<count;b++){
    let env=voice[b],own=tone[b],z0=hear[3][b],z1=hear[4][b],z2=hear[5][b],z3=hear[6][b],y0=sing[3][b],y1=sing[4][b],y2=sing[5][b],y3=sing[6][b];
    const b0=hear[0][b],a1=hear[1][b],a2=hear[2][b],B0=sing[0][b],A1=sing[1][b],A2=sing[2][b],top=this.hz[b]>NOISE_FROM?1-share*rush:1;
    // How strong the synth is here counts less, the clearer the words shall be.
    const from=gain[b],to=gain[b]=env*open*top*loud*even/(level**(1-clear)*Math.max(own,level*.1)**clear),side=wide*(b&1?.8:-.8),gl=Math.sqrt(1-side),gr=Math.sqrt(1+side),by=(to-from)/m;let g=from;
    for(let i=0;i<m;i++){
     const x=v[i],y=b0*x+z0;z0=z1-a1*y;z1=-b0*x-a2*y;const q=b0*y+z2;z2=z3-a1*q;z3=-b0*y-a2*q;const u=q<0?-q:q;env+=(u-env)*(u>env?rise:fall);
     const X=c[i],Y=B0*X+y0;y0=y1-A1*Y;y1=-B0*X-A2*Y;const Q=B0*Y+y2;y2=y3-A1*Q;y3=-B0*Y-A2*Q;const M=Q<0?-Q:Q;own+=(M-own)*(M>own?up:down);
     g+=by;out[0][s+i]+=Q*g*gl;out[1][s+i]+=Q*g*gr;
    }
    voice[b]=env;tone[b]=own;hear[3][b]=z0;hear[4][b]=z1;hear[5][b]=z2;hear[6][b]=z3;sing[3][b]=y0;sing[4][b]=y1;sing[5][b]=y2;sing[6][b]=y3;
    const seen=env*open;if(seen>this.shown[b])this.shown[b]=seen;
   }
  }
  if(this.report){this.port.postMessage({bands:this.shown.slice(0,this.count),hiss:this.rush*Math.sqrt(this.sharp),held:keyed||p.notes[0]===2?null:this.held});this.shown.fill(0);this.report=false;}
  return true;
 }
}
const VOICES=4,QUIETEST=.004;
host('clankerstudio-vocoder',Vocoder);
