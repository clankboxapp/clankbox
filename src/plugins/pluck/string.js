// What a finger does to a string: worked out before the note begins, so the audio thread only has to let it ring. The body of the
// instrument is part of it. A string and its body are both linear, so the body may answer the finger instead of the string.
const LONGEST=.14,tau=2*Math.PI,mix=(a,b,t)=>a+(b-a)*t;
// A wooden box at Size 50%: where it answers, how strongly, and for how long in seconds.
const BOX=[[98,1,.11],[196,.85,.075],[285,.45,.05],[405,.5,.045],[640,.32,.03],[1150,.22,.016],[2300,.16,.008]];
// The same key sounds the same every time, live and in an export, so its noise comes from its number.
const grains=seed=>()=>{seed=Math.imul(seed^seed>>>15,seed|1);seed^=seed+Math.imul(seed^seed>>>7,seed|61);return ((seed^seed>>>14)>>>0)/2147483648-1;};
export function pluck({hz,rate,place,hard,velocity=.8,body,size,key=60}){
 const period=rate/hz,force=Math.min(1,Math.max(0,hard*(.55+.55*velocity))),n=Math.ceil(LONGEST*rate),x=new Float32Array(n);
 // A soft finger stays on the string for longer. It cannot stay longer than the wave needs.
 const wide=Math.max(2,Math.min(period*.45,rate*mix(.0024,.00012,force**.6))),random=grains(Math.round(key*64)+977),rough=.05+.22*force;
 for(let i=0;i<wide;i++)x[i]=1-Math.cos(tau*(i+.5)/wide);
 for(let i=0,end=Math.min(n,rate*mix(.012,.004,force)|0);i<end;i++)x[i]+=random()*rough*(1-i/end);
 // The higher a tone of a plucked string, the softer it is. A hard pick reaches further up.
 const low=1-Math.exp(-tau*Math.min(rate*.45,hz*mix(.8,7,force**1.5))/rate);let s=0,z=0;
 for(let i=0;i<n;i++){s+=(x[i]-s)*low;x[i]=s;}
 // The wave runs both ways from the finger, and what comes back from the near end takes away every tone that has a rest there.
 const back=Math.max(1,place*period),whole=Math.floor(back),part=back-whole,e=new Float32Array(n);
 for(let i=0;i<n;i++)e[i]=x[i]-((i>=whole?x[i-whole]:0)*(1-part)+(i>whole?x[i-whole-1]:0)*part);
 const out=Float32Array.from(e,v=>v*(1-.55*body));
 if(body>0)for(const [at,strong,long] of BOX){
  const f=at*2**((.5-size)*2.4);if(f>rate*.4)continue;
  const r=Math.exp(-6.9/(long*(1+(size-.5)*.8)*rate)),a=2*r*Math.cos(tau*f/rate),b=-r*r,g=body*strong*(1-r)*1.6;let y1=0,y2=0;
  for(let i=0;i<n;i++){const y=e[i]*g+a*y1+b*y2;y2=y1;y1=y;out[i]+=y;}
 }
 // Nothing that stands still may get into the string, and the end is soft.
 let mean=0;for(const v of out)mean+=v;mean/=n;const fade=Math.round(rate*.02);for(let i=0;i<n;i++)out[i]=(out[i]-mean)*Math.min(1,(n-i)/fade);
 // As loud on every key: what matters is what is in the string after it went round once.
 const turn=new Float64Array(Math.max(2,Math.round(period)));for(let i=0;i<n;i++)turn[Math.floor(i%period)%turn.length]+=out[i];
 let all=0;for(const v of turn)all+=v*v;let most=0;for(const v of out)most=Math.max(most,Math.abs(v));const loud=Math.min(.2/Math.sqrt(all/turn.length+1e-12),.8/(most+1e-9));for(let i=0;i<n;i++)out[i]*=loud;
 return out;
}
// Which way the hand goes. In turns it goes down on every beat and up between them, as a hand does that keeps the time.
export const goesDown=(way,step)=>way==='Down'||way==='In turns'&&(step===null||Math.floor(step/2+.02)%2===0);
// How long each of the notes that begin together waits, in seconds. `notes` are keys.
export function strumWaits(notes,strum,down){
 const order=notes.map((key,i)=>[key,i]).sort((a,b)=>(a[0]-b[0]||a[1]-b[1])*(down?1:-1)),waits=[];
 // The hand is a little quicker at the end. All strings together never take longer than eight steps of it.
 order.forEach(([,i],k)=>waits[i]=strum*Math.min(8,k*(1-.03*k)));return waits;
}
