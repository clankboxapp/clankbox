import * as limits from '../core/limits.js';
import {countWav} from './counter.js';
import {Project,sampleRefs,selectedPattern} from '../core/project.js';
import {library,projectSamples} from '../storage/library.js';
import {checkExport,encodeWav,patternMidi,renderAudio,renderSeconds,songMidi,untilSilent} from '../engine/export.js';
import {renderStems,stemHands,stemList,stemsSize} from '../engine/stems.js';
import {engine} from '../engine/audio-engine.js';
import {$,btn,el,options} from './dom.js';
import {historyButtons,waitingForSamples} from './history.js';
import {fileName,projectBusy,rendering,sessionName,setRendering,switchingProject} from './projects.js';
import {download,friendly,importing,micSession,safe} from './browser.js';
import {field,modal} from './controls.js';
import {playbackIssues} from './status.js';
import {reviewBefore} from './storage.js';
import {applyTyping} from './typing.js';

let activeExport=null;
const count=(n,one)=>n.toLocaleString('en')+' '+one+(n===1?'':'s');
// Budget the stereo float render, encoded PCM and a second PCM copy for Blob
// assembly. Sample buffers, browser internals and DSP nodes can add more.
const exportWarning=limits.EXPORT_WARNING_MIB*limits.MiB,inMB=(bytes,digits=0)=>(bytes/limits.MiB).toFixed(digits)+' MB';
// Stems keep every finished file until the zip is written, and some are rendered at a time.
function exportMemory(frames,bits,files=0){
 const bytes=Math.ceil((files?Math.min(files,stemHands())*frames*(8+bits/4)+files*frames*bits/4:frames*(8+2*bits/4))/limits.MiB)*limits.MiB;
 return {bytes,warn:bytes>=exportWarning};
}
function exportPanel(){
 applyTyping();
 const box=modal('Export audio & MIDI'),scope=field(box,'Range',el('select')),depth=field(box,'Stereo WAV',el('select'));
 options(scope,[['song','Full song'],['region','Loop region'],['pattern',selectedPattern().name]],Project.playlist.clips.length?'song':'pattern');
 const span=el('output');span.id='exportLength';scope.before(span);
 options(depth,[[24,'24-bit PCM'],[16,'16-bit PCM']],24);
 const tail=field(box,'Extra time for tails',el('select'));
 options(tail,[['auto','Until silent'],[0,'None'],[1,'1 second'],[3,'3 seconds'],[6,'6 seconds'],[12,'12 seconds']],0);
 // A song ends with its last echo. A loop or a single pattern needs its exact length. What someone chose stays.
 let chosen=false;const suggest=()=>{if(!chosen)tail.value=scope.value==='song'?'auto':'0';},auto=()=>tail.value==='auto';
 const note=el('p','infoLine');note.id='exportTail';note.setAttribute('aria-live','polite');
 const details=el('p','infoLine'),about=el('p','infoLine'),pieces=el('p','infoLine'),status=el('p','infoLine'),told=el('p','infoLine'),bar=el('progress');
 bar.style.width='100%';bar.max=1;bar.value=0;bar.hidden=true;bar.setAttribute('aria-label','WAV export progress');
 const memory=el('p','infoLine');
 memory.id='exportMemory';memory.setAttribute('aria-live','polite');
 const continuous=typeof OfflineAudioContext.prototype.suspend!=='function'||typeof OfflineAudioContext.prototype.resume!=='function';
 const length=seconds=>{const tenths=Math.round(seconds*10);return Math.floor(tenths/600)+' min '+tenths%600/10+' s';};
 function info(){
  const range=renderSeconds(scope.value),most=auto()?limits.TAIL_SECONDS:Number(tail.value),duration=range+most,files=stemList(scope.value).length;
  span.textContent=length(auto()?range:duration);
  note.hidden=!auto();note.textContent='The end is added by itself, until it is silent and at most '+limits.TAIL_SECONDS+' seconds.';
  const {bytes,warn}=exportMemory(Math.round(duration*engine.ctx.sampleRate),Number(depth.value));
  memory.className=warn?'warning':'infoLine';
  memory.textContent='Estimated audio buffers · '+inMB(bytes)+', plus samples and effects.'+
   (continuous?' This browser renders continuously and schedules the entire selection in memory.':'')+
   (warn?' High memory use (≥ '+inMB(exportWarning)+'). The tab may run out of memory. Export shorter loop regions.':'');
  details.textContent=engine.ctx.sampleRate+' Hz · '+(auto()?'at most ':'')+inMB(duration*engine.ctx.sampleRate*Number(depth.value)/4,1);
  pieces.hidden=!files;pieces.textContent='Stems are '+count(files,'WAV file')+' in a zip, one for each channel that sounds, all with the same start and length and without the effects of the master. At most '+inMB(stemsSize(files,duration,Number(depth.value)))+'.';
  const all=exportMemory(Math.round(duration*engine.ctx.sampleRate),Number(depth.value),files);pieces.className=files&&all.warn?'warning':'infoLine';
  if(all.warn)pieces.textContent+=' All together they need about '+inMB(all.bytes)+' of memory. The tab may run out of it. Export shorter loop regions, or choose 16-bit PCM.';
  about.textContent='WAV includes the mixer, sends and master effects. MIDI holds the notes of '+(scope.value==='pattern'?'the pattern, including muted parts':'the Timeline as you hear them, without muted parts')+
   '. It can’t hold sounds, effects, volumes, automation or audio clips.';
 }
 tail.onchange=()=>{chosen=true;info();};scope.onchange=()=>{suggest();info();};depth.onchange=info;
 suggest();info();box.append(note,details,memory);
 const missing=[...sampleRefs(Project)].filter(id=>!library.cache.get(id)?.normal);
 if(missing.length)box.append(el('p','warning','Missing audio will be silent • '+missing.map(id=>Project.samples.find(s=>s.id===id)?.name||id).join(', ')));
 const faults=playbackIssues();if(faults)box.append(faults);
 box.append(about,pieces,bar,status,told);told.setAttribute('role','status');
 const clock=el('p','infoLine');
 clock.hidden=true;box.append(clock);
 const strip=el('div');strip.id='cancelStrip';strip.hidden=true;strip.setAttribute('role','alert');
 const keep=btn('Keep rendering','Continue the current export',()=>{strip.hidden=true;cancel.focus();});
 const discard=btn('Discard export','Cancel export and close the panel',()=>{activeExport?.abort();$('dialog').close();},'danger');
 strip.append(el('span','grow','Discard unfinished audio?'),keep,discard);box.append(strip);
 const cancel=btn('Cancel','Cancel this export and discard its audio',()=>activeExport?.abort(),'danger');
 cancel.id='cancelExport';cancel.hidden=true;cancel.disabled=true;
 const midi=btn('Export MIDI','Download the notes of this range',safe(()=>{
  if(scope.value==='pattern'){download(patternMidi(),fileName(sessionName+' - '+selectedPattern().name)+'.mid');told.textContent='MIDI ready';return;}
  const made=songMidi(sessionName,scope.value);
  if(!made.notes){told.textContent='The Timeline plays no notes here, so there is no MIDI file to make.';return;}
  download(made.blob,fileName(sessionName+' - '+scope.value)+'.mid');
  told.textContent=['MIDI ready · '+count(made.tracks,'track')+' · '+count(made.notes,'note')+'.',
   ...(made.moved?[count(made.moved,'note')+(made.moved===1?' lies':' lie')+' between two keys and '+(made.moved===1?'is':'are')+' on the nearest one.']:[]),
   ...(made.tuned.length?['A drum has one key in a MIDI file, so the pitch of '+made.tuned.join(', ')+' is not in it.']:[]),
   ...(made.merged?[count(made.merged,'note')+' lay on top of another of the same sound and '+(made.merged===1?'is':'are')+' one with it.']:[])].join(' ');
 }));
 const render=stems=>safe(async()=>{
  if(rendering||projectBusy||waitingForSamples||importing||micSession)throw new Error('Finish the current operation before exporting.');
  told.textContent='';const controls=[midi,stem,wav,scope,depth,tail];
  const controller=new AbortController(),job={signal:controller.signal,bits:Number(depth.value),parts:[]};
  const start=performance.now();
  const stamp=seconds=>Math.floor(seconds/60)+'m '+String(Math.floor(seconds%60)).padStart(2,'0')+'s';
  const tick=()=>{
   const elapsed=(performance.now()-start)/1000;
   const eta=elapsed*(1-bar.value)/Math.max(.001,bar.value);
   clock.textContent='Elapsed '+stamp(elapsed)+' · '+(bar.value>=.03&&elapsed>.25?'Estimated remaining '+stamp(Math.ceil(eta)):'Estimating time remaining…');
  };
  const progress=(amount,label)=>{
   bar.value=amount;status.textContent=label+' · '+Math.floor(100*amount)+'%';tick();
  };
  const timer=setInterval(tick,250);
  try{
   engine.halt();setRendering(true);activeExport=controller;
   bar.hidden=clock.hidden=cancel.hidden=cancel.disabled=false;
   for(const c of controls)c.disabled=true;
   if(stems){
    const made=await renderStems({scope:scope.value,tail:Number(tail.value)||0,auto:auto(),bits:job.bits,signal:job.signal,nameOf:(name,i)=>String(i+1).padStart(2,'0')+' '+fileName(name)+'.wav'},progress);
    if(!$('dialog').open)controller.abort();checkExport(job);
    download(made.blob,fileName(sessionName+' - '+label()+' stems')+'.zip');countWav();progress(1,'Stems ready');
    if(auto())span.textContent=length(made.seconds);
    told.textContent=[count(made.files.length,'file')+' in a zip · '+inMB(made.blob.size,1)+' · each '+length(made.seconds)+'.',
     ...(made.loud.length?[made.loud.join(', ')+(made.loud.length===1?' is':' are')+' louder than a WAV can hold and clipped. Turn the master down and export again.']:[])].join(' ');
    return;
   }
   const range=renderSeconds(scope.value),whole=await renderAudio(scope.value,auto()?limits.TAIL_SECONDS:Number(tail.value),progress,job);
   checkExport(job);
   const audio=auto()?untilSilent(whole,range):whole,added=Math.round((audio.duration-range)*10)/10;
   const blob=await encodeWav(audio,job.bits,progress,job);
   checkExport(job);
   if(!$('dialog').open)controller.abort();checkExport(job);
   download(blob,fileName(sessionName+' - '+label())+'.wav');countWav();
   progress(1,'WAV ready');
   if(auto()){
    span.textContent=length(audio.duration);details.textContent=audio.sampleRate+' Hz · '+inMB(blob.size,1);
    note.textContent=added>0?'Added '+added+' s at the end'+(audio.length===whole.length?', the most there is.':', until it is silent.'):'Nothing added. The song is silent at its end.';
   }
  }catch(error){
   bar.hidden=true;status.textContent=job.signal.aborted?'Export cancelled. No file was saved.':'Export failed. '+friendly(error)+
    (error.name==='PartStopped'?' No file was saved. Replace that part or reload the page, then export again.':' Try a shorter loop region.');
  }finally{
   clearInterval(timer);job.parts.length=0;
   clock.textContent='Elapsed '+stamp((performance.now()-start)/1000);
   strip.hidden=cancel.hidden=cancel.disabled=true;
   setRendering(false);activeExport=null;
   for(const c of controls)c.disabled=false;
   historyButtons();
  }
 });
 const label=()=>scope.value==='pattern'?selectedPattern().name:scope.value;
 const wav=btn('Export WAV','Render and download the mix',render(false),'primary','download'),stem=btn('Export stems','One WAV for each channel, all in a zip',render(true));
 for(const button of [midi,stem,wav]){
  const proceed=button.onclick;
  button.onclick=()=>reviewBefore(projectSamples(Project),proceed);
 }
 $('dialogFoot').append(cancel,midi,stem,wav);
}
function closePanel(){
 if(switchingProject)return;
 if(!activeExport){$('dialog').close();return;}
 const strip=$('cancelStrip');
 if(!strip){activeExport.abort();$('dialog').close();return;}
 strip.hidden=false;strip.querySelector('button').focus();
}

function installExport(){
 $('dialog').addEventListener('cancel',e=>{
  if(switchingProject){e.preventDefault();return;}
  if(!activeExport)return;
  e.preventDefault();
  const strip=$('cancelStrip');
  if(strip&&!strip.hidden){strip.hidden=true;$('cancelExport').focus();}
  else closePanel();
 });
 $('dialog').addEventListener('close',()=>{
  if(!$('dialog').open)activeExport?.abort();
 });
 $('exportNow').onclick=exportPanel;
}

export {activeExport,closePanel,exportPanel,installExport};
