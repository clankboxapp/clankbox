import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {hexaDefaults} from '../src/core/hexa.js';
import {hexaVoiceOptions} from '../src/core/hexa-voice.js';

// Run the Hexa Synth voice processor outside a browser.
const source=readFileSync(new URL('../src/engine/processors.worklet.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('// Hexa Synth voice.'));
let Hexa;
runInNewContext(code,{sampleRate:48000,Float64Array,Float32Array,Int8Array,Uint32Array,Math,AudioWorkletProcessor:class{},registerProcessor:(name,ctor)=>{Hexa=ctor;}});
export const RATE=48000;
export const patch=(changes={})=>({...hexaDefaults(),...structuredClone(changes)});
// Render one note. `off` is the release frame; parameters are fixed.
export function renderHexa(c,{note=69,velocity=.787,seed=7,frames=9600,on=0,off=frames,hz=440*2**((note-69)/12),start=0}={}){
 const options=hexaVoiceOptions(c,note,velocity,seed,RATE,hz);
 const processor=new Hexa({processorOptions:options});
 processor.clock=start;
 const params={frequency:Float32Array.of(hz),detune:Float32Array.of(0)};
 for(const key of ['vol','modX','modY','f1Cut','f1Res',...[1,2,3,4,5,6].map(n=>'op'+n+'Vol')])params[key]=Float32Array.of(c[key]);
 const result=[new Float32Array(frames),new Float32Array(frames)];
 for(let at=0;at<frames;at+=128){
  const gate=Float32Array.from({length:128},(_,i)=>at+i>=on&&at+i<off?1:0),out=[new Float32Array(128),new Float32Array(128)];
  processor.process([gate.some(Boolean)?[gate]:[]],[out],params);
  result.forEach((channel,i)=>channel.set(out[i].subarray(0,frames-at),at));
 }
 return {left:result[0],right:result[1],processor,options};
}
