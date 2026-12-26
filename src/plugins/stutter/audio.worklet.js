// Writes down what comes in and plays it back from an earlier place. Both lines are looked up for every sample, so a jump falls
// on the sample it belongs to, live and in an export. Where nothing is changed, the sound passes bit by bit.
const HAIR=1e-9;
const bent=(t,b)=>b>=0?1-Math.pow(1-t,1+4*b):Math.pow(t,1-4*b);
class Line{
 constructor(back){this.back=back;this.i=0;this.x=2;}
 // The height at x. `turned` says that another part began.
 at(parts,x,len){
  this.turned=false;if(parts!==this.parts||x<this.x){this.parts=parts;this.i=0;this.turned=true;}
  this.x=x;while(this.i<parts.length-5&&x+HAIR>=parts[this.i+1]){this.i+=5;this.turned=true;}
  const i=this.i,x0=parts[i],w=parts[i+1]-x0,a=parts[i+2],b=parts[i+3];
  if(this.turned){this.frames=w*len;this.slope=(b-a)/w;}
  // The same distance all the way is a whole number of samples, so a repeat is an exact copy.
  if(a===b)return this.back?Math.round(a*len):a;
  const y=a+(b-a)*bent(Math.min(1,Math.max(0,(x-x0)/w)),parts[i+4]);return this.back?Math.max(0,y*len):y;
 }
}
class Stutter extends StereoProcessor{
 constructor({patterns}={}){
  super();this.time=new Line(true);this.volume=new Line(false);this.frame=0;this.t=0;this.size=0;
  // How far back is heard now and before the last jump, and how fast both change.
  this.back=this.step=this.old=this.oldStep=0;this.fade=1;this.fadeBy=0;this.level=1;this.moving=1;this.x=0;this.shown=0;this.on=false;
  this.follow=1-Math.exp(-1/(.002*sampleRate));this.patterns=patterns;const place=placeAt(Infinity);this.room(place?place.step*limitOf(place,3):2*sampleRate);
 }
 take({patterns}){if(patterns)this.patterns=patterns;}
 room(frames){
  if(this.size>=frames+16)return;
  let size=this.size||65536;while(size<frames+16)size*=2;const old=this.ring,ring=this.ring=[new Float32Array(size),new Float32Array(size)];
  if(old)for(let c=0;c<2;c++)for(let i=0;i<this.size;i++)ring[c][(this.t-1-i)&(size-1)]=old[c][(this.t-1-i)&(this.size-1)];
  this.size=size;
 }
 // Between two samples it is a curve through four of them. None of them can be one that is still to come.
 read(data,back){
  const mask=this.size-1,whole=Math.floor(back),part=back-whole,at=this.t-whole;if(!part)return data[at&mask];
  const b=data[at&mask],c=data[(at-1)&mask],a=whole?data[(at+1)&mask]:b,d=data[(at-2)&mask];
  return b+part*(.5*(c-a)+part*(a-2.5*b+2*c-.5*d+part*(.5*(d-a)+1.5*(b-c))));
 }
 process(inputs,outputs,p){
  if(this.closed)return false;
  // Chrome's frame counter now and then stands still for a few blocks and catches up later, while the sound goes on. So the
  // blocks count themselves, and the counter can only be ahead of them: when the audio had left this one out for a while.
  const input=inputs[0],[A,B]=outputs[0],now=Math.max(this.frame,typeof currentFrame==='number'?currentFrame:0),n=A.length;this.frame=now+n;
  let place=placeAt(now),len=0,win=1,ra,rb,mask;const soon=nextPlace(now,now+n);
  const measure=()=>{if(place){win=limitOf(place,p.length[0]);len=win*place.step;this.room(len);}[ra,rb]=this.ring;mask=this.size-1;};measure();
  for(let i=0;i<n;i++){
   const f=now+i;if(f>=soon){const next=placeAt(f);if(next!==place){place=next;measure();}}
   ra[this.t&mask]=input[0]?.[i]??0;rb[this.t&mask]=input[1]?.[i]??0;
   let back=0,loud=1,turned=false,frames=Infinity,slope=0;const on=!!place&&f+HAIR>=place.from&&f+HAIR<place.until;
   if(on){
    let steps=(f-place.anchor)/place.step;if(place.length)steps-=Math.floor(steps/place.length+HAIR)*place.length;
    const q=(steps+place.origin)/win,x=Math.max(0,q-Math.floor(q+HAIR)),pattern=this.patterns[Math.min(this.patterns.length,Math.max(1,Math.round(at(p.pattern,i))))-1];
    back=this.time.at(pattern.time,x,len);turned=this.time.turned;frames=this.time.frames;slope=this.time.slope;loud=this.volume.at(pattern.level,x,len);this.x=x;
   }
   if(on!==this.on){this.on=on;turned=true;this.time.x=this.volume.x=on?this.time.x:2;}
   if(turned){
    // Where the last part would have gone on to. A jump from there fades from one place to the other.
    const goes=Math.max(0,this.back+this.step);
    if(Math.abs(back-goes)>1e-3){this.old=goes;this.oldStep=this.step;this.fade=0;this.fadeBy=1/Math.max(1,Math.min(at(p.smooth,i)*.001*sampleRate,frames*.5));}
    this.step=slope;
   }else this.step=back-this.back;
   this.back=back;
   // Sound that stands still is only a constant. Like a record, it has to move to be heard.
   const move=Math.min(1,Math.abs(1-this.step)*25);this.moving+=(move-this.moving)*this.follow;if(Math.abs(move-this.moving)<1e-5)this.moving=move;
   const most=1/Math.max(1,at(p.smooth,i)*.001*sampleRate);this.level+=Math.min(most,Math.max(-most,loud-this.level));
   let l=this.read(ra,back),r=this.read(rb,back);
   if(this.fade<1){
    const s=this.fade*this.fade*(3-2*this.fade),o=Math.min(this.size-8,this.old);l=l*s+this.read(ra,o)*(1-s);r=r*s+this.read(rb,o)*(1-s);
    this.fade+=this.fadeBy;this.old=Math.max(0,this.old+this.oldStep);
   }
   const g=this.level*this.moving;A[i]=l*g;B[i]=r*g;this.t++;
  }
  if(this.report){this.port.postMessage({x:this.x,on:this.on,pattern:Math.round(p.pattern[0])});this.report=false;}
  return true;
 }
}
// A window is at most four whole notes long.
const limitOf=(place,length)=>Math.min(64,[4,8,place.bar,2*place.bar][length]);
host('clankerstudio-stutter',Stutter);
