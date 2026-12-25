// What npm run check asks one plugin, as sentences for the person who wrote it: {ok,text}. `ok` is null for what
// the Clankbox team does. The checks of the team ask more, see src/checks/every-plugin.js.
import {Project,createProject,makeChannel,makeFx,makePattern,pianoNote,toDocument} from '../src/core/project.js';
import {plugins} from '../src/core/registry.js';
import {effectLatency} from '../src/core/routing.js';
import {AudioEngine,engine} from '../src/engine/audio-engine.js';
import {InsertEffect} from '../src/engine/effects.js';
import {loadCrusher} from '../src/engine/worklets.js';
import {instrumentRegistry} from '../src/plugins.js';
import {$} from '../src/ui/dom.js';
import {showPane} from '../src/ui/dock.js';
import {basicEditor,settings} from '../src/ui/instrument.js';
import {mixView,renderInspector,selectStrip} from '../src/ui/mixer.js';
import {loadDocument,projectDocument} from '../src/ui/projects.js';

// Decibels of a full signal. The loudest of ours reach LOUD at a hard hit. LONG is in seconds.
const LOUD=6,QUIET=-50,SILENT=1e-4,LONG=12,KEY=60;
const peak=(x,a=0,b=x.length)=>{let p=0;for(let i=Math.max(0,a);i<b;i++){const v=Math.abs(x[i]);if(!(v<=p))p=v;}return p;};
const dB=x=>20*Math.log10(Math.max(1e-9,x)),shown=x=>(Math.round(dB(x)*10)/10)+' dB',seconds=x=>(Math.round(x*10)/10)+' s';

