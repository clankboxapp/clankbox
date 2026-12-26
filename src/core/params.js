import * as limits from './limits.js';
import {plugins,defaultsFor} from './registry.js';
import {validCycle} from './cycles.js';

// Descriptors use dotted paths for the two fixed-size arrays and ADSRs.
function readValue(values,path){
 let value=values;
 for(const key of path.split('.')){
  if(!value||typeof value!=='object'||!Object.hasOwn(value,key))return undefined;
  value=value[key];
 }
 return value;
}
export function validateValues(def,values){
 if(!values||typeof values!=='object'||Array.isArray(values))throw new Error('Invalid '+def.id+' values.');
 for(const [key,length] of Object.entries(def.arrays??{})){
  if(!Array.isArray(values[key])||values[key].length!==length)throw new Error('Invalid '+def.id+' '+key+'.');
 }
 for(const [key,p] of Object.entries(def.params)){
  const v=readValue(values,key);
  // A version 1 song has no Custom shape and keeps its original engine path.
  if(p.data){if(!p.data(v))throw new Error('Invalid '+def.id+' parameter '+key+'.');continue;}
  if(p.cycle){if(v!==undefined&&!validCycle(v))throw new Error('Invalid '+def.id+' parameter '+key+'.');continue;}
  const valid=p.options?p.options.includes(v):Number.isFinite(v)&&v>=p.min&&v<=p.max&&(!p.integer||Number.isInteger(v));
  if(!valid)throw new Error('Invalid '+def.id+' parameter '+key+'.');
 }
 // Kits hold a variable number of layers, which fixed paths cannot describe.
 def.validate?.(values);
 return values;
}
export function validatePreset(preset){
 const def=plugins.get(preset?.pluginId);
 if(!def||typeof preset.name!=='string'||!preset.name.trim()||preset.name.length>limits.PRESET_NAME||
    Object.keys(preset).some(k=>!['pluginId','name','values',...(def.presetVersion>1?['version']:[])].includes(k))||(preset.version??1)!==def.presetVersion)throw new Error('Invalid plugin preset.');
 validateValues(def,preset.values);
 // Presets carry only declared parameters. Never copy unrelated host state. A list that may have any length
 // is checked by its setting alone.
 const free=new Set();
 function exact(value,shape){
  if(!shape||typeof shape!=='object'||free.has(shape))return;
  if(!value||typeof value!=='object'||Array.isArray(value)!==Array.isArray(shape)||
     Object.keys(value).length!==Object.keys(shape).length)throw new Error('Invalid '+def.id+' preset fields.');
  for(const key of Object.keys(shape)){
   if(!Object.hasOwn(value,key))throw new Error('Missing preset field '+key+'.');
   exact(value[key],shape[key]);
  }
 }
 if(!def.validate){
  const shape=defaultsFor(def);for(const [key,p] of Object.entries(def.params))if(p.anyLength)free.add(shape[key]);
  exact(preset.values,shape);
 }
 return preset;
}
// Written only after a plugin has changed its presets, so version 1 records
// keep the shape they always had.
const presetVersion=def=>def?.presetVersion>1?{version:def.presetVersion}:{};
export function makePreset(pluginId,name,values){
 return validatePreset({pluginId,name,values:structuredClone(values),...presetVersion(plugins.get(pluginId))});
}
export function readPreset(record){
 const def=plugins.get(record?.pluginId),from=record?.version??1;
 if(def?.migratePreset&&from<def.presetVersion)
  return validatePreset({...record,values:def.migratePreset(structuredClone(record.values),from),...presetVersion(def)});
 // The entries below are plugins whose presets changed before versions existed.
 if(record?.pluginId==='limiter2'&&record.values&&!Object.hasOwn(record.values,'makeup'))
  return validatePreset({...record,values:{...record.values,makeup:'On'}});
 if(record?.pluginId==='eq7'&&record.values&&Object.hasOwn(record.values,'b0On'))
  return validatePreset({...record,values:plugins.get('eq7').migrate(record.values,1)});
 if(record?.pluginId==='hall'&&record.values&&!Object.hasOwn(record.values,'diffusion'))
  return validatePreset({...record,values:plugins.get('hall').migrate(record.values,1)});
 if(record?.pluginId==='tripleOsc'&&record.values&&Object.hasOwn(record.values,'o1Level'))
  return validatePreset({...record,values:plugins.get('tripleOsc').migrate(record.values,3)});
 // Saved before the two Channel settings switches. They stay on.
 if(record?.pluginId==='tripleOsc'&&record.values&&!Object.hasOwn(record.values,'envelopeOn'))
  return validatePreset({...record,values:plugins.get('tripleOsc').migrate(record.values,4)});
 if(record&&!Object.hasOwn(record,'pluginId')&&Object.hasOwn(record,'patch')){
  return makePreset('synth',record.name,record.patch);
 }
 return validatePreset(record);
}
