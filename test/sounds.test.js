import test from 'node:test';
import assert from 'node:assert/strict';
import phase9 from './fixtures/phase9.json' with {type:'json'};
import {validateDocument} from '../src/core/validation.js';
import {sampleRefs,samplerDefaults,sampleRateFor} from '../src/core/project.js';
import {nearestZone,zoneSettings,metadata,validMetadata,validZones,reviewItems} from '../src/core/sounds.js';
import {starter,factoryPCM,bowedId,starterZones} from '../src/core/starter.js';

test('Phase 9 sampler and audio clip migrate without inventing rights',()=>{
 const v4=validateDocument(phase9);
 assert.equal(phase9.version,3);
 assert.equal(v4.version,9);
 assert.deepEqual(v4.samples[0],{...phase9.samples[0],author:'',source:'',tags:[],licence:'unknown',rootNote:null});
 assert.deepEqual(v4.project.channels.at(-1).zones,[]);
 assert.deepEqual(v4.project.playlist,phase9.project.playlist);
 assert.deepEqual(validateDocument(JSON.parse(JSON.stringify(v4))),v4);
 v4.samples[0].licence='free';
 assert.throws(()=>validateDocument(v4),/metadata/);
});

test('Credit review includes unknown and CC-BY only, MIDI zero is a valid root',()=>{
 const items=['CC0','CC-BY','own','other'].map(licence=>metadata({name:'A',licence,rootNote:0}));
 assert.deepEqual(reviewItems(items).map(item=>item.licence),['CC-BY','unknown']);
 assert.ok(items.every(validMetadata));
 assert.equal(samplerDefaults(items[0],2).root,0);
 assert.equal(validMetadata({...items[0],rootNote:128}),false);
});

test('Zone selection handles edges, gaps and overlaps, preserving relative trim and root pitch',()=>{
 const zones=starterZones(bowedId),[a,b,c]=zones;
 assert.ok(validZones(zones));
 assert.equal(nearestZone(zones,54),a);
 assert.equal(nearestZone(zones,55),b);
 assert.equal(nearestZone(zones,127),c);
 a.high=48;b.low=60;
 assert.equal(nearestZone(zones,53),a);
 assert.equal(nearestZone(zones,55),b);
 a.high=70;
 assert.equal(nearestZone(zones,62),b);
 const channel={...samplerDefaults(starter.get(bowedId),2),zones,start:.1,loopStart:.4};
 const view=zoneSettings(channel,c,2,4);
 assert.equal(view.start,.2);assert.equal(view.loopStart,.8);assert.equal(view.end,4);
 assert.equal(sampleRateFor(view,84),2);
 assert.equal(channel.root,60);
 const v4=validateDocument(phase9);
 v4.project.channels.at(-1).zones=zones;
 const ids=sampleRefs(validateDocument(v4).project);
 assert.ok(zones.every(z=>ids.has(z.sampleId)));
 c.high=c.low-1;
 assert.throws(()=>validateDocument(v4),/sample zones/);
});

test('All factory sounds generate finite non-silent reproducible PCM with CC0 metadata',()=>{
 const kinds=new Set();
 for(const item of starter.values()){
  assert.ok(validMetadata(item));assert.equal(item.licence,'CC0');
  kinds.add(item.kind);
  const pcm=factoryPCM(item),data=pcm.getChannelData(0);
  assert.equal(pcm.length/pcm.sampleRate,item.duration);
  assert.ok(data.every(n=>Number.isFinite(n)&&Math.abs(n)<=1),item.name);
  assert.ok(data.some(n=>Math.abs(n)>.05),item.name);
  assert.deepEqual(data,factoryPCM(item).getChannelData(0));
 }
 assert.deepEqual([...kinds],['kick','snare','hat','clap','bass','pad','riser','string']);
});
