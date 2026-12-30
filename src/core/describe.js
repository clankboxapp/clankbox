// Short forms for parameter descriptions, shared by core and plugin folders.
export const number=(label,min,max,step,value,unit='',scale='linear')=>({label,min,max,step,default:value,unit,scale});
export const choice=(label,options,value)=>({label,options,default:value});
export const db=(label,min,max,value)=>number(label,min,max,.1,value,'dB');
export const hz=(label,min,max,value)=>number(label,min,max,1,value,'Hz','log');
export const ms=(label,min,max,value)=>number(label,min,max,.1,value,'ms','log');
// What the knob does, in the words of its own effect. Without it, control-help.js says what a knob of that name does elsewhere.
export const says=(param,help)=>({...param,help});
// Fields that every channel has. An instrument keeps its settings beside them.
export const channelFields=['id','name','type','pluginId','pluginVersion','color','volume','pan','mute','solo','route','pitch','targets','macros','preset','app'];
export function checkSettings(id,def){
 const same=def.kind==='instrument'&&!def.valueKey&&Object.keys(def.params??{}).find(key=>channelFields.includes(key));
 if(same)throw new Error('Plugin '+id+': give the setting “'+same+'” another name. Every channel already has a field called '+same+'.');
}
// Default first, then each patch laid over it.
export function presetBank(params,patches={}){
 const defaults=Object.fromEntries(Object.entries(params).map(([key,p])=>[key,p.default])),bank={Default:defaults};
 for(const [name,values] of Object.entries(patches))bank[name]={...defaults,...values};
 return bank;
}
