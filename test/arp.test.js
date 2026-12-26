import test from 'node:test';import assert from 'node:assert/strict';
import {ARP_MODES,ARP_RATES,arpHits,hitNote,newArp,validArp} from '../src/core/arp.js';

let id=0;const note=(key,start,length,velocity=.8)=>({id:++id,key,start,length,velocity,pan:0}),arp=(changes={})=>({...newArp(),on:true,...changes});
const keys=(notes,a,length=16)=>arpHits(notes,length,a).map(h=>h.note.key+12*h.octave),times=(notes,a,length=16)=>arpHits(notes,length,a).map(h=>Number(h.start.toFixed(4)));
const chord=()=>[note(64,0,8),note(60,0,8),note(67,0,8)];
test('Clankbox 1.4 · the arpeggiator goes up, down, both ways, as played, and as a chord, over octaves',()=>{
 assert.deepEqual(keys(chord(),arp()),[60,64,67,60,64,67,60,64]);assert.deepEqual(times(chord(),arp()),[0,1,2,3,4,5,6,7]);
 assert.deepEqual(keys(chord(),arp({mode:'Down'})),[67,64,60,67,64,60,67,64]);assert.deepEqual(keys(chord(),arp({mode:'Up and down'})),[60,64,67,64,60,64,67,64]);
 assert.deepEqual(keys(chord(),arp({octaves:2})),[60,64,67,72,76,79,60,64]);assert.deepEqual(keys(chord(),arp({mode:'Down',octaves:2})).slice(0,6),[79,76,72,67,64,60]);
 assert.deepEqual(keys([note(67,0,8),note(60,.1,7.9),note(64,.2,7.8)],arp({mode:'As played'})).slice(0,4),[67,60,64,67]);
 assert.deepEqual(keys(chord(),arp({mode:'Chord',rate:'1/4',octaves:2})),[60,64,67,72,76,79]);
 // One note is repeated, and two notes on one key are one. Above the highest key nothing is played.
 assert.deepEqual(keys([note(60,0,4)],arp()),[60,60,60,60]);assert.deepEqual(keys([note(60,0,4),note(60,0,4),note(62,0,4)],arp()),[60,62,60,62]);assert.deepEqual(keys([note(120,0,4)],arp({octaves:4})),[120,120,120,120]);
 assert.deepEqual(keys([note(60,0,4),note(64,0,4)],arp({mode:'Up and down'})),[60,64,60,64]);
});
test('Clankbox 1.4 · the arpeggiator keeps time: every rate, gate and swing, and no note rings past its chord',()=>{
 for(const [rate,steps] of Object.entries(ARP_RATES))for(const swing of [0,.5,1])for(const gate of [.05,.6,1]){
  const hits=arpHits([note(60,2,12)],16,arp({rate,swing,gate}));
  hits.forEach((h,k)=>{const at=2+k*steps+(k%2)*steps*swing/2,long=gate*steps*(1+(k%2?-1:1)*swing/2);assert(Math.abs(h.start-at)<1e-9,rate);assert(Math.abs(h.length-Math.max(1/48,Math.min(14-at,long)))<1e-9,rate+' '+swing+' '+gate+' '+h.length);});
  assert(hits.length>=Math.floor(12/steps)-1&&hits.length<=Math.ceil(12/steps));
 }
 // Two chords that touch or overlap a little: the second begins its own count, at its own start.
 for(const over of [0,.2])assert.deepEqual(keys([note(60,0,4+over),note(64,0,4+over),note(65,4,4),note(69,4,4)],arp()),[60,64,60,64,65,69,65,69],'over '+over);
 // A chord that somebody played a little apart, and before the beat.
 const loose=[note(60,3.9,4),note(64,3.95,4),note(67,4.05,3.9)];assert.deepEqual(keys(loose,arp()).slice(0,4),[60,64,67,60]);assert.equal(times(loose,arp())[0],3.9);
 // A note that joins comes in at the next turn, and the count goes on. The end of the pattern ends everything.
 assert.deepEqual(keys([note(60,0,8),note(64,0,8),note(67,2,6)],arp()),[60,64,67,60,64,67,60,64]);assert.equal(arpHits([note(60,14,20)],16,arp()).length,2);assert.equal(arpHits([note(60,16,4),note(62,0,4,0)],16,arp()).length,0);
 // Short notes far apart are all heard, also at a slow rate.
 assert.deepEqual(keys([note(60,0,.5),note(62,1,.5),note(64,2,.5)],arp({rate:'1/4'})),[60,62,64]);
});
test('Clankbox 1.4 · Random draws from the place in the song, evenly, and the same every time',()=>{
 const pattern={id:5,notes:{9:chord()}},hits=arpHits(pattern.notes[9],16,arp({mode:'Random',octaves:2})),seen={};assert.equal(hits.length,8);assert.equal(hits[0].among.length,6);
 for(let round=0;round<500;round++)for(const h of hits){const event={...h,pattern,channel:{id:9}},a=hitNote(event,16*round+h.start),b=hitNote(event,16*round+h.start);assert.equal(a.key,b.key);assert(pattern.notes[9].includes(a.note));seen[a.key]=(seen[a.key]??0)+1;}
 assert.deepEqual(Object.keys(seen).map(Number),[60,64,67,72,76,79]);for(const n of Object.values(seen))assert(Math.abs(n/4000-1/6)<.03,JSON.stringify(seen));
});
test('Clankbox 1.4 · settings of the arpeggiator are checked',()=>{
 assert(validArp(newArp()));for(const mode of ARP_MODES)assert(validArp(arp({mode})));
 for(const bad of [null,[],{},{...newArp(),mode:'x'},{...newArp(),rate:'toString'},{...newArp(),octaves:5},{...newArp(),octaves:1.5},{...newArp(),gate:0},{...newArp(),swing:2},{...newArp(),on:1}])assert(!validArp(bad),JSON.stringify(bad));
});
