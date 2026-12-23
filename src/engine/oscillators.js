import {LEGACY_NOISE_CACHE,MAX_PARTIALS,NOISE_BUFFERS,PHASE_STEPS,WAVE_TABLES} from '../core/limits.js';
import {clamp,mixSeed} from '../core/math.js';
import {cycleSpectrum} from '../core/cycles.js';
import {tripleMix} from '../core/oscillators.js';
import {Project} from '../core/project.js';
import {processorStopped} from './status.js';

// Tables belong to their context. Limit the number retained when phase varies.
const banks=new WeakMap();
function wave(ctx,shape,phase,legacyHz,cycle=''){
 // The native oscillator selects the band for the played pitch.
 // Only the original v1 instrument used a different spectrum for each note.
 const custom=shape==='Custom'&&cycle?cycleSpectrum(cycle):null;
 const count=custom?custom.a.length-1:shape==='Sine'||shape==='Custom'?1:shape==='Operator'?4:MAX_PARTIALS;
 const n=legacyHz?Math.min(count,Math.floor((ctx.sampleRate/2-1)/legacyHz)):count;
 let bank=banks.get(ctx);
 if(!bank){bank=new Map();banks.set(ctx,bank);}
 const key=shape+'/'+n+'/'+phase+(custom?'/'+cycle:'');
 if(bank.has(key))return bank.get(key);
 const real=new Float32Array(n+1),imag=new Float32Array(n+1);
 // Cosine and sine coefficients of sin(k*(angle + phase)).
 for(let k=1;k<=n;k++){
  const angle=k*phase*Math.PI/180;
  if(custom){
   // The same rotation, for harmonics that start at any point of their cycle.
   const {a,b}=custom,c=Math.cos(angle),s=Math.sin(angle);
   real[k]=a[k]*c+b[k]*s;imag[k]=b[k]*c-a[k]*s;continue;
  }
  let a;
  switch(shape){
   case 'Sine':case 'Custom':a=1;break;
   case 'Triangle':a=k%2?(k%4===1?1:-1)*8/(Math.PI*k)**2:0;break;
   case 'Square':a=k%2?4/(Math.PI*k):0;break;
   case 'Saw':a=-2/(Math.PI*k);break;
   case 'Rounded saw':a=-.85/k**1.5;break;
   case 'Operator':a=k<=4?[0,1,.38,.22,.1][k]:0;break;
   default:throw Error('Unknown oscillator shape '+shape);
  }
  real[k]=a*Math.sin(angle);imag[k]=a*Math.cos(angle);
 }
 const table=ctx.createPeriodicWave(real,imag,{disableNormalization:true});
 if(bank.size>=WAVE_TABLES)bank.delete(bank.keys().next().value);
 bank.set(key,table);
 return table;
}
function gain(v,value){
 const node=v.keep(v.ctx.createGain());node.gain.value=value;return node;
}
function tone(v,hz,shape='Sine',phase=0,cycle=''){
 const osc=v.ctx.createOscillator();
 hz=clamp(hz,.1,v.ctx.sampleRate*.48);
 osc.frequency.value=hz;
 if(shape!=='Sine'||phase)osc.setPeriodicWave(wave(v.ctx,shape,phase,v.legacySpectrum?hz:0,cycle));
 v.oscillators.push(osc);v.track(osc);
 return osc;
}
function randomStream(seed){
 let x=mixSeed(seed);
 return ()=>{
  x=(Math.imul(x,1664525)+1013904223)>>>0;
  return x/4294967296;
 };
}
const pools=new WeakMap();
function noise(v,random,rowSeed){
 const ctx=v.ctx,src=ctx.createBufferSource();
 let pool=pools.get(ctx);
 if(!pool){pool={shared:new Map(),legacy:new Map()};pools.set(ctx,pool);}
 // The v1 recording depends on every individual LCG sequence. Retain a
 // bounded replay cache rather than changing old songs to a different stream.
 const legacy=v.legacySpectrum,cache=legacy?pool.legacy:pool.shared;
 const index=legacy?rowSeed:Math.floor(random()*NOISE_BUFFERS);
 let buffer=cache.get(index);
 if(!buffer){
  const next=legacy?random:randomStream(0x6c8e9cf5^index);
  buffer=ctx.createBuffer(1,2*ctx.sampleRate,ctx.sampleRate);
  const data=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=next()*2-1;
  if(legacy&&cache.size>=LEGACY_NOISE_CACHE)cache.delete(cache.keys().next().value);
  cache.set(index,buffer);
 }
 // Offset in whole frames. Cache hits and misses consume the same number
 // of draws from the voice seed, independently of scheduling order.
 if(!legacy){
  v.noiseOffsets??=new Map();
  v.noiseOffsets.set(src,Math.floor(random()*buffer.length)/ctx.sampleRate);
 }
 src.buffer=buffer;src.loop=true;v.track(src);return src;
}
const freq=(c,n)=>440*2**((n+c.pitch+Project.master.pitch-69)/12);
// A negative offset leads the left side, which is the same as the right side
// a whole turn minus that much. Offsets from 0 to 180 are unchanged.
const turn=degrees=>(degrees%360+360)%360;

