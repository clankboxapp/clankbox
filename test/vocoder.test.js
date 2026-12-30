// The real processor of the Vocoder, without a browser, with the made-up talker of the pitch tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {plugins} from '../src/core/registry.js';
import {workletCode} from '../src/engine/worklet-source.js';
import {talk} from './talker.js';

const rate=48000,BLOCK=128,def=plugins.get('vocoder'),start=Object.fromEntries(Object.entries(def.params).map(([k,p])=>[k,p.default])),preset=name=>def.presets.find(p=>p.name===name).values;let told=null;
const code=workletCode(readFileSync('src/engine/processors.worklet.js','utf8'),[['vocoder',readFileSync('src/plugins/vocoder/audio.worklet.js','utf8')]]);
// Half a second for each chord at 120 beats a minute: A minor and F major, or what is given. `step` is one step in frames.
const step=rate/8,CHORDS=[{at:0,keys:[9,0,4]},{at:4,keys:[5,9,0]}];
function run(voice,values={},{key=null,place={},main=0,keyDelay=0}={}){
 // Classes of its own for each run, because all processors share one list of places.
 const classes=new Map();new Function('globalThis','AudioWorkletProcessor','registerProcessor',code)({sampleRate:rate,currentTime:0,currentFrame:0},class{constructor(){this.port={postMessage:m=>{told=m;}};}},(n,c)=>classes.set(n,c));
 if(place)new (classes.get('clankerstudio-place'))({processorOptions:{from:0,anchor:0,until:Infinity,step,length:0,origin:0,bar:16,chords:CHORDS,...place}});
 const node=new (classes.get('clankerstudio-vocoder'))({processorOptions:{}}),v={...start,mainDelay:main,keyDelay,...values},n=voice.length-voice.length%BLOCK,out=[0,1].map(()=>[new Float32Array(n),new Float32Array(n)]);
 const p=Object.fromEntries(Object.entries(v).map(([k,x])=>[k,Float32Array.of(typeof x==='string'?def.params[k].options.indexOf(x):x)]));
 for(let f=0;f<n;f+=BLOCK){const part=x=>x.subarray(f,f+BLOCK);node.process([[part(voice),part(voice)],key?[part(key),part(key)]:[]],out.map(o=>o.map(part)),p);}
 node.port.onmessage({data:'read'});node.process([[new Float32Array(BLOCK),new Float32Array(BLOCK)],[]],[0,1].map(()=>[new Float32Array(BLOCK),new Float32Array(BLOCK)]),p);
 return {left:out[0][0],right:out[0][1],dry:out[1][0],said:told};
}
let seed=9;const noise=(n,a=.3)=>Float32Array.from({length:n},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a*(seed/2147483648-1);}),db=x=>20*Math.log10(Math.max(1e-12,x));
const rms=(x,a=0,b=x.length)=>{let e=0;for(let i=a;i<b;i++)e+=x[i]*x[i];return Math.sqrt(e/(b-a));},peak=x=>x.reduce((m,v)=>Math.max(m,Math.abs(v)),0);
// How strong one tone is between two frames.
const tone=(x,hz,a,b)=>{let re=0,im=0,all=0;for(let i=a;i<b;i++){const w=.5-.5*Math.cos(2*Math.PI*(i-a)/(b-a)),t=2*Math.PI*hz*i/rate;re+=x[i]*w*Math.cos(t);im+=x[i]*w*Math.sin(t);all+=w;}return 2*Math.hypot(re,im)/all;},hz=note=>440*2**((note-69)/12);
// How alike the bands of two voices move, each over 0.4 s, from 150 Hz to 6 kHz: 1 is the same speech.
function bands(x){
 const list=[];for(let k=0;k<17;k++){
  const w=2*Math.PI*150*2**(k/3)/rate,a=Math.sin(w)/5.504,a0=1+a,b0=a/a0,a1=-2*Math.cos(w)/a0,a2=(1-a)/a0,e=new Float64Array(Math.floor(x.length/480));let z0=0,z1=0,z2=0,z3=0,s=0;
  for(let i=0;i<e.length*480;i++){const v=x[i],y=b0*v+z0;z0=z1-a1*y;z1=-b0*v-a2*y;const u=b0*y+z2;z2=z3-a1*u;z3=-b0*y-a2*u;s+=u*u;if(i%480===479){e[(i/480)|0]=Math.sqrt(s/480);s=0;}}list.push(e);
 }return list;
}
function alike(voice,got){
 let best=0;for(let d=0;d<=1440;d+=240){
  const A=bands(voice.subarray(0,voice.length-1440)),B=bands(got.subarray(d,got.length-1440+d)),n=A[0].length,N=40,loud=Array.from({length:n},(_,i)=>A.reduce((s,a)=>s+a[i]**2,0)),top=Math.max(...loud),keep=loud.map((v,i)=>v>top*1e-4?i:-1).filter(i=>i>=0);let sum=0,count=0;
  for(let m=0;m+N<=keep.length;m+=10)for(let k=0;k<17;k++){const at=keep.slice(m,m+N),x=at.map(i=>A[k][i]),y=at.map(i=>B[k][i]),mx=x.reduce((a,b)=>a+b)/N,my=y.reduce((a,b)=>a+b)/N;let c=0,p=0,q=0;for(let i=0;i<N;i++){c+=(x[i]-mx)*(y[i]-my);p+=(x[i]-mx)**2;q+=(y[i]-my)**2;}sum+=p&&q?c/Math.sqrt(p*q):0;count++;}
  best=Math.max(best,sum/count);
 }return best;
}
const spoken=(o={})=>{const x=talk({rate,...o}).sound,most=peak(x);return x.map(v=>v/most*.5);};

