// Clankbox 1.1: opening a MIDI file. test/midi-import.test.js reads damaged and strange files, this is the window.
import {Project,createProject,selectedPattern,stateMark,toDocument} from '../core/project.js';
import {readMidi} from '../core/midi-file.js';
import {validateDocument} from '../core/validation.js';
import {midiProject,planMidi} from '../core/midi-song.js';
import {patternMidi,renderAudio} from '../engine/export.js';
import {engine} from '../engine/audio-engine.js';
import {$} from '../ui/dom.js';
import {commitEdit,travelHistory} from '../ui/history.js';
import {markClean,needsPrompt,openFile,projectDocument,sessionName} from '../ui/projects.js';
import {currentTheme,setTheme} from '../ui/themes.js';
import {themeNames} from '../theme.js';
import {audit} from './audit.js';
import {midi,note,say,smallSong,track} from './midi-files.js';

export async function midiImportChecks({test,assert,until,nap,loadDocument}){
 const file=(bytes,name='Night walk.mid')=>new File([bytes],name),content=()=>$('content').textContent,history=()=>Project.history.past.length;
 const choice=title=>[...$('content').querySelectorAll('.projectChoice')].find(b=>b.querySelector('strong').textContent===title);
 const drop=f=>{const data=new DataTransfer();data.items.add(f);document.body.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:data}));};
 const shown=()=>until(()=>$('dialog').open&&$('dialogTitle').textContent==='Open a MIDI file','the window'),shut=()=>until(()=>!$('dialog').open,'the end of the window');
 const load=async(p,name)=>{if($('dialog').open)$('dialog').close();await loadDocument(toDocument(p,name,[]));if($('dialog').open)$('dialog').close();markClean();};
 const back=()=>load(createProject(true),'Afterwards');
 const asNew=async(bytes,name)=>{await openFile(file(bytes,name+'.mid'));await shown();choice('Open as a new song').click();await until(()=>sessionName===name,'the song');if($('dialog').open)$('dialog').close();};

 await test('Clankbox 1.1 · dropping a MIDI file says what is in it and changes nothing',async()=>{
  try{
   await back();const mark=stateMark(Project);drop(file(smallSong()));await shown();
   assert(/^Night walk120 BPM · 4\/4 · 9 bars · 0:18 · 166 notes/.test(content()),'it says '+content());
   const rows=[...$('content').querySelectorAll('.midiTrack')].map(r=>r.textContent);
   assert(rows.join('|')==='KitDrum sounds · 96 notes|Deep endRound sub bass · 64 notes|WideDusk Pad · 6 notes','the tracks are '+rows.join('|'));
   assert(content().includes('Not taken over: sustain pedal.'),'the pedal is not named');assert(document.activeElement===choice('Open as a new song'),'the keyboard is not on the first button');
   const ticks=[...$('content').querySelectorAll('.midiTrack input')];ticks[0].click();ticks[2].click();
   assert(/ 64 notes/.test(content())&&/1 channel and 1 pattern\./.test(choice('Open as a new song').textContent)&&!/sustain pedal/.test(content()),'after two ticks '+content());
   ticks[1].click();assert(choice('Open as a new song').disabled&&choice('Add to this song').disabled&&/Tick at least one track/.test(content()),'nothing is ticked');
   $('dialog').close();assert(stateMark(Project)===mark&&!needsPrompt()&&!history(),'looking changed the song');await until(()=>!$('dialog').classList.contains('files'),'the width of the next window');
  }finally{await back();}
 });
 await test('Clankbox 1.1 · Open as a new song asks about unsaved work first',async()=>{
  try{
   await back();Project.channels[0].name='Mine';commitEdit('Rename');assert(needsPrompt(),'no unsaved work');
   await openFile(file(smallSong()));await shown();choice('Open as a new song').click();
   await until(()=>$('dialogTitle').textContent==='Unsaved changes','the question');[...$('dialogFoot').querySelectorAll('button')].find(b=>b.textContent==='Cancel').click();
   assert(Project.channels[0].name==='Mine'&&Project.channels.length===9,'Cancel lost the song');
   markClean();await asNew(smallSong(),'Night walk');
   assert(Project.channels.map(c=>c.name).join()==='Kick,Snare,Closed Hat,Deep end,Wide'&&Project.mode==='song'&&Project.playlist.clips.length===2,'another song');
   assert(needsPrompt(),'the new song could be lost without a question');validateDocument(structuredClone(projectDocument()),[],[]);
   assert(!/midi/i.test(JSON.stringify(projectDocument())),'the song says where it came from');
  }finally{await back();}
 });
 await test('Clankbox 1.1 · Add to this song is one step of Undo and keeps the tempo',async()=>{
  try{
   await load(createProject(),'Mine');const mark=stateMark(Project),channels=Project.channels.length;
   await openFile(file(smallSong()));await shown();const add=choice('Add to this song');
   assert(add.textContent.includes('5 new channels and 2 patterns in “Mine”, at bar 1. It stays at 122 BPM.'),'it says '+add.textContent);add.click();await shut();
   assert(Project.channels.length===channels+5&&Project.tempo===122&&history()===1,'channels '+Project.channels.length+', steps '+history());
   assert($('toast').textContent.startsWith('Added 5 channels and 2 patterns. In the Timeline they start at bar 1, on Track 4.'),'it says '+$('toast').textContent);
   const after=stateMark(Project);validateDocument(structuredClone(projectDocument()),[],[]);
   travelHistory(false);assert(stateMark(Project)===mark,'Undo');travelHistory(true);assert(stateMark(Project)===after,'Redo');travelHistory(false);assert(stateMark(Project)===mark,'Undo again');
  }finally{await back();}
 });
 await test('Clankbox 1.1 · a pattern exported as MIDI comes back with the same notes',async()=>{
  const bytes=async()=>new Uint8Array(await patternMidi().arrayBuffer());
  const events=b=>JSON.stringify(readMidi(b).parts.flatMap(p=>p.notes.map(n=>[p.channel===9?9:0,n.start,n.key,n.end,n.velocity])).sort((x,y)=>x[0]-y[0]||x[1]-y[1]||x[2]-y[2]));
  try{
   await load(createProject(),'Mine');Project.master.pitch=0;const first=await bytes();
   await openFile(file(first));await shown();assert(!/nearest|Not taken over|The tempo is/.test(content()),'it says '+content());$('dialog').close();
   await asNew(first,'Again');assert(Project.tempo===122&&selectedPattern().length===16,'tempo '+Project.tempo+', '+selectedPattern().length+' steps');
   const second=await bytes();assert(events(second)===events(first),'other notes '+events(first).slice(0,300)+' and '+events(second).slice(0,300));
  }finally{await back();}
 });
 await test('Clankbox 1.1 · a bad MIDI file ends with one sentence and leaves the song alone',async()=>{
  try{
   await back();const mark=stateMark(Project),good=smallSong();
   for(const [bytes,name,says] of [[good.slice(0,300),'Half.mid',/^This MIDI file is cut off, so nothing was opened\./],[new Uint8Array(900),'Zero.mid',/^This is not a MIDI file/],[midi([track([[0,say.tempo(500000)]])]),'Empty.mid',/^There are no notes/],
    [midi([track(note(0,60,0,9))],{type:2}),'Two.MIDI',/type 2/],[midi([track(note(0,60,0,9))],{division:0xE728}),'Film.mid',/film frames/]]){
    $('toast').textContent='';drop(file(bytes,name));await until(()=>$('toast').textContent,'a sentence for '+name);
    assert(says.test($('toast').textContent),name+' says '+$('toast').textContent);assert(!$('dialog').open&&stateMark(Project)===mark&&!history(),name+' changed something');
   }
   await openFile(file(good,'no ending'));await shown();$('dialog').close();
  }finally{await back();}
 });
 await test('Clankbox 1.1 · the MIDI window fits in all themes, with long names and many tracks',async()=>{
  const wild=midi([track([[0,say.tempo(497925)],[0,say.control(0,64,99)],[900,say.tempo(400000)]]),
   ...Array.from({length:40},(_,i)=>track([[0,say.name(i%3?'Part '+i:'A very long name without any end WWWWWWWWWWWWWWWWWWWWWWWWWWW '+i)],...note(i%16,36+i,0,96)]))]),was=currentTheme(),wrong=[];
  try{
   await back();
   for(const theme of themeNames){
    setTheme(theme);await openFile(file(wild,'A long name '.repeat(20)+'.mid'));await shown();await nap(30);
    const d=$('dialog').getBoundingClientRect(),list=$('content').querySelector('.midiTracks');
    if(d.bottom>innerHeight+.5||d.top<-.5||$('content').scrollWidth>$('content').clientWidth||list.scrollWidth>list.clientWidth)wrong.push(theme+' does not fit');
    wrong.push(...audit($('dialog')).map(x=>theme+' '+x));$('dialog').close();
   }
   assert(!wrong.length,wrong.slice(0,5).join(' · '));
  }finally{setTheme(was);await back();}
 });
 await test('Clankbox 1.1 · the parts of a full MIDI song stay below the red, and its sounds are about equally loud',async()=>{
  const chords=(c,program,keys)=>{const e=[[0,say.program(c,program)]];for(let i=0;i<8;i++)for(const k of keys)e.push(...note(c,k+i%4*2,i*48,44,100));return track(e);};
  const level=async tracks=>{
   const p=midiProject(planMidi(readMidi(midi(tracks))));p.master.slots=p.master.slots.map(()=>null);await load(p,'Loud');
   const buffer=await renderAudio('song');let peak=0,sum=0;for(const c of [0,1])for(const x of buffer.getChannelData(c)){peak=Math.max(peak,Math.abs(x));sum+=x*x;}
   return {peak:20*Math.log10(peak),mean:10*Math.log10(sum/2/buffer.length)};
  };
  try{
   for(const n of [5,16]){const {peak}=await level(Array.from({length:n},(_,c)=>c===9?chords(9,0,[36,42]):chords(c,c*8,[60,64,67].map(k=>c%8===4?k-24:k))));assert(peak<0&&peak>-12,n+' parts reach '+peak.toFixed(1)+' dB without the limiter');}
   const each=[];for(const program of [0,8,16,40,56])each.push((await level([chords(0,program,[60,64,67])])).mean);
   assert(Math.max(...each)-Math.min(...each)<4,'the sounds are '+each.map(x=>x.toFixed(1)).join(', ')+' dB loud');
  }finally{await back();}
 });
 await test('live · Clankbox 1.1 · a MIDI song plays, and adding one while playing does not stop it',async()=>{
  try{
   await back();await asNew(smallSong(),'Night walk');$('play').click();await until(()=>engine.playing,'playing');await nap(400);
   await openFile(file(smallSong(),'More.mid'));await shown();choice('Add to this song').click();await shut();await nap(300);
   assert(engine.playing&&Project.channels.length===10,'it stopped');
  }finally{if(engine.playing)$('stop').click();await back();}
 });
}
