// Clankbox 1.1: exporting the whole song as MIDI. test/midi-export.test.js looks at the bytes, this compares the
// file with what the renderer really plays, and tries the window.
import {calm} from './calm.js';
import * as limits from '../core/limits.js';
import {Project,createProject,makeChannel,makePattern,patternClip,pianoNote,stateMark,toDocument} from '../core/project.js';
import {readMidi} from '../core/midi-file.js';
import {midiProject,planMidi} from '../core/midi-song.js';
import {capabilities,instrumentRegistry} from '../core/registry.js';
import {patternMidi,renderAudio,songMidi} from '../engine/export.js';
import {engine} from '../engine/audio-engine.js';
import {$} from '../ui/dom.js';
import {examples} from '../ui/example-songs.js';
import {exportPanel} from '../ui/export.js';
import {markClean,openFile,sessionName} from '../ui/projects.js';
import {setDownload} from '../ui/browser.js';

// Swing, rows and channels that are off, a chance, a layer with a muted part, tuned toms, pads, a note that its
// clip cuts, a clip that starts in the middle of its pattern, and two clips at once on one channel.
function awkwardSong(){
 const p=createProject(true),make=(type,set={})=>{const c=makeChannel(type);Object.assign(c,set);return c;};
 const kick=make('kick'),tom=make('tom',{pitch:2}),osc=make('tripleOsc',{name:'Höhe ♪',pitch:-12}),synth=make('synth'),hidden=make('synth',{name:'Hidden',mute:true}),clap=make('clap',{mute:true});
 const pads=make('drumPads',{pitch:3}),hexa=make('hexa'),layer=make('layer',{name:'Both',pitch:7,targets:[osc.id,kick.id,clap.id]});
 p.channels=[kick,tom,osc,synth,hidden,clap,pads,hexa,layer];p.tempo=133;p.swing=.6;p.numerator=3;p.master.pitch=1;p.mixer[0].pitch=1;
 const a=makePattern('A',p.channels,16),b=makePattern('B',p.channels,32),step=(q,c,i,set={})=>Object.assign(q.tracks[c.id][i],{on:true},set);
 for(let i=0;i<16;i++){step(a,kick,i,{chance:.5,velocity:.3+i/30});step(a,hidden,i);}
 for(const [i,pitch] of [[1,-6],[3,-4],[5,-3],[7,1],[9,3],[11,9]])step(a,tom,i,{pitch});
 step(a,osc,3);step(a,osc,14,{pitch:-5});step(a,hexa,7,{velocity:.01});step(a,layer,5);step(a,layer,13,{pitch:2});step(a,synth,2,{velocity:0});
 a.notes[synth.id]=[pianoNote(60,0,30,.5),pianoNote(64,1/3,2/3,.77),pianoNote(67,9.5,40,1)];a.notes[pads.id]=[pianoNote(48,1,1,.6),pianoNote(50,2.25,.01,.6)];a.notes[layer.id]=[pianoNote(72,8,3,.4)];
 for(let i=0;i<32;i+=3)step(b,kick,i);b.notes[synth.id]=[pianoNote(60,0,4,.9),pianoNote(55,5,20,.35)];b.notes[hidden.id]=[pianoNote(40,0,4)];
 p.patterns=[a,b];p.pattern=a.id;p.playlist.clips=[{...patternClip(a,0,0),length:41},{...patternClip(b,1,8),length:17,offset:5},{...patternClip(b,2,3),length:12},{...patternClip(a,3,41),length:7,offset:3}];
 p.playlist.tracks[2].mute=true;p.playlist.region=[9,34];return p;
}
export async function midiExportChecks({test,assert,until,nap,log,loadDocument}){
 const close=()=>{if($('dialog').open)$('dialog').close();};
 const load=async(doc)=>{close();await loadDocument(doc);close();markClean();},back=()=>load(toDocument(createProject(true),'Afterwards',[]));
 const read=async made=>readMidi(new Uint8Array(await made.blob.arrayBuffer()));
 const button=title=>[...$('dialogFoot').querySelectorAll('button')].find(b=>b.textContent===title);
 // Everything the renderer starts in this range: seconds from the first one, key, strength, and how long a note is held.
 async function played(scope){
  const out=[],kinds=new Set(Project.channels.map(c=>Object.getPrototypeOf(engine.instruments.get(c.id)))),undo=[];
  for(const kind of kinds){
   const old=kind.trigger,own=Object.hasOwn(kind,'trigger');
   kind.trigger=function(note,velocity,time,duration,...rest){
    const c=this.channel;if(!capabilities(c).targets)out.push({type:c.type,note:note+(c.type==='drumPads'?0:c.pitch+Project.master.pitch),velocity,time,duration});
    return old.call(this,note,velocity,time,duration,...rest);
   };
   undo.push(()=>{if(own)kind.trigger=old;else delete kind.trigger;});
  }
  try{await renderAudio(scope,0);}finally{for(const f of undo)f();}
  return out;
 }
 async function same(scope,what){
  const heard=await played(scope),made=songMidi('Song',scope),file=await read(made),second=limits.STEP_TIME*4/Project.tempo/limits.MIDI_TICKS;
  const notes=file.parts.flatMap(p=>p.notes.map(n=>({...n,drum:p.channel===9})));
  assert(heard.length&&notes.length===made.notes&&made.notes+made.merged===heard.length,what+': '+heard.length+' sounds, '+made.notes+' notes, '+made.merged+' merged, '+notes.length+' read');
  const zero=Math.min(...heard.map(h=>h.time)),first=Math.min(...notes.map(n=>n.start)),left=[...notes];
  let worst=0;
  for(const h of heard){
   const at=(h.time-zero)/second+first,drum=instrumentRegistry[h.type].capabilities.midiDrum??null;
   const fits=n=>Math.abs(n.start-at)<1.2&&(drum===null?!n.drum&&Math.abs(n.key-h.note)<=.5:n.drum&&(h.type==='tom'?[41,43,45,47,48,50].includes(n.key):n.key===drum))&&n.velocity>=Math.round(h.velocity*127)-1;
   const i=left.findIndex(n=>fits(n)&&Math.abs(n.velocity/127-h.velocity)<.01),k=i<0?left.findIndex(fits):i,n=left[k];
   if(!n&&made.merged&&notes.some(fits))continue;
   assert(n,what+': no note for '+JSON.stringify({...h,at}));left.splice(k,1);worst=Math.max(worst,Math.abs(n.start-at));
   if(h.duration!==undefined&&drum===null&&!made.merged)assert(Math.abs((n.end-n.start)*second-h.duration)<.002,what+': length '+(n.end-n.start)*second+' for '+h.duration);
  }
  assert(!left.length,what+': '+left.length+' notes nobody hears, '+JSON.stringify(left[0]));await log(what,made.notes+' notes in '+made.tracks+' tracks, at most '+worst.toFixed(2)+' ticks off');
  return {made,file};
 }
 await test('Clankbox 1.1 · the MIDI file of a song holds exactly what the renderer plays',async()=>{
  try{
   for(const {name,song} of examples){await load(song());await same('song',name);}
   await load(toDocument(awkwardSong(),'Awkward',[]));
   const {made,file}=await same('song','Awkward');await same('region','Awkward, region 9 to 34');
   assert(!file.parts.some(p=>p.name==='Hidden')&&file.parts.some(p=>p.name==='Höhe ♪')&&file.parts.filter(p=>p.name==='Both').length===2,'tracks '+file.parts.map(p=>p.name));
   assert(made.tuned.length&&made.tuned.includes('Kick')&&made.tuned.includes('Tom'),'tuned '+made.tuned);
   Project.channels.find(c=>c.type==='synth').solo=true;engine.sync();const alone=await same('song','One channel alone');assert(alone.made.tracks===1,'tracks '+alone.made.tracks);
  }finally{await back();}
 });
 await test('Clankbox 1.1 · a song exported as MIDI and opened again plays the same notes',async()=>{
  // Two of the same drum at one moment are one drum after opening, and the window says so. Only the awkward song has them.
  const events=(file,once)=>{
   const all=file.parts.flatMap(q=>q.notes.map(n=>q.channel===9?['drum '+n.key,n.start,...(once?[]:[n.velocity])].join('/'):['key '+n.key,n.start,n.end-n.start,n.velocity].join('/'))).sort();
   return once?[...new Set(all)]:all;
  };
  try{
   for(const [name,doc] of [...examples.map(e=>[e.name,e.song()]),['Awkward',toDocument(awkwardSong(),'Awkward',[])]]){
    await load(doc);const {tempo,numerator,denominator}=Project,first=await read(songMidi(name)),plan=planMidi(first);
    assert(!plan.said.some(s=>/tempo|signature|Not taken/.test(s)),name+' says '+plan.said);
    await load(toDocument(midiProject(plan),name,[]));assert(Project.tempo===tempo&&Project.numerator===numerator&&Project.denominator===denominator,name+': '+Project.tempo+' '+Project.numerator);
    const once=name==='Awkward';assert(once===plan.said.some(s=>/lay on top/.test(s)),name+' says '+plan.said);
    const a=events(first,once),b=events(await read(songMidi(name)),once),i=a.findIndex((x,k)=>x!==b[k]);
    assert(a.length>=(name==='First beat'?10:50)&&a.length===b.length&&i<0,name+': '+a.length+' and '+b.length+' notes, first '+a[i]+' and '+b[i]);
   }
  }finally{await back();}
 });
 await test('Clankbox 1.1 · Export MIDI follows the range, says what it made and changes nothing',async()=>{
  const saved=[],choose=value=>{const s=$('content').querySelector('select');s.value=value;s.dispatchEvent(new Event('change'));};
  const said=()=>$('content').querySelector('[role=status]').textContent;
  try{
   await load(examples[0].song());const mark=stateMark(Project);setDownload((blob,name)=>saved.push({blob,name}));
   exportPanel();assert($('content').textContent.includes('MIDI holds the notes of the Timeline as you hear them'),'the words');
   button('Export MIDI').click();await calm(20);assert(saved[0]?.name===sessionName+' - song.mid'&&/^MIDI ready · \d+ tracks · [\d,]+ notes\./.test(said()),saved[0]?.name+' '+said());
   choose('pattern');assert(/including muted parts/.test($('content').textContent),'the words for a pattern');button('Export MIDI').click();await nap(20);
   const same=new Uint8Array(await patternMidi().arrayBuffer()),got=new Uint8Array(await saved[1].blob.arrayBuffer());assert(got.length===same.length&&got.every((x,i)=>x===same[i])&&saved[1].name.endsWith('.mid'),'the pattern');
   choose('region');button('Export MIDI').click();await calm(20);assert(saved[2]?.name===sessionName+' - region.mid','the region');
   assert(stateMark(Project)===mark&&!Project.history.past.length,'the song changed');close();
   await openFile(new File([saved[0].blob],saved[0].name));await until(()=>$('dialogTitle').textContent==='Open a MIDI file','the window');assert(/144 BPM/.test($('content').textContent),'reads '+$('content').textContent.slice(0,200));close();
   await back();exportPanel();choose('song');button('Export MIDI').click();await calm(20);assert(saved.length===3&&/plays no notes here/.test(said()),'an empty song: '+said());
  }finally{setDownload((blob,name)=>{throw Error('A download after the check: '+name);});await back();}
 });
}
