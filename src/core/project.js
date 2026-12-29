import {channelColors} from '../theme.js';
import {clamp,range,pad} from './math.js';
import {drumNames,instrumentRegistry,effectTypes,capabilities,instrumentFor,defaultsFor,pluginRef} from './registry.js';
import * as limits from './limits.js';
import {FORMAT,build,needsOf,projectVersion,screenFields} from './format.js';
import {canRouteIn} from './routing.js';
// New IDs count on from the highest one in the song. An opened file may hold
// very high ones. Those are only avoided, so that the count never reaches the limit.
const ID_ROOM=Math.floor(limits.ID_LIMIT/2),highIds=new Set();
let idCounter=0;
const newId=()=>{do idCounter++;while(highIds.has(idCounter));return idCounter;};
export function reserveId(id){
 if(!Number.isSafeInteger(id))return;
 if(id>ID_ROOM)highIds.add(id);else idCounter=Math.max(idCounter,id);
}
function pianoNote(key,start,length,velocity=.82,pan=0){
 return {id:newId(),key,start,length,velocity,pan};
}
const defaultPerformance=()=>({octave:4,velocity:.82,quantize:true,countIn:false});
const performanceSettings=defaultPerformance();
function makeChannel(type){
 const definition=instrumentRegistry[type];
 const c={id:newId(),name:definition.label,type,...pluginRef(definition),pan:0,mute:false,solo:false,route:1,pitch:0,targets:[],macros:[],app:{},
  ...structuredClone(definition.defaults)};
 if(!definition.valueKey)Object.assign(c,defaultsFor(definition));
 return c;
}
function newStep(){ return {on:false,velocity:.85,pitch:0,chance:1}; }
function makePattern(name,channels,length=limits.DEFAULT_STEPS){
 const tracks={},notes={};
 for(const c of channels){tracks[c.id]=range(length).map(newStep);notes[c.id]=[];}
 return {id:newId(),name,color:channelColors.grape,length,tracks,notes};
}
function makeFx(type,amount=effectTypes[type].mix){
 const values=defaultsFor(effectTypes[type]);
 return {id:newId(),type,...pluginRef(effectTypes[type]),bypass:false,mix:amount,values};
}
function makeStrip(id){
 const names=['Master','Drums','Bass','Synth'];
 const {tangerine,coral,fizz,orchid,mint,sky,lemon,aqua,cloud}=channelColors,colors=[tangerine,coral,fizz,orchid,mint,sky,lemon];
 const strip={id,name:names[id]||(id>limits.LAST_INSERT?'Aux '+String.fromCharCode(65+id-limits.FIRST_RETURN):'Insert '+pad(id)),
  color:colors[id]||(id>limits.LAST_INSERT?aqua:cloud),volume:id===0?.8:1,pan:0,width:1,mute:false,solo:false,invert:false,
  output:0,sends:Array(limits.SENDS).fill(0),slots:Array(limits.SLOTS).fill(null)};
 if(id===0){strip.pitch=0;strip.slots[0]=makeFx('limiter');}
 if(id===limits.FIRST_RETURN){strip.name='Room';strip.slots[0]=makeFx('reverb',1);strip.volume=.68;}
 return strip;
}
const mixTracks=()=>[Project.master,...Project.mixer];
const stripById=id=>id?Project.mixer[id-1]:Project.master;
const dBToGain=value=>10**(value/20);
const canRoute=(id,to)=>canRouteIn(Project,id,to);
function createProject(blank=false,performance=defaultPerformance()){
 const channels=drumNames.slice(0,8).map(makeChannel);
 const synth=makeChannel('synth');channels.push(synth);
 const patterns=(blank?[1]:[1,2,3]).map(n=>makePattern('Pattern '+n,channels));
 const mixer=range(limits.LAST_STRIP).map(i=>makeStrip(i+1));
 // The demo feeds the Room return. A Blank starts dry.
 if(!blank){programDemo(channels,synth,patterns);mixer[0].sends[0]=.085;mixer[2].sends[0]=.19;}
 const master=makeStrip(0);
 // Below the Limiter's ceiling a Blank passes unchanged, the same in every browser.
 if(blank){master.slots[0]=makeFx('limiter2');master.slots[0].values.threshold=0;}
 return {channels,patterns,samples:[],pattern:patterns[0].id,playlist:starterPlaylist(patterns,blank),
  tempo:blank?120:122,numerator:4,denominator:4,swing:0,mode:'pat',loop:true,metro:false,metroVolume:.28,record:false,
  performance,master,mixer,preview:.65,file:{madeBy:build,fields:{},project:{}},history:{past:[],future:[]}};
}
function programDemo(channels,synth,patterns){
 function fill(p,i,indices,velocities=[.9],pitches=[0]){
  indices.forEach((n,j)=>Object.assign(patterns[p].tracks[channels[i].id][n-1],
    {on:true,velocity:velocities[j%velocities.length],pitch:pitches[j%pitches.length]}));
 }
 for(const p of [0,2]){
  fill(p,0,[1,5,9,13],[1,.94,.98,.94]);
  fill(p,1,[5,13],[.89,.99]);
  fill(p,2,[5,13],[.76,.88]);
  fill(p,3,[1,3,5,7,9,11,13,15,16],[.54,.87,.53,.75,.57,.87,.55,.79,.42]);
  fill(p,4,[4,12],[.64,.73]);
  fill(p,5,p===0?[15]:[10,11,15,16],[.74,.68,.76,.62],[0,-3,-5,-7]);
  fill(p,6,[7,10,16],[.75,.50,.67],[0,3,0]);
  fill(p,7,[1,7,9,12,15],[.89,.71,.91,.68,.84],[0,0,-4,3,-2]);
 }
 fill(1,7,[1,4,7,9,11,14,16],[.9,.63,.79,.92,.75,.68,.8],[0,7,3,-4,-4,3,-2]);
 fill(1,0,[1,7,9,14],[.95,.8]);
 fill(1,3,[3,7,11,15],[.74,.62]);
 fill(1,2,[5,13]);
 fill(2,1,[8,12,16],[.37,.42,.56]);
 const chords=[[57,60,64],[53,57,60],[55,60,64],[55,59,62]];
 chords.forEach((keys,beat)=>keys.forEach((key,i)=>{
  patterns[0].notes[synth.id].push(pianoNote(key,beat*4,3.55,.78-i*.06));
  patterns[2].notes[synth.id].push(pianoNote(key,beat*4+i,1.85,.75));
 }));
 patterns[1].color=channelColors.mint;patterns[2].color=channelColors.tangerine;
}
const byId=id=>Project.channels.find(c=>c.id===id);
const patternById=id=>Project.patterns.find(p=>p.id===id);
const selectedPattern=()=>patternById(Project.pattern);
const beatSize=()=>limits.WHOLE_STEPS/Project.denominator;
const barSize=()=>beatSize()*Project.numerator;
function patternClip(p,track,start){
 return {id:newId(),type:'pattern',patternId:p.id,track,start,length:p.length,offset:0};
}
const trackColors=['grape','mint','tangerine','sky','fizz','lemon','coral','aqua','orchid','lime','blueberry','cloud'].map(name=>channelColors[name]);
function starterPlaylist(patterns,blank=false){
 const tracks=range(limits.TRACKS).map(i=>({name:(!blank&&['Groove','Break','Variation'][i])||'Track '+(i+1),
  color:trackColors[i%trackColors.length],mute:false,solo:false,route:0}));
 return {tracks,clips:blank?[]:[0,0,1,2,0,2,1,2].map((i,j)=>patternClip(patterns[i],i,j*limits.DEFAULT_STEPS)),region:[0,64],useRegion:false};
}
// Records inside a channel that name a library sound in `sampleId`.
const soundSlots=c=>instrumentFor(c)?.sounds?.(c)??(capabilities(c).trim&&c.zones||[]);
// Does this channel, or one of its pads, play into a mixer strip?
const feeds=(c,id)=>c.route===id||!!instrumentFor(c)?.outputs?.(c).has(id);
function sampleRefs(data){
 const ids=data.channels.flatMap(c=>[...capabilities(c).refs.map(key=>c[key]),...soundSlots(c).map(slot=>slot.sampleId)]);
 return new Set(ids.concat(data.playlist.clips.flatMap(c=>[c.sampleId,c.stretch?.from,...c.takes??[],...(c.timing??[]).map(t=>t.copy)])).filter(Boolean));
}
// Point every use of a library sound at another ID. `links` maps old to new.
function relinkSounds(data,links){
 const move=(item,key)=>{if(links.has(item[key]))item[key]=links.get(item[key]);};
 for(const c of data.channels){
  for(const key of capabilities(c).refs)move(c,key);
  for(const slot of soundSlots(c))move(slot,'sampleId');
 }
 for(const c of data.playlist.clips){move(c,'sampleId');if(c.stretch)move(c.stretch,'from');if(c.takes?.some(id=>links.has(id)))c.takes=[...new Set(c.takes.map(id=>links.get(id)??id))];
  if(c.timing)c.timing=c.timing.map(t=>{const next={...t,...t.stretch&&{stretch:{...t.stretch}}};move(next,'take');move(next,'copy');if(next.stretch)move(next.stretch,'from');return next;}).filter((t,i,all)=>all.findIndex(o=>o.take===t.take)===i);
 }
}
// A song whose Timeline has something to play opens in Song, every other one in Pattern.
const opensIn=project=>project.playlist.clips.some(c=>c.type!=='automation')?'song':'pat';
function startupChannel(){
 return (Project.channels.find(c=>capabilities(c).startup)||Project.channels.find(c=>capabilities(c).pitched)||Project.channels[0]).id;
}
const Project=createProject(false,performanceSettings);
function samplerDefaults(item,duration=item.duration){
 return {...defaultsFor(instrumentRegistry.sampler),sampleId:item.id,root:item.rootNote??60,zones:[],start:0,end:duration,loopStart:0,loopEnd:duration,pitch:0};
}
function sampleRateFor(c,note){
 const semitones=note-c.root+c.pitch+c.fine/100+Project.master.pitch;
 return clamp(c.rate*2**(semitones/12),1/limits.SAMPLE_RATE_FACTOR,limits.SAMPLE_RATE_FACTOR);
}
function setBoundary(c,key,value,sampleRate,d){
 const min=1/sampleRate;
 value=Math.round(value*sampleRate)/sampleRate;
 if(key==='start')c.start=clamp(value,0,c.end-min);
 if(key==='end')c.end=clamp(value,c.start+min,d);
 if(key==='loopStart')c.loopStart=clamp(value,c.start,c.loopEnd-min);
 if(key==='loopEnd')c.loopEnd=clamp(value,c.loopStart+min,c.end);
 c.loopStart=clamp(c.loopStart,c.start,c.end-min);
 c.loopEnd=clamp(c.loopEnd,c.loopStart+min,c.end);
}
function stateMark(source=Project){
 const {history,record,file,...music}=source;
 for(const key of screenFields)delete music[key];
 return JSON.stringify(music);
}
export function toDocument(source,name,samples){
 const {history,record,file,samples:refs,...music}=source;
 return structuredClone({format:FORMAT,version:projectVersion,madeBy:file.madeBy,savedBy:build,needs:needsOf(source),name,...file.fields,
  project:{...music,...file.project},samples:samples??refs});
}
export {trackColors,idCounter,newId,pianoNote,defaultPerformance,performanceSettings,makeChannel,newStep,makePattern,makeFx,makeStrip,
 mixTracks,stripById,dBToGain,canRoute,createProject,byId,patternById,selectedPattern,beatSize,barSize,patternClip,
 feeds,soundSlots,starterPlaylist,relinkSounds,sampleRefs,startupChannel,opensIn,Project,samplerDefaults,sampleRateFor,setBoundary,stateMark};
