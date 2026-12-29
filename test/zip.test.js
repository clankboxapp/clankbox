import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {spawnSync} from 'node:child_process';
import {ZIP_LIMIT,crc32,zipParts,zipSize} from '../src/core/zip.js';

const bytes=text=>new TextEncoder().encode(text),pack=files=>{const {heads,tail}=zipParts(files.map(f=>({name:f.name,size:f.data.length,crc:crc32(f.data)})),new Date(2026,11,25,10,30,8));return Buffer.concat([...files.flatMap((f,i)=>[heads[i],f.data]),...tail]);};
test('CRC-32 is the usual one, also piece by piece',()=>{
 assert.equal(crc32(bytes('123456789')),0xcbf43926);const all=bytes('one piece and another');assert.equal(crc32(all.slice(9),crc32(all.slice(0,9))),crc32(all));assert.equal(crc32(new Uint8Array()),0);
});
test('a zip has the size it says, and the unpacker of the system reads it',t=>{
 const files=[{name:'01 Kick.wav',data:Uint8Array.from({length:70000},(_,i)=>i*7)},{name:'02 Höhe ♪.wav',data:bytes('short')},{name:'03 Empty.wav',data:new Uint8Array()}],zip=pack(files);
 assert.equal(zip.length,zipSize(files.map(f=>({name:f.name,size:f.data.length}))));
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'clankbox-zip-'));
 try{
  fs.writeFileSync(path.join(folder,'a.zip'),zip);
  if(process.platform!=='win32'){t.skip('only on Windows');return;}
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>k.toLowerCase()!=='psmodulepath'));// PowerShell 7 hands on a list that is not for this one.
  const run=spawnSync('powershell',['-NoProfile','-Command','Expand-Archive -LiteralPath a.zip -DestinationPath .'],{cwd:folder,env,encoding:'utf8'});assert.equal(run.status,0,run.stderr);
  const there=fs.readdirSync(folder).filter(n=>n!=='a.zip').sort();assert.deepEqual(there,files.map(f=>f.name));
  assert.deepEqual(new Uint8Array(fs.readFileSync(path.join(folder,'01 Kick.wav'))),files[0].data);assert.equal(fs.readFileSync(path.join(folder,there[1]),'utf8'),'short');assert.equal(fs.statSync(path.join(folder,'01 Kick.wav')).mtime.getFullYear(),2026);
 }finally{fs.rmSync(folder,{recursive:true,force:true});}
});
test('more than a zip can hold is refused before anything is written',()=>{assert.throws(()=>zipParts([{name:'a',size:ZIP_LIMIT,crc:0}]),/more than a zip/);});
