// The one gate for commands that add steps or notes, and the two conversions.
// A channel uses steps or notes in a pattern. Only songs that already mix them
// go on doing so.
import {Project,byId,pianoNote} from '../core/project.js';
import {songLength} from '../core/clips.js';
import {STEP_KEYS,channelState,hiddenNotes,inside,notesOnly,planNotes,planSteps,usesNotes} from '../core/steps-or-notes.js';
import {readSteps} from '../core/step-notes.js';
import {engine} from '../engine/audio-engine.js';
import {noteName} from '../storage/library.js';
import {commitEdit} from './history.js';
import {modal} from './controls.js';
import {current} from './dock.js';
import {$,btn,el,toast} from './dom.js';
import {notesChanged,patternHere,roll} from './piano-roll.js';
import {reflectSteps} from './rack.js';
import {arpOf} from '../core/arp.js';

export const USES_NOTES='This channel uses notes here. Edit them in the Piano Roll.';
export const count=(n,one,many)=>n===1?'1 '+one:n+' '+many;
export function timingOf(c){
 const inst=engine.instruments?.get(c.id);
 return {hold:key=>inst?.stepHold(key)??null,holds:key=>inst?.holds(key)??[],varies:key=>!!inst?.varies(key),
  stepSeconds:engine.stepSeconds,swing:Project.swing};
}
const stepList=(c,p)=>readSteps(p,c.id,timingOf(c));
const inSong=()=>[Project.playlist.clips,songLength(),Project.playlist.useRegion?Project.playlist.region:null];
const plan=(c,p,steps)=>planNotes(p,c,steps,timingOf(c),...inSong());
const became=n=>count(n,'step became a note.','steps became notes.');
// Rows that lost their boxes since this song was opened. They say how to get them back.
const turned=new Set(),rowKey=(c,p)=>c.id+'/'+p.id;let song=null;
export const turnedToNotes=(c,p)=>song===Project.history&&turned.has(rowKey(c,p));
export const boxesBack=(c,p)=>['Get the boxes back',()=>{
 // Undo may have put other objects in their place.
 const channel=byId(c.id),pattern=Project.patterns.find(q=>q.id===p.id);if(channel&&pattern)convertNotes(channel,pattern);
}];
export const usesNotesHere=(c,p)=>toast(USES_NOTES,notesOnly(c)?null:boxesBack(c,p));
// Turns the planned steps into notes. The caller commits.
function applyNotes(c,p,{notes}){
 if(song!==Project.history){turned.clear();song=Project.history;}
 turned.add(rowKey(c,p));
 const made=notes.map(n=>pianoNote(n.key,n.start,n.length,n.velocity));
 engine.change(()=>{for(const n of notes)n.step.step.on=false;p.notes[c.id].push(...made);engine.invalidateScore();});
 if(p===patternHere()){reflectSteps(c);notesChanged();}
 return made;
}
// Every way in which a note would not sound like its step.
const reasons=[
 ['chance',n=>count(n,'step plays','steps play')+' only sometimes (probability below 100%). As '+(n===1?'a note it plays':'notes they play')+' every time.'],
 ['between',n=>count(n,'step has','steps have')+' a pitch between two keys. '+(n===1?'It moves':'They move')+' to the nearest key.'],
 ['end',n=>count(n,'step','steps')+' would be cut short at the pattern end.'],
 ['clip',n=>count(n,'step','steps')+' would sound different in the Timeline, where a clip or the loop region cuts notes but lets steps ring.'],
 ['layers',n=>count(n,'step plays','steps play')+' layered instruments that hold '+(n===1?'it':'them')+' for different lengths. One note cannot hold both, so all would last as long as the longest.'],
 ['random',n=>count(n,'step picks its layer','steps pick their layers')+' at random. '+(n===1?'It will pick again, once.':'They will pick again, once.')],
 ['stacked',n=>count(n,'step has','steps have')+' a note in the same place. Both play now, so '+(n===1?'it sounds':'they sound')+' louder.'],
 ['arp',n=>'The arpeggiator of this channel plays notes and leaves steps alone, so it would play '+(n===1?'this one.':'these '+n+'.')]];
function ask(title,lines,go){
 const box=modal(title);
 for(const line of lines)box.append(el('p','',line));
 const cancel=btn('Cancel','Change nothing',()=>$('dialog').close());
 $('dialogFoot').append(cancel,btn('Convert anyway','Convert all of them',()=>{$('dialog').close();go();},'primary'));
 cancel.focus();
}
const lost=({changes})=>reasons.filter(([key])=>changes[key]).map(([key,text])=>text(changes[key]));

