import {clamp,range,unswung} from './math.js';
import {Project,newId,selectedPattern,patternById} from './project.js';
import {sustains} from './registry.js';
import {automationEvents,slicePoints} from './automation.js';
import {playedIn} from './arp.js';
// Clips use sixteenths for placement. Audio offsets and lengths are seconds,
// Sync keeps a clip's beat length constant by resampling the source.
import * as limits from './limits.js';
const requestedRate=(c,tempo=Project.tempo)=>c.syncTempo?tempo/c.sourceBpm:1;
const clipRate=(c,tempo=Project.tempo)=>clamp(requestedRate(c,tempo),limits.CLIP_MIN_RATE,limits.CLIP_MAX_RATE);
const sourceStep=(c,tempo=Project.tempo)=>limits.STEP_TIME/tempo*clipRate(c,tempo);
const clipSpan=(c,tempo=Project.tempo)=>c.type==='audio'?c.length/sourceStep(c,tempo):c.length;
// Split anchors store the predecessor ID. Recompute fractional starts from
// source seconds so tempo changes do not introduce a gap or a double hit. Returns
// the pieces that lost their left half: gone, of another sound or on another track.
// Pieces of one recording belong together, also when another take was chosen for one of them.
// So do a piece and a stretched copy of another one.
const soundOf=c=>c.stretch?.from??c.sampleId;
const sameSound=(a,b)=>soundOf(a)===soundOf(b)||a.takes?.includes(soundOf(b))||b.takes?.includes(soundOf(a));
function alignSplits(clips=Project.playlist.clips,tempo=Project.tempo){
 const byId=new Map(clips.map(c=>[c.id,c]));
 const done=new Set(),loose=[];
 for(const clip of clips){
  if(!clip.follow||done.has(clip))continue;
  const chain=[],seen=new Set();
  let c=clip;
  while(c.follow&&!done.has(c)){
   const parent=byId.get(c.follow);
   if(!parent||parent.type!=='audio'||!sameSound(parent,c)||parent.track!==c.track||seen.has(parent)||parent===c){
    delete c.follow;loose.push(c);break;
   }
   seen.add(c);chain.push(c);c=parent;
  }
  while(chain.length){
   const next=chain.pop();next.start=c.start+clipSpan(c,tempo);done.add(next);c=next;
  }
 }
 return loose;
}
function copyRun(list){
 const ids=new Map(list.map(c=>[c.id,newId()]));
 return list.map(c=>{
  const next={...(c.type==='automation'?structuredClone(c):c),id:ids.get(c.id)};
  if(ids.has(c.follow))next.follow=ids.get(c.follow);else delete next.follow;
  return next;
 });
}
export function placeAudio(item,track,start,project=Project){
 const clip={id:newId(),type:'audio',track,start,sampleId:item.id,name:item.name,offset:0,length:item.duration,syncTempo:false,sourceBpm:project.tempo};
 project.playlist.clips.push(clip);return clip;
}
export function splitAt(clip,step,project=Project){
 const size=(step-clip.start)*(clip.type==='audio'?sourceStep(clip,project.tempo):1);
 if(!Number.isFinite(size)||size<=0||clip.length-size<.000001)return;
 const right={...clip,id:newId(),start:step,length:clip.length-size,offset:clip.offset+size};
 if(clip.type==='automation'){
  right.offset=0;right.target={...clip.target};
  const left=slicePoints(clip.points,0,size);
  right.points=slicePoints(clip.points,size,clip.length);
  if(left.length>limits.POINTS_MAX||right.points.length>limits.POINTS_MAX)return;
  clip.points=left;
 }
 if(clip.type==='audio'){
  for(const piece of project.playlist.clips)if(piece.follow===clip.id)piece.follow=right.id;
  right.follow=clip.id;
 }
 clip.length=size;project.playlist.clips.push(right);return right;
}
export function detachMoved(clips,selected){
 for(const c of clips)if(c.follow&&selected.has(c.id)!==selected.has(c.follow))delete c.follow;
}
function songLength(){
 return Math.max(1,Project.playlist.clips.reduce((end,c)=>Math.max(end,Math.ceil(c.start+clipSpan(c)-1e-8)),0));
}
// One clip that goes round and round while somebody chooses a sound for it, alone or with the song: {clip, region, alone, play}.
// `clip` is its ID, and `play` stands in for it, with an audio buffer as `sound`. Nothing of this is in the song.
let round=null;
const setRound=to=>{round=to;},roundNow=()=>round;
function audibleClips(only=null){
 const {tracks,clips}=Project.playlist,solo=tracks.some(t=>t.solo),heard=c=>!tracks[c.track].mute&&(!solo||tracks[c.track].solo);
 if(!only)return patternRuns(clips.filter(heard));
 return patternRuns(clips.filter(c=>c.id===only.clip||heard(c)&&(!only.alone||c.type==='automation')).map(c=>c.id===only.clip&&only.play||c));
}
function patternRuns(clips){
 const sorted=[...clips].sort((a,b)=>a.track-b.track||a.start-b.start);
 // A split is initially transparent. Adjacent pieces of one source play
 // through without a second fade or a note-off until moved or trimmed apart.
 const runs=[];
 for(const clip of sorted){
  if(clip.type==='automation'){runs.push(clip);continue;}
  const prev=runs.at(-1);
  if(prev&&prev.track===clip.track&&prev.type===clip.type&&prev.patternId===clip.patternId&&prev.sampleId===clip.sampleId&&clipRate(prev)===clipRate(clip)&&
   Math.abs(prev.start+clipSpan(prev)-clip.start)<1e-8&&Math.abs(prev.offset+prev.length-clip.offset)<1e-8){
   prev.length+=clip.length;
  }else runs.push({...clip});
 }
 return runs;
}
function timeline(scope=round?'round':Project.mode==='pat'?'pattern':Project.loop&&Project.playlist.useRegion?'region':'song'){
 const pattern=selectedPattern();
 if(scope==='pattern')return range(pattern.length).map(i=>({pattern,i}));
 const [left,right]=scope==='round'?round.region:scope==='region'?Project.playlist.region:[0,songLength()];
 const frames=range(right-left).map(i=>({pattern,i:(i+left)%pattern.length,empty:true}));
 frames.origin=left;frames.clips=audibleClips(scope==='round'?round:null);
 // The first pattern at a position drives the rack display and recording.
 // All overlapping clips are scheduled independently below.
 for(const clip of frames.clips){
  if(clip.type!=='pattern')continue;
  const p=patternById(clip.patternId);
  for(let x=Math.max(clip.start,left);x<Math.min(clip.start+clip.length,right);x++){
   if(frames[x-left].empty)frames[x-left]={pattern:p,i:(x-clip.start+clip.offset)%p.length,clip};
  }
 }
 return frames;
}
function songScore(frames){
 const events=[{pos:0,silence:true},...automationEvents(frames,Project.swing,Project.channels)],left=frames.origin,right=left+frames.length;
 for(const clip of frames.clips){
  if(clip.type==='automation')continue;
  if(clip.start>=right||clip.start+clipSpan(clip)<=left)continue;
  if(clip.type==='audio'){
   const t=Math.max(clip.start,left);
   const skip=(t-clip.start)*sourceStep(clip);
   const duration=Math.min((clip.length-skip)/clipRate(clip),(right-t)*(limits.STEP_TIME/Project.tempo));
   events.push({...unswung(t-left,frames.length,Project.swing,left),audio:clip,offset:clip.offset+skip,duration});
   continue;
  }
  const p=patternById(clip.patternId),stop=Math.min(clip.start+clip.length,right);
  const from=Math.max(clip.start,left);
  for(let x=from;x<stop;x++){
   const i=(x-clip.start+clip.offset)%p.length;
   events.push({pos:x-left,pattern:p,i,clip});
  }
  const first=from-(from-clip.start+clip.offset)%p.length,played=new Map(Project.channels.map(c=>[c,playedIn(p,c)]));
  for(let start=first;start<stop;start+=p.length){
   for(const channel of Project.channels){
    for(const {note,start:at,length,...hit} of played.get(channel)){
     const x=start+at;
     const end=Math.min(x+length,stop,start+p.length);
     if(at>=p.length||end<=from||x>=stop)continue;
     // If a region begins inside a held chord, start the remaining gate.
     // Drum hits and one-shots belong only to their original onset.
     if(x<from&&!sustains(channel))continue;
     const onset=Math.max(from,x);
     events.push({pos:onset-left,pattern:p,channel,note,clip,span:end-onset,...hit});
    }
   }
  }
 }
 return events.sort((a,b)=>a.pos-b.pos||(b.early||0)-(a.early||0));
}
function clipVersion(clip){
 return [clip.track,clip.start,clip.offset,clip.length,clip.sampleId,clipRate(clip),Project.playlist.tracks[clip.track].route].join('/');
}
function scoreEvents(frames){
 const events=[];
 frames.forEach(({pattern,i},pos)=>{
  events.push({pos,pattern,i});
  if(i!==0)return;
  for(const c of Project.channels){
   for(const {note,start,length,...hit} of playedIn(pattern,c)){
    if(start>=0&&start<pattern.length)events.push({pos:pos+start,pattern,channel:c,note,...hit,...hit.octave===undefined?{}:{span:length}});
   }
  }
 });
 return events.sort((a,b)=>a.pos-b.pos);
}
export {setRound,roundNow,requestedRate,clipRate,sourceStep,clipSpan,alignSplits,copyRun,songLength,audibleClips,patternRuns,timeline,songScore,clipVersion,scoreEvents};
