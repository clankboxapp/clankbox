// Event traces: every hit each song triggers, in order. They catch a missing,
// late, moved or wrong hit that length, peak and RMS would let through.
// test/traces.json was recorded from Phase 23.2 before anything was fixed.
// `earlier` keeps the 23.2 trace of a song that a phase changed on purpose.
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';

export const readTraces=()=>JSON.parse(readFileSync('test/traces.json','utf8'));
export const mixedSong=()=>({'phase23-3':JSON.parse(readFileSync('test/fixtures/phase23-3.json','utf8'))});
export function compareTrace(id,rows,expected,columns){
 // How long a voice sounds is a difference of two times. Where that is halfway
 // between two millionths of a second, its last digit depends on where in the
 // render the song begins.
 const sounds=columns.indexOf('sounds'),same=(x,y,k)=>x===y||k===sounds&&x!=null&&y!=null&&Math.abs(x-y)<1.5e-6;
 const show=row=>row?columns.map((name,i)=>name+' '+row[i]).join(', '):'nothing';
 for(let i=0;i<Math.max(rows.length,expected.length);i++){
  const a=rows[i],b=expected[i];
  if(!a||!b||a.length!==b.length||a.some((x,k)=>!same(x,b[k],k)))
   assert.fail(id+' hit '+(i+1)+': expected '+show(b)+'; got '+show(a));
 }
}
export function compareTraces(traces){
 const {columns,songs}=readTraces();
 assert.deepEqual(Object.keys(traces).sort(),Object.keys(songs).sort(),'traced songs');
 for(const [id,rows] of Object.entries(traces))compareTrace(id,rows,songs[id],columns);
 console.log('Event traces: '+Object.keys(traces).length+' songs, '+Object.values(traces).reduce((n,r)=>n+r.length,0)+' hits passed.');
}
