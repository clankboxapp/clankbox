import test from 'node:test';
import assert from 'node:assert/strict';
import fixture from './fixtures/phase8.json' with {type:'json'};
import {createProject,toDocument,makeChannel,makeFx,samplerDefaults,sampleRateFor,setBoundary} from '../src/core/project.js';
import {validateDocument,migrateDocument} from '../src/core/validation.js';
import {plugins,missingPlugins,defaultsFor,resolvePlugin} from '../src/core/registry.js';
import {makePreset,readPreset,validatePreset} from '../src/core/params.js';
import {clipRate,clipSpan,alignSplits,placeAudio,splitAt,detachMoved} from '../src/core/clips.js';
import {historyByteLimit,historyBytes,recordEdit,advanceHistory} from '../src/core/history.js';
import {parameterAxis,warp,unwarp,warpEnd,unswung} from '../src/core/math.js';

const roundTrip=x=>JSON.parse(JSON.stringify(x));
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
const instances=p=>[...p.channels,...[p.master,...p.mixer].flatMap(s=>s.slots.filter(Boolean))];

test('real Phase 8 project migrates without changing the original music',()=>{
 assert.equal(fixture.version,2);
 const original=structuredClone(fixture);
 const migrated=validateDocument(fixture);
 assert.equal(migrated.version,9);
 assert.deepEqual(original,fixture);
 const copy=roundTrip(migrated);
 for(const item of instances(copy.project)){
  assert.equal(item.pluginId,item.type);
  assert.equal(item.pluginVersion,1);
  delete item.pluginId;delete item.pluginVersion;
 }
 copy.version=2;
 for(const c of copy.project.channels){delete c.macros;assert.deepEqual(c.app,{});delete c.app;}
 assert.deepEqual([copy.madeBy,copy.savedBy,copy.needs],['format 2','format 2',[]]);delete copy.madeBy;delete copy.savedBy;delete copy.needs;
 assert.deepEqual(copy,original);
 assert.deepEqual(migrateDocument(migrated),migrated);
});

test('older plugin values upgrade once without touching unsupported versions',()=>{
 const def=plugins.get('highpass'),slot=makeFx('highpass');
 const newer=structuredClone(slot);newer.pluginVersion=3;
 const calls=[];
 plugins.set(def.id,{...def,version:2,migrate(values,from){
  calls.push(from);return {...values,cutoff:321};
 }});
 try{
  assert.equal(resolvePlugin(slot,'effect').version,2);
  assert.equal(slot.values.cutoff,321);
  assert.equal(slot.pluginVersion,2);
  assert.ok(resolvePlugin(slot,'effect'));
  assert.equal(resolvePlugin(newer,'effect'),null);
  assert.deepEqual(calls,[1]);
 }finally{plugins.set(def.id,def);}
});

test('version 1 chains through migrations',()=>{
 const v1=structuredClone(fixture);
 v1.version=1;
 const p=v1.project.patterns[0];
 Object.values(p.tracks)[0].push({on:true});
 const result=validateDocument(v1);
 assert.equal(result.version,9);
 assert.equal(Object.values(result.project.patterns[0].tracks)[0].length,p.length);
 assert.equal(result.project.master.slots[0].pluginId,'limiter');
});

test('invalid plugin references and malformed host state still fail',()=>{
 for(const [edit,reason] of [
  [p=>delete p.channels[0].pluginId,/plugin ID/],
  [p=>p.master.slots[0].pluginVersion=0,/plugin ID/],
  [p=>p.channels[0].route=32,/route/],
  [p=>p.channels.at(-1).synth.oscillators[1].wave='invalid',/oscillators.1.wave/],
  [p=>p.channels.at(-1).synth.lfos[0].depth=3,/lfos.0.depth/],
  [p=>p.channels[0].decay=70,/decay/],
  [p=>p.master.slots[0].values.threshold=5,/threshold/]
 ]){
  const doc=toDocument(createProject(),'Check');
  edit(doc.project);assert.throws(()=>validateDocument(doc),reason);
 }
});

