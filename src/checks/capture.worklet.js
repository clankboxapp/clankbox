// Test-only tap, stereo unless told otherwise. It starts at a frame of the audio clock, so comparison
// includes real processor latency without counting device startup silence. A
// start that has already passed is reported and never recorded as silence.
class Capture extends AudioWorkletProcessor{
 constructor({processorOptions}){
  super();this.ready=false;this.from=Infinity;this.i=0;this.channels=processorOptions.channels??2;this.data=new Float32Array(processorOptions.frames*this.channels);
  this.port.onmessage=({data})=>{if(data<currentFrame)this.port.postMessage({late:currentFrame-data});else this.from=data;};
 }
 process(inputs,outputs){
  if(!this.ready){
   this.ready=true;this.port.postMessage({ready:true,frames:outputs[0][0].length});
  }
  for(let i=0;i<outputs[0][0].length;i++){
   if(currentFrame+i<this.from)continue;
   for(let c=0;c<this.channels;c++)this.data[this.i++]=inputs[0][c]?.[i]??0;
   if(this.i===this.data.length){
    this.port.postMessage(this.data,[this.data.buffer]);return false;
   }
  }
  return true;
 }
}
registerProcessor('clankerstudio-test-capture',Capture);
// Counts how many processors of the two synths run in each block. It stands in
// front of their process() only while it is asked to.
class Census extends AudioWorkletProcessor{
 constructor(){
  super();const kinds={tripleOsc:RawOscillators,hexa:HexaVoice},real={},runs={tripleOsc:0,hexa:0};let from=0;
  this.port.onmessage=({data})=>{
   if(data==='start'){from=currentFrame;for(const [id,kind] of Object.entries(kinds)){const run=real[id]=kind.prototype.process;kind.prototype.process=function(...args){runs[id]++;return run.apply(this,args);};}return;}
   for(const [id,kind] of Object.entries(kinds))kind.prototype.process=real[id];
   this.port.postMessage({runs,blocks:(currentFrame-from)/128});
  };
 }
 process(){return true;}
}
registerProcessor('clankerstudio-test-census',Census);
