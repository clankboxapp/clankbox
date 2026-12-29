// The heart of the slicer, on loops that are made here: known hits at known times.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as limits from '../src/core/limits.js';
import {finish} from '../src/core/pitch.js';
import {addCut,beatsFit,chopLength,chopNotes,cutsByGrid,cutsByHits,findHits,guessLoop,loopAt,moveCut,quietAfter,removeCut,slices} from '../src/core/chop.js';

const rate=48000;
// A bar at 120: kick, hat, snare, hat …, over a quiet bass that never stops.
let seed=7;const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1;};
function loop(places,seconds=2,bass=.03){
 const s=Float32Array.from({length:seconds*rate},(_,i)=>bass*Math.sin(2*Math.PI*55*i/rate));
 for(const [at,kind,level=1] of places)for(let i=0,from=Math.round(at*rate);i<.12*rate&&from+i<s.length;i++){
  const t=i/rate;s[from+i]+=level*(kind==='kick'?.8*Math.sin(2*Math.PI*(50+120*Math.exp(-t*40))*t)*Math.exp(-t*25):kind==='snare'?.5*noise()*Math.exp(-t*35):.25*noise()*Math.exp(-t*90));
 }
 return s;
}
const beat=[[0,'kick'],[.25,'hat'],[.5,'snare'],[.75,'hat'],[1,'kick'],[1.125,'kick',.7],[1.25,'hat'],[1.5,'snare'],[1.75,'hat']];
const near=(cuts,want,far)=>{assert.equal(cuts.length,want.length,cuts.map(c=>c.toFixed(3)).join(' '));want.forEach((w,i)=>assert(Math.abs(cuts[i]-w)<=far,'cut '+i+' at '+cuts[i]+', expected '+w));};

