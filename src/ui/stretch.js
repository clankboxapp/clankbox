// A sound gets another length or another pitch, each without the other. The result is a copy, so it sounds the same in the song
// and in the export, and the original stays. When the tempo changes, one button makes all copies anew, always from the
// original. The work itself is core/stretch.js.
import * as limits from '../core/limits.js';
import {clamp} from '../core/math.js';
import {Project} from '../core/project.js';
import {findHits} from '../core/chop.js';
import {remake} from '../core/stretch.js';
import {alignSplits,clipSpan} from '../core/clips.js';
import {alone,originalOf,outOfTime,putCopy,takeBack,together} from '../core/stretched.js';
import {freeName} from '../core/free-name.js';
import {soundFile} from '../core/voice-take.js';
import {engine} from '../engine/audio-engine.js';
import {library} from '../storage/library.js';
import {$,btn,el,toast,toggle} from './dom.js';
import {field,modal} from './controls.js';
import {loadForPlacement,renderLibrary,safe,stopPreview} from './browser.js';
import {loopLength} from './loop-length.js';
import {editPlaylist,placed} from './playlist.js';

const KINDS=[['Beat or song','For drums, loops and whole songs. Every hit keeps its edge','beat'],['Chords','For pads, strings and low chords without drums','chords'],['One voice','For one voice alone. It keeps its colour when its pitch changes','voice']];
const step=n=>(n>0?'+':'')+n+(Math.abs(n)===1?' semitone':' semitones'),nameOf=id=>library.item(id)?.name??'Sound';
// What was made since the page opened, so that going back to a tempo makes nothing twice.
const made=new Map(),keyOf=(from,speed,pitch,way)=>[from,speed.toFixed(9),pitch,way].join('|');
// Works in short pieces, so that the page stays alive and the sound does not stop. null when `go` says no.
async function work(steps,tell,go=()=>true){
 for(let t=performance.now();;){const {done,value}=steps.next();if(done)return value;if(performance.now()-t>limits.TUNE_SLICE){tell(Math.round(value*100));await new Promise(ok=>setTimeout(ok));if(!go())return null;t=performance.now();}}
}
const channelsOf=buffer=>Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i).slice());
async function keepCopy(sound,rate,from,{speed,pitch,way,tempo}){
 const item=library.item(from),base=nameOf(from).replace(/\.(wav|mp3|ogg|flac|m4a|aac|opus|webm)$/i,'').slice(0,limits.SAMPLE_NAME-40),what=[tempo&&speed!==1&&Math.round(tempo*speed*10)/10+' BPM',!tempo&&speed!==1&&Math.round(100*speed)+' %',pitch&&(pitch>0?'+':'')+pitch+' st'].filter(Boolean).join(' ');
 const copy=await library.add(new Blob(soundFile(sound,rate),{type:'audio/wav'}),{name:freeName(base+' · '+what,new Set([...library.index.values()].map(i=>i.name))),folder:limits.STRETCH_FOLDER,tags:item?.tags??[],author:item?.author??'',source:item?.source??'',licence:item?.licence??'unknown'});
 made.set(keyOf(from,speed,pitch,way),copy.id);return copy;
}
// A copy of a library sound, made or found.
async function copyOf({from,speed,pitch,way,tempo},tell){
 const old=library.item(made.get(keyOf(from,speed,pitch,way)));if(old)return old;if(speed===1&&!pitch&&library.item(from))return library.item(from);
 if(!library.item(from))throw new Error('The original of a stretched clip is missing. Its clips stay as they are.');
 const buffer=await library.load(from),sound=channelsOf(buffer),hits=await work(findHits(sound,buffer.sampleRate),()=>{});
 return keepCopy(await work(remake(sound,buffer.sampleRate,{ratio:1/speed,pitch,way,hits}),tell),buffer.sampleRate,from,{speed,pitch,way,tempo});
}

