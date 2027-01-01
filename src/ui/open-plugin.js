import {KNOBS_MOST,MOVES,fromState,onlyNotes} from '../core/open-plugin.js';
import {renewOpen} from '../engine/open-node.js';
import {licenceTexts,look,onTrial,pluginFiles,readList,readPlugin,removePlugin,settingsFor,soundFor,soundsFor,takeFile,tryAgain,whyNot} from '../storage/open-plugins.js';
import {btn,el,options,toast} from './dom.js';
import {fieldControl} from './controls.js';
import {commitEdit} from './history.js';
import {targetId} from '../core/automation.js';
import {Project} from '../core/project.js';
import {soundList} from './open-sounds.js';

// Plugins that need a knob set before they answer to notes, by their own ID.
const FIRST={'studio.opendaw.openrb.bass':{Play:0}};
const STEPPED=1,HIDDEN=4,READ_ONLY=8,BYPASS=16,LIST_MOST=32,GROUP_FROM=40,FOUND_MOST=60;
// Knobs a plugin has for quick changes to a sound. They carry the name of what they do in it, or a dash.
// Where it has none, the usual ones stand on top, the first of each kind.
const USUAL=[/cutoff/i,/filter.*resonance/i,/amp.*attack/i,/amp.*decay/i,/amp.*sustain/i,/amp.*release/i,/^(global|master|main|output)? ?(volume|level|gain)$/i];
const QUICK=/^(?:M|Macro ?)\d+(?:: *| +|$)/i;
const size=n=>n<1e6?Math.max(1,Math.round(n/1000))+' KB':(n/1e6).toFixed(1)+' MB',plain=v=>String(Number(v.toPrecision(3)));
const fits=(p,kind)=>!onlyNotes(p)&&p.features.includes('instrument')===(kind==='instrument');
// Some plugins name no groups. Then the first words of a name do, up to its first number: "A Osc 2 Pitch" stands in "A Osc 2".
function grouped(knobs){
 if(knobs.length<=GROUP_FROM||knobs.some(k=>k.group))return knobs;const first=k=>k.name.split(' ')[0],long=k=>/^.*?\d\S*(?= )/.exec(k.name)?.[0]??first(k),count=(of,g)=>knobs.filter(k=>of(k)===g).length;
 return knobs.map(k=>{const g=[long,first].find(of=>count(of,of(k))>2)?.(k);return {...k,group:g??'Main',label:g&&k.name.slice(g.length).trim()||k.name};});
}
// What stands in the window of an open plugin: which one it is, where it comes from, and its knobs in our own style. The plugin's
// own page is never shown, because it would bring a stranger's script along. `change` puts new settings into the
// song, `target` is the address of one of them for automation, `play` lets a chosen sound be heard, and `grown` hears that the box has another size.
export function openPluginBox({kind,values,change,target,play=()=>{},grown=()=>{}}){
 const box=el('div','openPlugin'),head=el('div','openHead'),about=el('p','infoLine openAbout'),legal=btn('Licence','Read the licence and the notices in the plugin’s file',()=>{const open=paper.hidden;paper.hidden=!open;legal.setAttribute('aria-expanded',open);if(open)readLicence();else grown();}),paper=el('div','openLicence'),note=el('p','infoLine openNote'),again=btn('Try it again','Start this plugin once more',()=>{tryAgain(values().plugin.sha);renewOpen();draw();}),
  remove=btn('Remove from this computer','Take the plugin file out of Clankbox’s storage. The song keeps its settings',()=>busy(async()=>{await removePlugin(values().plugin.sha);renewOpen();await draw();})),
  body=el('div','openKnobs'),pick=el('select'),file=el('input');file.type='file';file.accept='.gz,.tgz';file.hidden=true;file.className='openFile';
 const sounds=soundList(pickSound),every=btn('','Every knob of this plugin',()=>{wide=!wide;fillKnobs();});every.classList.add('openEvery');
 let shown=null,shownState=null,read=null,wide=false,group=null,drawnMoves=null,refreshers=[],told=new Map(),alive=true,round=0;
 pick.title='Plugins you have opened on this computer';pick.setAttribute('aria-label','Opened plugins');
 head.append(pick,btn('Open plugin file','Open a free plugin · .wclap.tar.gz',()=>{file.value='';file.click();},'primary','folder'),file);sounds.box.hidden=true;legal.hidden=paper.hidden=true;box.append(head,about,legal,paper,note,again,sounds.box,body,remove);
 const choices=()=>pluginFiles().flatMap(f=>f.plugins.filter(p=>fits(p,kind)).map(p=>({key:f.sha+' '+p.id,f,p})));
 const keyOf=p=>p?p.sha+' '+p.id:'';
 async function choose(f,p){
  const next=await settingsFor(f,p,FIRST[p.id]);if(!alive)return;read=null;change(v=>Object.assign(v,next,{moves:[]},Object.fromEntries(MOVES.map(key=>[key,0]))));commitEdit('Choose '+next.plugin.name);renewOpen();shown=null;await draw();
 }
 const busy=async job=>{box.setAttribute('aria-busy','true');note.hidden=false;note.textContent='Trying the plugin…';try{await job();}catch(error){toast(error.message);await draw();}finally{box.removeAttribute('aria-busy');}};
 const take=f=>busy(async()=>{
  const entry=await takeFile(f),mine=entry.plugins.filter(p=>fits(p,kind));if(entry.unkept)toast('This plugin works until you close the page. It could not be kept: '+entry.unkept);
  // The file that a song was missing.
  const now=values().plugin;if(now?.sha===entry.sha){tryAgain(entry.sha);renewOpen();shown=null;await draw();return;}
  if(!mine.length)throw Error(kind==='instrument'?'This file has only effects. Add Open effect in the Mixer.':'This file has only instruments. Add Open instrument to a channel.');
  await choose(entry,mine[0]);
 });
 file.onchange=()=>{if(file.files[0])take(file.files[0]);};
 box.ondragover=e=>{e.preventDefault();e.stopPropagation();};box.ondrop=e=>{e.preventDefault();e.stopPropagation();const f=e.dataTransfer.files[0];if(f)take(f);};
 pick.onchange=()=>{const c=choices().find(x=>x.key===pick.value);if(c)busy(async()=>{await look({sha:c.f.sha});await choose(c.f,c.p);});};
 function words(){
  const p=values().plugin,why=whyNot(p),list=choices();
  options(pick,[...(p&&!list.some(x=>x.key===keyOf(p))?[[keyOf(p),p.name]]:p?[]:[['',list.length?'Choose a plugin':'No plugin yet']]),...list.map(x=>[x.key,x.p.name])],keyOf(p));
  about.textContent=p?p.name+' · by '+p.author+' · licence '+p.licence+' · '+size(p.size):'A plugin is made by somebody else. Only open files from people you trust. Clankbox never fetches one by itself.';
  note.textContent=!p?'':why==='stopped last time'?'Clankbox was closed or stopped while it tried this plugin, so the song opened without it. Nothing in the song is lost.':
   why==='loading'?'Looking for the plugin…':why?'This song needs the plugin file “'+p.file+'”. Open it here, and everything plays as before. Until then '+(kind==='instrument'?'this channel is silent':'this effect lets the sound pass')+'. Nothing in the song is lost.':
   !p.whole?'This plugin’s own data is larger than 1 MB, so the song keeps only its knobs.':onTrial(p.sha)?'On trial for its first seconds.':'';
  if(p&&onTrial(p.sha))setTimeout(()=>{if(alive&&box.isConnected&&!box.hasAttribute('aria-busy'))words();},1000);
  note.hidden=!note.textContent;again.hidden=why!=='stopped last time';remove.hidden=!p||!!why;legal.hidden=!p||!!why&&why!=='stopped last time';
  if(legal.hidden||paper.dataset.sha!==p.sha){paper.hidden=true;paper.replaceChildren();paper.dataset.sha=p?.sha??'';legal.setAttribute('aria-expanded',false);}
 }
 // Another sound sets all knobs, also those that clips move.
 const withMoves=next=>{const at=new Map(next.knobs);values().moves.forEach((m,i)=>{if(m)next[MOVES[i]]=Math.min(1,Math.max(0,((at.get(m[0])??m[2])-m[2])/(m[3]-m[2])));});return next;};
 async function readLicence(){
  const p=values().plugin,list=await licenceTexts(p.sha);if(!alive||paper.hidden||values().plugin?.sha!==p.sha)return;
  if(!list.length){paper.replaceChildren(el('p','infoLine','This file brings no licence text along. Ask its author before you pass the plugin on.'));grown();return;}
  const which=el('select'),words=el('pre');which.setAttribute('aria-label','Text');options(which,list.map(([name],i)=>[String(i),name.split('/').slice(list.every(([n])=>n.includes('/'))?1:0).join(' · ')]),'0');
  words.tabIndex=0;words.setAttribute('aria-label','Licence text');const show=()=>{words.textContent=list[which.value][1];words.scrollTop=0;};which.onchange=show;show();paper.replaceChildren(...(list.length>1?[which]:[]),words);grown();
 }
 const placeOf=id=>values().moves.findIndex(m=>m?.[0]===id);
 // Gives a knob one of the eight places. One that no clip and no macro uses any more is free again.
 function automate(k){
  const v=values(),used=new Set([...Project.playlist.clips.filter(c=>c.type==='automation').map(c=>c.target),...Project.channels.flatMap(c=>c.macros.flatMap(m=>m.mappings.map(l=>l.target)))].map(targetId));
  let i=placeOf(k.id);if(i<0){i=MOVES.findIndex((key,n)=>!v.moves[n]||!used.has(targetId(target(key))));if(i<0){toast('Eight knobs of one plugin can be automated. Remove the clips of one of them first.');return null;}
   const now=v.knobs.find(([id])=>id===k.id)?.[1]??k.def,old=v.moves[i];
   change(s=>{
    // The one before stays where its knob stood.
    if(old){const x=old[2]+(old[3]-old[2])*s[MOVES[i]];s.knobs=[...s.knobs.filter(([id])=>id!==old[0]),[old[0],x]];}
    s.moves=Array.from({length:Math.max(s.moves.length,i+1)},(_,n)=>n===i?[k.id,k.name.slice(0,200),k.min,k.max,!!(k.flags&STEPPED)]:s.moves[n]??null);s[MOVES[i]]=(now-k.min)/(k.max-k.min);
   });}
  return target(MOVES[i]);
 }
 // One of the sounds in the plugin's file. `last` says whether it is still the one that is wanted.
 async function pickSound(sound,name,last){
  try{
   const p=values().plugin;if(!read)await draw();const got=await soundFor(p,read,sound);if(!alive||values().plugin?.sha!==p.sha||values().plugin.id!==p.id)return;
   if(!last())return;
   read={...read,knobs:got.knobs};shownState=got.values.state;const next=withMoves(got.values);change(v=>Object.assign(v,next));commitEdit('Choose the sound '+name);fillKnobs();play();
  }catch(error){if(alive)toast(error.message);}
 }
 async function draw(){
  if(!alive)return;words();const p=values().plugin,mine=++round,old=()=>mine!==round||!alive;
  if(whyNot(p)==='loading'){await look(p);if(old())return;words();}
  if(whyNot(p)){shown=read=null;sounds.box.hidden=true;body.replaceChildren();refreshers=[];grown();return;}
  const state=values().state;
  if(read&&shown===keyOf(p)&&shownState===state){sounds.show(sounds.of,p.sound);if(values().moves!==drawnMoves)fillKnobs();else for(const r of refreshers)r();return;}
  // Another plugin, or another sound of the same one, after Undo for example. Then its quick knobs may have other names.
  let next;try{next=await readPlugin(p.sha,p.id,state?fromState(state):null);}catch(error){if(!old()){note.hidden=false;note.textContent=error.message;}return;}
  const own=await soundsFor(p.sha);if(old())return;
  const same=shown===keyOf(p);read=next;shown=keyOf(p);shownState=state;if(!same){wide=false;group=null;}told=new Map();
  sounds.of=own?.list??[];sounds.box.hidden=!sounds.of.length||kind!=='instrument';if(!sounds.box.hidden)sounds.show(sounds.of,p.sound);fillKnobs();
 }
 function fillKnobs(){
  drawnMoves=values().moves;const knobs=grouped(read.knobs.filter(k=>!(k.flags&(HIDDEN|READ_ONLY|BYPASS))&&k.max>k.min).slice(0,KNOBS_MOST)),say=(...a)=>read.say(...a);told=new Map();refreshers=[];body.replaceChildren();
  if(knobs.length<=GROUP_FROM){const row=el('div','dials');body.append(row);for(const k of knobs)row.append(control(k,say));grown();return;}
  const quick=knobs.filter(k=>QUICK.test(k.name)),named=quick.map(k=>({...k,label:k.name.replace(QUICK,'').trim()||k.name})).filter(k=>k.label!=='-'),first=el('div','dials'),top=named.length?named:USUAL.map(r=>knobs.find(k=>r.test(k.name))).filter(Boolean).map(k=>({...k,label:k.name.replace(/^[A-Z] (?=\S)/,'')}));
  first.classList.add('quick');if(top.length)body.append(first);for(const k of top)first.append(control(k,say));
  every.textContent=wide?'Hide the knobs':'All '+knobs.length+' knobs';every.setAttribute('aria-expanded',wide);body.append(every);
  if(wide){
   const line=el('div','openFind'),find=el('input'),which=el('select'),row=el('div','dials'),groups=[...new Set(knobs.map(k=>k.group))],start=refreshers.length;find.type='search';find.placeholder=find.title='Search the knobs';which.setAttribute('aria-label','Group of knobs');
   if(!groups.includes(group))group=groups[0];options(which,groups.map(g=>[g,g||'Other']),group);
   const fill=()=>{
    const w=find.value.trim().toLowerCase().split(/\s+/).filter(Boolean),found=w.length?knobs.filter(k=>w.every(x=>(k.group+' '+k.name).toLowerCase().includes(x))):knobs.filter(k=>k.group===group);
    refreshers.length=start;row.replaceChildren(...found.slice(0,FOUND_MOST).map(k=>control(w.length?{...k,label:k.name}:k,say)));row.classList.toggle('found',!!w.length);which.disabled=!!w.length;
    if(found.length>FOUND_MOST)row.append(el('p','infoLine',found.length-FOUND_MOST+' more. Another word finds them.'));if(!found.length)row.append(el('p','infoLine','No knob with that name. Try fewer letters.'));grown();
   };
   find.oninput=fill;which.onchange=()=>{group=which.value;fill();};line.append(find,which);body.append(line,row);fill();
  }
  grown();
 }
 function control(k,say){
  const cell=el('div','control'),place=placeOf(k.id),get=()=>place<0?values().knobs.find(([id])=>id===k.id)?.[1]??k.def:k.min+(k.max-k.min)*values()[MOVES[place]],action='Adjust '+k.name;cell.dataset.knob=k.name;
  const set=v=>change(s=>{if(place>=0){s[MOVES[place]]=(v-k.min)/(k.max-k.min);return;}s.knobs=s.knobs.some(([id])=>id===k.id)?s.knobs.map(x=>x[0]===k.id?[k.id,v]:x):[...s.knobs,[k.id,v]];});
  // The plugin itself says what a value is called. Until it has answered, the number stands there.
  const ask=(v,then)=>{const at=k.id+' '+v;if(told.has(at))return told.get(at);told.set(at,null);say(k.id,v).then(s=>{told.set(at,s);if(alive&&s)then();},()=>{});return null;};
  if(k.flags&STEPPED&&k.max-k.min<LIST_MOST){
   const list=el('select'),steps=Array.from({length:Math.round(k.max-k.min)+1},(_,i)=>k.min+i),show=()=>options(list,steps.map(v=>[String(v),ask(v,show)||plain(v)]),String(Math.round(get())));
   list.setAttribute('aria-label',k.name);list.title=k.name;list.onchange=()=>{set(Number(list.value));commitEdit(action);};cell.classList.add('choice');cell.append(el('span','caps',k.label??k.name),list);refreshers.push(show);show();return cell;
  }
  const knob=fieldControl(cell,{label:k.label??k.name,min:k.min,max:k.max,step:k.flags&STEPPED?1:(k.max-k.min)/1000,reset:k.def,get,set,action,target:place<0?null:target(MOVES[place]),prepare:()=>automate(k),format:v=>k.mute?plain(v):ask(v,()=>knob?.refresh())||plain(v)});
  refreshers.push(()=>knob.refresh());return cell;
 }
 readList().then(draw);
 return {box,refresh:draw,end(){alive=false;}};
}
