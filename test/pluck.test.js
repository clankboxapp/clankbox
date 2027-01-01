// Plucked Strings: the finger, the string and the hand in Node, with the real processor.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {plugins} from '../src/core/registry.js';
import {workletCode} from '../src/engine/worklet-source.js';
import {goesDown,pluck,strumWaits} from '../src/plugins/pluck/string.js';

const def=plugins.get('pluck'),start=Object.fromEntries(Object.entries(def.params).map(([k,p])=>[k,p.default])),hzOf=key=>440*2**((key-69)/12);
const code=workletCode(readFileSync('src/engine/processors.worklet.js','utf8'),[['pluck',readFileSync('src/plugins/pluck/audio.worklet.js','utf8')]]).replace(/\bcurrent(Frame|Time)\b/g,'globalThis.current$1');
function play({key=57,set={},len=1,seconds=1.5,rate=48000,wait=0,velocity=.8,from=0}={}){
 const p={...start,...set},hz=hzOf(key),classes=new Map(),clock={sampleRate:rate,currentTime:0,currentFrame:0};
 new Function('globalThis','AudioWorkletProcessor','registerProcessor',code)(clock,class{constructor(){this.port={postMessage(){}};}},(n,c)=>classes.set(n,c));
 const excite=pluck({hz,rate,place:p.place,hard:p.hard,velocity,body:p.body,size:p.size,key}),node=new (classes.get('clankerstudio-pluck'))({processorOptions:{start:0,excite,metal:p.metal,stops:p.after==='Stop'}});
 const n=Math.floor(seconds*rate/128)*128,out=new Float32Array(n),par={frequency:[hz],detune:[0],ring:[p.ring],bright:[p.bright],wait:[wait]};let ended=null;
 for(let f=0;f<n;f+=128){const gate=Float32Array.from({length:128},(_,i)=>f+i>=from&&f+i<from+len*rate?1:0),b=new Float32Array(128),on=node.process([[gate]],[[b]],par);out.set(b,f);if(!on){ended=f/rate;break;}}
 return {out,hz,rate,ended};
}
const tone=({out,rate},hz,a,b)=>{let re=0,im=0,all=0;a=Math.floor(a*rate);b=Math.floor(b*rate);for(let i=a;i<b;i++){const w=.5-.5*Math.cos(2*Math.PI*(i-a)/(b-a)),t=2*Math.PI*hz*i/rate;re+=out[i]*w*Math.cos(t);im+=out[i]*w*Math.sin(t);all+=w;}return 2*Math.hypot(re,im)/all;};
const db=x=>20*Math.log10(Math.max(1e-12,x)),rms=({out,rate},a,b)=>{let e=0;a=Math.floor(a*rate);b=Math.floor(b*rate);for(let i=a;i<b;i++)e+=out[i]*out[i];return Math.sqrt(e/(b-a));},peak=(x,a=0)=>{let m=0;for(let i=a;i<x.length;i++)m=Math.max(m,Math.abs(x[i]));return m;};

