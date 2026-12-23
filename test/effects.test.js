import test from 'node:test';
import assert from 'node:assert/strict';
import v17 from './fixtures/phase17-effects.json' with {type:'json'};
import {validateDocument} from '../src/core/validation.js';
import {readPreset} from '../src/core/params.js';
import {plugins,defaultsFor} from '../src/core/registry.js';

const copy=x=>JSON.parse(JSON.stringify(x));
const halls=doc=>[doc.project.master,...doc.project.mixer].flatMap(s=>s.slots).filter(f=>f?.pluginId==='hall');
test('Reverb v1 settings and presets gain an open High-cut and today’s Diffusion',()=>{
 const before=halls(v17);assert.ok(before.length);
 for(const [i,fx] of halls(validateDocument(copy(v17))).entries()){
  assert.equal(fx.pluginVersion,2);assert.deepEqual(fx.values,{...before[i].values,highcut:20000,diffusion:.5});
 }
 const {highcut,diffusion,...old}=defaultsFor(plugins.get('hall'));
 assert.deepEqual([highcut,diffusion],[20000,.5]);
 assert.deepEqual(readPreset({pluginId:'hall',name:'Mine',values:{...old,size:1.2}}).values,{...old,size:1.2,highcut,diffusion});
});
