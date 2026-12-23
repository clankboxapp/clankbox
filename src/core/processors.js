// The same schema supplies editor bounds, preset validation, automation
// axes and AudioWorklet parameterDescriptors. Choices use their index in DSP.
import {INSERTS} from './limits.js';
import {choice,db,hz,ms,number,presetBank} from './describe.js';
function processor(id,label,mix,params,patches,extra={}){
 return {label,mix,params,factoryPresets:presetBank(params,patches),processor:'clankerstudio-'+id,...extra};
}
const bands={};
const eqTypes=['Off','Low-pass','Band-pass','High-pass','Notch','Low shelf','Peak','High shelf'];
const eqShape=i=>i===0?'Low shelf':i===6?'High shelf':'Peak';
[80,160,400,1000,2500,6300,12000].forEach((frequency,i)=>{
 const key='b'+i,label='Band '+(i+1)+' ';
 bands[key+'Type']=choice(label+'type',eqTypes,eqShape(i));
 bands[key+'Hz']=hz(label+'frequency',20,20000,frequency);
 bands[key+'Gain']=db(label+'level',-18,18,0);
 // Stored as Q so that earlier songs keep the exact filter and automation
 // axis. The panel converts it to a width in octaves.
 bands[key+'Q']=number(label+'width',.1,12,.01,i===0||i===6?.71:1,'Q');
 bands[key+'Slope']=choice(label+'slope',['12 dB/oct','24 dB/oct'],'12 dB/oct');
});
bands.solo=choice('Solo band',['None',...bandNames()],'None');
function bandNames(){return Array.from({length:7},(_,i)=>'Band '+(i+1));}
// Version 1 had a switch per band and a fixed shape for each position.
function migrateEq(values,from){
 if(from!==1)return null;
 const next={solo:'None'};
 for(let i=0;i<7;i++){
  const key='b'+i,on=values[key+'On'];
  next[key+'Type']=on==='On'?eqShape(i):on;
  for(const field of ['Hz','Gain','Q'])next[key+field]=values[key+field];
  next[key+'Slope']='12 dB/oct';
 }
 return next;
}
const inserts=Array.from({length:INSERTS},(_,i)=>'Insert '+(i+1));
export const processors={
 compressor2:processor('compressor2','Compressor',1,{
  threshold:db('Threshold',-60,0,-20),ratio:number('Ratio',.4,30,.1,4,':1','log'),
  gain:db('Gain',-30,30,0),attack:ms('Attack',0,400,10),release:ms('Release',1,4000,150),
  knee:choice('Knee type',['Hard','Medium','Vintage','Soft'],'Medium'),
  sidechain:choice('Sidechain',['None',...inserts],'None')
 },{'Gentle vocal':{threshold:-24,ratio:2.5,gain:3,attack:15,release:220,knee:'Soft'},
    'Punchy drums':{threshold:-18,ratio:5,gain:3,attack:28,release:90,knee:'Hard'},
    'Glue the mix':{threshold:-14,ratio:2,gain:1.5,attack:30,release:280,knee:'Vintage'},
    'Kick sidechain':{threshold:-30,ratio:8,attack:2,release:190,sidechain:'Insert 1'}},
  // Set by the mixer, never saved: frames of delay for the audio and its key.
  {alignedDry:true,meters:true,keyed:true,internal:['mainDelay','keyDelay']}),
 eq7:processor('eq7','Studio EQ',1,bands,{
  'Open top':{b2Gain:-2.5,b4Gain:1,b6Gain:3},
  'Warm lows':{b0Gain:3,b1Gain:1,b5Gain:-1.5},
  'Clear low end':{b0Type:'High-pass',b0Hz:45,b0Slope:'24 dB/oct',b2Gain:-2},
  'Telephone':{b0Type:'High-pass',b0Hz:420,b0Slope:'24 dB/oct',b3Hz:1500,b3Gain:4,b6Type:'Low-pass',b6Hz:3200,b6Slope:'24 dB/oct'}
 },{version:2,migrate:migrateEq}),
 finisher:processor('finisher','Finisher',1,{
  amount:number('Amount',0,1,.01,.35,'%'),
  mode:{...choice('Mode',['A','B','C','D'],'A'),names:['Clean','Warm','Loud','Bright'],tips:['Clean glue: evens out the mix and keeps its tone.',
   'Warm: fuller lows, softer highs and gentle saturation.','Loud: pushes the level hardest.','Bright: adds sparkle on top.']}
 },{'Clean glue':{amount:.5},'Warm record':{mode:'B',amount:.5},'Loud and close':{mode:'C',amount:.65},'Bright finish':{mode:'D',amount:.5}},
  {alignedDry:true,meters:true}),
 limiter2:processor('limiter2','Limiter',1,{
  threshold:db('Threshold',-36,0,-6),ceiling:db('Ceiling',-18,0,-1),
  release:ms('Release',5,1500,100),lookahead:ms('Lookahead',0,10,4),
  makeup:choice('Auto makeup',['Off','On'],'Off')
 },{'Fast guard':{threshold:-3,ceiling:-.5,release:35,lookahead:1},
    'Smooth master':{threshold:-9,release:220,lookahead:8}},{latencyKey:'lookahead',alignedDry:true,meters:true}),
 hall:processor('hall','Reverb',.28,{
  size:number('Size',.5,2,.01,1,'%'),decay:number('Decay',.2,12,.01,2.4,'s','log'),
  damping:hz('Damping',500,20000,12000),predelay:ms('Pre-delay',0,250,18),
  // The top of High-cut leaves the filter out. Half Diffusion is the original
  // network: below it the delay lines mix less, above it the input is smeared.
  lowcut:hz('Low-cut',20,2000,100),highcut:hz('High-cut',500,20000,20000),
  diffusion:number('Diffusion',0,1,.01,.5,'%'),
  modulation:number('Modulation',0,1,.01,.12,'%'),width:number('Width',0,2,.01,1,'%')
 },{'Small room':{size:.64,decay:.65,predelay:4,modulation:.04},
    'Long gallery':{size:1.52,decay:5.4,predelay:48,width:1.3,damping:8200},
    'Bright plate':{size:.78,decay:1.7,predelay:0,damping:18000,lowcut:240,diffusion:.95,modulation:.08,width:1.2},
    'Dark hall':{size:1.42,decay:4.2,predelay:32,damping:4200,lowcut:60,highcut:4800,diffusion:.72}},
  {sendMix:1,advanced:['lowcut','highcut','diffusion','modulation','width'],
   version:2,migrate:(values,from)=>from===1?{...values,highcut:20000,diffusion:.5}:null}),
 shape:processor('shape','Soft clipper / shaper',1,{
  drive:db('Drive',0,36,9),curve:choice('Curve',['Tanh','Soft clip','Fold','Hard'],'Tanh'),
  bias:number('Bias',-1,1,.01,0),tone:hz('Tone',200,20000,16000),
  output:db('Output',-36,6,-6),oversample:choice('2× oversampling',['Off','On'],'On')
 },{'Soft edge':{curve:'Soft clip',drive:6,tone:9800},'Bent glass':{curve:'Fold',bias:.16,drive:16,output:-9}},{alignedDry:true})
};
