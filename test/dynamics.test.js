import test from 'node:test';
import assert from 'node:assert/strict';
import v161 from './fixtures/phase16-eq.json' with {type:'json'};
import {validateDocument} from '../src/core/validation.js';
import {readPreset} from '../src/core/params.js';
import {createProject,makeFx,toDocument} from '../src/core/project.js';
import {canRouteIn,canSidechain,effectLatency,sidechainDelays,sidechainSources} from '../src/core/routing.js';
import {plugins,defaultsFor} from '../src/core/registry.js';

const copy=x=>JSON.parse(JSON.stringify(x));
test('Studio EQ v1 bands migrate to types and keep every number',()=>{
 const doc=validateDocument(copy(v161)),[plain,edited]=[0,2].map(i=>doc.project.mixer[i].slots[0]);
 const old=v161.project.mixer[2].slots[0].values;
 assert.equal(plain.pluginVersion,2);assert.deepEqual(plain.values,defaultsFor(plugins.get('eq7')));
 assert.equal(edited.values.b4Type,'Off');assert.equal(edited.values.b0Type,'Low shelf');
 for(let i=0;i<7;i++)for(const k of ['Hz','Gain','Q'])assert.equal(edited.values['b'+i+k],old['b'+i+k]);
 assert.ok(!Object.hasOwn(edited.values,'b0On'));
 assert.deepEqual(validateDocument(copy(doc)),doc);
 const bad=copy(v161);bad.project.mixer[2].slots[0].values.b0On='Maybe';
 assert.throws(()=>validateDocument(bad),/Invalid Clankbox project • Invalid eq7 parameter b0Type/);
});
test('a saved Studio EQ v1 preset upgrades when read',()=>{
 const values=copy(v161.project.mixer[2].slots[0].values),preset=readPreset({pluginId:'eq7',name:'Mine',values});
 assert.equal(preset.values.b4Type,'Off');assert.equal(preset.values.b0Gain,4);
});
const keyed=(p,id,source,slot=0)=>{
 const fx=makeFx('compressor2');fx.values.sidechain=source?'Insert '+source:'None';p.mixer[id-1].slots[slot]=fx;return fx;
};
test('sidechain loops are rejected on load with the standard message',()=>{
 const check=edit=>{const p=createProject();edit(p);return validateDocument(copy(toDocument(p,'Loop')));};
 const loop=/^Error: Invalid Clankbox project • sidechain loop from Insert \d+ on mixer strip \d+, slot \d/;
 assert.throws(()=>check(p=>keyed(p,3,3)),loop);
 assert.throws(()=>check(p=>{keyed(p,3,1);keyed(p,1,3);}),loop);
 assert.throws(()=>check(p=>{keyed(p,3,1);p.mixer[2].output=1;}),loop);
 assert.throws(()=>check(p=>{p.mixer[2].output=5;keyed(p,6,5);keyed(p,3,6);}),loop);
 assert.throws(()=>check(p=>keyed(p,3,1).values.sidechain='Insert 17'),/parameter sidechain/);
 for(const edit of [p=>keyed(p,3,1),p=>{keyed(p,3,1);keyed(p,3,2,1);keyed(p,2,1);},p=>{const f=keyed(p,1,0);p.master.slots[1]={...f,id:f.id+9000,values:{...f.values,sidechain:'Insert 1'}};}])
  assert.equal(check(edit).version,9);
});
test('route and sidechain choices share one loop check',()=>{
 const p=createProject();keyed(p,3,1);p.mixer[2].output=4;
 assert.equal(canRouteIn(p,1,3),true);assert.equal(canRouteIn(p,3,1),false);assert.equal(canRouteIn(p,4,1),false);
 assert.equal(canSidechain(p,1,4),false);assert.equal(canSidechain(p,4,1),true);
 assert.deepEqual(sidechainSources(p,1).filter(i=>[1,3,4].includes(i)),[]);
 assert.equal(sidechainSources(p,0).length,17);assert.equal(sidechainSources(p,17).length,17);
 for(const to of [-1,17,2.5])assert.equal(canRouteIn(p,1,to),false);
});
test('sidechain delays make the key and audio meet',()=>{
 const p=createProject(),rate=48000,limiter=makeFx('limiter2'),shape=makeFx('shape');
 const fx=keyed(p,3,1,2);
 assert.equal(effectLatency(limiter,rate),192);assert.equal(effectLatency(shape,rate),15);
 p.mixer[0].slots[0]=limiter;
 assert.deepEqual(sidechainDelays(p,3,rate).slots.get(fx.id),{source:1,main:192,key:0});
 p.mixer[2].slots[0]={...structuredClone(limiter),id:70000,values:{...limiter.values,lookahead:10}};p.mixer[2].slots[1]=shape;
 assert.deepEqual(sidechainDelays(p,3,rate).slots.get(fx.id),{source:1,main:0,key:303});
});
