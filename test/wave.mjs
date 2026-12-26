// Renders one note of Wave Synth outside a browser.
import {readFileSync} from 'node:fs';
import wave,{automated} from '../src/plugins/wave/plugin.js';
import {readTable} from '../src/plugins/wave/own-table.js';
import {builtTable,tableOf} from '../src/plugins/wave/tables.js';
import {waveOptions} from '../src/plugins/wave/voice.js';

export const RATE=48000;
const audio=readFileSync(new URL('../src/plugins/wave/audio.worklet.js',import.meta.url),'utf8');
const names=Object.keys(wave.constants),load=rate=>{const made={};new Function('sampleRate','currentTime','currentFrame','AudioWorkletProcessor','registerProcessor',...names,audio)(rate,0,0,class{},(name,type)=>{made[name]=type;},...names.map(n=>wave.constants[n]));return made;};
const loaded=new Map(),tables=new Map();
export const patch=(changes={})=>({...Object.fromEntries(Object.entries(wave.params).map(([k,p])=>[k,structuredClone(p.default)])),...structuredClone(changes)});
// `on` and `off` are the frames of the key. `move(par,block)` may change the values between two blocks.
export function renderWave(c,{note=60,velocity=.8,seed=7,frames=RATE,on=0,off=frames,hz=440*2**((note-69)/12),song=0,tempo=120,bar=4,rate=RATE,bend=0,move}={}){
 if(!loaded.has(rate))loaded.set(rate,{...load(rate),there:new Set()});
 const {there,...made}=loaded.get(rate),options={...waveOptions(c,note,velocity,seed,{quarter:60/tempo,bar}),start:0,song};
 for(const o of options.osc)if(o.on&&!there.has(o.table)){
  if(!tables.has(o.table))tables.set(o.table,o.table.startsWith('own ')?tableOf(readTable(o.table.slice(4)).cycles):builtTable(o.table));
  new made['clankerstudio-wavetable']({processorOptions:{id:o.table,drop:null,...tables.get(o.table)}});there.add(o.table);
 }
 const node=new made['clankerstudio-wave']({processorOptions:options}),par={frequency:Float32Array.of(hz),detune:Float32Array.of(bend)};for(const k of automated)par[k]=Float32Array.of(c[k]);
 const left=new Float32Array(frames),right=new Float32Array(frames);let ended=null;
 for(let at=0;at<frames;at+=128){
  move?.(par,at/128);const gate=Float32Array.from({length:128},(_,i)=>at+i>=on&&at+i<off?1:0),out=[new Float32Array(128),new Float32Array(128)];
  if(!node.process([gate.some(Boolean)?[gate]:[]],[out],par)&&ended===null)ended=at;
  left.set(out[0].subarray(0,frames-at),at);right.set(out[1].subarray(0,frames-at),at);
 }
 return {left,right,ended};
}
