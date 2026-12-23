// Decides which groups of checks a phase may leave out, by comparing src/ with
// the previous phase's archive. Anything it is not sure about runs.
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {shownVersion} from '../build.mjs';
import {groupOf,groups} from '../src/checks/groups.js';

const instruments=['osc','hexa','pads'],sound=[...instruments,'effects'],every=[...sound,'timing'];
// First match wins. Files that no line knows run every group.
const rules=[
 [/^(core|engine|ui)\/oscillators\.js$|^core\/cycles\.js$|^ui\/envelope\.js$/,['osc']],
 [/^core\/factory-presets\.js$/,['osc']],
 [/^(core|engine|ui)\/hexa(-voice)?\.js$/,['hexa']],
 [/^(core|engine|ui)\/pads\.js$|^core\/(starter|sounds)\.js$/,['pads']],
 [/^engine\/processors\.worklet\.js$/,['osc','hexa','effects']],
 [/^engine\/effects\.js$|^core\/(processors|routing)\.js$|^ui\/(dynamics|eq|mixer)\.js$/,['effects']],
 [/^ui\/(automation|browser|control-help|dock|export|help|history|live|macros|master|patterns|piano-roll|playhead|playlist|projects|rack|sampler|shortcuts|sound-links|status|storage|synth|transport|waveform)\.js$|^storage\/library\.js$/,[]]
];
const number=name=>name.split('.').map(Number);
const compare=(a,b)=>{for(let i=0;i<Math.max(a.length,b.length);i++)if((a[i]??0)!==(b[i]??0))return (a[i]??0)-(b[i]??0);return 0;};
export function previousArchive(version,names){
 return names.map(name=>/^(?:Clankbox|ClankerStudio) Phase (\d+(?:\.\d+)*)$/.exec(name)).filter(m=>m&&compare(number(m[1]),number(version))<0)
  .sort((a,b)=>compare(number(b[1]),number(a[1])))[0]?.[0]??null;
}
const filesIn=dir=>readdirSync(dir,{recursive:true,withFileTypes:true}).filter(e=>e.isFile())
 .map(e=>join(e.parentPath,e.name).slice(dir.length+1).replaceAll('\\','/'));
export function changedFiles(now,before){
 const a=new Set(filesIn(now)),b=new Set(filesIn(before));
 return [...new Set([...a,...b])].filter(f=>!a.has(f)||!b.has(f)||!readFileSync(join(now,f)).equals(readFileSync(join(before,f)))).sort();
}
// A check file runs the groups its own checks belong to. One that other files
// import is a shared tool, so it runs them all.
function checkGroups(file,read,imported){
 if(file==='checks/main.js')return [];
 const source=read(file);
 if(source===null||!/\btest\(/.test(source)||imported.has(file))return every;
 return [...new Set([...source.matchAll(/\btest\((['"`])(.*?)\1/g)].map(m=>groupOf(m[2])).filter(id=>id&&id!=='speed'))];
}
export function decide(changed,{read=()=>null,imported=new Set(),kind=()=>null}={}){
 const why={};
 const run=(ids,file)=>{for(const id of ids)why[id]??=file;};
 for(const file of changed){
  const plugin=/^plugins\/([^/]+)\/./.exec(file);
  run(file.startsWith('checks/')?checkGroups(file,read,imported):
   // The check of every plugin always runs, and it covers a moved instrument.
   plugin&&kind(plugin[1])?kind(plugin[1])==='effect'?['effects']:[]:
   rules.find(([pattern])=>pattern.test(file))?.[1]??every,file);
  if(/^(core|engine)\//.test(file)||plugin)run(['timing'],file);
 }
 return {why,skip:every.filter(id=>!why[id])};
}
export function plan(root='.'){
 const version=shownVersion(JSON.parse(readFileSync(join(root,'package.json'))).version);
 const archive=previousArchive(version,readdirSync(root));
 if(!archive||!existsSync(join(root,archive,'src')))return {archive,skip:['speed','songs'],lines:['No earlier archive to compare with, so every group runs.',reasonSpeed,reasonSongs]};
 const src=join(root,'src'),read=file=>existsSync(join(src,file))?readFileSync(join(src,file),'utf8'):null;
 const checks=filesIn(join(src,'checks')).map(f=>'checks/'+f),imported=new Set();
 for(const file of checks.filter(f=>f.endsWith('.js')&&f!=='checks/main.js'))
  for(const [,name] of read(file).matchAll(/from '\.\/([\w.-]+)'/g))imported.add('checks/'+name);
 const kind=id=>/\bkind:'(\w+)'/.exec(read('plugins/'+id+'/plugin.js')??'')?.[1]??null;
 const {why,skip}=decide(changedFiles(src,join(root,archive,'src')),{read,imported,kind});
 return {archive,skip:[...skip,'speed','songs'],lines:[
  ...Object.entries(why).map(([id,file])=>'Runs '+groups[id].label+': '+file+' changed since '+archive+'.'),
  ...skip.map(id=>'Skips '+groups[id].label+': nothing it covers changed since '+archive+'.'),reasonSpeed,reasonSongs]};
}
const reasonSongs='Skips nine of the ten test songs: one stands for them, and a milestone runs them all.';
const reasonSpeed='Skips Speed measurements: they have no limit and only run at a milestone.';
