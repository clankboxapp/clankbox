// Tune for a recording: Natural and Hard move the voice to the notes of a key, Robot puts every word on one note or on the chords
// of the song. The result is one more take beside the one that was sung, so nothing is lost, and it plays and exports like every
// other sound. The work itself is core/pitch.js and core/robot.js.
import * as limits from '../core/limits.js';
import {colors} from '../theme.js';
import {range} from '../core/math.js';
import {Project} from '../core/project.js';
import {freeName} from '../core/free-name.js';
import {FRAME,findPitch,guessKey,heardShare,mono,movePitch,noteOf,planNotes} from '../core/pitch.js';
import {robotVoice} from '../core/robot.js';
import {notesNear,songChords} from '../core/chords.js';
import {guessScale,scales} from '../core/scale.js';
import {sourceStep} from '../core/clips.js';
import {longOf,otherTake} from '../core/stretched.js';
import {takesOf,voiceFile} from '../core/voice-take.js';
import {engine} from '../engine/audio-engine.js';
import {library,noteName} from '../storage/library.js';
import {$,btn,canvas2d,el,options,toast,toggle} from './dom.js';
import {field,modal} from './controls.js';
import {loadForPlacement,safe} from './browser.js';
import {editPlaylist,placed} from './playlist.js';
import {onPhone} from './phone.js';
import {openSheet,songPage} from './phone-pages.js';
import {timingOf} from './steps-or-notes.js';
import {roundButtons} from './round.js';
import {takesWindow} from './takes.js';

