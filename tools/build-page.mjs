// One build for npm run dev and npm run check, in a process of its own: Node keeps every file it has read, so only a
// new process sees a changed plugin.js. Nothing is written, and the files of a normal build stay as they are.
import {readFileSync} from 'node:fs';
import {at,descriptor,fromError,spelling,tryAudio} from './look.mjs';
import {plain} from './words.mjs';

const answer=message=>process.send(message,()=>process.exit(0)),stop=problems=>{answer({problems});return new Promise(()=>{});};
try{
 const wrong=await spelling();if(wrong.length)await stop(wrong);
 // From here on a plugin.js runs, so an error can come from inside it.
 const {folders}=await import('../src/plugins/list.js'),{channelColors}=await import('../src/theme.js');
 const odd=Object.entries(folders).flatMap(([id,def])=>descriptor(id,def,channelColors));if(odd.length)await stop(odd);
 const {bundlePage}=await import('../build.mjs'),{workletCode}=await import('../src/engine/worklet-source.js');
 const base=workletCode(readFileSync(new URL('../src/engine/processors.worklet.js',import.meta.url),'utf8'),[]);
 const silent=Object.entries(folders).flatMap(([id,def])=>tryAudio(id,def,base));if(silent.length)await stop(silent);
 const {html,js,map}=await bundlePage('tools/page.js');
 // Ours stand in the tables of the format. What is not there belongs to the person who builds.
 const known=readFileSync(new URL('../docs/FORMAT-PLUGINS.md',import.meta.url),'utf8');
 answer({html,js,map,own:Object.entries(folders).filter(([id])=>!known.includes('| `'+id+'` |')).map(([id,def])=>({id,label:def.label,kind:def.kind}))});
}catch(error){
 answer({problems:error.errors?.length?error.errors.slice(0,3).map(e=>({...(e.location?at(e.location.file,e.location.line,plain(e.text)):{text:plain(e.text)})})):[fromError(error)]});
}
