// Drum pads. A kit is 32 pads in two banks, stored whole on its channel.
// Layers reference library sounds by ID, exactly like Sampler zones.
import * as limits from './limits.js';
import {starter} from './starter.js';

export const FIRST_PAD_KEY=48, NO_ROUTE=null;
const number=(label,min,max,step,value,unit,help,scale='linear')=>
 ({label,min,max,step,default:value,unit,help,scale,integer:step===1});
export const padFields={
 volume:number('Volume',0,limits.CHANNEL_GAIN,.005,.8,'gain','Set how loud this pad is.'),
 pan:number('Pan',-1,1,.01,0,'pan','Move this pad left or right.'),
 pitch:number('Pitch',-12,12,.1,0,'st','Tune this pad. Higher also plays the sound faster.'),
 key:number('Play key',0,limits.MIDI_MAX,1,FIRST_PAD_KEY,'','Choose the note that plays this pad.'),
 cut:number('Cut',0,limits.CHOKES,1,0,'','Choose the group this pad silences when it plays.'),
 by:number('By',0,limits.CHOKES,1,0,'','Choose the group that silences this pad.'),
 attack:number('Attack',.001,4,.001,.001,'s','Fade in the pad more slowly.','log'),
 decay:number('Decay',.002,8,.001,.3,'s','Set how long the pad takes to reach Sustain.','log'),
 sustain:number('Sustain',0,1,.01,0,'%','Set the level the pad holds after Decay.'),
 release:number('Release',.002,8,.001,.08,'s','Set the fade after a Piano Roll note or key ends.','log')
};
export const layerFields={
 volume:number('Volume',0,limits.CHANNEL_GAIN,.005,1,'gain','Set how loud this layer is.'),
 pan:number('Pan',-1,1,.01,0,'pan','Move this layer left or right of the pad.'),
 tune:number('Tune',-12,12,.1,0,'st','Tune this layer on top of the pad pitch.'),
 low:number('From',0,100,1,0,'%','Set the softest hit that plays this layer.'),
 high:number('To',0,100,1,100,'%','Set the hardest hit that plays this layer.')
};
export const layerModes=['Off','Cycle','Random','Random without repeat'];
const defaults=fields=>Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,f.default]));

export function makePad(index){
 return {name:'',mute:false,solo:false,output:NO_ROUTE,envelope:false,random:layerModes[0],...defaults(padFields),
  key:FIRST_PAD_KEY+index,layers:[]};
}
export function makeLayer(item){
 return {sampleId:item.id,name:item.name,reverse:false,...defaults(layerFields)};
}
export const padLabel=index=>(index<limits.PAD_BANK?'A':'B')+(index%limits.PAD_BANK+1);
export const padAudible=(pad,solo)=>!pad.mute&&(!solo||pad.solo);
export const anySolo=kit=>kit.pads.some(pad=>pad.solo);
export const padSamples=kit=>kit.pads.flatMap(pad=>pad.layers);
// Extra mixer inserts, beyond the channel's own route.
export const padOutputs=c=>new Set(c.kit.pads.map(pad=>pad.output).filter(id=>id!==NO_ROUTE));
export const padNames=c=>{
 const names=new Map();
 for(const pad of c.kit.pads)if(pad.name)names.set(pad.key,names.has(pad.key)?names.get(pad.key)+' + '+pad.name:pad.name);
 return names;
};

// Every whole percentage belongs to exactly one layer.
export function spreadLayers(layers){
 const n=layers.length;
 layers.forEach((layer,i)=>{
  layer.low=i?Math.round(i*100/n)+1:0;layer.high=Math.round((i+1)*100/n);
 });
 return layers;
}
// Off follows the velocity ranges. The other modes take one layer per hit and
// ignore the ranges. The caller supplies a number from 0 to 1 and the last pick.
export function pickLayers(pad,velocity,random=0,previous=-1){
 const n=pad.layers.length;
 if(!n)return [];
 if(pad.random==='Off'){
  const hit=Math.round(velocity*100);
  return pad.layers.flatMap((layer,i)=>hit>=layer.low&&hit<=layer.high?[i]:[]);
 }
 if(pad.random==='Cycle')return [(previous+1)%n];
 if(pad.random==='Random'||n===1||previous<0||previous>=n)return [Math.min(n-1,Math.floor(random*n))];
 const pick=Math.min(n-2,Math.floor(random*(n-1)));
 return [pick>=previous?pick+1:pick];
}