// HQ off. A worklet draws the waveforms. The constant source is its key: open
// from note on to note off. It also owns the voice's lifetime, so a node for a
// note later in the song costs nothing until then.
function rawGraph(v,c,note,seed,output){
 const ctx=v.ctx,fundamental=freq(c,note),weights=tripleMix(c),am=c.am==='On'&&c.o3Level>0;
 const custom=[];
 const rows=weights.map((weight,i)=>{
  const k='o'+(i+1),rowSeed=seed^Math.imul(i+1,0x9e3779b9),shape=c[k+'Shape'];
  const row={shape,weight,tune:c[k+'Coarse']+c[k+'Fine'],cents:c[k+'Detune'],offset:turn(c[k+'Phase']),pan:c[k+'Pan'],
   invert:c[k+'Invert']==='On',start:c.randomize*randomStream(rowSeed)(),seed:mixSeed(0x6c8e9cf5^rowSeed),input:0};
  if(shape==='Custom'&&weight){row.input=i+1;custom.push([row,c[k+'Cycle']]);}
  return row;
 });
 const node=v.keep(new AudioWorkletNode(ctx,'clankerstudio-raw',{numberOfInputs:custom.length?4:1,outputChannelCount:[2],
  processorOptions:{rows,am,start:v.start}}));
 node.onprocessorerror=()=>processorStopped(v.engine.instruments.get(c.id)??{},'Triple Osc stopped processing. Reload the page.');
 node.parameters.get('frequency').value=fundamental;
 for(const [row,cycle] of custom){
  const join=v.keep(ctx.createChannelMerger(2)),hz=fundamental*2**(row.tune/12);
  for(let side=0;side<2;side++)
   tone(v,hz*2**((side?row.cents:-row.cents)/1200),'Custom',(row.start*360+(side?row.offset:0))%360,cycle).connect(join,0,side);
  join.connect(node,0,row.input);
 }
 const key=ctx.createConstantSource();key.connect(node);v.track(key);v.key=key;
 v.oscillators.push({detune:node.parameters.get('detune')});
 node.connect(output);
}
export function tripleGraph(v,c,note,seed){
 const ctx=v.ctx,fundamental=freq(c,note);
 v.legacySpectrum=c.spectrum===1;
 // With the filter off the sound passes through a gain of exactly one.
 const filtered=c.filterOn==='On',low=filtered?v.filter('lowpass',c.cutoff,c.q):gain(v,1);
 if(filtered)v.engine.automation.attach(v,{cutoff:low.frequency,q:low.Q});
 if(c.hq==='Off'&&v.engine.workletsReady){rawGraph(v,c,note,seed,low);return low;}
 const levels=tripleMix(c),main=gain(v,1),am=c.am==='On'&&c.o3Level>0;
 const mod=am?gain(v,1):null;
 for(let row=1;row<=3;row++){
  const k='o'+row,shape=c[k+'Shape'],level=levels[row-1],cycle=c[k+'Cycle'];
  if(!level)continue;
  const rowSeed=seed^Math.imul(row,0x9e3779b9);
  const random=randomStream(rowSeed),u=c.randomize*random();
  const angle=v.legacySpectrum?Math.round(360*u):Math.round(PHASE_STEPS*u)*(360/PHASE_STEPS);
  // Without worklets the offset leads the right side, as in the generator. In
  // a converted song it turns both sides, as it always did.
  const offset=c.hq==='Off'?turn(c[k+'Phase']):0,phase=((offset?0:turn(c[k+'Phase']))+angle)%360;
  const hz=fundamental*2**((c[k+'Coarse']+c[k+'Fine'])/12);
  const cents=c[k+'Detune'];
  const pan=v.keep(ctx.createStereoPanner());pan.pan.value=c[k+'Pan'];
  if(shape==='Noise')noise(v,random,rowSeed).connect(pan);
  else if(cents||offset){
   const join=v.keep(ctx.createChannelMerger(2));
   for(let side=0;side<2;side++){
    const ratio=2**((side?cents:-cents)/1200);
    tone(v,hz*ratio,shape,(phase+(side?offset:0))%360,cycle).connect(join,0,side);
   }
   join.connect(pan);
  }else tone(v,hz,shape,phase,cycle).connect(pan);
  const mix=gain(v,level*(c[k+'Invert']==='On'?-1:1)*((cents||offset)&&shape!=='Noise'?Math.SQRT1_2:1));
  pan.connect(mix).connect(am&&row===3?mod:main);
 }
 if(!v.sources.length)tone(v,1).connect(gain(v,0)).connect(main);
 if(am){
  // Unipolar AM. At zero depth the dry amplitude is one. Stereo
  // modulation follows the third row's pan independently on each side.
  const dry=v.keep(ctx.createChannelSplitter(2)),control=v.keep(ctx.createChannelSplitter(2));
  const output=v.keep(ctx.createChannelMerger(2));
  main.connect(dry);mod.connect(gain(v,.5)).connect(control);
  for(let i=0;i<2;i++){
   const level=gain(v,1-c.o3Level*.5);
   dry.connect(level,i);control.connect(level.gain,i);level.connect(output,0,i);
  }
  output.connect(low);
 }else main.connect(low);
 return low;
}

