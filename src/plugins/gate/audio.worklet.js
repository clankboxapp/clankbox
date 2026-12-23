// Opens over the look-ahead, so it is fully open when the sound arrives. A
// short hold keeps low notes from closing it between wave peaks. Both ramps
// are smooth at each end. A closed level of 100% leaves the sound untouched.
class Gate extends StereoProcessor{
 constructor(){
  super();this.ahead=Math.round(LOOKAHEAD*sampleRate);this.wait=this.ahead+Math.round(.02*sampleRate);
  this.ring=[new Float32Array(this.ahead),new Float32Array(this.ahead)];
  this.t=0;this.left=0;this.position=0;this.clear();
 }
 clear(){this.input=this.output=this.reduction=0;this.open=false;}
 process(inputs,outputs,p){
  if(this.closed)return false;
  const input=inputs[0],out=outputs[0],dry=outputs[1],[a,b]=this.ring;
  for(let i=0;i<out[0].length;i++){
   const l=input[0]?.[i]??0,r=input[1]?.[i]??0,left=a[this.t],right=b[this.t];
   a[this.t]=l;b[this.t]=r;if(++this.t===this.ahead)this.t=0;
   const threshold=at(p.threshold,i),release=at(p.release,i),floor=at(p.closed,i);
   if(threshold!==this.threshold){this.threshold=threshold;this.limit=amp(threshold);}
   if(release!==this.release){this.release=release;this.fall=1000/(release*sampleRate);}
   if(Math.max(Math.abs(l),Math.abs(r))>=this.limit)this.left=this.wait;
   else if(this.left)this.left--;
   this.position=this.left?Math.min(1,this.position+1/this.ahead):Math.max(0,this.position-this.fall);
   const x=this.position,g=floor+(1-floor)*x*x*(3-2*x);
   out[0][i]=left*g;out[1][i]=right*g;dry[0][i]=left;dry[1][i]=right;
   if(this.left)this.open=true;
   this.input=Math.max(this.input,Math.abs(left),Math.abs(right));
   this.output=Math.max(this.output,Math.abs(out[0][i]),Math.abs(out[1][i]));
   this.gain=g;
  }
  if(this.report){
   this.port.postMessage({open:this.open,reduction:Math.min(99,-20*Math.log10(Math.max(1e-5,this.gain))),
    input:this.input,output:this.output,frames:this.ahead});
   this.clear();this.report=false;
  }
  return true;
 }
}
host('clankerstudio-gate',Gate);
