import {Project} from '../core/project.js';
import {clamp} from '../core/math.js';
import {targetId,targetInfo,macroGraph} from '../core/automation.js';

import {busPaths} from './shared.js';
import * as limits from '../core/limits.js';
const identity=x=>x;
function destinations(engine,t,info){
 const {id,key,kind}=t;
 if(kind==='channel'){
  const bus=engine.buses.get(id);
  if(!bus)return [];
  const own=engine.instruments.get(id)?.bindings?.get(key);if(own)return own;
  const buses=busPaths(bus);
  return key==='pan'?buses.map(b=>[b.pan.pan]):buses.map(b=>[b.gain.gain,x=>bus.audible?x:0]);
 }
 const strip=engine.mixer.strips[info.strip?.id??id];
 if(kind==='strip'){
  if(key==='pan')return [[strip.pan.pan]];
  if(key==='volume')return [[strip.fader.gain]];
  return [[strip.sends[Number(key.slice(4))].gain]];
 }
 const effect=strip.path.effects.find(f=>f?.id===id);
 if(!effect)return [];
 if(key==='mix'){
  const wet=x=>info.owner.bypass?0:x;
  return effect.blend?[[effect.blend.parameters.get('mix'),wet]]:
   [[effect.dry.gain,x=>1-wet(x)],[effect.wet.gain,wet]];
 }
 return effect.bindings.get(key)??[];
}

// What was set for each control, so that a change can go on with it up to its own time. No line means a fixed value.
const lines=new WeakMap();
function note(param,time,line=null){
 const list=lines.get(param)??[];lines.set(param,list);
 while(list[1]?.time<time-limits.SETTLE_SECONDS)list.shift();
 list.push({time,...line});
}
// Only for live changes. cancelScheduledValues takes a whole fade away when it ends after `time`, and the
// control would stand where the fade began until then. So the same fade goes on to a sample before `time`.
function cancelFrom(param,time){
 param.cancelScheduledValues(time);
 const list=lines.get(param),until=time-limits.LIVE_GAP;
 while(list?.at(-1)?.time>=until)list.pop();
 const line=list?.at(-1);
 if(!line?.at||line.end<=until)return;
 const value=line.at(clamp((until-line.start)/(line.end-line.start),0,1));
 if(line.exponential)param.exponentialRampToValueAtTime(value,until);else param.linearRampToValueAtTime(value,until);
}
// Interpolate on the knob axis. Positive log ranges and dB-to-gain
// conversions are exponential. A shifted log range (zero allowed) uses
// small linear spans to avoid illegal exponential endpoints at zero.
function schedule(binding,segment,time){
 const [param,convert=identity]=binding;
 const {info,start,end,from,to}=segment;
 const at=x=>convert(clamp(info.axis.value(x),info.spec.min,info.spec.max));
 const fraction=end>start?time-start>limits.FADE_GAP?clamp((time-start)/(end-start),0,1):0:1;
 const u=from+(to-from)*fraction,a=at(u),b=at(to);
 param.setValueAtTime(a,segment.hair?Math.max(0,time-limits.TIME_NUDGE):time);
 if(time>=end||a===b){note(param,time);return;}
 const mid=at((u+to)*.5),exponential=a>0&&b>0&&Math.abs(mid-Math.sqrt(a*b))<1e-7*Math.max(1,mid);
 note(param,time,{start,end,exponential,at:f=>at(from+(to-from)*f)});
 if(exponential)
  param.exponentialRampToValueAtTime(b,end);
 else if(Math.abs(mid-(a+b)*.5)<1e-8)param.linearRampToValueAtTime(b,end);
 else for(let i=1;i<=limits.AUTOMATION_SEGMENTS;i++)param.linearRampToValueAtTime(at(u+(to-u)*i/limits.AUTOMATION_SEGMENTS),time+(end-time)*i/limits.AUTOMATION_SEGMENTS);
}

