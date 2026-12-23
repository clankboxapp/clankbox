// Node only. Lists the plugin folders for the build and the tests.
import {existsSync,readFileSync,readdirSync} from 'node:fs';

const here=new URL('./',import.meta.url);
export const pluginIds=()=>readdirSync(here,{withFileTypes:true}).filter(e=>e.isDirectory()&&existsSync(new URL(e.name+'/plugin.js',here))).map(e=>e.name).sort();
const has=(id,file)=>existsSync(new URL(id+'/'+file,here));
export const pluginAudio=()=>pluginIds().filter(id=>has(id,'audio.worklet.js')).map(id=>[id,readFileSync(new URL(id+'/audio.worklet.js',here),'utf8')]);
// What the build puts in place of list.js and parts.js: plain imports, so the
// page holds every plugin and loads nothing.
export function pluginModules(){
 const ids=pluginIds(),files={engine:'engine.js',panel:'panel.js',audio:'audio.worklet.js'};
 const name=(id,part)=>id.replace(/\W/g,'_')+'_'+part;
 for(const id of ids)if(!/^[a-z][A-Za-z0-9]*$/.test(id))throw Error('Rename the folder src/plugins/'+id+'. A plugin ID starts with a small letter and has only letters and digits after it');
 const parts=ids.map(id=>[id,Object.keys(files).filter(part=>has(id,files[part]))]);
 return {
  list:ids.map(id=>"import "+name(id,'plugin')+" from './"+id+"/plugin.js';\n").join('')+
   'export const folders={'+ids.map(id=>id+':'+name(id,'plugin')).join(',')+'};\n',
  parts:parts.flatMap(([id,own])=>own.map(part=>"import "+name(id,part)+" from './"+id+"/"+files[part]+"';\n")).join('')+
   'export const parts={'+parts.map(([id,own])=>id+':{'+own.map(part=>part+':'+name(id,part)).join(',')+'}').join(',')+'};\n'
 };
}