test('Clankbox 1.7 · every hit of a beat is found within 3 ms, and none that is not there',()=>{
 const hits=finish(findHits([loop(beat)],rate));near(cutsByHits(hits,2,.75),beat.map(b=>b[0]),.003);
});
test('Clankbox 1.7 · a hit that is opposite on both sides is found as well',()=>{
 const left=loop(beat,2,0),right=left.map((v,i)=>{const t=i/rate;return beat.some(([at,k])=>k==='hat'&&t>=at&&t<at+.12)?-v:v;});near(cutsByHits(finish(findHits([left,right],rate)),2,.75),beat.map(b=>b[0]),.003);
});
test('Clankbox 1.7 · a cut never takes away the start of a hit',()=>{
 const hits=finish(findHits([loop(beat,2,0)],rate));for(const [at] of beat.slice(1)){const c=cutsByHits(hits,2,.75).find(c=>Math.abs(c-at)<.01);assert(c<=at+1/rate,'cut '+c+' after the hit at '+at);}
});
test('Clankbox 1.7 · less sensitive finds the loud hits only, and more never loses one',()=>{
 const hits=finish(findHits([loop(beat.map(([t,k])=>[t,k,k==='hat'?.12:1]))],rate));let before=[];
 for(let s=0;s<=1;s+=.05){const now=cutsByHits(hits,2,s);for(const c of before)assert(now.includes(c),'lost '+c+' at '+s);before=now;}
 assert(cutsByHits(hits,2,0).length<cutsByHits(hits,2,1).length);
});
test('Clankbox 1.7 · silence and a steady tone have no hits, and too many hits keep the strongest 32',()=>{
 assert.deepEqual(cutsByHits(finish(findHits([new Float32Array(rate)],rate)),1,1),[0]);
 assert.deepEqual(cutsByHits(finish(findHits([loop([],2,.3)],rate)),2,.75),[0]);
 const many=Array.from({length:50},(_,i)=>({at:.1+i*.1,strength:i===49?1:.5+i/200}));const cuts=cutsByHits(many,6,1);assert.equal(cuts.length,limits.PADS);assert(cuts.includes(many[49].at)&&!cuts.includes(many[0].at));
});
test('Clankbox 1.7 · the slices together are the loop again, in stereo and with cuts anywhere',()=>{
 const sound=loop(beat),wide=[sound,sound.map(v=>-.5*v)];
 for(const cuts of [cutsByHits(finish(findHits(wide,rate)),2,.75),cutsByGrid(2,4,4),[0,.0201,.7123456,1.97]]){
  const pieces=slices(wide,rate,cuts,2),sum=wide.map(c=>new Float32Array(c.length));
  pieces.forEach((p,k)=>p.forEach((c,ch)=>{const from=Math.round(cuts[k]*rate);for(let i=0;i<c.length;i++)sum[ch][from+i]+=c[i];}));
  const fade=Math.round(limits.CHOP_FADE*rate);let worst=0;for(let ch=0;ch<2;ch++)for(let i=0;i<sound.length-fade;i++)worst=Math.max(worst,Math.abs(sum[ch][i]-wide[ch][i]));assert(worst<2e-7,'differs by '+worst);
  // Alone none begins or ends with a jump.
  pieces.forEach((p,k)=>{if(k)assert.equal(Math.abs(p[0][0]),0);assert(Math.abs(p[0].at(-1))<.03,'the end of '+k+': '+p[0].at(-1));});
 }
});
test('Clankbox 1.7 · cuts are added, moved and removed without ever crossing',()=>{
 let c=[0,.5,1];assert.deepEqual(addCut(c,.75,2),[0,.5,.75,1]);assert.equal(addCut(c,.505,2),c);assert.equal(addCut(c,1.995,2),c);assert.equal(removeCut(c,0),c);assert.deepEqual(removeCut(c,1),[0,1]);
 assert.equal(moveCut(c,0,.3,2),c);assert.equal(moveCut(c,1,5,2)[1],1-limits.CHOP_LEAST);assert.equal(moveCut(c,1,-5,2)[1],limits.CHOP_LEAST);assert.equal(moveCut(c,2,9,2)[2],2-limits.CHOP_LEAST);
 const full=cutsByGrid(2,8,4);assert.equal(full.length,32);assert.equal(addCut(full,.03,2),full);
});
// Hits at known places, in beats of a tempo, and then a rest that fades.
function song(bpm,beats,places,{rest=0,file=beats*60/bpm+rest}={}){
 const s=loop(places.map(([at,kind,level])=>[at*60/bpm,kind,level]),file,0),from=Math.round(beats*60/bpm*rate);
 if(rest)for(let i=0;from+i<s.length;i++)s[from+i]+=.08*noise()*Math.exp(-7*i/(s.length-from));return s;
}
const groove=beats=>Array.from({length:beats*4},(_,i)=>i).filter(i=>i%2===0||i%16===7||i%16===13).map(i=>[i/4,i%4===2?'hat':i%8===4?'snare':'kick',i%4?.5:1]);
const guess=(sound,tempo)=>{const g=guessLoop([sound],rate,tempo,finish(findHits([sound],rate)));return [g.beats,Math.round(g.bpm*10)/10,g.like,g.fades];};
test('Clankbox 1.7 · the length of a loop is guessed from its hits and the tempo',()=>{
 assert.deepEqual(guess(song(120,4,groove(4)),120),[4,120,true,false]);assert.deepEqual(guess(song(100,8,groove(8)),144),[8,100,false,false]);assert.deepEqual(guess(song(120,12,groove(12)),118),[12,120,false,false]);
 assert.deepEqual(guess(song(174,16,groove(16)),170),[16,174,false,false]);assert.deepEqual(guess(song(125,4,groove(4)),120),[4,125,false,false]);assert.deepEqual(guess(song(120,20,groove(20)),120),[20,120,true,false]);
 // Nothing but silence still has a length that can be chosen, and so has the shortest sound.
 for(const n of [.3,2,59])assert(guessLoop([new Float32Array(n*rate)],rate,120).beats>0,'no length for '+n);
});
test('Clankbox 1.7 · an end that fades out does not count, in the tempo of the song and in another one',()=>{
 for(const rest of [.4,2,3.5])for(const tempo of [144,120,100]){const g=guess(song(144,16,groove(16),{rest}),tempo);assert.deepEqual(g,[16,144,tempo===144,true],rest+' s after 16 beats at 144, in a song at '+tempo+': '+g);}
 // A last bar that is only softer belongs to the loop, and so does a sound that somebody cut off right after its last hit.
 const soft=song(120,16,groove(16).map(([at,k,l])=>[at,k,at>=12?l*.4:l]));assert.deepEqual(guess(soft,120),[16,120,true,false]);
 assert.deepEqual(guess(song(120,8,groove(8),{file:3.9}),120),[8,120,true,false]);
});
test('Clankbox 1.7 · a typed tempo gives whole bars that hold everything but the fading end',()=>{
 const s=[song(144,32,groove(32),{rest:2})],rest=quietAfter(s,rate),seconds=s[0].length/rate;assert.equal(loopAt(seconds,144,rest,4),32);assert.equal(loopAt(seconds,72,rest,4),16);assert.equal(loopAt(.5,120,()=>false,1),1);assert.equal(loopAt(.5,120,()=>false,4),0);
});
test('Clankbox 1.7 · the notes fill the loop exactly',()=>{
 for(const s of [.3,2,7,60])assert(beatsFit(s).length,'nothing offered for '+s);
 const notes=chopNotes([0,.5,1.25],2,4);assert.deepEqual(notes.map(n=>[n.pad,n.start,n.length]),[[0,0,4],[1,4,6],[2,10,6]]);
 assert.deepEqual(cutsByGrid(2,4,1,1.2),[0,.5,1]);assert.equal(chopLength(4),16);assert.equal(chopLength(3),16);assert.equal(chopLength(64),256);
});
