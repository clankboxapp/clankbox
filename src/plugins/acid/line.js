// The line of an Acid Bass as sixteen steps. It is nothing but the notes of the Piano Roll: a loud one is an accent, and one
// that lasts into the next slides there. So nothing new has to be saved.
import {guessScale,scales} from '../../core/scale.js';
import {pianoNote} from '../../core/project.js';
import {LOUD} from './plugin.js';

export const PLAIN=.8,LONG=1.1,SHORT=.6,LOWEST=24,HIGHEST=64;
const stepOf=n=>Math.floor(n.start+.05);
// Per step the note that begins there, whether it is loud, and whether it reaches into the step behind it.
export function readLine(notes,from=0,count=16){
 const line=Array(count).fill(null);
 for(const n of notes){const i=stepOf(n)-from;if(i>=0&&i<count&&(!line[i]||n.start<line[i].note.start))line[i]={note:n,key:n.key,accent:n.velocity>=LOUD,slide:n.start+n.length>stepOf(n)+1.02};}
 return line;
}
export const inScale=(key,{root,mode})=>scales[mode].includes(((key-root)%12+12)%12);
// The next key up or down that belongs to the song.
export function nextKey(key,by,song){let k=key;do k+=Math.sign(by);while(k>LOWEST&&k<HIGHEST&&!inScale(k,song));return Math.min(HIGHEST,Math.max(LOWEST,k));}
export const lengthOf=(note,slide)=>slide?LONG:Math.min(1,note.length);
// A line in the key of the song. It begins on the root and comes back to it often, says something in the first half and says it
// a little differently in the second one, as people do. `bar` is how many steps belong together.
export function rollLine(song,length,bar=16,random=Math.random){
 const pick=list=>{let at=random()*list.reduce((s,[,w])=>s+w,0);return (list.find(([,w])=>(at-=w)<0)??list.at(-1))[0];},low=36+((song.root+4)%12)-4,has=d=>scales[song.mode].includes(d);
 // What a step may be, seen from the root: mostly the root and its octave, then the colour of the key.
 const steps=[[0,5],[12,2.6],[has(3)?3:4,1.7],[7,1.3],[has(10)?10:11,1.5],[5,.9],[has(1)?1:2,.6],[-2,has(10)?.8:0],[has(3)?15:16,.5]];
 const part=Math.max(1,Math.ceil(bar/2)),busy=.62+random()*.26,slides=.16+random()*.18,loud=.2+random()*.16,one=()=>({on:random()<busy,by:pick(steps),accent:random()<loud,slide:random()<slides});
 const first=Array.from({length:part},one);first[0]={...first[0],on:true,by:0,accent:random()<.6};
 // Fewer than five of eight is a gap and not a line.
 for(let i=1,left=Math.ceil(part*.6)-first.filter(s=>s.on).length;left>0&&i<part*8;i++){const s=first[Math.floor(random()*part)];if(!s.on){s.on=true;left--;}}
 const line=Array.from({length},(_,i)=>{
  const at=i%bar,same=first[at%part],change=Math.floor(at/part)+Math.floor(i/bar)*.7;return at&&random()<change*.28?one():{...same};
 });
 if(line.filter(s=>s.on).length<length*.4)for(let i=0;i<length;i+=2)line[i].on=true;
 // At least one slide and one accent in each bar, or it would be any bass.
 for(let at=0;at<length;at+=bar){
  const mine=[...line.keys()].slice(at,Math.min(length,at+bar)),pairs=mine.filter(i=>line[i].on&&line[i+1]?.on);
  if(pairs.length&&!pairs.some(i=>line[i].slide))line[pairs[Math.floor(random()*pairs.length)]].slide=true;
  const on=mine.filter(i=>line[i].on);if(on.length&&!on.some(i=>line[i].accent))line[on[Math.floor(random()*on.length)]].accent=true;
 }
 return line.flatMap((s,i)=>s.on?[pianoNote(low+s.by,i,s.slide&&line[i+1]?.on?LONG:SHORT,s.accent?1:PLAIN)]:[]);
}
// The same for a pattern of a song. Only a line that leaves the song in its key counts, or the next one would wander off.
// `part` is {from, count}: only what begins in these steps is new, and the notes around them stay the very same. Nothing slides out of it.
export function rollFor(project,pattern,channel,bar,random=Math.random,part=null){
 const inside=n=>!part||stepOf(n)>=part.from&&stepOf(n)<part.from+part.count,stay=pattern.notes[channel.id].filter(n=>!inside(n));
 const song=guessScale(project),same=notes=>{
  const other={...pattern,tracks:{...pattern.tracks,[channel.id]:pattern.tracks[channel.id].map((s,i)=>inside({start:i})?{...s,on:false}:s)},notes:{...pattern.notes,[channel.id]:notes}},told=guessScale({...project,patterns:project.patterns.map(p=>p===pattern?other:p)});return told.root===song.root&&told.mode===song.mode;
 };
 let notes;for(let i=0;i<60;i++){notes=[...stay,...rollLine(song,pattern.length,bar,random).filter(inside)];if(part)for(const n of notes)if(!stay.includes(n)&&n.start===part.from+part.count-1)n.length=SHORT;if(same(notes))break;}
 return notes;
}
