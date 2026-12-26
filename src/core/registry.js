import {channelColors} from '../theme.js';
import {hexaInstrument} from './hexa.js';
import {oscillatorInstruments} from './oscillators.js';
import {factoryBank} from './factory-presets.js';
import {pluginInfo} from './plugin-info.js';
import {presetBank} from './describe.js';
import {folders} from '../plugins/list.js';
import * as limits from './limits.js';
import {kits,padOutputs,padSamples,validateKit} from './pads.js';
const kit = {
 kick:{label:'Kick',color:channelColors.coral,decay:0.38,tone:0.48,drive:0.19,volume:0.86},
 snare:{label:'Snare',color:channelColors.tangerine,decay:0.22,tone:0.58,drive:0.1,volume:0.68},
 clap:{label:'Clap',color:channelColors.lemon,decay:0.21,tone:0.54,drive:0.05,volume:0.47},
 closed:{label:'Closed Hat',color:channelColors.mint,decay:0.065,tone:0.65,drive:0.03,volume:0.47},
 open:{label:'Open Hat',color:channelColors.aqua,decay:0.49,tone:0.58,drive:0.04,volume:0.45},
 tom:{label:'Tom',color:channelColors.sky,decay:0.32,tone:0.45,drive:0.08,volume:0.6},
 perc:{label:'Perc',color:channelColors.grape,decay:0.14,tone:0.57,drive:0.1,volume:0.49},
 bass:{label:'808 Bass',color:channelColors.fizz,decay:0.83,tone:0.3,drive:0.2,volume:0.62},
 rim:{label:'Rimshot',color:channelColors.coral,decay:0.095,tone:0.6,drive:0.13,volume:0.53},
 cowbell:{label:'Cowbell',color:channelColors.tangerine,decay:0.35,tone:0.5,drive:0.07,volume:0.48},
 crash:{label:'Crash',color:channelColors.lemon,decay:1.55,tone:0.62,drive:0.02,volume:0.44},
 ride:{label:'Ride',color:channelColors.lime,decay:0.93,tone:0.58,drive:0.03,volume:0.48},
 shaker:{label:'Shaker',color:channelColors.aqua,decay:0.12,tone:0.6,drive:0.02,volume:0.52},
};
const drumNames = Object.keys(kit);
const oscillatorShapes=['sine','triangle','sawtooth','square'];
function preset(oscillators,filter,amp,settings={}){
 const [type,cutoff,q,amount]=filter;
 const env=([attack,decay,sustain,release])=>({attack,decay,sustain,release});
 const lfo=([target,rate,depth,shape='sine'])=>({target,rate,depth,shape});
 return {
  oscillators:oscillators.map(([wave,octave,level,fine=0,semi=0])=>({wave,octave,level,fine,semi})),
  type,cutoff,q,amount,amp:env(amp),filter:env(settings.filter||[.01,.25,.3,.3]),
  unison:settings.unison??1,spread:settings.spread??14,sub:settings.sub??0,noise:settings.noise??0,
  lfos:[lfo(settings.lfo1||['pitch',5,0]),lfo(settings.lfo2||['filter',.5,0])],
  glide:settings.glide??0,mono:settings.mono??false,poly:12
 };
}
const synthBank={
 'Glass Pluck':preset([['triangle',0,.92],['sawtooth',0,.32,6],['sine',1,.25,-5]],['lowpass',1150,1.8,26],[.005,.23,.32,.3],{filter:[.004,.24,.04,.23]}),
 'Supersaw Lead':preset([['sawtooth',0,.8],['sawtooth',0,.66,9],['sawtooth',1,.32,-8]],['lowpass',5100,1,9],[.015,.3,.76,.32],{unison:4,spread:26,glide:.045,lfo1:['pitch',5,.025]}),
 'Sub Bass':preset([['sine',-1,1],['triangle',-1,.3],['sine',0,.14]],['lowpass',490,.6,6],[.008,.17,.88,.16],{sub:.46,mono:true,glide:.09}),
 'Dusk Pad':preset([['sawtooth',0,.7,-5],['triangle',1,.51,8],['sawtooth',-1,.39]],['lowpass',820,.8,20],[.43,.7,.72,1.6],{filter:[1.1,.7,.6,1.4],unison:3,spread:18,lfo1:['filter',.23,.17],lfo2:['amp',.31,.19]}),
 'Acid 303':preset([['sawtooth',-1,.92],['square',-1,.2],['sine',0,.09]],['lowpass',380,13,39],[.003,.19,.39,.09],{mono:true,glide:.055,filter:[.002,.19,.05,.09]}),
 'Brass':preset([['sawtooth',0,.82],['sawtooth',0,.68,11],['square',-1,.27,-7]],['lowpass',1370,2.2,15],[.073,.15,.74,.21],{filter:[.09,.17,.33,.23],noise:.028}),
 'Bell':preset([['sine',0,.95],['sine',1,.48,6,7],['sine',2,.19,-17,4]],['highpass',140,.7,3],[.002,1.15,.06,1.28],{lfo2:['amp',4.6,.13]}),
 'Wobble Bass':preset([['square',-1,.68],['sawtooth',-1,.8,7],['triangle',0,.27]],['lowpass',920,5,7],[.009,.12,.78,.12],{sub:.48,mono:true,lfo1:['filter',3.8,.82,'triangle']}),
 'Chip Lead':preset([['square',0,.7],['square',1,.24],['triangle',0,.29,0,7]],['lowpass',7500,.7,0],[.002,.09,.55,.055],{mono:true,lfo1:['pitch',6,.045,'square']}),
 'Strings':preset([['sawtooth',0,.78],['sawtooth',0,.63,-10],['sawtooth',-1,.46,5]],['lowpass',2450,1,10],[.22,.46,.79,.85],{unison:3,spread:21,lfo1:['pitch',5.4,.035],noise:.017}),
 'Organ':preset([['sine',0,.83],['sine',1,.61],['sine',1,.36,0,7]],['lowpass',6800,.6,2],[.011,.06,.91,.12],{sub:.31,lfo1:['amp',5.8,.2]}),
 'FX Sweep':preset([['sawtooth',0,.46],['sawtooth',1,.35,15],['square',0,.19,-14]],['bandpass',230,4.2,51],[.08,.92,.68,1.2],{filter:[1.6,.53,.52,1.2],noise:.8,lfo1:['pitch',.45,.68],lfo2:['filter',5,.22,'triangle']}),
 // Since 1.3. Each has something above 450 Hz, or a small speaker plays nothing of it.
 'Pavement Bass':preset([['square',-1,.6],['sawtooth',0,1],['square',1,.85,4]],['lowpass',3300,2,14],[.003,.22,.75,.09],{filter:[.002,.16,.4,.09],mono:true,glide:.03}),
 'Bouncy Bass':preset([['triangle',-1,.8],['square',0,.95],['sine',2,.85]],['lowpass',1900,8,22],[.003,.24,.5,.08],{filter:[.002,.12,.2,.08],mono:true,glide:.06}),
 'Growl Bass':preset([['square',-1,.6],['sawtooth',0,1,-7],['square',1,.5,7]],['lowpass',1500,9,18],[.006,.2,.9,.12],{filter:[.02,.25,.6,.12],mono:true,glide:.05,lfo1:['filter',4,.35,'triangle']}),
 'Evening Keys':preset([['triangle',0,.6],['sine',1,.66,4],['square',0,.16,-6]],['lowpass',3400,.8,10],[.004,.8,.45,.35],{filter:[.003,.4,.25,.3],lfo2:['amp',4.2,.1]}),
 'Window Stab':preset([['sawtooth',0,.82,-7],['sawtooth',1,.58,7],['square',0,.4]],['lowpass',2000,3,26],[.002,.38,.22,.2],{filter:[.002,.25,.15,.15]}),
 'First Light Pad':preset([['sawtooth',0,.75,-6],['triangle',1,.75,5],['sawtooth',0,.56,9]],['lowpass',2500,.7,8],[.18,.6,.85,1.1],{filter:[.5,.6,.6,1],unison:3,spread:20,noise:.012,lfo1:['filter',.2,.1]}),
 'Lantern Lead':preset([['sawtooth',0,.95,-6],['sawtooth',0,.85,6],['square',1,.48]],['lowpass',5200,1.5,6],[.006,.2,.85,.14],{glide:.04,mono:true,lfo1:['pitch',5.2,.03]}),
 'Paper Whistle':preset([['triangle',0,.95],['sine',1,.6],['square',0,.14]],['lowpass',5200,.8,4],[.018,.16,.85,.16],{noise:.015,glide:.05,mono:true,lfo1:['pitch',5.6,.045]})
};
// What each of them is good for, the newest first.
const synthKinds={
 Bass:['Pavement Bass','Bouncy Bass','Growl Bass','Sub Bass','Acid 303','Wobble Bass'],
 Chords:['Evening Keys','Window Stab','First Light Pad','Dusk Pad','Strings','Organ','Bell','Brass'],
 Lead:['Lantern Lead','Paper Whistle','Glass Pluck','Supersaw Lead','Chip Lead','FX Sweep']
};