test('all descriptors have bounded defaults and round-trip presets',()=>{
 const ids=new Set();
 for(const [id,d] of plugins){
  assert.equal(d.id,id);assert.ok(d.label);assert.equal(d.version,{tripleOsc:5,eq7:2,hall:2}[id]??1);
  assert.ok(['instrument','effect'].includes(d.kind)&&d.capabilities);
  ids.add(id);
  const item=d.kind==='effect'?makeFx(id):makeChannel(id);
  assert.equal(resolvePlugin(item,d.kind),d);
  const defaults=defaultsFor(d);
  for(const [key,p] of Object.entries(d.params)){
   assert.ok(p.label&&typeof p.unit==='string'&&['linear','log'].includes(p.scale),id+' '+key);
   if(p.cycle)continue;
   // Data fields hold arrays and objects, checked by their own validator.
   if(p.data){assert.ok(p.data(p.default)&&p.data(defaults[key]),id+' '+key);continue;}
   assert.ok(Number.isFinite(p.min)&&p.max>p.min&&p.step>0&&Number.isFinite(p.step));
   const value=p.options?p.options.indexOf(p.default):p.default;
   assert.ok(value>=p.min&&value<=p.max);
   assert.equal(key.split('.').reduce((v,k)=>v[k],defaults),p.default);
  }
  for(const preset of [...d.presets,makePreset(id,'Test',defaults)]){
   assert.deepEqual(validatePreset(roundTrip(preset)),preset);
  }
 }
 for(const id of ['synth','sampler','chime','heldSine','highpass','layer'])assert.ok(ids.has(id));
});

test('legacy synth patches migrate, malformed presets cannot be stored',()=>{
 const patch=defaultsFor(plugins.get('synth'));
 assert.deepEqual(readPreset({name:'Legacy',patch}),{name:'Legacy',pluginId:'synth',values:patch});
 assert.throws(()=>makePreset('kick','Bad',{tone:2}),/parameter/);
 assert.throws(()=>makePreset('highpass','Bad',{cutoff:100,other:1}),/fields/);
 assert.throws(()=>makePreset('unavailable','Bad',{}),/preset/);
});

test('unavailable slots and instruments survive serializing and revalidating',()=>{
 const doc=toDocument(createProject(),'Future');
 const c=doc.project.channels.at(-1),slot=doc.project.master.slots[0];
 c.pluginVersion=2;c.synth={custom:[{amount:47}]};
 slot.pluginId='not-installed';slot.values={other:{level:'quiet'}};
 const original=structuredClone(doc);
 const loaded=validateDocument(roundTrip(doc));
 assert.equal(missingPlugins(loaded.project).length,2);
 assert.deepEqual(validateDocument(roundTrip(loaded)),original);
});

test('free and synced audio splits track source time and detach on independent edits',()=>{
 const p=createProject(true),clips=p.playlist.clips;
 const left=placeAudio({id:'x',name:'Tone',duration:4},0,0,p);
 const right=splitAt(left,8,p);
 assert.equal(right.offset,1);
 for(const bpm of [90,120,140]){
  alignSplits(clips,bpm);
  approx(right.start,clipSpan(left,bpm));
  approx(right.start*15/bpm,1);
 }
 detachMoved(clips,new Set([left.id]));
 assert.equal(right.follow,undefined);
 left.syncTempo=true;
 approx(clipSpan(left,140),8);
 assert.equal(clipRate(left,40),.5);
 assert.equal(clipRate(left,300),2);
});

test('history count and byte budget cover both stacks and clear redo on a branch',()=>{
 const h={past:[],future:[]};
 for(let i=0;i<140;i++)recordEdit(h,'Edit',String(i));
 assert.equal(h.past.length,128);
 assert.equal(advanceHistory(h,false,'140'),'139');
 assert.equal(advanceHistory(h,true,'139'),'140');
 const large='x'.repeat(5*1024*1024);
 for(let i=0;i<5;i++)recordEdit(h,'Large',large);
 assert.equal(h.past.length,3);
 advanceHistory(h,false,large);
 assert.ok(historyBytes(h)<=historyByteLimit&&h.future.length===1);
 recordEdit(h,'Branch',large);
 assert.equal(h.future.length,0);
 recordEdit(h,'Oversized','x'.repeat(historyByteLimit/2));
 assert.equal(historyBytes(h),0);
});

