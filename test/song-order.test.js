import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Project,createProject,makePattern,patternClip} from '../src/core/project.js';
import {inOrder,orderChanges,orderOf,sameOrder} from '../src/core/song-order.js';
import {nameWith} from '../src/core/free-name.js';
import {TEXT} from '../src/core/limits.js';

const patterns=['A','B'].map(name=>makePattern(name,[],16));Object.assign(Project,createProject(true));Project.patterns=patterns;
const clip=(p,track,start,more={})=>({...patternClip(patterns[p],track,start),...more});
test('Clankbox 1.7 · Song order: the same order is no change, and a new one keeps every clip as it is but for its place',()=>{
 const sound={id:900,type:'audio',track:0,start:5,length:1},clips=[clip(0,2,16),sound,clip(1,1,0,{length:12,offset:4})],entries=orderOf(clips);
 assert(sameOrder(clips,entries));assert.deepEqual(entries.map(e=>e.clip),[clips[2],clips[0]]);assert.deepEqual(orderChanges(clips,entries),{layered:false,gaps:true,longer:-4});
 const turned=[entries[1],{patternId:patterns[1].id},entries[0]];assert(!sameOrder(clips,turned));const now=inOrder(clips,turned);
 assert.equal(now[0],sound);assert.deepEqual(now[1],{...clips[0],start:0});assert.deepEqual([now[2].track,now[2].start,now[2].length],[2,16,16]);assert.deepEqual(now[3],{...clips[2],start:32});assert.equal(clips[0].start,16);
 assert(!sameOrder(clips,entries.slice(1)));assert(!sameOrder([],[{patternId:patterns[0].id}]));assert.deepEqual(orderChanges([clip(0,0,0),clip(1,1,8)],[]),{layered:true,gaps:false,longer:-24});
});
test('Clankbox 1.7 · a name with something behind it always fits, and no letter is cut in half',()=>{
 assert.equal(nameWith('Beat',' copy'),'Beat copy');const long=nameWith('x'.repeat(TEXT),' copy');assert.equal(long.length,TEXT);assert(long.endsWith('x copy'));
 const half=nameWith('x'.repeat(TEXT-6)+'🎹🎹',' copy');assert(half.isWellFormed?.()??true);assert(half.length<=TEXT&&half.endsWith('x copy'));
});
