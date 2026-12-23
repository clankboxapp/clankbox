import test from 'node:test';
import assert from 'node:assert/strict';
import fixture from './fixtures/phase16.json' with {type:'json'};
import {plugins,instrumentFor,missingPlugins} from '../src/core/registry.js';
import {makeChannel} from '../src/core/project.js';
import {validateDocument} from '../src/core/validation.js';
import {channelTarget,targetInfo} from '../src/core/automation.js';import {asNine} from './as-nine.mjs';

const ids=['tripleOsc','fmDuo'];
test('Phase 16 controls, preset coverage, panel order and default sound',()=>{
 for(const [i,id] of ids.entries()){
  const def=plugins.get(id);
  assert.equal(def.version,id==='tripleOsc'?5:1);assert.ok(def.presets.length>=8);
  assert.equal(Object.keys(def.params).length,[52,15][i]);
  assert.ok(Object.values(def.params).every(p=>p.help?.length));
 }
 const c=makeChannel('tripleOsc');
 assert.deepEqual([c.hq,c.o1Shape,c.trim,c.o2Level,c.o3Level,c.envelopeOn,c.filterOn],['Off','Saw',1,0,0,'Off','Off']);
 assert.ok(c.release>0&&c.release<.3);
 assert.deepEqual(Object.values(plugins.get('fmDuo').params).map(p=>p.label),
  ['Wave','Coarse','LFO rate','Vibrato','Attack','Decay','Release','Coarse','Fine','Velocity sensitivity','Pass-through','Init','Time','Sustain','Release']);
});
test('v8 instrument fixture keeps its settings with or without the two descriptors',()=>{
 assert.equal(fixture.version,8);
 const read=()=>validateDocument(JSON.parse(JSON.stringify(fixture)));
 const upgraded=read();
 assert.deepEqual([upgraded.project.channels[0].pluginVersion,upgraded.project.channels[0].hq,upgraded.project.channels[0].spectrum],[5,'On',1]);
 assert.deepEqual(upgraded.project.channels[1],{...fixture.project.channels[1],app:{}});
 const stored=ids.map(id=>plugins.get(id));
 try{
  for(const id of ids)plugins.delete(id);
  const first=read(),next=validateDocument(JSON.parse(JSON.stringify(first)));
  assert.deepEqual(next,asNine(fixture));
  assert.deepEqual(missingPlugins(next.project).map(p=>p.id),ids);
  for(const c of next.project.channels)assert.equal(instrumentFor(c),null);
  for(const clip of next.project.playlist.clips.slice(1))assert.equal(targetInfo(clip.target,next.project),null);
 }finally{ids.forEach((id,i)=>plugins.set(id,stored[i]));}
 assert.equal(missingPlugins(read().project).length,0);
});
test('instrument automation accepts only host and wired voice parameters',()=>{
 for(const [i,c] of fixture.project.channels.entries()){
  const keys=['volume','pan',...Object.keys(plugins.get(c.pluginId).params)];
  const active=keys.filter(key=>targetInfo(channelTarget(c,key),fixture.project));
  assert.deepEqual(active,['volume','pan',...(i?['wave']:['cutoff','q'])]);
 }
});
