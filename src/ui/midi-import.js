// The window for a MIDI file: what is in it, which tracks to take, and what becomes different.
// midi-file.js reads it, midi-song.js makes the song. Nothing changes before one of the two buttons.
import * as limits from '../core/limits.js';
import {Project,toDocument} from '../core/project.js';
import {midiText,readMidi} from '../core/midi-file.js';
import {addMidi,fitMidi,midiParts,midiPlace,midiProject,planMidi} from '../core/midi-song.js';
import {act} from '../core/journal.js';
import {engine} from '../engine/audio-engine.js';
import {$,btn,el,toast} from './dom.js';
import {commitEdit} from './history.js';
import {modal} from './controls.js';
import {renderRack} from './rack.js';
import {layoutPlaylist} from './playlist.js';
import {paintTransport} from './transport.js';
import {setSelected} from './dock.js';
import {safe} from './browser.js';
import {markUnsaved,openRequested,requireProjectIdle,sessionName} from './projects.js';

const count=(n,one)=>n.toLocaleString('en')+' '+one+(n===1?'':'s');
const minutes=seconds=>{const all=Math.round(seconds);return Math.floor(all/60)+':'+String(all%60).padStart(2,'0');};
const songName=file=>midiText(new TextEncoder().encode(file.name.replace(/\.[^.]*$/,'')),limits.PROJECT_NAME)||'Untitled';

export async function openMidi(file){
 if(file.size>limits.MIDI_FILE)throw new Error('This MIDI file is larger than '+limits.MIDI_FILE/limits.MiB+' MB. That is far more than a song needs, so nothing was opened.');
 return readMidi(new Uint8Array(await file.arrayBuffer()));
}
export function showMidi(midi,file){
 if(!midi.parts.length)throw new Error('There are no notes in this MIDI file, so nothing was opened.');
 const name=songName(file),rows=midiParts(midi),chosen=new Set(rows.map(r=>r.index));
 const box=modal('Open a MIDI file');$('dialog').classList.add('files');
 $('dialog').addEventListener('close',()=>$('dialog').classList.remove('files'),{once:true});
 const facts=el('p','infoLine'),tracks=el('div','midiTracks'),notes=el('div','midiNotes');
 tracks.setAttribute('role','group');tracks.setAttribute('aria-label','Tracks to take over');notes.setAttribute('role','status');
 box.append(el('p','midiName',name),facts,tracks,notes);
 for(const row of rows){
  const line=el('label','midiTrack'),tick=el('input');tick.type='checkbox';tick.checked=true;
  tick.onchange=()=>{if(tick.checked)chosen.add(row.index);else chosen.delete(row.index);update();};
  line.append(tick,el('span','',row.name),el('small','',row.plays+' · '+count(row.notes,'note')));tracks.append(line);
 }
 const choice=(title,run)=>{
  const button=btn('',title,safe(run),'projectChoice'),about=el('small');button.append(el('strong','',title),about);box.append(button);return {button,about};
 };
 let plan;
 const fresh=choice('Open as a new song',()=>openRequested(toDocument(midiProject(plan),name,[]),null,null,[],()=>{markUnsaved(true);act('Song made from a MIDI file');}));
 const more=choice('Add to this song',()=>{
  requireProjectIdle();let made;
  engine.change(()=>{engine.invalidateScore();made=addMidi(plan,Project);engine.sync();},Project.mode==='song');
  $('dialog').close();setSelected(made.channels[0].id);renderRack();paintTransport();commitEdit('Add '+name);layoutPlaylist();
  toast('Added '+count(made.channels.length,'channel')+' and '+count(made.patterns.length,'pattern')+'. In the Timeline they start '+place(made.origin)+', on '+Project.playlist.tracks[made.row].name+'.');
 });
 const place=origin=>origin?'behind your song, at bar '+(origin/(Project.numerator*limits.WHOLE_STEPS/Project.denominator)+1):'at bar 1';
 function update(){
  plan=planMidi(midi,chosen);
  facts.textContent=plan.tempo+' BPM · '+plan.numerator+'/'+plan.denominator+' · '+count(plan.end/plan.bar,'bar')+' · '+minutes(plan.seconds)+' · '+count(plan.notes,'note');
  const alone=fitMidi(plan),joined=fitMidi(plan,Project),none=!chosen.size;
  notes.replaceChildren(...(none?['Tick at least one track.']:plan.said).map(text=>el('p','infoLine',text)));
  const patterns=fit=>count(new Set(plan.clips.slice(0,fit.clips).map(c=>c.pattern)).size,'pattern');
  fresh.button.disabled=none||!alone.clips;more.button.disabled=none||!joined.clips;
  fresh.about.textContent=none?'':(alone.clips?count(plan.channels.length,'channel')+' and '+patterns(alone)+'. ':'')+alone.said;
  const differs=[...(plan.tempo===Project.tempo?[]:[Project.tempo+' BPM']),...(plan.bar===Project.numerator*limits.WHOLE_STEPS/Project.denominator?[]:[Project.numerator+'/'+Project.denominator])];
  more.about.textContent=none?'':(joined.clips?count(plan.channels.length,'new channel')+' and '+patterns(joined)+' in “'+sessionName+'”, '+place(midiPlace(plan,Project).origin)+'.'+(differs.length?' It stays at '+differs.join(' and ')+'.':'')+' ':'')+joined.said;
 }
 update();fresh.button.focus();
}