// `item` is a sound of the library. With `clip` the copy goes into the Timeline.
export function stretchWindow(item,clip=null){
 stopPreview();const old=clip?.stretch,from=old?.from??item.id,part=clip?originalOf(clip):null,here=()=>Project.playlist.clips.find(c=>c.id===clip.id);
 const box=modal('Stretch'),set={fit:!old||!!old.tempo,speed:old?.speed??1,pitch:old?.pitch??0,all:false,way:old?.way??(library.item(from)?.tags?.includes('mic')?'voice':'beat')};
 let open=true,buffer=null,sound=null,hits=[],player=null,done=null,busy=false;$('dialog').addEventListener('close',()=>{open=false;stop();},{once:true});
 const said=el('p','infoLine','Listening to the sound…'),row=el('div','tuneKeys'),lengths=el('div','segment tuneWays'),kinds=el('div','segment tuneWays');said.setAttribute('role','status');
 const long=loopLength(row,{change:()=>change()});box.append(row,lengths);
 const range=(label,more,set)=>{const r=field(box,label,el('input'));Object.assign(r,{type:'range',...more});r.oninput=()=>{set(r.valueAsNumber);change();};r.name=label;return r;};
 // What a slider says stands beside its name.
 const show=(r,text)=>{r.parentNode.firstChild.data=r.name+' · '+text;r.setAttribute('aria-valuetext',text);};
 const speed=range('Speed',{min:50,max:200,step:1},v=>{set.speed=v/100;set.fit=false;}),pitch=range('Pitch',{min:-12,max:12,step:1},v=>{set.pitch=v;});
 lengths.append(btn('As it was','Keep the length of the sound',()=>{set.fit=false;set.speed=1;change();}),btn('Fit to the song','Make it as long as it is in the tempo of the song',()=>{set.fit=true;change();}));
 for(const [name,help,way] of KINDS)kinds.append(btn(name,help,()=>{set.way=way;change();}));
 box.append(el('div','caps sheetLabel','What it is'),kinds);
 // Only the chosen piece of a split recording changes, unless one wants them all.
 const scope=(all=set.all)=>together(here(),placed(),Project.playlist.clips,all),some=clip?scope(false).length:0,every=clip?scope(true).length:0,parts=el('div','segment tuneWays');
 if(every>some){
  for(const [name,help,all] of [[some>1?'The '+some+' chosen':'This piece','The others stay as they are, and where they are',false],['All '+every+' pieces','Every piece of this recording. They stay in one row, so the later ones move',true]])parts.append(btn(name,help,()=>{set.all=all;[...parts.children].forEach((b,i)=>toggle(b,!!i===all));if(buffer)say();}));
  toggle(parts.firstChild,true);toggle(parts.lastChild,false);box.append(el('div','caps sheetLabel','What changes'),parts);
 }
 box.append(said);
 // Tried on copies of the clips: does one of them then play over the next one?
 function runsOver(){
  const {clips}=Project.playlist,copy=clips.map(c=>({...c})),mine=scope().map(c=>copy[clips.indexOf(c)]),over=()=>{const audio=copy.filter(c=>c.type==='audio').sort((a,b)=>a.track-b.track||a.start-b.start);return audio.filter((c,i)=>audio[i+1]?.track===c.track&&audio[i+1].start<c.start+clipSpan(c)-1e-6).length;},was=over();
  alone(copy,mine,()=>{for(const c of mine)if(plain())takeBack(c);else putCopy(c,{id:'copy',name:'copy',duration:Infinity},{from,speed:rate(),pitch:set.pitch,way:set.way});});alignSplits(copy);return over()>was;
 }
 const tempo=()=>Math.round(long.now.bpm*1e4)/1e4,rate=()=>set.fit?Project.tempo/tempo():set.speed,plain=()=>Math.abs(rate()-1)<1e-9&&!set.pitch;
 const possible=()=>rate()>=limits.STRETCH_LEAST&&rate()<=limits.STRETCH_MOST;
 function say(){
  const was=part?.length??buffer.duration,now=was/rate();
  said.textContent=!possible()?'That is too far. A sound can become at most twice as long or half as long.':plain()?(old&&!set.fit?'This is the original again.':set.fit?clip?'It fits already. Keep it, and one button makes it fit again after a change of tempo.':'It fits already.':'Nothing is changed yet.'):was.toFixed(2)+' s become '+now.toFixed(2)+' s'+(set.fit?', in the '+Project.tempo+' BPM of your song':'')+(set.pitch?' · '+step(set.pitch):'')+'.';
  if(clip&&here()&&possible()&&!(plain()&&!old))said.textContent+=(scope().length>1?' '+scope().length+' clips change.':'')+(runsOver()?' It will play over the next clip.':'');
 }
 function change(){
  stop();done=null;if(!buffer)return;toggle(lengths.children[0],!set.fit&&set.speed===1);toggle(lengths.children[1],set.fit);KINDS.forEach(([,,way],i)=>toggle(kinds.children[i],way===set.way));
  speed.value=Math.round(100*clamp(rate(),limits.STRETCH_LEAST,limits.STRETCH_MOST));pitch.value=set.pitch;show(speed,Math.round(100*rate())+' %');show(pitch,step(set.pitch));
  after.disabled=!possible();keep.disabled=!possible()||plain()&&!old&&!(clip&&set.fit);say();
 }
 function stop(){if(player){player.onended=null;player.stop();player.disconnect();player=null;}toggle(before,false);toggle(after,false);}
 const make=async()=>{
  if(plain())return sound;if(done)return done;const want=JSON.stringify([rate(),set]);const out=await work(remake(sound,buffer.sampleRate,{ratio:1/rate(),pitch:set.pitch,way:set.way,hits}),p=>{said.textContent='Stretching… '+p+'%';},()=>open&&want===JSON.stringify([rate(),set]));
  if(!out)return null;say();return done=out;
 };
 const play=(b,all,long)=>{
  if(!all||!open)return;const same=player&&b.classList.contains('on');stop();if(same)return;if(engine.playing)engine.halt();
  const heard=engine.ctx.createBuffer(all.length,all[0].length,buffer.sampleRate);all.forEach((v,i)=>heard.copyToChannel(v,i));player=engine.ctx.createBufferSource();player.buffer=heard;player.connect(engine.preview??engine.ctx.destination);player.onended=stop;
  if(part)player.start(0,Math.min(part.offset*long,heard.duration),part.length*long);else player.start();toggle(b,true);
 };
 const before=btn('Before','Hear the original',()=>play(before,sound,1)),after=btn('After','Hear it stretched',safe(async()=>{const long=1/rate();play(after,await make(),long);}));
 const keep=btn('Keep',clip?'Put it into the song. The original stays in the Browser':'Save it as a new sound. The original stays',safe(async()=>{
  if(busy)return;busy=true;keep.disabled=true;
  try{
   if(plain()&&!(clip&&set.fit)){const c=clip&&here();if(c)editPlaylist('Back to the original',()=>{const mine=scope();alone(Project.playlist.clips,mine,()=>mine.forEach(x=>takeBack(x,nameOf(from))));});$('dialog').close();return;}
   const what={from,speed:rate(),pitch:set.pitch,way:set.way,...set.fit&&{tempo:tempo()}},all=await make();if(!all||!open)return;
   const copy=plain()?library.item(from):library.item(made.get(keyOf(from,what.speed,what.pitch,what.way)))??await keepCopy(all,buffer.sampleRate,from,what);
   if(!clip){$('dialog').close();renderLibrary();toast(copy.name+' is in the Browser, in the folder '+limits.STRETCH_FOLDER+'.');return;}
   await loadForPlacement(copy.id);const c=here();if(!c)throw new Error('This clip is no longer in the song.');
   editPlaylist('Stretch',()=>{const mine=scope();alone(Project.playlist.clips,mine,()=>mine.forEach(x=>putCopy(x,copy,what)));});
   $('dialog').close();
  }finally{busy=false;keep.disabled=false;}
 }),'primary');
 $('dialogFoot').append(before,after,keep);for(const b of [before,after,keep,speed,pitch,...lengths.children,...kinds.children])b.disabled=true;
 safe(async()=>{
  if(!library.item(from)){said.textContent='The original of this clip is missing here, so it cannot be changed. The clip still plays.';return;}
  buffer=await library.load(from);if(!open)return;
  if(buffer.duration>limits.STRETCH_SECONDS){said.textContent='This sound is longer than '+limits.STRETCH_SECONDS/60+' minutes. That is too long to stretch.';buffer=null;return;}
  sound=channelsOf(buffer);const found=await work(findHits(sound,buffer.sampleRate),p=>{said.textContent='Listening to the sound… '+p+'%';},()=>open);if(!found)return;hits=found;
  long.start(sound,buffer.sampleRate,old?.tempo??(clip?.syncTempo?clip.sourceBpm:Project.tempo),hits,Project.tempo,old?.tempo);
  for(const b of [before,speed,pitch,...lengths.children,...kinds.children])b.disabled=false;change();
 })();
}

