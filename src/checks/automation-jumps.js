// Phase 28.2, W35: a value that jumps right after a fade has to arrive. A browser
// keeps the points of a control in the order of their times. A fade that ends a
// hair after the next point is set runs on over it, and the new value is lost.
import {Project,makeFx} from '../core/project.js';
import {channelTarget,effectTarget,macroTarget,stripTarget} from '../core/automation.js';
import * as limits from '../core/limits.js';
import {AudioEngine,engine} from '../engine/audio-engine.js';
import {loadCrusher} from '../engine/worklets.js';
import {renderAudio} from '../engine/export.js';
import {armCapture} from './live-capture.js';
import {fullRun} from './groups.js';
import {scheduleOnly} from './trace.js';
import {songMaker} from './wrong-sound.js';

const tempos=[120,122,125,127,137],rates=[44100,48000],JUMPS=18;
const pitch=key=>440*2**((key-69)/12);
// Points are asked for in the order of the song. This notes every one whose time is
// before a point or the end of a fade that was asked for earlier: that one then wins.
async function lostJumps(run){
 const real=AudioEngine.prototype.connectGraph,undo=[],lost=[];let fades=0;
 function watch(proto){
  if(undo.some(([p])=>p===proto))return;
  const all=new WeakMap(),of=param=>{if(!all.has(param))all.set(param,[]);return all.get(param);},own={};
  for(const name of ['setValueAtTime','linearRampToValueAtTime','exponentialRampToValueAtTime','cancelScheduledValues'])own[name]=proto[name];
  proto.setValueAtTime=function(value,time){
   const late=of(this).filter(end=>end>time);if(late.length)lost.push({value,time,by:Math.max(...late)-time});of(this).push(time);
   return own.setValueAtTime.call(this,value,time);
  };
  for(const name of ['linearRampToValueAtTime','exponentialRampToValueAtTime'])proto[name]=function(value,time){of(this).push(time);fades++;return own[name].call(this,value,time);};
  proto.cancelScheduledValues=function(time){all.set(this,of(this).filter(end=>end<time));return own.cancelScheduledValues.call(this,time);};
  undo.push([proto,own]);
 }
 // An export has its audio in a page of its own, with its own kind of control.
 AudioEngine.prototype.connectGraph=function(){watch(Object.getPrototypeOf(this.ctx.createGain().gain));return real.call(this);};
 watch(AudioParam.prototype);
 try{await run();}finally{AudioEngine.prototype.connectGraph=real;for(const [proto,own] of undo)Object.assign(proto,own);}
 return {lost,fades};
}
// The live scheduler on a clock that this check moves by hand, so a late tick comes
// when it is asked for. `ticks` are the times it is called at. Gives the sound.
async function playByHand(rate,ticks,position=0,render=false){
 const host=new AudioEngine(),ctx=host.ctx=new OfflineAudioContext(2,Math.ceil((ticks.at(-1)+.05)*rate),rate);let now=0;
 host.noise=engine.noise;await loadCrusher(host);host.connectGraph();host.refreshFrames();
 Object.defineProperty(ctx,'currentTime',{configurable:true,get:()=>now});Object.defineProperty(ctx,'state',{configurable:true,get:()=>'running'});
 now=ticks[0];host.begin(position,now+.032);
 for(now of ticks)host.schedule();
 const {anchor}=host;delete ctx.currentTime;delete ctx.state;
 return {anchor,sound:render?await ctx.startRendering():null};
}
// A tick every 25 ms. Each time in `late` it is that much later, once.
const clock=(seconds,late=[])=>{const list=[];let at=.0137,k=0;while(at<seconds){list.push(at);k++;at+=k%9===0&&late.length?late[(k/9-1)%late.length]:.025;}return list;};

