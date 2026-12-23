import test from 'node:test';
import assert from 'node:assert/strict';
import fixture from './fixtures/phase19.json' with {type:'json'};
import {plugins,defaultsFor} from '../src/core/registry.js';
import {feeds,makeChannel,sampleRefs} from '../src/core/project.js';
import {validateDocument} from '../src/core/validation.js';
import {readPreset} from '../src/core/params.js';
import {anySolo,kits,makeLayer,makePad,padAudible,padNames,pickLayers,spreadLayers,starterBeat,validateKit} from '../src/core/pads.js';
import {cycleName,cycleSamples,cycleSpectrum,factoryCycles,makeCycle,validCycle} from '../src/core/cycles.js';
import {asNine} from './as-nine.mjs';

const copy=x=>JSON.parse(JSON.stringify(x));
test('Phase 19 song keeps every pad, layer and stored shape',()=>{
 assert.equal(fixture.version,8);
 // Only the Triple Osc channel changes on opening. It moves to version 4.
 const opened=validateDocument(copy(fixture)),next=opened.project.channels[1];
 assert.deepEqual([next.pluginVersion,next.hq,next.spectrum],[5,'On',0]);
 opened.project.channels[1]=asNine(fixture).project.channels[1];assert.deepEqual(opened,asNine(fixture));
 // Reading a channel upgrades it in place, so leave the shared fixture alone.
 const {project}=copy(fixture),[pads,osc]=project.channels;
 assert.equal(pads.kit.pads.length,32);assert.ok(pads.kit.pads.some(p=>p.layers.length>1));
 for(const pad of pads.kit.pads)for(const layer of pad.layers)assert.ok(sampleRefs(project).has(layer.sampleId));
 assert.ok(feeds(pads,pads.route)&&feeds(pads,5)&&!feeds(pads,9));
 assert.equal(cycleName(osc.o1Cycle),'Vowel A');
});
test('drum kits: factory set, limits and bad values',()=>{
 assert.ok(Object.keys(kits).length>=8);
 assert.equal(new Set(Object.values(kits).map(kit=>JSON.stringify(kit))).size,Object.keys(kits).length);
 for(const kit of Object.values(kits)){
  validateKit(copy(kit));
  assert.deepEqual(kit.pads.map(p=>p.key),Array.from({length:32},(_,i)=>48+i));
  assert.ok(kit.pads.slice(0,16).every(p=>p.name&&p.layers.length));
 }
 const bad=edit=>{const kit=copy(kits.Default);edit(kit);assert.throws(()=>validateKit(kit));};
 bad(k=>k.pads.pop());bad(k=>k.pads[0].pitch=13);bad(k=>k.pads[0].key=128);bad(k=>k.pads[0].output=99);
 bad(k=>k.pads[0].layers[0].low=101);bad(k=>k.pads[0].layers[0].sampleId='');bad(k=>k.pads[0].random='Sometimes');
 bad(k=>k.pads[0].volume=NaN);bad(k=>k.pads[0].layers=Array.from({length:17},()=>makeLayer({id:'x',name:'x'})));
});
test('pad names, solo, velocity layers and the starter beat',()=>{
 const c=makeChannel('drumPads'),pad=makePad(0);
 assert.equal(padNames(c).get(48),'Kick');assert.equal(padNames(c).size,16);
 c.kit.pads[2].solo=true;
 assert.equal(c.kit.pads.filter(p=>padAudible(p,anySolo(c.kit))).length,1);
 for(const count of [1,2,3,7,16]){
  pad.layers=spreadLayers(Array.from({length:count},(_,i)=>makeLayer({id:'s'+i,name:'s'+i})));
  for(let v=1;v<=100;v++)assert.equal(pickLayers(pad,v/100).length,1,count+' layers at '+v);
 }
 for(const length of [8,16,32,64]){
  const beat=starterBeat(makeChannel('drumPads'),length);
  assert.ok(beat.length&&beat.every(n=>n.start>=0&&n.start+n.length<=length&&n.key>=48&&n.key<80));
 }
});
test('Custom shapes are self-contained text, resampled and normalized',()=>{
 const list=factoryCycles();
 assert.ok(list.length>=8&&new Set(list.map(cycleName)).size===list.length);
 for(const text of [...list,''])assert.ok(validCycle(text));
 for(const text of [null,5,'x','a:b','a:'+'A'.repeat(2731),list[0].slice(0,-2),'a'.repeat(61)+list[0].slice(5)])assert.ok(!validCycle(text));
 for(const length of [40,1024,1777,44100]){
  const cycle=makeCycle('Test',[Float32Array.from({length},(_,i)=>.2+.05*Math.sin(2*Math.PI*i/length)+.02*Math.cos(6*Math.PI*i/length))]);
  const {a,b}=cycleSpectrum(cycle),size=k=>Math.hypot(a[k],b[k]),data=cycleSamples(cycle);
  assert.ok(Math.abs(size(3)/size(1)-.4)<2e-3&&size(2)/size(1)<1e-3,'length '+length);
  assert.ok(Math.abs(Math.max(...data.map(Math.abs))-1)<1e-4&&Math.abs(data.reduce((x,y)=>x+y,0))<.1);
 }
 assert.throws(()=>makeCycle('Silent',[new Float32Array(500)]),/Nothing audible/);
 assert.throws(()=>makeCycle('Short',[Float32Array.of(1,-1)]),/short/);
});
test('Triple Osc songs and presets from before the Custom shape load',()=>{
 const def=plugins.get('tripleOsc'),values=defaultsFor(def);
 assert.deepEqual([def.version,def.retired],[5,['o1Level']]);
 values.o1Level=1;
 for(const key of ['o1Cycle','o2Cycle','o3Cycle'])delete values[key];
 const doc=copy(fixture),osc=doc.project.channels[1];
 for(const key of ['o1Cycle','o2Cycle','o3Cycle'])delete osc[key];
 Object.assign(osc,{pluginVersion:2,o1Shape:'Saw'});
 const next=validateDocument(doc).project.channels[1];
 assert.equal(next.pluginVersion,5);assert.ok(!('o1Level' in next)&&next.hq==='On');assert.deepEqual([next.o1Cycle,next.o2Cycle,next.o3Cycle],['','','']);
 assert.equal(next.o1Shape,'Saw');
 const preset=readPreset({pluginId:'tripleOsc',name:'Old',values});
 assert.equal(preset.values.o1Cycle,'');
 assert.ok(!plugins.get('fmDuo').params.wave.cycle&&!Object.values(plugins.get('fmDuo').params).some(p=>p.cycle));
});
