import test from 'node:test';
import assert from 'node:assert/strict';
import {createProject,makeChannel,makeFx,makePattern,patternClip,pianoNote,samplerDefaults,toDocument} from '../src/core/project.js';
import {newAutomation} from '../src/core/automation.js';
import {plugins} from '../src/core/registry.js';
import {newArp} from '../src/core/arp.js';
import {validateValues} from '../src/core/params.js';
import {readDocument,validateDocument} from '../src/core/validation.js';
import {fitSong} from '../src/core/fit.js';

const valid=doc=>{try{validateDocument(structuredClone(doc),[],[]);return '';}catch(error){return error.message;}};
const kinds=kind=>[...plugins.values()].filter(d=>d.kind===kind);
// A small song with these instruments and effects, a note and an automation clip.
function song(types,effects=[]){
 const p=createProject(true);p.channels=types.map(t=>t==='sampler'?Object.assign(makeChannel(t),samplerDefaults({id:'hit',rootNote:60},2)):makeChannel(t));for(const c of p.channels)for(const key of plugins.get(c.type).capabilities.refs)if(typeof c[key]!=='object')c[key]='hit';p.channels[0].app.arp=newArp();
 const pattern=makePattern('All',p.channels,16);p.patterns=[pattern];p.pattern=pattern.id;for(const c of p.channels)pattern.notes[c.id]=[pianoNote(60,0,2,.8)];
 effects.forEach((t,i)=>{p.mixer[Math.floor(i/4)].slots[i%4]=makeFx(t);});
 p.playlist.clips=[patternClip(pattern,0,0),newAutomation(9001,{kind:'strip',id:1,key:'volume'},1,0,16,.5)];
 return toDocument(p,'Everything',[]);
}
const everything=()=>song(kinds('instrument').map(d=>d.id),kinds('effect').map(d=>d.id));
// Every number in a song, as [the object, the key, the way there].
// Of a long list the first two and the last speak for the rest.
function* numbers(x,way=[]){for(const [key,v] of Object.entries(x??{}))if(Array.isArray(x)&&key>1&&key<x.length-1)continue;else if(typeof v==='number')yield [x,key,[...way,key]];else if(v&&typeof v==='object')yield* numbers(v,[...way,key]);}
test('Clankbox 1.5.1 · fit: a song inside its limits stays the same to the last byte',()=>{
 const doc=everything(),before=JSON.stringify(doc);assert.equal(valid(doc),'');assert.deepEqual(fitSong(doc),[]);assert.equal(JSON.stringify(doc),before);
});
// Pushes each number of a part over both of its edges, which it finds by asking the format itself. IDs and references are no settings.
const reference=/(^|\.)(id|pattern|patternId|track|route|output|targets|numerator|denominator|pluginVersion|octave|region|length|start|offset)$/;
function push(doc,part,def=null){
 const wrong=[],quick=def?()=>{try{validateValues(def,part);return '';}catch(error){return error.message;}}:()=>valid(doc);let tried=0;assert.equal(valid(doc),'');
 for(const [o,key,way] of numbers(part)){
  const name=way.join('.'),was=o[key];if(def?/^(id|pluginVersion|route|pitch|macros|targets|app)\b/.test(name):reference.test(name))continue;
  for(const sign of [1,-1]){
   let good=was,step=1;while(step<1e6){o[key]=was+sign*step;if(quick())break;good=o[key];step*=2;}
   if(step>=1e6){o[key]=was;continue;}
   let bad=o[key];for(let i=0;i<50;i++){const m=(good+bad)/2;o[key]=m;if(quick())bad=m;else good=m;if(Math.abs(good-bad)<1e-10)break;}
   if(Math.abs(good-Math.round(good))<1e-9)good=Math.round(good);
   o[key]=good+sign*1e-7;if(quick()){
    tried++;const near=structuredClone(doc);if(!fitSong(near).length||valid(near))wrong.push(name+' '+o[key]+' stays outside: '+valid(near));
    o[key]=good+sign*1e6;const far=structuredClone(doc);fitSong(far);if(!valid(far))wrong.push(name+' is changed from far away');
   }
   o[key]=was;
  }
 }
 assert.deepEqual(wrong.slice(0,30),[]);return tried;
}
const hair='goes back in when it is a hair outside, and is refused when it is far outside';
for(const def of kinds('instrument'))test('Clankbox 1.5.1 · fit: every number of '+def.id+' '+hair,()=>{const {id,valueKey}=def,doc=song([id]),c=doc.project.channels[0];assert(push(doc,valueKey?c[valueKey]:c,def)>0||id==='layer');});
test('Clankbox 1.5.1 · fit: every number of the effects '+hair,()=>{for(const def of kinds('effect')){const {id}=def,doc=song(['kick'],[id]);assert(push(doc,doc.project.mixer[0].slots[0].values,def)>0,id);}});
test('Clankbox 1.5.1 · fit: every number of notes, steps, mixer, clips and tempo '+hair,()=>{
 const doc=song(['kick'],['gate']),p=doc.project;p.mixer.forEach((s,i)=>{if(i)Object.defineProperty(s,'later',{enumerable:false,value:1});});
 assert(push(doc,{tempo:p,patterns:p.patterns,master:p.master,strip:p.mixer[0],clips:p.playlist.clips})>30);
});
test('Clankbox 1.5.1 · fit: a file that is opened is checked as strictly as before',()=>{
 const doc=everything();doc.project.master.volume=1.6000001;assert.throws(()=>readDocument(JSON.stringify(doc)),/mixer strip 0/);
});
