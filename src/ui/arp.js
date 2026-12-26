// The row of the arpeggiator in the Piano Roll, and turning what it plays into notes.
import {ARP_MODES,ARP_OCTAVES,ARP_RATES,arpOf,hitNote,newArp,playedIn} from '../core/arp.js';
import {clamp,range} from '../core/math.js';
import {Project,pianoNote} from '../core/project.js';
import {engine} from '../engine/audio-engine.js';
import {$,options,pct,toast,toggle} from './dom.js';
import {current} from './dock.js';
import {fieldControl} from './controls.js';
import {commitEdit} from './history.js';
import {notesChanged,roll} from './piano-roll.js';

const SPEEDS={'1/8 D':'1/8 dotted','1/4 T':'1/4 triplet','1/8 T':'1/8 triplet','1/16 T':'1/16 triplet'};
const settings=c=>({...newArp(),...c.app.arp});
// Changes it as a whole, so a song in which nobody ever touched it is saved as before.
export function setArp(c,changes){
 const before=arpOf(c);engine.change(()=>{c.app.arp={...settings(c),...changes};engine.invalidateScore();});
 return before!==arpOf(c);
}
// Every hit in a pattern with its key. Random draws anew at every place in the song: here it is what plays the first time.
export function arpKeys(p,c){
 const clip=Project.mode==='pat'?null:Project.playlist.clips.filter(q=>q.patternId===p.id&&q.type==='pattern').sort((a,b)=>a.start-b.start)[0],from=clip?clip.start-clip.offset%p.length:0;
 return playedIn(p,c).filter(h=>h.start<p.length).map(h=>({...h,...hitNote({...h,pattern:p,channel:c,clip},from+h.start+(clip&&from+h.start<clip.start?p.length:0))}));
}
export function turnIntoNotes(c){
 if(!arpOf(c)){toast('Switch the arpeggiator on first, then its notes can be written down.');return;}
 const made=Project.patterns.map(p=>[p,arpKeys(p,c).map(({start,length,key,note})=>Object.assign(pianoNote(key,start,length,note.velocity),{pan:note.pan}))]),count=made.reduce((n,[,list])=>n+list.length,0);
 if(!count){toast('This channel has no notes yet, so there is nothing to write down. Draw a chord first.');return;}
 engine.change(()=>{
  // Silent notes and those after the end of a pattern made no hit, so they stay as they are.
  for(const [p,list] of made)p.notes[c.id]=[...p.notes[c.id].filter(n=>!(n.velocity>0&&n.start<p.length)),...list];
  c.app.arp={...c.app.arp,on:false};engine.invalidateScore();
 });
 roll.selection.clear();notesChanged();paintArp();commitEdit('Turn arpeggio into notes');
 toast(count+(count===1?' note':' notes')+' written down for '+c.name+', and its arpeggiator is off. Undo brings both back.');
}
let knobs=[];
export function paintArp(){
 const c=current(),a=settings(c);
 toggle($('arpButton'),a.on);$('arpButton').setAttribute('aria-expanded',!$('arpTools').hidden);
 $('arpOn').checked=a.on;$('arpMode').value=a.mode;$('arpRate').value=a.rate;$('arpOctaves').value=a.octaves;$('arpNotes').disabled=!a.on;for(const k of knobs)k.refresh();
}
export function installArp(){
 const save=label=>{notesChanged();paintArp();commitEdit(label);},set=(key,label,read=x=>x)=>e=>{setArp(current(),{[key]:read(e.target.value)});save(label);};
 options($('arpMode'),ARP_MODES.map(n=>[n,n]),'Up');options($('arpRate'),Object.keys(ARP_RATES).map(n=>[n,SPEEDS[n]??n]),'1/16');options($('arpOctaves'),range(ARP_OCTAVES).map(i=>[i+1,i+1]),1);
 $('arpButton').onclick=()=>{$('arpTools').hidden=!$('arpTools').hidden;paintArp();};
 $('arpOn').onchange=e=>{setArp(current(),{on:e.target.checked});save(e.target.checked?'Switch arpeggiator on':'Switch arpeggiator off');};
 $('arpMode').onchange=set('mode','Change arpeggio order');$('arpRate').onchange=set('rate','Change arpeggio speed');$('arpOctaves').onchange=set('octaves','Change arpeggio octaves',Number);
 knobs=[['arpGate','gate','Gate',.05],['arpSwing','swing','Swing',0]].map(([id,key,label,min])=>fieldControl($(id),{label:'Arpeggio '+label.toLowerCase(),caption:label,min,max:1,step:.01,reset:newArp()[key],
  get:()=>settings(current())[key],set:v=>{setArp(current(),{[key]:clamp(v,min,1)});notesChanged();},format:pct}));
 $('arpNotes').onclick=()=>turnIntoNotes(current());
}