export function duoGraph(v,c,note,velocity){
 const ctx=v.ctx,t=v.block.start,hz=clamp(freq(c,note)*2**c.coarse,.1,ctx.sampleRate*.48);
 const ratio=c.modCoarse+c.modFine,modHz=clamp(hz*ratio,.1,ctx.sampleRate*.48);
 const carrier=tone(v,hz),mod=tone(v,modHz,'Operator');
 // One harmonic-rich modulator. Wave shelves its upper harmonics, leaving
 // the fundamental available even at the darkest setting.
 const bright=v.filter('highshelf',Math.min(modHz*1.6,ctx.sampleRate*.45));
 bright.gain.value=c.wave;
 v.engine.automation.attach(v,{wave:bright.gain});
 const envelope=gain(v,0),depth=(1-c.sensitivity*(1-velocity));
 envelope.gain.setValueAtTime(c.init*depth,t);
 envelope.gain.linearRampToValueAtTime(c.sustain*depth,t+c.time);
 mod.connect(bright).connect(envelope);
 const deviation=gain(v,Math.min(3*modHz,ctx.sampleRate*.22));
 envelope.connect(deviation).connect(carrier.frequency);
 const out=gain(v,.8);
 carrier.connect(out);
 if(c.pass)envelope.connect(gain(v,c.pass)).connect(out);
 if(c.vibrato){
  const lfo=ctx.createOscillator(),amount=gain(v,c.vibrato);
  lfo.frequency.value=c.rate;lfo.connect(amount);
  for(const o of [carrier,mod])amount.connect(o.detune);
  v.track(lfo);
 }
 v.releaseMod=time=>{
  const u=clamp((time-t)/c.time,0,1),level=depth*(c.init+(c.sustain-c.init)*u);
  envelope.gain.cancelScheduledValues(time);
  envelope.gain.linearRampToValueAtTime(level,time);
  envelope.gain.linearRampToValueAtTime(0,time+c.modRelease);
 };
 return out;
}
