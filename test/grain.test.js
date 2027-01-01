// Grain Cloud: the real processor in Node, fed with sounds whose every place is known.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {plugins} from '../src/core/registry.js';
import {workletCode} from '../src/engine/worklet-source.js';
import {levelOf} from '../src/plugins/grain/loud.js';
import {soundOf} from '../src/plugins/grain/plugin.js';
import {starter} from '../src/core/starter.js';

const def=plugins.get('grain'),start=Object.fromEntries(Object.entries(def.params).map(([k,p])=>[k,p.default])),hzOf=key=>440*2**((key-69)/12);
const code=workletCode(readFileSync('src/engine/processors.worklet.js','utf8'),[['grain',readFileSync('src/plugins/grain/audio.worklet.js','utf8')]]).replace(/\bcurrent(Frame|Time)\b/g,'globalThis.current$1');
// Four seconds: a tone that stands a fifth higher in each second.
const STEPS=[220,330,495,742.5],sound=(rate=48000,f=(t,i)=>.5*Math.sin(2*Math.PI*STEPS[Math.min(3,Math.floor(t))]*t))=>Float32Array.from({length:4*rate},(_,i)=>f(i/rate,i));
function play({data=[sound()],from=48000,rate=48000,key=57,set={},seconds=1,seed=7,gate=()=>1,bend=0,watch=false}={}){
 const p={...start,root:57,...set},classes=new Map(),clock={sampleRate:rate,currentTime:0,currentFrame:0},told=[];
 new Function('globalThis','AudioWorkletProcessor','registerProcessor',code)(clock,class{constructor(){this.port={postMessage:x=>told.push(x)};}},(n,c)=>classes.set(n,c));
 new (classes.get('clankerstudio-grainsound'))({processorOptions:{id:1,data,rate:from,gain:levelOf(data)}});
 const node=new (classes.get('clankerstudio-grain'))({processorOptions:{start:0,sound:1,seed,hz:hzOf(p.root),sparkle:p.sparkle,back:p.back,width:p.width,edge:p.edge,watch}});
 const n=Math.floor(seconds*rate/128)*128,out=[new Float32Array(n),new Float32Array(n)],par={frequency:[hzOf(key)],detune:[bend],freeze:[p.freeze==='On'?1:0],...Object.fromEntries(def.automated.map(k=>[k,[p[k]]]))};
 for(let f=0;f<n;f+=128){const b=[new Float32Array(128),new Float32Array(128)],on=node.process([[Float32Array.from({length:128},(_,i)=>gate(f+i))]],[b],par);b.forEach((x,c)=>out[c].set(x,f));if(!on)break;}
 return {out,rate,told};
}
const tone=({out,rate},hz,a=.1,b=.9,c=0)=>{let re=0,im=0,all=0;a=Math.floor(a*rate);b=Math.floor(b*rate);for(let i=a;i<b;i++){const w=.5-.5*Math.cos(2*Math.PI*(i-a)/(b-a)),t=2*Math.PI*hz*i/rate;re+=out[c][i]*w*Math.cos(t);im+=out[c][i]*w*Math.sin(t);all+=w;}return 2*Math.hypot(re,im)/all;};
// The strength around a pitch: the grains of a cloud agree only roughly, so one frequency alone says little.
const near=(r,hz,a,b)=>{let e=0;for(let k=-12;k<=12;k++)e+=tone(r,hz*(1+k*.004),a,b)**2;return Math.sqrt(e);};
const db=x=>20*Math.log10(Math.max(1e-12,x)),rms=(x,a=0,b=x.length)=>{let e=0;for(let i=Math.floor(a);i<b;i++)e+=x[i]*x[i];return Math.sqrt(e/(b-a));},loudest=(r,list,a,b)=>list.map(hz=>near(r,hz,a,b)).reduce((m,v,i,all)=>v>all[m]?i:m,0);