// Paths refer to the existing nested patch data. Enum bounds are indices.
// Sample identity, trim points and layer targets belong to the project.
const numeric=(label,min,max,step,value,unit='',scale='linear',integer=false)=>
 ({label,min,max,step,default:value,unit,scale,integer});
const choice=(label,options,value)=>({label,options,default:value});
const filters=['lowpass','highpass','bandpass'];
const envelope=(values,prefix='')=>Object.fromEntries(['attack','decay','sustain','release'].map(k=>{
 const sustain=k==='sustain';
 return [prefix+k,numeric(k,sustain?0:.0001,sustain?1:10,.001,values[k],sustain?'%':'s',sustain?'linear':'log')];
}));
const samplerParams={
 root:numeric('Root',0,limits.MIDI_MAX,1,60,'MIDI','linear',true),
 fine:numeric('Fine',-100,100,1,0,'cents'),rate:numeric('Speed',.25,4,.01,1,'×','log'),
 loop:choice('Loop',[false,true],false),reverse:choice('Reverse',[false,true],false),
 mode:choice('Mode',['oneshot','gate'],'oneshot'),gateSteps:numeric('Gate',1,limits.GATE_STEPS,1,1,'steps','linear',true),
 ...envelope({attack:.002,decay:.12,sustain:1,release:.035}),
 filter:choice('Filter',['off',...filters],'off'),cutoff:numeric('Cutoff',20,20000,1,12000,'Hz','log'),
 resonance:numeric('Resonance',.1,18,.1,.7),choke:numeric('Choke',0,limits.CHOKES,1,0,'','linear',true)
};
const initial=synthBank['Glass Pluck'];
const synthParams={
 type:choice('Filter',filters,initial.type),cutoff:numeric('Cutoff',20,20000,1,initial.cutoff,'Hz','log'),
 q:numeric('Resonance',.1,22,.1,initial.q),amount:numeric('Envelope',-48,60,.1,initial.amount,'st'),
 unison:numeric('Unison',1,limits.UNISON,1,initial.unison,'','linear',true),spread:numeric('Spread',0,60,1,initial.spread,'cents'),
 sub:numeric('Sub',0,1,.01,initial.sub,'%'),noise:numeric('Noise',0,1,.01,initial.noise,'%'),
 glide:numeric('Glide',0,1,.001,initial.glide,'s','log'),mono:choice('Mono',[false,true],initial.mono),
 poly:numeric('Polyphony',limits.POLY_MIN,limits.POLY_MAX,1,initial.poly,'voices','linear',true),
 ...envelope(initial.amp,'amp.'),...envelope(initial.filter,'filter.')
};
initial.oscillators.forEach((osc,i)=>{
 const key='oscillators.'+i+'.';
 synthParams[key+'wave']=choice('Shape',oscillatorShapes,osc.wave);
 synthParams[key+'octave']=numeric('Octave',-3,3,1,osc.octave,'oct','linear',true);
 synthParams[key+'semi']=numeric('Semitone',-12,12,1,osc.semi,'st','linear',true);
 synthParams[key+'fine']=numeric('Fine',-100,100,1,osc.fine,'cents');
 synthParams[key+'level']=numeric('Level',0,1,.01,osc.level,'%');
});
initial.lfos.forEach((lfo,i)=>{
 const key='lfos.'+i+'.';
 synthParams[key+'shape']=choice('Shape',oscillatorShapes,lfo.shape);
 synthParams[key+'target']=choice('Target',['pitch','filter','amp'],lfo.target);
 synthParams[key+'rate']=numeric('Rate',.05,24,.05,lfo.rate,'Hz','log');
 synthParams[key+'depth']=numeric('Depth',0,1,.01,lfo.depth,'%');
});
import {processors} from './processors.js';
// Seconds of silence after which the browser's compressor is at rest: within
// 0.01 dB in Chrome and Firefox at every Release.
const settles=({release})=>Math.max(.24,release/1000+.1);
const effectTypes=withFolders('effect',{
 // Registry example. The host supplies the filter, smoothing and node cleanup.
 highpass:{label:'High-pass',mix:1,params:{
  cutoff:{label:'Cutoff',min:20,max:18000,step:1,default:120,unit:'Hz',scale:'log'}
 }},
 eq:{label:'Parametric EQ',mix:1,params:{
  lowHz:{label:'Low Hz',min:30,max:650,step:1,default:140,unit:'Hz',scale:'log'},
  low:{label:'Low',min:-18,max:18,step:0.1,default:0,unit:'dB',scale:'linear'},
  midHz:{label:'Mid Hz',min:100,max:12000,step:1,default:1200,unit:'Hz',scale:'log'},
  mid:{label:'Mid',min:-18,max:18,step:0.1,default:0,unit:'dB',scale:'linear'},
  q:{label:'Mid Q',min:0.1,max:14,step:0.1,default:1,unit:'',scale:'linear'},
  highHz:{label:'High Hz',min:1500,max:19500,step:1,default:7000,unit:'Hz',scale:'log'},
  high:{label:'High',min:-18,max:18,step:0.1,default:0,unit:'dB',scale:'linear'},
 }},
 compressor:{label:'Classic compressor',settles,mix:1,params:{
  threshold:{label:'Threshold',min:-60,max:0,step:0.5,default:-22,unit:'dB',scale:'linear'},
  ratio:{label:'Ratio',min:1,max:20,step:0.1,default:4,unit:':1',scale:'linear'},
  knee:{label:'Knee',min:0,max:40,step:1,default:12,unit:'dB',scale:'linear'},
  attack:{label:'Attack',min:0.1,max:300,step:0.1,default:12,unit:'ms',scale:'log'},
  release:{label:'Release',min:5,max:1000,step:1,default:160,unit:'ms',scale:'log'},
  makeup:{label:'Makeup',min:-12,max:24,step:0.1,default:3,unit:'dB',scale:'linear'},
 }},
 limiter:{label:'Classic limiter',settles,mix:1,params:{
  threshold:{label:'Threshold',min:-36,max:0,step:0.1,default:-5,unit:'dB',scale:'linear'},
  ceiling:{label:'Ceiling',min:-12,max:0,step:0.1,default:-0.5,unit:'dB',scale:'linear'},
  release:{label:'Release',min:10,max:900,step:1,default:110,unit:'ms',scale:'log'},
 }},
 reverb:{label:'Room reverb',mix:0.3,sendMix:1,params:{
  size:{label:'Size',min:0.1,max:5,step:0.05,default:1.65,unit:'s',scale:'log'},
  decay:{label:'Decay',min:0.5,max:7,step:0.1,default:2.8,unit:'',scale:'log'},
  damping:{label:'Damping',min:500,max:19000,step:10,default:7200,unit:'Hz',scale:'log'},
  predelay:{label:'Pre-delay',min:0,max:250,step:1,default:16,unit:'ms',scale:'log'},
 }},
 delay:{label:'Delay',mix:0.35,tempoDependent:true,sendMix:1,params:{
  sync:{label:'Sync',options:['Free','1/16','1/8 T','1/8','1/8 D','1/4','1/2'],default:'1/8 D'},
  time:{label:'Time',min:5,max:2000,step:1,default:340,unit:'ms',scale:'log',
   idle:v=>v.sync==='Free'?'':'Sync sets the time. Choose Free to use this.'},
  feedback:{label:'Feedback',min:0,max:0.92,step:0.01,default:0.4,unit:'%',scale:'linear'},
  cutoff:{label:'Low-pass',min:150,max:19000,step:10,default:7200,unit:'Hz',scale:'log'},
  ping:{label:'Stereo',options:['Normal','Ping-pong'],default:'Ping-pong'},
 }},
 drive:{label:'Overdrive',mix:0.7,params:{
  drive:{label:'Drive',min:0,max:36,step:0.1,default:12,unit:'dB',scale:'linear'},
  tone:{label:'Tone',min:200,max:19500,step:10,default:6600,unit:'Hz',scale:'log'},
  trim:{label:'Output',min:-36,max:6,step:0.1,default:-10,unit:'dB',scale:'linear'},
 }},
 crusher:{label:'Bitcrusher',mix:0.8,params:{
  bits:{label:'Depth',min:2,max:limits.CRUSHER_BITS,step:1,default:7,unit:'bits',scale:'linear'},
  hold:{label:'Hold',min:1,max:limits.CRUSHER_HOLD,step:1,default:6,unit:'samples',scale:'log'},
  trim:{label:'Output',min:-24,max:6,step:0.1,default:-3,unit:'dB',scale:'linear'},
 }},
 filter:{label:'Resonant filter',mix:1,params:{
  type:{label:'Response',options:['lowpass','highpass','bandpass'],default:'lowpass'},
  cutoff:{label:'Cutoff',min:25,max:19900,step:1,default:1600,unit:'Hz',scale:'log'},
  q:{label:'Resonance',min:0.1,max:20,step:0.1,default:1.5,unit:'',scale:'linear'},
  rate:{label:'LFO rate',min:0.05,max:18,step:0.05,default:1.5,unit:'Hz',scale:'log'},
  depth:{label:'LFO depth',min:0,max:4,step:0.01,default:0,unit:'oct',scale:'linear'},
 }},
 chorus:{label:'Chorus',mix:0.45,sendMix:1,params:{
  rate:{label:'Rate',min:0.05,max:8,step:0.05,default:0.8,unit:'Hz',scale:'log'},
  depth:{label:'Depth',min:0.1,max:10,step:0.1,default:4,unit:'ms',scale:'log'},
  time:{label:'Delay',min:11,max:38,step:0.1,default:18,unit:'ms',scale:'log'},
  feedback:{label:'Feedback',min:0,max:0.79,step:0.01,default:0.09,unit:'%',scale:'linear'},
 }},
 flanger:{label:'Flanger',mix:0.45,params:{
  rate:{label:'Rate',min:0.05,max:10,step:0.05,default:0.25,unit:'Hz',scale:'log'},
  depth:{label:'Depth',min:0.05,max:3,step:0.05,default:1.6,unit:'ms',scale:'log'},
  time:{label:'Delay',min:0.1,max:8,step:0.1,default:0.6,unit:'ms',scale:'log'},
  feedback:{label:'Feedback',min:-0.88,max:0.88,step:0.01,default:0.48,unit:'%',scale:'linear'},
 }},
 phaser:{label:'Phaser',mix:0.5,params:{
  rate:{label:'Rate',min:0.05,max:12,step:0.05,default:0.5,unit:'Hz',scale:'log'},
  depth:{label:'Depth',min:0,max:3,step:0.01,default:1.7,unit:'oct',scale:'linear'},
  center:{label:'Center',min:90,max:4500,step:1,default:780,unit:'Hz',scale:'log'},
  q:{label:'Resonance',min:0.1,max:6,step:0.1,default:0.7,unit:'',scale:'linear'},
 }},
 width:{label:'Stereo widener',mix:1,params:{
  width:{label:'Width',min:0,max:2,step:0.01,default:1.4,unit:'%',scale:'linear'},
  pan:{label:'Pan',min:-1,max:1,step:0.01,default:0,unit:'pan',scale:'linear'},
 }},
 gain:{label:'Gain / utility',mix:1,params:{
  level:{label:'Gain',min:-48,max:18,step:0.1,default:-6,unit:'dB',scale:'linear'},
  phase:{label:'Polarity',options:['Normal','Invert'],default:'Normal'},
  mono:{label:'Channels',options:['Stereo','Mono'],default:'Stereo'},
 }},
 duck:{label:'Kick ducking',mix:1,params:{
  depth:{label:'Reduction',min:0,max:36,step:0.1,default:10,unit:'dB',scale:'linear'},
  attack:{label:'Attack',min:0.5,max:40,step:0.5,default:3,unit:'ms',scale:'log'},
  hold:{label:'Hold',min:0,max:180,step:1,default:30,unit:'ms',scale:'log'},
  release:{label:'Release',min:25,max:1100,step:1,default:220,unit:'ms',scale:'log'},
 }},
 ...processors
});
const percussionMap={kick:36,snare:38,clap:39,closed:42,open:46,tom:45,perc:60,rim:37,cowbell:56,crash:49,ride:51,shaker:70};
const instrumentRegistry=withFolders('instrument',{
 ...oscillatorInstruments,
 hexa:hexaInstrument,
 // Pads play notes, one sound per key. Their sounds are listed by `sounds`.
 drumPads:{label:'Drum pads',capabilities:{pitched:true},valueKey:'kit',validate:validateKit,
  outputs:padOutputs,sounds:c=>padSamples(c.kit),
  factoryPresets:Object.fromEntries(Object.entries(kits).map(([name,kit])=>[name,kit])),
  defaults:{color:channelColors.coral,volume:.8,route:1,preset:'Default',kit:kits.Default}},
 ...Object.fromEntries(Object.entries(kit).map(([type,d])=>[type,{
  label:d.label,oneShot:true,kit:true,capabilities:{pitched:!percussionMap[type],midiDrum:percussionMap[type]??null},
  defaults:{color:d.color,volume:d.volume,route:type==='bass'?2:1,glide:.085},
  params:{
   decay:{label:'Decay',min:.03,max:3,step:.001,default:d.decay,unit:'s',scale:'log'},
   tone:{label:'Tone',min:0,max:1,step:.01,default:d.tone,unit:'%',scale:'linear'},
   drive:{label:'Drive',min:0,max:1,step:.01,default:d.drive,unit:'%',scale:'linear'},
   ...(type==='bass'?{glide:{label:'Glide',min:0,max:.6,step:.001,default:.085,unit:'s',scale:'log'}}:{})
  }
 }])),
 sampler:{capabilities:{pitched:true,sustains:'gate',refs:['sampleId'],stepGate:'gateSteps',trim:true},label:'Sampler  ›',defaults:{volume:.8,color:channelColors.blueberry},params:samplerParams},
 synth:{capabilities:{pitched:true,sustains:true,startup:true},label:'Advanced Synth',factoryPresets:synthBank,params:synthParams,valueKey:'synth',arrays:{oscillators:3,lfos:2},
  defaults:{name:'Glass Pluck',color:channelColors.orchid,volume:.65,route:3,preset:'Glass Pluck',synth:synthBank['Glass Pluck']}},
 // A layer can contain one-shots. Only dispatch a layer at its original onset.
 layer:{capabilities:{layerable:false,targets:true,sustains:false},label:'Layer / Empty',openOnAdd:true,defaults:{name:'Layer',color:channelColors.cloud,volume:.8}},
 // A gated oscillator. Live keys and scheduled notes share the same release.
 heldSine:{label:'Held sine',capabilities:{pitched:true,sustains:true},
  defaults:{color:channelColors.mint,volume:.55,route:3},
  params:{release:{label:'Release',min:.005,max:3,step:.001,default:.12,unit:'s',scale:'log'}},
 }
});

