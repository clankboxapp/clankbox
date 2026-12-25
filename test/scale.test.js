import test from 'node:test';
import assert from 'node:assert/strict';
import {createProject,pianoNote} from '../src/core/project.js';
import {guessScale} from '../src/core/scale.js';

const tune=(keys,bass)=>{const p=createProject(true),c=p.channels.find(c=>c.type==='synth');p.patterns[0].notes[c.id]=[...keys.map((k,i)=>pianoNote(k,i%16,1)),...bass.map((k,i)=>pianoNote(k,i*4,4))];return p;};
test('Clankbox 1.1 · the keys on a phone take the scale that the song uses',()=>{
 for(let up=0;up<12;up++){
  assert.deepEqual(guessScale(tune([60,62,64,65,67,69,71,72].map(k=>k+up),[36,43,36,36].map(k=>k+up))),{root:up,mode:'Major'},'major '+up);
  assert.deepEqual(guessScale(tune([57,59,60,62,64,65,67,69].map(k=>k+up),[33,40,33,33].map(k=>k+up))),{root:(9+up)%12,mode:'Minor'},'minor '+up);
 }
 // Drums say nothing about it, and neither does a song without notes.
 assert.deepEqual(guessScale(createProject(true)),{root:9,mode:'Minor'});
 const drums=createProject(true);drums.patterns[0].tracks[drums.channels[0].id][0].on=true;assert.deepEqual(guessScale(drums),{root:9,mode:'Minor'});
});
