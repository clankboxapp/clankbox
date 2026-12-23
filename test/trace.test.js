import test from 'node:test';
import assert from 'node:assert/strict';
import {drawFor} from '../src/core/math.js';
import {compareTrace,mixedSong,readTraces} from './trace.mjs';

const {columns,songs,earlier}=readTraces(),at=name=>columns.indexOf(name);
test('Phase 23.3 · a trace shows a missing, extra, late, moved or changed hit',()=>{
 const rows=songs.starter,same=structuredClone(rows);compareTrace('starter',same,rows,columns);
 for(const change of [r=>r.splice(40,1),r=>r.splice(40,0,r[40]),r=>r[40][at('seconds')]+=.001,r=>r[40][at('position')]+=1,
  r=>r[40][at('channel')]++,r=>r[40][at('key')]++,r=>r[40][at('velocity')]*=.9,r=>r[40][at('pan')]=.5,r=>r[40][at('duration')]=9,r=>r[40][at('sounds')]+=2e-6,r=>r[40][at('sounds')]=null,r=>r[40][at('seconds')]+=1e-6,
  r=>r.push(r[0]),r=>[r[0],r[1]]=[r[1],r[0]]]){
  const other=structuredClone(rows);change(other);assert.throws(()=>compareTrace('starter',other,rows,columns),/starter hit \d+: expected/);
 }
});
test('Phase 23.3 · only hits at 1 to 99% probability differ from Phase 23.2',()=>{
 assert.deepEqual(Object.keys(earlier),['phase23-3']);
 const sure=rows=>rows.filter(r=>!(r[at('chance')]>0&&r[at('chance')]<1));
 assert.deepEqual(sure(songs['phase23-3']),sure(earlier['phase23-3']));
 assert.notDeepEqual(songs['phase23-3'],earlier['phase23-3']);
 for(const [id,rows] of Object.entries(songs))if(id!=='phase23-3')assert.deepEqual(sure(rows),rows,id);
});
test('Phase 23.3 · the traced song mixes what the phase asked for',()=>{
 const p=mixedSong()['phase23-3'].project,rows=songs['phase23-3'],sources=new Map();
 for(const r of rows)sources.set(r[at('channel')],(sources.get(r[at('channel')])??new Set()).add(r[at('source')]));
 const muted=p.channels.find(c=>c.mute);
 assert.ok([...sources.values()].some(s=>s.has('step')&&s.has('note')),'steps and notes on one channel');
 assert.ok(p.patterns[0].tracks[muted.id].every(s=>s.on)&&!sources.has(muted.id),'muted');
 assert.ok(Object.values(p.patterns[0].tracks).flat().some(s=>!s.on&&s.velocity===.3&&s.pitch===4),'edited cells that are off');
 assert.ok(rows.some((r,i)=>i&&r[at('source')]==='note'&&JSON.stringify(r)===JSON.stringify(rows[i-1])),'equal notes');
 assert.ok(rows.some(r=>r[at('source')]==='layer')&&p.channels.some(c=>c.type==='drumPads'&&sources.has(c.id)),'layer and pads');
 assert.ok(p.swing>0&&p.playlist.clips.some(c=>c.start%2),'swing and an odd clip');
 for(const chance of [0,.5,1])assert.ok(Object.values(p.patterns[0].tracks).flat().some(s=>s.on&&s.chance===chance),'chance '+chance);
 assert.ok(!rows.some(r=>r[at('chance')]===0),'a 0% step played');
});
test('Phase 23.3 · random hits are even and unrelated between channels',()=>{
 const n=4096,row=(pattern,channel)=>Array.from({length:n},(_,x)=>drawFor(x*4096,pattern,0,channel,x%16)-.5);
 for(const pattern of [1,56]){
  const rows=Array.from({length:12},(_,i)=>row(pattern,47+i));
  for(const [i,a] of rows.entries()){
   const share=a.filter(x=>x<0).length/n;assert.ok(share>.47&&share<.53,'share '+share);
   for(const b of rows.slice(i+1)){const r=a.reduce((sum,x,k)=>sum+x*b[k],0)*12/n;assert.ok(Math.abs(r)<.07,'link '+r);}
  }
 }
 assert.equal(drawFor(4096,1,0,2,3),drawFor(4096,1,0,2,3));
});
