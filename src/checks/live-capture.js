import {AudioEngine} from '../engine/audio-engine.js';

// AudioWorkletNode construction does not synchronously run the render thread.
// Arm the tap on its first render quantum, then give the source and the tap one
// future time. The tap compares it with the audio clock itself: a page that
// freezes after its own check would otherwise record the silence behind the sound.
export function captureTime(ctx,frames,midBlock=false){
 const latency=(ctx.baseLatency||0)+(ctx.outputLatency||0);
 const rate=ctx.sampleRate,lead=latency+2*frames/rate+.15;
 // A tiny positive rounding error on conversion back to frames can push
 // oscillator onset past the marker. Move by whole quanta until exact.
 let frame=Math.ceil((ctx.currentTime+lead)*rate/frames)*frames+(midBlock?frames/2:0);
 for(let i=0;i<32;i++,frame+=frames){
  const start=frame/rate;
  if(start*rate===frame)return start;
 }
 throw Error('Cannot align capture to an exact sample frame');
}

export async function armCapture(ctx,output,frames,midBlock=false,channels=2){
 const tap=new AudioWorkletNode(ctx,'clankerstudio-test-capture',{numberOfInputs:1,channelCount:channels,
  channelCountMode:'explicit',channelInterpretation:channels>2?'discrete':'speakers',outputChannelCount:[2],processorOptions:{frames,channels}});
 let timer,attached=false;
 function close(){
  clearTimeout(timer);
  if(attached)output.disconnect(tap);
  tap.disconnect();tap.port.close();
 }
 function receive(label){
  return new Promise((resolve,reject)=>{
   timer=setTimeout(()=>reject(Error('Timed out waiting for '+label+' · context '+ctx.state)),10000+frames/ctx.sampleRate*1000);
   tap.onprocessorerror=()=>reject(Error('Audio capture processor failed during '+label));
   tap.port.onmessage=({data})=>{clearTimeout(timer);resolve(data);};
  });
 }
 try{
  const ready=receive('capture readiness');
  output.connect(tap,0,0);attached=true;tap.connect(ctx.destination);
  const message=await ready;
  if(!message.ready||!(message.frames>0))throw Error('Unexpected capture handshake');
  const start=captureTime(ctx,message.frames,midBlock);
  return {start,close,async record(){
   const data=receive('captured audio');tap.port.postMessage(Math.round(start*ctx.sampleRate));
   const got=await data;if(got.late)throw Object.assign(Error('Missed the live capture by '+got.late+' frames'),{late:true});
   return got;
  }};
 }catch(error){close();throw error;}
}

// Now and then the browser lets a sound and its recording slip by whole blocks, also a plain source with no code of ours in its
// way. By how many blocks, or 0 when anything else is different. From the first difference on, every sample has to fit.
export function slipOf(live,wanted,frames){
 let first=0;while(first<frames&&Math.abs(live[first*2]-wanted[first])<1e-4)first++;
 for(let m=1;m<=8;m++)for(const by of [m*128,-m*128]){
  let i=Math.max(first,by),n=0;for(;i<frames&&i-by<frames&&Math.abs(live[i*2]-wanted[i-by])<1e-4;i++)n++;
  if(n>frames/4&&(i>=frames||i-by>=frames))return by/128;
 }
 return 0;
}
// The largest difference between a live recording and the export. After a slip it is recorded again, three times at most.
// A wrong sound is no slip, and a delay of our own would come back each time.
export async function liveDifference(record,wanted,frames,log){
 for(let left=2;;left--){
  const live=await record();let diff=0;for(let i=0;i<frames;i++)diff=Math.max(diff,Math.abs(live[i*2]-wanted[i]));
  const slip=diff<1e-4?0:slipOf(live,wanted,frames);if(slip)log('The browser slipped, blocks',slip);
  if(!slip||!left)return diff;
 }
}
// Live playback skips the hits it was too late for, when the whole computer
// stops for a moment. This counts how often that happened while something ran.
export async function countStalls(run){
 const real=AudioEngine.prototype.schedule;let stalls=0;
 AudioEngine.prototype.schedule=function(){
  if(this.playing&&this.ctx.state==='running'&&this.next<this.unwarp((this.ctx.currentTime-.008-this.anchor)/this.stepSeconds)-1e-7)stalls++;
  return real.call(this);
 };
 try{return {value:await run(),stalls};}finally{AudioEngine.prototype.schedule=real;}
}
// A clock in a thread of its own. It is late only when the whole computer was, never
// because the page was busy. Gives its longest wait between two ticks, in ms.
export async function computerStall(run){
 const url=URL.createObjectURL(new Blob(['let last=performance.now(),most=0;setInterval(()=>{const now=performance.now();most=Math.max(most,now-last);last=now;},20);onmessage=()=>postMessage(most)'])),worker=new Worker(url);
 try{const value=await run();const wait=await new Promise(ok=>{worker.onmessage=e=>ok(e.data);worker.postMessage(0);});return {value,wait};}
 finally{worker.terminate();URL.revokeObjectURL(url);}
}
// Plays until no hit was skipped, three times at most. `wrong` says what is not
// as it should be, and `missing` whether hits that were skipped explain all of it.
export async function playSteady(run,wrong,missing){
 for(let left=2;;left--){
  const {value,stalls}=await countStalls(run),said=wrong(value);
  if(!said||!stalls||!left||!missing(value))return {value,said:said&&said+' · stalls '+stalls};
 }
}