test('Clankbox 2.0 · Plucked Strings: every string is in tune, at every rate, also a stiff one',()=>{
 for(const [rate,keys] of [[48000,[28,40,52,64,76,88,100]],[44100,[33,69,93]],[96000,[45,81]]])for(const metal of [0,1])for(const key of keys){
  const r=play({key,rate,seconds:1,set:{ring:6,metal,after:'Ring on'}}),at=c=>tone(r,r.hz*2**(c/1200),.1,.9),here=at(0);
  assert(here>at(-4)&&here>at(4),`key ${key}, ${rate} Hz, metal ${metal}: ${[-8,-4,0,4,8].map(c=>db(at(c)).toFixed(2))}`);
 }
});
test('Clankbox 2.0 · Plucked Strings: each knob does what it says',()=>{
 const fall=set=>{const r=play({set:{...set,after:'Ring on'}});return db(tone(r,r.hz,.9,1.3))-db(tone(r,r.hz,.1,.5));},high=set=>{const r=play({set:{...set,after:'Ring on'}});let e=0;for(let h=6;h<16;h++)e+=tone(r,r.hz*h,.15,.6)**2;return db(Math.sqrt(e))-db(tone(r,r.hz,.15,.6));};
 // 0.8 s apart: a string that rings for one second at A4 loses 48 dB, with the little that a higher one rings shorter.
 const one=fall({ring:1}),four=fall({ring:4});assert(Math.abs(one+48)<6&&Math.abs(four+12)<3,`Ring ${one} ${four}`);
 assert(high({bright:1})>high({bright:0})+15,`Bright ${high({bright:0})} ${high({bright:1})}`);assert(high({hard:1,bright:1})>high({hard:0,bright:1})+12,`Force ${high({hard:0,bright:1})} ${high({hard:1,bright:1})}`);
 // In the middle every second tone has a rest, at a third every third one.
 for(const [place,rest,other] of [[.5,2,3],[1/3,3,2],[.25,4,3]]){const r=play({set:{place,body:0,after:'Ring on'}});assert(db(tone(r,r.hz*other,.1,.6))>db(tone(r,r.hz*rest,.1,.6))+20,`Place ${place}`);}
 // A stiff string has its higher tones too high.
 const m=play({key:69,set:{metal:1,hard:1,bright:1,after:'Ring on'}});let best=0,where=0;for(let c=-100;c<700;c+=5){const v=tone(m,m.hz*3*2**(c/1200),.02,.4);if(v>best){best=v;where=c;}}assert(where>40,'Metal: the third tone at '+where);
 // The box answers where it is, a big one lower than a small one.
 const low=size=>{const x=pluck({hz:440,rate:48000,place:.2,hard:.5,body:1,size});return tone({out:x,rate:48000},98*2**((.5-size)*2.4),0,.13);},plain=pluck({hz:440,rate:48000,place:.2,hard:.5,body:0,size:.5});for(const size of [.2,.5,.9])assert(db(low(size))>db(tone({out:plain,rate:48000},98*2**((.5-size)*2.4),0,.13))+10,'Body at size '+size);
});
test('Clankbox 2.0 · Plucked Strings: a hand stops the string, or it rings on, and each note ends by itself',()=>{
 const stop=play({len:.4,seconds:1}),on=play({len:.4,seconds:1,set:{after:'Ring on'}});assert(db(rms(stop,.56,.6))<db(rms(stop,.3,.4))-45,'it goes on: '+db(rms(stop,.56,.6)));assert(rms(on,.5,.6)>rms(on,.3,.4)*.5,'it stops');
 assert(stop.ended&&stop.ended<.9,'the note never ends, '+stop.ended);assert(play({set:{ring:.3,after:'Ring on'},seconds:3}).ended,'it rings for ever');
 // It begins on the sample where the key opens, and later by what the strum says. Then the hand comes later as well.
 const first=x=>x.findIndex(v=>v!==0);assert(first(play({from:1000}).out)-1000<3);const late=play({wait:.1,len:.05,seconds:.6});assert(Math.abs(first(late.out)-4800)<3&&rms(late,.105,.145)>.02&&db(rms(late,.32,.4))<-70,'a short key in a slow strum '+first(late.out));
});
test('Clankbox 2.0 · Plucked Strings: no setting runs away or stands still beside the middle, and keys are about equally loud',t=>{
 for(const place of [.02,.5])for(const hard of [0,1])for(const ring of [.08,14])for(const bright of [0,1])for(const metal of [0,1])for(const body of [0,1])for(const [size,key] of [[0,24],[1,108]]){
  const {out}=play({key,seconds:.6,velocity:1,set:{place,hard,ring,bright,metal,body,size,after:'Ring on'}}),name=JSON.stringify([place,hard,ring,bright,metal,body,size,key]);let mean=0;for(const v of out)mean+=v/out.length;
  assert(out.every(Number.isFinite)&&peak(out)<1.6&&Math.abs(mean)<.02,name+' peak '+peak(out)+' mean '+mean);
 }
 const said=[];for(const {name,values} of def.presets){const loud=[40,52,64,76].map(key=>db(rms(play({key,seconds:.4,set:values}),0,.25)));said.push(name+' '+loud.map(v=>v.toFixed(0)).join(' '));assert(Math.max(...loud)-Math.min(...loud)<8&&Math.min(...loud)>-27&&Math.max(...loud)<-11,name+' '+loud);}
 t.diagnostic(said.join(' · '));
});
test('Clankbox 2.0 · Plucked Strings: the hand goes across a chord from one side to the other, and in turns with the beat',()=>{
 const keys=[64,40,55,47],down=strumWaits(keys,.02,true),up=strumWaits(keys,.02,false),order=w=>keys.map((k,i)=>[w[i],k]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
 assert.deepEqual(order(down),[40,47,55,64]);assert.deepEqual(order(up),[64,55,47,40]);assert.equal(Math.min(...down),0);assert(Math.max(...down)>.05&&Math.max(...down)<.06);assert(Math.max(...strumWaits(Array.from({length:16},(_,i)=>40+i),.12,true))<=.96);assert.deepEqual(strumWaits([60],.05,true),[0]);
 assert.deepEqual([0,2,4,6,8].map(s=>goesDown('In turns',s)),[true,false,true,false,true]);assert(goesDown('Down',2)&&!goesDown('Up',0)&&goesDown('In turns',null));
});
