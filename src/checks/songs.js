// Whole songs: the ten made in Phase 27, and the one that was
// written by hand from docs/FORMAT.md. Each opens, saves unchanged and is heard.
import example from '../../docs/FORMAT-EXAMPLE.json';
import song04 from '../../test/songs/04 Shaken Not Stirred.json';
import song05 from '../../test/songs/05 Exact Change Only.json';
import song06 from '../../test/songs/06 Neon Refill.json';
import song07 from '../../test/songs/07 Hot Aisle.json';
import song08 from '../../test/songs/08 Coin Slot.json';
import song10 from '../../test/songs/10 Log Can.json';
import song11 from '../../test/songs/11 Two Cans Deep.json';
import song14 from '../songs/Night Stocker.json';
import song16 from '../../test/songs/16 High Score Soda.json';
import song22 from '../../test/songs/22 Free Refill.json';
import {unknownFields} from '../core/format.js';
import {barSize} from '../core/project.js';
import {engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {projectDocument} from '../ui/projects.js';
import {traced} from './trace.js';
import {close} from './wrong-sound.js';

// Bars of the song in which each channel has a step or note that plays.
export function busyBars(p,bar){
 const busy=new Map(p.channels.filter(c=>!c.mute).map(c=>[c.id,new Set()]));
 for(const clip of p.playlist.clips)if(clip.type==='pattern'&&!p.playlist.tracks[clip.track].mute){
  const q=p.patterns.find(q=>q.id===clip.patternId);
  for(const [id,bars] of busy)for(let x=0;x<clip.length;x++){
   const i=(x+clip.offset)%q.length,step=q.tracks[id][i];
   if(step.on&&step.velocity&&step.chance===1||q.notes[id].some(n=>n.velocity&&Math.floor(n.start)===i))bars.add(Math.floor((clip.start+x)/bar));
  }
 }
 return busy;
}
export async function songChecks({test,assert,log,loadDocument,until}){
 const heard=async text=>{
  const doc=JSON.parse(text);await loadDocument(structuredClone(doc));close();
  assert(!unknownFields(doc).length,'unknown fields '+unknownFields(doc));
  const saved=projectDocument(),now=JSON.parse(JSON.stringify({...saved,savedBy:doc.savedBy}));
  for(const key of new Set([...Object.keys(doc),...Object.keys(now)]))assert(sorted(now[key])===sorted(doc[key]),'saving changed '+key+' '+Object.keys({...doc[key],...now[key]}).filter(k=>sorted(now[key]?.[k])!==sorted(doc[key]?.[k])).map(k=>k+' '+sorted(doc[key]?.[k])+' → '+sorted(now[key]?.[k])).join().slice(0,300));
  const bar=barSize(),busy=busyBars(doc.project,bar),{result,rows}=await traced(()=>renderAudio('song'));
  const seconds=bar*engine.stepSeconds,rate=result.sampleRate,left=result.getChannelData(0),right=result.getChannelData(1),levels=[];
  for(const [id,bars] of busy)for(const n of bars){
   assert(rows.some(r=>r[2]===id&&Math.floor(r[0]/bar+1e-9)===n),'channel '+id+' plays nothing in bar '+(n+1));
   if(levels[n]!==undefined)continue;
   let sum=0,count=0;for(let i=Math.floor(n*seconds*rate),end=Math.min(left.length,Math.floor((n+1)*seconds*rate));i<end;i++){sum+=left[i]**2+right[i]**2;count+=2;}
   levels[n]=10*Math.log10(sum/count);assert(levels[n]>-45,'bar '+(n+1)+' is at '+levels[n]+' dB');
  }
  const found=levels.filter(x=>x!==undefined);assert(found.length,'no bar has anything to play');return found;
 };
 for(const text of [song16,song04,song05,song06,song07,song08,song10,song11,song14,song22]){
  const {name}=JSON.parse(text);
  await test('Phase 27.7 · test song “'+name+'” opens, saves unchanged and sounds in every bar with notes or steps',async()=>{
   const levels=await heard(text);log('Phase 27.7 '+name+', quietest bar',Math.min(...levels).toFixed(1)+' dB of '+levels.length+' bars');
  });
 }
 await test('Phase 27.7 · the song written by hand from docs/FORMAT.md opens, saves unchanged and plays',async()=>{
  assert((await heard(example)).length===2,'bars');
  engine.position=0;const {rows}=await traced(async()=>{await engine.play();const from=engine.ctx.currentTime;try{await until(()=>engine.ctx.currentTime>from+.6,'the song to run',5000);}finally{engine.halt(true);}});
  assert([10,11,12].every(id=>rows.some(r=>r[2]===id)),'live '+JSON.stringify(rows.map(r=>r[2])));
 });
}
const sorted=x=>JSON.stringify(x,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(key=>[key,v[key]])):v);
