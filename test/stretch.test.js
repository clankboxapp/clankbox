// Stretching and moving the pitch, on sounds that are made here: tones of known frequency, hits at known times.
import test from 'node:test';
import assert from 'node:assert/strict';
import {finish,findPitch,noteOf} from '../src/core/pitch.js';
import {findHits} from '../src/core/chop.js';
import {WAYS,readAt,remake,stretch} from '../src/core/stretch.js';
import {alone,keepTakes,longOf,originalOf,otherTake,outOfTime,putCopy,takeBack,together} from '../src/core/stretched.js';
import {takesOf} from '../src/core/voice-take.js';
import {createProject,relinkSounds,sampleRefs,toDocument} from '../src/core/project.js';
import {readDocument} from '../src/core/validation.js';
import {fitSong} from '../src/core/fit.js';
import {unknownFields} from '../src/core/format.js';
import {alignSplits,splitAt} from '../src/core/clips.js';

const rate=48000,tones=(list,seconds=2)=>Float32Array.from({length:seconds*rate},(_,i)=>list.reduce((s,f,k)=>s+.12*Math.sin(2*Math.PI*f*i/rate+k),0));
// The level of a frequency in the middle second, found within a quarter of a Hz, against the .12 it was made with, in dB.
function level(sound,want){let best=0;const from=(sound.length>>1)-rate/2;for(let d=-3;d<=3;d++){let re=0,im=0;for(let i=0;i<rate;i++){const w=.5-.5*Math.cos(2*Math.PI*i/rate),p=2*Math.PI*(want+d*.25)*i/rate;re+=sound[from+i]*w*Math.cos(p);im+=sound[from+i]*w*Math.sin(p);}best=Math.max(best,Math.hypot(re,im)/rate*4);}return 20*Math.log10(best/.12);}
let seed=7;const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;};
function beat(times,seconds){const s=new Float32Array(seconds*rate);times.forEach((at,k)=>{for(let i=0,from=Math.round(at*rate);i<.15*rate&&from+i<s.length;i++){const t=i/rate;s[from+i]+=k%2?.4*noise()*Math.exp(-t*50):.7*Math.sin(2*Math.PI*(50+100*Math.exp(-t*40))*t)*Math.exp(-t*20);}});return s;}
// The first sample that is loud near a moment, in seconds from it.
const onset=(s,at)=>{let top=0;const from=Math.round((at-.03)*rate),to=Math.round((at+.03)*rate);for(let i=from;i<to;i++)top=Math.max(top,Math.abs(s[i]));for(let i=from;i<to;i++)if(Math.abs(s[i])>top*.5)return i/rate-at;return 9;};