const NOTES=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'],TUNED=/ · Tuned( \d+)?$/;
// How strict each way is. As sung is there to compare, and Robot does not listen to notes.
const SUNG='As sung',ROBOT='Robot',STRICT={Natural:.35,Hard:1},WAYS=[[SUNG,'What you recorded, to compare'],['Natural','In key, and still a singer'],['Hard','Flat notes that jump, without slides'],[ROBOT,'Every word on one note, or on the chords of your song. Works with speech and rap too']];
// Below this share of a recording there is no clear voice to move. How many finished ways are kept to switch between.
const CLEAR=.35,KEPT=6,CHORDS='chords',LOWEST_CHORD=55;
const nameOf=id=>library.item(id)?.name??'Voice';
// A tuned take is made anew from what was sung, as long as that is there. Twice corrected sounds worse than once. What was
// stretched is tuned as it is heard, so it keeps its length and its place in the song.
export function sungOne(clip){
 const now=clip.sampleId,name=nameOf(now);return TUNED.test(name)?[...takesOf(clip),...(clip.timing??[]).map(t=>t.copy)].find(id=>nameOf(id)===name.replace(TUNED,''))??now:now;
}
let last='Natural';
export function tuneWindow(clip=placed().find(c=>c.type==='audio')){
 if(!clip)return;
 const box=modal('Tune voice'),{id}=clip,here=()=>Project.playlist.clips.find(c=>c.id===id),source=sungOne(clip),set={way:last,root:9,mode:'Minor',note:45},ready=new Map();
 let open=true,pitch=null,sound=null,plan=null,buffer=null,middle=45,clear=false,chords=[],count=0;
 $('dialog').addEventListener('close',()=>{open=false;listen.stop();},{once:true});
 // Works in short pieces, so that the page stays alive and the sound does not stop. Ends early when something else is wanted.
 const work=async(steps,say,wanted=()=>true)=>{for(let t=performance.now();;){const {done,value}=steps.next();if(done)return value;if(performance.now()-t>limits.TUNE_SLICE){said.textContent=say+' '+Math.round(value*100)+'%';await new Promise(ok=>setTimeout(ok));if(!open||!wanted())return null;t=performance.now();}}};
 const said=el('p','infoLine','Listening to your voice…'),picture=el('canvas','tunePicture'),ways=el('div','segment tuneWays');said.setAttribute('role','status');picture.setAttribute('role','img');
 const keys=el('div','tuneKeys inPairs'),root=field(keys,'Key',el('select')),mode=field(keys,'Scale',el('select')),robot=el('div','tuneKeys inPairs'),note=field(robot,'Robot sings',el('select'));
 options(root,NOTES.map((n,i)=>[i,n]),set.root);options(mode,Object.keys(scales).map(n=>[n,n==='Chromatic'?'All notes':n]),set.mode);options(note,[[45,noteName(45)]],45);
 for(const [name,help] of WAYS)ways.append(btn(name,help,()=>{set.way=name;change();}));
 box.append(ways,keys,robot);
 root.onchange=()=>{set.root=Number(root.value);change();};mode.onchange=()=>{set.mode=mode.value;change();};note.onchange=()=>{set.note=note.value===CHORDS?CHORDS:Number(note.value);change();};
 // What Robot sings from when on, in seconds of the recording.
 const line=()=>{
  if(set.note!==CHORDS)return [{at:0,notes:[set.note]}];
  const c=here()??clip,step=sourceStep(c),near=Math.max(middle+5,LOWEST_CHORD),all=chords.map(({at,keys})=>({at:c.offset+(at-c.start)*step,notes:[...new Set([...notesNear(keys.slice(0,1),near-12),...notesNear(keys,near)])]})),first=Math.max(0,all.findLastIndex(l=>l.at<=0));
  return all.slice(first).map((l,i)=>i?l:{...l,at:0});
 };
 const can=()=>!!sound&&(set.way===ROBOT||set.way===SUNG||!!pitch?.some(Boolean));
 const change=()=>{
  if(set.way!==SUNG)last=set.way;WAYS.forEach(([name],i)=>toggle(ways.children[i],name===set.way));keys.hidden=set.way===ROBOT;robot.hidden=!keys.hidden;root.disabled=mode.disabled=set.way===SUNG;if(!sound)return;
  plan=pitch&&planNotes(pitch,{keys:scales[set.mode].map(k=>(k+set.root)%12),strict:STRICT[set.way]??0,amount:set.way===SUNG?0:1});
  listen.alone.disabled=listen.both.disabled=!can();keep.disabled=set.way===SUNG||!can();say();draw();listen.refresh();
 };
 const say=()=>{said.textContent=!clear&&set.way!==SUNG?'Clankbox can’t hear a clear voice here. Try closer to the microphone.'+(set.way===ROBOT?' Robot works all the same.':''):{[SUNG]:'This is what you recorded.',[ROBOT]:'Every word sounds on '+(set.note===CHORDS?'the chords of your song.':noteName(set.note)+'.')}[set.way]??'Thin line: what you sang. Thick line: what comes out.';};
 function draw(){
  const w=picture.clientWidth,h=picture.clientHeight;if(!w||!h||!pitch)return;const g=canvas2d(picture,w,h),c=here()??clip,from=Math.floor(c.offset/FRAME),to=Math.min(pitch.length,Math.ceil((c.offset+c.length)/FRAME)),x=f=>(f-from)/Math.max(1,to-from)*w,sings=set.way===ROBOT?line():null;
  let low=Infinity,high=-Infinity;const see=n=>{low=Math.min(low,n);high=Math.max(high,n);};for(let f=from;f<to;f++)if(pitch[f]){see(noteOf(pitch[f]));if(!sings)see(plan.notes[f]);}sings?.forEach(l=>l.notes.forEach(see));
  if(low>high)return;low-=1.5;high+=1.5;const y=n=>(high-n)/(high-low)*h;
  const trace=(value,color,wide)=>{g.strokeStyle=color;g.lineWidth=wide;g.beginPath();let on=false;for(let f=from;f<to;f++){if(!pitch[f]){on=false;continue;}const v=y(value(f));if(on)g.lineTo(x(f),v);else g.moveTo(x(f),v);on=true;}g.stroke();};
  // The notes it goes to as bars, what was sung as a thin line, and what comes out.
  if(!sings&&set.way!==SUNG){g.fillStyle=colors.hover;for(let f=from;f<to;){const n=plan.notes[f];let e=f+1;while(e<to&&plan.notes[e]===n)e++;if(pitch[f])g.fillRect(x(f),y(n+.5),Math.max(1,x(e)-x(f)),y(n-.5)-y(n+.5));f=e;}}
  trace(f=>noteOf(pitch[f]),colors.quiet,1);
  if(sings){g.fillStyle=colors.wave;sings.forEach((l,i)=>{const a=Math.max(0,x(l.at/FRAME)),b=i+1<sings.length?x(sings[i+1].at/FRAME):w;if(b>a)for(const n of l.notes)g.fillRect(a,y(n)-1.5,b-a-1,3);});}
  else if(set.way!==SUNG)trace(f=>noteOf(pitch[f])+plan.move[f],colors.wave,2);
 }
 // The sound of the way that is chosen, as channels. Null when something else was chosen meanwhile.
 const make=async()=>{
  if(set.way===SUNG)return sound;
  const key=JSON.stringify(set.way===ROBOT?line():[set.way,set.root,set.mode]);if(ready.has(key)){const all=ready.get(key);ready.delete(key);ready.set(key,all);return all;}
  const mine=++count,out=await work(set.way===ROBOT?robotVoice(sound,buffer.sampleRate,line()):movePitch(sound,buffer.sampleRate,pitch,plan.move),'Moving your voice…',()=>mine===count);if(!out)return null;say();
  // Louder than full would be cut off.
  let peak=0;for(const c of out)for(const v of c)peak=Math.max(peak,Math.abs(v));if(peak>1)for(const c of out)for(let i=0;i<c.length;i++)c[i]/=peak;
  ready.set(key,out);if(ready.size>KEPT)ready.delete(ready.keys().next().value);return out;
 };
 // The clip as Keep would make it, with the new sound.
 let names=0;const heard=new WeakMap();
 const listen=roundButtons(here,async()=>{
  const all=await make(),now=here();if(!all||!open||!now)return null;
  if(!heard.has(all)){const b=engine.ctx.createBuffer(all.length,all[0].length,buffer.sampleRate);all.forEach((v,i)=>b.copyToChannel(v,i));heard.set(all,{sound:b,name:'tuned '+ ++names});}
  const {sound:own,name}=heard.get(all);return {...now,sampleId:name,sound:own};
 });
 const keep=btn('Keep','Put it into the song as one more take',safe(async()=>{
  keep.disabled=true;
  try{
   const out=await make();if(!out||!open)return;const now=here();if(!now)throw new Error('This recording is no longer in the song.');
   if(takesOf(now).length>=limits.TAKES_MOST)throw new Error('This clip has '+limits.TAKES_MOST+' takes, and that is the most. Remove one first.');
   const base=nameOf(source).replace(TUNED,'').slice(0,limits.SAMPLE_NAME-14)+' · Tuned',item=await library.add(new Blob(voiceFile(out,buffer.sampleRate),{type:'audio/wav'}),{name:freeName(base,new Set([...library.index.values()].map(i=>i.name))),folder:limits.VOICE_FOLDER,tags:['mic'],licence:'own'});
   await loadForPlacement(item.id);const target=here();if(!target)throw new Error('This recording is no longer in the song.');
   listen.stop();editPlaylist('Tune voice',()=>{target.takes=[...new Set([...takesOf(target),item.id])];otherTake(target,item.id,nameOf,longOf(target));});
   $('dialog').close();if(onPhone()){if(songPage())openSheet('voice:'+id);}else toast(item.name+' plays in the song. What you sang is still there, under Takes.',['Compare',()=>takesWindow(here())]);
  }finally{keep.disabled=set.way===SUNG||!can();}
 }),'primary');
 box.append(picture,said);$('dialogFoot').append(listen.alone,listen.both,keep);for(const b of [listen.alone,listen.both,keep])b.disabled=true;change();
 safe(async()=>{
  buffer=await library.load(source);if(!open)return;const all=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i).slice()),one=mono(all),found=await work(findPitch(one,buffer.sampleRate),'Listening to your voice…');if(!found)return;
  if(!one.some(v=>Math.abs(v)>limits.VOICE_QUIET)){said.textContent='This recording is silent.';return;}
  // The key of the song. A song of drums has none, and then the voice itself says it.
  const key=guessScale(Project,null)??guessKey(found),sung=found.filter(Boolean).sort();Object.assign(set,key);root.value=String(key.root);mode.value=key.mode;
  if(sung.length)middle=Math.round(noteOf(sung[sung.length>>1]));chords=songChords(timingOf);[set.note]=notesNear([key.root],middle);
  options(note,[...chords.length?[[CHORDS,'The chords of the song']]:[],...range(37).map(i=>middle-18+i).map(n=>[n,noteName(n)])],set.note);
  clear=heardShare(one,buffer.sampleRate,found)>=CLEAR;pitch=found;sound=all;picture.setAttribute('aria-label','The notes you sang, and where they go');change();
 })();
}
