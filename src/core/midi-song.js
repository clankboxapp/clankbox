// What a MIDI file becomes: ordinary channels, patterns and clips. midi-file.js reads the file, this plans the song,
// and only `midiProject` and `addMidi` make something. Every way in which the song differs from the file is said.
import * as limits from './limits.js';
import {clamp,range} from './math.js';
import {clipSpan} from './clips.js';
import {createProject,makeChannel,makePattern,patternClip,pianoNote,trackColors} from './project.js';
import {drumNames,instrumentRegistry,plugins} from './registry.js';

const BEAT=4,DRUMS=9,GRID=1e-9;
// The kinds of instrument in a MIDI file, eight programs each: a name, a sound of ours, and how much of its volume
// makes it about as loud as the others.
const pick=(label,type,preset,gain,route=3)=>({label,type,preset,gain,route});
const pluck=pick('Pluck','synth','Glass Pluck',.65),bell=pick('Bells','synth','Bell',.3),strings=pick('Strings','synth','Strings',.7),pad=pick('Pad','synth','Dusk Pad',.9);
const keys=pick('Keys','fmDuo','Soft electric piano',.6),mallet=pick('Mallets','fmDuo','Warm marimba',.65),bass=pick('Bass','tripleOsc','Round sub bass',1,2);
const families=[keys,bell,pick('Organ','synth','Organ',.45),pick('Guitar','fmDuo','Bright wire pluck',.7),bass,strings,strings,pick('Brass','synth','Brass',.65),
 pick('Reed','fmDuo','Vibrato reed',.9),pick('Flute','tripleOsc','Breathy flute',.9),pick('Lead','synth','Supersaw Lead',1),pad,pick('Effect','synth','Dusk Pad',.9),pluck,mallet,pick('Effect','synth','Dusk Pad',.9)];
const single=new Map([[12,mallet],[13,mallet],[45,pluck],[46,pluck],[52,pad],[53,pad],[54,pad]]);
// A track that names no instrument often names it in its title.
const words=[[/bass/i,bass],[/pad|choir|voice/i,pad],[/lead|melod/i,families[10]],[/string|violin|cello/i,strings],[/organ/i,families[2]],[/guitar/i,families[3]],
 [/brass|trumpet|horn/i,families[7]],[/flute/i,families[9]],[/bell/i,bell],[/pluck|arp/i,pluck]];
const soundOf=part=>part.program===null?words.find(([word])=>word.test(part.name+' '+part.instrument))?.[1]??keys:single.get(part.program)??families[part.program>>3];

// The drums of a MIDI file by key: what the key is called, the sound of ours that is nearest, and for toms how much higher or lower.
const percussion={35:['Low Kick','kick'],36:['Kick','kick'],37:['Side Stick','rim'],38:['Snare','snare'],39:['Clap','clap'],40:['Second Snare','snare'],
 41:['Lowest Tom','tom',-5],42:['Closed Hat','closed'],43:['Low Floor Tom','tom',-3],44:['Pedal Hat','closed'],45:['Tom','tom'],46:['Open Hat','open'],47:['Middle Tom','tom',2],
 48:['High Middle Tom','tom',4],49:['Crash','crash'],50:['High Tom','tom',6],51:['Ride','ride'],52:['China Cymbal','crash'],53:['Ride Bell','ride'],54:['Tambourine','shaker'],
 55:['Splash Cymbal','crash'],56:['Cowbell','cowbell'],57:['Second Crash','crash'],58:['Vibraslap','shaker'],59:['Second Ride','ride'],60:['High Bongo','perc'],61:['Low Bongo','perc'],
 62:['Muted Conga','perc'],63:['High Conga','perc'],64:['Low Conga','perc'],65:['High Timbale','perc'],66:['Low Timbale','perc'],67:['High Agogo','cowbell'],68:['Low Agogo','cowbell'],
 69:['Cabasa','shaker'],70:['Shaker','shaker'],71:['Short Whistle','perc'],72:['Long Whistle','perc'],73:['Short Guiro','shaker'],74:['Long Guiro','shaker'],75:['Claves','rim'],
 76:['High Wood Block','rim'],77:['Low Wood Block','rim'],78:['Muted Cuica','perc'],79:['Open Cuica','perc'],80:['Muted Triangle','closed'],81:['Open Triangle','ride']};
