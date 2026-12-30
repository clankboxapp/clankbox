// The window that cuts a loop into slices. Each slice becomes a sound of its own on a drum pad, and a new pattern plays the
// loop again with them, so it follows the tempo without a change of pitch. The work itself is core/chop.js.
import * as limits from '../core/limits.js';
import {colors} from '../theme.js';
import {clamp,range as count} from '../core/math.js';
import {FIRST_PAD_KEY,makeLayer,makePad} from '../core/pads.js';
import {Project,makeChannel,makePattern,newStep,pianoNote} from '../core/project.js';
import {freeName} from '../core/free-name.js';
import {addCut,chopLength,chopNotes,cutsByGrid,cutsByHits,findHits,moveCut,removeCut,slices} from '../core/chop.js';
import {soundFile} from '../core/voice-take.js';
import {engine} from '../engine/audio-engine.js';
import {library} from '../storage/library.js';
import {$,btn,canvas2d,el,toast,toggle} from './dom.js';
import {drag,field,modal} from './controls.js';
import {BEATS_MOST,loopLength} from './loop-length.js';
import {loadSounds,safe,stopPreview} from './browser.js';
import {commitEdit,historyButtons} from './history.js';
import {autosave} from './projects.js';
import {padEditor} from './pads.js';
import {displayed,setSelected,showPane} from './dock.js';
import {renderRack,showPattern} from './rack.js';
import {layoutPlaylist} from './playlist.js';
import {paintTransport,setMode} from './transport.js';