export async function checkPlugin(id){
 const def=plugins.get(id),lines=[],say=(ok,good,bad)=>{lines.push({ok:!!ok,text:ok?good:bad});return ok;};
 await (def.kind==='instrument'?instrument(def,say):effect(def,say));
 lines.push({ok:null,text:'The Clankbox team adds this: a reference of the sound, and the tables in the manual.'});
 return lines;
}
const names=list=>list.length>3?list.slice(0,3).join(', ')+' and '+(list.length-3)+' more':list.join(', ');
async function reopens(change,read){
 const p=createProject(true),c=makeChannel('kick'),pattern=makePattern('Pattern 1',[c],16);
 p.channels=[c];p.patterns=[pattern];p.pattern=pattern.id;p.playlist.clips=[];change(p,pattern);
 await loadDocument(toDocument(p,'Check',[]));const before=JSON.stringify(read(Project));
 await loadDocument(JSON.parse(JSON.stringify(projectDocument())));return JSON.stringify(read(Project))===before;
}
async function instrument(def,say){
 const rate=engine.ctx.sampleRate,put=preset=>Object.assign(makeChannel(def.id),def.valueKey?{[def.valueKey]:structuredClone(preset.values)}:structuredClone(preset.values));
 // One note alone, at its own volume. `play` does with the instrument what a key or a step does.
 const alone=async(c,length,play)=>{
  const host=new AudioEngine(),ctx=host.ctx=new OfflineAudioContext(2,Math.round(length*rate),rate),gain=ctx.createGain();
  gain.gain.value=c.volume;gain.wide=gain;host.noise=engine.noise;host.mixer={kick(){}};await loadCrusher(host);gain.connect(ctx.destination);
  host.buses.set(c.id,{gain,audible:true});play(new instrumentRegistry[def.id].class(host,c));
  const sound=await ctx.startRendering(),sides=[sound.getChannelData(0),sound.getChannelData(1)];
  return (a,b=length)=>Math.max(...sides.map(x=>{const p=peak(x,Math.round(a*rate),Math.round(b*rate));return Number.isFinite(p)?p:Infinity;}));
 };
 const start=.25,step=makeChannel(def.id),one=await alone(step,start+LONG,i=>i.trigger(KEY,1,start));
 say(one(start)>10**(QUIET/20)&&one(start)<Infinity,'It sounds. One hard hit reaches '+shown(one(start))+'.',one(start)===Infinity?'It sends out something that is not a number.':'It makes no sound that one could hear. A hard hit reaches '+shown(one(start))+'.');
 say(one(0,start-.001)===0,'It is quiet before its note.','It sounds before its note begins. Schedule everything from `time`.');
 let end=0;while(end<LONG&&one(start+end)>SILENT)end+=.1;
 say(end<LONG,'It goes silent, '+seconds(end)+' after a step.','It still sounds '+LONG+' seconds after a step. Does every source stop?');
 if(def.capabilities.sustains===true){
  // As a finger does it: no length yet, and the release comes later.
  const held=await alone(makeChannel(def.id),start+2+LONG,i=>{const v=i.trigger(KEY,.8,start,undefined,true);v?.noteOff?.(start+2);});
  say(held(start+1.5,start+1.99)>.001,'It holds a note as long as the key is down.','It fades although the key is still down. With `live` true, wait for noteOff.');
  say(held(start+2+LONG-.5)<=SILENT,'It ends after the key is let go.','It goes on after the key is let go. Does noteOff stop every source?');
 }
 const loud=[],mute=[];let most=0;
 for(const preset of def.presets){
  const heard=(await alone(put(preset),start+1.5,i=>i.trigger(KEY,1,start)))(start);most=Math.max(most,heard);
  if(dB(heard)>LOUD)loud.push(preset.name+' ('+shown(heard)+')');if(!(dB(heard)>QUIET))mute.push(preset.name);
 }
 say(!loud.length,'It is not too loud. Its loudest preset reaches '+shown(most)+'.','Far too loud: '+names(loud)+'. Stay below '+LOUD+' dB. Make the level in engine.js or `volume` in plugin.js smaller.');
 say(!mute.length,'All '+def.presets.length+' presets sound.','These presets make no sound: '+names(mute)+'.');
 say(await reopens((p,pattern)=>{const c=put(def.presets.at(-1));p.channels.push(c);pattern.tracks[c.id]=structuredClone(pattern.tracks[p.channels[0].id]);pattern.notes[c.id]=[pianoNote(KEY,0,2)];},p=>p.channels[1]),
  'It comes back the same from a saved song.','It comes back changed from a saved song.');
 settings(Project.channels[1]);const open=$('dialog').open,lists=$('dialog').querySelectorAll('select'),
  lost=instrumentRegistry[def.id].editor===basicEditor?Object.entries(def.params).filter(([key,p])=>p.options&&![...lists].some(s=>s.length===p.options.length&&s.value===Project.channels[1][key])):[];
 say(open&&!lost.length,'Its window opens.',open?'Its window does not show '+names(lost.map(([,p])=>p.label))+'.':'Its window does not open.');$('dialog').close();
}
async function effect(def,say){
 const rate=engine.ctx.sampleRate,slot=preset=>Object.assign(makeFx(def.id),{values:structuredClone(preset.values)});
 const through=async(fx,length,input)=>{
  const host={ctx:new OfflineAudioContext(2,Math.round(length*rate),rate)};await loadCrusher(host);
  const {ctx}=host,insert=new InsertEffect({ctx,engine:host},fx),buffer=ctx.createBuffer(2,ctx.length,rate),node=ctx.createBufferSource();
  for(let side=0;side<2;side++){const x=buffer.getChannelData(side);for(let i=0;i<x.length;i++)x[i]=input(i,side);}
  node.buffer=buffer;node.connect(insert.input);node.start();insert.output.connect(ctx.destination);
  const sound=await ctx.startRendering();insert.dispose();return [sound.getChannelData(0),sound.getChannelData(1)];
 };
 const most=(sides,a=0,b)=>Math.max(...sides.map(x=>{const p=peak(x,Math.round(a*rate),b===undefined?undefined:Math.round(b*rate));return Number.isFinite(p)?p:Infinity;}));
 // Half a second of a chord at half strength, then nothing.
 const chord=i=>i<rate/2?.17*(Math.sin(i*.031)+Math.sin(i*.039)+Math.sin(i*.2)):0,into=.5;
 const first=await through(slot(def.presets[0]),1.5,chord);
 say(most(first)>10**(QUIET/20)&&most(first)<Infinity,'Sound comes through. It reaches '+shown(most(first))+'.',most(first)===Infinity?'It sends out something that is not a number.':'No sound comes through.');
 const humming=[],loud=[],growing=[];let top=0;
 for(const preset of def.presets){
  if(most(await through(slot(preset),.5,()=>0))>0)humming.push(preset.name);
  const x=await through(slot(preset),LONG,chord),heard=most(x);top=Math.max(top,heard);
  if(dB(heard/into)>12)loud.push(preset.name+' ('+shown(heard/into)+')');
  if(most(x,LONG-1)>Math.max(SILENT,.5*most(x,1,2)))growing.push(preset.name);
 }
 say(!humming.length,'It is silent when nothing comes in.','It makes a noise although nothing comes in: '+names(humming)+'.');
 say(!growing.length,'It fades after the sound has ended.','It does not fade after the sound has ended: '+names(growing)+'. Feedback has to stay below 1.');
 say(!loud.length,'It is not too loud. Its loudest preset reaches '+shown(top)+'.','Far too loud: '+names(loud)+' above what comes in. Stay below 12 dB.');
 const fx=slot(def.presets[0]);if(def.alignedDry)fx.mix=0;
 const pulse=await through(fx,.2,i=>i===1000?.5:0),highest=peak(pulse[0]),found=pulse[0].findIndex(x=>Math.abs(x)>highest*1e-3)-1000,told=effectLatency(fx,rate);
 say(found===told,told?'Its delay of '+told+' samples is reported.':'It adds no delay.','It delays the sound by '+found+' samples and reports '+told+'. See `latency` in docs/ADDING-A-PLUGIN.md.');
 say(await reopens(p=>{p.mixer[0].slots[0]=slot(def.presets.at(-1));},p=>p.mixer[0].slots[0]),'It comes back the same from a saved song.','It comes back changed from a saved song.');
 showPane('mixer');selectStrip(1);mixView.slot=0;renderInspector();say(document.querySelector('.fxPanel strong')?.textContent===def.label,'Its panel opens.','Its panel does not open.');
}
