// Pitch correction on a made-up singer, whose every note is known.
import test from 'node:test';
import assert from 'node:assert/strict';
import {FRAME,findPitch,finish,guessKey,heardShare,hzOf,loudness,movePitch,noteOf,planNotes} from '../src/core/pitch.js';
import {robotVoice} from '../src/core/robot.js';
import {chordsOf,notesNear} from '../src/core/chords.js';
import {talk} from './talker.js';

const MAJOR=[0,2,4,5,7,9,11],middle=(list,part=.5)=>[...list].sort((a,b)=>a-b)[Math.floor(list.length*part)];
// The pulses of vocal cords through the tube of an "ah". Each note starts from below, has vibrato, and a hiss follows it.
function sing(notes,{rate=48000,off=()=>0,vibrato=.3}={}){
 let seed=7;const noise=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32-.5,length=Math.round(rate*notes.reduce((s,[,n])=>s+n+.12,.3)),raw=new Float32Array(length),truth=new Float32Array(length);let at=Math.round(.15*rate),phase=0;
 notes.forEach(([note,time],k)=>{
  const n=Math.round(time*rate),h=Math.round(.12*rate);
  for(let i=0;i<n;i++){const s=i/rate,v=note+off(k,s)+vibrato*Math.sin(2*Math.PI*5.5*s)*Math.min(1,Math.max(0,(s-.25)*4));phase=(phase+hzOf(v)/rate)%1;raw[at+i]=((phase<.6?Math.sin(Math.PI*phase/.6)**2*(1-phase/1.5):0)-.25+noise()*.02)*Math.min(1,s*30,(time-s)*25);truth[at+i]=v;}
  at+=n;for(let i=0;i<h;i++)raw[at+i]=noise()*.25*Math.sin(Math.PI*i/h);at+=h;
 });
 const out=new Float32Array(length);
 for(const [f,wide,g] of [[700,90,1],[1220,110,.6],[2600,160,.35]]){const r=Math.exp(-Math.PI*wide/rate),c=2*r*Math.cos(2*Math.PI*f/rate);let a=0,b=0;for(let i=0;i<length;i++){const v=(1-r)*raw[i]+c*a-r*r*b;b=a;a=v;out[i]+=g*v;}}
 return {sound:out,truth};
}
const TUNE=[[57,.5],[60,.4],[62,.6],[64,.35],[62,.3],[60,.8],[67,.5]],WRONG=[.38,-.32,.4,-.25,.3,-.4,-.35],off=(k,s)=>WRONG[k]-.9*Math.exp(-s*25)+.15*s;
// Cents between the pitch and the notes of the tune, without the first moment of each.
function misses(pitch,tune=TUNE){const all=[];let at=.15;for(const [note,time] of tune){for(let f=Math.ceil((at+.12)/FRAME);f<(at+time-.05)/FRAME;f++)if(pitch[f])all.push(Math.abs(noteOf(pitch[f])-note)*100);at+=time+.12;}return all;}