test('Clankbox 1.7 · a stretched tone keeps its pitch and its level, in both channels',()=>{
 const low=tones([220,277.18,880]),high=tones([440,1318.5]);
 for(const ratio of [.5,.8,1.07,1.5,2]){
  const [l,r]=finish(stretch([low,high],rate,ratio));assert.equal(l.length,Math.round(low.length*ratio));
  for(const [s,f] of [[l,220],[l,277.18],[l,880],[r,440],[r,1318.5]])assert(Math.abs(level(s,f))<1.5,f+' Hz at '+ratio+' × is off by '+level(s,f).toFixed(1)+' dB');
  for(const [s,f] of [[l,440],[r,220]])assert(level(s,f)<-30,f+' Hz went to the other side at '+ratio+' ×: '+level(s,f).toFixed(1)+' dB');
 }
});
test('Clankbox 1.7 · Chords keeps the notes of a low chord apart',()=>{
 const s=tones([110,138.59,164.81]);for(const ratio of [.8,1.25,1.5]){const [o]=finish(stretch([s],rate,ratio,{way:'chords'}));for(const f of [110,138.59,164.81])assert(Math.abs(level(o,f))<.5,f+' Hz at '+ratio+' × is off by '+level(o,f).toFixed(1)+' dB');}
});
test('Clankbox 1.7 · after stretching every hit is where it belongs, once, and as sharp as before',()=>{
 const times=[0,.25,.5,.75,1,1.125,1.25,1.5,1.75],s=beat(times,2),hits=finish(findHits([s],rate));
 for(const ratio of [.7,.9,1.2,1.6]){
  const [o]=finish(stretch([s],rate,ratio,{hits}));
  for(const at of times.slice(1)){assert(Math.abs(onset(o,at*ratio)-onset(s,at))<.002,'the hit at '+at+' comes '+((onset(o,at*ratio)-onset(s,at))*1000).toFixed(1)+' ms late at '+ratio+' ×');
   const peak=(x,t)=>{let p=0;for(let i=Math.round((t-.002)*rate);i<(t+.02)*rate;i++)p=Math.max(p,Math.abs(x[i]));return p;};const share=peak(o,at*ratio)/peak(s,at);assert(share>.8&&share<1.25,'the hit at '+at+' is '+share.toFixed(2)+' as loud at '+ratio+' ×');
   // Before it is only what is left of the hit before, no louder than it is there in the sound itself.
   let there=0;for(let t=.09;t>.024;t-=.004)there=Math.max(there,peak(s,at-t));const early=peak(o,at*ratio-.024);assert(early<there*1.15+.02,'something is heard before the hit at '+at+': '+early.toFixed(2)+', there '+there.toFixed(2)+' at '+ratio+' ×');}
  assert.equal(finish(findHits([o],rate)).filter(h=>h.strength>.3).length,hits.filter(h=>h.strength>.3).length,'other hits at '+ratio+' ×');
 }
});
test('Clankbox 1.7 · the pitch moves and the length stays, and a single voice keeps its colour',()=>{
 const s=tones([330,1000]);for(const pitch of [-12,-5,1,7,12]){const [o]=finish(remake([s],rate,{pitch}));assert.equal(o.length,s.length);for(const f of [330,1000])assert(Math.abs(level(o,f*2**(pitch/12)))<1.5,f+' Hz moved by '+pitch+': '+level(o,f*2**(pitch/12)).toFixed(1)+' dB');}
 // Pulses through two resonances, like a vowel. The note goes up by five, the resonances stay.
 const voice=new Float32Array(2*rate);let a1=0,b1=0,a2=0,b2=0,p=0;const tube=f=>{const r=Math.exp(-Math.PI*90/rate);return [2*r*Math.cos(2*Math.PI*f/rate),-r*r,1-r];},[c1,d1,g1]=tube(700),[c2,d2,g2]=tube(1220);
 for(let i=0;i<voice.length;i++){p+=150/rate;let v=0;if(p>=1){p-=1;v=1;}const y=g1*v*8+c1*a1+d1*b1;b1=a1;a1=y;const z=g2*v*8+c2*a2+d2*b2;b2=a2;a2=z;voice[i]=y+z;}
 const centre=x=>{let sum=0,all=0;for(let f=300;f<3000;f+=25){let re=0,im=0;for(let i=0;i<8192;i++){const w=.5-.5*Math.cos(2*Math.PI*i/8192),q=2*Math.PI*f*i/rate;re+=x[rate+i]*w*Math.cos(q);im+=x[rate+i]*w*Math.sin(q);}const m=re*re+im*im;sum+=m*f;all+=m;}return sum/all;};
 const [kept]=finish(remake([voice],rate,{pitch:5,way:'voice'})),[plain]=finish(remake([voice],rate,{pitch:5})),middle=x=>noteOf([...finish(findPitch(x,rate))].filter(Boolean).sort((a,b)=>a-b).at(x.length/rate*100|0)??1);
 for(const x of [kept,plain])assert(Math.abs(middle(x)-middle(voice)-5)<.1,'the note moved by '+(middle(x)-middle(voice)));
 assert(Math.abs(centre(kept)/centre(voice)-1)<.08&&centre(plain)/centre(voice)>1.2,'the colour: '+[voice,kept,plain].map(x=>centre(x).toFixed(0)));
});
test('Clankbox 1.7 · silence, one sample and no change come through, and nothing is ever broken',()=>{
 const s=beat([0,.3],1);assert.deepEqual(finish(stretch([s],rate,1))[0],s);
 for(const way of WAYS)for(const n of [1,100,5000]){const o=finish(remake([Float32Array.from({length:n},noise),new Float32Array(n)],rate,{ratio:1.3,pitch:2,way,hits:[{at:0,strength:1},{at:n/rate/2,strength:1}]}));assert.equal(o[0].length,Math.round(n*1.3));assert(o.every(c=>c.every(Number.isFinite)),way+' '+n);assert(o[1].every(v=>Math.abs(v)<1e-6),'the silent side is heard');}
 const [half]=finish(readAt([tones([440])],2,rate));assert(Math.abs(level(half,880))<.1);
});
test('Clankbox 1.7 · a stretched clip knows its original: it goes back to it, and a new copy never comes from a copy',()=>{
 const p=createProject(true);p.tempo=120;const clip={id:9001,type:'audio',track:0,start:0,offset:.5,length:3,sampleId:'a',name:'A',syncTempo:false,sourceBpm:100,takes:['a','b']};p.playlist.clips=[clip];
 const right=splitAt(clip,8,p),was=JSON.stringify(p.playlist.clips),all=together(right,[],p.playlist.clips,true);assert.equal(all.length,2,'both pieces of a split');assert.equal(together(clip,[{...clip,id:1,sampleId:'c',takes:undefined}],p.playlist.clips,true).length,2);assert.deepEqual(together(right,[],p.playlist.clips),[right],'only the chosen piece');
 for(const c of all)putCopy(c,{id:'copy',name:'A · 120 BPM',duration:4},{from:'a',speed:1.2,tempo:100,pitch:0,way:'beat'});
 assert(Math.abs(clip.offset-.5/1.2)<1e-9&&Math.abs(clip.offset+clip.length-right.offset)<1e-9&&clip.sourceBpm===120,'the parts');assert.deepEqual(originalOf(clip),{id:'a',offset:.5,length:1});assert.deepEqual(takesOf(clip),['a','b']);
 assert.equal(outOfTime(p.playlist.clips,120).length,0);assert.equal(outOfTime(p.playlist.clips,90).length,2);
 assert.deepEqual([...sampleRefs(p)].filter(id=>'a b copy'.includes(id)).sort(),['a','b','copy']);
 // From one tempo to the next and back, and the original has its old place.
 for(const speed of [.9,1.7,1])for(const c of all)putCopy(c,{id:'x'+speed,name:'x',duration:9},{from:'a',speed,tempo:100,pitch:3,way:'beat'});assert.equal(clip.sampleId,'x1');
 for(const c of all)takeBack(c,'A');for(const c of all){c.offset=Math.round(c.offset*1e9)/1e9;c.length=Math.round(c.length*1e9)/1e9;}assert.equal(JSON.stringify(p.playlist.clips),was);
 putCopy(clip,{id:'copy',name:'c',duration:4},{from:'a',speed:.5,pitch:0,way:'chords'});assert.equal(outOfTime([clip],90).length,0,'a free speed follows no tempo');otherTake(clip,'b',id=>id);assert(!clip.stretch&&clip.sampleId==='b'&&Math.abs(clip.offset-.5)<1e-9);
});
// Seconds of the song that a clip takes, at 120 BPM: a step is an eighth of a second.
const near=(a,b,what)=>assert(Math.abs(a-b)<1e-9,what+': '+a+' and not '+b);
test('Clankbox 1.7 · every take keeps its own timing: a stretched one comes back stretched, and one sung to it fills what was sung',()=>{
 const name=id=>'the '+id,clip={id:9001,type:'audio',track:0,start:4,offset:.5,length:3.45,sampleId:'a',name:'the a',syncTempo:false,sourceBpm:120,takes:['a','b']},plain=structuredClone(clip),done={from:'a',speed:.5,pitch:2,way:'voice'};
 putCopy(clip,{id:'copy',name:'the copy',duration:9},done);const slow=structuredClone(clip);near(clip.length,6.9,'stretched');
 otherTake(clip,'b',name);assert.deepEqual([clip.sampleId,clip.name,clip.stretch],['b','the b',undefined]);near(clip.length,3.45,'take 2');near(clip.offset,.5,'take 2 begins');
 otherTake(clip,'a',name);assert.deepEqual(clip,slow,'take 1 again');
 // Take 3 is sung to the stretched one, so it is as long as that.
 clip.takes=['a','b','c'];otherTake(clip,'c',name,longOf(clip));near(clip.length,6.9,'what was sung');near(clip.offset,1,'its beginning');assert(!clip.stretch);
 // Cut in two while it plays, each piece is still the same part of every take.
 const p=createProject(true);p.tempo=120;p.playlist.clips=[clip];const right=splitAt(clip,4+3*8,p);near(right.length,3.9,'the right piece');
 for(const c of [clip,right])otherTake(c,'a',name);near(clip.length+right.length,6.9,'both pieces stretched again');near(right.offset,clip.offset+clip.length,'no gap in the sound');assert.equal(right.stretch.speed,.5);
 for(const c of [clip,right])otherTake(c,'b',name);near(clip.length+right.length,3.45,'both pieces of the plain one');near(right.offset,clip.offset+clip.length,'no gap in it');
 for(const c of [clip,right])otherTake(c,'c',name);near(clip.length+right.length,6.9,'and of what was sung');
 // A take that is stretched after it was sung to a stretched one.
 putCopy(clip,{id:'more',name:'more',duration:99},{from:'c',speed:.5,pitch:0,way:'beat'});near(longOf(clip),4,'twice twice');const long=clip.length;otherTake(clip,'b',name);near(clip.length,long/4,'plain');otherTake(clip,'c',name);near(clip.length,long,'back');assert.equal(clip.sampleId,'more');
 keepTakes(clip,['b','c']);assert.deepEqual(clip.timing,[{take:'c',long:2}]);keepTakes(clip,['c']);assert(!clip.takes&&!clip.timing);assert.deepEqual(Object.keys(plain).filter(k=>!(k in clip)),['takes']);
});
test('Clankbox 1.7 · one piece of a split changes, and the others stay where they are',()=>{
 const make=()=>{const p=createProject(true);p.tempo=120;p.playlist.clips=[{id:9001,type:'audio',track:0,start:0,offset:0,length:4,sampleId:'a',name:'A',syncTempo:false,sourceBpm:120}];const right=splitAt(p.playlist.clips[0],16,p);return [p,p.playlist.clips[0],right];},slow=c=>putCopy(c,{id:'copy',name:'c',duration:9},{from:'a',speed:.5,pitch:0,way:'beat'});
 {const [p,left,right]=make(),was=structuredClone(left);alone(p.playlist.clips,[right],()=>slow(right));alignSplits(p.playlist.clips,120);assert.deepEqual(left,was);near(right.start,16,'its start');near(right.length,4,'its length');
  // It still follows the piece before it when the song gets another tempo.
  alignSplits(p.playlist.clips,60);near(right.start,8,'at half the tempo');}
 {const [p,left,right]=make(),{follow,...was}=right;alone(p.playlist.clips,[left],()=>slow(left));alignSplits(p.playlist.clips,120);assert.equal(follow,left.id);assert.deepEqual(right,was);near(left.start,0,'its start');near(left.length,4,'its length');}
 {const [p,left,right]=make();alone(p.playlist.clips,[left],()=>putCopy(left,{id:'copy',name:'c',duration:9},{from:'a',speed:1,pitch:3,way:'beat'}));assert.equal(right.follow,left.id,'only its pitch changed');}
 {const [p,left,right]=make(),all=together(left,[],p.playlist.clips,true);alone(p.playlist.clips,all,()=>all.forEach(slow));alignSplits(p.playlist.clips,120);near(right.start,32,'all pieces stay in a row');}
});
test('Clankbox 1.7 · what a stretched clip remembers is saved, linked anew and checked',()=>{
 const p=createProject(true),good={from:'a',speed:1.2,tempo:100,pitch:-3,way:'beat'};p.playlist.clips=[{id:9001,type:'audio',track:0,start:0,offset:0,length:2,sampleId:'copy',name:'A',syncTempo:false,sourceBpm:120,stretch:good}];
 const doc=(stretch=good)=>{const d=JSON.parse(JSON.stringify(toDocument(p,'Stretched',[])));d.project.playlist.clips[0].stretch=stretch;return JSON.stringify(d);};
 const back=readDocument(doc());assert.deepEqual(back.project.playlist.clips[0].stretch,good);assert.deepEqual(unknownFields(back),[]);
 const free={from:'a',speed:.5,pitch:0,way:'a later one'};assert.deepEqual(readDocument(doc(free)).project.playlist.clips[0].stretch,free);assert.deepEqual(unknownFields(readDocument(doc({...good,more:1}))),['stretch · more']);
 for(const wrong of [1,[],{},{...good,from:''},{...good,speed:0},{...good,speed:3},{...good,pitch:.5},{...good,pitch:13},{...good,tempo:0},{...good,way:7}])assert.throws(()=>readDocument(doc(wrong)),/clip 9001/,JSON.stringify(wrong));
 // A number that rounding left a hair outside is put back before it is saved.
 const hair=structuredClone(p.playlist.clips[0]);hair.stretch.speed=2+1e-10;const q={...p,playlist:{...p.playlist,clips:[hair]}},d=toDocument(q,'Hair',[]);fitSong(d);assert.equal(d.project.playlist.clips[0].stretch.speed,2);
 // What the takes that do not play keep.
 const c=p.playlist.clips[0];c.takes=['a','b','d'];c.timing=[{take:'b',long:2,copy:'e',stretch:{from:'b',speed:.5,pitch:0,way:'beat'}},{take:'d',long:1.2}];const kept=t=>{const d=JSON.parse(JSON.stringify(toDocument(p,'Timing',[])));d.project.playlist.clips[0].timing=t;return JSON.stringify(d);},open=readDocument(kept(c.timing));
 assert.deepEqual(open.project.playlist.clips[0].timing,c.timing);assert.deepEqual(unknownFields(open),[]);assert.deepEqual(unknownFields(readDocument(kept([{take:'b',more:1}]))),['take timing · more']);assert(sampleRefs(p).has('e'),'the copy belongs to the song');
 for(const wrong of [{},[1],[{}],[{take:'b',long:0}],[{take:'b',long:65}],[{take:'b',copy:'e'}],[{take:'b',stretch:good}],[{take:'b',copy:'e',stretch:good}]])assert.throws(()=>readDocument(kept(wrong)),/clip 9001/,JSON.stringify(wrong));
 relinkSounds(p,new Map([['b','y'],['e','x']]));assert.deepEqual(c.timing[0],{take:'y',long:2,copy:'x',stretch:{from:'y',speed:.5,pitch:0,way:'beat'}});assert.deepEqual(c.takes,['a','y','d']);
 relinkSounds(p,new Map([['a','z']]));assert.equal(p.playlist.clips[0].stretch.from,'z');
});
