// The counter: which edits count as made by hand, and what is left of them. test/counter.mjs has the browser and a server.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {BY_HAND,added,still} from '../src/ui/counter.js';

const song=(steps,notes=[])=>({patterns:[{id:1,tracks:{7:Array.from({length:16},(_,i)=>({on:steps.includes(i)}))},notes:{7:notes.map(([id,start])=>({id,start}))}}]});
test('Clankbox 1.8.1 · the counter knows what is new, what moved and what became a note',()=>{
 assert.deepEqual(added(song([0,4]),song([0,4,8])),['1/7/8']);assert.deepEqual(added(song([0,4]),song([0])),[]);
 assert.deepEqual(added(song([],[[5,0]]),song([],[[5,3],[6,2.5]])),['n6'],'a note that moved is the same one');
 // The first note in a channel with steps turns those steps into notes.
 assert.deepEqual(added(song([0,4,8]),song([],[[11,0],[12,4],[13,8],[14,9]])),['n14'],'steps that became notes');
 const made=['1/7/0','1/7/4','n6'];assert.equal(still(made,song([0,4],[[6,2]])),3);assert.equal(still(made,song([0])),1,'taken away again');assert.equal(still(made,song([],[[20,0],[21,4],[6,9]])),3,'converted');assert.equal(still(made,song([])),0);
});
test('Clankbox 1.8.1 · every edit that counts exists, and those that place notes by themselves do not count',()=>{
 const files=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(f=>f.isDirectory()?files(dir+'/'+f.name):f.name.endsWith('.js')&&f.name!=='counter.js'?[dir+'/'+f.name]:[]);
 const code=['src/ui','src/plugins'].flatMap(files).map(f=>readFileSync(f,'utf8')).join('\n');
 for(const label of BY_HAND)assert(code.includes("'"+label+"'")||label==='Add Acid Bass note'&&code.includes("(h?'Remove':'Add')+' Acid Bass note'"),'no such edit: '+label);
 for(const label of ['Paste notes','Repeat notes','Surprise','New Acid Bass pattern','Clone pattern','Edit steps','Turn arpeggio into notes','Convert steps to notes','Chop a loop','Add part','Create pattern','Create beat'])assert(!BY_HAND.has(label),label);
 for(const label of ['Paste notes','Repeat notes','Surprise','New Acid Bass pattern','Clone pattern','Edit steps','Turn arpeggio into notes','Chop a loop'])assert(code.includes("'"+label+"'"),'renamed: '+label);
});
test('Clankbox 1.8.1 · all that is sent stands in one file, and only one word goes along',()=>{
 const code=readFileSync('src/ui/counter.js','utf8');assert.equal(code.match(/fetch\(/g).length,1);assert(!/body:|headers:/.test(code));assert.match(code,/COUNTING=true,HOME='https:\/\/clankbox\.app'/);assert.deepEqual([...code.matchAll(/tell\('(\w+)'\)/g)].map(m=>m[1]).sort(),['beat','open','phone','wav']);
});