const drumOf=key=>percussion[key]??['Drum '+key,'perc'];
// The way back: the key for a drum of ours. Toms have six, by how much higher or lower they are.
const toms=Object.entries(percussion).filter(([,drum])=>drum[1]==='tom').map(([key,drum])=>({key:Number(key),by:drum[2]??0}));
export function drumKey(type,base,height){
 const keys=type==='tom'?toms:[{key:base,by:0}],near=keys.reduce((best,k)=>Math.abs(k.by-height)<Math.abs(best.by-height)?k:best);
 return {key:near.key,exact:near.by===height};
}
const own=key=>percussion[key]&&instrumentRegistry[drumOf(key)[1]].capabilities.midiDrum===key;

const count=(n,one,many=one+'s')=>n.toLocaleString('en')+' '+(n===1?one:many);
const list=items=>items.length<2?items.join(''):items.slice(0,-1).join(', ')+' and '+items.at(-1);
const bpm=us=>60000000/us,shown=value=>String(Number(value.toFixed(2)));

// The first tempo and time signature are those that hold when the first note sounds.
function opening(events,first,start){
 const from=events.filter(e=>e.tick<=first).at(-1)??start;
 let now=from,changes=0;
 for(const e of events)if(e.tick>first){if(e.us!==now.us||e.numerator!==now.numerator||e.power!==now.power)changes++;now=e;}
 return {...from,changes};
}

// One line for each part of the file: what it is called, what plays it and how many notes it has.
export function midiParts(file){
 const taken=new Map();
 return file.parts.map((part,index)=>{
  const drums=part.channel===DRUMS,sound=soundOf(part);
  let name=part.alone&&(part.name||part.instrument)||(drums?'Drums':sound.label);
  if(!part.alone&&file.type===1&&part.name)name=part.name.slice(0,limits.TRACK_NAME-15).trim()+' · '+name;
  const n=(taken.get(name)??0)+1;taken.set(name,n);
  return {index,name:n>1?name.slice(0,limits.TRACK_NAME-4)+' '+n:name,drums,sound,plays:drums?'Drum sounds':sound.preset,notes:part.notes.length};
 });
}

