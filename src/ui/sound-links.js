import {Project,relinkSounds,sampleRefs,soundSlots} from '../core/project.js';
import {library} from '../storage/library.js';
import {engine} from '../engine/audio-engine.js';
import {$,btn,el,toast} from './dom.js';
import {actionButton,modal} from './controls.js';
import {commitEdit} from './history.js';
import {loadForPlacement,safe,showPicker} from './browser.js';
import {layoutPlaylist} from './playlist.js';
import {refreshPads} from './pads.js';
import {renderRack} from './rack.js';

// Sounds this project names but cannot play, and sounds an older file was linked
// to by name and size. Nothing here changes the project until the user decides.
const missingSounds=()=>{
 const refs=sampleRefs(Project);
 return Project.samples.filter(s=>refs.has(s.id)&&!library.cache.has(s.id));
};
const linkedSounds=()=>{
 const refs=sampleRefs(Project);
 return Project.samples.filter(s=>refs.has(s.id)&&s.original);
};
function apply(from,to,label,edit=()=>{}){
 engine.change(()=>{
  for(const v of engine.voices)if([...soundSlots(v.channel??{}),v.channel??{}].some(s=>s.sampleId===from))v.stop(engine.ctx.currentTime);
  edit();relinkSounds(Project,new Map([[from,to]]));engine.invalidateScore();
 });
 library.evict();commitEdit(label);renderRack();refreshPads();layoutPlaylist();
}
async function replaceSound(ref,item){
 item=await library.ensureHash(item.id);
 const same=!!ref.hash&&item.hash===ref.hash,box=modal('Replace sound');
 box.append(el('p',same?'':'warning',same?'“'+item.name+'” is the same recording as the missing “'+ref.name+'”.':
  '“'+item.name+'” is a different recording from the missing “'+ref.name+'”, even if the name matches. The song will sound different.'),
  el('p','infoLine','It replaces every use in this project. A Sampler starts again with the whole sound. Undo brings the old reference back.'));
 const cancel=btn('Cancel','Keep the missing sound',()=>$('dialog').close());
 $('dialogFoot').append(cancel,btn('Replace sound','Use the chosen sound in this project',safe(async()=>{
  $('dialog').close();
  await loadForPlacement(item.id);
  const end=library.cache.get(item.id).normal.duration;
  apply(ref.id,item.id,'Replace missing sound',()=>{
   for(const c of Project.channels){
    if(!same&&c.sampleId===ref.id&&Object.hasOwn(c,'loopEnd'))Object.assign(c,{start:0,end,loopStart:0,loopEnd:end});
    for(const slot of soundSlots(c))if(slot.sampleId===ref.id&&Object.hasOwn(slot,'name'))slot.name=item.name;
   }
   for(const c of Project.playlist.clips)if(c.sampleId===ref.id)c.name=item.name;
  });
  if(missingSounds().length)checkSounds();
  toast('Replaced '+ref.name+' with '+item.name);
 }),'primary'));
 cancel.focus();
}
function unlinkSound(ref){
 const {original,hash,...rest}=ref;
 apply(ref.id,original.id,'Unlink sound',()=>Project.samples.push({...rest,...original}));
 toast('Back to the original reference. Choose Replace to pick a sound.');
}
function soundRows(box){
 const row=(name,detail,...actions)=>{
  const line=el('div','fileRow'),text=el('div','grow');
  text.title=name;text.append(el('strong','',name),el('small','',detail));line.append(text,...actions);box.append(line);
 };
 for(const ref of missingSounds())row(ref.name,'Missing · muted',
  btn('Replace…','Choose another sound for '+ref.name,()=>showPicker(safe(items=>replaceSound(ref,items[0])))));
 for(const ref of linkedSounds())row(ref.original.name,'Linked by name and size to “'+(library.item(ref.id)?.name??ref.name)+'”, not checked by content',
  btn('Unlink','Go back to the reference saved in the file',()=>{unlinkSound(ref);checkSounds();}));
}
function checkSounds(){
 const box=modal('Check sounds');
 $('dialog').classList.add('files');$('dialog').addEventListener('close',()=>$('dialog').classList.remove('files'),{once:true});
 if(missingSounds().length||linkedSounds().length)soundRows(box);
 else box.append(el('p','infoLine','Every sound in this project is available.'));
 actionButton('Done',()=>{});
}
const soundsNeedCheck=()=>missingSounds().length+linkedSounds().length>0;

export {checkSounds,soundRows,soundsNeedCheck};