export async function automationJumpChecks({test,assert,log,loadDocument,until}){
 const song=songMaker(loadDocument);
 // Each lane has a sound of its own. A clip is held for one step, then fades for two.
 const lanes=[['channel',72],['strip',84],['effect',89],['macro',93],['voice',96],['send',99]];
 async function jumps({tempo=120,only=null,clip=3,points=null,change=()=>{},ends=JUMPS*clip}={}){
  await song(lanes.map(([name,key],i)=>({type:name==='voice'?'tripleOsc':'heldSine',route:i+1,set:{volume:.35},notes:[[key,0,64]]})),{size:64,change:p=>{
   const c=p.channels,fx=makeFx('gain'),q=p.patterns[0];p.mixer[2].slots[0]=fx;c[3].macros=[{id:77,name:'M',value:.5,mappings:[{target:stripTarget(4,'volume'),min:0,max:1,invert:false}]}];
   Object.assign(c[4],{filterOn:'On'});
   const targets={channel:channelTarget(c[0],'volume'),strip:stripTarget(2,'volume'),effect:effectTarget(fx,'level'),macro:macroTarget(c[3],c[3].macros[0]),voice:channelTarget(c[4],'cutoff'),send:stripTarget(6,'send1'),master:stripTarget(0,'volume')};
   const row=points??[{step:0,value:.8,curve:'hold'},{step:1,value:.8,curve:'linear'},{step:clip,value:.2,curve:'linear'}];
   p.mode='song';p.tempo=tempo;p.loop=true;
   p.playlist.clips=[{id:9001,type:'pattern',track:0,start:0,offset:0,length:Math.ceil(ends),patternId:q.id}];
   Object.keys(targets).filter(name=>only?only.includes(name):name!=='master').forEach((name,t)=>{for(let k=0;k*clip<ends;k++)
    p.playlist.clips.push({id:9100+t*100+k,type:'automation',track:t+1,start:k*clip,length:Math.min(clip,ends-k*clip),offset:0,target:targets[name],points:row.map(x=>({...x})).filter(x=>x.step<=ends-k*clip)});});
   change(p);
  }});
 }
 // Level of each sound in the held step after every jump, against the first clip.
 function wrongLevels(sound,rate,from,names,every=3,count=JUMPS){
  const x=sound.getChannelData(0),wide=Math.round(.04*rate),step=engine.stepSeconds,out={};
  for(const [name,key] of lanes){
   const w=2*Math.PI*pitch(key)/rate,level=(k,more=.05)=>{let a=0,b=0;const start=Math.round((from+k*every*step+more)*rate);
    for(let i=0;i<wide;i++){const v=x[start+i]*(1-Math.cos(2*Math.PI*i/wide));a+=v*Math.cos(w*i);b+=v*Math.sin(w*i);}return 20*Math.log10(Math.hypot(a,b)/wide+1e-9);};
   const first=level(0);if(names.includes(name))assert(first>-60&&first-level(0,every*step-.04)>2,name+' does not fade: '+first+' to '+level(0,every*step-.04));
   const off=Array.from({length:count-1},(_,k)=>level(k+1)-first).filter(d=>Math.abs(d)>.5);
   if(off.length)out[name]=off.length+' ('+Math.max(...off.map(Math.abs)).toFixed(1)+' dB)';
  }
  return out;
 }
 const job=rate=>({rate,bits:24,parts:[],signal:new AbortController().signal});
 for(const live of [false,true])await test('Phase 28.2 · W35 every jump after a fade is heard, '+(live?'live':'exported'),async()=>{
  const wrong=[];let seen=0;
  for(const tempo of tempos)for(const only of [null,['master']]){
   await jumps({tempo,only});
   for(const rate of rates){
    if(only&&!fullRun()&&rate===48000)continue;
    const seconds=JUMPS*3*engine.stepSeconds,{anchor=0,sound}=live?await playByHand(rate,clock(seconds),0,true):{sound:await renderAudio('song',0,()=>{},job(rate))};
    const off=wrongLevels(sound,rate,anchor,only?lanes.slice(0,1).map(l=>l[0]):lanes.map(l=>l[0]));seen++;
    if(Object.keys(off).length)wrong.push((only?'Master ':'')+tempo+' BPM '+rate/1000+' kHz: '+Object.entries(off).map(([k,v])=>k+' '+v).join(', '));
   }
  }
  log('Phase 28.2 W35 '+(live?'live':'exported'),seen,wrong);assert(!wrong.length,wrong.join(' | '));
 });
 // Shapes and places where a fade meets a point. Here only the order counts.
 const shapes={
  'clips back to back':{},
  'a jump into another fade':{points:[{step:0,value:.8,curve:'linear'},{step:3,value:.2,curve:'linear'}]},
  'hold points':{points:[{step:0,value:.7,curve:'linear'},{step:1.3,value:.2,curve:'hold'},{step:2.1,value:.9,curve:'linear'},{step:3,value:.1,curve:'linear'}]},
  'clips off the grid':{clip:2.37,points:[{step:0,value:.8,curve:'linear'},{step:2.37,value:.2,curve:'linear'}]},
  'a loop end':{clip:5,ends:10,points:[{step:0,value:.9,curve:'linear'},{step:5,value:.1,curve:'linear'}]},
  'a loop region':{change:p=>Object.assign(p.playlist,{region:[4,13],useRegion:true})},
  'swing':{change:p=>{p.swing=.6;}},
  'swing in an odd region':{change:p=>{p.swing=.6;Object.assign(p.playlist,{region:[7,18],useRegion:true});}}
 };
 await test('Phase 28.2 · W35 no fade ends after the point that follows it, in any place',async()=>{
  const wrong={};let runs=0,fades=0;
  for(const [name,shape] of Object.entries(shapes))for(const tempo of fullRun()?tempos:[122,127,137])for(const only of [null,['master']]){
   if(only&&tempo!==137)continue;
   await jumps({...shape,tempo,only});const step=engine.stepSeconds;
   for(const rate of rates){
    const ways={exported:()=>scheduleOnly(Project.playlist.useRegion?'region':'song'),live:()=>playByHand(rate,clock(30*step)),
     'from inside a fade':()=>playByHand(rate,clock(12*step),1.713),'with late ticks':()=>playByHand(rate,clock(30*step,[limits.LOOKAHEAD_MIN+.005,limits.LOOKAHEAD_MIN+.06]),.4)};
    for(const [way,run] of Object.entries(ways)){
     if(way==='exported'&&rate!==rates[0])continue;
     const r=await lostJumps(run);runs++;fades+=r.fades;if(r.lost.length){const at=name+', '+way;wrong[at]??=[0,0];wrong[at][0]+=r.lost.length;wrong[at][1]=Math.max(wrong[at][1],...r.lost.map(l=>l.by));}
    }
   }
  }
  log('Phase 28.2 W35 runs, fades',runs,fades,wrong);assert(fades>2000,'only '+fades+' fades');
  assert(!Object.keys(wrong).length,Object.entries(wrong).map(([k,[n,by]])=>k+' '+n+' by up to '+(by*1e6).toPrecision(2)+' µs').join(' | '));
 });
 await test('Phase 28.2 · W35 every jump after a fade is heard from the speakers',async()=>{
  const wrong=[];
  for(const tempo of [125,137]){
   await jumps({tempo});engine.halt();engine.position=0;
   const rate=engine.ctx.sampleRate,count=9,frames=Math.round(count*3*engine.stepSeconds*rate/limits.QUANTUM)*limits.QUANTUM;
   for(let left=2;;left--){
    const tap=await armCapture(engine.ctx,engine.analyser,frames);
    try{
     const data=tap.record();data.catch(()=>{});await until(()=>engine.ctx.currentTime>tap.start-.02,'the start of the recording');
     await engine.play();const from=engine.anchor-tap.start,x=await data,n=x.length/2;
     const off=wrongLevels({getChannelData:()=>Float32Array.from({length:n},(_,i)=>x[2*i])},rate,from,lanes.map(l=>l[0]),3,count-1);
     if(Object.keys(off).length)wrong.push(tempo+' BPM: '+JSON.stringify(off));break;
    }catch(error){if(!error.late||!left)throw error;}finally{tap.close();engine.halt();}
   }
  }
  assert(!wrong.length,wrong.join(' | '));
 });
}
