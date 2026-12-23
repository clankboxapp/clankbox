import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// Run the raw Triple Osc processor outside a browser.
const source=readFileSync(new URL('../src/engine/processors.worklet.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('// Three plain waveforms'),source.indexOf('// Hexa Synth voice.'));
let Raw;
runInNewContext(code,{sampleRate:48000,currentTime:0,Float64Array,AudioWorkletProcessor:class{},registerProcessor:(name,ctor)=>{Raw=ctor;}});
export const rawRow=changes=>({shape:'Saw',weight:1/3,tune:0,cents:0,offset:0,pan:0,invert:false,start:0,seed:9,input:0,...changes});
export function renderRaw(rows,{hz=440,frames=4800,on=0,off=frames,cents=0,am=false}={}){
 const processor=new Raw({processorOptions:{rows,am}}),result=[new Float32Array(frames),new Float32Array(frames)];
 for(let at=0;at<frames;at+=128){
  const gate=Float32Array.from({length:128},(_,i)=>at+i>=on&&at+i<off?1:0),out=[new Float32Array(128),new Float32Array(128)];
  processor.process([gate.some(Boolean)?[gate]:[]],[out],{frequency:Float32Array.of(hz),detune:Float32Array.of(cents)});
  result.forEach((channel,i)=>channel.set(out[i].subarray(0,frames-at),at));
 }
 return result;
}
