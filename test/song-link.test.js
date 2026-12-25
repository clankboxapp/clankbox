import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateRawSync,inflateRawSync,crc32} from 'node:zlib';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createProject,makeChannel,makeFx,makePattern,patternClip,pianoNote,toDocument} from '../src/core/project.js';
import {LINK_BYTES,LINK_LENGTH} from '../src/core/limits.js';
import base from '../src/core/link-base.js';
import {putTogether,takeApart} from '../src/core/link-parts.js';
import {readDocument} from '../src/core/validation.js';
import {instrumentRegistry,effectTypes} from '../src/core/registry.js';
import {isSongLink,makeLink,readLink} from '../src/core/song-link.js';

const song=(name='Shared')=>JSON.parse(JSON.stringify(toDocument(createProject(),name,[])));
// The same bytes, made from docs/FORMAT.md and not with our own code.
const link=(bytes,start='1.',sum=crc32(bytes))=>{const head=Buffer.alloc(4);head.writeUInt32BE(sum>>>0);return 'https://clankbox.app/studio/#song='+start+Buffer.concat([head,bytes]).toString('base64url');};
const refused=(address,words)=>assert.rejects(readLink(address),error=>{assert.match(error.message,words);return true;});
const cut=/^This link is cut or changed, so nothing was opened\./;

