import {Project,makePattern,newId,patternById,patternClip} from '../core/project.js';
import {pad} from '../core/math.js';
import {engine} from '../engine/audio-engine.js';
import {commitEdit} from './history.js';
import {paintTransport,setMode} from './transport.js';
import {$,btn,el,options,toast} from './dom.js';
import {syncDirty} from './projects.js';
import {renderRack,showPattern} from './rack.js';
import {arrangement,layoutPlaylist} from './playlist.js';
import {actionButton,askName,confirmAction,field,modal,popup} from './controls.js';
import {displayed} from './dock.js';

function pickPattern(id){
 const song=Project.mode==='song';
 engine.change(()=>{Project.pattern=id;},!song);syncDirty();
 const shown=song&&engine.playing?engine.frame(engine.at(engine.ctx.currentTime))?.pattern.id??id:id;
 paintTransport();if(patternById(displayed)&&shown!==displayed)showPattern(shown);else renderRack();
 // A song that plays or pauses shows the pattern at the playhead.
 if(song&&engine.state!=='stopped')toast('The song decides which pattern you see.',['Switch to Pattern',()=>setMode('pat')]);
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
   const next=makePattern(name,Project.channels,p.length);Project.patterns.push(next);choose(next.id);commitEdit('Create pattern');
  })],
  ['Rename pattern',()=>askName('Rename pattern',p.name,name=>{p.name=name;renderRack();layoutPlaylist();commitEdit('Rename pattern');})],
  ['Clone pattern',()=>{
   const copy=structuredClone(p);copy.id=newId();copy.name+=' copy';Project.patterns.push(copy);choose(copy.id);
   commitEdit('Clone pattern');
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
 const box=modal('Song order'),draft=Project.playlist.clips.filter(c=>c.type==='pattern').sort((a,b)=>a.start-b.start).map(c=>c.patternId),list=el('div');
 const picker=el('select');options(picker,Project.patterns.map(p=>[p.id,p.name]),Project.pattern);
 picker.title='Pattern to append';
 const add=el('div','flex');
 add.append(picker,btn('Append','Add to end of song',()=>{draft.push(Number(picker.value));render();},'','plus'));
 box.append(el('p','','Apply replaces pattern clips with this sequence on track 1. Audio clips stay in place. Use F5 for overlapping tracks.'),add,list);
 function render(){
  list.replaceChildren();
  draft.forEach((id,i)=>{
   const row=el('div','line');
   row.append(el('span','grow',pad(i+1)+'   '+patternById(id).name));
   if(i)row.append(btn('↑','Move up',()=>{[draft[i-1],draft[i]]=[draft[i],draft[i-1]];render();}));
   if(i<draft.length-1)row.append(btn('↓','Move down',()=>{[draft[i],draft[i+1]]=[draft[i+1],draft[i]];render();}));
   if(draft.length>1)row.append(btn('','Remove entry',()=>{draft.splice(i,1);render();},'icon','close'));
   list.append(row);
  });
 }
 render();
 actionButton('Apply',()=>{engine.change(()=>{
  let x=0;
  const clips=draft.map(id=>{const p=patternById(id),clip=patternClip(p,0,x);x+=p.length;return clip;});
  engine.invalidateScore();Project.playlist.clips=Project.playlist.clips.filter(c=>c.type!=='pattern').concat(clips);
 },Project.mode==='song');paintTransport();commitEdit('Edit song order');layoutPlaylist();});
}

function installPatterns(){
 $('pattern').onchange=e=>pickPattern(Number(e.target.value));
 $('patterns').onclick=()=>patternTools();
}

export {installPatterns,patternTools,pickPattern};
