import test from 'node:test';
import assert from 'node:assert/strict';
import * as limits from '../src/core/limits.js';
import {midiText,readMidi} from '../src/core/midi-file.js';
import {addMidi,fitMidi,midiParts,midiProject,planMidi} from '../src/core/midi-song.js';
import {createProject,patternClip,toDocument} from '../src/core/project.js';
import {validateDocument} from '../src/core/validation.js';
import {midi,note,say,smallSong,track,v} from '../src/checks/midi-files.js';

const plan=bytes=>planMidi(readMidi(bytes)),valid=p=>validateDocument(JSON.parse(JSON.stringify(toDocument(p,'A song',[]))),[],[]);
const song=bytes=>{const p=midiProject(plan(bytes));valid(p);return p;};
// Every note a song plays from its Timeline: channel, step, length, key, strength.
function heard(p,only=p.channels){
 const out=[];
 for(const clip of p.playlist.clips){
  const pattern=p.patterns.find(q=>q.id===clip.patternId);
  for(const c of only){
   pattern.tracks[c.id].forEach((s,i)=>{if(s.on&&i<clip.length)out.push([c.name,clip.start+i,null,limits.STEP_KEY+s.pitch,s.velocity]);});
   for(const n of pattern.notes[c.id])if(n.start<clip.length)out.push([c.name,clip.start+n.start,Math.min(n.length,clip.length-n.start),n.key,n.velocity]);
  }
 }
 return out.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:a[1]-b[1]||a[3]-b[3]);
}

