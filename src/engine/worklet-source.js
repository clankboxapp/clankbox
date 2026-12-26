import * as limits from '../core/limits.js';
import {plugins,workletSpecs} from '../core/registry.js';

// WaveShaper cannot hold samples across blocks. The other processor slews
// wet/dry changes in the rendering thread even when a UI event arrives late.
// Signed, interleaved little-endian PCM. Shared with the offline chunk writer.
function writePCM(data,at,channels,start,end,bits){
 const scale=2**(bits-1);
 for(let i=start;i<end;i++)for(let ch=0;ch<2;ch++){
  const v=Math.max(-1,Math.min(1,channels[ch][i])),n=Math.round(v*(v<0?scale:scale-1));
  data[at++]=n;data[at++]=n>>8;
  if(bits===24)data[at++]=n>>16;
 }
 return at;
}
// A browser ends a processor for good when process() returns false while nothing
// is connected to it. That is so in a pause, and also when the audio thread is
// faster than the page that connects a new node. So an effect returns true until
// it is told to close.
const crusherModule=`
class ClankerStudioCrusher extends AudioWorkletProcessor{
 static get parameterDescriptors(){
  return [
   {name:'bits',defaultValue:7,minValue:2,maxValue:${limits.CRUSHER_BITS},automationRate:'a-rate'},
   {name:'hold',defaultValue:6,minValue:1,maxValue:${limits.CRUSHER_HOLD},automationRate:'a-rate'}
  ];
 }
 constructor(){
  super();this.left=0;this.value=new Float32Array(2);this.closed=false;
  this.port.onmessage=({data})=>{if(data==='close')this.closed=true;};
 }
 process(inputs,outputs,p){
  if(this.closed)return false;
  const input=inputs[0],out=outputs[0];
  for(let i=0;i<out[0].length;i++){
   if(this.left<=0){
    const step=2**(Math.round(p.bits[i]??p.bits[0])-1),period=Math.round(p.hold[i]??p.hold[0]);
    for(let c=0;c<out.length;c++){
     const data=input[c]||input[0];this.value[c]=data?Math.round(data[i]*step)/step:0;
    }
    this.left=period;
   }
   for(let c=0;c<out.length;c++)out[c][i]=this.value[c];
   this.left--;
  }
  return true;
 }
}
class ClankerStudioBlend extends AudioWorkletProcessor{
 static get parameterDescriptors(){
  return [{name:'mix',defaultValue:1,minValue:0,maxValue:1,automationRate:'a-rate'}];
 }
 constructor(){
  super();this.current=null;this.step=1/(.014*sampleRate);this.closed=false;
  this.port.onmessage=({data})=>{if(data==='close')this.closed=true;};
 }
 process(inputs,outputs,params){
  if(this.closed)return false;
  const a=inputs[0],b=inputs[1],out=outputs[0];
  let mix=this.current??params.mix[0];
  for(let i=0;i<out[0].length;i++){
   const target=params.mix[i]??params.mix[0];
   mix+=Math.min(this.step,Math.max(-this.step,target-mix));
   for(let c=0;c<out.length;c++){
    const dry=a[c]||a[0],wet=b[c]||b[0];
    out[c][i]=(dry?dry[i]:0)*(1-mix)+(wet?wet[i]:0)*mix;
   }
  }
  this.current=mix;return true;
 }
}
// Engines without offline suspend render continuously. Pack stereo blocks
// on the render thread and transfer them to the WAV writer as they finish.
${writePCM.toString()}
class ClankerStudioPCM extends AudioWorkletProcessor{
 constructor({processorOptions}){
  super();
  this.bits=processorOptions.bits;this.remaining=processorOptions.frames;
  this.block=null;this.at=0;
 }
 process(inputs,outputs){
  const out=outputs[0],input=inputs[0];
  for(let ch=0;ch<2;ch++)if(input[ch])out[ch].set(input[ch]);
  let start=0;
  const align=this.bits/4;
  while(this.remaining>0&&start<out[0].length){
   if(!this.block)this.block=new Uint8Array(Math.min(this.remaining,${limits.PCM_FRAMES})*align);
   const n=Math.min(out[0].length-start,(this.block.length-this.at)/align);
   this.at=writePCM(this.block,this.at,out,start,start+n,this.bits);
   this.remaining-=n;start+=n;
   if(this.at===this.block.length){
    this.port.postMessage(this.block,[this.block.buffer]);this.block=null;this.at=0;
   }
  }
  return this.remaining>0;
 }
}
registerProcessor('clankerstudio-pcm',ClankerStudioPCM);
registerProcessor('clankerstudio-crusher',ClankerStudioCrusher);
registerProcessor('clankerstudio-blend',ClankerStudioBlend);
`;
// Each folder's code sits in a block of its own with the constants its
// descriptor names, so two plugins cannot clash.
const pluginCode=([id,source])=>'{\n'+Object.entries(plugins.get(id).constants??{}).map(([name,value])=>'const '+name+'='+JSON.stringify(value)+';\n').join('')+source+'}\n';
// In the audio thread sampleRate is a question to the browser, and slow: asked for every sample, it was three quarters
// of what the Reverb cost. So all of the code finds a number of its own under that name.
function workletCode(processorSource,pluginAudio){
 return 'const sampleRate=globalThis.sampleRate;\n'+crusherModule+'\nconst SPECS='+JSON.stringify(workletSpecs())+',KEY_DELAY='+limits.KEY_DELAY+',FINISHER_LOOKAHEAD='+limits.FINISHER_LOOKAHEAD+';\n'+processorSource+pluginAudio.map(pluginCode).join('');
}
export {writePCM,workletCode};
