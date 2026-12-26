// The arpeggiator of a channel. The notes in the song stay as they were written: what it makes of them exists only while
// they play, and every way to play them asks here. Beat Grid steps are single hits and stay as they are.
import {MIDI_MAX,MIN_NOTE} from './limits.js';
import {drawFor} from './math.js';

export const ARP_MODES=['Up','Down','Up and down','As played','Random','Chord'],ARP_OCTAVES=4;
// How long one note takes, in steps.
export const ARP_RATES={'1/4':4,'1/8 D':3,'1/4 T':8/3,'1/8':2,'1/8 T':4/3,'1/16':1,'1/16 T':2/3,'1/32':.5};
export const newArp=()=>({on:false,mode:'Up',rate:'1/16',octaves:1,gate:.6,swing:0});
const between=(v,low,high)=>Number.isFinite(v)&&v>=low&&v<=high;
export const validArp=a=>!!a&&typeof a==='object'&&!Array.isArray(a)&&typeof a.on==='boolean'&&ARP_MODES.includes(a.mode)&&Object.hasOwn(ARP_RATES,a.rate)&&
 Number.isInteger(a.octaves)&&between(a.octaves,1,ARP_OCTAVES)&&between(a.gate,.05,1)&&between(a.swing,0,1);
export const arpOf=c=>c.app?.arp?.on?c.app.arp:null;

// What is played from these notes, in order: [note, octaves up] each. Two notes on one key are one.
export function arpOrder(held,{mode,octaves}){
 const keys=new Map();for(const n of mode==='As played'?held.toSorted((a,b)=>a.start-b.start||a.key-b.key):held.toSorted((a,b)=>a.key-b.key))if(!keys.has(n.key))keys.set(n.key,n);
 const up=[];for(let o=0;o<octaves;o++)for(const n of keys.values())if(n.key+12*o<=MIDI_MAX)up.push([n,o]);
 return mode==='Down'?up.reverse():mode==='Up and down'?[...up,...up.slice(1,-1).reverse()]:up;
}
// What sounds at number `count` since the chord began. Random gives all there is to choose from.
export function arpTurn(held,arp,count){
 if(arp.mode==='Chord'){const octave=count%arp.octaves;return arpOrder(held,{...arp,octaves:1}).filter(([n])=>n.key+12*octave<=MIDI_MAX).map(([n])=>[n,octave]);}
 const order=arpOrder(held,arp);return arp.mode==='Random'?order:[order[count%order.length]];
}
// The hits that one pass of a pattern has in place of its notes. The count begins with every chord, so it comes in at
// once also where nobody hit the grid. A chord that a hand let go of a little late does not reach into the next one.
export function arpHits(notes,length,arp){
 const rate=ARP_RATES[arp.rate],late=rate/4,hits=[],all=notes.filter(n=>n.velocity>0&&n.start>=0&&n.start<length).map(n=>({n,start:n.start,end:Math.min(length,n.start+n.length)})).sort((a,b)=>a.start-b.start||a.n.key-b.n.key);
 for(let i=0;i<all.length;){
  const {start}=all[i];let end=all[i].end,j=i+1;while(j<all.length&&(all[j].start<end-late||all[j].start-start<1e-6))end=Math.max(end,all[j++].end);
  const chord=all.slice(i,j),stop=Math.min(end,all[j]?.start??length);let before=[],count=0;i=j;
  for(let k=0;start+k*rate<stop-1e-6;k++){
   const t=start+k*rate,at=t+(k%2)*rate*arp.swing/2;if(at>=stop-1e-6)break;
   const held=chord.filter(x=>x.start<=t+late&&(x.start>=t-1e-6||x.end>t+late)).map(x=>x.n);
   if(!held.some(n=>before.includes(n)))count=0;before=held;if(!held.length)continue;
   const long=Math.max(MIN_NOTE,Math.min(stop-at,arp.gate*rate*(1+(k%2?-1:1)*arp.swing/2))),turn=arpTurn(held,arp,count++);
   if(arp.mode==='Random')hits.push({start:at,length:long,note:turn[0][0],octave:0,among:turn.map(([n,octave])=>[n.id,octave])});
   else for(const [note,octave] of turn)hits.push({start:at,length:long,note,octave});
  }
 }
 return hits;
}
// What a channel plays in one pass of a pattern: its notes, or the hits that the arpeggiator makes of them.
const plain=note=>({start:note.start,length:note.length,note});
export function playedIn(pattern,channel){
 const arp=arpOf(channel),notes=pattern.notes[channel.id];return arp?arpHits(notes,pattern.length,arp):notes.map(plain);
}
// The note and the key that a hit of the score plays. `at` is its place in the song, in steps.
export function hitNote({note,octave=0,among,pattern,clip,channel},at){
 if(among){
  const [id,up]=among[Math.floor(drawFor(Math.round(at*4096),pattern.id,clip?.id||0,channel.id,2)*among.length)];
  note=pattern.notes[channel.id].find(n=>n.id===id)??note;octave=up;
 }
 return {note,key:note.key+12*octave};
}