export function validateKit(kit){
 const check=(ok,part)=>{if(!ok)throw new Error('Invalid drum pads '+part+'.');};
 const text=(x,max)=>typeof x==='string'&&x.length<=max;
 const inside=(item,fields,where)=>{
  for(const [key,f] of Object.entries(fields)){
   const v=item[key];
   check(Number.isFinite(v)&&v>=f.min&&v<=f.max&&(!f.integer||Number.isInteger(v)),f.label+' on '+where);
  }
 };
 check(Array.isArray(kit.pads)&&kit.pads.length===limits.PADS,'kit, expected '+limits.PADS+' pads');
 kit.pads.forEach((pad,i)=>{
  const where='pad '+padLabel(i);
  check(pad&&typeof pad==='object'&&text(pad.name,limits.TEXT),where);
  check(['mute','solo','envelope'].every(k=>typeof pad[k]==='boolean')&&layerModes.includes(pad.random),'switches on '+where);
  check(pad.output===NO_ROUTE||Number.isInteger(pad.output)&&pad.output>=limits.MASTER&&pad.output<=limits.LAST_INSERT,'Output on '+where);
  inside(pad,padFields,where);
  check(Array.isArray(pad.layers)&&pad.layers.length<=limits.PAD_LAYERS,'layers on '+where);
  for(const layer of pad.layers){
   check(layer&&typeof layer==='object'&&text(layer.sampleId,limits.TEXT)&&layer.sampleId.trim()&&text(layer.name,limits.TEXT)&&
    typeof layer.reverse==='boolean','sound on '+where);
   inside(layer,layerFields,where);check(layer.low<=layer.high,'velocity range on '+where);
  }
 });
 return kit;
}

