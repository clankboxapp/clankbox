import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {readDocument,validateDocument} from '../src/core/validation.js';
import {features,projectVersion,unknownFields} from '../src/core/format.js';
import {createProject,makeChannel,toDocument} from '../src/core/project.js';
import {drawFor,hashOf} from '../src/core/math.js';
import {alignSplits} from '../src/core/clips.js';
import {targetInfo} from '../src/core/automation.js';
import {damagedFiles,strangeEverywhere} from '../src/checks/damage.js';
import {oldSongs} from './golden.mjs';
import {pluginTables} from './plugin-tables.mjs';

const fixture=name=>JSON.parse(readFileSync('test/fixtures/'+name+'.json','utf8'));
const open=doc=>validateDocument(structuredClone(doc),[],[]);
// The mixed song has no Hexa Synth, whose curves are records inside a setting.
const withHexa=doc=>{
 const c=makeChannel('hexa');c.id=900001;doc.project.channels.push(c);
 for(const q of doc.project.patterns){q.tracks[c.id]=structuredClone(Object.values(q.tracks)[0]);q.notes[c.id]=[];}
 return doc;
};
const audioClip=(id,more)=>({id,type:'audio',track:0,start:0,offset:0,length:1,sampleId:'hit',name:'Hit',syncTempo:false,sourceBpm:120,...more});
const message=doc=>{try{open(doc);return '';}catch(e){return e.message;}};
test('Phase 26.2 · one song of every format from 1 to 8 opens as format 9 and stays the same after that',()=>{
 const old=oldSongs();assert.deepEqual(Object.values(old).map(d=>d.version),[1,2,3,4,5,6,7,8]);
 for(const doc of Object.values(old)){
  const now=open(doc);assert.equal(now.version,9);assert.equal(now.madeBy,'format '+doc.version);
  assert.deepEqual(open(now),now);assert.deepEqual(unknownFields(now),[],'format '+doc.version);
 }
 for(const f of readdirSync('test/fixtures')){const doc=JSON.parse(readFileSync('test/fixtures/'+f,'utf8'));if(doc.project)assert.deepEqual(unknownFields(open(doc)),[],f);}
});
test('Phase 26.2 · a song names what it needs, and a build without it opens nothing',()=>{
 const doc=toDocument(createProject(true),'Needs');assert.deepEqual(doc.needs,[]);assert.equal(message(doc),'');
 doc.needs=[{feature:'fractional-tempo',build:'30'},{feature:'tempo-map',build:'31.2'}];doc.project.tempo=120.5;
 assert.match(message(doc),/needs Clankbox 31\.2 or newer, because it uses fractional-tempo, tempo-map\. Open clankbox\.app for the newest version\./);
 for(const bad of [{},[{}],[{feature:'x'}],[{feature:'x',build:'soon'}]])assert.match(message({...doc,needs:bad}),/list of needs/);
 assert.match(message({...doc,version:10,savedBy:'31.0.0',needs:'anything',project:7}),/format 10, saved by Clankbox 31\.0\.0.*needs a newer version/);
 // A build that has the feature opens the same file.
 try{for(const {feature,build} of doc.needs)features[feature]={build,used:p=>p.tempo%1!==0};
  assert.match(message(doc),/tempo must be an integer/);doc.project.tempo=120;assert.equal(message(doc),'');
  assert.deepEqual(toDocument(createProject(true)).needs,[]);
 }finally{for(const {feature} of doc.needs)delete features[feature];}
});
test('Phase 26.2 · an unknown field is kept and named on every part of a song',()=>{
 const {doc,places}=strangeEverywhere(open(withHexa(fixture('phase23-3')))),now=open(doc),found=unknownFields(now);
 assert.deepEqual(now,doc);
 for(const place of places)assert.ok(found.some(f=>f.startsWith(place+' · strange')),place+' is not named: '+found.join(', '));
});
test('Phase 26.2 · random results follow the written formula',()=>{
 // Worked examples of docs/FORMAT.md. They may never change.
 const written=[...readFileSync('docs/FORMAT.md','utf8').matchAll(/drawFor\(([\d, ]+)\) = (0\.\d+)/g)];assert.ok(written.length>=3);
 for(const [,parts,value] of written)assert.equal(drawFor(...parts.split(',').map(Number)).toFixed(9),value,parts);
 const seeds=[...readFileSync('docs/FORMAT.md','utf8').matchAll(/hashOf\(([\d, ]+)\) = (\d+)/g)];assert.ok(seeds.length>=2);
 for(const [,parts,value] of seeds)assert.equal(hashOf(...parts.split(',').map(Number)),Number(value),parts);
});
test('Phase 26.2 · 2,400 damaged files give a clear message or a whole song',()=>{
 const count={};let opened=0;
 for(const {kind,text} of damagedFiles(['phase23-3','phase17','phase8'].map(f=>readFileSync('test/fixtures/'+f+'.json','utf8')),800)){
  count[kind]=(count[kind]??0)+1;let doc;
  try{doc=readDocument(text);}
  catch(e){assert.ok(e.constructor===Error&&e.message.length>10&&!/undefined|\[object|is not a function|Cannot read/.test(e.message),kind+' · '+e.stack);continue;}
  opened++;assert.equal(open(doc).version,projectVersion,kind);unknownFields(open(doc));
 }
 console.log('Damaged files: '+JSON.stringify(count)+', '+opened+' still whole');
 assert.equal(Object.values(count).reduce((a,b)=>a+b),2400);
});
test('Phase 27.7 · the plugin tables of the format are those of the code',()=>{
 assert.equal(readFileSync('docs/FORMAT-PLUGINS.md','utf8').replaceAll('\r\n','\n'),pluginTables(),'Run node test/plugin-tables.mjs, and give a plugin with a new setting a new version');
});
// A song with one of everything that the document describes.
function everything(){
 const doc=JSON.parse(readFileSync('docs/FORMAT-EXAMPLE.json','utf8')),p=doc.project,target={kind:'strip',id:1,key:'send0'};
 for(const type of ['hexa','tripleOsc','synth','drumPads','sampler','layer']){
  const c=makeChannel(type);c.id=100+p.channels.length;p.channels.push(c);
  if(type==='sampler')Object.assign(c,{sampleId:'s',start:0,end:1,loopStart:0,loopEnd:1,zones:[{sampleId:'s',low:0,high:60,root:48}]});
  if(type==='drumPads')c.kit.pads[0].layers=[{sampleId:'s',name:'s',reverse:false,volume:1,pan:0,tune:0,low:0,high:100}];
  if(type==='layer')c.targets=[10];
  for(const q of p.patterns){q.tracks[c.id]=structuredClone(q.tracks[10]);q.notes[c.id]=[];}
 }
 p.channels[0].preset='P';p.playlist.clips[1].offset=0;
 p.channels[0].macros=[{id:1,name:'M',value:.5,mappings:[{target,min:0,max:1,invert:false}]}];
 p.playlist.clips.push({id:50,type:'audio',track:2,start:0,length:1,offset:0,sampleId:'s',name:'s',syncTempo:false,sourceBpm:122,follow:51});
 doc.samples=[{id:'s',name:'s',author:'',source:'',licence:'own',tags:[],rootNote:null,size:4,hash:'0'.repeat(64),original:{id:'t',name:'t',size:4}}];
 return doc;
}
test('Phase 27.7 · only the fields that the format names may be missing',()=>{
 const doc=everything(),free=new Set();assert.equal(message(doc),'');
 (function look(x,path){
  if(!x||typeof x!=='object')return;
  if(Array.isArray(x)){
   // One of each shape is enough: 32 pads and 20 strips are all alike.
   const seen=new Set();
   x.forEach((v,i)=>{const shape=v&&typeof v==='object'?[v.type,v.pluginId,v.kind,Object.keys(v)].join():typeof v;if(!seen.has(shape))look(v,[...path,i]);seen.add(shape);});return;
  }
  for(const key of Object.keys(x)){
   const kept=x[key];
   if(!/^\d+$/.test(key)){delete x[key];if(!message(doc))free.add(key);x[key]=kept;}
   if(!/^op[2-6]/.test(key))look(kept,[...path,key]);
  }
 })(doc,[]);
 const text=readFileSync('docs/FORMAT.md','utf8'),table=text.slice(text.indexOf('**Fields that may be missing.**'),text.indexOf('**A field that is added after the lock'));
 const named=[...table.matchAll(/^\| (`.*?) \|/gm)].flatMap(m=>[...m[1].split(' of ')[0].matchAll(/`(\w+)`/g)].map(x=>x[1]));
 assert.deepEqual([...free].sort(),named.sort());
});
test('Phase 27.7 · the limits in the format are where the code has them',()=>{
 const p=d=>d.project,last=(a,i)=>a.at(i),opens=(edit,ok,what)=>{const doc=everything();edit(doc);assert.equal(!message(doc),ok,what+' '+message(doc));};
 for(const [what,edit,ok,past] of [
  ['tempo',(d,v)=>p(d).tempo=v,300,301],['swing',(d,v)=>p(d).swing=v,1,1.01],['strips',(d,v)=>p(d).mixer.length=v,20,19],['tracks',(d,v)=>p(d).playlist.tracks.length=v,16,15],
  ['name of the song',(d,v)=>d.name=v,'x'.repeat(5000),'  '],['preset',(d,v)=>last(p(d).channels,-4).preset=v,'',5],['madeBy',(d,v)=>d.madeBy=v,'my tool',''],
  ['note length',(d,v)=>p(d).patterns[0].notes[12][0].length=v,.000001,0],['key',(d,v)=>p(d).patterns[0].notes[12][0].key=v,127,60.5],
  ['step pitch',(d,v)=>p(d).patterns[0].tracks[10][0].pitch=v,-24,-25],['channel ID',(d,v)=>p(d).playlist.clips[0].id=v,9007199253740990,9007199253740991],
  ['output of a return',(d,v)=>p(d).mixer[16].output=v,0,1],['route',(d,v)=>p(d).channels[0].route=v,16,17],['loop end',(d,v)=>p(d).channels.find(c=>c.type==='sampler').loopEnd=v,1,1.1],
  ['automation points',(d,v)=>p(d).playlist.clips[1].points[1].step=v,32,0],['cycle',(d,v)=>p(d).channels.find(c=>c.type==='tripleOsc').o1Cycle=v,'','x'],
  ['articulation',(d,v)=>p(d).channels.find(c=>c.type==='hexa').op1ArtPan.env.y[1]=v,-1,-1.1],['Layer in a Layer',(d,v)=>last(p(d).channels,-1).targets=[v],10,last(everything().project.channels,-1).id]
 ]){opens(d=>edit(d,ok),true,what);opens(d=>edit(d,past),false,what+' past its limit');}
 // Two effects with one ID are repaired. Any other double ID is refused.
 const twice=everything();twice.project.mixer[2].slots[0]=structuredClone(twice.project.mixer[1].slots[0]);const said=[];
 assert.notEqual(validateDocument(twice,[],said).project.mixer[2].slots[0].id,40);assert.equal(said.length,1);
 opens(d=>p(d).playlist.clips[1].id=30,false,'double clip ID');
});
test('Phase 27.9 · U14 the rules that docs/FORMAT.md left out are the ones the code has',()=>{
 const base=()=>toDocument(createProject(true),'Rules'),known=(doc,id)=>{doc.samples=[{id,name:'Hit',author:'',source:'',licence:'CC0',tags:[],rootNote:null}];return doc;};
 // The ID of a sound is text.
 assert.equal(message(known(base(),'7')),'');assert.match(message(known(base(),7)),/sample ID/);
 // A Sampler has a sound.
 const sampler=id=>{const doc=base(),c=Object.assign(makeChannel('sampler'),{id:900001,zones:[],start:0,end:1,loopStart:0,loopEnd:1,sampleId:id});doc.project.channels.push(c);for(const q of doc.project.patterns){q.tracks[c.id]=structuredClone(Object.values(q.tracks)[0]);q.notes[c.id]=[];}return doc;};
 assert.equal(message(sampler('hit')),'');for(const bad of [null,'',5,undefined])assert.match(message(sampler(bad)),/sample reference/);
 // The right piece of a split starts where the left one ends. At 120 BPM a second has eight steps.
 const start=(left,right)=>{const clips=[audioClip(1,left),audioClip(2,{start:40,follow:1,...right})],loose=alignSplits(clips,120);return [clips[1].start,clips[1].follow,loose.length];};
 assert.deepEqual(start({},{}),[8,1,0]);
 for(const [left,right] of [[{},{track:1}],[{},{sampleId:'other'}],[{type:'pattern'},{}],[{},{follow:9}],[{},{follow:2}]])assert.deepEqual(start(left,right),[40,undefined,1]);
 // In a circle one piece loses it and stays, the others are placed after that one. A second has eight steps.
 const circle=follows=>{const clips=follows.map((follow,i)=>audioClip(i+1,{start:40+100*i,follow})),loose=alignSplits(clips,120);return [clips.map(c=>c.start),clips.map(c=>c.follow),loose.map(c=>c.id)];};
 assert.deepEqual(circle([2,1]),[[148,140],[2,undefined],[2]]);assert.deepEqual(circle([3,1,2]),[[156,140,148],[3,undefined,2],[2]]);
 // The first clip only leads into the circle of the other two, and where it enters decides which of them stays.
 assert.deepEqual(circle([3,3,2]),[[156,140,148],[3,undefined,2],[2]]);assert.deepEqual(circle([2,3,2]),[[256,248,240],[2,3,undefined],[3]]);
 // An ID counts by its lowest 32 bits.
 for(const id of [4294967297,2**40+5,9007199253740990]){
  assert.equal(drawFor(0,1,0,id,3),drawFor(0,1,0,id%4294967296,3));assert.equal(Math.imul(id,65537),Math.imul(id%4294967296,65537));
 }
 // A setting that cannot be automated: a clip on it opens and has nothing to move, a macro on it is refused.
 const doc=base(),kick=doc.project.channels[0],target={kind:'channel',id:kick.id,pluginId:kick.pluginId,key:'nothing'};
 doc.project.playlist.clips.push({id:950001,type:'automation',track:0,start:0,length:16,target,points:[{step:0,value:0,curve:'linear'},{step:16,value:1,curve:'linear'}]});
 assert.equal(message(doc),'');assert.equal(targetInfo(target,doc.project),null);assert.deepEqual(open(doc).project.playlist.clips.at(-1),doc.project.playlist.clips.at(-1));
 doc.project.channels[1].macros=[{id:950002,name:'M',value:.5,mappings:[{target,min:0,max:1,invert:false}]}];assert.match(message(doc),/non-automatable/);
 doc.project.channels[1].macros=[];doc.project.playlist.clips.at(-1).target={kind:'strip',id:3,key:'width'};assert.match(message(doc),/automation target/);
});