test('Clankbox 2.0 · Grain Cloud takes its grains from the place that was chosen, and the key only changes the pitch',()=>{
 for(const [i,spot] of [.1,.37,.62,.87].entries())for(const key of [57,69,45]){const shift=2**((key-57)/12),r=play({key,set:{spot,travel:0,scatter:0,size:.1}});assert.equal(loudest(r,STEPS.map(hz=>hz*shift)),i,'place '+spot+', key '+key);}
 // The same for a sound of another rate, a knob and a bent key.
 const other=play({data:[sound(24000)],from:24000,set:{spot:.37,travel:0,scatter:0}});assert.equal(loudest(other,STEPS),1,'a sound at 24 kHz');
 assert.equal(loudest(play({set:{spot:.1,travel:0,scatter:0,tune:7}}),[220,220*2**(7/12),440]),1,'Pitch');assert.equal(loudest(play({bend:-500,set:{spot:.1,travel:0,scatter:0}}),[220,220*2**(-5/12),110]),1,'bent');
});
test('Clankbox 2.0 · Grain Cloud travels through the sound at its own speed, stands still when frozen and goes round at the end',()=>{
 const at=(r,a)=>loudest(r,STEPS,a,a+.35),go=play({set:{spot:.02,travel:1,scatter:0,size:.06},seconds:5});assert.deepEqual([.3,1.3,2.3,3.3,4.3].map(a=>at(go,a)),[0,1,2,3,0]);
 const back=play({set:{spot:.95,travel:-2,scatter:0,size:.06},seconds:2});assert.deepEqual([.02,.55,1.05].map(a=>at(back,a)),[3,2,1]);
 const still=play({set:{spot:.3,travel:2,scatter:0,size:.06,freeze:'On'},seconds:3});assert.deepEqual([.2,1.2,2.4].map(a=>at(still,a)),[1,1,1]);
 // Scatter takes them from everywhere.
 const wide=play({set:{spot:.1,travel:0,scatter:1,size:.06},seconds:3});for(const hz of STEPS)assert(db(near(wide,hz,.2,2.8))-db(near(wide,STEPS[0],.2,2.8))>-14,hz+' Hz is missing');
});
test('Clankbox 2.0 · Grain Cloud: Sparkle, Back, Width, Tone and the shape of a grain do what they say',()=>{
 const base={spot:.1,travel:0,scatter:0},high=s=>{const r=play({set:{...base,sparkle:s}});return db(near(r,440))-db(near(r,220));};assert(high(1)>25&&high(0)<-25&&Math.abs(high(.5))<12,'Sparkle '+[0,.5,1].map(high));
 // A sound that rises from grain to grain falls when it plays backwards.
 const saw=sound(48000,t=>.5*((t*50)%1-.5)),slope=back=>{const {out:[x]}=play({data:[saw],set:{...base,back,size:.3,density:4,edge:'Hard'}});let up=0,down=0;for(let i=1;i<x.length;i++){const d=x[i]-x[i-1];if(d>0)up++;else if(d<0)down++;}return up/(up+down);};assert(slope(0)>.8&&slope(1)<.2,'Back '+slope(0)+' '+slope(1));
 const wide=width=>{const {out:[l,r]}=play({set:{...base,width}});let d=0,s=0;for(let i=0;i<l.length;i++){d+=(l[i]-r[i])**2;s+=(l[i]+r[i])**2;}return d/s;};assert(wide(0)<1e-9&&wide(1)>.05,'Width '+wide(0)+' '+wide(1));
 const dull=tone_=>db(rms(play({set:{spot:.9,travel:0,scatter:0,tone:tone_}}).out[0],9600));assert(dull(200)<dull(18000)-15,'Tone '+dull(200)+' '+dull(18000));
 const sharp=edge=>{const {out:[x]}=play({set:{...base,edge,density:6,size:.05}});let most=0;for(let i=1;i<x.length;i++)most=Math.max(most,Math.abs(x[i]-x[i-1]));return most;};assert(sharp('Plucked')>0&&sharp('Hard')>=sharp('Soft')*.9,'shapes');
});
test('Clankbox 2.0 · Grain Cloud never cracks, never gets out of hand and stays as loud, with one grain or with two hundred',()=>{
 const at=set=>db(rms(play({set:{spot:.3,scatter:.1,...set},seconds:2}).out[0],24000)),all=[[20,.12],[60,.12],[200,.3],[200,.02],[40,.6]].map(([density,size])=>at({density,size}));assert(Math.max(...all)-Math.min(...all)<7,'loudness '+all.map(v=>v.toFixed(1)));
 // Each part of the travel, also when all grains agree.
 for(const travel of [0,1,.5])assert(Math.abs(at({travel,scatter:0})-all[1])<7,'travel '+travel+': '+at({travel,scatter:0}));
 const ends=Object.fromEntries(Object.entries(def.params).filter(([,p])=>!p.options).map(([k,p])=>[k,[p.min,p.max]]));
 for(let mask=0;mask<64;mask++)for(const edge of def.params.edge.options){
  const set={edge};Object.keys(ends).forEach((k,i)=>{set[k]=ends[k][(mask>>(i%6))&1];});const {out}=play({key:mask&1?127:0,set,seconds:.25});for(const x of out)for(const v of x)assert(Number.isFinite(v)&&Math.abs(v)<4,JSON.stringify(set)+' gives '+v);
 }
 // A sound that is silent, and one of a few samples.
 for(const d of [new Float32Array(4800),new Float32Array(1).fill(.5),new Float32Array(9).fill(.5)])for(const x of play({data:[d],seconds:.2}).out)assert(x.every(v=>Number.isFinite(v)&&Math.abs(v)<4),'a sound of '+d.length+' samples');
 const quiet=play({data:[sound().map(v=>v*.01)]}),loud=play();assert(Math.abs(db(rms(quiet.out[0]))-db(rms(loud.out[0])))<.1,'a quiet recording is '+(db(rms(quiet.out[0]))-db(rms(loud.out[0])))+' dB apart');
});
test('Clankbox 2.0 · Grain Cloud is the same each time, begins on the sample of its key, and tells the picture only when asked',()=>{
 const a=play(),b=play(),c=play({seed:8});assert.deepEqual(a.out[0],b.out[0]);assert(a.out[0].some((v,i)=>v!==c.out[0][i]),'another note is the same cloud');assert(!a.told.length);
 for(const at of [0,1,127,128,1000]){const r=play({gate:i=>i>=at?1:0,set:{edge:'Hard',size:.008,spot:.1}}),first=r.out[0].findIndex(v=>v);assert(first>=at&&first<at+4,'begins at '+first+' instead of '+at);const x=play({set:{edge:'Hard',size:.008,spot:.1}}).out[0];for(let i=0;i<5000;i++)assert(Math.abs(r.out[0][at+i]-x[i])<.02,'differs at '+i);}
 const seen=play({watch:true,seconds:2}).told;assert(seen.length>80&&seen.every(x=>x.head>=0&&x.head<=1&&x.grains.length%5===0),'told '+seen.length);const many=seen.reduce((n,x)=>n+x.grains.length/5,0);assert(Math.abs(many-2*def.params.density.default)<12,'grains '+many);
});
test('Clankbox 2.0 · every preset of Grain Cloud has a sound of its own among the built-in ones',()=>{
 for(const {name,values} of def.presets){const s=starter.get('factory:1:'+soundOf[name]);assert(s,name);assert.equal(values.root,s.rootNote??60,name);}
});
