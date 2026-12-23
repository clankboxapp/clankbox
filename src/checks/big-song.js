import {createProject,makeChannel,makePattern,patternClip} from '../core/project.js';

// 16 tracks, 32 channels, eight patterns of 256 steps and 5,000 notes. Half of the
// channels hold steps. Two clips sound at a time, and another pattern comes every
// two bars.
export function bigSong(){
 let seed=281;const random=()=>(seed=seed*48271%2147483647)/2147483647;
 const p=createProject(true),kinds=['kick','snare','clap','closed','open','tom','perc','bass'];
 p.channels=[...Array(32).keys()].map(i=>Object.assign(makeChannel(i<16?kinds[i%8]:i%2?'fmDuo':'tripleOsc'),{name:'Part '+(i+1),route:1+i%16,volume:.12}));
 p.patterns=[...Array(8).keys()].map(k=>{
  const pattern=makePattern('Section '+(k+1),p.channels,256);
  p.channels.forEach((c,i)=>{
   if(i<16)pattern.tracks[c.id].forEach((step,j)=>{step.on=random()<.12+.1*((i+k)%3);step.velocity=Math.round(40+60*random())/100;});
   else for(let j=0;j<(i%16<1?54:38+(i%2));j++)pattern.notes[c.id].push({id:k*2000+i*60+j+1000000,start:Math.floor(random()*254),length:1+Math.floor(random()*2),key:40+Math.floor(random()*36),velocity:.5+.5*random(),pan:0});
  });
  return pattern;
 });
 p.playlist.clips=[...Array(64).keys()].map(i=>({...patternClip(p.patterns[i*3%8],i%16,Math.floor(i/2)*32),length:32,offset:32*(i%8)}));
 p.pattern=p.patterns[0].id;p.tempo=140;p.mode='song';p.loop=true;return p;
}
