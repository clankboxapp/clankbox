import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {shownVersion} from '../build.mjs';
import {validateDocument} from '../src/core/validation.js';
import {known,unknownFields} from '../src/core/format.js';
import {plugins} from '../src/core/registry.js';

// The two files of version 9 as Clankbox 1.0 wrote them. They are never written again, whatever fails here.
// A field, a plugin or a setting that comes after 1.0 is named in this list instead.
// Since 1.4: Wave Synth and the arpeggiator of a channel. test/arp.test.js and test/wave.test.js look at them. Since 1.6: takes, in test/voice-take.test.js. Since 1.7: stretch and the timing of takes, in test/stretch.test.js.
// Since 1.5: Stutter, see test/stutter.test.js. Since 1.8: the Multiband compressor, see test/multiband.test.js, the Vocoder, Acid Bass and the Transient shaper. Since 2.0: the two kinds that open a plugin from a file, see src/checks/open-plugins.js.
const later=['wave','channel app · arp','arpeggiator','stutter','multiband','vocoder','acid','transient','pluck','grain','openInstrument','openEffect','audio clip · takes','audio clip · stretch','stretch','audio clip · timing','take timing'];
const sha=b=>createHash('sha256').update(b).digest('hex'),bytes=f=>readFileSync('test/locked/'+f);
const open=(doc,said=[])=>validateDocument(structuredClone(doc),said,said);
const locked=JSON.parse(bytes('v9.json'));
test('Clankbox 1.0 · the two locked files are the ones of the first release',()=>{
 assert.equal(sha(bytes('v9.json')),'833cf94514d29303495674d7cfd2dcb27ce63c331feefcacc886749e5c4580c1');
 assert.equal(sha(bytes('song.clankbox')),'88be4c9cc8e7d850caa69edd06a2b66d1e9ae5d6264c073a59c3c8cd500d06be');
});
test('Clankbox 1.0 · the locked song uses every field, and opening it changes none',()=>{
 const said=[];assert.deepEqual(open(locked,said),locked);assert.deepEqual(said,[]);assert.deepEqual(unknownFields(open(locked)),[]);
 const p=locked.project,strips=[p.master,...p.mixer],macros=p.channels.flatMap(c=>c.macros),mappings=macros.flatMap(m=>m.mappings),clips=type=>p.playlist.clips.filter(c=>c.type===type);
 const pads=p.channels.find(c=>c.kit).kit.pads,records={file:[locked],project:[p],channel:p.channels,'channel app':p.channels.map(c=>c.app),kit:p.channels.filter(c=>c.kit).map(c=>c.kit),
  keyboard:[p.performance],macro:macros,mapping:mappings,target:[...mappings,...clips('automation')].map(m=>m.target),pattern:p.patterns,step:p.patterns.flatMap(q=>Object.values(q.tracks).flat()),
  note:p.patterns.flatMap(q=>Object.values(q.notes).flat()),mixer:p.mixer,master:[p.master],effect:strips.flatMap(s=>s.slots).filter(Boolean),Timeline:[p.playlist],track:p.playlist.tracks,
  'pattern clip':clips('pattern'),'audio clip':clips('audio'),'automation clip':clips('automation'),point:clips('automation').flatMap(c=>c.points),
  sound:locked.samples,'original sound':locked.samples.map(s=>s.original).filter(Boolean),zone:p.channels.flatMap(c=>c.zones??[]),pad:pads,'pad layer':pads.flatMap(x=>x.layers)};
 const missing=[];
 for(const [kind,fields] of Object.entries(known))if(!later.includes(kind)){
  assert(records[kind]?.length,'the locked song has no '+kind);const there=new Set(records[kind].flatMap(r=>Object.keys(r)));
  for(const field of fields)if(field&&!there.has(field)&&!later.includes(kind+' · '+field))missing.push(kind+' · '+field);
 }
 assert.deepEqual(missing,[]);
});
test('Clankbox 1.0 · the locked song has every instrument and effect, with every setting away from its default',()=>{
 const p=locked.project,effects=[p.master,...p.mixer].flatMap(s=>s.slots).filter(Boolean),plain=[];
 for(const [id,def] of plugins)if(!later.includes(id)){
  const item=def.kind==='effect'?effects.find(f=>f.type===id):p.channels.find(c=>c.type===id);assert(item,'the locked song has no '+id);
  const values=def.kind==='effect'?item.values:def.valueKey?item[def.valueKey]:item;
  for(const [key,param] of Object.entries(def.params)){
   const value=key.split('.').reduce((x,k)=>x?.[k],values);
   if(!later.includes(id+' · '+key)&&(value===undefined||JSON.stringify(value)===JSON.stringify(param.default)))plain.push(id+' · '+key);
  }
 }
 assert.deepEqual(plain,[]);
});
test('Clankbox 1.0 · the locked song with a sound is laid out as docs/FORMAT.md says',()=>{
 const b=bytes('song.clankbox'),end=76+b.readUInt32LE(8),index=JSON.parse(b.subarray(76,end));
 assert.equal(b.subarray(0,8).toString(),'CLANKSG1');assert.equal(b.subarray(12,76).toString(),sha(b.subarray(76,end)));
 assert.equal(index.version,1);assert.deepEqual(open(index.song),index.song);assert.equal(index.items.length,1);
 const [item]=index.items;assert.equal(b.length,end+item.size);assert.equal(sha(b.subarray(end)),item.hash);assert.equal(index.song.samples[0].hash,item.hash);
});
test('Clankbox 1.0 · songs of 23.4, 27.9 and 28.3 open in 1.0 and save again',()=>{
 for(const from of ['23.4','27.9','28.3']){
  const old=JSON.parse(readFileSync('test/fixtures/saved-by-'+from+'.json','utf8')),said=[],now=open(old,said);
  assert.deepEqual(said,[],from);assert.equal(now.version,9);assert.deepEqual(now.needs,[]);assert.equal(now.madeBy,from==='23.4'?'format 8':from);
  assert.deepEqual(open(now),now,from+' saved again');
 }
});
test('Clankbox 1.0 · 1.0 is never shown as 1, and a new song says which build made it',()=>{
 for(const [version,shown] of [['1.0.0','1.0'],['1.0.1','1.0.1'],['1.2.0','1.2'],['2.0.0','2.0'],['10.0.0','10.0'],['28.3.0','28.3']])assert.equal(shownVersion(version),shown);
 const {version}=JSON.parse(readFileSync('package.json','utf8')),page=readFileSync('index.html','utf8');
 assert(page.includes('Clankbox '+shownVersion(version)+'</small>'),'the first screen');
 // Text in quotes or on the page. A comment may speak of an earlier build.
 const strings=[...page.matchAll(/(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)].map(m=>m[2]);
 assert.deepEqual(strings.filter(s=>/\bPhase \d|Clankbox 1(?![.\d])/.test(s)),[]);
});
