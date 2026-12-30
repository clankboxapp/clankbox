// Acid Bass: the real processors of its notes in Node, handing one line on to each other, and the lines it rolls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {plugins} from '../src/core/registry.js';
import {Project,createProject,makeChannel,makePattern} from '../src/core/project.js';
import {guessScale,scales} from '../src/core/scale.js';
import {workletCode} from '../src/engine/worklet-source.js';
import {HIGHEST,LONG,LOWEST,inScale,nextKey,readLine,rollFor,rollLine} from '../src/plugins/acid/line.js';

const def=plugins.get('acid'),start=Object.fromEntries(Object.entries(def.params).map(([k,p])=>[k,p.default])),TOUCH=.0015;
// The clock of the audio thread moves, so here it is asked for every time.
const code=workletCode(readFileSync('src/engine/processors.worklet.js','utf8'),[['acid',readFileSync('src/plugins/acid/audio.worklet.js','utf8')]]).replace(/\bcurrent(Frame|Time)\b/g,'globalThis.current$1');
// notes: {at, len, key, loud} in seconds, in order. Each has a processor of its own, as in the engine.
function play(notes,values={},seconds=2,rate=48000){
 const clock={sampleRate:rate,currentTime:0,currentFrame:0},classes=new Map(),v={...start,...values},n=Math.ceil(seconds*rate/128)*128,out=new Float32Array(n);
 new Function('globalThis','AudioWorkletProcessor','registerProcessor',code)(clock,class{constructor(){this.port={postMessage(){}};}},(name,c)=>classes.set(name,c));const Note=classes.get('clankerstudio-acid');
 const all=notes.map(x=>({...x,from:Math.round(x.at*rate),to:Math.round((x.at+x.len)*rate)})),live=all.map((x,i)=>({x,next:all[i+1],node:new Note({processorOptions:{start:x.at,slot:1,loud:!!x.loud,slid:i>0&&all[i-1].to>x.from+TOUCH*rate,square:v.shape==='Square',accent:v.accent,level:1}}),on:true}));
 const gate=(x,f)=>Float32Array.from({length:128},(_,i)=>f+i>=x.from&&f+i<x.to?1:0);
 for(let f=0;f<n;f+=128){
  clock.currentFrame=f;clock.currentTime=f/rate;
  for(const o of live){
   if(!o.on||f+128<=o.x.from)continue;const b=new Float32Array(128),p={frequency:Float32Array.of(440*2**((o.x.key-69)/12)),detune:Float32Array.of(0)};for(const k of def.automated)p[k]=Float32Array.of(v[k]);
   o.on=o.node.process([[gate(o.x,f)],o.next&&o.next.from<o.x.to+.09*rate?[gate(o.next,f)]:[]],[[b],[new Float32Array(128)]],p);for(let i=0;i<128;i++)out[f+i]+=b[i];
  }
 }
 return out;
}
const db=x=>20*Math.log10(Math.max(1e-12,x)),peak=(x,a=0,b=x.length)=>{let m=0;for(let i=Math.floor(a);i<b;i++)m=Math.max(m,Math.abs(x[i]));return m;},rms=(x,a,b)=>{let e=0;a=Math.floor(a);b=Math.floor(b);for(let i=a;i<b;i++)e+=x[i]*x[i];return Math.sqrt(e/(b-a));};
const tone=(x,hz,a,b,rate=48000)=>{let re=0,im=0,all=0;a=Math.floor(a);b=Math.floor(b);for(let i=a;i<b;i++){const w=.5-.5*Math.cos(2*Math.PI*(i-a)/(b-a)),t=2*Math.PI*hz*i/rate;re+=x[i]*w*Math.cos(t);im+=x[i]*w*Math.sin(t);all+=w;}return 2*Math.hypot(re,im)/all;},hz=k=>440*2**((k-69)/12);
// How sharply the sound turns: a click stands far above what the tone does by itself.
const turn=(x,a,b)=>{let m=0;for(let i=Math.floor(a)+2;i<b;i++)m=Math.max(m,Math.abs(x[i]-2*x[i-1]+x[i-2]));return m;};
const drawn=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};

