// Writes a Standard MIDI file. Which notes a song plays is worked out in engine/export.js, midi-file.js reads files.
// Events are [tick, bytes]. At one tick an end comes before a start, and names and tempo before both.
const text=(kind,said)=>{const bytes=[...new TextEncoder().encode(said)];return [255,kind,...size(bytes.length),...bytes];};
function size(n){
 const bytes=[n&127];
 while((n>>>=7)>0)bytes.unshift(128|(n&127));
 return bytes;
}
const order=([status])=>status===255?0:status;
export const trackName=name=>text(3,name);
export function songTime({tempo,numerator,denominator}){
 const us=Math.round(60000000/tempo);
 return [[0,[255,81,3,us>>16,us>>8&255,us&255]],[0,[255,88,4,numerator,Math.log2(denominator),24,8]]];
}
export const midiNote=(channel,key,start,end,velocity)=>[[start,[0x90|channel,key,velocity]],[end,[0x80|channel,key,0]]];
// `division` counts the ticks of a quarter note. Every track ends at `end`.
export function midiBytes(tracks,{type,division,end}){
 const parts=[[77,84,104,100,0,0,0,6,0,type,tracks.length>>8,tracks.length&255,division>>8,division&255]];
 for(const events of tracks){
  const out=[];let now=0;
  for(const [tick,bytes] of [...events].sort((a,b)=>a[0]-b[0]||order(a[1])-order(b[1]))){out.push(...size(tick-now),...bytes);now=tick;}
  out.push(...size(Math.max(now,end)-now),255,47,0);
  const n=out.length;parts.push([77,84,114,107,n>>>24,n>>>16&255,n>>>8&255,n&255],out);
 }
 const file=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;
 for(const p of parts){file.set(p,at);at+=p.length;}
 return file;
}
