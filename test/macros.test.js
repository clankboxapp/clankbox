import test from 'node:test';
import assert from 'node:assert/strict';
import v5 from './fixtures/phase11.json' with {type:'json'};
import v6 from './fixtures/phase12.json' with {type:'json'};
import v7 from './fixtures/phase13.json' with {type:'json'};
import {validateDocument} from '../src/core/validation.js';
import {makeFx} from '../src/core/project.js';
import {plugins,defaultsFor} from '../src/core/registry.js';
import {validatePreset} from '../src/core/params.js';
import {mapUnit,macroTarget,targetId,macroGraph,targetInfo,newAutomation,automationEvents,effectTarget,stripTarget} from '../src/core/automation.js';
const macro=(id,target)=>({id,name:'Move',value:.25,mappings:[{target,min:.2,max:.8,invert:true}]});
import {asNine} from './as-nine.mjs';

test('real v6 → v7 preserves the first destination and legacy gain, v7 migrates without data changes',()=>{
 const dropped=[],doc=validateDocument(v6,dropped);
 assert.equal(v6.version,6);assert.equal(doc.version,9);
 assert.equal(doc.project.mixer[0].slots[0].values.makeup,'On');
 assert.equal(makeFx('limiter2').values.makeup,'Off');
 assert.deepEqual(doc.project.channels,asNine(v7).project.channels);
 assert.equal(dropped.length,2);
 assert.match(dropped[0],/First.*curve.*non-automatable/);
 assert.match(dropped[1],/Second.*pan.*duplicate/);
 assert.equal(v6.project.channels[0].macros[0].mappings.length,2);
 assert.deepEqual(validateDocument(structuredClone(v7)),asNine(v7));
});
for(const scenario of ['same macro','across channels','nested'])test('reject duplicate destinations · '+scenario,()=>{
 const doc=structuredClone(v7),[c,d]=doc.project.channels,[a,b]=c.macros;
 const same=structuredClone(a.mappings[0]);
 if(scenario==='same macro')a.mappings.push(same);
 if(scenario==='across channels')d.macros.push(macro(307,same.target));
 if(scenario==='nested')b.mappings.push(macro(0,macroTarget(c,a)).mappings[0],same);
 assert.throws(()=>validateDocument(doc),/^Error: Invalid Clankbox project • .*duplicate destination/);
});
test('a known discrete target is invalid',()=>{
 const doc=structuredClone(v7);
 doc.project.channels[0].macros[0].mappings[0].target=effectTarget(doc.project.mixer[0].slots[1],'curve');
 assert.throws(()=>validateDocument(doc),/^Error: Invalid Clankbox project • .*non-automatable/);
});
test('cycle error has the project prefix',()=>{
 const doc=structuredClone(v7),c=doc.project.channels[0],[a,b]=c.macros;
 a.mappings[0].target=macroTarget(c,b);b.mappings[0].target=macroTarget(c,a);
 assert.throws(()=>validateDocument(doc),/^Error: Invalid Clankbox project • .*cycle/);
});

test('v5 migration adds empty macro banks and leaves the source alone',()=>{
 const doc=validateDocument(v5);
 assert.equal(doc.version,9);assert.equal(v5.version,5);
 assert.ok(doc.project.channels.every(c=>c.macros.length===0));
 assert.deepEqual(doc.project.playlist,v5.project.playlist);
 assert.ok(v5.project.channels.every(c=>!Object.hasOwn(c,'macros')));
});
test('macro range, inversion and composed mapping use the target axis',()=>{
 const p=validateDocument(v5).project,c=p.channels[0],fx=p.mixer[0].slots[0];
 const target=effectTarget(fx,'cutoff'),m=macro(201,target),link=m.mappings[0];
 c.macros.push(m);
 assert.equal(mapUnit(link,1),.2);assert.equal(mapUnit(link,0),.8);
 assert.ok(Math.abs(mapUnit(link,.25)-.65)<1e-8);
 const info=targetInfo(target,p);
 assert.ok(Math.abs(info.axis.value(mapUnit(link,.5))-Math.sqrt(info.spec.min*info.spec.max))<1e-7);
 const outer=macro(202,macroTarget(c,m));c.macros.push(outer);
 const {bases}=macroGraph(p.channels);
 assert.ok(Math.abs(bases.get(targetId(target)).value-.41)<1e-8);
 const clip=newAutomation(901,macroTarget(c,outer),0,0,8,0);clip.points[1].value=1;
 const [event]=automationEvents({length:8,origin:0,clips:[clip]},0,p.channels);
 assert.ok(Math.abs(event.automation.from-.32)<1e-8&&Math.abs(event.automation.to-.68)<1e-8);
 link.target=macroTarget(c,outer);
 assert.throws(()=>macroGraph(p.channels),/cycle/);
});
test('macro caps, malformed ranges and missing target persistence',()=>{
 const doc=validateDocument(v5),c=doc.project.channels[0];
 const m=macro(203,{kind:'effect',id:94000,pluginId:'absent',key:'q'});
 c.macros.push(m);
 assert.deepEqual(validateDocument(JSON.parse(JSON.stringify(doc))),doc);
 m.mappings[0].min=.9;assert.throws(()=>validateDocument(doc),/mapping/);
 m.mappings=Array.from({length:9},()=>macro(0,stripTarget(1,'volume')).mappings[0]);
 assert.throws(()=>validateDocument(doc),/macro/);
 c.macros=Array.from({length:5},(_,i)=>macro(i+1,stripTarget(1,'pan')));
 assert.throws(()=>validateDocument(doc),/macro count/);
});
test('processor contract includes presets and live automation for every continuous parameter',()=>{
 const p=validateDocument(v5).project;
 for(const id of ['eq7','limiter2','hall','shape']){
  const def=plugins.get(id),fx=makeFx(id);p.master.slots[1]=fx;
  assert.equal(def.version,['eq7','hall'].includes(id)?2:1);assert.ok(def.processor&&def.presets.length>=3);
  for(const preset of def.presets)validatePreset(preset);
  for(const [key,spec] of Object.entries(def.params)){
   const info=targetInfo(effectTarget(fx,key),p);
   if(spec.options)assert.equal(info,null);
   else assert.equal(info.value,defaultsFor(def)[key]);
  }
 }
});
