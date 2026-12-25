// Reads the plugin folders before they are built and lists what is wrong, with the file and the line.
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {checkSettings} from '../src/core/describe.js';
import {plain} from './words.mjs';

const root=new URL('../',import.meta.url),folder='src/plugins/';
const read=path=>readFileSync(new URL(path,root),'utf8');
export const folders=()=>readdirSync(new URL(folder,root),{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name).sort();
export const at=(file,line,text)=>({file,line,text,code:line?read(file).split(/\r?\n/)[line-1]??'':''});
// The first line that holds this, or none.
const lineOf=(file,pattern)=>{const n=read(file).split(/\r?\n/).findIndex(s=>pattern.test(s));return n<0?undefined:n+1;};
const keyLine=(file,key)=>lineOf(file,new RegExp('(^|[\\s{,])[\'"]?'+key.replace(/[^\w ]/g,'.')+'[\'"]?\\s*:'));
// The place in our files that a stack names, if it names one.
export function placeOf(stack){
 for(const row of String(stack).split('\n')){
  const m=/(src\/plugins\/[\w-]+\/[\w.-]+):(\d+)/.exec(decodeURI(row.replace(/%(?![0-9A-F]{2})/gi,'%25')).replaceAll('\\','/'));if(m)return {file:m[1],line:Number(m[2])};
 }
 return {};
}
export const fromError=error=>{const {file,line}=placeOf(error.stack);return file?at(file,line,plain(error.message)):{text:plain(error.message)};};

// Brackets, commas and quotation marks. Without them nothing else can be read.
export async function spelling(){
 // Loaded here, so that a missing npm install can still be said in words.
 const {transform}=await import('esbuild'),wrong=[];
 for(const id of folders()){
  const files=readdirSync(new URL(folder+id+'/',root)).filter(f=>f.endsWith('.js'));
  if(files.length&&!files.includes('plugin.js'))wrong.push({file:folder+id,text:'There is no plugin.js in this folder, so Clankbox does not know it.'});
  if(!/^[a-z][A-Za-z0-9]*$/.test(id)&&files.length)wrong.push({file:folder+id,text:'Rename this folder. Its name starts with a small letter, with only letters and digits after it.'});
  for(const f of files){
   const file=folder+id+'/'+f;
   try{await transform(read(file),{loader:'js',sourcefile:file,format:'esm',logLevel:'silent'});}
   catch(error){for(const e of error.errors?.slice(0,1)??[])wrong.push(at(file,e.location?.line,plain(e.text)));}
  }
 }
 return wrong;
}
// What plugin.js says: does it fit together, and with the files beside it?
export function descriptor(id,def,colors){
 const file=folder+id+'/plugin.js',wrong=[],say=(line,text)=>wrong.push(at(file,line,text)),has=f=>existsSync(new URL(folder+id+'/'+f,root));
 if(!def||typeof def!=='object'){say(undefined,'The file has to say: export default { … }');return wrong;}
 if(!['instrument','effect'].includes(def.kind)){say(keyLine(file,'kind'),"kind has to be 'instrument' or 'effect'.");return wrong;}
 if(typeof def.label!=='string'||!def.label.trim())say(keyLine(file,'label'),'label has to be the name on the screen, between quotation marks.');
 const groups=['Essentials','Synths','Advanced','Legacy'];
 if(def.group!==undefined&&!groups.includes(def.group))say(keyLine(file,'group'),'group has to be one of '+groups.join(', ')+'.');
 if(def.words!==undefined&&!(Array.isArray(def.words)&&def.words.every(w=>typeof w==='string')))say(keyLine(file,'words'),"words has to be a list of texts: ['warm','lead'].");
 const params=def.params??{};
 for(const [key,p] of Object.entries(params)){
  const line=keyLine(file,key),name='The knob '+key;
  if(!p||typeof p!=='object'){say(line,name+' has to be made with number(…) or choice(…).');continue;}
  if(p.data||p.cycle)continue;
  if(p.options){if(!Array.isArray(p.options)||p.options.length<2||!p.options.includes(p.default))say(line,name+' starts at '+JSON.stringify(p.default)+', which is not in its list.');continue;}
  if(![p.min,p.max,p.step,p.default].every(Number.isFinite))say(line,name+' needs four numbers after its name: lowest value, highest value, step, value at the start.');
  else if(p.min>=p.max)say(line,name+' needs a highest value above its lowest one.');
  else if(p.step<=0)say(line,name+' needs a step above 0.');
  else if(p.default<p.min||p.default>p.max)say(line,name+' starts at '+p.default+'. That is outside '+p.min+' to '+p.max+'.');
 }
 try{checkSettings(id,def);}catch(error){say(keyLine(file,/“(.+?)”/.exec(error.message)?.[1]??''),error.message);}
 for(const [preset,values] of Object.entries(def.presets??{}))for(const [key,v] of Object.entries(values??{})){
  const p=params[key],line=keyLine(file,preset);
  if(!p)say(line,'The preset '+preset+' sets '+key+', but there is no such knob.');
  else if(p.options?!p.options.includes(v):Number.isFinite(p.min)&&!(v>=p.min&&v<=p.max))say(line,'The preset '+preset+' sets '+key+' to '+JSON.stringify(v)+'. '+(p.options?'It can be '+p.options.join(', ')+'.':'It goes from '+p.min+' to '+p.max+'.'));
 }
 if(def.kind==='instrument'){
  if(!has('engine.js'))say(undefined,'The file engine.js is missing in this folder. It makes the sound.');
  if(!def.valueKey&&!/^#[0-9a-f]{6}$/i.test(def.defaults?.color??''))say(keyLine(file,'defaults'),'The color is missing or misspelled. Take one of these: '+Object.keys(colors).join(', ')+'.');
 }else if(!has('engine.js')){
  if(!has('audio.worklet.js'))say(undefined,'The file audio.worklet.js is missing in this folder. It makes the sound.');
  else{
   const named=[...read(folder+id+'/audio.worklet.js').matchAll(/host\(\s*(['"`])(.+?)\1/g)].map(m=>m[2]);
   if(!named.length)wrong.push(at(folder+id+'/audio.worklet.js',undefined,"The last line has to be host('"+(def.processor??id)+"',YourClass);"));
   else if(!named.includes(def.processor))say(keyLine(file,'processor'),'processor is '+JSON.stringify(def.processor)+', but audio.worklet.js calls it "'+named[0]+'". Both have to be the same.');
  }
 }
 return wrong;
}
// The limit is time on the processor. On a busy computer a script mostly waits its turn, and that is no endless loop. So one
// that has hardly worked yet gets another try with more time.
export function runFor(ms,code,scope,filename){
 for(let most=ms;;most*=2){
  const from=process.cpuUsage();
  try{return runInContext(code,scope,{filename,timeout:most});}
  catch(error){
   const {user,system}=process.cpuUsage(from);
   if(error.code!=='ERR_SCRIPT_EXECUTION_TIMEOUT'||(user+system)/1000>ms/2||most>=ms*16)throw error;
  }
 }
}
// Runs the audio code of an effect for a moment, since a browser never says in which line it stopped.
export function tryAudio(id,def,base){
 const file=folder+id+'/audio.worklet.js';
 if(!existsSync(new URL(file,root)))return [];
 const constants=Object.entries(def.constants??{}).map(([name,value])=>'const '+name+'='+JSON.stringify(value)+';').join('');
 class Host{constructor(){this.port={postMessage(){}};}}
 const classes=new Map(),scope=createContext({sampleRate:48000,currentTime:0,currentFrame:0,AudioWorkletProcessor:Host,registerProcessor:(name,type)=>classes.set(name,type),classes,def});
 const driver=`(()=>{for(const [name,Type] of classes){
  if(name!==def.processor)continue;
  const made=new Type({processorOptions:{}}),p={};for(const d of Type.parameterDescriptors??[])p[d.name]=Float32Array.of(d.defaultValue);
  const stereo=fill=>[0,1].map(()=>Float32Array.from({length:128},fill));let bad=false;
  for(let k=0;k<200;k++){const out=[stereo(()=>0),stereo(()=>0)];made.process([k%50>40?[]:stereo((_,i)=>.5*Math.sin((k*128+i)*.06)),[]],out,p);
   bad||=out[0].some(side=>side.some(x=>!Number.isFinite(x)));}
  return bad;}})()`;
 try{
  runInContext(base,scope,{filename:'clankbox'});
  runFor(2000,'{'+constants+read(file)+'\n}',scope,file);
  if(runFor(4000,driver,scope,'driver'))return [at(file,lineOf(file,/process\s*\(/),'The effect sends out something that is not a number. Look for a division by 0, or a name after "p." that is not a knob.')];
 }catch(error){
  if(error.code==='ERR_SCRIPT_EXECUTION_TIMEOUT')return [at(file,lineOf(file,/process\s*\(/),'This never finishes. Look for a loop that never ends.')];
  return [{...fromError({message:error.message,stack:error.stack}),file,...(placeOf(error.stack).line?{}:{line:undefined})}];
 }
 return [];
}