test('sampler pitch and boundary limits work without a browser audio buffer',()=>{
 const c=samplerDefaults({id:'sample',duration:2});
 assert.equal(sampleRateFor(c,72),2);
 assert.equal(sampleRateFor(c,200),1024);
 setBoundary(c,'start',.50001,44100,2);
 assert.equal(c.start,.5);
 setBoundary(c,'end',-.5,44100,2);
 approx(c.end,.5+1/44100);
 approx(c.loopEnd,c.end);
});

test('log axes invert at zero and geometric midpoint, swing is reversible',()=>{
 const freq=parameterAxis(20,20000,1,'log'),time=parameterAxis(0,1,.001,'log');
 approx(freq.value(.5),Math.sqrt(20*20000));
 approx(time.value(0),0);
 for(const t of [0,.01,.25,.5,.9,1]){
  approx(time.unit(time.value(t)),t);
  for(const length of [15,16])approx(unwarp(warp(t*length,length,.7),length,.7),t*length);
 }
});

test('Phase 27.8 · W32 a loop region swings as the full song does',()=>{
 const swing=.7;
 for(const origin of [0,1,7,16,33])for(const length of [1,2,3,15,16])for(let pass=0;pass<3;pass++)for(let at=0;at<length;at+=.125){
  const cut=(origin+length)%2&&at>=length-1,here=warp(pass*length+at,length,swing,origin),told=[origin,length,pass,at].join(' ');
  // The last step is straight where the end of the region cuts a pair.
  assert.ok(Math.abs(here-pass*length+origin-(cut?origin+at:warp(origin+at,1000,swing)))<1e-9,told);
  assert.ok(Math.abs(unwarp(here,length,swing,origin)-(pass*length+at))<1e-9,told);
  if(origin%2===0)assert.equal(here,warp(pass*length+at,length,swing));
 }
 // Nothing plays before a first step that comes late, but clips and lanes do.
 assert.equal(unwarp(16.2,16,swing,33),16);const first=unswung(0,16,swing,33);assert.equal(first.pos,0);approx(first.early,swing/2);assert.equal(unswung(2,16,swing,33).early,undefined);
 assert.ok(Math.abs(warpEnd(16,16,swing,33)-16)<1e-6,'a note ends with the region');
});

test('Phase 21 · R9 effect IDs are unique across strips, and older files are repaired',()=>{
 const project=createProject(),eq=makeFx('eq');
 project.master.slots[1]=eq;project.mixer[0].slots[2]=structuredClone(eq);project.mixer[0].slots[4]=structuredClone(eq);
 const doc=toDocument(project,'Duplicate'),ids=d=>[d.project.master,...d.project.mixer].flatMap(s=>s.slots.filter(Boolean).map(f=>f.id));
 assert.throws(()=>validateDocument(roundTrip(doc)),/duplicate effect ID \d+ at Drums · slot 3, already used at Master · slot 2/);
 // An automation lane whose effect is gone must not wake up on a new ID.
 const top=Math.max(...ids(doc))+500;
 doc.project.playlist.clips.push({id:top-1,type:'automation',track:0,start:0,length:16,target:{kind:'effect',id:top,pluginId:'eq',key:'mid'},
  points:[{step:0,value:.5,curve:'linear'},{step:16,value:.5,curve:'linear'}]});
 const repaired=[],fixed=validateDocument(roundTrip(doc),[],repaired);
 assert.equal(repaired.length,2);assert.equal(new Set(ids(fixed)).size,ids(fixed).length);
 assert.equal(fixed.project.master.slots[1].id,eq.id);
 assert.deepEqual([fixed.project.mixer[0].slots[2].id,fixed.project.mixer[0].slots[4].id],[top+1,top+2]);
 assert.deepEqual(validateDocument(roundTrip(doc),[],[]),fixed);
 const again=[];validateDocument(roundTrip(fixed),[],again);assert.equal(again.length,0);validateDocument(roundTrip(fixed));
 const moved=roundTrip(fixed),slots=moved.project.mixer[0].slots;[slots[2],slots[4]]=[slots[4],slots[2]];validateDocument(moved);
 // The highest ID a file may hold leaves no room above it.
 const full=roundTrip(doc);full.project.playlist.clips[0].id=9007199253740990;
 assert.equal(new Set(ids(validateDocument(full,[],[]))).size,ids(full).length);
});
