// A voice that was recorded while the song played: where it belongs in the Timeline, and its file.
// All times are seconds on the clock of the audio thread.
import {VOICE_KEEP,VOICE_LEAD,VOICE_LEAST,VOICE_TAKES} from './limits.js';

// `began` is when the recording begins, `beat` when step `step` of the Timeline sounded for the browser. What was sung to it
// arrives `late`: the song needs time to reach the ear, and the voice to come back. Straight steps, like every audio clip.
// Too short is only what was too short to hear, by the clock of the sound. If the lateness does not add up, the recording goes
// where it began and says so with `guessed`: no number may throw away what somebody sang.
export function placeVoice({began,beat,step,late,stepSeconds,seconds}){
 const lead=Math.max(0,beat-began);if(!(seconds-lead>=VOICE_LEAST))return null;
 let offset=beat+late-began,start=step;
 // Switched on in the middle of the song: the clip begins with the first moment that was recorded.
 if(offset<0){start-=offset/stepSeconds;offset=0;}
 const length=seconds-offset;
 return length>=VOICE_LEAST?{start,offset,length}:{start:step,offset:lead,length:seconds-lead,guessed:true};
}
// The chosen track if it is free from there on, else the first one that is empty, else the chosen one all the same.
export function trackFor(chosen,start,playlist,spanOf){
 const free=(t,from)=>playlist.clips.every(c=>c.track!==t||c.start+spanOf(c)<=from+1e-6);
 if(free(chosen,start))return chosen;
 const empty=playlist.tracks.findIndex((_,t)=>free(t,0));return empty<0?chosen:empty;
}
// The part of a recording that begins at a moment, in seconds from its start. Silence where nothing was recorded.
export function cut(sound,rate,from,frames){
 const out=new Float32Array(frames),at=Math.round(from*rate),first=Math.max(0,-at),last=Math.min(frames,sound.length-at);
 if(last>first)out.set(sound.subarray(at+first,at+last),first);return out;
}
// Every round of a loop as a take of its own. `zero` is when the first round began or would have begun, in seconds from the
// start of the recording. All takes have the same length and the same beginning, so one can stand in for another.
export function cutRounds({sound,rate,zero,round}){
 const end=sound.length/rate,takes=[];
 for(let k=0;k<VOICE_TAKES;k++){
  const from=zero+k*round,sung=Math.min(end,from+round)-Math.max(0,from);if(from>=end)break;
  if(sung>=Math.min(VOICE_KEEP,round-1e-3))takes.push({sound:cut(sound,rate,from-VOICE_LEAD,Math.round((round+2*VOICE_LEAD)*rate)),sung,whole:sung>=round-1e-3});
 }
 return takes;
}
// All sounds a clip can choose from. An older version may have linked its sound anew without knowing the list.
// A stretched copy is no take. Its original is.
export const takeOf=clip=>clip.stretch?.from??clip.sampleId;
export const takesOf=clip=>clip.takes?.includes(takeOf(clip))?clip.takes:[...clip.takes??[],takeOf(clip)];

// One channel, 24 bits: quiet singing keeps its detail when somebody turns it up.
// One channel, or a list of them.
export function voiceFile(sound,rate){
 const all=Array.isArray(sound)?sound:[sound],n=all.length,wide=n*3,frames=all[0].length,head=new DataView(new ArrayBuffer(44)),data=new Uint8Array(frames*wide),text=(at,s)=>{for(let i=0;i<s.length;i++)head.setUint8(at+i,s.charCodeAt(i));};
 text(0,'RIFF');head.setUint32(4,36+data.length,true);text(8,'WAVEfmt ');head.setUint32(16,16,true);head.setUint16(20,1,true);head.setUint16(22,n,true);
 head.setUint32(24,rate,true);head.setUint32(28,rate*wide,true);head.setUint16(32,wide,true);head.setUint16(34,24,true);text(36,'data');head.setUint32(40,data.length,true);
 for(let i=0,at=0;i<frames;i++)for(const c of all){const v=Math.max(-1,Math.min(1,c[i])),n=Math.round(v*(v<0?8388608:8388607));data[at++]=n;data[at++]=n>>8;data[at++]=n>>16;}
 return [head.buffer,data];
}
// A sound that was worked on can be louder than full in places, and there a plain WAV would cut it off. Such a sound is kept in
// 32-bit floating point, where nothing is cut and nothing has to be turned down. All others stay plain.
export function soundFile(sound,rate){
 const all=Array.isArray(sound)?sound:[sound];if(!all.some(c=>c.some(v=>Math.abs(v)>1)))return voiceFile(sound,rate);
 const n=all.length,wide=n*4,frames=all[0].length,head=new DataView(new ArrayBuffer(56)),data=new DataView(new ArrayBuffer(frames*wide)),text=(at,s)=>{for(let i=0;i<s.length;i++)head.setUint8(at+i,s.charCodeAt(i));};
 text(0,'RIFF');head.setUint32(4,48+data.byteLength,true);text(8,'WAVEfmt ');head.setUint32(16,16,true);head.setUint16(20,3,true);head.setUint16(22,n,true);
 head.setUint32(24,rate,true);head.setUint32(28,rate*wide,true);head.setUint16(32,wide,true);head.setUint16(34,32,true);text(36,'fact');head.setUint32(40,4,true);head.setUint32(44,frames,true);text(48,'data');head.setUint32(52,data.byteLength,true);
 for(let i=0,at=0;i<frames;i++)for(const c of all){data.setFloat32(at,c[i],true);at+=4;}
 return [head.buffer,data.buffer];
}
// The name of a recording without the number of its take and without what was done to it.
export const plainName=name=>name.replace(/( · Take \d+)?( · Tuned( \d+)?)?$/,'');
// How late sound comes back through the microphone. Ten short sweeps are played, and each is looked for in what was recorded.
export const CLICKS=10,CLICK_GAP=.6;
export function clickSound(rate){const n=Math.round(.008*rate),d=new Float32Array(n);for(let i=0;i<n;i++)d[i]=Math.sin(2*Math.PI*(1500+2500*i/n)*i/rate)*Math.sin(Math.PI*i/n)**2;return d;}
// `first` is where the first sweep was played, in seconds from the start of the recording. Seconds, or null when too few were heard or they disagree.
export function lateBy(sound,rate,first){
 const c=clickSound(rate),found=[];
 for(let i=0;i<CLICKS;i++){
  const from=Math.round((first+i*CLICK_GAP)*rate),span=Math.round(CLICK_GAP*rate);let best=0,where=-1,all=0,n=0;
  for(let k=0;k<span&&from+k+c.length<=sound.length;k+=2){let s=0;for(let j=0;j<c.length;j+=2)s+=c[j]*sound[from+k+j];s=Math.abs(s);all+=s;n++;if(s>best){best=s;where=k;}}
  if(best>8*all/n)found.push(where/rate);
 }
 found.sort((a,b)=>a-b);const middle=found[found.length>>1],same=found.filter(t=>Math.abs(t-middle)<.006);
 return same.length>=.7*CLICKS?middle:null;
}