// The clips whose copy was made for another tempo, and the button that makes them fit again: every copy from its original, all
// of them in one step of Undo.
export const unfit=()=>outOfTime(Project.playlist.clips,Project.tempo);
let fitting=false;
export const fitAll=safe(async()=>{
 const clips=unfit(),song=Project.tempo;if(!clips.length||fitting)return;fitting=true;
 try{
  const tasks=new Map(),failed=[];
  for(const c of clips){const done={...c.stretch,speed:song/c.stretch.tempo},key=keyOf(done.from,done.speed,done.pitch,done.way)+'|'+done.tempo;if(!tasks.has(key))tasks.set(key,{done,ids:[]});tasks.get(key).ids.push(c.id);}
  let n=0;for(const task of tasks.values()){
   n++;const {done}=task;if(done.speed<limits.STRETCH_LEAST||done.speed>limits.STRETCH_MOST){failed.push(nameOf(done.from)+' would be more than twice as fast or slow');continue;}
   try{task.copy=await copyOf(done,p=>toast('Stretching '+nameOf(done.from)+' · '+n+' of '+tasks.size+' · '+p+'%'));await loadForPlacement(task.copy.id);}catch(error){failed.push(nameOf(done.from)+': '+error.message);}
  }
  // The song may have changed meanwhile. A clip that was stretched in another way since then stays as it is.
  const ready=[...tasks.values()].filter(t=>t.copy).flatMap(t=>t.ids.map(id=>[Project.playlist.clips.find(c=>c.id===id&&c.stretch?.from===t.done.from&&c.stretch.pitch===t.done.pitch&&c.stretch.way===t.done.way&&c.stretch.tempo===t.done.tempo),t])).filter(([c])=>c);
  if(ready.length)editPlaylist('Fit stretched clips',()=>ready.forEach(([c,t])=>putCopy(c,t.copy,t.done)));
  toast((ready.length?(ready.length===1?'1 clip fits':ready.length+' clips fit')+' the '+song+' BPM of your song again.':'')+(failed.length?' Not changed: '+failed.join('. ')+'.':''));
 }finally{fitting=false;}
});