export class AutomationPlayback{
 constructor(engine,transitions){
  this.engine=engine;this.transitions=transitions;
  this.nodes=new Map();this.voices=new Map();this.bases=new Map();
 }
 get active(){return this.nodes.size||this.voices.size;}
 reset(time,smooth=false){
  const previous=smooth?new Map([...this.nodes.keys()].map(p=>[p,p.value])):null;
  for(const [param,{target,convert}] of this.nodes){
   const info=targetInfo(target,Project);
   cancelFrom(param,time);
   if(info)param.setValueAtTime(convert(info.value),time);
   note(param,time);
   this.transitions.delete(param);
  }
  for(const voice of this.engine.voices){
   if(!voice.automatable)continue;
   for(const [key,param] of Object.entries(voice.automatable)){
    const t={kind:'channel',pluginId:voice.channel.pluginId,id:voice.channel.id,key};
    if(!this.voices.has(targetId(t)))continue;
    const info=targetInfo(t,Project);
    cancelFrom(param,time);
    if(info)param.setValueAtTime(info.value,time);
    note(param,time);
   }
  }
  this.nodes.clear();this.voices.clear();
  this.bases=macroGraph(Project.channels).bases;
  for(const {target,value} of this.bases.values()){
   this.dispatch({target,step:0,end:0,from:value,to:value},time,null,previous);
  }
 }
 // `cycle` is the step where this pass starts. Without it the value just stands.
 // A browser sorts points by time, and a fade that ends even one rounding error after
 // the next point runs on over it. So both ends come from the song's clock, not from
 // `time`, which is later when a tick was late, and a fade ends a hair early.
 dispatch(event,time,cycle=null,previous=null){
  const {target,step,end,from,to}=event,info=targetInfo(target,Project);
  if(!info||info.macro)return;
  const e=this.engine,base=this.bases.get(targetId(target))?.value??info.axis.unit(info.value);
  const segment={info,from:from??base,to:to??base,start:cycle===null?time:e.clock(cycle+step),end:cycle===null?time:e.clock(cycle+end)-limits.FADE_GAP};
  // A setting that jumps, like the pattern of Stutter, has to do it on the sample of its step, not one later through rounding.
  // The same goes for the knobs of a plugin from a file, which are read only every 128 samples.
  // So it comes a hair before, like a hit. After a late tick the order is all that counts, and everything stays at `time`.
  segment.hair=!!info.spec.jumps&&cycle!==null&&Math.abs(time-segment.start)<limits.FADE_GAP;
  if(info.voice){
   const id=targetId(target),list=this.voices.get(id)??[];
   // Retain one current span plus anything already queued in lookahead,
   // so a key played between scheduler ticks also gets the correct curve.
   const cursor='startRendering' in e.ctx?time:e.ctx.currentTime;
   while(list.length>1&&list[1].start<=cursor)list.shift();
   list.push(segment);this.voices.set(id,list);
   for(const voice of e.voices){
    const param=voice.channel===info.owner&&voice.automatable?.[target.key];
    if(param&&!voice.cancelled&&voice.end>time)schedule([param],segment,Math.max(time,voice.start));
   }
   return;
  }
  for(const binding of destinations(e,target,info)){
   const [param,convert=identity]=binding;
   if(!this.nodes.has(param)){
    param.cancelScheduledValues(time);this.transitions.delete(param);
    this.nodes.set(param,{target,convert});
   }
   if(previous?.has(param)){
    param.setValueAtTime(previous.get(param),time);
    param.linearRampToValueAtTime(convert(info.axis.value(segment.to)),time+.008);
   }else schedule(binding,segment,time);
  }
 }
 attach(voice,params){
  voice.automatable=params;
  for(const [key,param] of Object.entries(params)){
   const c=voice.channel;
   const list=this.voices.get(targetId({kind:'channel',id:c.id,pluginId:c.pluginId,key}));
   if(!list)continue;
   for(let i=0;i<list.length;i++){
    if(list[i+1]?.start<=voice.start)continue;
    schedule([param],list[i],Math.max(voice.start,list[i].start));
   }
  }
 }
 chase(position,time,paused=false,wait=this.engine.waitAt(position)){
  this.reset(time);
  const e=this.engine,cycle=Math.floor(position/e.frames.length)*e.frames.length,local=e.warp(position%e.frames.length)-wait;
  for(const {automation:a} of e.events){
   if(!a||local>=a.end||local<a.step)continue;
   const skip=local-a.step;
   if(paused){
    // Park on the interpolated value. Start the remainder only on Play.
    const value=a.from==null?null:a.from+(a.to-a.from)*skip/(a.end-a.step);
    this.dispatch({...a,from:value,to:value},time);
   }else if(skip>1e-7)this.dispatch(a,time,cycle);
  }
 }
}
