import test from 'node:test';
import assert from 'node:assert/strict';
import {readMidi} from '../src/core/midi-file.js';
import {drumKey,midiProject,planMidi} from '../src/core/midi-song.js';
import {midiBytes,midiNote,songTime,trackName} from '../src/core/midi-write.js';
import {drumNames,instrumentRegistry} from '../src/core/registry.js';
import {MIDI_TICKS} from '../src/core/limits.js';
import {midi,note,say,track} from '../src/checks/midi-files.js';

test('Clankbox 1.1 · the file is what the byte builder of the tests writes',()=>{
 const head=[[0,trackName('Größe ♪')],...songTime({tempo:120,numerator:7,denominator:8})],one=[[0,trackName('A')],...midiNote(3,60,0,96,100),...midiNote(3,60,96,20000,7)];
 assert.deepEqual(midiBytes([head,one],{type:1,division:96,end:20000}),midi([track([[0,say.name('Größe ♪')],[0,say.tempo(500000)],[0,say.signature(7,3)]],20000),track([[0,say.name('A')],...note(3,60,0,96,100),...note(3,60,96,19904,7)])],{type:1}));
});
test('Clankbox 1.1 · one key again and again comes back with every start and length',()=>{
 const events=[];for(let i=0;i<400;i++)events.push(...midiNote(0,60,i*7,i*7+7,1+i%127));
 const [part]=readMidi(midiBytes([events],{type:0,division:MIDI_TICKS,end:2800})).parts;
 assert.deepEqual(part.notes.map(n=>[n.start,n.end,n.velocity]),Array.from({length:400},(_,i)=>[i*7,i*7+7,1+i%127]));
});
test('Clankbox 1.1 · every tempo of a song survives, to the whole number',()=>{
 for(let tempo=40;tempo<=300;tempo++){const p=midiProject(planMidi(readMidi(midiBytes([[...songTime({tempo,numerator:4,denominator:4}),...midiNote(0,60,0,960,90)]],{type:0,division:MIDI_TICKS,end:960}))));assert.equal(p.tempo,tempo);}
});
test('Clankbox 1.1 · every drum of ours has its usual key, opens as itself, and toms keep their height',()=>{
 for(const type of drumNames){
  const base=instrumentRegistry[type].capabilities.midiDrum;if(base===null)continue;
  assert.deepEqual(drumKey(type,base,0),{key:base,exact:true});assert.equal(midiProject(planMidi(readMidi(midi([track(note(9,base,0,10))])))).channels[0].type,type);
  assert.equal(drumKey(type,base,.5).exact,false);
 }
 assert.deepEqual([-9,-5,-4,-3,0,2,4,6,20].map(h=>drumKey('tom',45,h).key),[41,41,41,43,45,47,48,50,50]);
});