// Factory kits. All sounds come from the generated starter set. Every kit keeps
// the same job on the same pad, so a beat survives a change of kit.
const short=(decay,sustain=0)=>({envelope:true,decay,sustain});
const basePads=[
 ['Kick','thump',{volume:.95}],
 ['Snare','wire',{volume:.72}],
 ['Closed hat','tick',{volume:.34,cut:1,by:1,pan:.12}],
 ['Open hat','mist',{volume:.26,cut:1,by:1,pan:.12}],
 ['Tight kick','snap',{volume:.86}],
 ['Dark snare','dusk',{volume:.66}],
 ['Clap','hands',{volume:.6,pan:-.08}],
 ['Shaker','mist',{volume:.2,pitch:7,pan:-.3,...short(.07)}],
 ['Low tom','snap',{volume:.62,pitch:2,pan:-.35,...short(.42)}],
 ['Mid tom','snap',{volume:.6,pitch:7,pan:0,...short(.36)}],
 ['High tom','snap',{volume:.58,pitch:12,pan:.35,...short(.3)}],
 ['Rim','wire',{volume:.42,pitch:12,pan:.2,...short(.035)}],
 ['Deep kick','thump',{volume:.95,pitch:-3}],
 ['Wide clap','crowd',{volume:.52}],
 ['Block','reed',{volume:.4,pitch:12,tune:12,pan:-.25,...short(.09)}],
 ['Swell','lift',{volume:.4}]
];
function kit(edits={}){
 const pads=Array.from({length:limits.PADS},(_,i)=>makePad(i));
 basePads.forEach(([name,sound,values],i)=>{
  const [title,source,changes]=edits[i+1]??[];
  const {tune=0,extra=[],...pad}={...values,...changes};
  const layers=[source??sound,...extra].map(key=>{
   const item=starter.get('factory:1:'+key);
   return Object.assign(makeLayer(item),{tune});
  });
  Object.assign(pads[i],{name:title??name},pad,{layers:layers.length>1&&!pad.random?spreadLayers(layers):layers});
 });
 return {pads};
}
const keep=(changes,title)=>[title,undefined,changes];
export const kits={
 Default:kit(),
 'Tight room':kit({1:['Kick','snap',{volume:.92}],2:keep({pitch:2,...short(.16)}),4:keep({...short(.22)}),5:keep({pitch:3}),
  7:keep({pitch:3,...short(.14)}),13:['Deep kick','thump',{...short(.2)}],14:['Wide clap','crowd',{...short(.2)}]}),
 'Dusty boom':kit({1:keep({pitch:-2}),2:['Snare','dusk',{volume:.72,pitch:-1.5}],3:keep({pitch:-4,volume:.38}),4:keep({pitch:-5,volume:.28}),
  6:['Dark snare','dusk',{pitch:-4}],7:['Clap','crowd',{pitch:-3,volume:.5}],8:keep({pitch:0}),13:['Boom','ember',{volume:.8,cut:2,by:2,...short(1.1)}]}),
 'Bright pop':kit({1:['Kick','snap',{volume:.92,pitch:-1}],2:keep({pitch:3,volume:.68}),3:keep({pitch:4}),4:keep({pitch:3}),
  6:['Bright snare','wire',{pitch:6,volume:.6}],7:keep({pitch:2,volume:.66}),12:keep({pitch:9}),14:keep({pitch:2})}),
 'Wide stage':kit({1:keep({pitch:1}),2:['Snare','dusk',{volume:.74,pitch:1}],3:keep({pan:.45}),4:keep({pan:.45,volume:.28}),7:['Clap','crowd',{volume:.56}],
  8:keep({pan:-.7}),9:keep({pan:-.8,...short(.6)}),10:keep({pan:-.1,...short(.55)}),11:keep({pan:.8,...short(.5)}),14:['Hand clap','hands',{volume:.6}]}),
 'Soft lounge':kit({1:keep({volume:.8,...short(.3,.05),attack:.004}),2:['Brush','dusk',{volume:.44,pitch:5,envelope:true,attack:.012,decay:.2}],3:keep({volume:.24}),
  4:keep({volume:.18}),5:keep({volume:.68}),7:['Snap','hands',{volume:.42,pitch:7,...short(.06)}],15:keep({volume:.44})}),
 'Low rumble':kit({1:keep({pitch:-4}),2:keep({pitch:-5,volume:.78}),3:keep({pitch:-7,volume:.38}),4:keep({pitch:-9,volume:.3}),5:keep({pitch:-4}),6:keep({pitch:-7}),
  7:['Clap','crowd',{pitch:-6}],9:keep({pitch:-5}),10:keep({pitch:-1}),11:keep({pitch:3}),13:['Sub drop','night',{volume:.78,pitch:-2,cut:2,by:2,...short(1.4)}],
  16:['Long swell','launch',{volume:.4}]}),
 'Snappy electro':kit({1:['Kick','snap',{volume:.95,pitch:-3}],2:['Snare','wire',{volume:.74,pitch:5,...short(.12)}],3:keep({pitch:7,volume:.36}),4:keep({pitch:5,...short(.3)}),
  5:['Zap','reed',{volume:.6,pitch:7,...short(.1)}],7:keep({pitch:5,...short(.1)}),13:['Sub kick','ember',{volume:.85,cut:2,by:2,...short(.5)}],15:keep({pitch:7})}),
 'Live hands':kit({2:['Snare','dusk',{volume:.7,extra:['wire']}],3:keep({extra:['tick','tick'],random:'Cycle',volume:.34}),7:['Clap','hands',{volume:.58,extra:['crowd'],random:'Random without repeat'}],
  6:['Rim shot','wire',{volume:.5,pitch:9,...short(.06)}],12:keep({pitch:7})})
};
// A small difference between repeats keeps a cycled hat from sounding stamped.
kits['Live hands'].pads[2].layers.forEach((layer,i)=>Object.assign(layer,{tune:[0,.6,-.5][i],volume:[1,.88,.94][i]}));

// [pad, step, velocity] over sixteen steps.
const beat=[[1,0,.95],[1,6,.7],[1,10,.88],[2,4,.9],[2,12,.95],[7,12,.6],[15,3,.5],[15,11,.42],
 ...[0,2,4,6,8,10,12].map(step=>[3,step,step%4?.62:.85]),[3,15,.4],[4,14,.7],[8,1,.45],[8,5,.5],[8,9,.45],[8,13,.5]];
export function starterBeat(c,length){
 const notes=[];
 for(let bar=0;bar<length;bar+=16)for(const [pad,step,velocity] of beat){
  if(bar+step<length)notes.push({key:c.kit.pads[pad-1].key,start:bar+step,length:1,velocity});
 }
 return notes;
}
