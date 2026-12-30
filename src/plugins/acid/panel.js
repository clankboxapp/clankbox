import {instrumentFor} from '../../core/registry.js';
import {channelTarget,targetInfo} from '../../core/automation.js';
import {Project,barSize,pianoNote,selectedPattern} from '../../core/project.js';
import {readSteps} from '../../core/step-notes.js';
import {channelState} from '../../core/steps-or-notes.js';
import {guessScale} from '../../core/scale.js';
import {range} from '../../core/math.js';
import {engine} from '../../engine/audio-engine.js';
import {noteName} from '../../storage/library.js';
import {$,btn,el,options,tint,toast,toggle} from '../../ui/dom.js';
import {actionButton,drag,fieldControl,formatTimeParam,modal} from '../../ui/controls.js';
import {commitEdit} from '../../ui/history.js';
import {openWindow,windowFoot} from '../../ui/oscillators.js';
import {instrumentPresetTools} from '../../ui/presets.js';
import {convertQuietly} from '../../ui/steps-or-notes.js';
import {setMode,startAudio} from '../../ui/transport.js';
import {HIGHEST,LONG,LOWEST,PLAIN,SHORT,nextKey,readLine,rollFor} from './line.js';

const percent=v=>Number((v*100).toFixed(1))+'%',ALL=16;
export default function acidEditor(c,colorFocus=false){
 const def=instrumentFor(c),title=def.label;
 if(colorFocus){
  const box=modal(title),color=el('input');color.type='color';color.value=c.color;color.title='Channel color';
  box.append(color);actionButton('Apply color',()=>{c.color=color.value;commitEdit('Recolor channel');});color.focus();return;
 }
 const box=openWindow(c,title,'acidEditor','acid'),dialog=$('dialog'),panel=el('div','windowBody acidPanel'),refreshers=[];
 instrumentPresetTools(box,c);tint(panel,c.color,'accent');panel.dataset.instrument='acid';box.append(panel);
 const edited=()=>{const pick=box.querySelector('.presetTools select');if(pick)pick.value='';};
 const dials=el('div','dials acidDials');dials.setAttribute('aria-label','Sound');panel.append(dials);
 for(const [key,p] of Object.entries(def.params)){
  const cell=el('div','control');cell.dataset.param=key;dials.append(cell);const set=v=>{engine.change(()=>c[key]=v);edited();};
  if(p.options){
   const row=el('div','segments'),show=()=>[...row.children].forEach((b,i)=>b.setAttribute('aria-checked',String(p.options[i]===c[key])));row.setAttribute('role','radiogroup');row.setAttribute('aria-label',p.full);
   for(const v of p.options){const b=btn(v,p.full+' '+v+' • '+p.help,()=>{if(c[key]===v)return;set(v);commitEdit('Change '+p.full);show();});b.setAttribute('role','radio');row.append(b);}
   cell.append(el('span','caps',p.label),row);refreshers.push(show);show();continue;
  }
  const target=channelTarget(c,key),format=p.unit==='%'?percent:p.unit==='s'?formatTimeParam:v=>v>=1000?(v/1000).toFixed(2)+' kHz':Math.round(v)+' Hz';
  refreshers.push(fieldControl(cell,{...p,format,get:()=>c[key],set,reset:p.default,action:'Adjust '+p.full,target:targetInfo(target,Project)?target:null}).refresh);
 }
 // The line of the chosen pattern, a bar at a time.
 let bar=0;const pattern=()=>selectedPattern(),notes=()=>pattern().notes[c.id],from=()=>bar*ALL,count=()=>Math.min(ALL,pattern().length-from()),song=()=>guessScale(Project);
 const head=el('div','acidHead'),bars=el('select'),grid=el('div','acidSteps'),said=el('p','infoLine');bars.setAttribute('aria-label','Steps shown');
 // Steps of the Beat Grid show as well. With the first change they become notes, which can be loud, long and anywhere.
 const seen=()=>[...notes(),...readSteps(pattern(),c.id)],ready=()=>convertQuietly(c,pattern()),noNotes=()=>toast('The steps of this channel can’t become notes here. Clear them in the Beat Grid first.');
 const write=(fn,action)=>{
  if(!ready()){noNotes();return false;}
  engine.change(()=>{fn(notes());engine.invalidateScore();});paint();if(action)commitEdit(action);return true;
 };
 const roll=btn('New pattern','Roll another line in the key of your song. In a longer pattern with notes only the steps shown change. Undo brings the last one back',()=>{
  // What is there and not on the screen stays. Its steps become notes first, as with every change here.
  const p=pattern(),part=p.length>ALL&&seen().length?{from:from(),count:count()}:null;if(part&&!ready()){noNotes();return;}
  const made=rollFor(Project,p,c,Math.min(ALL,barSize()),Math.random,part);engine.change(()=>{p.tracks[c.id].forEach((s,i)=>{if(!part||i>=part.from&&i<part.from+part.count)s.on=false;});p.notes[c.id]=made;engine.invalidateScore();});paint();commitEdit('New Acid Bass pattern');
 },'primary'),play=btn('Play','Hear this pattern. Space does the same',()=>{if(engine.playing){engine.halt();return;}setMode('pat');startAudio(true);});
 head.append(el('strong','','Line'),bars,el('span','grow'),play,roll);bars.onchange=()=>{bar=Number(bars.value);paint();};
 const cells=range(ALL).map(i=>{
  const box=el('div','acidStep'),key=btn('','',()=>{if(key.moved){key.moved=false;return;}flip();},'acidKey'),bead=el('i'),name=el('span'),accent=btn('A','',()=>mark('accent'),'acidMark'),slide=btn('S','',()=>mark('slide'),'acidMark');key.append(bead,name);
  const here=()=>readLine(seen(),from(),ALL)[i],at=()=>from()+i,near=()=>{const line=readLine(seen(),0,pattern().length);for(let k=at();k>=0;k--)if(line[k])return line[k].key;return 36+(song().root+4)%12-4;};
  const flip=()=>{ready();const h=here();write(list=>{if(h)list.splice(list.indexOf(h.note),1);else list.push(pianoNote(near(),at(),SHORT,PLAIN));},(h?'Remove':'Add')+' Acid Bass note');if(!h)hear();};
  const hear=()=>{const h=here();if(h&&!engine.playing&&engine.ctx)engine.instruments.get(c.id)?.trigger(h.key,h.note.velocity,engine.soon(),.18);};
  const mark=what=>{ready();const h=here();if(!h)return;write(()=>{if(what==='accent')h.note.velocity=h.accent?PLAIN:1;else h.note.length=h.slide?SHORT:LONG;},(h[what]?'Remove ':'Add ')+what);};
  const move=by=>{ready();const h=here(),s=song();if(!h)return false;let k=h.key;for(let n=0;n<Math.abs(by);n++)k=nextKey(k,by,s);if(k===h.key)return false;write(()=>h.note.key=k);hear();return true;};
  key.onpointerdown=e=>{
   if(e.button||!here())return;const y=e.clientY;let done=0,moved=false;
   drag(e,ev=>{const want=Math.round((y-ev.clientY)/7);if(want!==done){moved=move(want-done)||moved;done=want;key.moved=true;}},()=>{if(moved)commitEdit('Move Acid Bass note');setTimeout(()=>{key.moved=false;});});
  };
  key.onkeydown=e=>{
   const by={ArrowUp:1,ArrowDown:-1}[e.key];if(!by||e.ctrlKey||e.altKey||e.metaKey)return;e.preventDefault();e.stopPropagation();ready();const h=here();if(!h)return;
   if(e.shiftKey){const k=h.key+12*by;if(k<LOWEST||k>HIGHEST)return;write(()=>h.note.key=k);hear();}else if(!move(by))return;commitEdit('Move Acid Bass note');
  };
  box.append(key,accent,slide);grid.append(box);
  return ()=>{
   const h=here(),there=i<count(),last=at()===pattern().length-1,step='Step '+(at()+1);box.hidden=!there;if(!there)return;box.classList.toggle('beat',at()%4===0);box.classList.toggle('on',!!h);
   name.textContent=h?noteName(h.key):'';bead.style.bottom=h?Math.round((Math.min(HIGHEST,Math.max(LOWEST,h.key))-LOWEST)/(HIGHEST-LOWEST)*78)+'px':'0';
   key.title=step+(h?' • Drag up or down for another note, click to remove it':' • Click to add a note');key.setAttribute('aria-label',step+', '+(h?noteName(h.key):'empty'));key.setAttribute('aria-pressed',String(!!h));
   toggle(accent,!!h?.accent);toggle(slide,!!h?.slide);accent.disabled=!h;slide.disabled=!h||last;accent.title='Accent: louder and brighter';slide.title=last?'The last step has nothing to slide to':'Slide into the next step';
   accent.setAttribute('aria-label',step+' accent');slide.setAttribute('aria-label',step+' slide');
  };
 });
 function paint(){
  const p=pattern(),many=Math.ceil(p.length/ALL);bar=Math.min(bar,many-1);bars.hidden=many<2;options(bars,range(many).map(k=>[String(k),'Steps '+(k*ALL+1)+' to '+Math.min(p.length,(k+1)*ALL)]),String(bar));
  for(const cell of cells)cell();const s=song(),state=channelState(p,c.id);
  said.textContent=p.name+(state==='steps'||state==='both'?' has steps in the Beat Grid. The first change here turns them into notes, so that they can slide.':state==='empty'?' is empty. Click New pattern, or click a step.':', '+noteName(s.root).slice(0,-1)+' '+s.mode.toLowerCase()+'. The same notes stand in the Piano Roll: a loud one is an accent, one that reaches into the next slides.');
 }
 const line=el('section','box acidLine');line.setAttribute('aria-label','Line');line.append(head,grid,said);panel.append(line);
 let now=-1;const tick=()=>{
  if(!dialog.open||!panel.isConnected)return;const playing=engine.playing;if(play.textContent!==(playing?'Stop':'Play'))play.textContent=playing?'Stop':'Play';
  let step=-1;if(playing){const f=engine.frame(engine.at(engine.ctx.currentTime));if(f?.pattern===pattern()&&!f.empty)step=f.i-from();}
  if(step!==now){now=step;[...grid.children].forEach((x,i)=>x.classList.toggle('now',i===step));}requestAnimationFrame(tick);
 };
 const refresh=()=>{for(const r of refreshers)r();paint();};
 dialog.editor={channel:c,refresh(){refresh();box.querySelector('.presetTools').refresh();}};
 refresh();windowFoot(c);requestAnimationFrame(tick);
}