test('Clankbox 1.8 · Acid Bass: a note has its pitch at every rate, both waves, and is over soon after its key',()=>{
 for(const rate of [44100,48000,96000])for(const shape of ['Saw','Square']){
  const x=play([{at:.1,len:.6,key:45}],{shape},1.2,rate),at=k=>db(tone(x,hz(k),.2*rate,.65*rate,rate));
  assert(at(45)>-22&&at(45)>at(44)+25&&at(45)>at(46)+25,`${rate} ${shape}: ${at(44)} ${at(45)} ${at(46)}`);assert.equal(peak(x,0,.1*rate-1),0);assert.equal(peak(x,.8*rate),0,'it goes on after its end');
 }
});
test('Clankbox 1.8 · Acid Bass: a note that reaches into the next slides there without a new start, others start anew, and nothing clicks',()=>{
 const notes=len=>[{at:.05,len,key:33},{at:.55,len:.6,key:45}],slid=play(notes(.6),{slide:.2,fall:.12},1.2),apart=play(notes(.5),{slide:.2,fall:.12},1.2),r=48000;
 const middle=k=>db(tone(slid,hz(k),.56*r,.62*r));assert(middle(38)>middle(33)-6||middle(40)>middle(33)-6,'the pitch jumps');assert(db(tone(slid,hz(45),.9*r,1.1*r))>-30,'it does not arrive');
 // Anew the filter opens again. In a slide it stays where it was.
 const bright=x=>db(turn(x,.555*r,.65*r));assert(bright(apart)>bright(slid)+6,`a new start ${bright(apart)}, a slide ${bright(slid)}`);
 for(const [name,x] of [['slide',slid],['new start',apart]]){const there=turn(x,.5499*r,.5512*r),own=turn(x,.06*r,.2*r);assert(there<own*1.3,`${name} clicks: ${there}, the tone itself ${own}`);assert(peak(x,.55*r,.56*r)>.05,name+' leaves a hole');}
 // Slide at 0 is there at once, and a line of many notes ends in silence.
 const fast=play(notes(.6),{slide:0},1.2);assert(db(tone(fast,hz(45),.56*r,.75*r))>db(tone(fast,hz(43),.56*r,.75*r))+10,'Slide at 0');
 const many=play(Array.from({length:16},(_,i)=>({at:i*.06,len:i%3?.036:.07,key:33+i%5*3,loud:i%4===0})),{scream:.9},1.4);assert(many.every(Number.isFinite)&&peak(many,1.2*r)===0&&peak(many)>.3,'a fast line');
});
test('Clankbox 1.8 · Acid Bass: an accent is louder and brighter, a little on what follows, and Accent at 0 leaves only the strength',()=>{
 const r=48000,line=(loud,values)=>play([{at:.05,len:.12,key:33,loud},{at:.25,len:.12,key:33}],values,.5),a=line(true),b=line(false),none=line(true,{accent:0}),part=[.06*r,.12*r];
 assert(db(rms(a,...part)/rms(b,...part))>1.5&&db(turn(a,...part)/turn(b,...part))>5,`${db(rms(a,...part)/rms(b,...part))} dB louder, ${db(turn(a,...part)/turn(b,...part))} dB brighter`);
 assert(rms(none,...part)<rms(a,...part)&&db(turn(none,...part)/turn(b,...part))<3,'Accent at 0');assert(turn(a,.26*r,.33*r)>turn(b,.26*r,.33*r)*1.01,'nothing stays for the next note');
});
test('Clankbox 1.8 · Acid Bass: Scream whistles where the filter stands, and no setting runs away, folds back or hurts',()=>{
 const r=48000,near=(x,f)=>{let m=0;for(let k=1;k<200;k++){const h=55*k;if(h>f*.85&&h<f*1.18)m=Math.max(m,tone(x,h,.5*r,1.4*r));}return db(m);};
 for(const cutoff of [300,900,2500]){const v={cutoff,sweep:0,drive:0},x=[0,.5,.9].map(scream=>near(play([{at:0,len:1.5,key:33}],{...v,scream},1.5),cutoff));assert(x[1]>x[0]+8&&x[2]>x[1]+1.5,`${cutoff} Hz: ${x.map(y=>y.toFixed(1))}`);}
 for(const shape of ['Saw','Square'])for(const cutoff of [50,6000])for(const scream of [0,1])for(const drive of [0,1])for(const fall of [.03,2.5])for(const key of [24,64]){
  const x=play([{at:0,len:.2,key,loud:true},{at:.18,len:.2,key:key+5}],{shape,cutoff,scream,drive,fall,sweep:1,accent:1},.6);assert(x.every(Number.isFinite)&&peak(x)<1.4&&peak(x,.5*r)<1e-4,`${shape} ${cutoff} ${scream} ${drive} ${fall} ${key}: ${peak(x)}`);
 }
 // At A5, what is no harmonic stays far below.
 const high=play([{at:0,len:1.5,key:69}],{cutoff:6000,scream:.3,sweep:0,drive:0},1.5);for(const f of [2*440-300,1010,3160,7000])assert(db(tone(high,f,.4*r,1.4*r)/tone(high,440,.4*r,1.4*r))<-50,'it folds back at '+f);
});
test('Clankbox 1.8 · Acid Bass: every line that New pattern rolls is in key, begins on the root and has slides and accents, and its key can be told again',t=>{
 let same=0,all=0;const seen=new Set();
 for(const mode of ['Minor','Major'])for(let root=0;root<12;root++)for(const [length,bar] of [[16,16],[32,16],[64,16],[24,12],[8,8]])for(let seed=1;seed<=6;seed++){
  const song={root,mode},notes=rollLine(song,length,bar,drawn(seed*977+root*31+length)),line=readLine(notes,0,length),name=`${mode} ${root} ${length} seed ${seed}`;
  assert.equal(line.filter(Boolean).length,notes.length,name+': two notes in a step');assert(line[0]&&(line[0].key-root)%12===0,name+': not on the root');
  for(const n of notes)assert(inScale(n.key,song)&&n.key>=LOWEST&&n.key<=HIGHEST&&n.start+n.length<=length,`${name}: ${JSON.stringify(n)}`);
  for(let at=0;at+bar<=length;at+=bar){const mine=line.slice(at,at+bar);assert(mine.some(s=>s?.accent),name+': no accent');if(mine.some((s,i)=>s&&line[at+i+1]))assert(mine.some(s=>s?.slide),name+': no slide');}
  for(const [i,s] of line.entries())if(s?.slide)assert(line[i+1],name+': a slide into nothing');assert(notes.length>=length*.4&&line.slice(0,Math.ceil(bar/2)).filter(Boolean).length>=Math.ceil(Math.ceil(bar/2)*.6),name+': too empty');seen.add(notes.map(n=>n.start+':'+n.key).join());
  Object.assign(Project,createProject(true));const c=makeChannel('acid'),q=makePattern('Line',[c],length);q.notes[c.id]=notes;Project.channels=[c];Project.patterns=[q];const told=guessScale(Project);all++;if(told.root===root&&told.mode===mode)same++;
 }
 t.diagnostic(`${same} of ${all} tell their key again, ${seen.size} different lines`);assert(seen.size>all*.97&&same>all*.85,`${same} of ${all}`);
 // Rolled one after the other in a song, they never leave its key, also not when nothing else tells it.
 for(const other of [false,true]){
  Object.assign(Project,createProject(true));const c=makeChannel('acid'),d=makeChannel('fmDuo'),q=makePattern('Line',[c,d],16),random=drawn(4711);Project.channels=[c,d];Project.patterns=[q];if(other)q.notes[d.id]=[60,63,67].map((key,i)=>({id:i+1,key,start:0,length:16,velocity:.8,pan:0}));const first=guessScale(Project);
  for(let i=0;i<150;i++){q.notes[c.id]=rollFor(Project,q,c,16,random);assert.deepEqual(guessScale(Project),first,'line '+i);}
 }
 // With notes in a longer pattern only the steps on the screen change, and what is around them stays the very same.
 for(const part of [{from:0,count:16},{from:16,count:16},{from:32,count:8}]){
  Object.assign(Project,createProject(true));const c=makeChannel('acid'),q=makePattern('Line',[c],40),random=drawn(99+part.from),there=n=>n.start>=part.from&&n.start<part.from+part.count;Project.channels=[c];Project.patterns=[q];q.notes[c.id]=rollFor(Project,q,c,16,random);
  let other=0;for(let i=0;i<20;i++){
   const before=q.notes[c.id],kept=before.filter(n=>!there(n)),after=q.notes[c.id]=rollFor(Project,q,c,16,random,part);assert.equal(after.filter(n=>!there(n)).length,kept.length);for(const n of kept)assert(after.includes(n),'a note that is not shown is gone');
   const mine=readLine(after,part.from,part.count);assert(mine.filter(Boolean).length>=3&&!mine.at(-1)?.slide,'the part '+JSON.stringify(mine));if(JSON.stringify(after.filter(there).map(n=>[n.start,n.key]))!==JSON.stringify(before.filter(there).map(n=>[n.start,n.key])))other++;
  }
  assert(other>=18,'the same line again, '+other);
 }
 assert(nextKey(33,1,{root:9,mode:'Minor'})===35&&nextKey(33,-1,{root:9,mode:'Minor'})===31&&nextKey(HIGHEST,1,{root:9,mode:'Minor'})===HIGHEST&&scales.Minor.length===7);
 // What the Piano Roll says is what the steps show.
 const line=readLine([{start:0,length:LONG,velocity:.8,key:33},{start:1,length:1,velocity:.95,key:45},{start:2.5,length:.5,velocity:.94,key:40}]);assert(line[0].slide&&!line[0].accent&&!line[1].slide&&line[1].accent&&!line[2].slide&&!line[2].accent&&!line[3]);
});
