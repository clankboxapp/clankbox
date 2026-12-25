import test from 'node:test';
import assert from 'node:assert/strict';
import {barAfter,barFilled,copyBar} from '../src/core/copy-bar.js';
import {createProject,newStep,pianoNote,toDocument} from '../src/core/project.js';
import {readDocument} from '../src/core/validation.js';

const start=()=>{const p=createProject(true),q=p.patterns[0],[kick]=p.channels,synth=p.channels.find(c=>c.type==='synth');return {p,q,steps:q.tracks[kick.id],notes:q.notes[synth.id],id:synth.id,kick:kick.id};};
const plain=n=>[n.key,n.start,n.length,n.velocity,n.pan];
test('Clankbox 1.1 · a bar is copied to the next with every channel, and the pattern grows for it',()=>{
 const {p,q,steps,notes,id,kick}=start();Object.assign(steps[0],{on:true,velocity:.4,pitch:3,chance:.5});steps[15].on=true;
 // The third one hides behind the end of the pattern and must not come back.
 notes.push(pianoNote(60,0,2,.5,-.3),pianoNote(64,14,6),pianoNote(70,20,1));
 assert.deepEqual(copyBar(q,0,16),{grew:true});assert.equal(q.length,32);
 for(const track of Object.values(q.tracks)){assert.equal(track.length,32);assert.deepEqual(track.slice(16),track.slice(0,16));}
 assert.deepEqual(q.notes[id].map(plain),[[60,0,2,.5,-.3],[64,14,6,.82,0],[60,16,2,.5,-.3],[64,30,6,.82,0]]);
 // Copies, not the same steps: a change in one bar stays there.
 q.tracks[kick][16].velocity=1;assert.equal(q.tracks[kick][0].velocity,.4);
 assert.equal(new Set(p.patterns.flatMap(a=>Object.values(a.notes).flat().map(n=>n.id))).size,4);
 // Two bars become four, the third one filled and the fourth one empty.
 copyBar(q,16,16);assert.equal(q.length,64);assert.equal(q.tracks[kick][32].velocity,1);assert(q.tracks[kick].slice(48).every(s=>!s.on));
 assert.doesNotThrow(()=>readDocument(JSON.stringify(toDocument(p,'Copied',[]))));
});
test('Clankbox 1.1 · a bar that is copied onto is replaced, and nothing else changes',()=>{
 const {q,steps,notes,id,kick}=start();copyBar(q,0,16);copyBar(q,16,16);const track=q.tracks[kick];track[1].on=true;track[17].on=track[40].on=track[50].on=true;
 q.notes[id]=[pianoNote(50,2,1),pianoNote(51,18,1),pianoNote(52,33,1)];const kept=JSON.stringify([track.slice(0,16),track.slice(32)]);
 assert.deepEqual(copyBar(q,0,16),{grew:false});assert.equal(JSON.stringify([track.slice(0,16),track.slice(32)]),kept);
 assert(track[17].on);assert(!track[18].on);assert.deepEqual(q.notes[id].map(n=>[n.key,n.start]),[[50,2],[52,33],[50,18]]);
});
test('Clankbox 1.1 · short and odd bars are copied too, and the longest pattern stays as it is',()=>{
 const {q,kick}=start();q.tracks[kick][3].on=true;copyBar(q,0,12);assert.equal(q.length,32);assert.deepEqual(q.tracks[kick].flatMap((s,i)=>s.on?[i]:[]),[3,15]);
 for(let from=16;q.length<256;from=q.length-16)copyBar(q,from,16);
 const before=JSON.stringify(q);assert.equal(copyBar(q,240,16),null);assert.equal(JSON.stringify(q),before);
});
test('Clankbox 1.1 · a bar with something in it is known, and a copy can go behind the last one',()=>{
 const {q}=start(),id=Object.keys(q.tracks)[0],silent=Object.keys(q.tracks)[1];
 for(const track of Object.values(q.tracks)){track.length=0;for(let i=0;i<64;i++)track.push({...newStep(),on:false});}for(const key in q.notes)q.notes[key]=[];q.length=64;
 assert.equal(barAfter(q,16),0);q.tracks[id][3].on=true;q.notes[silent]=[pianoNote(60,17,30)];
 // A note that only sounds on into a bar does not fill it.
 assert.deepEqual([0,16,32,48,64].map(i=>barFilled(q,i,16)),[true,true,false,false,false]);assert.equal(barAfter(q,16),32);
 assert.deepEqual(copyBar(q,0,16,48),{grew:false});assert.equal(q.tracks[id][51].on,true);assert(!barFilled(q,32,16));assert.equal(barAfter(q,16),64);
 assert.deepEqual(copyBar(q,16,16,64),{grew:true});assert.deepEqual(q.notes[silent].map(n=>[n.start,n.length]),[[17,30],[65,30]]);assert.equal(q.length,128);
 q.length=256;for(const track of Object.values(q.tracks))while(track.length<256)track.push(newStep());q.tracks[id][255].on=true;assert.equal(barAfter(q,16),null);
});