// `chosen` holds the numbers of the parts to take over.
export function planMidi(file,chosen=new Set(file.parts.keys())){
 const rows=midiParts(file),taken=rows.filter(r=>chosen.has(r.index)),said=[];
 const first=file.parts.reduce((min,p)=>Math.min(min,p.notes[0].start),Infinity);
 const tempoOf=opening(file.tempos,first,{us:500000}),sign=opening(file.signatures,first,{numerator:4,power:2});
 const wanted=bpm(tempoOf.us),tempo=clamp(Math.round(wanted),limits.TEMPO_MIN,limits.TEMPO_MAX);
 let {numerator}=sign,denominator=2**sign.power;
 const odd=!Number.isInteger(numerator)||numerator<1||numerator>limits.SIGNATURE_MAX||!limits.DENOMINATORS.includes(denominator);
 if(odd)[numerator,denominator]=[4,4];
 const bar=numerator*limits.WHOLE_STEPS/denominator;
 let bars=4;while(bars*bar<=32)bars*=2;while(bars*bar>limits.MAX_STEPS)bars/=2;
 const size=bars*bar,scale=file.division,steps=ticks=>ticks*BEAT/scale;

 const channels=[],drums=new Map(),sections=new Map(),near=new Map();
 let last=0,cut=0,empty=0,merged=0,notes=0;
 for(const name of drumNames)if(taken.some(r=>r.drums&&file.parts[r.index].notes.some(n=>drumOf(n.key)[1]===name))){
  drums.set(name,channels.length);channels.push({name:instrumentRegistry[name].label,type:name,drum:true});
 }
 const colors=trackColors.length;
 for(const row of taken){
  if(!row.drums)channels.push({name:row.name,...row.sound,color:trackColors[channels.length%colors]});
  const melodic=channels.length-1;
  for(const n of file.parts[row.index].notes){
   const at=Math.floor(steps(n.start)/size),section=sections.get(at)??sections.set(at,new Map()).get(at);
   // Counted in ticks, so that equal bars get equal numbers wherever they lie.
   const start=(n.start*BEAT-at*size*scale)/scale;let length=steps(n.end-n.start);
   const drum=row.drums&&drumOf(n.key),channel=drum?drums.get(drum[1]):melodic,key=drum?limits.STEP_KEY+(drum[2]??0):n.key;
   if(drum){if(!own(n.key))near.set(drum[0],instrumentRegistry[drum[1]].label);length=Math.min(length||1,size-start);}
   else{
    if(!length){empty++;length=limits.MIN_NOTE;}
    if(length>limits.MAX_STEPS-start){cut++;length=limits.MAX_STEPS-start;}
   }
   const mine=section.get(channel)??section.set(channel,new Map()).get(channel),place=key+'/'+start,there=mine.get(place),velocity=n.velocity/limits.MIDI_MAX;
   if(there){merged++;there.length=Math.max(there.length,length);there.velocity=Math.max(there.velocity,velocity);continue;}
   mine.set(place,{key,start,length,velocity});notes++;
   last=Math.max(last,at*size+start+(drum?GRID:length));
  }
 }
 const end=Math.ceil(last/bar-GRID)*bar||bar,patterns=[],known=new Map(),clips=[];
 for(const at of [...sections.keys()].sort((a,b)=>a-b)){
  const parts=[...sections.get(at)].sort((a,b)=>a[0]-b[0]).map(([channel,all])=>[channel,[...all.values()].sort((a,b)=>a.start-b.start||a.key-b.key)]);
  let ringing=0;for(const [channel,all] of parts)if(!channels[channel].drum)for(const n of all)ringing=Math.max(ringing,n.start+n.length);
  const start=at*size,length=Math.max(Math.min(size,end-start),Math.ceil(ringing-GRID)),mark=JSON.stringify(parts);
  let index=known.get(mark);
  if(index===undefined){
   index=patterns.length;known.set(mark,index);
   const to=Math.min(start+size,end)/bar;
   patterns.push({name:to-at*bars>1?'Bars '+(at*bars+1)+'–'+to:'Bar '+(at*bars+1),length:0,parts});
  }
  patterns[index].length=Math.max(patterns[index].length,limits.PATTERN_LENGTHS.find(n=>n>=length));
  clips.push({pattern:index,start,length});
 }

 if(Math.abs(wanted-tempo)>.005)said.push(wanted<limits.TEMPO_MIN||wanted>limits.TEMPO_MAX
  ?'The file plays at '+shown(wanted)+' BPM. A song here goes from '+limits.TEMPO_MIN+' to '+limits.TEMPO_MAX+', so it plays at '+tempo+'.'
  :'The tempo is '+shown(wanted)+' in the file and '+tempo+' here, because a song has a whole number.');
 if(odd)said.push('The time signature of the file is not one of ours, so the bars are drawn in 4/4. The notes stay where they are.');
 const changed=[...(tempoOf.changes?['tempo']:[]),...(sign.changes?['time signature']:[])];
 if(changed.length)said.push('The '+changed.join(' and the ')+(changed.length>1?' change':' changes')+' later in the file. The song keeps the first '+(changed.length>1?'ones':'one')+'.');
 if(near.size){
  const by=new Map();for(const [name,ours] of near)by.set(ours,[...(by.get(ours)??[]),name]);
  said.push('Drums that play on the nearest sound: '+[...by].map(([ours,names])=>list(names)+' on '+ours).join('; ')+'.');
 }
 const of=key=>taken.reduce((n,r)=>n+file.parts[r.index][key],0),hanging=of('hanging'),doubled=merged+of('doubled');
 const left=[...file.left].filter(([,where])=>where.has(null)||taken.some(r=>where.has(file.parts[r.index].channel))).map(([what])=>what);
 if(left.length)said.push('Not taken over: '+left.join(', ')+'.');
 if(hanging)said.push(count(hanging,'note')+(hanging===1?' never ends in the file. It stops':' never end in the file. They stop')+' where the track stops.');
 if(cut)said.push(count(cut,'note is','notes are')+' longer than a pattern can hold and '+(cut===1?'ends':'end')+' sooner.');
 if(empty)said.push(count(empty,'note has','notes have')+' no length in the file and '+(empty===1?'is':'are')+' as short as a note can be.');
 if(doubled)said.push(count(doubled,'note')+' lay on top of another of the same sound. '+(doubled===1?'The two are one note':'Each pair is one note')+' now.');
 return {tempo,numerator,denominator,bar,bars,end,channels,patterns,clips,notes,said,seconds:end*limits.STEP_TIME/tempo};
}

// Characters that a saved step and a saved note take. Together they decide how much fits.
const STEP=50,NOTE=115;
const cells=patterns=>patterns.reduce((n,p)=>n+p.length,0);
export function songSize(project){
 return cells(project.patterns)*project.channels.length*STEP+project.patterns.reduce((n,p)=>n+Object.values(p.notes).reduce((m,all)=>m+all.length,0),0)*NOTE;
}
// How many clips of the plan fit, from the start. All of them: `fits.whole`.
export function fitMidi(plan,into=null){
 const channels=plan.channels.length+(into?.channels.length??0),seen=new Set();
 let size=into?songSize(into)+cells(into.patterns)*plan.channels.length*STEP:0,clips=0;
 for(const clip of plan.clips){
  if(clip.start+clip.length>limits.MIDI_STEPS)break;
  if(!seen.has(clip.pattern)){
   const p=plan.patterns[clip.pattern];size+=p.length*channels*STEP+p.parts.reduce((n,[,all])=>n+all.length,0)*NOTE;
   if(size>limits.MIDI_SONG)break;
   seen.add(clip.pattern);
  }
  clips++;
 }
 const whole=clips===plan.clips.length,all=plan.end/plan.bar,bars=whole?all:Math.round(plan.clips[clips].start/plan.bar);
 return {clips,whole,bars,said:whole?'':clips?'Bars 1 to '+bars.toLocaleString('en')+' fit into '+(into?'this song':'a song')+'. The other '+count(all-bars,'bar is','bars are')+' left out.':into?'This song has no room for these tracks.':'These tracks are too large for a song.'};
}

