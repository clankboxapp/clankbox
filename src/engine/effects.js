import * as limits from '../core/limits.js';
import {clamp,range} from '../core/math.js';
import {Project,dBToGain} from '../core/project.js';
import {disconnectLink} from './mixer.js';
import {tellPlace} from './place.js';
import {processorStopped} from './status.js';
import {effectTypes} from '../plugins.js';

const curves=new Map();
function saturation(drive){
 const index=Math.round(drive*100);
 if(!curves.has(index)){
  const k=index/18;
  // A normalized, odd transfer curve keeps zero input silent.
  curves.set(index,Float32Array.from({length:2049},(_,i)=>{
   const x=i/1024-1;
   return k ? Math.tanh(k*x)/Math.tanh(k) : x;
  }));
 }
 return curves.get(index);
}
function smooth(param,value,time){
 param.cancelScheduledValues(time);
 param.setTargetAtTime(value,time,.006);
}
// Mixer crossfades use explicit endpoints. In particular, Firefox can jump
// when overlapping setTargetAtTime curves are cancelled at a block boundary.
// Preserve the interpolated point of an interrupted ramp without relying on
// cancelAndHoldAtTime or a delayed main-thread AudioParam.value read.
const transitions=new WeakMap();
function rampMix(param,value,now){
 const prev=transitions.get(param);
 if(prev?.to===value)return;
 const start=now+.021,end=start+.014;
 const from=prev?prev.from+(prev.to-prev.from)*clamp((start-prev.start)/(prev.end-prev.start),0,1):param.value;
 param.cancelScheduledValues(start);
 if(prev&&start<prev.end&&start>prev.start)param.linearRampToValueAtTime(from,start);
 else param.setValueAtTime(from,start);
 param.linearRampToValueAtTime(value,end);
 transitions.set(param,{from,to:value,start,end});
}
class Effect{
 constructor(ctx){
  this.input=ctx.createGain();
  this.output=ctx.createGain();
  this.params=new Map();
 }
 dispose(){this.input.disconnect();this.output.disconnect();}
}
// The browser's compressor starts closed and opens in about a quarter second, or
// a full one with a long release. Firefox only runs it while something plays into
// it, so a new one gets that time of silence. Exports leave room for it, see `lead`.
function settle(ctx,comp){
 const source=ctx.createConstantSource();source.offset.value=0;source.connect(comp);
 source.start();source.stop(ctx.currentTime+limits.SETTLE_SECONDS);
}
class MasterLimiter extends Effect{
 constructor(ctx){
  super(ctx);
  this.comp=ctx.createDynamicsCompressor();
  for(const [name,value] of Object.entries({threshold:-5,knee:3,ratio:18,attack:.002,release:.11})){
   this.comp[name].value=value;
   this.params.set(name,this.comp[name]);
  }
  // A bounded final curve catches overshoot during compressor attack.
  this.ceiling=ctx.createWaveShaper();
  this.ceiling.curve=Float32Array.from({length:4097},(_,i)=>{
   const x=i/2048-1, a=Math.abs(x);
   return a<=.8?x:Math.sign(x)*(.8+.18*Math.tanh((a-.8)/.18));
  });
  settle(ctx,this.comp);
  this.input.connect(this.comp).connect(this.ceiling).connect(this.output);
 }
 dispose(){this.comp.disconnect();this.ceiling.disconnect();super.dispose();}
}
function stereoInput(ctx){
 const input=ctx.createGain();input.channelCount=2;input.channelCountMode='explicit';return input;
}
// A symmetric L/R matrix leaves mid unchanged and scales the side signal.
class StereoMatrix{
 constructor(ctx){
  this.input=stereoInput(ctx);this.split=ctx.createChannelSplitter(2);this.output=ctx.createChannelMerger(2);
  this.input.connect(this.split);
  this.gains=range(4).map(i=>{
   const gain=ctx.createGain();this.split.connect(gain,i>>1);gain.connect(this.output,0,i%2);return gain;
  });
 }
 set(width,invert,update){
  this.gains.forEach((node,i)=>update(node.gain,(invert?-1:1)*(1+(i===0||i===3?width:-width))*.5));
 }
 dispose(){for(const node of [this.input,this.split,...this.gains,this.output])node.disconnect();}
}
function impulse(ctx,seconds,decay){
 const length=Math.max(1,Math.round(ctx.sampleRate*seconds));
 const buffer=ctx.createBuffer(2,length,ctx.sampleRate);
 // Seeded, decorrelated stereo reflections with a polynomial decay. Rebuilding
 // the same patch yields the same impulse after undo or a future offline render.
 let seed=721983;
 for(let ch=0;ch<2;ch++){
  const data=buffer.getChannelData(ch);
  for(let i=0;i<length;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   data[i]=(seed/2147483648-1)*(1-i/length)**decay;
  }
 }
 return buffer;
}
function buildEq({ctx,gain,filter,set,input,wet}){
 const lo=filter('lowshelf'),mid=filter('peaking'),hi=filter('highshelf');
 this.bands=[lo,mid,hi];input.connect(lo).connect(mid).connect(hi).connect(wet);
 this.configure=p=>{
  for(const [band,key] of [[lo,'low'],[mid,'mid'],[hi,'high']]){
   set(band.frequency,Math.min(p[key+'Hz'],ctx.sampleRate*.49),key+'Hz',x=>Math.min(x,ctx.sampleRate*.49));set(band.gain,p[key],key);
  }
  set(mid.Q,p.q,'q');
 };
}
function buildCompressor({ctx,node,gain,set,input,wet}){
 const comp=node(ctx.createDynamicsCompressor()),makeup=gain();
 settle(ctx,comp);input.connect(comp).connect(makeup).connect(wet);
 this.configure=p=>{
  for(const key of ['threshold','ratio','knee'])set(comp[key],p[key],key);
  set(comp.attack,p.attack/1000,'attack',x=>x/1000);set(comp.release,p.release/1000,'release',x=>x/1000);
  set(makeup.gain,dBToGain(p.makeup),'makeup',dBToGain);
 };
}
function buildLimiter({ctx,gain,set,input,wet}){
 this.limiter=new MasterLimiter(ctx);
 const ceiling=gain();
 input.connect(this.limiter.input);this.limiter.output.connect(ceiling).connect(wet);
 this.configure=p=>{
  set(this.limiter.comp.threshold,p.threshold,'threshold');set(this.limiter.comp.release,p.release/1000,'release',x=>x/1000);
  set(ceiling.gain,dBToGain(p.ceiling),'ceiling',dBToGain);
 };
}
function buildReverb({mixer,ctx,gain,filter,delay,set,input,wet}){
 const pre=delay(),tone=filter('lowpass');
 input.connect(pre).connect(tone);
 const rebuild=(size,decay)=>{
  const ir=ctx.createConvolver(),send=ctx.createGain(),old=this.room;
  ir.buffer=impulse(ctx,size,decay);tone.connect(ir).connect(send).connect(wet);
  this.room={dispose(){disconnectLink(tone,ir);ir.disconnect();send.disconnect();},send};
  if(old){
   send.gain.value=0;set(send.gain,1);set(old.send.gain,0);
   mixer.defer(()=>old.dispose());
  }
 };
 this.configure=p=>{
  set(pre.delayTime,p.predelay/1000,'predelay',x=>x/1000);set(tone.frequency,p.damping,'damping');
  const key=p.size+'/'+p.decay;
  if(key!==this.irKey){
   this.irKey=key;
   const request=this.irRequest=(this.irRequest||0)+1;
   if(this.first)rebuild(p.size,p.decay);
   else mixer.defer(()=>{if(!this.dead&&this.irKey===key&&this.irRequest===request)rebuild(p.size,p.decay);},.09);
  }
 };
}
function buildDelay({ctx,node,gain,filter,delay,set,input,wet}){
 const stereo=node(stereoInput(ctx)),split=node(ctx.createChannelSplitter(2)),merge=node(ctx.createChannelMerger(2));
 input.connect(stereo).connect(split);merge.connect(wet);
 const taps=[delay(),delay()],feedback=[filter('lowpass'),filter('lowpass')];
 const feed=[gain(),gain()],direct=[gain(),gain()],cross=[gain(),gain()],mono=gain();
 split.connect(mono,1);mono.connect(taps[0]);
 for(let i=0;i<2;i++){
  split.connect(feed[i],i);feed[i].connect(taps[i]);taps[i].connect(merge,0,i);
  taps[i].connect(feedback[i]);
  feedback[i].connect(direct[i]).connect(taps[i]);
  feedback[i].connect(cross[i]).connect(taps[1-i]);
 }
 this.configure=p=>{
  const ping=p.ping==='Ping-pong';
  const beat={'1/16':.25,'1/8 T':1/3,'1/8':.5,'1/8 D':.75,'1/4':1,'1/2':2}[p.sync];
  const seconds=beat?beat*60/Project.tempo:p.time/1000;
  set(mono.gain,ping?.5:0);
  for(let i=0;i<2;i++){
   set(feed[i].gain,ping?(i===0?.5:0):1);
   set(taps[i].delayTime,seconds,beat?null:'time',x=>x/1000);
   set(feedback[i].frequency,p.cutoff,'cutoff');set(feedback[i].Q,-3);
   set(direct[i].gain,ping?0:p.feedback,ping?null:'feedback');
   set(cross[i].gain,ping?p.feedback:0,ping?'feedback':null);
  }
 };
}
function buildDrive({ctx,node,gain,filter,set,input,wet}){
 const boost=gain(),shaper=node(ctx.createWaveShaper()),tone=filter('lowpass'),trim=gain();
 shaper.curve=saturation(.33);
 input.connect(boost).connect(shaper).connect(tone).connect(trim).connect(wet);
 this.configure=p=>{
  set(boost.gain,dBToGain(p.drive),'drive',dBToGain);set(tone.frequency,p.tone,'tone');
  set(trim.gain,dBToGain(p.trim),'trim',dBToGain);
 };
}
function buildCrusher({mixer,ctx,node,gain,set,input,wet}){
 const trim=gain();
 if(mixer.engine.workletsReady){
  const crusher=this.watch(node(new AudioWorkletNode(ctx,'clankerstudio-crusher',{outputChannelCount:[2],channelCount:2,channelCountMode:'explicit'})));
  input.connect(crusher).connect(trim).connect(wet);
  this.configure=p=>{
   set(crusher.parameters.get('bits'),p.bits,'bits');set(crusher.parameters.get('hold'),p.hold,'hold');
   set(trim.gain,dBToGain(p.trim),'trim',dBToGain);
  };
 }else{
  const shaper=node(ctx.createWaveShaper());this.fault='substitute · bit depth only';
  input.connect(shaper).connect(trim).connect(wet);
  this.configure=p=>{
   const steps=2**(p.bits-1);
   shaper.curve=Float32Array.from({length:131073},(_,i)=>Math.round((i/65536-1)*steps)/steps);
   set(trim.gain,dBToGain(p.trim),'trim',dBToGain);
  };
 }
}
function buildFilter({gain,filter,lfo,set,input,wet}){
 const f=filter('lowpass'),mod=lfo();
 input.connect(f).connect(wet);mod.amount.connect(f.detune);
 this.configure=p=>{
  f.type=p.type;set(f.frequency,p.cutoff,'cutoff');set(f.Q,p.q,'q');
  set(mod.src.frequency,p.rate,'rate');set(mod.amount.gain,p.depth*1200,'depth',x=>x*1200);
 };
}
function buildChorus({slot,gain,delay,lfo,set,input,wet}){
 const tap=delay(),regen=gain(),mod=lfo();
 input.connect(tap).connect(wet);tap.connect(regen).connect(tap);mod.amount.connect(tap.delayTime);
 this.configure=p=>{
  const seconds=x=>(x+(slot.type==='flanger'?p.depth:0))/1000;
  set(tap.delayTime,seconds(p.time),'time',seconds);
  set(mod.amount.gain,p.depth/1000,'depth',x=>x/1000);set(mod.src.frequency,p.rate,'rate');set(regen.gain,p.feedback,'feedback');
 };
}
function buildPhaser({gain,filter,lfo,set,input,wet}){
 const stages=range(6).map(()=>filter('allpass')),mod=lfo();
 let out=input;
 for(const stage of stages){out=out.connect(stage);mod.amount.connect(stage.detune);}
 out.connect(wet);
 this.configure=p=>{
  set(mod.src.frequency,p.rate,'rate');set(mod.amount.gain,p.depth*1200,'depth',x=>x*1200);
  stages.forEach((stage,i)=>{
   const hz=x=>x*2**((i-3)/4);
   set(stage.Q,p.q,'q');set(stage.frequency,hz(p.center),'center',hz);
  });
 };
}
function buildWidth({ctx,node,gain,set,input,wet}){
 const matrix=this.matrix=new StereoMatrix(ctx),pan=node(ctx.createStereoPanner()),level=gain();
 input.connect(matrix.input);matrix.output.connect(pan).connect(level).connect(wet);
 this.configure=p=>{
  matrix.set(p.width??(p.mono==='Mono'?0:1),p.phase==='Invert',(param,value)=>{
   const direct=matrix.gains[0].gain===param||matrix.gains[3].gain===param;
   set(param,value,'width',x=>(1+(direct?x:-x))*.5);
  });
  set(pan.pan,p.pan??0,'pan');set(level.gain,dBToGain(p.level??0),'level',dBToGain);
 };
}
function buildDuck({gain,input,wet}){
 this.duck=gain();input.connect(this.duck).connect(wet);
 this.configure=p=>{this.duckParams={...p};};
}
function buildProcessor({ctx,slot,input,wet,dry,set,node,mixer}){
 const def=effectTypes[slot.type];
 if(!mixer.engine.workletsReady){
  // Keep saved settings intact if the origin cannot run worklets.
  input.connect(wet);this.configure=()=>{};this.fault='passes dry sound';return;
 }
 const worklet=this.processor=this.watch(node(new AudioWorkletNode(ctx,def.processor,{
  numberOfInputs:def.keyed?2:1,numberOfOutputs:def.alignedDry?2:1,outputChannelCount:def.alignedDry?[2,2]:[2],channelCount:2,channelCountMode:'explicit',
  ...(def.data?{processorOptions:def.data(slot.values)}:{})
 })));
 if(def.place)tellPlace(mixer.engine);
 let sent=slot.values;
 worklet.port.onmessage=e=>{this.reading=false;this.telemetry=e.data;};
 input.connect(worklet).connect(wet);
 if(def.alignedDry)worklet.connect(dry,1);
 if(def.keyed){
  // The mixer connects the chosen insert here and sets both delays.
  this.keyInput=node(stereoInput(ctx));this.keyInput.connect(worklet,0,1);
  this.align=({main,key})=>{worklet.parameters.get('mainDelay').value=main;worklet.parameters.get('keyDelay').value=key;};
 }
 this.configure=values=>{
  // Settings that are no knobs go as a message, but not the ones that the processor began with.
  if(def.data&&values!==sent){worklet.port.postMessage(def.data(values));}
  sent=null;
  for(const [key,p] of Object.entries(def.params)){
   if(p.data)continue;
   const param=worklet.parameters.get(key);
   if(p.options)param.value=p.options.indexOf(values[key]);
   else set(param,values[key],key);
  }
 };
}
class InsertEffect extends Effect{
 constructor(mixer,slot){
  const ctx=mixer.ctx;
  super(ctx);
  this.ctx=ctx;this.mixer=mixer;this.type=slot.type;this.id=slot.id;
  this.nodes=[];this.osc=[];this.worklets=[];this.first=true;
  const node=x=>{this.nodes.push(x);return x;};
  const gain=()=>node(ctx.createGain());
  const filter=type=>{const f=node(ctx.createBiquadFilter());f.type=type;return f;};
  const delay=()=>node(ctx.createDelay(4));
  const lfo=()=>{
   const src=node(ctx.createOscillator()),amount=gain();
   src.connect(amount);src.start(mixer.engine.lead);this.osc.push(src);return {src,amount};
  };
  this.bindings=new Map();
  const set=(param,value,key,convert)=>{
   if(key){
    if(!this.bindings.has(key))this.bindings.set(key,[]);
    this.bindings.get(key).push([param,convert]);
   }
   if(this.first)param.value=value;
   else rampMix(param,value,ctx.currentTime);
  };
  const input=this.input,dry=this.dry=gain(),wet=this.wet=gain();
  if(!mixer.engine.workletsReady||!effectTypes[slot.type].alignedDry)input.connect(dry);
  if(mixer.engine.workletsReady){
   this.blend=this.watch(node(new AudioWorkletNode(ctx,'clankerstudio-blend',{numberOfInputs:2,outputChannelCount:[2],
    channelCount:2,channelCountMode:'explicit',parameterData:{mix:slot.bypass?0:slot.mix}})));
   dry.connect(this.blend,0,0);wet.connect(this.blend,0,1);this.blend.connect(this.output);
  }else{dry.connect(this.output);wet.connect(this.output);}
  effectTypes[slot.type].build.call(this,{mixer,slot,ctx,node,gain,filter,delay,lfo,set,input,wet,dry});
  this.update(slot);
 }
 // An effect's processors run until dispose() closes them.
 watch(worklet){
  this.worklets.push(worklet);
  worklet.onprocessorerror=()=>processorStopped(this,effectTypes[this.type].label+' stopped processing. Replace the effect or reload.');
  return worklet;
 }
 update(slot){
  const key=JSON.stringify(slot.values)+(effectTypes[slot.type].tempoDependent?Project.tempo:'');
  if(this.key!==key){
   this.bindings.clear();this.configure(slot.values);this.key=key;
   this.params=new Map(Object.entries(slot.values));
  }
  const mix=slot.bypass?0:slot.mix;
  if(mix!==this.mix){
   if(this.blend)this.blend.parameters.get('mix').value=mix;
   else if(this.first){this.dry.gain.value=1-mix;this.wet.gain.value=mix;}
   else{
    // Crossfade instead of disconnecting a live path. Reverbs and delays
    // continue running behind bypass without a discontinuity at either edge.
    const time=this.ctx.currentTime;
    rampMix(this.dry.gain,1-mix,time);rampMix(this.wet.gain,mix,time);
   }
   this.mix=mix;
  }
  this.first=false;
 }
 duckAt(time){
  const p=this.duckParams,amount=this.duck.gain;
  amount.cancelScheduledValues(time);
  amount.setTargetAtTime(dBToGain(-p.depth),time,p.attack/3000);
  amount.setTargetAtTime(1,time+(p.attack+p.hold)/1000,p.release/3000);
 }
 dispose(){
  if(this.dead)return;
  this.dead=true;this.open?.close();this.room?.dispose();this.matrix?.dispose();this.limiter?.dispose();
  for(const {port} of this.worklets){port.onmessage=null;port.postMessage('close');port.close();}
  for(const worklet of this.worklets)worklet.onprocessorerror=null;
  for(const osc of this.osc)osc.stop();
  for(const node of this.nodes)node.disconnect();
  super.dispose();
 }
}
function buildHighpass({input,filter,wet,set}){
  const hp=filter('highpass');
  input.connect(hp).connect(wet);
  this.configure=p=>set(hp.frequency,p.cutoff,'cutoff');
 }

export {InsertEffect,StereoMatrix,buildChorus,buildCompressor,buildCrusher,buildDelay,buildDrive,
 buildDuck,buildEq,buildFilter,buildHighpass,buildLimiter,buildPhaser,buildProcessor,
 buildReverb,buildWidth,rampMix,saturation,smooth,stereoInput,transitions};
