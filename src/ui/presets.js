import * as limits from '../core/limits.js';
import {library} from '../storage/library.js';
import {libraryReady,storageState} from './storage.js';
import {engine} from '../engine/audio-engine.js';
import {commitEdit} from './history.js';
import {instrumentFor} from '../core/registry.js';
import {builtins} from '../plugins.js';
import {$,btn,el,options,toast} from './dom.js';
import {friendly,safe} from './browser.js';
import {reverseSample} from '../engine/instruments.js';
import {makePreset,readPreset} from '../core/params.js';
import {requireDB} from './projects.js';

let presetBanks;
let synthBank;
let userPatches;
let presetsReady;
async function storePreset(pluginId,name,values){
 const preset=makePreset(pluginId,name,values);
 await presetsReady;requireDB();
 const bank=presetBanks.get(pluginId);
 if(bank.has(name))throw new Error('Choose a new preset name.');
 await library.write(['presets'],store=>store('presets').add(preset,[pluginId,name]));
 bank.set(name,preset.values);
 return preset;
}
function presetNav(picker){
 function cycle(direction){
  const n=picker.options.length-1;
  if(!n)return;
  const i=picker.selectedIndex;
  picker.selectedIndex=i>0?1+(i-1+direction+n)%n:direction>0?1:n;
  picker.dispatchEvent(new Event('change'));
 }
 return [btn('','Previous preset',()=>cycle(-1),'presetArrow','previous'),picker,btn('','Next preset',()=>cycle(1),'presetArrow','next')];
}
function presetTools(parent,def,get,apply,same=(key,a,b)=>a===b,noun='preset'){
 const bar=el('div','presetTools'),picker=el('select'),name=el('input');
 const Noun=noun[0].toUpperCase()+noun.slice(1);
 picker.title='Load '+def.label+' '+noun;name.type='text';name.maxLength=limits.PRESET_NAME;
 name.title='Name for a new '+def.label+' '+noun;name.placeholder=noun==='preset'?'Name':Noun+' name';
 const bank=presetBanks.get(def.id);
 const refresh=()=>{
  const entries=[...def.presets.map((p,i)=>['factory:'+i,p.name,p.values]),
   ...[...bank].map(([n,v])=>['user:'+n,'★ '+n,v])];
  const values=get();
  const match=entries.find(([,name,v])=>Object.keys(v).every(k=>same(k,values[k],v[k])||typeof v[k]==='object'&&v[k]!==null&&JSON.stringify(values[k])===JSON.stringify(v[k])));
  options(picker,[['',noun==='preset'?'Edited patch':'Edited '+noun],...entries.map(([id,name])=>[id,name])],match?.[0]??'');
 };
 picker.onchange=safe(async()=>{
  if(!picker.value)return;
  const values=picker.value.startsWith('user:')?bank.get(picker.value.slice(5)):def.presets[Number(picker.value.slice(8))].values;
  await apply(structuredClone(values),picker.value.startsWith('factory:'));
 });
 const save=btn('Save '+noun,noun==='preset'?'Save these plugin settings in this browser':'Save this '+noun+' in this browser. It joins the list with a ★.',safe(async()=>{
  if(!name.value.trim()){name.focus();toast('Enter a '+noun+' name first.');return;}
  save.disabled=true;
  try{await storePreset(def.id,name.value.trim(),get());name.value='';refresh();toast(Noun+' saved');}
  finally{save.disabled=false;}
 }));
 save.classList.add('savePreset');bar.append(...presetNav(picker),name,save);bar.refresh=refresh;
 const header=parent.querySelector('.mixHeader');if(header)header.after(bar);else parent.prepend(bar);refresh();presetsReady.then(refresh);
}
function instrumentPresetTools(parent,c){
 const def=instrumentFor(c);
 presetTools(parent,def,()=>Object.fromEntries(Object.keys(def.params).map(key=>[key,c[key]??def.params[key].default])),values=>{
  engine.change(()=>{
   if(def.capabilities.trim&&c.reverse!==values.reverse)reverseSample(c);
   Object.assign(c,structuredClone(values));engine.invalidateScore();
  });
  $('dialog').editor.refresh();
  for(const control of parent.querySelectorAll('[role=slider]'))control.refresh?.();
  commitEdit('Load '+def.label+' preset');engine.hit(c);
 },(key,a,b)=>a===b||typeof a==='object'&&a!==null&&JSON.stringify(a)===JSON.stringify(b));
}

async function readPresets(){
 const legacy=[];
 let skipped=0;
 for(const record of await library.read('presets')){
  try{
   const preset=readPreset(record);
   presetBanks.get(preset.pluginId).set(preset.name,preset.values);
   if(!record.pluginId)legacy.push(preset);
  }catch{skipped++;}
 }
 return {legacy,skipped};
}
function installPresets(){
 presetBanks=new Map([...builtins.keys()].map(id=>[id,new Map()]));
 synthBank=Object.fromEntries(builtins.get('synth').presets.map(p=>[p.name,p.values]));
 userPatches=presetBanks.get('synth');
 presetsReady=libraryReady.then(async()=>{
  if(!library.db)return;
  try{
   const {legacy,skipped}=await readPresets();
   if(legacy.length&&!storageState.blocked)await library.write(['presets'],store=>{
    // Phase 8 used the synth preset's name as the IndexedDB key.
    for(const preset of legacy)store('presets').put(preset,preset.name);
   });
   if(skipped)toast('Skipped '+skipped+' invalid or unsupported presets.');
  }catch(error){toast('Could not read or upgrade plugin presets. '+friendly(error));}
 });
}

export {presetNav,installPresets,instrumentPresetTools,presetTools,presetsReady,readPresets,storePreset,synthBank,
 userPatches};
