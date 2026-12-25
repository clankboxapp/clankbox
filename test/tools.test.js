import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {changes} from '../tools/changes.mjs';
import {className,findPlugin,folderName} from '../tools/names.mjs';
import {nameTrouble} from '../tools/new.mjs';
import {lines,plain} from '../tools/words.mjs';
import {placeOf} from '../tools/look.mjs';
import {connect} from 'node:net';
import {networkInterfaces} from 'node:os';
import {serve} from '../tools/server.mjs';

test('Clankbox 1.1 · a name becomes a folder, and any way to type it finds the folder',()=>{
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
test('Clankbox 1.1 · the usual mistakes are said in plain words, by whichever browser',()=>{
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
test('Clankbox 1.1 · nothing of npm run dev and npm run check is in the built pages',()=>{
 for(const page of ['index.html','test.html']){
  const text=readFileSync(new URL('../'+page,import.meta.url),'utf8');
  for(const word of ['clankboxDev','clankboxFacts','clankboxShell','EventSource','localhost:8','// tools/'])assert(!text.includes(word),page+' holds '+word);
 }
 // The words stand in the tools, so the search looks for the right ones.
 const tools=['page.js','shell.js','server.mjs'].map(f=>readFileSync(new URL('../tools/'+f,import.meta.url),'utf8')).join('');
 for(const word of ['clankboxDev','clankboxFacts','clankboxShell','EventSource'])assert(tools.includes(word),word);
});
test('Clankbox 1.1 · the page of npm run dev answers this computer and nobody else',async()=>{
 const page=await serve(),{hostname,port}=new URL(page.address),opens=host=>new Promise(done=>{const s=connect({host,port:Number(port),timeout:1500});for(const [on,yes] of [['connect',true],['error',false],['timeout',false]])s.once(on,()=>{s.destroy();done(yes);});});
 try{
  assert.equal(hostname,'127.0.0.1');assert(await opens('127.0.0.1'));
  for(const {address,internal,family} of Object.values(networkInterfaces()).flat())if(!internal&&family==='IPv4')assert(!await opens(address),'it answers under an address of the network');
 }finally{page.close();}
});
test('Clankbox 1.1 · npm run dev notices every save, into the file, by a new file in its place, and in a new folder',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'clankbox-saves ')),told=[],into=(f,t)=>writeFileSync(join(dir,f),t),replaced=(f,t)=>{into(f+'.tmp',t);renameSync(join(dir,f+'.tmp'),join(dir,f));};
 const next=async(want,save)=>{const n=told.length;save();for(const end=performance.now()+5000;told.length===n;)if(performance.now()>end)throw Error('nothing noticed: '+want);else await new Promise(ok=>setTimeout(ok,20));assert.deepEqual(told.at(-1),[want]);assert.equal(told.length,n+1);};
 into('a.js','0');const stop=changes(dir,/\.js$/,names=>told.push(names));
 try{
  for(let i=1;i<4;i++){await next('a.js',()=>into('a.js','in '+i));await next('a.js',()=>replaced('a.js','by '+i));}
  await next('sub/b.js',()=>{mkdirSync(join(dir,'sub'));into('sub/b.js','1');});for(let i=1;i<3;i++)await next('sub/b.js',()=>replaced('sub/b.js','by '+i));
  await next('sub/b.js',()=>rmSync(join(dir,'sub'),{recursive:true}));
 }finally{stop();rmSync(dir,{recursive:true,force:true});}
});
