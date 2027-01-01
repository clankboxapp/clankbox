// One check for every plugin, folder or not, found through the registry. A new
// folder is covered without a line here.
import {Project,createProject,makeChannel,makeFx,makePattern,newId,newStep,pianoNote,selectedPattern,toDocument} from '../core/project.js';
import {defaultsFor,pluginRef,plugins} from '../core/registry.js';
import {validatePreset} from '../core/params.js';
import {effectLatency} from '../core/routing.js';
import {FIRST_INSERT,SLOTS} from '../core/limits.js';
import {starter} from '../core/starter.js';
import {AudioEngine,engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {library} from '../storage/library.js';
import {installSample} from '../ui/browser.js';
import {$} from '../ui/dom.js';
import {commitEdit} from '../ui/history.js';
import {settings} from '../ui/instrument.js';
import {effectMenu,mixView,renderInspector,selectStrip} from '../ui/mixer.js';
import {projectDocument,projectKey,saveProject} from '../ui/projects.js';
import {showPane} from '../ui/dock.js';
import {closePads} from '../ui/pads.js';
import {effectTypes,instrumentRegistry} from '../plugins.js';
import {loadCrusher} from '../engine/worklets.js';
import {traced} from './trace.js';
import {peakOf,renderInsert,sine} from './dynamics.js';

const close=()=>{closePads();if($('dialog').open)$('dialog').close();};
const copy=structuredClone;
// The delay of an effect in frames as a pulse shows it, and as it reports it.
export async function delayOf(fx,rate){
 const at=1000,pulse=await renderInsert(fx,8192,i=>i===at?.5:0,{rate}),top=peakOf(pulse);
 return [pulse.findIndex(x=>Math.abs(x)>top*1e-3)-at,effectLatency(fx,rate)];
}
export async function pluginChecks({test,assert,nap,log,loadDocument}){
 await test('Phase 26.1 · T11 every plugin that holds a note sounds until its key is released',async()=>{
  const rate=engine.ctx.sampleRate,wrong=[];
  await Promise.all([...plugins.values()].filter(d=>d.kind==='instrument'&&d.capabilities.sustains===true&&!d.opensFile).map(async def=>{
   const c=makeChannel(def.id),host=new AudioEngine(),ctx=host.ctx=new OfflineAudioContext(2,3*rate,rate),gain=ctx.createGain();
   host.noise=engine.noise;host.mixer={kick(){}};await loadCrusher(host);gain.connect(ctx.destination);
   host.buses.set(c.id,{gain,audible:true});
   // One that plays a sound has it loaded, as Add Channel does it. Otherwise this hangs on what ran before.
   for(const key of def.capabilities.refs)await library.load(c[key]);
   // As a key does it: no length, and the release comes later.
   const voice=new instrumentRegistry[c.type].class(host,c).trigger(60,.8,.01,undefined,true);voice.noteOff(.6);
   const x=(await ctx.startRendering()).getChannelData(0),part=(a,b)=>peakOf(x,Math.round(a*rate),Math.round(b*rate));
   if(!(part(.5,.59)>.003))wrong.push(def.id+' fades while the key is down');
   if(part(2.8,3)>1e-4)wrong.push(def.id+' does not end after the release');
  }));
  assert(!wrong.length,wrong.join(', '));
 });
 await test('Phase 24 · every plugin opens, sounds, rests, reopens exactly and reports its delay',async()=>{
  const rate=engine.ctx.sampleRate,all=[...plugins.values()],problems=[];
  const instruments=all.filter(d=>d.kind==='instrument'),effects=all.filter(d=>d.kind==='effect');
  // Every plugin is asked everything, so one run names all that is wrong.
  const want=(ok,def,text)=>{if(!ok)problems.push(def.id+': '+text);};
  const attempt=async(def,part,fn)=>{try{await fn();}catch(e){problems.push(def.id+': '+part+' · '+e.message);}};
  await loadDocument(toDocument(createProject(true),'Every plugin',[]));close();
  await installSample(starter.get('factory:1:veil'));close();
  const sampled=copy(Project.channels.at(-1)),tone=makeChannel('heldSine');
  const channel=(def,values)=>{
   const c=def.id===sampled.type?{...copy(sampled),id:newId()}:makeChannel(def.id);
   if(values){if(def.valueKey)c[def.valueKey]=copy(values);else Object.assign(c,copy(values));}
   if(def.capabilities.targets)c.targets=[tone.id];
   return c;
  };
  // A plugin from a file is silent until the file is there. test/open-plugins-checks.mjs plays real ones.
  const speaks=def=>!def.opensFile;
  const slot=(def,preset)=>{const fx=makeFx(def.id);fx.values=copy(preset.values);return fx;};
  // Presets, picker and search.
  for(const [defs,open] of [[instruments,()=>$('add').click()],[effects,()=>effectMenu(null,FIRST_INSERT,0)]]){
   open();
   const search=$('content').querySelector('input[type=search]'),look=text=>{search.value=text;search.oninput();};
   for(const def of defs)await attempt(def,'picker',()=>{
    for(const text of [def.label.toLowerCase(),...def.words]){
     look(text);const item=$('content').querySelector('[data-plugin="'+def.id+'"]');
     want(item,def,'not found by searching for '+text);
     if(item)want(item.dataset.group===def.group&&item.querySelector('small').textContent===def.description&&def.description!==def.label,def,'has no description or the wrong group');
    }
    const first=def.presets.find(p=>p.name===(def.defaults?.preset??'Default'));
    want(first&&JSON.stringify(first.values)===JSON.stringify(defaultsFor(def)),def,'has no Default preset with its default values');
    for(const preset of def.presets)validatePreset(preset);
   });
   close();
  }
  // The whole rack in an export, once without notes and once with one each.
  // Then each instrument alone: sound at its note and nothing before it.
  const song=channels=>{
   const p=createProject(true),pattern=makePattern('Every plugin',channels,16);
   p.channels=channels;p.patterns=[pattern];p.pattern=pattern.id;p.playlist.clips=[];p.master.slots.fill(null);p.samples=copy(Project.samples);
   return p;
  };
  const samples=copy(Project.samples),play=async p=>{p.samples=samples;await loadDocument(toDocument(p,'Every plugin'));return (await renderAudio('pattern')).getChannelData(0);};
  const onset=Math.round(.25*rate);
  const alone=async channel=>{
   const host=new AudioEngine(),ctx=host.ctx=new OfflineAudioContext(2,rate,rate);
   host.noise=engine.noise;host.mixer={kick(){}};await loadCrusher(host);
   for(const c of Project.channels){
    const gain=ctx.createGain();gain.connect(ctx.destination);
    host.buses.set(c.id,{gain:Object.assign(gain,{wide:gain}),audible:true});host.instruments.set(c.id,new instrumentRegistry[c.type].class(host,c));
   }
   host.scheduling=true;
   host.dispatch({channel,note:{id:78,key:60,velocity:.8,length:4,pan:0,start:0},pattern:{id:24,length:16}},0,onset/rate);
   return (await ctx.startRendering()).getChannelData(0);
  };
  {
   // Loading the rack also decodes the sounds the lone instruments need.
   const quiet=await play(song(instruments.flatMap(def=>def.capabilities.targets?[channel(def),tone]:[channel(def)])));
   if(peakOf(quiet)!==0)problems.push('the rack hums without notes '+peakOf(quiet));
   for(const c of Project.channels)selectedPattern().notes[c.id]=[pianoNote(60,4,4,.8)];
   engine.invalidateScore();engine.sync();
   const {result,rows}=await traced(()=>renderAudio('pattern')),heard=new Set(rows.map(r=>r[2])),full=result.getChannelData(0);
   for(const c of Project.channels)want(heard.has(c.id),plugins.get(c.pluginId),'does not play in an export');
   const from=Math.round(.5*rate);if(peakOf(full,0,from-8)!==0||!(peakOf(full,from)>.05))problems.push('the rack export sounds early or not at all');
  }
  await Promise.all(instruments.map(def=>attempt(def,'sound',async()=>{
   // Firefox's resampler rings up to 4 frames ahead of a sound played at
   // another rate, so the last 8 frames do not count.
   const c=Project.channels.find(c=>c.pluginId===def.id),data=await alone(c),before=peakOf(data,0,onset-8),after=peakOf(data,onset);
   want(before===0,def,'sounds before its note, '+before);want(speaks(def)?after>.003&&after<4:after===0,def,'peak '+after);
  })));
  // Effects: silence stays silence, sound comes through, and the delay is the
  // one the mixer is told about. An aligned dry path carries it exactly.
  const frames=8192,delays=[];
  await Promise.all(effects.map(def=>attempt(def,'sound',async()=>{
   for(const preset of [def.presets[0],def.presets.at(-1)]){
    const quiet=await renderInsert(slot(def,preset),frames,()=>0);want(quiet.every(x=>x===0),def,preset.name+' makes noise from silence');
    const loud=await renderInsert(slot(def,preset),frames,sine(441,.5,rate));want(peakOf(loud)>.003&&peakOf(loud)<8,def,preset.name+' peak '+peakOf(loud));
    const fx=slot(def,preset);if(def.alignedDry)fx.mix=0;
    for(const rate of [44100,48000]){
     const [found,told]=await delayOf(fx,rate);
     want(found===told,def,preset.name+' at '+rate+' Hz is delayed by '+found+' frames and reports '+told);if(told)delays.push(def.id+' '+told);
    }
   }
  })));
  // All of them in one song, with the last factory preset of each.
  await loadDocument(toDocument(createProject(true),'Every plugin',[]));Project.samples=samples;
  engine.change(()=>{
   Project.channels=instruments.map(def=>channel(def,def.presets.at(-1).values));
   const target=Project.channels.find(c=>c.type==='heldSine').id;
   for(const c of Project.channels)if(c.targets?.length)c.targets=[target];
   for(const p of Project.patterns){p.tracks={};p.notes={};for(const c of Project.channels){p.tracks[c.id]=Array.from({length:p.length},newStep);p.notes[c.id]=[];}}
   // Insert 1 stays empty: a sidechain preset listens to it.
   effects.forEach((def,i)=>{Project.mixer[FIRST_INSERT+Math.floor(i/SLOTS)].slots[i%SLOTS]=slot(def,def.presets.at(-1));});
   engine.invalidateScore();engine.sync();
  });
  commitEdit('Add every plugin');
  for(const def of instruments)await attempt(def,'window',()=>{
   settings(Project.channels.find(c=>c.type===def.id));
   want($('dialog').open||document.querySelector('#padPanel'),def,'opens no window');close();
  });
  showPane('mixer');
  for(const [i,def] of effects.entries())await attempt(def,'panel',()=>{
   selectStrip(FIRST_INSERT+1+Math.floor(i/SLOTS));mixView.slot=i%SLOTS;renderInspector();
   const panel=document.querySelector('.fxPanel');
   want(panel.querySelector('strong').textContent===def.label,def,'opens no panel');
   want(panel.querySelectorAll('.control,.fxParams select').length>=Object.keys(def.params).length||effectTypes[def.id].panel,def,'shows fewer controls than it has');
  });
  const before=JSON.stringify(projectDocument().project),key=await saveProject('Every plugin',true);
  try{
   const record=(await library.read('projects')).find(r=>r.key===key);
   await loadDocument(JSON.parse(JSON.stringify(record.doc)));
   const after=projectDocument().project,old=JSON.parse(before);
   for(const def of instruments)want(JSON.stringify(after.channels.find(c=>c.type===def.id))===JSON.stringify(old.channels.find(c=>c.type===def.id)),def,'comes back changed');
   effects.forEach((def,i)=>{const read=p=>JSON.stringify(p.mixer[FIRST_INSERT+Math.floor(i/SLOTS)].slots[i%SLOTS]);want(read(after)===read(old)&&read(after)!=='null',def,'comes back changed');});
  }finally{await library.write(['projects'],s=>s('projects').delete(key));}
  log('Phase 24 plugins checked, reported delays in frames',all.length,...new Set(delays));
  assert(!problems.length,problems.join(' | '));
 });
}
