import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {shownVersion} from '../build.mjs';
import {brokenLinks,missingFiles,readAll} from './links.mjs';

// The manual is README.md where Clankbox is made, and docs/MANUAL.md in the public folder.
const manual=existsSync('docs/MANUAL.md')?'docs/MANUAL.md':'README.md';
// The front README of the public folder is written elsewhere, so nothing here reads it.
const text=readAll([...new Set([manual,'CHANGELOG.md']),...readdirSync('docs').filter(f=>f.endsWith('.md')).map(f=>'docs/'+f).filter(f=>f!==manual)]);
test('Phase 28.1 · every link in the documents leads somewhere, and the README has no history',()=>{
 assert.deepEqual(brokenLinks(text),[]);
 assert.deepEqual(brokenLinks(new Map([['docs/X.md','[a](NO.md) [b](#none) [c](../CHANGELOG.md#none) [d](../CHANGELOG.md)']])).length,3,'the search finds broken links');
 const readme=text.get(manual);
 assert.deepEqual([...readme.matchAll(/^#+ .*(?:changelog|measurements$)/gim)].map(m=>m[0]).filter(h=>/Phase|changelog/i.test(h)),[]);
 assert(/\]\((\.\.\/)?CHANGELOG\.md\)/.test(readme)&&/\]\((docs\/)?FORMAT\.md\)/.test(readme),'the manual names both');
 // The newest entry of the changelog, the title of the manual and the build agree.
 const version=shownVersion(JSON.parse(readFileSync('package.json','utf8')).version);
 assert.equal(readme.match(/^# Clankbox (\S+)/)[1],version);assert.equal(text.get('CHANGELOG.md').match(/^## (\S+)$/m)[1],version);
});
test('Clankbox 1.0 · the manual and the guide speak of builds and not of phases',()=>{
 for(const file of [manual,'docs/GUIDE.md'])assert.deepEqual([...text.get(file).matchAll(/^.*\b(?:Phase \d|(?:this|earlier|each|one) phases?\b).*$/gm)].map(m=>m[0].slice(0,120)),[],file);
});
test('Phase 28.1 · every file that the manual and the architecture name exists',()=>{
 const wrong=missingFiles(new Map([manual,'docs/ARCHITECTURE.md'].map(f=>[f,text.get(f)])));
 assert.deepEqual(wrong,[]);
});
test('Phase 28.2 · the licences of the app and of its two fonts lie beside it',()=>{
 assert.match(readFileSync('LICENSE','utf8'),/^MIT License\n\nCopyright \(c\) 2026 Clankbox\n/);
 for(const font of ['Bowlby-One','Figtree'])assert.equal(readFileSync('LICENSE-'+font+'.txt','utf8'),readFileSync('src/brand/'+font+'-OFL.txt','utf8'),font);
});
