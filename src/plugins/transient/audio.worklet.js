// Two followers, one quick and one slow to rise: they differ only where a hit begins. Two with the same rise,
// one that falls slower: they differ only while a hit fades. How far they are apart, in dB, moves the volume. The level itself cancels out.
class Transient extends StereoProcessor{
 constructor(){super();this.quick=this.slow=this.long=0;}
 process([input],[out],p){
  if(this.closed)return false;
  const step=s=>1-Math.exp(-1/(s*sampleRate)),up=step(.0006),late=step(.02),length=at(p.length,0)/1000;
  // The same share each sample, so a fall is a straight line in dB.
  const fall=Math.exp(-1/(length*.5*sampleRate)),far=Math.exp(-1/(length*3*sampleRate)),LEAST=1e-6;
  for(let i=0;i<out[0].length;i++){
   const l=input[0]?.[i]??0,r=input[1]?.[i]??0,x=Math.max(Math.abs(l),Math.abs(r)),attack=at(p.attack,i),body=at(p.body,i);
   this.quick=x>this.quick?this.quick+(x-this.quick)*up:Math.max(x,this.quick*fall);
   // The slow one follows the quick one and not the wave, so a deep tone that stays has no beginnings in it.
   this.slow=Math.min(this.quick,this.slow+(this.quick-this.slow)*late);
   this.long=x>this.long?this.long+(x-this.long)*up:Math.max(x,this.long*far);
   let change=0;
   if(attack)change+=attack*Math.min(12,Math.max(0,20*Math.log10((this.quick+LEAST)/(this.slow+LEAST))));
   // What is hardly there stays where it is, or noise between two hits would come up.
   if(body)change+=body*Math.min(18,Math.max(0,20*Math.log10((this.long+LEAST)/(this.quick+LEAST))))*(body>0?Math.min(1,this.quick*1000):1);
   const g=amp(change+at(p.level,i));out[0][i]=l*g;out[1][i]=r*g;
  }
  if(this.long<1e-20)this.quick=this.slow=this.long=0;
  return true;
 }
}
host('clankerstudio-transient',Transient);
