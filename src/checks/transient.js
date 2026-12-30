import {Project,createProject,makeChannel,makeFx,makePattern,newStep,patternClip,toDocument} from '../core/project.js';
import {effectTarget} from '../core/automation.js';
import {plugins} from '../core/registry.js';
import {validateDocument} from '../core/validation.js';
import {engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {projectDocument} from '../ui/projects.js';
import {fullRun} from './groups.js';
import {armCapture,liveDifference} from './live-capture.js';

const def=()=>plugins.get('transient');
function song(values,{bars=2}={}){
 const p=createProject(true),kick={...makeChannel('kick'),route:1},clap={...makeChannel('clap'),route:1},q=makePattern('Beat',[kick,clap],16);p.channels=[kick,clap];p.patterns=[q];p.pattern=q.id;p.tempo=122;p.master.volume=1;p.master.slots.fill(null);for(const s of p.mixer)s.slots.fill(null);
 for(let i=0;i<16;i+=4)q.tracks[kick.id][i]={...newStep(),on:true};for(const i of [4,12,15])q.tracks[clap.id][i]={...newStep(),on:true};p.playlist.clips=Array.from({length:bars},(_,i)=>patternClip(q,0,i*16));p.mode='song';
 if(values){const fx=makeFx('transient');Object.assign(fx.values,values);p.mixer[0].slots[0]=fx;}return p;
}
const heard=async(loadDocument,p)=>{await loadDocument(toDocument(p,'Hits',[]));const a=await renderAudio('song');return {d:a.getChannelData(0).slice(),rate:a.sampleRate};},power=x=>Math.sqrt(x.reduce((s,v)=>s+v*v,0)/x.length);
export async function transientChecks({test,assert,log,nap,loadDocument}){
 await test('Clankbox 1.8 · live · the Transient shaper is the same live and in the export, over the loop, with a moving Attack',async()=>{
  const p=song({attack:.5,body:-.4});p.loop=true;const lane=(id,start)=>({id,type:'automation',track:1,start,length:32,target:effectTarget(p.mixer[0].slots[0],'attack'),offset:0,name:'x',points:[{step:0,value:.1,curve:'linear'},{step:20,value:.9,curve:'linear'},{step:32,value:.1,curve:'linear'}]});
  p.playlist.clips.push(lane(9001,0));const twice=structuredClone(p);for(const c of p.playlist.clips)twice.playlist.clips.push({...structuredClone(c),id:c.id+500,start:c.start+32});const {d:both,rate}=await heard(loadDocument,twice);
  await loadDocument(toDocument(p,'Hits',[]));const frames=Math.round(rate*(fullRun()?6:4.2)),wanted=new Float32Array(frames);
  const most=await liveDifference(async()=>{
   engine.halt();await nap(400);const tap=await armCapture(engine.ctx,engine.analyser,frames);
   try{const data=tap.record();data.catch(()=>{});await engine.play();const at=Math.round((tap.start-engine.anchor)*rate);if(at<0){engine.halt();throw Error('the song began after the recording, '+at);}const got=await data;for(let i=0;i<frames;i++)wanted[i]=both[at+i];return got;}finally{tap.close();engine.halt();}
  },wanted,frames,log);
  log('Clankbox 1.8 Transient shaper live versus export',most);assert(power(wanted)>.01,'the song is silent');assert(most<1e-4,'live '+most);
 });
 await test('Clankbox 1.8 · every preset of the Transient shaper changes a beat and stays at a sane level, and the start leaves it as it is',async()=>{
  // Without the kick: Chrome and Edge now and then leave out its last 30 samples (-78 dB), so two exports of one beat are not always the same.
  const claps=values=>{const p=song(values);p.channels.shift();const q=p.patterns[0];for(const all of [q.tracks,q.notes])for(const id of Object.keys(all))if(+id!==p.channels[0].id)delete all[id];return p;};
  const {d:alone}=await heard(loadDocument,claps(null)),{d:start}=await heard(loadDocument,claps({}));assert(power(alone)>.003&&alone.length===start.length,'the claps are silent, '+power(alone));let off=0;for(let i=0;i<alone.length;i++)off=Math.max(off,Math.abs(alone[i]-start[i]));assert(off<1e-6,'untouched it changes '+off);
  const {d:plain}=await heard(loadDocument,song(null));assert(power(plain)>.01,'the song is silent');const said=[];
  for(const {name,values} of def().presets.filter(p=>p.name!=='Default')){const {d}=await heard(loadDocument,song(values));let e=0,peak=0;for(let i=0;i<plain.length;i++){e+=((d[i]??0)-plain[i])**2;peak=Math.max(peak,Math.abs(d[i]??0));}const part=Math.sqrt(e/plain.length)/power(plain),loud=20*Math.log10(power(d)/power(plain));said.push(name+' '+loud.toFixed(1)+' dB, peak '+peak.toFixed(2));assert(part>.1&&Math.abs(loud)<8&&peak<1.2,name+': '+part+', '+loud+' dB, peak '+peak);}
  log('Clankbox 1.8 presets of the Transient shaper',said.join(' · '));
  const doc=projectDocument();validateDocument(JSON.parse(JSON.stringify(doc)));for(const change of [v=>v.attack=1.2,v=>v.length=5,v=>delete v.body]){const bad=JSON.parse(JSON.stringify(doc));change(bad.project.mixer[0].slots[0].values);let no=null;try{validateDocument(bad);}catch(e){no=e;}assert(no,'a wrong value got in: '+change);}
 });
}
