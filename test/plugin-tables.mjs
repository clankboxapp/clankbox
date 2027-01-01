// Writes docs/FORMAT-PLUGINS.md from the registry: node test/plugin-tables.mjs
// A Node test compares the document with the code, so it cannot fall behind.
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {plugins} from '../src/core/registry.js';
import {effectKey} from '../src/core/automation.js';
import {layerFields,layerModes,makeLayer,makePad,padFields} from '../src/core/pads.js';
import {articulation} from '../src/core/hexa.js';

const json=v=>JSON.stringify(v),code=v=>'`'+v+'`',list=v=>v.map(x=>code(json(x))).join(', ');
const units={'%':'1 = 100%',gain:'factor',pan:'−1 left, 1 right',st:'semitones',ct:'cents',cents:'cents',s:'s',ms:'ms',Hz:'Hz',dB:'dB',oct:'octaves','×':'factor','/s':'a second',':1':'to 1','°':'degrees',MIDI:'key number',Q:'Q',steps:'steps',voices:'voices',bits:'bits',samples:'samples','':''};
// Settings that are lists or records. The shapes stand in docs/FORMAT.md.
const shapes=[[/^[ab]Own$/,'an own table'],[/^l\dShape$/,'an LFO shape'],[/^links$/,'connections'],[/^patterns$/,'12 stutter patterns'],[/^info$/,'a patch note'],[/^op\dHarm$/,'harmonics'],[/^(op\dArt|f1Art)/,'an articulation'],[/^[fr]m$/,'36 numbers, −1 to 1'],[/^plugin$/,'`null`, or which plugin it is'],[/^knobs$/,'pairs of knob ID and value'],[/^state$/,'the plugin’s own data, base64, up to 1 MB'],[/^moves$/,'up to 8 automated knobs'],[/^send$/,'6 numbers, −1 to 1'],[/^m(pan|fx|out)$/,'7 numbers, −1 to 1'],[/^o\dCycle$/,'a cycle. May be missing']];
function dataDefault(key,p){
 const v=p.default;
 if(key==='patterns')return 'the first is straight, the others are ready ones';
 if(/Harm$/.test(key))return 'harmonic 1 at level 1, the others at 0, every phase 0';
 if(/Art/.test(key)){
  const rest=articulation(/ArtVol$/.test(key)),same=json(v)===json(rest);rest.env.on=true;
  if(!same&&json(v)!==json(rest))throw Error('Describe the default of '+key);
  return 'at rest'+(same?'':', envelope on');
 }
 return code(json(v));
}
function row(def,key,p){
 if(p.data||p.cycle){
  const shape=shapes.find(([pattern])=>pattern.test(key));if(!shape)throw Error('Describe the setting '+key+' of '+def.id);
  return [p.full??p.label,shape[1],'','',p.cycle?code(json(p.default??'')):dataDefault(key,p),''];
 }
 if(!p.options&&units[p.unit]===undefined)throw Error('Describe the unit '+p.unit);
 const moves=def.kind==='effect'?effectKey(def,key):!!def.automated?.includes(key);
 return p.options?[p.full??p.label,list(p.options),'','',code(json(p.default)),'']:
  [p.full??p.label,p.min+' to '+p.max+(p.integer?', whole':''),p.unit==='%'&&p.max>2?'percent':units[p.unit],p.scale==='log'?'log, step '+p.step:'',code(p.default),moves?'yes':''];
}
// 'Operator 1 volume' in a row of six settings.
const many=(keys,name)=>keys.length>1?name.replace(/\b(Operator|Band) \d\b/,'$1 N'):name;
const head=(...cells)=>['| '+cells.join(' | ')+' |','|'+cells.map(()=>'---').join('|')+'|'],line=cells=>'| '+cells.join(' | ')+' |';
// Rows that differ only in a number, such as those of six operators, are one.
function settings(def){
 const rows=[],unit=s=>s.replace(/\d+/,'N');
 for(const [key,p] of Object.entries(def.params)){
  const cells=row(def,key,p),same=rows.find(r=>unit(r.keys[0])===unit(key)&&r.keys[0]!==key&&json(r.cells.map(unit0))===json(cells.map(unit0)));
  if(same)same.keys.push(key);else rows.push({keys:[key],cells});
 }
 return [...head('Setting','Name','Values','Unit','Scale','Default','Automation'),...rows.map(({keys,cells})=>line([keys.map(code).join(', '),many(keys,cells[0]),...cells.slice(1)]))];
}
// Only the name may hold the number of its operator.
const unit0=(cell,i)=>i?cell:cell.replace(/\d+/,'N');
export function pluginTables(){
 const out=['# Plugins of the song format',''];
 out.push('Made from the code by `node test/plugin-tables.mjs`. Do not edit by hand. [FORMAT.md](FORMAT.md) says how to read it.','',
  'A channel or effect names its plugin with `pluginId` and `pluginVersion`, and `type` is the same as `pluginId`. **Every setting in a table must be in the file**, unless its row',
  'says that it may be missing. Values outside the limits are refused. A unit of *1 = 100%* means the number 0.5 is shown as 50%. *Automation: yes* marks what an automation clip',
  'or a macro may move. `log` settings move evenly in ratio, as [FORMAT.md](FORMAT.md#the-song-project) describes. *Step* belongs to the control on the screen: a file may hold any number between the limits.','');
 for(const [kind,title] of [['instrument','Instruments'],['effect','Effects']]){
  const all=[...plugins.values()].filter(d=>d.kind===kind);
  out.push('## '+title,'');
  out.push(...(kind==='instrument'?head('`pluginId`','Version','Name','Settings lie','A note plays'):head('`pluginId`','Version','Name','Usual `mix`')));
  for(const d of all){
   const older=d.version>1?d.version+(d.version>2?'. Versions 1–'+(d.version-1)+' open and become ':'. Version 1 opens and becomes ')+d.version:String(d.version);
   out.push(line(kind==='instrument'?[code(d.id),older,d.label.replace(/\s*›$/,''),d.valueKey?'in '+code(d.valueKey):Object.keys(d.params).length?'on the channel':'none',
    d.id==='layer'?'every channel in `targets`':d.oneShot?'to its own end':d.capabilities.sustains==='gate'?'to its own end, or its length with `mode` at `"gate"`':d.capabilities.sustains?'for its length':'to its own end, or its length on pads with `envelope`']:
    [code(d.id),older,d.label,String(d.mix)]));
  }
  out.push('');
  const drums=all.filter(d=>d.oneShot&&d.kit);
  for(const d of all){
   if(drums.includes(d)||!Object.keys(d.params).length)continue;
   out.push('### '+d.label.replace(/\s*›$/,'')+' · `'+d.id+'`','',...settings(d),'');
  }
  if(drums.length){
   const keys=[...new Set(drums.flatMap(d=>Object.keys(d.params)))],spec=key=>drums.find(d=>d.params[key]).params[key];
   for(const d of drums)for(const [key,p] of Object.entries(d.params))for(const f of ['min','max','unit','scale'])if(p[f]!==spec(key)[f])throw Error('The drums differ in '+key);
   out.push('### Built-in drums','',...head('Setting','Name','Values','Unit','Scale'),...keys.map(key=>line([code(key),...row(drums[0],key,spec(key)).slice(0,4)])),'','Defaults:','',
    ...head('Drum',...keys.map(code)),...drums.map(d=>line([code(d.id),...keys.map(key=>d.params[key]?String(d.params[key].default):'')])),'','`glide` belongs to `bass` alone. Other drums ignore it.','');
   const kit=(title,fields,made,extra)=>out.push(title,'',...head('Field','Name','Values','Unit','Scale','Default'),
    ...Object.entries(made).map(([key,v])=>line([code(key),...(fields[key]?row({kind:'instrument'},key,{...fields[key],default:v}).slice(0,5):[extra[key][0],extra[key][1],'','',extra[key][2]??code(json(v))])])),'');
   out.push('### Drum pads · `drumPads`','','`kit` has one field, `pads`: exactly 32 pads, A1–A16 and then B1–B16. A kit has no other settings.','');
   kit('A pad:',padFields,makePad(0),{name:['Name','up to 1,024 characters, may be empty'],mute:['Mute','`true`, `false`'],solo:['Solo','`true`, `false`'],output:['Output','`null` for the strip of the channel, or strip 0 to 16'],
    envelope:['Envelope','`true`, `false`. Off plays the whole sound'],random:['Choice of layer',list(layerModes)],layers:['Layers','up to 16 layers, below']});
   kit('The keys count up from 48, so pad A1 has `key` 48 and B16 has 79. A layer:',layerFields,makeLayer({id:'',name:''}),{sampleId:['Sound','ID of an entry in `samples`','none'],name:['Name of the sound','up to 1,024 characters','none'],reverse:['Reverse','`true`, `false`']});
  }
 }
 return out.join('\n').trimEnd()+'\n';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){writeFileSync('docs/FORMAT-PLUGINS.md',pluginTables());console.log('Wrote docs/FORMAT-PLUGINS.md');}
