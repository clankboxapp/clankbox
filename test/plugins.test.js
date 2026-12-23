import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {plugins} from '../src/core/registry.js';
import {makePreset,readPreset} from '../src/core/params.js';
import {folders} from '../src/plugins/list.js';
import {pluginIds} from '../src/plugins/find.js';

const src=new URL('../src/',import.meta.url);
test('no shared file names a plugin that has its own folder',()=>{
 const files=readdirSync(src,{recursive:true}).map(f=>f.replaceAll('\\','/')).filter(f=>/\.(js|html)$/.test(f)&&!/^(checks|plugins)\//.test(f));
 assert.ok(files.length>50&&pluginIds().length>=2);
 for(const id of pluginIds()){
  const def=folders[id],long=[def.processor,def.description,def.hint,def.help].filter(x=>typeof x==='string');
  for(const file of files){
   const text=readFileSync(new URL(file,src),'utf8');
   for(const word of long)assert.ok(!text.includes(word),file+' names '+id+': '+word);
   // "Gate" is also a Sampler mode, so an ID counts where a plugin is chosen.
   assert.doesNotMatch(text,new RegExp("(type|id|pluginId)\\s*===?\\s*['\"]"+id+"['\"]|(makeFx|makeChannel)\\(['\"]"+id+"['\"]|^\\s*"+id+':(processor\\(|\\{(label|capabilities|build|class|group))','m'),file+' names '+id);
  }
  assert.ok(existsSync(new URL('plugins/'+id+'/'+(def.kind==='effect'&&def.processor?'audio.worklet.js':'engine.js'),src)),id+' has no audio code');
 }
});
test('a preset version is written only after a plugin changed its presets, and old presets are upgraded',()=>{
 const def=plugins.get('gate'),values={...def.presets[0].values,threshold:-30};
 assert.deepEqual(makePreset('gate','Mine',values),{pluginId:'gate',name:'Mine',values});
 assert.throws(()=>readPreset({pluginId:'gate',name:'Later',values,version:2}),/preset/);
 try{
  def.presetVersion=2;def.migratePreset=(old,from)=>({...old,threshold:old.threshold-from});
  assert.deepEqual(readPreset({pluginId:'gate',name:'Mine',values}),{pluginId:'gate',name:'Mine',values:{...values,threshold:-31},version:2});
  assert.equal(values.threshold,-30);
  assert.equal(makePreset('gate','New',values).version,2);
  assert.deepEqual(readPreset(makePreset('gate','New',values)).values,values);
 }finally{def.presetVersion=1;delete def.migratePreset;}
});
