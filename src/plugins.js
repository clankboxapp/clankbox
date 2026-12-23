import {bindPlugins,drumNames,instrumentFor} from './core/registry.js';
import {processors} from './core/processors.js';
import {buildChorus,buildCompressor,buildCrusher,buildDelay,buildDrive,buildDuck,buildEq,buildFilter,
 buildHighpass,buildLimiter,buildPhaser,buildProcessor,buildReverb,buildWidth} from './engine/effects.js';
import {folders} from './plugins/list.js';
import {parts} from './plugins/parts.js';
import {DrumPads} from './engine/pads.js';
import {HexaSynth} from './engine/hexa.js';
import {Drum,TripleOsc,FMDuo,HeldSine,Layer,Sampler,Synth} from './engine/instruments.js';

let builtins;
const groupPlugins=kind=>Object.fromEntries([...builtins].filter(([,def])=>def.kind===kind));
let instrumentRegistry,effectTypes;
const boundInstrument=c=>instrumentFor(c)?builtins.get(c.pluginId):null;
const unavailableName=item=>'Unavailable · '+item.pluginId+' v'+item.pluginVersion;

function bindBuiltins({basicEditor,sampleEditor,showPicker,synthEditor,oscillatorEditor,hexaEditor,padEditor,addPads,eqPanel}){
 builtins=bindPlugins({
  ...Object.fromEntries(Object.keys(processors).map(id=>[id,{build:buildProcessor}])),
  ...Object.fromEntries(drumNames.map(id=>[id,{class:Drum,editor:basicEditor}])),
  sampler:{class:Sampler,editor:sampleEditor,add:()=>showPicker()},
  tripleOsc:{class:TripleOsc,editor:oscillatorEditor},
  fmDuo:{class:FMDuo,editor:oscillatorEditor},
  hexa:{class:HexaSynth,editor:hexaEditor},
  drumPads:{class:DrumPads,editor:padEditor,add:addPads},
  synth:{class:Synth,editor:synthEditor},
  layer:{class:Layer,editor:basicEditor},
  heldSine:{class:HeldSine,editor:basicEditor},
  highpass:{build:buildHighpass},eq:{build:buildEq},compressor:{build:buildCompressor},
  limiter:{build:buildLimiter},reverb:{build:buildReverb},delay:{build:buildDelay},
  drive:{build:buildDrive},crusher:{build:buildCrusher},filter:{build:buildFilter},
  chorus:{build:buildChorus},flanger:{build:buildChorus},phaser:{build:buildPhaser},
  width:{build:buildWidth},gain:{build:buildWidth},duck:{build:buildDuck},
  eq7:{build:buildProcessor,panel:eqPanel},
  ...Object.fromEntries(Object.entries(parts).map(([id,{engine,panel}])=>[id,folders[id].kind==='effect'?
   {build:engine??buildProcessor,panel}:{class:engine,editor:panel??basicEditor}]))
 });
 instrumentRegistry=groupPlugins('instrument');
 effectTypes=groupPlugins('effect');
}

export {bindBuiltins,boundInstrument,builtins,effectTypes,instrumentRegistry,unavailableName};