test('Clankbox 1.2 · a MIDI file becomes an ordinary song of format v9 with the same notes',()=>{
 const p=song(smallSong()),doc=toDocument(p,'A song',[]);
 assert.equal(doc.version,toDocument(createProject(true),'x',[]).version);assert.equal(/midi/i.test(JSON.stringify(doc)),false,'the song says where it came from');
 assert.deepEqual(p.channels.map(c=>[c.name,c.type]),[['Kick','kick'],['Snare','snare'],['Closed Hat','closed'],['Deep end','tripleOsc'],['Wide','synth']]);
 const all=heard(p),of=name=>all.filter(n=>n[0]===name);
 assert.deepEqual(of('Kick').map(n=>n[1]),Array.from({length:16},(_,i)=>i*8));assert.deepEqual(of('Snare').map(n=>n[1]),Array.from({length:16},(_,i)=>4+i*8));
 assert.deepEqual(of('Closed Hat').slice(0,8).map(n=>Math.round(n[4]*127)),[60,61,62,63,64,65,66,67]);
 assert.deepEqual(of('Deep end').filter(n=>n[1]%16===0).map(n=>n[3]),[36,36,39,41,36,36,39,41]);assert.ok(of('Deep end').every(n=>Math.abs(n[2]-40/24)<1e-12&&n[4]===100/127));
 // The pad is half a beat longer than its four bars, and keeps ringing over the cut.
 assert.deepEqual(of('Wide').map(n=>[n[1],n[2],n[3]]),[[0,66,60],[0,66,64],[0,66,67],[64,66,57],[64,66,60],[64,66,64]]);
 assert.deepEqual(p.playlist.clips.map(c=>[c.track,c.start,c.length]),[[0,0,66],[1,64,66]]);assert.deepEqual(p.patterns.map(q=>[q.name,q.length]),[['Bars 1–4',128],['Bars 5–8',128]]);
});
test('Clankbox 1.2 · times that lie between the steps stay exact, and strength is kept to the last bit',()=>{
 const events=[];for(let i=0;i<96;i++)events.push(...note(0,40+i%24,i*32+(i*7)%5,11+i%9,1+i));
 const all=heard(song(midi([track(events)]))).sort((a,b)=>a[1]-b[1]);
 assert.equal(all.length,96);all.forEach((n,i)=>{assert.ok(Math.abs(n[1]-(i*32+(i*7)%5)/24)<1e-9,'start '+i);assert.ok(Math.abs(n[2]-(11+i%9)/24)<1e-9,'length '+i);assert.equal(n[4],(1+i)/127);});
});
test('Clankbox 1.2 · bars that repeat exactly share a pattern, also between the steps',()=>{
 const events=[];for(let b=0;b<16;b++)for(let i=0;i<5;i++)events.push(...note(0,60+i,b*4*7+i*3,2));
 const same=plan(midi([track(events)],{division:7}));assert.equal(same.clips.length,4);assert.equal(same.patterns.length,1);assert.equal(same.patterns[0].length,64);
 assert.equal(plan(smallSong()).patterns.length,2);
 const silent=plan(midi([track([...note(0,60,0,96),...note(0,60,384*40,96)])]));assert.deepEqual(silent.clips.map(c=>c.start),[0,640],'empty bars make no pattern');
});
test('Clankbox 1.2 · type 0 is split by its channels, and a track with two channels becomes two',()=>{
 const zero=readMidi(midi([track([[0,say.name('Title')],[0,say.program(0,0)],[0,say.program(3,33)],...note(0,60,0,96),...note(3,36,0,96),...note(9,36,0,10)])],{type:0}));
 assert.deepEqual(midiParts(zero).map(r=>[r.name,r.drums,r.notes]),[['Keys',false,1],['Bass',false,1],['Drums',true,1]]);
 const two=readMidi(midi([track([[0,say.name('Both')],[0,say.program(0,0)],[0,say.program(1,48)],...note(0,60,0,96),...note(1,72,0,96)])],{type:1}));
 assert.deepEqual(midiParts(two).map(r=>r.name),['Both · Keys','Both · Strings']);
 assert.deepEqual(midiParts(readMidi(midi([track([[0,say.name('Deep bass')],...note(0,30,0,96)])]))).map(r=>r.plays),['Round sub bass'],'the title names the instrument');
 // The instrument can stand in another track, and before the note.
 const apart=readMidi(midi([track([[0,say.program(2,16)]]),track([...note(2,60,96,96),[400,say.program(2,80)],...note(2,62,500,20)])]));
 assert.equal(midiParts(apart)[0].plays,'Organ');assert.ok(apart.left.has('later changes of instrument'));
});
test('Clankbox 1.2 · every program has a sound of ours, and every drum key too',()=>{
 for(let program=0;program<128;program++){const p=song(midi([track([[0,say.program(0,program)],...note(0,60,0,96)])]));assert.equal(p.channels.length,1);}
 for(let key=0;key<128;key++){const p=song(midi([track(note(9,key,0,10))]));assert.equal(p.channels.length,1);assert.equal(heard(p).length,1);}
 const near=plan(midi([track([...note(9,36,0,9),...note(9,44,0,9),...note(9,41,0,9),...note(9,50,24,9)])]));
 assert.ok(near.said.some(s=>s==='Drums that play on the nearest sound: Pedal Hat on Closed Hat; Lowest Tom and High Tom on Tom.'),near.said.join(' '));
 assert.deepEqual(heard(midiProject(near)).filter(n=>n[0]==='Tom').map(n=>n[3]-60),[-5,6]);
 assert.equal(plan(midi([track(note(9,36,0,9))])).said.length,0);
});
test('Clankbox 1.2 · notes without an end, twice the same note, strength 0 and running status',()=>{
 const running=midi([[0,0x90,60,100,...v(48),60,0,...v(48),62,90,...v(48),62,0,0,255,47,0]]);
 assert.deepEqual(heard(song(running)).map(n=>[n[1],n[2],n[3]]),[[0,2,60],[4,2,62]]);
 const open=plan(midi([track([[0,say.on(0,60)]],384)]));assert.ok(/1 note never ends in the file/.test(open.said.join()));assert.deepEqual(open.patterns[0].parts[0][1].map(n=>n.length),[16]);
 const twice=plan(midi([track([[0,say.on(0,60,40)],[0,say.on(0,60,90)],[96,say.off(0,60)]])]));assert.equal(twice.notes,1);assert.equal(twice.patterns[0].parts[0][1][0].velocity,90/127);assert.ok(/lay on top/.test(twice.said.join()));
 const again=plan(midi([track([[0,say.on(0,60)],[48,say.on(0,60)],[96,say.off(0,60)],[192,say.on(0,60)],[240,say.off(0,60)]],500)]));
 assert.deepEqual(again.patterns[0].parts[0][1].map(n=>[n.start,n.length]),[[0,4],[2,2],[8,2]],'one end is missing');assert.equal(again.said.length,0);
 const over=plan(midi([track([[0,say.on(0,60)],[48,say.on(0,60)],[96,say.off(0,60)],[144,say.off(0,60)]])]));assert.deepEqual(over.patterns[0].parts[0][1].map(n=>[n.start,n.length]),[[0,4],[2,4]]);
 const none=plan(midi([track(note(0,60,0,0))]));assert.ok(/no length/.test(none.said.join()));assert.equal(none.notes,1);
 const long=plan(midi([track(note(0,60,96,96*200))]));assert.ok(/1 note is longer/.test(long.said.join()));assert.equal(long.patterns[0].parts[0][1][0].length,252);valid(midiProject(long));
});
test('Clankbox 1.2 · tempo and time signature come from where the notes begin, and changes are said in one sentence',()=>{
 const at=events=>plan(midi([track([...events,...note(0,60,384,96)],3000)])),said=p=>p.said.join(' ');
 let p=at([[0,say.tempo(500000)],[0,say.signature(3,2)],[200,say.tempo(400000)]]);assert.deepEqual([p.tempo,p.numerator,p.denominator,p.said.length],[150,3,4,0]);
 p=at([[0,say.tempo(500000)],[1000,say.tempo(400000)],[2000,say.signature(6,3)]]);assert.equal(p.tempo,120);assert.equal(said(p),'The tempo and the time signature change later in the file. The song keeps the first ones.');
 assert.equal(said(at([[0,say.tempo(500000)],[1000,say.tempo(500000)]])),'','the same tempo again is no change');
 assert.equal(said(at([[0,say.tempo(497925)]])),'The tempo is 120.5 in the file and 121 here, because a song has a whole number.');
 assert.equal(at([[0,say.tempo(3000000)]]).tempo,limits.TEMPO_MIN);assert.equal(at([[0,say.tempo(1)]]).tempo,limits.TEMPO_MAX);
 for(const signature of [[0,2],[17,2],[4,0],[4,5],[255,255]])assert.ok(/not one of ours/.test(said(at([[0,say.signature(...signature)]]))),signature.join('/'));
 for(let n=1;n<=16;n++)for(const power of [1,2,3,4])valid(midiProject(at([[0,say.signature(n,power)]])));
});
test('Clankbox 1.2 · what is not taken over has a name, and what means nothing has none',()=>{
 const p=plan(midi([track([[0,say.control(0,64,127)],[1,say.bend(0,9000)],[2,say.control(0,1,3)],[3,say.pressure(0,9)],[4,say.lyric('la')],[5,say.sysex([1,2,3])],...note(0,60,0,96)])]));
 assert.equal(p.said.join(),'Not taken over: sustain pedal, pitch bend, modulation wheel, key pressure, lyrics.');
 assert.equal(plan(midi([track([[0,say.control(0,64,0)],[0,say.bend(0,8192)],[0,say.control(0,0,1)],[0,say.control(0,121,0)],...note(0,60,0,96)])])).said.length,0);
});
test('Clankbox 1.2 · strange names',()=>{
 assert.equal(midiText(new TextEncoder().encode('Плавание 🎹\u202e\u0000 x')),'Плавание 🎹 x');assert.equal(midiText(new Uint8Array([70,252,114])),'Für');
 assert.equal([...midiText(new TextEncoder().encode('🎹'.repeat(300)))].length,limits.TRACK_NAME);
 for(const name of ['__proto__','constructor','<img src=x onerror=alert(1)>',' ','\u0000\u0007'])song(midi([track([[0,say.name(name)],...note(0,60,0,96)])]));
});
test('Clankbox 1.2 · damaged, cut and other files end with a sentence',()=>{
 const good=smallSong(),fails=(bytes,expected)=>assert.throws(()=>readMidi(bytes),e=>e.constructor===Error&&expected.test(e.message));
 fails(new Uint8Array(),/not a MIDI file/);fails(new TextEncoder().encode('MThe wrong'),/not a MIDI file/);
 for(let n=4;n<good.length;n++)fails(good.slice(0,n),/cut off/);
 fails(midi([track(note(0,60,0,9))],{type:2}),/type 2/);fails(midi([track(note(0,60,0,9))],{division:0xE728}),/film frames/);fails(midi([track(note(0,60,0,9))],{division:0}),/damaged/);
 fails(midi([[0,60,100]]),/damaged/);fails(midi([[0x80,0x80,0x80,0x80,0x80,1]]),/damaged/);fails(midi([[0,0x90,60]]),/damaged/);fails(midi([[0,255,3,100,1]]),/damaged/);fails(midi([[0,0x90,200,1]]),/damaged/);
 assert.equal(readMidi(midi([track([[0,say.tempo(500000)]])])).parts.length,0);
 // Every byte of a good file changed in turn, and wild ones: a song that is valid, or a sentence. Never anything else.
 let seed=12,sentences=0;const random=()=>(seed=seed*48271%2147483647)/2147483647;
 for(let i=0;i<3000;i++){
  const bytes=good.slice();for(let k=0;k<1+i%3;k++)bytes[i%5?14+Math.floor(random()*(bytes.length-14)):Math.floor(random()*bytes.length)]=Math.floor(random()*256);
  let file;try{file=readMidi(bytes);}catch(error){assert.equal(error.constructor,Error,error.stack);assert.match(error.message,/^(This|There) /);sentences++;continue;}
  if(!file.parts.length)continue;
  const p=planMidi(file);if(fitMidi(p).clips&&i%10===0)valid(midiProject(p));
 }
 assert.ok(sentences>200&&sentences<2900,sentences+' sentences');
});
test('Clankbox 1.2 · huge files: too many notes, too many tracks, a note after a million bars',()=>{
 assert.throws(()=>readMidi(new Uint8Array([...midi([]).slice(0,14),...new Uint8Array(limits.MIDI_FILE)])),/larger than 4 MB/);
 const b=[0,0x90,60,1];for(let i=0;i<limits.MIDI_READ;i++)b.push(1,60+i%2,1);
 const big=new Uint8Array(22+b.length);big.set(midi([[]]).slice(0,22));big.set(b,22);new DataView(big.buffer).setUint32(18,b.length);assert.throws(()=>readMidi(big),/more than 200,000 notes/);
 assert.throws(()=>readMidi(midi(Array.from({length:129},(_,i)=>track(note(i%9,60,0,9))))),/more than 128 tracks/);
 const far=plan(midi([track([...note(0,60,0,96),...note(0,60,200000000,96)])]));assert.deepEqual([fitMidi(far).clips,fitMidi(far).whole],[1,false]);assert.match(fitMidi(far).said,/^Bars 1 to [\d,]+ fit into a song\. The other [\d,]+ bars are left out\.$/);assert.equal(song(midi([track([...note(0,60,0,96),...note(0,60,200000000,96)])])).playlist.clips.length,1);
 // Sixteen busy tracks for twenty minutes: the start of them, and small enough to save and undo.
 const parts=Array.from({length:16},(_,t)=>{const e=[];for(let i=0;i<4000;i++)e.push(...note(t,30+(i*7+t)%60,i*58+t,30));return track(e);}),wide=plan(midi(parts)),fit=fitMidi(wide);
 assert.equal(fit.whole,false);assert.ok(JSON.stringify(toDocument(midiProject(wide),'x',[])).length<limits.MIDI_SONG*1.05);
});
test('Clankbox 1.2 · Add to this song keeps what is there and finds free rows',()=>{
 const p=createProject(),before=JSON.parse(JSON.stringify(p)),own=heard(p),made=addMidi(plan(smallSong()),p);valid(p);
 assert.equal(p.tempo,before.tempo);assert.deepEqual(p.channels.slice(0,before.channels.length),before.channels);assert.deepEqual(p.playlist.clips.slice(0,before.playlist.clips.length),before.playlist.clips);
 for(const [i,q] of before.patterns.entries())for(const c of before.channels){assert.deepEqual(p.patterns[i].tracks[c.id],q.tracks[c.id]);assert.deepEqual(p.patterns[i].notes[c.id],q.notes[c.id]);}
 assert.equal(made.origin,0);assert.equal(made.row,3,'the first three rows have clips');
 const alone=heard(midiProject(plan(smallSong())));assert.deepEqual(heard(p,made.channels),alone);assert.deepEqual(heard(p,p.channels.slice(0,before.channels.length)),own);
 const full=createProject(true);for(let row=0;row<16;row++)full.playlist.clips.push(patternClip(full.patterns[0],row,4));
 assert.equal(addMidi(plan(smallSong()),full).origin,32,'behind everything, on a bar');valid(full);
 const nearly=createProject();nearly.patterns=Array.from({length:60},()=>structuredClone(nearly.patterns[0]));for(const q of nearly.patterns)for(const c of nearly.channels){q.length=256;q.tracks[c.id]=Array(256).fill(q.tracks[c.id][0]);}
 assert.equal(fitMidi(plan(smallSong()),nearly).clips,0);assert.match(fitMidi(plan(smallSong()),nearly).said,/no room/);
});
test('Clankbox 1.2 · only the ticked tracks come, and drums from two tracks share their sounds',()=>{
 const file=readMidi(smallSong());assert.deepEqual(midiProject(planMidi(file,new Set([1]))).channels.map(c=>c.name),['Deep end']);
 const both=midiProject(plan(midi([track(note(9,36,0,9)),track([...note(9,36,48,9),...note(9,38,0,9)])])));assert.deepEqual(both.channels.map(c=>c.name),['Kick','Snare']);assert.deepEqual(heard(both).map(n=>n[1]),[0,2,0]);
});
