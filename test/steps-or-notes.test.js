import test from 'node:test';
import assert from 'node:assert/strict';
import {makeChannel,makePattern,pianoNote} from '../src/core/project.js';
import {channelEvents,channelState,notesOnly,planNotes,planSteps,usesNotes} from '../src/core/steps-or-notes.js';
import {readSteps} from '../src/core/step-notes.js';

const timing=(hold=null,more={})=>({hold:()=>hold,holds:()=>hold==null?[]:[hold],varies:()=>false,stepSeconds:.125,swing:0,...more});
const setup=(steps=[],notes=[],type='tripleOsc')=>{
 const c=makeChannel(type),p=makePattern('Test',[c],16);
 for(const [i,values] of steps)Object.assign(p.tracks[c.id][i],{on:true,velocity:.8},values);
 p.notes[c.id]=notes.map(n=>pianoNote(...n));
 return {c,p,plan:(t=timing(),clips=[],frames,region)=>planNotes(p,c,readSteps(p,c.id,t),t,clips,frames,region),
  back:(t=timing(),clips=[],frames,region)=>planSteps(p,c,p.notes[c.id],t,clips,frames,region)};
};
const only=(changes,key,n=1)=>assert.deepEqual(changes,Object.fromEntries(Object.keys(changes).map(k=>[k,k===key?n:0])));

test('a channel is empty, steps, notes or both, and hidden notes do not count',()=>{
 const state=(...x)=>{const {c,p}=setup(...x);return channelState(p,c.id);};
 assert.equal(state(),'empty');assert.equal(state([[3,{}]]),'steps');assert.equal(state([],[[60,2,1]]),'notes');
 assert.equal(state([[3,{}]],[[60,2,1]]),'both');assert.equal(state([],[[60,16,1]]),'empty');assert.equal(state([[3,{}]],[[60,20,1]]),'steps');
 assert.equal(state([[3,{chance:0}]]),'steps');
});
test('Drum pads use notes even when empty, and keep the steps they have',()=>{
 for(const [steps,want] of [[[],true],[[[2,{}]],false]]){
  const {c,p}=setup(steps,[],'drumPads');assert(notesOnly(c));assert.equal(usesNotes(p,c),want);
 }
 const {c,p}=setup();assert(!usesNotes(p,c));
});
test('events are every enabled step and every audible note, once',()=>{
 const {c,p}=setup([[1,{}],[5,{pitch:3.5}]],[[60,1,2],[64,16,1]]),list=channelEvents(p,c.id);
 assert.deepEqual(list.map(e=>[!!e.step,e.start,e.pitch??e.key,e.length]),[[true,1,60,1],[true,5,63.5,1],[false,1,60,2]]);
});
test('each reason for a different sound is found on its own',()=>{
 assert(setup([[2,{}],[15,{}]]).plan().exact);
 only(setup([[2,{chance:.5}]]).plan().changes,'chance');
 only(setup([[2,{pitch:1.5}]]).plan().changes,'between');
 only(setup([[2,{}],[15,{}]]).plan(timing(.5)).changes,'end');
 only(setup([[2,{}]]).plan(timing(.25,{holds:()=>[.125,.25]})).changes,'layers');
 only(setup([[2,{}]]).plan(timing(null,{varies:()=>true})).changes,'random');
 only(setup([[2,{}]],[[60,2,1]]).plan().changes,'stacked');
 assert(setup([[2,{}]],[[61,2,1],[60,16,1]]).plan().exact);
});
test('a Timeline clip counts only where it cuts a held note',()=>{
 const run=(clip,hold=.5,steps=[[6,{}]])=>{
  const s=setup(steps);return s.plan(timing(hold),[{id:1,type:'pattern',track:0,start:0,offset:0,length:16,patternId:s.p.id,...clip}],32).changes.clip;
 };
 assert.equal(run({}),0);assert.equal(run({length:8}),1);assert.equal(run({length:10}),0);assert.equal(run({length:6}),0);
 assert.equal(run({length:8},null),0);
 // A clip that begins inside the held note lets a note, not a step, sound.
 assert.equal(run({offset:7,length:9}),1);assert.equal(run({offset:10,length:6}),0);
 assert.equal(run({patternId:99,length:8}),0);
});
test('Phase 26.1 · T8 the loop region counts where it cuts a held note, as a clip does',()=>{
 const s=setup([[6,{}]]),clips=[{id:1,type:'pattern',track:0,start:16,offset:0,length:16,patternId:s.p.id}];
 const run=(region,hold=.5)=>s.plan(timing(hold),clips,32,region).changes.clip;
 assert.equal(run(null),0);assert.equal(run([16,24]),1);assert.equal(run([16,26]),0);assert.equal(run([0,22]),0);assert.equal(run([0,16]),0);
 // A region that begins inside the held note lets a note, not a step, sound.
 assert.equal(run([24,32]),1);assert.equal(run([28,32]),0);assert.equal(run([16,24],null),0);
 const back=setup([],[[60,6,4]]),again=[{...clips[0],patternId:back.p.id}];
 assert.equal(back.back(timing(.5),again,32,null).longer,0);assert.equal(back.back(timing(.5),again,32,[16,24]).longer,1);
});
test('notes fit steps on the grid, alone on a step, between C3 and C7 and without pan',()=>{
 const misfit=notes=>setup([],notes).back().misfits;
 assert(setup([],[[36,0,1],[84,15,1]]).back().fits);
 only(misfit([[60,1.5,1]]),'grid');only(misfit([[60,2,1],[64,2,1]]),'shared');
 only(misfit([[35,1,1],[85,2,1],[60,3,1]]),'key',2);only(misfit([[60,1,1,.8,.2]]),'pan');
 assert.equal(setup([[2,{}]],[[60,2,1]]).back().misfits.shared,1);
});
test('held notes that would last longer or shorter are counted, one-shots never',()=>{
 const notes=[[60,0,1],[60,2,2],[60,5,4]],count=(...x)=>{const {longer,shorter}=setup([],notes).back(...x);return [longer,shorter];};
 assert.deepEqual(count(timing(.25)),[1,1]);assert.deepEqual(count(timing()),[0,0]);
});
test('steps to notes and back is lossless for a one-shot',()=>{
 const s=setup([[0,{pitch:-24,velocity:.31}],[7,{pitch:24,velocity:1}],[15,{pitch:3}]],[],'kick'),{notes,exact}=s.plan();
 assert(exact);const next=setup([],notes.map(n=>[n.key,n.start,n.length,n.velocity]),'kick').back();
 assert(next.fits&&!next.longer&&!next.shorter);
 assert.deepEqual(next.steps,[{index:0,pitch:-24,velocity:.31},{index:7,pitch:24,velocity:1},{index:15,pitch:3,velocity:.8}]);
});
