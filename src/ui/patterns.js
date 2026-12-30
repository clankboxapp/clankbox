import {Project,barSize,makePattern,newId,patternById} from '../core/project.js';
import {pad} from '../core/math.js';
import {nameWith} from '../core/free-name.js';
import {inOrder,orderChanges,orderOf,patternOf,sameOrder} from '../core/song-order.js';
import {engine} from '../engine/audio-engine.js';
import {commitEdit} from './history.js';
import {paintTransport,setMode,startAudio} from './transport.js';
import {$,btn,el,options,toast} from './dom.js';
import {syncDirty} from './projects.js';
import {hold,renderRack,showPattern} from './rack.js';
import {arrangement,layoutPlaylist,songSeek} from './playlist.js';
import {actionButton,askName,confirmAction,field,modal,popup} from './controls.js';
import {displayed} from './dock.js';

function pickPattern(id){
 const song=Project.mode==='song';
 engine.change(()=>{Project.pattern=id;},!song);syncDirty();
 hold(id);paintTransport();if(patternById(displayed)&&id!==displayed)showPattern(id);else renderRack();
}
function patternTools(inPlaylist=false){
 const p=patternById(inPlaylist?arrangement.pattern:displayed);
 function choose(id){
  if(inPlaylist){
   arrangement.pattern=id;
   engine.change(()=>Project.pattern=id);renderRack();layoutPlaylist();
  }else{pickPattern(id);layoutPlaylist();}
 }
 const items=[
  ['New pattern',()=>askName('New pattern','Pattern '+(Project.patterns.length+1),name=>{
   const next=makePattern(name,Project.channels,p.length);Project.patterns.push(next);choose(next.id);commitEdit('Create pattern',null,p.id);
  })],
  ['Rename pattern',()=>askName('Rename pattern',p.name,name=>{p.name=name;renderRack();layoutPlaylist();commitEdit('Rename pattern');})],
  ['Clone pattern',()=>{
   const copy=structuredClone(p);copy.id=newId();copy.name=nameWith(copy.name,' copy');Project.patterns.push(copy);choose(copy.id);
   commitEdit('Clone pattern',null,p.id);
  }],
  ['Recolor pattern',()=>{
   const box=modal('Pattern color'),input=field(box,p.name,el('input'));
   input.type='color';input.value=p.color;
   actionButton('Apply',()=>{p.color=input.value;layoutPlaylist();renderRack();commitEdit('Recolor pattern');});
  }],
  ['Edit song order',songEditor]
 ];
 if(Project.patterns.length>1)items.push(['Delete pattern',()=>confirmAction('Delete pattern','Remove '+p.name+' from this session and the song?',()=>{
  engine.invalidateScore();Project.patterns=Project.patterns.filter(q=>q!==p);
  Project.playlist.clips=Project.playlist.clips.filter(clip=>clip.patternId!==p.id);
  choose(Project.patterns[0].id);commitEdit('Delete pattern');
 }),'danger']);
 popup(inPlaylist?$('clipPatterns'):$('patterns'),items);
}
function songEditor(){
 const box=modal('Song order'),clips=()=>Project.playlist.clips,draft=orderOf(clips()),list=el('div'),note=el('p','warning');
 const picker=el('select');options(picker,Project.patterns.map(p=>[p.id,p.name]),Project.pattern);
 picker.title='Pattern to append';
 const add=el('div','flex');
 add.append(picker,btn('Append','Add to end of song',()=>{draft.push({patternId:Number(picker.value)});render();},'','plus'));
 box.append(el('p','','The patterns play one after the other in this order. Audio clips stay in place. To layer patterns, use the Timeline (F5).'),note,add,list);
 // Said before Apply, because a row cannot hold what plays together.
 const warn=()=>{
  const {layered,gaps,longer}=orderChanges(clips(),draft),n=Math.round(Math.abs(longer)/barSize()*100)/100;note.hidden=!layered&&!gaps;
  note.textContent='This song has '+[...(layered?['layered clips']:[]),...(gaps?['gaps between its clips']:[])].join(' and ')+'. '+
   (sameOrder(clips(),draft)?'If you change the order, Apply':'Apply')+' puts everything in a row'+(n?' and makes it '+n+(n===1?' bar ':' bars ')+(longer>0?'longer.':'shorter.'):'.');
 };
 function render(){
  list.replaceChildren();warn();
  draft.forEach((entry,i)=>{
   const row=el('div','line');
   row.append(el('span','grow',pad(i+1)+'   '+patternById(patternOf(entry)).name));
   if(i)row.append(btn('↑','Move up',()=>{[draft[i-1],draft[i]]=[draft[i],draft[i-1]];render();}));
   if(i<draft.length-1)row.append(btn('↓','Move down',()=>{[draft[i],draft[i+1]]=[draft[i+1],draft[i]];render();}));
   if(draft.length>1)row.append(btn('','Remove entry',()=>{draft.splice(i,1);render();},'icon','close'));
   list.append(row);
  });
 }
 render();
 actionButton('Apply',()=>{if(sameOrder(clips(),draft))return;engine.change(()=>{
  engine.invalidateScore();Project.playlist.clips=inOrder(clips(),draft);
 },Project.mode==='song');paintTransport();commitEdit('Edit song order');layoutPlaylist();
  // Play may still stand on Pattern, and Export takes the whole song.
  toast('The song has its new order.',['Play the song',()=>{if(engine.playing)engine.halt();setMode('song');songSeek(0);startAudio(true);}]);
 });
}

function installPatterns(){
 $('pattern').onchange=e=>pickPattern(Number(e.target.value));
 $('patterns').onclick=()=>patternTools();
}

export {installPatterns,patternTools,pickPattern};