test('Clankbox 1.1 · a link carries the whole song and gives back every field of it',async()=>{
 for(const doc of [song(),song('Ünïcode “♪” #&?=%20 '+'x'.repeat(5000)),JSON.parse(readFileSync('src/songs/Night Stocker.json','utf8')),JSON.parse(readFileSync('test/locked/v9.json','utf8'))]){
  const address=await makeLink(doc);
  assert.match(address,/^https:\/\/clankbox\.app\/studio\/#song=1\.[\w-]+$/);assert(isSongLink(address));
  // The part after the # opens from any address, as in the downloaded file.
  for(const text of [address,address.slice(address.indexOf('#')),'file:///C:/Downloads/Clankbox.html'+address.slice(address.indexOf('#')),address.replace('#song=','#song%3D')])assert.deepEqual(await readLink(text),doc);
 }
});
test('Clankbox 1.1 · a link made from the description alone opens',async()=>{
 const doc=song('By hand');assert.deepEqual(await readLink(link(deflateRawSync(JSON.stringify(doc)))),doc);
});
// A reader written from docs/FORMAT.md alone, without a line of ours. It has no limits, so it is no example for an app.
function stranger(address){
 const bytes=Buffer.from(address.split('#song=1.')[1],'base64url');assert.equal(bytes.readUInt32BE(0),crc32(bytes.subarray(4)));
 const link=JSON.parse(inflateRawSync(bytes.subarray(4))),{song,channels,effects,clips,pattern,step,note}=JSON.parse(readFileSync('test/links/base.json','utf8'));
 const put=(v,b)=>{
  if(Array.isArray(v))return v.map((x,i)=>put(x,Array.isArray(b)?b[i]:undefined));
  if(v===null||typeof v!=='object')return v;
  const out=b&&typeof b==='object'&&!Array.isArray(b)?structuredClone(b):{};for(const k of v['-']??[])delete out[k];
  for(const k in v)if(k!=='-'){const name=k.replace(/^-/,'');out[name]=put(v[k],out[name]);}
  return out;
 };
 const typed=(list,kinds)=>list?.map(v=>v?.type?put(v,kinds[v.type]):v),{project:p={},...head}=link,{channels:cs,patterns:ps,mixer,master,playlist,...rest}=p;
 const doc=put({...head,project:rest},song),q=doc.project;
 if(cs)q.channels=typed(cs,channels);
 const strip=(s,b)=>{const out=put({...s,slots:[]},b);out.slots=s.slots?typed(s.slots,effects):b.slots;return out;};
 if(mixer)q.mixer=mixer.map((s,i)=>strip(s,song.project.mixer[i]??{slots:[]}));if(master)q.master=strip(master,song.project.master);
 if(playlist){q.playlist=put({...playlist,clips:[]},song.project.playlist);q.playlist.clips=playlist.clips?typed(playlist.clips,clips):song.project.playlist.clips;}
 q.patterns=ps.map(({tracks={},notes={},...own})=>{
  const out=put(own,pattern);out.tracks={};out.notes={};
  for(const {id} of q.channels){
   const row=tracks[id],n=notes[id];
   out.tracks[id]=Array.isArray(row)?row:Array.from({length:out.length},(_,i)=>row?.[i]?put(row[i],{...step,on:true}):{...step});
   let last=0;out.notes[id]=Array.isArray(n)?n:(n?.id??[]).map((by,i)=>({id:last+=by,...Object.fromEntries(['key','start','length','velocity','pan'].map(f=>[f,n[f]===undefined?note[f]:Array.isArray(n[f])?n[f][i]:n[f]]))}));
  }
  return out;
 });
 return doc;
}
let seed=11;const chance=()=>(seed=seed*16807%2147483647)/2147483647,pick=list=>list[Math.floor(chance()*list.length)];
function anySong(){
 const p=createProject(chance()<.7),types=Object.keys(instrumentRegistry),names=['Bass','-','-minus','constructor','”♪','1',' '];
 for(let n=Math.floor(chance()*6);n--;){const c=makeChannel(pick(types));c.name=pick(names);c.volume=chance();c.mute=chance()<.3;p.channels.push(c);for(const q of p.patterns){q.tracks[c.id]=Array.from({length:q.length},()=>({on:false,velocity:.85,pitch:0,chance:1}));q.notes[c.id]=[];}}
 if(chance()<.3&&p.channels.length>2){const [gone]=p.channels.splice(1,1);for(const q of p.patterns){delete q.tracks[gone.id];delete q.notes[gone.id];}for(const c of p.channels)c.targets=c.targets.filter(id=>id!==gone.id);}
 for(let n=Math.floor(chance()*4);n--;)p.patterns.push(makePattern(pick(names),p.channels,pick([8,16,32,64,256])));
 for(const q of p.patterns)for(const c of p.channels){
  if(chance()<.5)for(const s of q.tracks[c.id])if(chance()<.3)Object.assign(s,{on:chance()<.8,velocity:pick([.85,1,chance()]),pitch:pick([0,0,12,-7]),chance:pick([1,1,.5])});
  if(chance()<.4)for(let n=Math.floor(chance()*30);n--;)q.notes[c.id].push(pianoNote(Math.floor(chance()*127),chance()*q.length*.9,.25+chance()*.5,pick([.82,chance()]),pick([0,0,chance()*2-1])));
 }
 for(const strip of [p.master,...p.mixer])if(chance()<.3){strip.volume=chance();strip.slots[1+Math.floor(chance()*4)]=makeFx(pick(Object.keys(effectTypes)));}
 for(let n=Math.floor(chance()*9);n--;)p.playlist.clips.push(patternClip(pick(p.patterns),Math.floor(chance()*8),n*16));
 p.tempo=60+Math.floor(chance()*120);return JSON.parse(JSON.stringify(toDocument(p,pick(names)||'x',[])));
}
test('Clankbox 1.1 · three hundred random songs come back from a link exactly the same, also with a reader that others could write',async()=>{
 let opened=0;
 for(let n=0;n<300;n++){
  const doc=anySong(),address=await makeLink(doc);assert.deepEqual(stranger(address),doc);
  let fits=true;try{readDocument(JSON.stringify(doc));}catch{fits=false;}
  if(fits){opened++;assert.deepEqual(await readLink(address),doc);}else assert.deepEqual(putTogether(JSON.parse(JSON.stringify(takeApart(doc)))),doc);
 }
 assert(opened>200,'only '+opened+' of them were songs');
 for(const file of ['src/songs/Night Stocker.json','test/locked/v9.json','test/fixtures/saved-by-28.3.json']){const doc=JSON.parse(readFileSync(file,'utf8'));assert.deepEqual(stranger(await makeLink(doc)),doc);}
});
test('Clankbox 1.1 · what links are put against is frozen, and fields that come or go later change no link',async()=>{
 const kept=readFileSync('test/links/base.json','utf8').trim();
 // Never write another hash here. People keep links, and each of them needs exactly these values.
 assert.equal(createHash('sha256').update(kept).digest('hex'),'f9dea12198085b2586393ffc0f05f9ab8518f0958dc515b90fca9cbb7c9864a9');
 assert.equal(JSON.stringify(base),kept);
 const doc=song(),{project}=doc;project.later=[{x:1}];project.channels[0].later={'-':1,'-a':2,'--b':[]};project.patterns[0].later=1;project.patterns[0].notes[project.channels[0].id]=[{...pianoNote(60,0,1),later:2}];
 delete project.swing;delete project.channels[1].pan;delete project.patterns[1].tracks[project.channels[0].id];delete project.mixer[2].sends;project.patterns[1].tracks[project.channels[1].id].length=3;
 const back=putTogether(JSON.parse(JSON.stringify(takeApart(doc))));assert.deepEqual(back,doc);assert(!Object.hasOwn(back.project,'swing'));
 // The values that are put against each other are copies.
 back.project.master.volume=9;back.project.mixer[4].slots.push(1);assert.equal(JSON.stringify(base),kept);
});
test('Clankbox 1.1 · names that every object has do nothing in a link',async()=>{
 const of=text=>readLink(link(deflateRawSync(text))),nothing=()=>{assert.equal({}.x,undefined);assert.equal([].x,undefined);assert.equal(Object.prototype.toString.call({}),'[object Object]');};
 const start='{"project":{"patterns":[{"id":1,"name":"P"}]';
 for(const text of ['{"__proto__":{"x":1},"project":{"patterns":[]}}','{"constructor":{"prototype":{"x":1}},"project":{"patterns":[]}}',start+',"__proto__":{"x":1}}}',start+',"channels":[{"type":"__proto__","id":1}]}}',start+',"channels":[{"type":"constructor","id":1,"__proto__":{"x":1}}]}}',
  start+',"channels":[{"type":"kick","id":"__proto__"}]}}','{"project":{"patterns":[{"tracks":{"__proto__":{"0":{"x":1}}},"notes":{"constructor":{"id":[1]}}}]}}',start+',"-__proto__":{"x":1}}}','{"-":["__proto__","constructor","project"],"project":{"patterns":[]}}']){
  await assert.rejects(of(text));nothing();
 }
});
test('Clankbox 1.1 · a small link that would become a large song stops, and a wrong part is a broken link',async()=>{
 const of=x=>link(deflateRawSync(JSON.stringify(x))),large=/too large, so nothing was opened/;
 const before=process.memoryUsage().heapUsed;
 await refused(of({project:{patterns:Array(40000).fill({length:256})}}),large);
 await refused(of({project:{patterns:[],channels:Array(200000).fill({type:'hexa'})}}),large);
 await refused(of({project:{patterns:[],mixer:Array(9000).fill({slots:Array(60).fill({type:'eq7'})})}}),large);
 assert(process.memoryUsage().heapUsed-before<400e6,'it was put together first');
 for(const patterns of [0,{},[1],[{length:1e9}],[{length:1.5}],[{length:'16'}],[{tracks:3}],[{tracks:{1:{99:{}}}}],[{notes:{1:{key:[1]}}}]])await refused(of({project:{patterns}}),cut);
});
// Made with 1.1. People keep links, so this one has to open for good and is never written again.
test('Clankbox 1.1 · the first link that was kept still opens',async()=>{
 assert.deepEqual(await readLink(readFileSync('test/links/1.txt','utf8').trim()),JSON.parse(readFileSync('test/fixtures/saved-by-28.3.json','utf8')));
});
test('Clankbox 1.1 · a link that is cut or changed anywhere is refused in plain words',async()=>{
 const address=await makeLink(song()),start=address.indexOf('1.')+2;
 for(let n=address.indexOf('=')+1;n<address.length;n+=n<start+12?1:97)await refused(address.slice(0,n),cut);
 for(let i=start;i<address.length;i+=61)await refused(address.slice(0,i)+(address[i]==='A'?'B':'A')+address.slice(i+1),cut);
 for(const extra of ['A','.','!',' and more','=='])await refused(address+extra,cut);
 for(const text of ['#song=','#song=1','#song=1.','#song=.abc','#song=0.abcdefgh','#song=x.abcdefgh'])await refused(text,cut);
 // The right checksum over something else.
 const packed=deflateRawSync(JSON.stringify(song()));
 await refused(link(Buffer.from('nothing that unpacks')),cut);await refused(link(packed.subarray(0,packed.length-9)),cut);
 await refused(link(deflateRawSync('{"format":')),cut);await refused(link(deflateRawSync(Buffer.from([0xff,0xfe,0x80]))),cut);
});
test('Clankbox 1.1 · a link is checked like a song file of a stranger',async()=>{
 const doc=song(),packed=x=>link(deflateRawSync(typeof x==='string'?x:JSON.stringify(x)));
 await refused(link(deflateRawSync(JSON.stringify(doc)),'2.'),/made by a newer Clankbox/);
 await refused(packed([]),cut);await refused(packed({...doc,format:'Another'}),/Expected a Clankbox project file/);
 await refused(packed({...doc,version:10}),/newer version/);await refused(packed({...doc,needs:[{feature:'tempo-map',build:'31'}]}),/needs Clankbox 31/);
 await refused(packed(JSON.stringify(doc).replace('"swing"','"__proto__":{"x":1},"swing"')),/reserved property/);
 await refused(packed({...doc,project:{...doc.project,tempo:1e9}}),/Invalid Clankbox project/);
 const deep=n=>'{"project":{"patterns":[],"later":'+'['.repeat(n)+']'.repeat(n)+'}}';
 await refused(packed(deep(1000)),/levels deep/);await refused(packed(deep(200000)),cut);
 // Nothing left out at all is a song like a blank one.
 assert.deepEqual(await readLink(packed({})),base.song);
});
test('Clankbox 1.1 · a link that would fill the memory stops while it unpacks, and one that is too long is not read',async()=>{
 const bomb=link(deflateRawSync(Buffer.alloc(LINK_BYTES*4),{level:9}));assert(bomb.length<LINK_LENGTH,'the bomb is too long to be one: '+bomb.length);
 const before=process.memoryUsage().arrayBuffers;await refused(bomb,/too large, so nothing was opened/);
 assert(process.memoryUsage().arrayBuffers-before<LINK_BYTES*2.5,'it unpacked all of it');
 await refused('#song=1.'+'A'.repeat(LINK_LENGTH),/longer than any that Clankbox makes/);
 let seed=1;const noise=()=>(seed=seed*16807%2147483647)/2147483647,long=song();long.project.patterns[0].notes[long.project.channels[0].id]=Array.from({length:9000},(_,i)=>({id:900000+i,key:Math.floor(noise()*127),start:noise()*15,length:noise()+.01,velocity:noise(),pan:noise()}));
 await assert.rejects(makeLink(long),/too long for a link\. Use Save to file/);
});
test('Clankbox 1.1 · docs/FORMAT.md describes the packing with the numbers of the code',()=>{
 const text=readFileSync('docs/FORMAT.md','utf8'),part=text.slice(text.indexOf('## A song in a link'));
 for(const words of ['test/links/base.json','#song=1.','CRC-32','base64url',LINK_LENGTH.toLocaleString('en'),LINK_BYTES/1048576+' MiB'])assert(part.includes(words),words);
});
