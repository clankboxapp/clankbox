// Phase 26.1, sound: exports that began too quietly, two sounds that choke each
// other at one moment, and the questions before a conversion.
import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,makeFx,pianoNote,samplerDefaults,toDocument} from '../core/project.js';
import {effectFor,plugins} from '../core/registry.js';
import {engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {armCapture} from './live-capture.js';
import {starter} from '../core/starter.js';
import {makeLayer} from '../core/pads.js';
import {convertSteps} from '../ui/steps-or-notes.js';
import {loadSounds} from '../ui/browser.js';

export const close=()=>{if($('dialog').open)$('dialog').close();};
const rowOf=(size,on)=>Array.from({length:size},(_,i)=>({on:on.includes(i),velocity:1,pitch:0,chance:1}));
// Channels are {type,set,route,steps,notes:[[key,start,length]]}. Every strip is empty but for `slots`.
export const songMaker=loadDocument=>async(channels,{size=8,slots={},change=()=>{}}={})=>{
 const p=createProject(true),pattern=p.patterns[0];
 p.playlist.clips=[];p.mode='pat';p.tempo=120;p.master.volume=1;p.master.slots.fill(null);p.channels=[];
 pattern.length=size;pattern.tracks={};pattern.notes={};
 for(const {type='kick',set={},route=0,steps=[],notes=[]} of channels){
  const c=Object.assign(makeChannel(type),{volume:.8},set,{route});p.channels.push(c);
  pattern.tracks[c.id]=rowOf(size,steps);pattern.notes[c.id]=notes.map(([key,start,length])=>pianoNote(key,start,length,1));
 }
 for(const strip of p.mixer)strip.slots.fill(null);
 for(const [id,fx] of Object.entries(slots))(Number(id)?p.mixer[id-1]:p.master).slots[0]=fx;
 change(p,pattern);
 await loadDocument(toDocument(p,'Sound',[]));close();engine.sync();engine.invalidateScore();return p;
};
const effects=[...plugins.values()].filter(d=>d.kind==='effect').map(d=>d.id);
export async function wrongSoundChecks({test,assert,log,loadDocument,until}){
 const song=songMaker(loadDocument);
 const level=(x,from,to)=>{let sum=0;for(let i=from;i<to;i++)sum+=x[i]*x[i];return 10*Math.log10(sum/(to-from)+1e-20);};

 await test('Phase 26.1 · T1 an export starts as loud as live playback, with every effect',async()=>{
  const rate=engine.ctx.sampleRate,frames=Math.round(.2*rate),part=Math.round(.05*rate),live={},wrong=[];
  // Kick ducking listens to every kick, so it plays first and nothing else does
  // until it is recorded.
  const others=effects.filter(id=>id!=='duck');
  for(const some of [['duck',...others.slice(0,10)],others.slice(10)]){
   await song(some.map((_,i)=>({route:i+1})),{slots:Object.fromEntries(some.map((id,i)=>[i+1,makeFx(id)]))});
   await new Promise(ok=>setTimeout(ok,1100));
   const listen=async(id,i)=>{
    const strip=engine.mixer.strips[i+1],tap=await armCapture(engine.ctx,strip.output,frames);
    try{
     // Chorus, Flanger and Phaser swing on while nothing plays, so live they stand
     // somewhere else at every Play. An export begins at the start of the swing.
     for(const fx of strip.path.effects)for(const osc of fx?.osc??[]){
      const twin=engine.ctx.createOscillator(),amount=fx.nodes[fx.nodes.indexOf(osc)+1];
      twin.type=osc.type;twin.frequency.value=osc.frequency.value;osc.disconnect();twin.connect(amount);twin.start(tap.start);
     }
     engine.instruments.get(Project.channels[i].id).trigger(60,1,tap.start);live[id]=(await tap.record()).filter((_,n)=>!(n%2));}finally{tap.close();}
   };
   if(some[0]==='duck')await listen('duck',0);
   await Promise.all(some.map((id,i)=>id==='duck'?0:listen(id,i)));
  }
  for(const id of effects){
   await song([{route:1,steps:[0]}],{slots:{1:makeFx(id)}});
   const first=(await renderAudio('pattern',0)).getChannelData(0),apart=[];
   for(let at=0;at<frames;at+=part){const a=level(first,at,at+part),b=level(live[id],at,at+part);if(b>-60)apart.push(a-b);}
   const worst=apart.reduce((m,x)=>Math.abs(x)>Math.abs(m)?x:m,0);log(id,worst.toFixed(2)+' dB');
   if(!apart.length||!(Math.abs(worst)<.3))wrong.push(id+' '+apart.map(x=>x.toFixed(2)).join('/')+' dB');
  }
  assert(!wrong.length,wrong.join(', '));
 });

 await test('Phase 26.1 · T2 two sounds that choke each other sound the same as steps and as notes',async()=>{
  const wrong=[],sampler=(key,choke)=>({type:'sampler',set:{...samplerDefaults(starter.get('factory:1:'+key)),choke}});
  const loud=async()=>{const b=await renderAudio('pattern');return [b.getChannelData(0),b.getChannelData(1)];};
  const apart=(a,b)=>{let m=0;for(let c=0;c<2;c++)for(let i=0;i<a[c].length;i++)m=Math.max(m,Math.abs(a[c][i]-b[c][i]));return m;};
  for(const [kind,first,second] of [['hats',{type:'open'},{type:'closed'}],['hats, closed first',{type:'closed'},{type:'open'}],['Samplers',sampler('mist',1),sampler('halo',1)]]){
   // Step 1 and step 5: scheduling lists the two moments differently.
   const at=[0,4];let steps;
   for(const mix of ['ss','ns','sn','nn']){
    await song([first,second].map(c=>({...c,steps:at})));
    [...mix].forEach((as,i)=>{if(as==='n')convertSteps(Project.channels[i]);});close();
    const heard=await loud();steps??=heard;const off=apart(heard,steps);
    if(off>1e-5)wrong.push(kind+' '+mix.replace(/s/g,'step ').replace(/n/g,'note ')+off.toFixed(4));
    if(mix==='nn'){
     // Recorded in the other order, and played live.
     Project.patterns[0].notes=Object.fromEntries(Object.entries(Project.patterns[0].notes).reverse());engine.invalidateScore();
     if(apart(await loud(),steps)>1e-5)wrong.push(kind+' recorded');
     engine.play();const [a,b]=Project.channels.map(c=>c.id),voice=id=>[...engine.voices].find(v=>v.scheduled&&v.channel.id===id);
     await until(()=>voice(a)&&voice(b),'live voices');const cut=[a,b].map(id=>voice(id).chokedAt!==undefined);engine.halt();
     if(String(cut)!==(kind==='hats, closed first'?'false,true':'true,false'))wrong.push(kind+' live '+cut);
    }
   }
  }
  const pads=async order=>{
   await song([{type:'drumPads'}]);const c=Project.channels[0],{kit}=c,[x,y]=kit.pads.slice(0,2);
   for(const [pad,key,cut,by] of [[x,'mist',order.x[0],order.x[1]],[y,'tick',order.y[0],order.y[1]]])
    Object.assign(pad,{cut,by,envelope:false,random:'Off',layers:[makeLayer(starter.get('factory:1:'+key))]});
   await loadSounds(['factory:1:mist','factory:1:tick']);
   Project.patterns[0].notes[c.id]=order.first.map(p=>pianoNote([x,y][p].key,0,1,1));engine.sync();engine.invalidateScore();return loud();
  };
  // The hat that cuts always wins, and of two that cut each other the later pad.
  for(const [name,x,y] of [['pads',[0,1],[1,0]],['pads that cut each other',[1,1],[1,1]]]){
   const [one,two]=[await pads({x,y,first:[0,1]}),await pads({x,y,first:[1,0]})];
   assert(one[0].some(v=>Math.abs(v)>.05),'silent pads');
   if(apart(one,two)>1e-5)wrong.push(name+' '+apart(one,two).toFixed(4));
  }
  assert(!wrong.length,wrong.join(', '));
 });
 // The audio thread runs whenever it likes, so it may process a new node before the
 // page has connected anything to it. Here the page waits at exactly that moment.
 await test('Phase 27.1 · W28 every effect and instrument plays when the audio thread is faster than the page',async()=>{
  const Node=window.AudioWorkletNode,made=[],told=new Set(),silent=[],ctx=engine.ctx;
  const spin=ms=>{const end=performance.now()+ms;while(performance.now()<end);};
  window.AudioWorkletNode=class extends Node{
   constructor(...args){
    super(...args);const port=this.port,post=port.postMessage.bind(port);port.postMessage=data=>{if(data==='close')told.add(this);post(data);};
    if(args[0]===ctx){made.push(this);spin(16);}
   }
  };
  const peak=tap=>{const x=new Float32Array(tap.fftSize);tap.getFloatTimeDomainData(x);return x.reduce((m,v)=>Math.max(m,Math.abs(v)),0);};
  const hear=async(name,nodes,play)=>{
   const taps=nodes.map(node=>{const tap=ctx.createAnalyser();tap.fftSize=16384;node.connect(tap);return tap;}),built=ctx.currentTime;
   // Firefox builds a processor some time after the node.
   await until(()=>ctx.currentTime>built+.4,'the processors');const from=ctx.currentTime+.05;
   play(from);await until(()=>ctx.currentTime>from+.2,'the clock');
   taps.forEach((tap,i)=>{if(!(peak(tap)>.001))silent.push(name(i));nodes[i].disconnect(tap);});
  };
  try{
   for(const some of [effects.slice(0,11),effects.slice(11)]){
    await song(some.map((_,i)=>({route:i+1})),{slots:Object.fromEntries(some.map((id,i)=>[i+1,makeFx(id)]))});
    await hear(i=>some[i],some.map((_,i)=>engine.mixer.strips[i+1].output),at=>Project.channels.forEach(c=>engine.instruments.get(c.id).trigger(60,1,at)));
   }
   const gone=made.splice(0);
   await song([{type:'tripleOsc',set:{hq:'Off'},route:1},{type:'hexa',route:2}]);
   const lost=gone.filter(node=>!told.has(node));if(gone.length<=effects.length||lost.length)silent.push('('+lost.length+' of '+gone.length+' processors of closed effects were never told to end)');
   await hear(i=>Project.channels[i].type,[1,2].map(i=>engine.mixer.strips[i].output),at=>Project.channels.forEach(c=>engine.instruments.get(c.id).trigger(60,1,at,.2)));
  }finally{window.AudioWorkletNode=Node;}
  assert(!silent.length,silent.length+' stay silent: '+silent.join(', '));
 });
}
