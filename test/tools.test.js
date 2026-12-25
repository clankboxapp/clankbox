import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {className,findPlugin,folderName} from '../tools/names.mjs';
import {nameTrouble} from '../tools/new.mjs';
import {lines,plain} from '../tools/words.mjs';
import {placeOf} from '../tools/look.mjs';

test('Clankbox 1.2 · a name becomes a folder, and any way to type it finds the folder',()=>{
 for(const [label,id] of [['My Synth','mySynth'],['Bläser Süß','blaserSuss'],['808 Kick','my808Kick'],['O’Brien’s  drum!','oBrienSDrum'],['wobble','wobble'],['../../etc','etc']]){
  assert.equal(folderName(label),id);assert.match(id,/^[a-z][A-Za-z0-9]*$/);assert.match(className(id),/^[A-Z]\w*$/);
 }
 const ids=['chime','mySynth'];
 for(const typed of ['my-synth','My Synth','mySynth','MYSYNTH','src/plugins/mySynth/','src\\plugins\\mySynth'])assert.equal(findPlugin(typed,ids),'mySynth',typed);
 assert.equal(findPlugin('other',ids),undefined);
 assert.equal(nameTrouble('Quite another'),'');
 // Names of plugins with a folder, without one, and names that leave nothing.
 for(const label of ['Chime','kick','','  ','★★','x'.repeat(41)])assert.notEqual(nameTrouble(label),'',label);
});
test('Clankbox 1.2 · the usual mistakes are said in plain words, by whichever browser',()=>{
 for(const [text,words] of [
  ['Expected ")" but found ";"',/There should be "\)" before ";"/],['Unterminated string literal',/quotation mark/],['Unexpected end of file',/bracket/],
  ['fitler is not defined',/"fitler" is not known here/],["Can't find variable: fitler",/"fitler" is not known here/],
  ['e.ctx.createGian is not a function',/"e\.ctx\.createGian" cannot be called/],["Cannot read properties of undefined (reading 'gain')",/before "\.gain" does not exist/],
  ["TypeError: Failed to set the 'value' property on 'AudioParam': The provided float value is non-finite.",/not a number/],
  ['No matching export in "src/core/describe.js" for import "numbr"',/nothing called "numbr"/]
 ])assert.match(plain(text),words,text);
 // What nobody foresaw is passed on and not swallowed.
 assert.equal(plain('Something odd'),'Something odd.');
 assert.deepEqual(lines({file:'a.js',line:3,code:' x=;',text:'T.'}),['a.js, line 3','  x=;','T.']);
 assert.deepEqual(placeOf('Error: x\n at f (file:///C:/My%20Files/100%/src/plugins/mySynth/engine.js:12:5)'),{file:'src/plugins/mySynth/engine.js',line:12});
});
test('Clankbox 1.2 · nothing of npm run dev and npm run check is in the built pages',()=>{
 for(const page of ['index.html','test.html']){
  const text=readFileSync(new URL('../'+page,import.meta.url),'utf8');
  for(const word of ['clankboxDev','clankboxFacts','clankboxShell','EventSource','localhost:8','// tools/'])assert(!text.includes(word),page+' holds '+word);
 }
 // The words stand in the tools, so the search looks for the right ones.
 const tools=['page.js','shell.js','server.mjs'].map(f=>readFileSync(new URL('../tools/'+f,import.meta.url),'utf8')).join('');
 for(const word of ['clankboxDev','clankboxFacts','clankboxShell','EventSource'])assert(tools.includes(word),word);
});
