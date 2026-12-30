import * as limits from '../core/limits.js';
import {db,hasMacros} from './shared.js';
import {InsertEffect,StereoMatrix,rampMix,stereoInput} from './effects.js';
import {range} from '../core/math.js';
import {Project,mixTracks,stripById} from '../core/project.js';
import {effectFor} from '../core/registry.js';
import {sidechainDelays} from '../core/routing.js';

function disconnectLink(source,target){
 try{source.disconnect(target);}catch(error){if(error.name!=='InvalidAccessError')throw error;}
}
// Two routes overlap for the duration of a short ramp. Each retired edge has
// its own gain node so rapidly switching back cannot sever the new connection.
// A channel's mono and stereo paths share one route.
class AudioRoute{
 constructor(mixer,...sources){this.mixer=mixer;this.sources=sources;this.edges=new Set();}
 set(id){
  if(this.active?.id===id)return;
  const m=this.mixer,now=m.ctx.currentTime;
  const next={id,gain:m.ctx.createGain()};
  next.gain.gain.value=this.active?0:1;
  for(const source of this.sources)source.connect(next.gain);
  next.gain.connect(m.strips[id].input);this.edges.add(next);
  if(this.active){
   const old=this.active;
   rampMix(next.gain.gain,1,now);rampMix(old.gain.gain,0,now);
   m.defer(()=>this.remove(old));
  }
  this.active=next;
 }
 remove(edge){
  if(!this.edges.delete(edge))return;
  for(const source of this.sources)disconnectLink(source,edge.gain);
  edge.gain.disconnect();
 }
 dispose(){for(const edge of this.edges)this.remove(edge);this.active=null;}
}
class MixerStrip{
 constructor(mixer,id){
  const ctx=mixer.ctx;
  this.mixer=mixer;this.id=id;
  this.input=stereoInput(ctx);this.fader=ctx.createGain();this.pan=ctx.createStereoPanner();
  this.matrix=new StereoMatrix(ctx);this.output=ctx.createGain();
  this.fxIn=ctx.createGain();this.fxOut=ctx.createGain();
  if(id===0){
   this.input.connect(this.fader).connect(this.pan).connect(this.matrix.input);
   this.matrix.output.connect(this.fxIn);this.fxOut.connect(this.output);
  }else{
   this.input.connect(this.fxIn);this.fxOut.connect(this.pan).connect(this.matrix.input);
   this.matrix.output.connect(this.fader).connect(this.output);
  }
  this.meters=mixer.engine.stereoMeters(this.output);
  this.direct=ctx.createGain();this.output.connect(this.direct);
  this.route=new AudioRoute(mixer,this.direct);
  this.sends=[];this.first=true;this.targets=new Map();
  this.peak=[-100,-100];this.rms=[-100,-100];this.hold=[-100,-100];this.until=[0,0];
  // For the report: the highest peak that a meter has shown, and whether it ever read NaN.
  this.top=0;this.broken=false;
 }
 wire(){
  if(!this.id)return;
  this.route.set(stripById(this.id).output);
  if(this.id>limits.LAST_INSERT)return;
  for(let i=0;i<limits.SENDS;i++){
   const send=this.mixer.ctx.createGain();this.output.connect(send).connect(this.mixer.strips[i+limits.FIRST_RETURN].input);
   this.sends.push(send);
  }
 }
 // The next sync builds the effects anew, with the same settings. For one that stopped.
 again(){this.path.signature=null;}
 chain(slots){
  const m=this.mixer,ctx=m.ctx,signature=slots.map(s=>s?s.id+'/'+s.type:'').join('|');
  if(this.path?.signature===signature){
   slots.forEach((s,i)=>{if(s)this.path.effects[i].update(s);});return;
  }
  const old=this.path,entry=ctx.createGain(),tail=ctx.createGain();
  const effects=slots.map(slot=>slot?new InsertEffect(m,slot):null);
  let end=entry;
  for(const fx of effects)if(fx){end.connect(fx.input);end=fx.output;}
  tail.gain.value=old?0:1;
  end.connect(tail).connect(this.fxOut);this.fxIn.connect(entry);
  this.path={signature,effects,tail,dispose:()=>{
   // Project replacement can retire the whole strip before this fade finishes.
   disconnectLink(this.fxIn,entry);entry.disconnect();tail.disconnect();
   for(const fx of effects)if(fx){m.unlinkKey(fx);fx.dispose();}
  }};
  if(old){
   const time=ctx.currentTime;
   rampMix(tail.gain,1,time);rampMix(old.tail.gain,0,time);
   m.defer(old.dispose);
  }
 }
 sync(data,audible,direct){
  const set=(param,value)=>{
   if(this.targets.get(param)===value)return;
   this.targets.set(param,value);
   if(this.first)param.value=value;else rampMix(param,value,this.mixer.ctx.currentTime);
  };
  // A missing processor contributes no wet audio. Keep the strip's dry path.
  const {needed}=this.mixer.engine;
  this.chain(data.slots.map(slot=>effectFor(slot)&&(!needed||needed.has(data.id))?slot:null));
  set(this.fader.gain,data.volume);set(this.pan.pan,data.pan);
  this.matrix.set(data.width,data.invert,set);
  this.silent=data.mute||!audible;
  set(this.output.gain,this.silent?0:1);set(this.direct.gain,direct?1:0);
  this.sends.forEach((node,i)=>set(node.gain,data.sends[i]));
  this.first=false;
 }
 read(now,elapsed){
  const samples=this.mixer.samples;
  for(let i=0;i<2;i++){
   this.meters[i].getFloatTimeDomainData(samples);
   let peak=0,power=0;
   for(const sample of samples){peak=Math.max(peak,Math.abs(sample));power+=sample*sample;}
   if(peak>this.top)this.top=peak;else if(Number.isNaN(peak))this.broken=true;
   this.peak[i]=Math.max(db(peak),this.peak[i]-elapsed*.036);
   this.rms[i]=Math.max(db(Math.sqrt(power/samples.length)),this.rms[i]-elapsed*.022);
   if(this.peak[i]>=this.hold[i]||now>=this.until[i]){this.hold[i]=this.peak[i];this.until[i]=now+950;}
  }
 }
}
class MixerEngine{
 constructor(engine){
  this.keys=new Map();
  this.engine=engine;this.ctx=engine.ctx;this.samples=new Float32Array(limits.FFT_SIZE);
  this.retired=[];this.strips=range(limits.STRIPS).map(i=>new MixerStrip(this,i));
  this.strips.forEach(s=>s.wire());this.sync();
 }
 defer(dispose,seconds=.058){
  this.retired.push({at:this.ctx.currentTime+seconds,dispose});
  if(!this.collector)this.collector=setInterval(()=>{
   const ready=this.retired.filter(task=>task.at<=this.ctx.currentTime);
   this.retired=this.retired.filter(task=>task.at>this.ctx.currentTime);
   for(const task of ready)task.dispose();
   if(!this.retired.length){clearInterval(this.collector);this.collector=null;}
  },32);
 }
 // A logical route may be valid while a previous path is fading. Wait for
 // that edge to retire before connecting the reverse direction in Web Audio.
 reaches(from,target,seen=new Set()){
  if(from===target)return true;
  if(!from||seen.has(from))return false;
  seen.add(from);
  for(const edge of this.strips[from].route.edges)if(this.reaches(edge.id,target,seen))return true;
  for(const key of this.keys.values())if(key.from===from&&this.reaches(key.to,target,seen))return true;
  return false;
 }
 // Sidechain links leave a strip after its effects and before its pan, fader
 // and mute. Each belongs to one effect instance, which may be fading out.
 unlinkKey(fx){
  const link=this.keys.get(fx);
  if(!link)return;
  this.keys.delete(fx);disconnectLink((this.ears??this).strips[link.from].fxOut,fx.keyInput);
 }
 // The file of one channel: its Compressors listen to a mixer that plays the whole song.
 listenTo(other){
  const links=[...this.keys];for(const [fx] of links)this.unlinkKey(fx);this.ears=other;
  for(const [fx,link] of links){other.strips[link.from].fxOut.connect(fx.keyInput);this.keys.set(fx,link);}
 }
 keyTargets(){
  const wanted=new Map();
  for(const data of mixTracks()){
   const effects=this.strips[data.id].path.effects;
   if(!effects.some(fx=>fx?.keyInput))continue;
   const {slots}=sidechainDelays(Project,data.id,this.ctx.sampleRate);
   for(const fx of effects)if(fx?.keyInput)wanted.set(fx,{to:data.id,...slots.get(fx.id)??{source:0,main:0,key:0}});
  }
  return wanted;
 }
 linkKeys(wanted){
  for(const [fx,{source,to,main,key}] of wanted){
   fx.align({main,key});
   if(!source||this.keys.has(fx))continue;
   if(this.reaches(to,source)){this.retrySync();continue;}
   this.strips[source].fxOut.connect(fx.keyInput);this.keys.set(fx,{from:source,to});
  }
 }
 retrySync(){
  if(this.retry)return;
  this.retry=true;this.defer(()=>{this.retry=false;this.sync();},.072);
 }
 dispose(){
  if(this.closed)return;
  this.closed=true;clearInterval(this.collector);
  for(const fx of [...this.keys.keys()])this.unlinkKey(fx);
  for(const strip of this.strips){
   strip.path?.dispose();strip.route.dispose();strip.matrix.dispose();
   for(const node of [strip.input,strip.fxIn,strip.fxOut,strip.pan,strip.fader,strip.output,strip.direct,...strip.sends])node.disconnect();
  }
  for(const task of this.retired)task.dispose();
  this.retired.length=0;
 }
 sync(){
  if(this.closed)return;
  const tracks=mixTracks(),insertSolo=tracks.slice(limits.FIRST_INSERT,limits.FIRST_RETURN).filter(t=>t.solo&&!Project.master.solo);
  const auxSolo=tracks.slice(limits.FIRST_RETURN).some(t=>t.solo)&&!Project.master.solo;
  const path=id=>{
   const ids=new Set();
   while(id&&!ids.has(id)){ids.add(id);id=tracks[id].output;}
   return ids;
  };
  const passes=new Set();
  for(const t of insertSolo)for(const id of path(t.id))passes.add(id);
  this.duckers=[];
  const outputs=[];
  for(const data of tracks){
   const id=data.id,strip=this.strips[id];
   const audible=id===0?true:id>limits.LAST_INSERT?!auxSolo||data.solo:
    !insertSolo.length||passes.has(id)||insertSolo.some(t=>path(id).has(t.id));
   strip.sync(data,audible,!auxSolo||id>limits.LAST_INSERT||data.output!==0);
   for(const fx of strip.path.effects)if(fx?.duck)this.duckers.push(fx);
   if(id&&strip.route.active.id!==data.output)outputs.push([strip,data.output]);
  }
  // Drop old sidechain links first, so that a swap of route and key is legal.
  const keys=this.keyTargets();
  for(const [fx,link] of this.keys)if(keys.has(fx)&&keys.get(fx).source!==link.from)this.unlinkKey(fx);
  for(const [strip,output] of outputs){
   if(!this.reaches(output,strip.id))strip.route.set(output);else this.retrySync();
  }
  this.linkKeys(keys);
  this.tempo=Project.tempo;
  if(this.engine.mixer===this){
   if(this.engine.playing&&this.engine.automation.active)this.engine.change(()=>{});
   else if(!this.engine.playing&&(this.engine.automation.bases.size||hasMacros()))this.engine.automation.reset(this.ctx.currentTime);
  }
 }
 kick(time){for(const fx of this.duckers)fx.duckAt(time);}
 releaseDucks(time){
  for(const fx of this.duckers){
   const gain=fx.duck.gain;gain.cancelScheduledValues(time);
   gain.setTargetAtTime(1,time,fx.duckParams.release/3000);
  }
 }
}

export {AudioRoute,MixerEngine,disconnectLink};
