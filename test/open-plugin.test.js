import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The sound code of open plugins, without a browser around it.
const made={},source=readFileSync('src/plugins/openInstrument/audio.worklet.js','utf8');
class Base{constructor(){this.port={postMessage(){},onmessage:null};}}
new Function('registerProcessor','AudioWorkletProcessor','OPEN_FINE','sampleRate','currentFrame','placeAt',source)((name,c)=>{made[name]=c;},Base,3,48000,0,()=>null);
const start=()=>new made['clankerstudio-open']({processorOptions:{key:1,module:null,late:0,tempo:120,moves:[],knobs:[],state:null}});
test('Clankbox plugins · a closed plugin lets go of its memory at once, whatever still arrives',()=>{
 const p=start(),memory=new ArrayBuffer(4096),large={memory:()=>4096,bytes:memory};
 Object.assign(p,{plugin:large,first:{kept:memory},now:{pieces:[[0,memory]]},is:{state:memory},had:new Map(),knobs:new Map()});p.take('close');
 const seen=new Set(),holds=x=>{if(!x||typeof x!=='object'||seen.has(x)||x===p.port)return false;seen.add(x);return x===memory||x===large||(x instanceof Map||x instanceof Set?[...x.values()]:Object.values(x)).some(holds);};
 assert(!holds(p),'it still holds '+Object.keys(p).filter(k=>{seen.clear();return holds(p[k]);}));
 for(const m of ['close',{starts:0},{tempo:90},{turns:[[1,2]]},{moves:[]},{sound:{state:null,knobs:[]}},{begin:{module:null,late:0,knobs:[]}},{on:true,id:1,key:60,frame:0,velocity:1},{stop:1,key:60,frame:9}])p.take(m);
 assert.equal(p.queue.length,0);assert.equal(p.process([[]],[[new Float32Array(128),new Float32Array(128)]],{}),false);
});
