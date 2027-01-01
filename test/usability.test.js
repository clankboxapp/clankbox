import test from 'node:test';
import assert from 'node:assert/strict';
import v7 from './fixtures/phase13.json' with {type:'json'};
import v8 from './fixtures/phase15.json' with {type:'json'};
import {validateDocument} from '../src/core/validation.js';
import {parseEntry} from '../src/core/value-entry.js';
import {plugins} from '../src/core/registry.js';
import {PATTERN_LENGTHS} from '../src/core/limits.js';

import {asNine} from './as-nine.mjs';

test('v7 changes only its version, v8 long rows stay and unsupported lengths fail',()=>{
 assert.deepEqual(validateDocument(v7),asNine(v7));
 assert.deepEqual(PATTERN_LENGTHS,[8,16,32,64,128,256]);
 assert.deepEqual(validateDocument(JSON.parse(JSON.stringify(v8))),asNine(v8));
 assert.equal(v8.project.patterns[0].length,256);
 const bad=structuredClone(v8);bad.project.patterns[0].length=129;
 assert.throws(()=>validateDocument(bad),/pattern/);
});
test('typed units, signed pan, kHz shorthand, dB conversion, clamping and invalid suffixes',()=>{
 const hz=s=>parseEntry(s,'hz',20,20000);
 for(const s of ['1.2k','1.2 kHz','1200 Hz','1200'])assert.equal(hz(s).value,1200);
 for(const s of ['','NaN','2.3.4','1dB','++3','1 7'])assert.equal(hz(s),null);
 assert.deepEqual(hz('34k'),{clamped:true,value:20000});
 assert.deepEqual(hz('-10'),{clamped:true,value:20});
 assert.equal(parseEntry('-6 dB','gain',0,2).value,10**(-.3));
 assert.equal(parseEntry('-6 dB','db',-18,18).value,-6);
 assert.equal(parseEntry('3 ms','s',0,2).value,.003);
 assert.equal(parseEntry('45% L','pan',-1,1).value,-.45);
});
test('preset counts and unchanged Advanced Synth identity',()=>{
 assert.equal(plugins.get('synth').label,'Advanced Synth');
 for(const d of plugins.values())if(d.id!=='layer'&&!d.opensFile)assert.ok(d.presets.length>=(d.kind==='instrument'?8:3),d.id);
});