test('Clankbox 1.6 · the pitch of a voice is found to a few cents, at every sample rate, and none in silence or noise',()=>{
 for(const rate of [22050,44100,48000,96000]){
  const {sound,truth}=sing(TUNE,{rate,off}),pitch=finish(findPitch(sound,rate)),errors=[];let missed=0,all=0;
  for(let f=0;f<pitch.length;f++){const i=Math.round(f*FRAME*rate),near=Math.round(.025*rate);if(!truth[i-near]||!truth[i+near])continue;all++;if(pitch[f])errors.push(Math.abs(noteOf(pitch[f])-truth[i])*100);else missed++;}
  assert(middle(errors)<2&&middle(errors,.95)<8,rate+': off by '+middle(errors)+' and '+middle(errors,.95));assert(missed/all<.02,rate+': missed '+missed+' of '+all);
 }
 let seed=3;const hiss=Float32Array.from({length:48000},()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32-.5)*.3);
 for(const empty of [new Float32Array(48000),hiss,new Float32Array(10),new Float32Array(0)])assert(!finish(findPitch(empty,48000)).some(Boolean));
});
test('Clankbox 1.6 · wrong notes go to the right ones, vibrato stays when it should, and the noises between them do not change',()=>{
 const rate=48000,{sound}=sing(TUNE,{off}),pitch=finish(findPitch(sound,rate));assert(middle(misses(pitch))>25,'the singer is right already');
 const at=strict=>{const {move,notes}=planNotes(pitch,{keys:MAJOR,strict}),[out]=finish(movePitch([sound],rate,pitch,move));assert(out.every(Number.isFinite));return {out,notes,all:misses(finish(findPitch(out,rate)))};};
 const hard=at(1),soft=at(0);assert(middle(hard.all)<2&&middle(hard.all,.95)<6,'hard: '+middle(hard.all)+' and '+middle(hard.all,.95));
 assert(middle(soft.all)<10,'soft: '+middle(soft.all));assert(middle(soft.all,.95)>15&&middle(soft.all,.95)<40,'the vibrato of 30 cents: '+middle(soft.all,.95));
 // Every note of the tune, and no other.
 const chosen=[];for(const n of hard.notes)if(n&&n!==chosen.at(-1))chosen.push(n);assert.deepEqual(chosen,TUNE.map(t=>t[0]),'a hiss counts as sung, or a note went to the wrong one');
 // The middle of each hiss.
 let t=.15;for(const [,time] of TUNE){t+=time;for(let i=Math.round((t+.05)*rate);i<(t+.07)*rate;i++)assert(Math.abs(hard.out[i]-sound[i])<1e-6,'a noise at '+i/rate);t+=.12;}
 // No clicks: no sharper corners than before.
 const sharp=v=>{const d=[];for(let i=2;i<v.length;i++)d.push(Math.abs(v[i]-2*v[i-1]+v[i-2]));return middle(d,.9999);};assert(sharp(hard.out)<1.25*sharp(sound),'corners '+sharp(hard.out)/sharp(sound));
});
test('Clankbox 1.6 · a song without notes gets its key from the voice, in all twelve keys',()=>{
 for(let up=0;up<12;up++)for(const [mode,tune] of [['Major',[0,2,4,5,7,9,11,12,7,4,0]],['Minor',[0,2,3,5,7,8,10,12,7,3,0]]]){
  const pitch=Float32Array.from(tune.flatMap(n=>Array(40).fill(hzOf(50+up+n+.2))));assert.deepEqual(guessKey(pitch),{root:(50+up)%12,mode});
 }
});
test('Clankbox 1.6 · only notes of the scale are chosen, and amount 0 returns the very same sound',()=>{
 const rate=48000,{sound}=sing([[61,.6],[66,.6]],{vibrato:0}),pitch=finish(findPitch(sound,rate));
 for(const keys of [MAJOR,[0],[1,6],[0,1,2,3,4,5,6,7,8,9,10,11]])for(const n of planNotes(pitch,{keys}).notes)if(n)assert(keys.includes(n%12),n+' is not in '+keys);
 assert(!planNotes(pitch,{keys:[]}).move.some(Boolean));
 const none=planNotes(pitch,{keys:MAJOR,amount:0}).move,[out]=finish(movePitch([sound],rate,pitch,none));assert.deepEqual(out,sound);assert.notEqual(out,sound);
 const half=misses(finish(findPitch(finish(movePitch([sound],rate,pitch,planNotes(pitch,{keys:[0],strict:1,amount:.5}).move))[0],rate)),[[60.5,.6],[63,.6]]);assert(middle(half)<4,'half way: '+middle(half));
});
test('Clankbox 1.6 · both sides of a stereo recording move together, and long work gives the page time to draw',()=>{
 const rate=44100,{sound}=sing(TUNE.slice(0,3),{rate,off}),right=sound.map(v=>v*-.4),pitch=finish(findPitch(sound,rate)),{move}=planNotes(pitch,{keys:MAJOR,strict:1}),[a,b]=finish(movePitch([sound,right],rate,pitch,move));
 for(let i=0;i<a.length;i++)assert(Math.abs(b[i]+.4*a[i])<1e-6,'at '+i);
 let stops=0,last=0;for(const part of findPitch(sound,rate)){assert(part>=last&&part<1);last=part;stops++;}assert(stops>=3,'only '+stops+' stops');
});
// Somebody who speaks words across a room, as a phone records it. The owner's own recording showed that most of such a voice was not heard.
const RATE=48000,middles=[40,45,50,57,62,69];
test('Clankbox 1.7 · a voice with words is heard across a room that hisses, from a low one to a high one',()=>{
 for(const middle of middles)for(const room of [false,true]){
  const {sound,truth}=talk({middle,room}),pitch=finish(findPitch(sound,RATE));let all=0,found=0,wrong=0;
  for(let f=0;f<pitch.length;f++){const note=truth[Math.round(f*FRAME*RATE)];if(!note)continue;all++;if(!pitch[f])continue;found++;if(Math.abs(noteOf(pitch[f])-note)>1)wrong++;}
  assert(found/all>.9&&wrong/found<.05,middle+(room?' in a room':'')+': found '+found/all+', wrong '+wrong/found);assert(heardShare(sound,RATE,pitch)>.55,'share '+heardShare(sound,RATE,pitch));
 }
 let seed=3,low=0;const rnd=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32-.5,wind=Float32Array.from({length:4*RATE},()=>{low=.96*low+rnd();return .1*(low+.3*rnd());});
 assert(heardShare(wind,RATE,finish(findPitch(wind,RATE)))<.05,'wind is a voice');assert.equal(heardShare(new Float32Array(RATE),RATE,new Float32Array(200)),0);
});
test('Clankbox 1.7 · Hard lays spoken words flat on the notes, also from a room, and Natural keeps their shape',()=>{
 for(const voice of [45,57]){
  const {sound}=talk({middle:voice,room:true}),pitch=finish(findPitch(sound,RATE)),way=strict=>{const plan=planNotes(pitch,{keys:MAJOR,strict}),after=finish(findPitch(finish(movePitch([sound],RATE,pitch,plan.move))[0],RATE)),off=[];
   for(let f=4;f<pitch.length-4;f++)if(plan.notes[f]&&after[f]&&plan.notes[f-4]===plan.notes[f]&&plan.notes[f+4]===plan.notes[f])off.push(Math.abs(noteOf(after[f])-plan.notes[f])*100);return off;};
  const hard=way(1),natural=way(.35);assert(middle(hard)<5&&middle(hard,.8)<15,'hard: '+middle(hard)+' and '+middle(hard,.8));assert(middle(natural)>3*middle(hard),'natural: '+middle(natural));
 }
});
test('Clankbox 1.7 · Robot puts every word on its note, spoken or whispered, as loud as before, and an "s" stays an "s"',()=>{
 for(const [middle,note] of [[45,45],[57,52],[62,57]]){
  const {sound,truth}=talk({middle,room:true}),[out]=finish(robotVoice([sound],RATE,[{at:0,notes:[note]}])),pitch=finish(findPitch(out,RATE)),was=loudness(sound,RATE),now=loudness(out,RATE);let all=0,right=0,level=0;
  for(let f=0;f<pitch.length;f++){if(!truth[Math.round(f*FRAME*RATE)])continue;all++;if(pitch[f]&&Math.abs(noteOf(pitch[f])-note)<.2)right++;level+=10*Math.log10(now[f]/was[f]);}
  assert(right/all>.97,'on the note: '+right/all);assert(Math.abs(level/all)<2,'louder by '+level/all);assert.equal(out.length,sound.length);assert(out.every(Number.isFinite));
 }
 // A whisper has no pitch at all.
 const {sound}=talk({}),quiet=talk({room:true,snr:-6}).sound.map((v,i)=>v-sound[i]*.5),[out]=finish(robotVoice([quiet],RATE,[{at:0,notes:[50]}])),pitch=finish(findPitch(out,RATE));assert([...pitch].filter(v=>v&&Math.abs(noteOf(v)-50)<.2).length>pitch.length*.8,'a whisper');
 let seed=5,last=0;const s=Float32Array.from({length:RATE},()=>{const v=(seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32-.5,x=v-last;last=v;return x*.2;}),same=finish(robotVoice([s],RATE,[{at:0,notes:[45]}]))[0];
 const above=x=>{let a=0,b=0,l=0;for(let i=1;i<x.length;i++){l+=(x[i]-l)*.35;a+=(x[i]-l)**2;}return a;};assert(Math.abs(above(same)/above(s)-1)<.25,'an s became '+above(same)/above(s));
});
test('Clankbox 1.7 · Robot changes its chord at the right moment, keeps both sides, and leaves silence silent',()=>{
 const {sound}=talk({middle:50}),line=[{at:0,notes:[45]},{at:1.5,notes:[50]}],[a,b]=finish(robotVoice([sound,sound.map(v=>v*.5)],RATE,line)),pitch=finish(findPitch(a,RATE));
 for(const [from,to,note] of [[.3,1.4,45],[1.6,2.4,50]]){const heard=[...pitch.slice(from/FRAME,to/FRAME)].filter(Boolean);assert(heard.length>50&&heard.filter(v=>Math.abs(noteOf(v)-note)<.3).length>.95*heard.length,'from '+from+' s: '+heard.map(noteOf));}
 for(let i=0;i<a.length;i+=97)assert(Math.abs(b[i]-a[i]*.5)<1e-4,'the sides differ at '+i);
 const none=finish(robotVoice([new Float32Array(9000)],RATE,line))[0];assert(none.every(v=>v===0));assert.deepEqual(finish(robotVoice([sound],RATE,[]))[0],sound);assert.equal(finish(robotVoice([new Float32Array(0)],RATE,line))[0].length,0);
 let stops=0,last=0;for(const part of robotVoice([sound],RATE,line)){assert(part>=last&&part<=1);last=part;stops++;}assert(stops>8,'only '+stops+' stops');
});
test('Clankbox 1.7 · the chords of a song: passing notes do not count, a chord lasts, and one note stays one note',()=>{
 const chord=(at,...keys)=>keys.map(key=>({from:at,to:at+16,key})),notes=[...chord(0,45,60,64),...chord(16,41,60,65),...chord(32,48,64,67),{from:4,to:5,key:71},{from:20,to:21,key:70},...chord(48,45)];
 assert.deepEqual(chordsOf(notes,64,8),[{at:0,keys:[9,0,4]},{at:16,keys:[5,9,0]},{at:32,keys:[0,4,7]},{at:48,keys:[9]}]);assert.deepEqual(chordsOf([],64,8),[]);
 assert.deepEqual(notesNear([9,0,4],52),[48,52,57]);for(const middle of [40,47.5,61])for(const n of notesNear([0,1,5,11],middle))assert(Math.abs(n-middle)<=6);
});