// Makes the channels, patterns and clips. `others` are the channels a song has already. `rows` are free rows of its Timeline.
function build(plan,others,rows,origin){
 const melodic=plan.channels.filter(c=>!c.drum).length,level=Math.min(1,Math.sqrt(3/Math.max(1,melodic)));
 const channels=plan.channels.map(({name,type,preset,gain,route,color,drum})=>{
  const c=makeChannel(type);c.name=name;
  if(drum)return c;
  const def=plugins.get(type),{values}=def.presets.find(p=>p.name===preset);
  if(def.valueKey){c[def.valueKey]=structuredClone(values);c.preset=preset;}else Object.assign(c,structuredClone(values));
  // Many parts at once would push the master.
  c.route=route;c.color=color;c.volume=Math.round(c.volume*gain*level*100)/100;return c;
 });
 const taken=plan.clips.slice(0,fitMidi(plan,others).clips),made=new Map(),ends=rows.map(()=>0),clips=[];
 for(const clip of taken){
  if(!made.has(clip.pattern)){
   const from=plan.patterns[clip.pattern],p=makePattern(from.name,[...others?.channels??[],...channels],from.length);p.color=trackColors[made.size%trackColors.length];
   for(const [index,all] of from.parts){
    const c=channels[index];
    // Drums that lie on the grid are boxes in the Beat Grid. The rest are notes.
    if(plan.channels[index].drum&&all.every((n,i)=>Number.isInteger(n.start)&&n.start!==all[i+1]?.start))for(const n of all)Object.assign(p.tracks[c.id][n.start],{on:true,velocity:n.velocity,pitch:n.key-limits.STEP_KEY});
    else p.notes[c.id]=all.map(n=>pianoNote(n.key,n.start,n.length,n.velocity));
   }
   made.set(clip.pattern,p);
  }
  // A clip whose notes ring on reaches into the next one, which then lies on another row.
  const row=ends.findIndex(end=>end<=clip.start);ends[row]=clip.start+clip.length;
  clips.push({...patternClip(made.get(clip.pattern),rows[row],origin+clip.start),length:clip.length});
 }
 return {channels,patterns:[...made.values()],clips};
}
// How many rows of the Timeline the clips need.
const rowsFor=plan=>{const ends=[];for(const c of plan.clips){const row=ends.findIndex(end=>end<=c.start);ends[row<0?ends.length:row]=c.start+c.length;}return Math.max(1,ends.length);};

export function midiProject(plan){
 const p=createProject(true),made=build(plan,null,range(limits.TRACKS),0);
 Object.assign(p,{channels:made.channels,patterns:made.patterns,pattern:made.patterns[0].id,tempo:plan.tempo,numerator:plan.numerator,denominator:plan.denominator});
 p.playlist.clips=made.clips;return p;
}
// Where the clips go in a song: from the start on rows that are free there, or else behind everything.
export function midiPlace(plan,project){
 const {clips}=project.playlist,need=rowsFor(plan),free=range(limits.TRACKS).filter(row=>!clips.some(c=>c.track===row&&c.start<plan.end));
 if(free.length>=need)return {rows:free,origin:0};
 const bar=project.numerator*limits.WHOLE_STEPS/project.denominator,end=clips.reduce((n,c)=>Math.max(n,c.start+clipSpan(c)),0);
 return {rows:range(limits.TRACKS),origin:Math.ceil(end/bar-GRID)*bar};
}
// Changes `project`. The caller stops the sound and keeps the undo step.
export function addMidi(plan,project){
 const {rows,origin}=midiPlace(plan,project),made=build(plan,project,rows,origin);
 for(const p of project.patterns)for(const c of made.channels){p.tracks[c.id]=makePattern('',[c],p.length).tracks[c.id];p.notes[c.id]=[];}
 project.channels.push(...made.channels);project.patterns.push(...made.patterns);project.playlist.clips.push(...made.clips);
 return {...made,origin,row:rows[0]};
}
