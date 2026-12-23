// Phase 26.3: the last decisions about sound before the format is locked.
import {Project} from '../core/project.js';
import {engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {addChannel} from '../ui/rack.js';
import {songMaker} from './wrong-sound.js';

export async function beforeLockChecks({test,assert,loadDocument,until}){
 const song=songMaker(loadDocument);
 await test('Phase 26.3 · W23 nothing on one channel changes phase, noise or random amounts on another',async()=>{
  const wrong=[],heard=async()=>{engine.sync();engine.invalidateScore();return (await renderAudio('pattern')).getChannelData(0).slice();};
  const steps=[2,4,6],noisy=c=>{c.synth.noise=.6;c.synth.oscillators.forEach(o=>o.level=0);};
  const subjects={
   'Advanced Synth':[{type:'synth',steps}],'Triple Osc':[{type:'tripleOsc',steps,set:{randomize:1}}],'Hexa Synth':[{type:'hexa',steps,set:{random:'On',op1Ns:.5}}],
   // A Layer plays its channels one after the other. Here the second one is heard.
   'Layer':[{type:'synth'},{type:'layer',steps}]
  };
  for(const [name,subject] of Object.entries(subjects)){
   await song([{type:'kick',steps:[2,4],set:{volume:0}},{type:'synth',steps:[4,6],set:{volume:0}},...subject],{change:p=>{
    for(const c of p.channels)if(c.synth)noisy(c);
    const h=p.channels[2];if(name==='Hexa Synth')h.op1ArtPitch={...h.op1ArtPitch,rand:{on:true,y:[-.5,-.2,0,.2,.5]}};
    if(name==='Layer')p.channels[3].targets=[p.channels[1].id,p.channels[2].id];
   }});
   const [kick,other]=Project.channels,row=Project.patterns[0].tracks[kick.id],first=await heard();
   assert(first.some(x=>Math.abs(x)>.01),name+' is silent');
   const compare=async what=>{const now=await heard(),apart=now.reduce((m,x,i)=>Math.max(m,Math.abs(x-first[i])),0);if(apart>1e-6)wrong.push(name+', '+what+': '+apart.toFixed(3));};
   kick.mute=true;await compare('a muted channel');kick.mute=false;
   for(const s of row)s.on=!s.on;await compare('other steps');
   Project.channels.reverse();await compare('other rows');Project.channels.reverse();
   addChannel('synth',other);Project.channels.at(-1).volume=0;await compare('a clone');
   Project.channels=Project.channels.filter(c=>c!==kick&&c!==other);await compare('deleted channels');
  }
  assert(!wrong.length,wrong.join(' | '));
 });
 await test('Phase 26.3 · W22 an open hat played by hand is cut by a closed hat that is already scheduled',async()=>{
  await song([{type:'open',set:{decay:1}},{type:'closed',steps:[0,2,4,6]}]);
  const [open,closed]=Project.channels;await engine.play();
  try{
   let next;await until(()=>next=[...engine.voices].find(v=>v.channel.id===closed.id&&!v.cancelled&&v.start>engine.ctx.currentTime+.03),'a closed hat to come');
   const now=engine.ctx.currentTime,voice=engine.instruments.get(open.id).trigger(60,1,now,undefined,true);
   assert(voice.start<next.start,'the closed hat came first');
   assert(voice.chokedAt===next.start,'the open hat is cut at '+voice.chokedAt+', the closed hat plays at '+next.start);
  }finally{engine.halt();}
 });
 await test('Phase 27.1 · W26 an 808 or a Mono key of Hexa Synth played by hand is cut by the next one that is already scheduled',async()=>{
  const wrong=[];
  for(const [name,channel] of [['808',{type:'bass',set:{decay:1},steps:[0,2,4,6]}],['Hexa Synth',{type:'hexa',set:{monoKey:'On'},steps:[0,2,4,6]}]]){
   await song([channel]);const [c]=Project.channels;await engine.play();
   try{
    let next;await until(()=>next=[...engine.voices].filter(v=>v.channel.id===c.id&&!v.cancelled&&v.start>engine.ctx.currentTime+.03).sort((a,b)=>a.start-b.start)[0],name+' to come');
    const voice=engine.instruments.get(c.id).trigger(60,1,engine.ctx.currentTime,undefined,true);
    if(voice.chokedAt!==next.start)wrong.push(name+' is cut at '+voice.chokedAt+', the next one plays at '+next.start);
   }finally{engine.halt();}
  }
  assert(!wrong.length,wrong.join(' | '));
 });
}
