import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decide,previousArchive} from './plan.mjs';
import {readFileSync,readdirSync} from 'node:fs';
import {groupOf,partOf,parts,phaseFilter,quietPatterns} from '../src/checks/groups.js';

const skipped=(files,options)=>decide(files,options).skip.join(' ');
test('only groups that nothing touched are skipped, and doubt runs everything',()=>{
 assert.equal(skipped([]),'osc hexa pads effects timing');
 assert.equal(skipped(['ui/help.js','ui/projects.js']),'osc hexa pads effects timing');
 assert.equal(skipped(['ui/hexa.js']),'osc pads effects timing');
 assert.equal(skipped(['engine/hexa.js']),'osc pads effects');
 assert.equal(skipped(['engine/processors.worklet.js']),'pads');
 assert.equal(skipped(['ui/mixer.js']),'osc hexa pads timing');
 for(const file of ['core/project.js','engine/voices.js','plugins.js','ui/controls.js','ui/presets.js','index.html','ui/brand-new.js','core/registry.js'])
  assert.equal(skipped([file]),'',file);
});
test('plugin folders and changed checks run what belongs to them',()=>{
 const kind=id=>({echo:'effect',bell:'instrument'})[id]??null;
 assert.equal(skipped(['plugins/echo/audio.worklet.js'],{kind}),'osc hexa pads');
 assert.equal(skipped(['plugins/bell/engine.js'],{kind}),'osc hexa pads effects');
 assert.equal(skipped(['plugins/gone/plugin.js'],{kind}),'');
 const read=()=>"await test('Phase 20 · every preset',f);await test('Phase 25 · new',f);";
 assert.equal(skipped(['checks/new.js'],{read}),'osc pads effects timing');
 assert.equal(skipped(['checks/new.js'],{read,imported:new Set(['checks/new.js'])}),'');
 assert.equal(skipped(['checks/groups.js'],{read:()=>'export const groups={};'}),'');
});
test('the previous archive is the highest one below this version',()=>{
 const names=['ClankerStudio Phase 23.4','ClankerStudio Phase 9','ClankerStudio Phase 23.10','ClankerStudio Phase 24','ClankerStudio Phase 23.4.zip','Clankbox Phase 26','src'];
 assert.equal(previousArchive('24',names),'ClankerStudio Phase 23.10');
 assert.equal(previousArchive('24.1',names),'ClankerStudio Phase 24');
 // The app was renamed with Phase 26, and its archives with it.
 assert.equal(previousArchive('26',names),'ClankerStudio Phase 24');assert.equal(previousArchive('26.1',names),'Clankbox Phase 26');
 assert.equal(previousArchive('9',names),null);
});
test('any phase number picks its own checks and no others',()=>{
 const names=['Phase 2 · a','Phase 24 · b','Phase 24.1 · c','Phase 240 · d','Timeline gestures'];
 assert.deepEqual(names.filter(phaseFilter('24')),['Phase 24 · b','Phase 24.1 · c']);
 assert.deepEqual(names.filter(phaseFilter('24.1')),['Phase 24.1 · c']);
 assert.deepEqual(names.filter(phaseFilter('')),names);
 assert.throws(()=>phaseFilter('banana'),/Unknown phase/);
 assert.equal(groupOf('Phase 16 · scheduler lateness at 8 and 32 voices · synth'),'speed');
 assert.equal(groupOf('Phase 16 · scheduler lateness at 8 and 32 voices · fmDuo'),'timing');
 assert.equal(groupOf('Phase 21 · R3 a requested download is not a save'),null);
});
test('Phase 27.1 · every check belongs to one part of the run, and doubt is live',()=>{
 const source=readdirSync('src/checks').filter(f=>f.endsWith('.js')).map(f=>readFileSync('src/checks/'+f,'utf8')).join('\n');
 const names=[...source.matchAll(/\btest\((['"`])(.*?)\1/g)].map(m=>m[2]);assert.ok(names.length>200);
 for(const pattern of quietPatterns)assert.ok(names.some(name=>pattern.test(name)),pattern+' names no check');
 assert.equal(partOf('Phase 99 · brand new'),'live');
 // The end of a phase runs every part in every browser.
 const run=readFileSync('test/all.mjs','utf8');assert.deepEqual(parts,['live','1','2','3','4','5']);
 assert.match(run,/\['5','2','4','1','3'\]\.flatMap\(part=>names\.map/);assert.match(run,/part:'live'/);
});
