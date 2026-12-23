import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {workletCode} from '../src/engine/worklet-source.js';
import {pluginAudio} from '../src/plugins/find.js';
import {plugins} from '../src/core/registry.js';
import {rawRow} from './raw.mjs';

// A browser ends a processor for good when process() returns false while nothing
// is connected to it. It may call process() before the page has connected a node.
const classes=new Map(),scope={sampleRate:48000,currentTime:0,currentFrame:0,AudioWorkletProcessor:class{constructor(){this.port={postMessage(){}};}},registerProcessor:(name,ctor)=>classes.set(name,ctor)};
runInNewContext(workletCode(readFileSync('src/engine/processors.worklet.js','utf8'),pluginAudio()),scope);
const run=(Ctor,processor,input=[])=>processor.process([input,input],[0,1].map(()=>[new Float32Array(128),new Float32Array(128)]),
 Object.fromEntries((Ctor.parameterDescriptors??[]).map(p=>[p.name,Float32Array.of(p.defaultValue)])));
test('Phase 27.1 · W28 an effect lives until it is told to close, connected or not',()=>{
 const effects=['clankerstudio-blend','clankerstudio-crusher',...new Set([...plugins.values()].flatMap(d=>d.kind==='effect'&&d.processor?[d.processor]:[]))];
 assert.ok(effects.length>8);
 for(const name of effects){
  const Ctor=classes.get(name),processor=new Ctor({processorOptions:{}});
  for(let i=0;i<4;i++)assert.equal(run(Ctor,processor),true,name+' ended before it was connected');
  run(Ctor,processor,[new Float32Array(128),new Float32Array(128)]);assert.equal(run(Ctor,processor),true,name+' ended in a pause');
  processor.port.onmessage({data:'close'});assert.equal(run(Ctor,processor),false,name+' runs on after it was closed');
 }
});
test('Phase 27.1 · W28 a Triple Osc note waits for its key, and one that was cancelled ends',()=>{
 const Raw=classes.get('clankerstudio-raw'),make=()=>new Raw({processorOptions:{rows:[rawRow({}),rawRow({}),rawRow({})],am:false,start:.5}});
 const play=(p,gate)=>p.process([gate?[new Float32Array(128).fill(1)]:[]],[[new Float32Array(128),new Float32Array(128)]],{frequency:Float32Array.of(440),detune:Float32Array.of(0)});
 const note=make(),cancelled=make();
 scope.currentTime=.1;assert.equal(play(note),true);assert.equal(play(cancelled),true);
 scope.currentTime=.51;assert.equal(play(note),true,'the page may connect the key late');assert.equal(play(note,true),true);
 scope.currentTime=3;while(play(note));assert.equal(play(note),false);assert.equal(play(cancelled),false);
 scope.currentTime=0;
});
