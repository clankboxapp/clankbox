import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {drumNames,kit,plugins,synthBank,synthKinds} from '../src/core/registry.js';
import {drumKits,kitDrums,kitSound,useKit} from '../src/core/kits.js';
import {createProject,toDocument} from '../src/core/project.js';
import {validateDocument} from '../src/core/validation.js';

const print=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0,16),list=(id,to)=>plugins.get(id).presets.slice(0,to).map(p=>[p.name,p.values]);
// Songs keep the values of a preset and find its name by them, so an old one never changes or moves. The prints are from 1.2.
test('the new sounds stand behind the old ones, which are the same as in 1.2',()=>{
 assert.equal(print(list('synth',12)),'c364306c249f1062');assert.equal(print(drumNames.map(id=>list(id,8))),'a2426c32d51c3ed4');
 assert.equal(plugins.get('synth').presets.length,20);assert.equal(plugins.get('kick').presets.length,10);
});
test('every sound of the Advanced Synth has one kind, and every kit has every drum',()=>{
 assert.deepEqual(Object.values(synthKinds).flat().sort(),Object.keys(synthBank).sort());
 for(const [name,drums] of Object.entries(drumKits)){assert.deepEqual(Object.keys(drums).sort(),Object.keys(kit).sort());for(const id of drumNames)assert.deepEqual(plugins.get(id).presets.find(p=>p.name===name).values,{...plugins.get(id).presets[0].values,...kitSound(name,id)});}
});
test('a kit changes decay, tone and drive of the drums and nothing else',()=>{
 const project=createProject(),before=structuredClone(project);assert.ok(useKit(project,'Moss')>5);validateDocument(toDocument(project,'Kit',[]));
 for(const [i,c] of project.channels.entries()){
  const was=before.channels[i];if(kitDrums(project).includes(c))assert.deepEqual({decay:c.decay,tone:c.tone,drive:c.drive},kitSound('Moss',c.type));
  assert.deepEqual({...c,decay:0,tone:0,drive:0},{...was,decay:0,tone:0,drive:0});if(!kitDrums(project).includes(c))assert.deepEqual(c,was);
 }
 assert.deepEqual({...project,channels:0},{...before,channels:0});
});
