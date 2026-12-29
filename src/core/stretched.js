// A clip that plays a stretched copy of its sound. `clip.stretch` remembers the original and what was done, so that the copy
// can be made anew from it when the tempo changes, and never from another copy. It changes no sound by itself.
import {TAKE_LONG} from './limits.js';
import {clamp} from './math.js';
import {clipSpan} from './clips.js';
import {takeOf} from './voice-take.js';

// How much longer than the original a copy is.
export const ratioOf=({speed})=>1/speed;
// The original a clip goes back to, and the part of it that the clip plays.
export function originalOf(clip){
 const s=clip.stretch;if(!s)return {id:clip.sampleId,offset:clip.offset,length:clip.length};
 const long=ratioOf(s);return {id:s.from,offset:clip.offset/long,length:clip.length/long};
}
// All clips that change together: the chosen ones of the same sound, and with `pieces` also those of a split that hang on them.
export function together(clip,chosen,clips,pieces=false){
 const same=c=>c.type==='audio'&&takeOf(c)===takeOf(clip),all=new Set([clip,...chosen.filter(same)]);
 for(let more=pieces;more;){more=false;for(const c of clips)if(same(c)&&!all.has(c)&&[...all].some(a=>a.follow===c.id||c.follow===a.id)){all.add(c);more=true;}}
 return clips.filter(c=>all.has(c));
}
// Changes some clips and leaves every other one where it is. The next piece of a split stays too: when the one before it became
// longer or shorter, it no longer follows it.
export function alone(clips,changed,fn){
 const was=new Map(changed.map(c=>[c.id,clipSpan(c)]));fn();
 for(const c of clips)if(was.has(c.follow)&&!changed.includes(c)&&Math.abs(clipSpan(clips.find(p=>p.id===c.follow))-was.get(c.follow))>1e-6)delete c.follow;
}
// Gives a clip the copy. `done` is what goes into the song: from, speed, pitch, way, and tempo when the copy follows the song.
export function putCopy(clip,item,done){
 const now=originalOf(clip),long=ratioOf(done);
 clip.sampleId=item.id;clip.name=item.name;clip.offset=now.offset*long;clip.length=Math.min(now.length*long,Math.max(1e-6,item.duration-clip.offset));clip.stretch={...done};
 // A copy that fits has the tempo of the song. Should it follow the tempo like a record later, it starts from there.
 if(done.tempo){clip.syncTempo=false;clip.sourceBpm=Math.round(done.tempo*done.speed*10)/10;}
}
// Back to the original, at its own speed.
export function takeBack(clip,name=clip.name){
 if(!clip.stretch)return;const now=originalOf(clip);if(clip.stretch.tempo)clip.sourceBpm=clip.stretch.tempo;clip.sampleId=now.id;clip.offset=now.offset;clip.length=now.length;clip.name=name;delete clip.stretch;
}
// How long the chosen take plays for each second of a plain recording. A stretched one, and one that was sung to it, take longer.
const longIn=(clip,take)=>clip.timing?.find(t=>t.take===take)?.long??1;
export const longOf=clip=>longIn(clip,takeOf(clip))*(clip.stretch?ratioOf(clip.stretch):1);
// Another take for a clip. All takes begin at the same moment, and each has its own timing: `clip.timing` keeps the copy of a
// stretched one while another plays, and how much longer it is. `long` is given for a take that is new.
export function otherTake(clip,id,nameOf,long=null){
 const old=takeOf(clip);if(id===old)return;
 const mine=longIn(clip,old),next=long===null?clip.timing?.find(t=>t.take===id)??{}:{long:Math.abs(long-1)<1e-9?1:clamp(long,1/TAKE_LONG,TAKE_LONG)},to=next.long??1,rest=(clip.timing??[]).filter(t=>t.take!==old&&t.take!==id);
 if(mine!==1||clip.stretch)rest.push({take:old,...mine!==1&&{long:mine},...clip.stretch&&{copy:clip.sampleId,stretch:clip.stretch}});
 if(to!==1)rest.push({take:id,long:to});
 takeBack(clip);clip.offset*=to/mine;clip.length*=to/mine;clip.sampleId=id;clip.name=nameOf(id);
 if(next.stretch)putCopy(clip,{id:next.copy,name:nameOf(next.copy),duration:Infinity},next.stretch);
 if(rest.length)clip.timing=rest;else delete clip.timing;
}
// What a clip no longer has to know, because these are all its takes.
export function keepTakes(clip,takes){
 if(takes.length>1)clip.takes=takes;else delete clip.takes;
 const rest=takes.length>1?clip.timing?.filter(t=>takes.includes(t.take)):null;if(rest?.length)clip.timing=rest;else delete clip.timing;
}
// The clips whose copy was made for another tempo.
export const outOfTime=(clips,tempo)=>clips.filter(c=>c.stretch?.tempo&&Math.abs(c.stretch.tempo*c.stretch.speed-tempo)>1e-6);
