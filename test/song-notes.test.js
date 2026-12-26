import test from 'node:test';
import assert from 'node:assert/strict';
import {Project,createProject,makeChannel,makePattern,patternClip,pianoNote} from '../src/core/project.js';
import {splitAt} from '../src/core/clips.js';
import {songNotes,songParts} from '../src/core/song-notes.js';

const timing=()=>({hold:()=>null,stepSeconds:.1,swing:0});
function song(){
 const p=createProject(true),bass=makeChannel('tripleOsc'),kick=makeChannel('kick'),a=makePattern('A',[bass,kick],16),b=makePattern('B',[bass,kick],8);
 a.notes[bass.id]=[pianoNote(60,0,2),pianoNote(64,14,2),pianoNote(67,6,4)];b.notes[bass.id]=[pianoNote(48,0,8)];
 for(const i of [0,4])b.tracks[kick.id][i].on=true;
 p.channels=[bass,kick];p.patterns=[a,b];p.pattern=a.id;p.playlist.clips=[];Object.assign(Project,p);return {bass,kick,a,b,pl:Project.playlist};
}
const list=(c,notes)=>notes.get(c.id).map(n=>[n.start,n.key,n.length]).sort((x,y)=>x[0]-y[0]||x[1]-y[1]);
test('Clankbox 1.3 · the song view has every note where the Timeline plays it: moved, looped, cut and begun in the middle',()=>{
 const {bass,kick,a,b,pl}=song();
 // Twelve steps of A from its step 6, moved to step 3. Two rounds and a half of B on another track.
 pl.clips=[{...patternClip(a,0,3),offset:6,length:12},{...patternClip(b,1,32),length:20}];
 const {notes,length}=songNotes(timing);assert.equal(length,52);
 assert.deepEqual(list(bass,notes),[[3,67,4],[11,64,2],[13,60,2],[32,48,8],[40,48,8],[48,48,4]]);
 assert.deepEqual(list(kick,notes),[32,36,40,44,48].map(t=>[t,60,1]));
 assert(notes.get(bass.id).every(n=>n.pattern.notes[bass.id].some(m=>m.id===n.id&&m.start===n.at)),'a note does not know its place in the pattern');
 assert(notes.get(kick.id).every(n=>n.step&&n.id==='step'+n.at&&n.pattern===b));
});
test('Clankbox 1.3 · a split clip changes no note in the song view until its halves are moved apart, and both halves have a name',()=>{
 const {bass,a,pl}=song();pl.clips=[{...patternClip(a,2,0),length:16}];
 const whole=list(bass,songNotes(timing).notes),right=splitAt(pl.clips[0],8);assert(right);
 let now=songNotes(timing);assert.deepEqual(list(bass,now.notes),whole);
 assert.deepEqual(songParts(now.notes.get(bass.id),4).parts.map(p=>[p.start,p.end,p.row,!!p.quiet]),[[0,8,0,false],[8,16,0,false]]);
 // The held note is cut at the split. Its rest sounds where the right half went, as the score plays it.
 right.start=20;now=songNotes(timing);assert.deepEqual(list(bass,now.notes),[[0,60,2],[6,67,2],[20,67,2],[26,64,2]]);
});
test('Clankbox 1.3 · what is muted in the Timeline is not in the song view, and a step with a chance is',()=>{
 const {bass,kick,a,b,pl}=song();b.tracks[kick.id][0].chance=.3;b.tracks[kick.id][4].chance=0;b.tracks[kick.id][5].on=true;b.tracks[kick.id][5].velocity=0;
 pl.clips=[patternClip(a,0,0),{...patternClip(b,1,16),length:8}];pl.tracks[0].mute=true;
 let {notes}=songNotes(timing);assert.deepEqual(list(bass,notes),[[16,48,8]]);assert.deepEqual(notes.get(kick.id).map(n=>[n.start,n.chance]),[[16,.3]]);
 assert.deepEqual(songParts(notes.get(bass.id),4).parts.map(p=>p.clip.patternId),[b.id]);
 pl.tracks[0].mute=false;pl.tracks[0].solo=true;({notes}=songNotes(timing));assert.deepEqual(list(bass,notes).map(n=>n[0]),[0,6,14]);
 pl.clips=[];({notes}=songNotes(timing));assert.equal(notes.get(bass.id).length,0);assert.deepEqual(songParts([],4),{parts:[],heard:0,rows:0});
});
test('Clankbox 1.3 · clips at one time lie under each other, and silent ones fill the gaps without a row of their own',()=>{
 const {bass,kick,a,b,pl}=song();
 pl.clips=[patternClip(a,0,0),patternClip(b,1,4),{...patternClip(b,2,24),length:8},patternClip(a,3,40)];
 const {notes}=songNotes(timing),bassParts=songParts(notes.get(bass.id),4);assert.equal(bassParts.rows,2);assert.equal(bassParts.heard,4);
 assert.deepEqual(bassParts.parts.map(p=>[p.start,p.row]),[[0,0],[4,1],[24,0],[40,0]]);
 const drums=songParts(notes.get(kick.id),4);assert.equal(drums.rows,1);assert.equal(drums.heard,2);
 assert.deepEqual(drums.parts.map(p=>[p.start,p.row,!!p.quiet]),[[4,0,false],[24,0,false],[40,0,true]]);
 // More at once than there are rows: the last row holds the rest, and no part is lost.
 pl.clips=Array.from({length:7},(_,i)=>patternClip(a,i,0));const full=songParts(songNotes(timing).notes.get(bass.id),4);assert.equal(full.heard,7);assert.equal(Math.max(...full.parts.map(p=>p.row)),3);
});