// Call before adding notes. Returns what to tell the user, '' when nothing had
// to be converted, or null when a dialog asks first. Then `later` adds the notes
// if the user agrees. A conversion belongs to the same undo step as the notes.
export function gateNotes(c,p,later){
 if(channelState(p,c.id)!=='steps')return '';
 const steps=stepList(c,p),wanted=plan(c,p,steps);
 const go=()=>{applyNotes(c,p,wanted);return became(steps.length);};
 if(wanted.exact)return go();
 ask('Convert steps to notes',[c.name+' uses steps in '+p.name+'. To add notes, its '+count(steps.length,'step has','steps have')+' to become '+(steps.length===1?'a note.':'notes.'),
  ...lost(wanted)],()=>later(go()));
 return null;
}
// The same for a recorded note, which must never wait or get lost. Returns
// whether the channel is free of steps now.
export function convertQuietly(c,p){
 if(channelState(p,c.id)!=='steps')return true;
 const wanted=plan(c,p,stepList(c,p));
 if(wanted.exact)applyNotes(c,p,wanted);
 return wanted.exact;
}
// Before a take: `go` starts it, now or after the question. It receives a way
// to take the conversion back, for a take in which nobody played.
export function gateTake(c,p,go){
 const steps=stepList(c,p);
 if(channelState(p,c.id)!=='steps'){go(null);return;}
 const wanted=plan(c,p,steps),start=()=>{
  const before=structuredClone(p.tracks[c.id]),made=new Set(applyNotes(c,p,wanted).map(n=>n.id));toast(became(steps.length),boxesBack(c,p));
  const undo=()=>{
   if(!p.notes[c.id])return;
   engine.change(()=>{
    before.forEach((step,i)=>{if(p.tracks[c.id][i])Object.assign(p.tracks[c.id][i],step);});
    p.notes[c.id]=p.notes[c.id].filter(n=>!made.has(n.id));engine.invalidateScore();
   });
   if(p===patternHere()){reflectSteps(c);notesChanged();}
  };
  // The song as `undo` would leave it, for saving while the take is still empty.
  undo.before=song=>!p.notes[c.id]?song:{...song,patterns:song.patterns.map(q=>q!==p?q:{...p,
   tracks:{...p.tracks,[c.id]:p.tracks[c.id].map((step,i)=>({...step,...before[i]}))},
   notes:{...p.notes,[c.id]:p.notes[c.id].filter(n=>!made.has(n.id))}})};
  go(undo);
 };
 if(wanted.exact){start();return;}
 ask('Convert steps to notes',['Recording writes notes. '+c.name+' uses steps in '+p.name+', so its '+count(steps.length,'step has','steps have')+' to become '+(steps.length===1?'a note.':'notes.'),
  ...lost(wanted)],start);
}
// Call before adding steps. False means that the channel uses notes.
export function gateSteps(c,p,tell=true){
 if(usesNotes(p,c)){if(tell)usesNotesHere(c,p);return false;}
 const hidden=hiddenNotes(p,c.id);
 if(hidden.length&&channelState(p,c.id)==='empty'){
  // They would come back among the steps when the pattern grows again.
  p.notes[c.id]=p.notes[c.id].filter(n=>inside(p,n));engine.invalidateScore();
  if(tell)toast(count(hidden.length,'hidden note was','hidden notes were')+' removed after the end of '+p.name+'. Undo restores '+(hidden.length===1?'it.':'them.'));
 }
 return true;
}
export function convertSteps(c=current(),p=patternHere()){
 const all=stepList(c,p);
 if(!all.length){toast('This channel has no steps in this pattern.');return;}
 // Part of them only where steps and notes are mixed already.
 const chosen=c.id===current().id&&channelState(p,c.id)==='both'?all.filter(n=>roll.selection.has(n.id)):[];
 const list=chosen.length?chosen:all,wanted=plan(c,p,list);
 const go=()=>{
  const made=applyNotes(c,p,wanted);
  if(c.id===current().id&&p===patternHere())roll.selection=new Set(made.map(n=>n.id));
  notesChanged();commitEdit('Convert steps to notes');toast(became(made.length),boxesBack(c,p));
 };
 if(wanted.exact)go();else ask('Convert steps to notes',lost(wanted),go);
}
export function convertNotes(c=current(),p=patternHere()){
 const notes=p.notes[c.id].filter(n=>inside(p,n)),hidden=hiddenNotes(p,c.id).length;
 if(!notes.length){toast('This channel has no notes in this pattern.');return;}
 if(notesOnly(c)&&channelState(p,c.id)==='notes'){toast('Drum pads use notes, so that each pad can play. Nothing was changed.');return;}
 const wanted=planSteps(p,c,notes,timingOf(c),...inSong()),{misfits,longer,shorter,random}=wanted;
 if(!wanted.fits){
  toast(['Nothing was changed.',
   misfits.grid&&count(misfits.grid,'note does','notes do')+' not start on a step.',
   misfits.shared&&count(misfits.shared,'note shares its','notes share their')+' step with another.',
   misfits.key&&count(misfits.key,'note is','notes are')+' outside '+STEP_KEYS.map(noteName).join(' to ')+'.',
   misfits.pan&&count(misfits.pan,'note is','notes are')+' panned.'].filter(Boolean).join(' '));
  return;
 }
 const go=()=>{
  engine.change(()=>{
   p.notes[c.id]=[];for(const {index,...step} of wanted.steps)Object.assign(p.tracks[c.id][index],step,{on:true,chance:1});
   engine.invalidateScore();
  });
  roll.selection.clear();
  if(p===patternHere()){reflectSteps(c);notesChanged();}
  commitEdit('Convert notes to steps');toast(count(notes.length,'note became a step.','notes became steps.'));
 };
 const lines=[];
 if(longer||shorter)lines.push((longer&&shorter?count(longer,'note','notes')+' will sound longer, '+shorter+' shorter.':
  count(longer||shorter,'note','notes')+' will sound '+(longer?'longer.':'shorter.'))+' A step has no length of its own.');
 if(random)lines.push(reasons.find(([key])=>key==='random')[1](random).replace(/step/g,'note'));
 if(arpOf(c))lines.push('The arpeggiator plays notes only, so each step will sound once.');
 if(hidden)lines.push(count(hidden,'hidden note','hidden notes')+' after the pattern end will be removed.');
 if(lines.length)ask('Convert notes to steps',lines,go);else go();
}
