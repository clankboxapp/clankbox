import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {missingNames,screenText} from './screen-names.mjs';
import * as limits from '../src/core/limits.js';

const guide=readFileSync('docs/GUIDE.md','utf8'),help=readFileSync('src/ui/help.js','utf8');
test('Phase 28.3 · every name in bold in the guide is on the screen',()=>{
 const marked=guide.replace(/\*\*([^*\n]+)\*\*/g,'{$1}'),{names,missing}=missingNames(marked,screenText());
 assert(names.size>90,names.size+' names');assert.deepEqual(missing,[]);
});
test('Phase 28.3 · the guide starts with the same recipes as Help, and its numbers are those of the code',()=>{
 for(const recipe of ['firstBeat','firstSong']){
  const steps=[...help.match(RegExp('const '+recipe+'=\\[([^]*?)\\n\\];'))[1].matchAll(/^ '(.*)',?$/gm)].map((m,i)=>(i+1)+'. '+m[1].replace(/\{([^}]+)\}/g,'**$1**'));
  assert.equal(steps.length,8);assert(guide.includes('\n'+steps.join('\n')+'\n'),recipe);
 }
 for(const text of [limits.EXPORT_WARNING_MIB+' MB or more','up to '+limits.HISTORY_COUNT+' edits or '+limits.HISTORY_BYTES/limits.MiB+' MB','Middle C, MIDI note 60, is shown as C5'])assert(guide.includes(text),text);
 const address=readFileSync('src/environment.js','utf8').match(/GUIDE_ADDRESS='([^']+)'/)[1];
 assert(guide.includes(address));assert.equal(help.includes('https://'),false,'the address is in one place');
});