test('Clankbox 1.8 · Vocoder: the words stay clear with every preset, clearest with Every Word, and no preset is far louder or softer than the voice',t=>{
 const voice=spoken(),said=[],all=[];
 for(const {name,values} of def.presets){
  const {left,right}=run(voice,values),clear=alike(voice,left),loud=db(Math.hypot(rms(left),rms(right))/Math.SQRT2/rms(voice)),top=Math.max(peak(left),peak(right));said.push(`${name} ${clear.toFixed(2)}, ${loud.toFixed(1)} dB, peak ${top.toFixed(2)}`);
  assert(clear>(name==='Every Word'?.85:.7),`${name}: ${clear}`);assert(Math.abs(loud)<5&&top<1.4,`${name}: ${loud} dB, peak ${top}`);all.push({name,values,clear});
 }
 // How clear a word is depends a little on the chord under it, up to 0.02. So the clearest ones are compared on more chords.
 const songs=[[[9,0,4],[5,9,0],[0,4,7],[7,11,2]],[[8,0,3],[5,8,0],[1,5,8],[3,7,10]]],over=p=>[p.clear,...songs.map(l=>alike(voice,run(voice,p.values,{place:{chords:Array.from({length:8},(_,i)=>({at:i*16,keys:l[i%4]}))}}).left))].reduce((a,b)=>a+b)/3;
 const first=all.filter(p=>p.clear>.89).map(p=>({name:p.name,clear:over(p)})).sort((a,b)=>b.clear-a.clear);said.push('on more chords '+first.map(p=>p.name+' '+p.clear.toFixed(3)).join(', '));
 t.diagnostic(said.join(' · '));assert(first.length>1&&first[0].name==='Every Word'&&first[0].clear>first[1].clear+.005,JSON.stringify(first));
});
test('Clankbox 1.8 · Vocoder: the synth in it plays the chords of the song, from the frame on where they change, also when the song goes round',()=>{
 const voice=noise(rate*2),near=k=>k+12*Math.round((57-k)/12),play=(values,place)=>run(voice,{...preset('Every Word'),note:57,release:500,...values},{place}).left,strong=(x,k,a,b)=>db(tone(x,hz(near(k)),Math.round(a*rate),Math.round(b*rate)));
 const plain=play({notes:'Chords'});
 for(const [a,b,inside,outside] of [[.1,.5,[9,0,4],[5,2,7]],[.6,1.9,[5,9,0],[4,2,7]]])for(const i of inside)for(const o of outside)assert(strong(plain,i,a,b)>strong(plain,o,a,b)+12,`from ${a} s: ${i} ${strong(plain,i,a,b)}, ${o} ${strong(plain,o,a,b)}`);
 // One second goes round, so the first chord is back after it.
 const round=play({notes:'Chords'},{length:8});assert(strong(round,4,1.1,1.5)>strong(round,5,1.1,1.5)+12&&strong(round,5,1.6,1.9)>strong(round,4,1.6,1.9)+12,'the second time round');
 // Later in the song the same frames have other chords.
 const later=play({notes:'Chords'},{origin:4});assert(strong(later,5,.1,.5)>strong(later,4,.1,.5)+12,'a part of the song');
 const roots=play({notes:'Roots'}),low=k=>db(tone(roots,hz(k+12*Math.round((45-k)/12)),.6*rate,1.9*rate));assert(low(5)>low(0)+20&&low(5)>low(9)+20,'only the root');
 for(const [v,place] of [[{notes:'One note'},{}],[{notes:'Chords'},{chords:[]}],[{notes:'Chords'},null]]){const one=play(v,place);assert(strong(one,9,.6,1.9)>strong(one,5,.6,1.9)+20,JSON.stringify(v)+' without a chord plays Pitch');}
});
test('Clankbox 1.8 · Vocoder: a word sounds the same wherever in a block the song begins',()=>{
 // Live a song begins at any sample of a block, in an export at the first one.
 const voice=spoken().subarray(0,rate),at=lead=>{const x=new Float32Array(rate+1024);x.set(voice,lead);return run(x,preset('Every Word'),{place:{anchor:lead}}).left;},first=at(512);
 // Its parts of 16 samples lie on the grid of the song. The end of a block can cut one in two, which leaves a trace some 40 dB down.
 for(const late of [16,64,5,37,115]){const other=at(512+late);let off=0,all=0;for(let i=0;i<rate;i++){off+=(other[512+late+i]-first[512+i])**2;all+=first[512+i]**2;}const far=db(Math.sqrt(off/all));assert(late%16?far<-36:off===0,`${late} samples later it differs, ${far} dB`);}
});
test('Clankbox 1.8 · Vocoder: another insert as synth is heard only while somebody speaks, and both wait as long as they are told',()=>{
 const n=BLOCK*600,key=Float32Array.from({length:n},(_,i)=>.4*((i*220/rate)%1*2-1)),voice=noise(n);voice.fill(0,n/2);
 const {left,dry}=run(voice,{sidechain:'Insert 3',release:300},{key,main:77});assert(db(tone(left,440,rate*.2,n/2))>-50,'the synth is not there');assert(db(tone(left,hz(64),rate*.2,n/2))<-60,'the synth in here plays too');assert(peak(left.subarray(n*.75))<1e-4,'it goes on without a voice '+peak(left.subarray(n*.75)));
 for(let i=77;i<n;i++)assert.equal(dry[i],voice[i-77]);
 const shifted=new Float32Array(n);shifted.set(key.subarray(0,n-300),300);const a=run(voice,{sidechain:'Insert 3'},{key:shifted}).left,b=run(voice,{sidechain:'Insert 3'},{key,keyDelay:300}).left;let most=0;for(let i=0;i<n;i++)most=Math.max(most,Math.abs(a[i]-b[i]));assert(most<1e-7,'the delay of the synth '+most);
});
test('Clankbox 1.8 · Vocoder: silence stays silence, a phrase sounds the same after a rest, and the gate keeps a room quiet',()=>{
 assert.equal(peak(run(new Float32Array(rate)).left),0);
 const word=noise(BLOCK*60),long=new Float32Array(BLOCK*900);long.set(word,0);long.set(word,BLOCK*700);const {left}=run(long,{notes:'One note'});let most=0;for(let i=0;i<word.length;i++)most=Math.max(most,Math.abs(left[i]-left[i+BLOCK*700]));assert(peak(left)>.05&&most<1e-6,'the second time '+most);
 const room=noise(rate,.0015),shut=rms(run(room,{gate:-40}).left,rate/2),open=rms(run(room,{gate:-80}).left,rate/2);assert(db(shut/open)<-20,'the gate '+db(shut/open));
});
test('Clankbox 1.8 · Vocoder: Hiss brings an s through, Formant moves the colour of a voice, and bands from 8 to 40 stay sane',()=>{
 // What hisses, without lows.
 const s=noise(rate);let z=0;for(let i=0;i<s.length;i++){const x=s[i];s[i]=x-z;z+=.6*(x-z);}for(let k=0;k<2;k++){z=0;for(let i=0;i<s.length;i++){const x=s[i];s[i]=x-z;z+=.6*(x-z);}}
 const none=run(s,{hiss:0}).left,all=run(s,{hiss:1}),same=(a,b)=>{let c=0,p=0,q=0;for(let i=rate/4;i<a.length;i++){c+=a[i]*b[i];p+=a[i]**2;q+=b[i]**2;}return Math.abs(c/Math.sqrt(p*q));};
 const late=(x,d)=>x.subarray(d),n=all.left.length;assert(same(all.left,late(s,0).subarray(0,n))>.6&&same(none,s.subarray(0,n))<.1,'the s itself: '+same(all.left,s.subarray(0,n))+' and without '+same(none,s.subarray(0,n)));assert(all.said.hiss>.01&&all.said.bands.length===24,'the picture');
 // One narrow part of the spectrum is spoken, and is heard an octave higher.
 const spot=Float32Array.from({length:rate},(_,i)=>.4*Math.sin(2*Math.PI*800*i/rate)),around=(x,f)=>{let m=0;for(let k=1;k<60;k++){const g=55*k;if(g>f*.8&&g<f*1.25)m=Math.max(m,tone(x,g,rate/4,rate*.95));}return db(m);},v={notes:'One note',note:33,thick:0,clarity:1};
 const flat=run(spot,v).left,up=run(spot,{...v,formant:12}).left;assert(around(flat,800)>around(flat,1600)+12&&around(up,1600)>around(up,800)+5,`${around(flat,800)} ${around(flat,1600)} and moved ${around(up,800)} ${around(up,1600)}`);
 for(const bands of [8,13,40])for(const formant of [-12,12])for(const sound of ['Saw','Pulse','Breath']){const {left}=run(noise(rate/2,.9),{bands,formant,sound,clarity:1});assert(left.every(Number.isFinite)&&peak(left)<8,`${bands} ${formant} ${sound} ${peak(left)}`);}
});
