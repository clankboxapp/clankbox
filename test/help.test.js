import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {missingNames,screenText} from './screen-names.mjs';

test('Phase 28.3 · every name that Help marks is on the screen',()=>{
 const help=readFileSync('src/ui/help.js','utf8').split('const shortcuts=')[1],screen=screenText();
 const {names,missing}=missingNames(help,screen);
 assert(names.size>20,names.size+' names');assert.deepEqual(missing,[]);
 assert.deepEqual(missingNames('{Playlist view} {Kick}',"'Kick'").missing,['Playlist view'],'the test finds a wrong name');
 assert(help.match(/const firstBeat=\[([^]*?)\n\];/)[1].trim().split('\n').length<=8,'at most eight steps');
});