const WAYS=[['Hits','Cut where something new is heard',0],['1/4','Cut on every beat',1],['1/8','Cut twice in every beat',2],['1/16','Cut four times in every beat',4]],NEAR=7;
let sensitive=.6;
// `item` is a sound of the library. With `clip` only the part that is heard in the Timeline is cut.
export function chopWindow(item,clip=null){
 stopPreview();const box=modal('Chop'),name=(clip?.name??item.name).replace(/\.(wav|mp3|ogg|flac|m4a|aac|opus|webm)$/i,'').slice(0,limits.EDIT_NAME);
 let open=true,rate=0,sound=null,seconds=0,hits=[],cuts=[0],way=0,beats=4,length=0,at=0,player=null,peaks=null,busy=false,loop=null,last='';
 $('dialog').addEventListener('close',()=>{open=false;stop();$('dialog').editor=null;historyButtons();},{once:true});
 // Undo and Redo in this window go through the cuts, not through the song. Steps with the same `tag` in a row are one.
 const steps={past:[],future:[]},state=()=>({cuts,at,way,loop,level:sensitive}),mark=({cuts,way,loop,level})=>JSON.stringify([cuts,way,loop,level]);
 function keepStep(label,was,tag=''){
  if(mark(was)===mark(state()))return;if(!tag||tag!==last)steps.past.push({label,...was});last=tag;steps.future.length=0;historyButtons();
 }
 const step=(label,fn,tag)=>{const was=state();fn();keepStep(label,was,tag);};
 function travel(redo){
  const from=redo?steps.future:steps.past,to=redo?steps.past:steps.future,s=from.at(-1);if(!s||busy)return;
  from.pop();to.push({label:s.label,...state()});last='';stop();({cuts,at,way,loop}=s);sensitive=s.level;sense.value=Math.round(sensitive*100);({beats,length}=loop);long.go(loop);show();historyButtons();
 }
 $('dialog').editor={steps,travel};historyButtons();
 const work=async steps=>{for(let t=performance.now();;){const {done,value}=steps.next();if(done)return value;if(performance.now()-t>limits.TUNE_SLICE){said.textContent='Looking for the hits… '+Math.round(value*100)+'%';await new Promise(ok=>setTimeout(ok));if(!open)return null;t=performance.now();}}};
 const said=el('p','infoLine','Looking for the hits…'),picture=el('canvas','tunePicture chopPicture'),ways=el('div','segment tuneWays'),row=el('div','tuneKeys');said.setAttribute('role','status');
 picture.tabIndex=0;picture.setAttribute('role','slider');picture.setAttribute('aria-label','Slices');picture.setAttribute('aria-valuemin','1');
 picture.title='Click hears a slice. Drag a line moves it, double-click adds or removes one. Keys: Left and Right choose, Shift moves the start, Enter cuts in two, Delete joins';
 const long=loopLength(row,{most:BEATS_MOST,say:text=>{said.textContent=text;},change:()=>step('Length of the loop',()=>{loop=long.now;({beats,length}=loop);if(way*beats>limits.PADS)way=0;recut();})}),sense=field(row,'Sensitivity',el('input'));Object.assign(sense,{type:'range',min:0,max:100,step:1,value:Math.round(sensitive*100)});
 for(const [label,help,per] of WAYS)ways.append(btn(label,help,()=>{if(way!==per)step(label,()=>{way=per;recut();});}));
 box.append(picture,ways,row,said);

 // The loop may end before the sound does, and what fades out after it belongs to the last slice. Nothing is cut there.
 const end=()=>Math.min(length,seconds),part=i=>[cuts[i],cuts[i+1]??seconds];
 function recut(){stop();cuts=way?cutsByGrid(length,beats,way,seconds):cutsByHits(hits,end(),sensitive);at=0;show();}
 function show(){
  WAYS.forEach(([,,per],i)=>toggle(ways.children[i],per===way));sense.disabled=!!way;at=Math.min(at,cuts.length-1);
  // A grid that would need more slices than there are pads is no choice.
  WAYS.forEach(([,,per],i)=>{ways.children[i].disabled=!sound||per*beats>limits.PADS;});
  const full=cuts.length===limits.PADS;said.textContent=cuts.length===1?'No cut yet. Raise Sensitivity, or double-click where one belongs.':cuts.length+' slices'+(full?', as many as there are pads.':'. Click one to hear it, drag a line to move it, double-click to add or remove one.');
  picture.setAttribute('aria-valuemax',cuts.length);picture.setAttribute('aria-valuenow',at+1);picture.setAttribute('aria-valuetext','Slice '+(at+1)+' of '+cuts.length+', from '+part(at)[0].toFixed(3)+' s');draw();
 }
 function draw(){
  const w=picture.clientWidth,h=picture.clientHeight;if(!w||!h||!sound)return;const g=canvas2d(picture,w,h),x=t=>t/seconds*w;
  if(peaks?.length!==w){const n=Math.round(seconds*rate);peaks=Float32Array.from({length:w},(_,i)=>{let p=0;for(const c of sound)for(let k=Math.floor(i*n/w),end=Math.ceil((i+1)*n/w);k<end;k++)p=Math.max(p,Math.abs(c[k]));return p;});}
  const [from,to]=part(at);g.fillStyle=colors.hover;g.fillRect(x(from),0,x(to)-x(from),h);
  g.fillStyle=colors.wave;for(let i=0;i<w;i++){const a=Math.max(.5,Math.min(1,peaks[i])*(h/2-3));g.fillRect(i,h/2-a,1,a*2);}
  g.fillStyle=colors.quiet;for(const c of cuts.slice(1))g.fillRect(Math.round(x(c)),0,2,h);
  if(length<seconds-.03){g.globalAlpha=.65;g.fillStyle=colors.night;g.fillRect(x(length),0,w-x(length),h);g.globalAlpha=1;}
 }
 function stop(){if(player){player.onended=null;player.stop();player.disconnect();player=null;}toggle(listen,false);}
 function play(from,to,whole=false){
  stop();if(!engine.ctx||to<=from)return;if(engine.playing)engine.halt();
  const b=engine.ctx.createBuffer(sound.length,Math.max(1,Math.round((to-from)*rate)),rate);sound.forEach((c,i)=>b.copyToChannel(c.subarray(Math.round(from*rate),Math.round(from*rate)+b.length),i));
  player=engine.ctx.createBufferSource();player.buffer=b;player.connect(engine.preview??engine.ctx.destination);player.onended=stop;player.start();toggle(listen,whole);
 }
 const hear=i=>{at=clamp(i,0,cuts.length-1);show();play(...part(at));};
 const place=e=>{const r=picture.getBoundingClientRect();return clamp((e.clientX-r.left)/r.width,0,1)*seconds;},lineAt=t=>{let best=-1,far=NEAR/picture.clientWidth*seconds;cuts.forEach((c,i)=>{if(i&&Math.abs(c-t)<=far){best=i;far=Math.abs(c-t);}});return best;},sliceAt=t=>cuts.findLastIndex(c=>c<=t);
 picture.onpointerdown=e=>{
  if(e.button!==0||!sound)return;const t=place(e),i=lineAt(t);if(i<0){hear(sliceAt(t));return;}
  stop();at=i;show();const was=state();drag(e,ev=>{cuts=moveCut(cuts,i,place(ev),end());show();},()=>keepStep('Move a cut',was));
 };
 picture.onpointermove=e=>{picture.style.cursor=sound&&lineAt(place(e))>0?'ew-resize':'pointer';};
 picture.ondblclick=e=>{if(!sound)return;const t=place(e),i=lineAt(t);stop();if(i>0)step('Join',()=>{cuts=removeCut(cuts,i);at=i-1;});else step('Cut',()=>{cuts=addCut(cuts,t,end());at=sliceAt(t);});show();};
 picture.onkeydown=e=>{
  if(!sound||e.ctrlKey||e.altKey||e.metaKey)return;const way={ArrowLeft:-1,ArrowRight:1}[e.key];
  if(way&&e.shiftKey){step('Move a cut',()=>{cuts=moveCut(cuts,at,cuts[at]+way*limits.CHOP_NUDGE,end());},'move '+at);show();}
  else if(way){last='';hear(at+way);}else if(e.key===' ')play(...part(at));
  else if(e.key==='Enter'){const [a,b]=part(at);step('Cut',()=>{cuts=addCut(cuts,(a+Math.min(b,end()))/2,end());});show();}
  else if(e.key==='Delete'||e.key==='Backspace'){step('Join',()=>{cuts=removeCut(cuts,at);at=Math.max(0,at-1);});show();}
  else return;
  e.preventDefault();e.stopPropagation();
 };
 sense.oninput=()=>step('Sensitivity',()=>{sensitive=sense.valueAsNumber/100;recut();},'sensitivity');
 const listen=btn('Listen','Hear the whole loop',()=>{if(player&&listen.classList.contains('on'))stop();else play(0,seconds,true);});
 const go=btn('Put on pads','Make drum pads with these slices, and a pattern that plays the loop',safe(async()=>{
  if(busy)return;busy=go.disabled=true;stop();
  try{
   const made=slices(sound,rate,cuts,seconds),notes=chopNotes(cuts,length,beats),used=new Set([...library.index.values()].map(i=>i.name)),items=[];
   for(const [i,s] of made.entries()){said.textContent='Slice '+(i+1)+' of '+made.length;items.push(await library.add(new Blob(soundFile(s,rate),{type:'audio/wav'}),{...credits(item),name:freeName(name+' · Slice '+(i+1),used),folder:limits.CHOP_FOLDER,tags:['slice']}));if(!open)return;}
   await loadSounds(items.map(i=>i.id));if(!open)return;
   const c=makeChannel('drumPads'),steps=chopLength(beats);Object.assign(c,{name,volume:1,preset:'',kit:{pads:count(limits.PADS).map(makePad)}});
   items.forEach((s,i)=>Object.assign(c.kit.pads[i],{name:'Slice '+(i+1),volume:1,cut:1,by:1,layers:[makeLayer(s)]}));
   let pattern;const from=Project.pattern;
   engine.change(()=>{
    engine.invalidateScore();Project.channels.push(c);for(const p of Project.patterns){p.tracks[c.id]=count(p.length).map(newStep);p.notes[c.id]=[];}
    pattern=makePattern(freeName(name,new Set(Project.patterns.map(p=>p.name))),Project.channels,steps);pattern.notes[c.id]=notes.map(n=>pianoNote(FIRST_PAD_KEY+n.pad,n.start,n.length,1));
    Project.patterns.push(pattern);Project.pattern=pattern.id;engine.sync();
   });
   $('dialog').close();setSelected(c.id);showPane('rack');commitEdit('Chop a loop',null,from);paintTransport();if(displayed!==pattern.id)showPattern(pattern.id);renderRack();layoutPlaylist();padEditor(c);
   // At once, because the page may be closed right after it.
   autosave(true);
   toast(items.length+' slices are on drum pads, and the pattern “'+pattern.name+'” plays the loop in the tempo of your song.',Project.mode==='song'?['Switch to Pattern',()=>setMode('pat')]:undefined);
  }finally{busy=go.disabled=false;}
 }),'primary');
 $('dialogFoot').append(listen,go);for(const b of [listen,go,sense,...ways.children])b.disabled=true;
 safe(async()=>{
  const buffer=await library.load(item.id);if(!open)return;rate=buffer.sampleRate;const from=Math.round((clip?.offset??0)*rate),to=Math.min(buffer.length,clip?Math.round((clip.offset+clip.length)*rate):buffer.length);
  seconds=(to-from)/rate;
  if(seconds>limits.CHOP_SECONDS||seconds*limits.TEMPO_MAX/60<1){said.textContent=seconds>limits.CHOP_SECONDS?'This sound is longer than a minute. Put it into the Timeline, split off the part you want, and chop that.':'This sound is too short to chop.';return;}
  sound=count(buffer.numberOfChannels).map(i=>buffer.getChannelData(i).slice(from,to));const found=await work(findHits(sound,rate));if(!found)return;hits=found;
  long.start(sound,rate,clip?.syncTempo?clip.sourceBpm:Project.tempo,hits,Project.tempo);loop=long.now;({beats,length}=loop);for(const b of [listen,go,sense])b.disabled=false;recut();
 })();
}
// Whose sound it is goes along with every slice.
const credits=item=>({author:item.author??'',source:item.source??'',licence:item.licence??'unknown'});
