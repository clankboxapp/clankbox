// Where a recorded voice belongs in the Timeline, and its file.
import test from 'node:test';
import assert from 'node:assert/strict';
import {alignSplits,splitAt} from '../src/core/clips.js';
import {createProject,relinkSounds,sampleRefs,toDocument} from '../src/core/project.js';
import {readDocument} from '../src/core/validation.js';
import {CLICKS,CLICK_GAP,clickSound,cut,cutRounds,lateBy,placeVoice,plainName,soundFile,takesOf,trackFor,voiceFile} from '../src/core/voice-take.js';

const near=(a,b,what)=>assert(Math.abs(a-b)<1e-9,what+': '+a+' and not '+b);
// The song time in seconds at which a moment of the recording plays once it lies in the Timeline.
const heardAt=(place,stepSeconds,moment)=>place.start*stepSeconds+moment-place.offset;
test('Clankbox 1.6 · what was sung to a beat lies on that beat, with a count-in, from the middle, and however late it arrives',()=>{
 for(const late of [0,.012,.09,.25,-.03])for(const [began,beat,step] of [[10,12,0],[10,12,64],[10,10.4,7.5],[10,10,32],[10,9.2,100]]){
  const stepSeconds=.125,place=placeVoice({began,beat,step,late,stepSeconds,seconds:20});
  assert(place.offset>=0);near(place.length,20-place.offset,'the length');
  // Sung to the beat eight steps later: it was recorded at that time, and late.
  near(heardAt(place,stepSeconds,beat+1+late-began),step*stepSeconds+1,[late,began,beat,step].join());
 }
 assert.equal(placeVoice({began:0,beat:5,step:0,late:0,stepSeconds:.1,seconds:5.05}),null,'only the count-in');
});
test('Clankbox 1.6 · the voice goes to the chosen track, or to an empty one when something lies there',()=>{
 const span=c=>c.length,list=clips=>({tracks:Array.from({length:4},()=>({})),clips});
 assert.equal(trackFor(2,16,list([{track:2,start:0,length:16}]),span),2);assert.equal(trackFor(0,8,list([{track:0,start:0,length:16},{track:1,start:0,length:4}]),span),2);
 assert.equal(trackFor(1,0,list([0,1,2,3].map(track=>({track,start:0,length:9}))),span),1);
});
test('Clankbox 1.6 · the file of a voice is a plain WAV with one channel and 24 bits',()=>{
 const [head,data]=voiceFile(Float32Array.of(0,1,-1,.5,-.5,2,-2,1e-6),48000),h=Buffer.from(head),v=i=>Buffer.from(data).readIntLE(i*3,3);
 assert.equal(h.toString('latin1',0,4)+h.toString('latin1',8,16)+h.toString('latin1',36,40),'RIFFWAVEfmt data');
 assert.deepEqual([h.readUInt32LE(4),h.readUInt16LE(20),h.readUInt16LE(22),h.readUInt32LE(24),h.readUInt32LE(28),h.readUInt16LE(32),h.readUInt16LE(34),h.readUInt32LE(40)],[36+24,1,1,48000,144000,3,24,24]);
 assert.deepEqual([0,1,2,3,4,5,6,7].map(v),[0,8388607,-8388608,4194304,-4194304,8388607,-8388608,8]);
});
test('Clankbox 1.6 · Measure finds how late the sound comes back through noise and an echo, and says nothing when it is not sure',()=>{
 const rate=48000,c=clickSound(rate);let z=5;const noise=()=>{z=Math.imul(z,1664525)+1013904223|0;return z/2147483648;};
 const heard=(late,level,hiss,count=CLICKS)=>{const d=new Float32Array(rate*7);for(let i=0;i<d.length;i++)d[i]=noise()*hiss;for(let i=0;i<count;i++)for(const [more,part] of [[0,1],[.011,-.5]]){const at=Math.round((.4+i*CLICK_GAP+late+more)*rate);for(let j=0;j<c.length;j++)d[at+j]+=c[j]*level*part;}return d;};
 for(const late of [.004,.048,.2,.41]){const got=lateBy(heard(late,.05,.01),rate,.4);assert(Math.abs(got-late)<.0005,late+' found as '+got);}
 assert.equal(lateBy(heard(.05,0,.01),rate,.4),null,'only noise');assert.equal(lateBy(heard(.05,.05,.01,4),rate,.4),null,'four clicks of ten');assert.equal(lateBy(new Float32Array(rate*7),rate,.4),null,'silence');
});
test('Clankbox 1.6 · every round of a loop becomes a take that begins alike, also when it was joined in the middle or stopped early',()=>{
 const rate=1000,round=4,ramp=n=>Float32Array.from({length:n},(_,i)=>i+1);
 for(const [zero,seconds,expect] of [[1.25,14,[[4,true],[4,true],[4,true]]],[1.25,11.4,[[4,true],[4,true],[2.15,false]]],[1.25,9.9,[[4,true],[4,true]]],[-2.5,6,[[1.5,false],[4,true]]],[-3.4,5,[[4,true]]]]){
  const sound=ramp(seconds*rate),takes=cutRounds({sound,rate,zero,round});
  assert.deepEqual(takes.map(t=>[Math.round(t.sung*1000)/1000,t.whole]),expect,zero+' '+seconds);
  for(const t of takes){assert.equal(t.sound.length,(round+1)*rate);}
  // Half a second into each take is where its round began.
  const skipped=zero===-3.4?1:0;takes.forEach((t,k)=>{const at=Math.round((zero+(k+skipped)*round)*rate);if(at>=0)assert.equal(t.sound[500],at+1);else assert.equal(t.sound[500],0);});
 }
 assert.equal(cutRounds({sound:ramp(100000),rate,zero:0,round:.5}).length,16,'the most takes');
 assert.deepEqual([...cut(ramp(4),1,-2,8)],[0,0,1,2,3,4,0,0]);assert.deepEqual([...cut(ramp(4),1,9,2)],[0,0]);assert.deepEqual([...cut(ramp(4),1,1,2)],[2,3]);
});
test('Clankbox 1.6 · the takes of a clip are sounds of the song, are linked anew with it, and a wrong list is refused',()=>{
 const p=createProject(true);p.playlist.clips=[{id:9001,type:'audio',track:0,start:0,offset:.5,length:4,sampleId:'b',name:'B',syncTempo:false,sourceBpm:120,takes:['a','b','c']}];
 const refs=sampleRefs(p);assert(['a','b','c'].every(id=>refs.has(id)));
 const doc=()=>JSON.parse(JSON.stringify(toDocument(p,'Takes',[])));assert.deepEqual(readDocument(JSON.stringify(doc())).project.playlist.clips[0].takes,['a','b','c']);
 for(const wrong of ['a',[1],[''],Array(65).fill('a'),{a:1}]){const d=doc();d.project.playlist.clips[0].takes=wrong;assert.throws(()=>readDocument(JSON.stringify(d)),/clip 9001/,JSON.stringify(wrong));}
 relinkSounds(p,new Map([['a','z'],['b','y'],['c','y']]));assert.deepEqual([p.playlist.clips[0].sampleId,p.playlist.clips[0].takes],['y',['z','y']]);
 // An older version linked the chosen sound anew and kept the list as it was.
 assert.deepEqual(takesOf({sampleId:'n',takes:['a','b']}),['a','b','n']);assert.deepEqual(takesOf({sampleId:'n'}),['n']);
});
test('Clankbox 1.6 · pieces of a split recording stay together at a new tempo, also with another take in one of them',()=>{
 const p=createProject(true);p.tempo=120;const clip={id:9001,type:'audio',track:0,start:0,offset:0,length:4,sampleId:'a',name:'A',syncTempo:false,sourceBpm:120,takes:['a','b']};p.playlist.clips=[clip];
 const right=splitAt(clip,16,p);Object.assign(right,{sampleId:'b',name:'B'});assert.deepEqual(alignSplits(p.playlist.clips,60),[]);assert.equal(right.follow,9001);assert.equal(right.start,8);
 right.sampleId='x';right.takes=undefined;assert.equal(alignSplits(p.playlist.clips,60).length,1,'another sound lets go');
});
test('Clankbox 1.6 · a recording with two sides keeps both, and names lose only what Clankbox added',()=>{
 const [head,data]=voiceFile([Float32Array.of(.5,0),Float32Array.of(-.5,1)],44100),h=Buffer.from(head),d=Buffer.from(data);
 assert.deepEqual([h.readUInt16LE(22),h.readUInt32LE(24),h.readUInt32LE(28),h.readUInt16LE(32),h.readUInt32LE(40),h.readUInt32LE(4)],[2,44100,264600,6,12,48]);assert.deepEqual([0,1,2,3].map(i=>d.readIntLE(i*3,3)),[4194304,-4194304,0,8388607]);
 for(const [name,plain] of [['Voice 1','Voice 1'],['Voice 1 · Take 3','Voice 1'],['Voice 1 · Take 3 · Tuned 2','Voice 1'],['Voice 1 · Tuned','Voice 1'],['Tuned drums','Tuned drums']])assert.equal(plainName(name),plain);
});
test('Clankbox 1.7 · a sound louder than full is kept whole in floating point, and any other as before',()=>{
 const quiet=[Float32Array.of(.5,0),Float32Array.of(-1,1)];assert.deepEqual(soundFile(quiet,44100),voiceFile(quiet,44100));
 const [head,data]=soundFile([Float32Array.of(.5,1.25),Float32Array.of(-1.5,0)],44100),h=Buffer.from(head),d=Buffer.from(data);
 assert.equal(h.toString('latin1',0,4)+h.toString('latin1',8,16)+h.toString('latin1',36,40)+h.toString('latin1',48,52),'RIFFWAVEfmt factdata');
 assert.deepEqual([h.readUInt32LE(4),h.readUInt16LE(20),h.readUInt16LE(22),h.readUInt32LE(24),h.readUInt32LE(28),h.readUInt16LE(32),h.readUInt16LE(34),h.readUInt32LE(44),h.readUInt32LE(52)],[48+16,3,2,44100,352800,8,32,2,16]);
 assert.deepEqual([0,4,8,12].map(i=>d.readFloatLE(i)),[.5,-1.5,1.25,0]);
});
