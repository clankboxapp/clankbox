// The sound of NAME. Save this file while npm run dev is running, and you hear the change.
// Everything marked with → is there to be changed.
class CLASS extends StereoProcessor{
 // Runs once at the start. What the effect has to remember goes here.
 constructor(){super();this.turn=0;}

 // Runs hundreds of times a second, each time with 128 numbers for each side. `input[0]` is the left side and
 // `input[1]` the right one, `out` the same. A number goes from -1 to 1, and there are sampleRate of them in a second.
 process([input],[out],p){
  for(let i=0;i<out[0].length;i++){
   const speed=at(p.speed,i),depth=at(p.depth,i),spread=at(p.spread,i);
   this.turn=(this.turn+speed/sampleRate)%1;
   for(let side=0;side<2;side++){
    const x=input[side]?.[i]??0;
    // Goes from 1 down to 0 and back, once in every turn. `side` starts later, by the Spread knob.
    const wave=.5+.5*Math.cos(tau*(this.turn+side*spread/2));
    // → The effect itself: x is the sound that comes in, and this is what goes out. Try Math.tanh(x*4*wave).
    out[side][i]=x*(1-depth+depth*wave);
   }
  }
  // Goes on until Clankbox closes the effect.
  return !this.closed;
 }
}
host('ID',CLASS);
