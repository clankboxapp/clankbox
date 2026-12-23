import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {plugins,resolvePlugin} from '../src/core/registry.js';
import {makeChannel} from '../src/core/project.js';
import {readPreset} from '../src/core/params.js';
import {validateDocument} from '../src/core/validation.js';
import {parseEntry} from '../src/core/value-entry.js';

test('Triple Osc version 5 centres Phase offset and keeps older channels shaped',()=>{
 const def=plugins.get('tripleOsc'),c=makeChannel('tripleOsc');
 assert.deepEqual([def.version,c.envelopeOn,c.filterOn,c.hq,c.o1Shape,c.o2Level,c.o3Level],[5,'Off','Off','Off','Saw',0,0]);
 assert.deepEqual([def.params.o1Phase.min,def.params.o1Phase.max,def.params.o1Detune.min,def.params.o1Detune.max],[-180,180,-50,50]);
 assert.ok(def.params.hq.hidden&&def.params.trim.hidden&&def.params.spectrum.hidden);
 // 0 to 180 stay, 181 to 359 become the same offset counted the other way.
 for(const [from,to] of [[0,0],[90,90],[180,180],[181,-179],[270,-90],[359,-1]]){
  const old={...makeChannel('tripleOsc'),pluginVersion:4,o2Phase:from,o3Detune:-12};delete old.envelopeOn;delete old.filterOn;
  assert.equal(resolvePlugin(old,'instrument'),def);
  assert.deepEqual([old.pluginVersion,old.o2Phase,old.o3Detune,old.envelopeOn,old.filterOn],[5,to,-12,'On','On']);
 }
 for(const from of [1,2,3]){
  const old={...makeChannel('tripleOsc'),pluginVersion:from,o1Level:.8,o2Level:.4,o3Level:.2,o1Phase:300};
  for(const key of ['hq','trim','spectrum','envelopeOn','filterOn'])delete old[key];
  assert.equal(resolvePlugin(old,'instrument'),def);
  assert.deepEqual([old.hq,old.envelopeOn,old.filterOn,old.o1Phase],['On','On','On',-60]);
 }
 const presets=def.presets,shaped=p=>p.values.envelopeOn==='On'&&p.values.filterOn==='On';
 assert.ok(!shaped(presets[0])&&presets.slice(1).every(shaped)&&presets.length===18);
 const values={...presets[3].values,o2Phase:200};delete values.envelopeOn;delete values.filterOn;
 const saved=readPreset({pluginId:'tripleOsc',name:'Saved in 19.1',values});
 assert.deepEqual([saved.values.envelopeOn,saved.values.filterOn,saved.values.o2Phase],['On','On',-160]);
 // The 19.1 song opens shaped and keeps its levels.
 const doc=validateDocument(JSON.parse(readFileSync('test/fixtures/phase19-1.json','utf8')));
 assert.ok(doc.project.channels.every(ch=>ch.pluginVersion===5&&ch.envelopeOn==='On'&&ch.filterOn==='On'));
 const fresh=validateDocument(JSON.parse(readFileSync('test/fixtures/phase19-2.json','utf8')));
 assert.deepEqual(fresh.project.channels.map(ch=>ch.envelopeOn+ch.filterOn),['OffOff','OffOff','OnOn','OffOn','OnOff']);
});
test('a level reads as a percentage of full level, or as dB below it',()=>{
 assert.equal(parseEntry('65%','level',0,1.25).value,.65);
 assert.equal(parseEntry('50','level',0,1.25).value,.5);
 assert.ok(Math.abs(20*Math.log10(parseEntry('−6 dB','level',0,1.25).value/.5))<.05);
 assert.equal(parseEntry('-inf','level',0,1.25).value,0);
 assert.deepEqual(parseEntry('200%','level',0,1.25),{value:1.25,clamped:true});
 assert.equal(parseEntry('6 st','level',0,1.25),null);
});
