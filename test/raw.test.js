import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {plugins,resolvePlugin} from '../src/core/registry.js';
import {makeChannel} from '../src/core/project.js';
import {tripleMix,upgradeTriple} from '../src/core/oscillators.js';
import {rawRow,renderRaw} from './raw.mjs';

const near=(a,b,limit,label)=>assert.ok(Math.abs(a-b)<=limit,label+' '+a+' '+b);
test('raw waveforms match their mathematics, and notes fade over 2 ms',()=>{
 // Averaging partial sums removes the tail of the slowly converging series.
 const series=p=>{
  let sum=0,mean=0;const n=2e5,last=1e5;
  for(let k=1;k<=n;k++){sum+=Math.sin(2*Math.PI*((k*p)%1))/k**1.5;if(k>n-last)mean+=sum/last;}
  return -.85*mean;
 };
 const reference={Sine:p=>Math.sin(2*Math.PI*p),Triangle:p=>2/Math.PI*Math.asin(Math.sin(2*Math.PI*p)),
  Square:p=>p<.5?1:-1,Saw:p=>2*p-1,'Rounded saw':series};
 for(const [shape,f] of Object.entries(reference)){
  const hz=439.99951171875,frames=shape==='Rounded saw'?240:24000;
  const [left]=renderRaw([rawRow({shape,weight:1,pan:-1})],{hz,frames});let worst=0;
  for(let i=96;i<frames;i++)worst=Math.max(worst,Math.abs(left[i]-f((i*hz/48000)%1)));
  console.log('raw',shape,'largest error',worst);assert.ok(worst<1e-6,shape+' '+worst);
 }
 // A square at 1 Hz holds one level, so only the fades move it.
 const [square]=renderRaw([rawRow({shape:'Square',weight:1,pan:-1})],{hz:1,frames:1024,off:500});
 let step=0;for(let i=1;i<1024;i++)step=Math.max(step,Math.abs(square[i]-square[i-1]));
 const rise=square.indexOf(1)+1,fall=square.indexOf(0,500)-500+1;
 console.log('raw fade frames in and out',rise,fall,'largest step',step);
 assert.deepEqual([rise,fall],[96,96]);assert.ok(step<=1/96+1e-7);
 const [noise]=renderRaw([rawRow({shape:'Noise',weight:1,pan:-1})],{frames:48000});
 let mean=0,power=0,lag=0;for(let i=96;i<48000;i++){mean+=noise[i];power+=noise[i]**2;lag+=noise[i]*noise[i-1];}
 near(mean/47904,0,.01,'noise mean');near(power/47904,1/3,.01,'noise power');near(lag/power,0,.02,'white');
});
test('raw stereo detune, phase offset, invert, pan and AM follow their definitions',()=>{
 const wave=(changes,options)=>renderRaw([rawRow({shape:'Saw',weight:1,...changes})],options),saw=p=>2*(p-Math.floor(p))-1;
 const half=Math.SQRT1_2,i=4000,p=i*440/48000;
 let [l,r]=wave({offset:90});near(l[i],half*saw(p),1e-6,'left');near(r[i],half*saw(p+.25),1e-6,'right phase');
 [l,r]=wave({cents:20});near(l[i],half*saw(p*2**(-20/1200)),1e-6,'left detune');near(r[i],half*saw(p*2**(20/1200)),1e-6,'right detune');
 const plain=wave({}),flipped=wave({invert:true});assert.ok(plain[0].every((x,n)=>x===-flipped[0][n]||x===0));
 [l,r]=wave({pan:1});assert.ok(Math.abs(l[i])<1e-12&&Math.abs(r[i])>1e-3);
 const sine=t=>Math.sin(2*Math.PI*t),row=(shape,weight,tune=0)=>rawRow({shape,weight,tune,pan:0});
 [l]=renderRaw([row('Saw',.6),row('Saw',.4),row('Sine',.8,12)],{am:true});
 near(l[i],half*saw(p)*(1-.4+.5*.8*half*sine(2*p)),1e-6,'AM');
 [l]=renderRaw([row('Sine',1)],{cents:1200});near(l[i],half*sine(2*p),1e-6,'detune input');
});
test('raw golden hashes and the constant the browsers compare',()=>{
 const text=readFileSync('src/checks/raw.js','utf8'),expected=text.match(/RAW_HASH='(\w+)'/)[1];
 const rows=[rawRow({cents:9,offset:90,pan:-.3}),rawRow({shape:'Rounded saw',tune:7.03,start:.27,invert:true}),rawRow({shape:'Noise',pan:.5})];
 const [l,r]=renderRaw(rows,{hz:1234.5,frames:12800,on:64,off:9600});
 assert.equal(createHash('sha256').update(l).update(r).digest('hex'),expected);
});
test('mix law sums to the whole, and older songs keep every gain',()=>{
 const c=makeChannel('tripleOsc');
 for(const [o2Level,o3Level] of [[0,0],[.5,1/3],[.2,.9],[1,1]]){
  const [a,b,d]=tripleMix({...c,o2Level,o3Level});near(a+b+d,1,1e-12,'sum');
 }
 const equal=tripleMix({...c,o2Level:.5,o3Level:1/3});for(const x of equal)near(x,1/3,1e-12,'equal');
 let worst=0,seed=5;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.round(seed/4294967296*100)/100;};
 for(let n=0;n<4000;n++){
  const am=n%2?'On':'Off',old={am,o1Level:n%7?next():0,o2Level:n%5?next():0,o3Level:n%3?next():0};
  const gains=tripleMix(upgradeTriple(old,3));
  [old.o1Level,old.o2Level,old.o3Level].forEach((g,i)=>worst=Math.max(worst,Math.abs(g-gains[i])));
 }
 console.log('largest gain change after conversion',worst);assert.ok(worst<1e-14);
 for(const from of [1,2,3]){
  const channel={...makeChannel('tripleOsc'),pluginVersion:from,o1Level:.8,o2Level:.4,o3Level:.2};
  delete channel.hq;delete channel.trim;delete channel.spectrum;
  assert.equal(resolvePlugin(channel,'instrument'),plugins.get('tripleOsc'));
  assert.deepEqual([channel.hq,channel.spectrum,'o1Level' in channel,channel.cutAmount,channel.slide],['On',from===1?1:0,false,0,0]);
 }
});
