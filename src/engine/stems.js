// Every channel as a file of its own. The whole song plays for each of them, but only one channel is wired to the
// mixer. So a closed hat still ends the open one, and a kick still ducks the bass, although nobody hears them.
import * as limits from '../core/limits.js';
import {stepDraw} from '../core/math.js';
import {Project,byId} from '../core/project.js';
import {capabilities} from '../core/registry.js';
import {scoreEvents,songScore,timeline} from '../core/clips.js';
import {ZIP_LIMIT,crc32,zipParts} from '../core/zip.js';
import {engine} from './audio-engine.js';
import {checkExport,encodeWav,lastSound,renderAudio,renderSeconds,wavHeader,yieldUI} from './export.js';

// What sounds in this range: channels in the order of the rows, then tracks with audio clips. A Layer sends what its
// targets play through its own channel, so it has a file too.
export function stemList(scope){
 const frames=timeline(scope),origin=frames.origin||0,channels=new Set(),tracks=new Set();
 const sounds=c=>{const {targets}=capabilities(c);return !!engine.buses.get(c.id)?.audible&&(!targets||c.targets.map(byId).some(t=>t&&capabilities(t).layerable&&!t.mute));};
 const open=Project.channels.filter(sounds);
 for(const {pos,pattern,i,channel,note,audio,clip} of frames.clips?songScore(frames):scoreEvents(frames)){
  if(audio)tracks.add(audio.track);
  else if(note){if(note.velocity>0)channels.add(channel.id);}
  else if(pattern)for(const c of open){const step=pattern.tracks[c.id][i];if(step.on&&step.velocity&&!(step.chance<1&&stepDraw(origin+pos,pattern,clip,c,i)>=step.chance))channels.add(c.id);}
 }
 return [...open.filter(c=>channels.has(c.id)).map(c=>({name:c.name,channel:c.id})),
  ...[...tracks].sort((a,b)=>a-b).map(track=>({name:Project.playlist.tracks[track].name,track}))];
}
const bytesOf=(seconds,bits)=>Math.round(seconds*engine.ctx.sampleRate)*bits/4+44;
// How large the zip becomes at most.
export const stemsSize=(count,seconds,bits)=>count*(bytesOf(seconds,bits)+2*limits.FILE_NAME);
// Firefox gives each a thread of its own, so a few at a time are faster there. Chrome and Edge have one for all.
export const stemHands=()=>typeof OfflineAudioContext.prototype.suspend==='function'?1:Math.max(1,Math.min(limits.STEMS_AT_ONCE,(navigator.hardwareConcurrency||2)>>1));
// Each file is made with the longest end there may be, and all are cut to one length once the last is known.
export async function renderStems({scope,tail,auto,bits,nameOf,signal},progress=()=>{}){
 const list=stemList(scope),job={signal},range=renderSeconds(scope),most=auto?limits.TAIL_SECONDS:tail,made=[],loud=[];
 if(!list.length)throw new Error('Nothing sounds in this range, so there is no file to make.');
 if(stemsSize(list.length,range+most,bits)>ZIP_LIMIT)throw new Error('These files need more than the 4 GB that a zip file can hold. Choose a shorter loop region or 16-bit PCM.');
 let length=0,rate=0,next=0,ready=0,failed=null;
 const parts=list.map(()=>0),stop=new AbortController(),end=()=>stop.abort();signal.addEventListener('abort',end,{once:true});if(signal.aborted)end();
 const make=async i=>{
  const only=list[i],step=n=>{parts[i]=Math.max(parts[i],n);progress(parts.reduce((a,x)=>a+x,0)/(list.length+.2),ready+' of '+list.length+' files ready');},one={signal:stop.signal,bits,parts:[],only};
  const audio=await renderAudio(scope,most,step,one),last=auto?lastSound(audio,range):audio.length;
  let peak=0;for(const side of [0,1])for(const x of audio.getChannelData(side)){const a=Math.abs(x);if(a>peak)peak=a;}
  if(peak>1)loud.push(i);
  length=Math.max(length,last);rate=audio.sampleRate;made[i]={name:nameOf(only.name,i),wav:await encodeWav(audio,bits,step,one)};one.parts.length=0;ready++;step(1);
 };
 const work=async()=>{while(next<list.length&&!failed)try{await make(next++);}catch(error){failed??=error;end();}};
 await Promise.all(Array.from({length:stemHands()},work));signal.removeEventListener('abort',end);checkExport(job);if(failed)throw failed;

 const header=wavHeader(length,rate,bits),size=length*bits/4,files=[],pieces=[];
 for(const [i,{name,wav}] of made.entries()){
  const sound=wav.slice(header.byteLength,header.byteLength+size);let crc=crc32(new Uint8Array(header));
  for(let at=0;at<size;at+=limits.ZIP_PIECE){
   crc=crc32(new Uint8Array(await sound.slice(at,at+limits.ZIP_PIECE).arrayBuffer()),crc);
   progress((list.length+.2*(i+Math.min(1,(at+limits.ZIP_PIECE)/size))/list.length)/(list.length+.2),'Packing '+name);await yieldUI();checkExport(job);
  }
  files.push({name,size:header.byteLength+size,crc});pieces.push([header,sound]);
 }
 const {heads,tail:rest}=zipParts(files);
 return {blob:new Blob([...pieces.flatMap((p,i)=>[heads[i],...p]),...rest],{type:'application/zip'}),files,loud:loud.sort((a,b)=>a-b).map(i=>list[i].name),seconds:length/rate,rate,added:length/rate-range,most:auto&&length===Math.round((range+most)*rate)};
}