// Adds the plugin folders of one kind, each behind the plugin it names in
// `after`, which sets its place in the picker, or at the end.
function withFolders(kind,table){
 const list=Object.entries(table);
 let waiting=Object.entries(folders).filter(([,def])=>def.kind===kind);
 while(waiting.length){
  const ready=waiting.filter(([,def])=>!def.after||list.some(([id])=>id===def.after));
  if(!ready.length)throw new Error('Plugin '+waiting[0][0]+' is placed after '+waiting[0][1].after+', which does not exist');
  for(const [id,{after,presets,...def}] of ready){
   if(presets?.Default)throw new Error('Plugin '+id+' gets its Default preset from its parameters');
   if(list.some(([other])=>other===id))throw new Error('Duplicate plugin ID '+id);
   list.splice(after?list.findIndex(([other])=>other===after)+1:list.length,0,
    [id,{...(kind==='effect'?{mix:1}:{}),...def,factoryPresets:presetBank(def.params??{},presets)}]);
  }
  waiting=waiting.filter(x=>!ready.includes(x));
 }
 return Object.fromEntries(list);
}
const plugins=new Map();
const instrumentFlags={sustains:false,pitched:false,layerable:true,refs:[],midiDrum:null};
function register(kind,table){
 for(const [id,entry] of Object.entries(table)){
  if(plugins.has(id))throw new Error('Duplicate plugin ID '+id);
  // Read factoryPresets only when the presets are first used: building
  // large banks at import slows the first screen.
  const data=Object.fromEntries(Object.keys(entry).filter(k=>k!=='factoryPresets').map(k=>[k,entry[k]]));
  const descriptor={id,kind,version:1,presetVersion:1,group:'Essentials',description:entry.label,words:[],params:{},...pluginInfo[id],...data,
   capabilities:{...(kind==='instrument'?instrumentFlags:{}),...entry.capabilities}};
  for(const p of Object.values(descriptor.params)){
   if(p.options)Object.assign(p,{min:0,max:p.options.length-1,step:1,unit:'',scale:'linear'});
  }
  let presets=null;
  Object.defineProperty(descriptor,'presets',{enumerable:true,configurable:true,set(value){presets=value;},
   get(){return presets??=Object.entries(entry.factoryPresets??factoryBank(descriptor,defaultsFor(descriptor))).map(([name,values])=>({pluginId:id,name,values}));}});
  table[id]=descriptor;
  plugins.set(id,descriptor);
 }
}
function defaultsFor(def){
 if(def.valueKey)return structuredClone(def.defaults[def.valueKey]);
 // Data fields hold arrays and objects, so every channel gets its own copy.
 // Plain numbers and choices need none, which keeps startup quick.
 return Object.fromEntries(Object.entries(def.params).map(([k,p])=>[k,p.data?structuredClone(p.default):p.default]));
}
register('instrument',instrumentRegistry);
register('effect',effectTypes);
const pluginRef=def=>({pluginId:def.id,pluginVersion:def.version});
function resolvePlugin(item,kind){
 const def=plugins.get(item?.pluginId);
 if(!def||def.kind!==kind)return null;
 const from=item.pluginVersion;
 // Some changes to seeded DSP cannot be represented by a parameter migration.
 if(from===def.version||def.playbackVersions?.includes(from))return def;
 if(!Number.isSafeInteger(from)||from<1||from>def.version||typeof def.migrate!=='function')return null;
 // Only trusted built-ins supply hooks. Keep failed upgrades opaque and intact.
 const key=kind==='effect'?'values':def.valueKey;
 const fields=Object.keys(def.params);
 // A flat instrument can rename legacy parameters. Pass its old fields
 // through, but only write back declared parameters, never host routing.
 const values=key?item[key]:item;
 try{
  const next=def.migrate(structuredClone(values),from);
  if(!next||typeof next!=='object'||Array.isArray(next))return null;
  // Nested synth paths are checked by validateValues after resolution.
  if(!key&&!fields.every(k=>Object.hasOwn(next,k)))return null;
  if(key)item[key]=next;
  else for(const field of fields)item[field]=next[field];
  for(const field of def.retired??[])delete item[field];
  item.pluginVersion=def.version;
  return def;
 }catch{return null;}
}
const instrumentFor=c=>resolvePlugin(c,'instrument');
const effectFor=fx=>resolvePlugin(fx,'effect');
const missingFlags={...instrumentFlags,layerable:false};
const capabilities=c=>instrumentFor(c)?.capabilities??missingFlags;
function sustains(c){
 const flag=capabilities(c).sustains;
 return flag==='gate'?c.mode==='gate':flag;
}
function missingPlugins(project){
 const entries=[];
 const inspect=(item,kind,location)=>{
  if(!item||resolvePlugin(item,kind))return;
  const installed=plugins.get(item.pluginId);
  const status=installed?.kind!==kind?'Missing':item.pluginVersion>installed.version?'Needs a newer Clankbox':'Unsupported version';
  entries.push({id:item.pluginId,version:item.pluginVersion,kind,status,location});
 };
 project.channels.forEach(c=>inspect(c,'instrument',c.name));
 for(const strip of [project.master,...project.mixer]){
  strip.slots.forEach((slot,i)=>inspect(slot,'effect',strip.name+' · slot '+(i+1)));
 }
 return entries;
}
// A trusted host binds implementations at build time. Project data never names
// a module or supplies a function. Return new objects to keep the core data-only.
function bindPlugins(implementations){
 const bound=new Map();
 for(const [id,def] of plugins){
  const impl=implementations[id];
  const field=def.kind==='instrument'?'class':'build';
  if(!impl||typeof impl[field]!=='function')throw new Error('Missing built-in implementation for '+id);
  bound.set(id,{...impl,...def});
 }
 return bound;
}
// The parameters each worklet processor declares.
function workletSpecs(){
 return Object.fromEntries([...plugins.values()].filter(def=>def.processor).map(def=>[def.processor,
  [...Object.entries(def.params).filter(([,p])=>!p.data).map(([name,p])=>({name,minValue:p.options?0:p.min,
   maxValue:p.options?p.options.length-1:p.max,defaultValue:p.options?p.options.indexOf(p.default):p.default,
   automationRate:p.options?'k-rate':'a-rate'})),
  ...(def.internal??[]).map(name=>({name,minValue:0,maxValue:1e6,defaultValue:0,automationRate:'k-rate'}))]]));
}
export {plugins,workletSpecs,kit,drumNames,oscillatorShapes,synthBank,synthKinds,pluginRef,instrumentRegistry,effectTypes,
 defaultsFor,resolvePlugin,instrumentFor,effectFor,capabilities,sustains,missingPlugins,bindPlugins};
