// Clankbox 1.3: every channel as a file of its own. All files together are the song, and each has its start and length.
import * as limits from '../core/limits.js';
import {Project,createProject,makeChannel,makeFx,makePattern,patternClip,pianoNote,stateMark,toDocument} from '../core/project.js';
import {crc32} from '../core/zip.js';
import {renderAudio} from '../engine/export.js';
import {engine} from '../engine/audio-engine.js';
import {stemList} from '../engine/stems.js';
import {$} from '../ui/dom.js';
import {exportPanel} from '../ui/export.js';
import {setDownload} from '../ui/browser.js';
import {markClean,rendering} from '../ui/projects.js';

// Everything by which one channel changes another: a hat that ends the other, a kick that ducks, a Compressor that
// listens, a layer, two channels on one track, a send with an echo, fades that fall into a pause, an audio clip.
export function knottedSong(){
 const p=createProject(true),make=(type,set={})=>Object.assign(makeChannel(type),set);
 const kick=make('kick',{route:1}),open=make('open',{route:2}),closed=make('closed',{route:2}),bass=make('synth',{name:'Low / one',route:3}),pad=make('synth',{name:'Pad',route:4}),clap=make('clap',{route:5}),off=make('snare',{mute:true}),idle=make('tom'),layer=make('layer',{name:'Both',targets:[clap.id,pad.id]});
 p.channels=[kick,open,closed,bass,pad,clap,off,idle,layer];p.tempo=140;p.swing=.3;p.mode='song';
 const listen=makeFx('compressor2'),duck=makeFx('duck'),echo=makeFx('delay');Object.assign(listen.values,{threshold:-34,ratio:10,attack:2,release:180,sidechain:'Insert 1'});
 p.mixer[3].slots[0]=listen;p.mixer[2].slots[0]=duck;p.mixer[limits.FIRST_RETURN-1].slots[0]=echo;p.mixer[4].sends[0]=.6;p.mixer[1].volume=.8;p.master.volume=.7;p.master.slots=p.master.slots.map(()=>null);
 const q=makePattern('A',p.channels,16),on=(c,...at)=>{for(const i of at)q.tracks[c.id][i].on=true;};
 on(kick,0,4,8,12);on(open,2,10);on(closed,3,6,11);on(off,4);on(layer,7);on(clap,12);on(idle,5);q.tracks[idle.id][5].chance=0;q.notes[bass.id]=[pianoNote(36,1,3),pianoNote(39,6,8)];q.notes[pad.id]=[pianoNote(60,0,15),pianoNote(64,0,15)];q.tracks[clap.id][13]={...q.tracks[clap.id][13],on:true,chance:.5};
 p.patterns=[q];p.pattern=q.id;const line=(id,track,target,points)=>({id,track,type:'automation',start:0,offset:0,length:32,name:'x',target,points:points.map(([step,value])=>({step,value,curve:'linear'}))});
 p.playlist.clips=[patternClip(q,0,0),patternClip(q,0,16),{id:9001,type:'audio',track:3,start:5,offset:0,length:.5,sampleId:'factory:1:thump',name:'x',syncTempo:false,sourceBpm:140},
  line(9002,1,{kind:'channel',id:clap.id,pluginId:clap.pluginId,key:'volume'},[[0,.9],[2,.9],[5,.2],[32,.4]]),line(9003,2,{kind:'strip',id:5,key:'pan'},[[0,.5],[1,.1],[4,.9],[32,.6]])];
 p.playlist.tracks[3].name='Thump';return p;
}
export const togetherWith=async scope=>{
 const mix=await renderAudio(scope,1),list=stemList(scope),sum=[0,1].map(()=>new Float64Array(mix.length)),peaks=[];
 for(const only of list){
  const one=await renderAudio(scope,1,()=>{},{signal:new AbortController().signal,bits:24,parts:[],only});if(one.length!==mix.length)throw Error(only.name+' has another length');
  let peak=0;for(const c of [0,1]){const d=one.getChannelData(c);for(let i=0;i<d.length;i++){sum[c][i]+=d[i];peak=Math.max(peak,Math.abs(d[i]));}}peaks.push(peak);
 }
 let far=0,at=0,loud=0;for(const c of [0,1]){const d=mix.getChannelData(c);for(let i=0;i<d.length;i++){loud=Math.max(loud,Math.abs(d[i]));const x=Math.abs(d[i]-sum[c][i]);if(x>far){far=x;at=i/mix.sampleRate;}}}
 return {names:list.map(s=>s.name),peaks,far,at,loud};
};
// Two sawtooths in Firefox share one table, which the first of them sets up. So they sound together a little
// different than alone, by 3 in 10,000 for two bare oscillators. In Chrome and Edge
// the last 14 samples of a kick, at -87 dB, are there or not when the computer is busy. The mix has both as well.
const EXACT=typeof OfflineAudioContext.prototype.suspend==='function'?3e-4:4e-3;
export async function stemChecks({test,assert,until,log,loadDocument}){
 const close=()=>{if($('dialog').open)$('dialog').close();},load=async doc=>{close();await loadDocument(doc);close();markClean();engine.sync();engine.invalidateScore();},back=()=>load(toDocument(createProject(true),'Afterwards',[]));
 await test('Clankbox 1.3 · Stems of a song whose channels change each other are together what the mix is',async()=>{
  try{
   await load(toDocument(knottedSong(),'Knots',[]));const all=await togetherWith('song');log('Clankbox 1.3 stems',JSON.stringify(all));
   assert(all.names.join()==='Kick,Open Hat,Closed Hat,Low / one,Pad,Clap,Both,Thump','the files are '+all.names.join());assert(all.peaks.every(p=>p>.005),'one is silent: '+all.peaks.map(p=>p.toFixed(4)).join());
   assert(all.far<EXACT*all.loud,'together they differ by '+all.far+' of '+all.loud+' at '+all.at.toFixed(3)+' s');
   Project.playlist.region=[9,27];const part=await togetherWith('region');assert(part.far<EXACT*part.loud,'in a region they differ by '+part.far+' of '+part.loud+' at '+part.at.toFixed(3)+' s');
  }finally{await back();}
 });
 await test('Clankbox 1.3 · Export stems saves one zip with a WAV for each channel, all of one length, and changes nothing',async()=>{
  const saved=[];
  try{
   await load(toDocument(knottedSong(),'Knots',[]));const mark=stateMark(Project);setDownload((blob,name)=>saved.push({blob,name}));exportPanel();
   const press=text=>[...$('dialogFoot').querySelectorAll('button')].find(b=>b.textContent.includes(text)).click(),told=()=>[...$('dialog').querySelectorAll('.infoLine')].map(p=>p.textContent).join(' ');
   assert(/Stems are 8 WAV files in a zip/.test(told()),told());press('Export stems');await until(()=>saved.length&&!rendering,'the zip',60000);
   assert(saved[0].name==='Knots - song stems.zip'&&/8 files in a zip/.test(told()),saved[0].name+' '+told());
   const bytes=new Uint8Array(await saved[0].blob.arrayBuffer()),v=new DataView(bytes.buffer),names=[],lengths=new Set(),alone=(await renderAudio('song',1,()=>{},{signal:new AbortController().signal,bits:24,parts:[],only:stemList('song')[4]})).getChannelData(1);let at=0,far=0;
   while(v.getUint32(at,true)===0x04034b50){
    const size=v.getUint32(at+22,true),from=at+30+v.getUint16(at+26,true),wav=bytes.subarray(from,from+size),h=new DataView(bytes.buffer,from);
    names.push(new TextDecoder().decode(bytes.subarray(at+30,from)));lengths.add(size);assert(crc32(wav)===v.getUint32(at+14,true),names.at(-1)+' has a wrong sum');
    assert(h.getUint32(0)===0x52494646&&h.getUint32(4,true)===size-8&&h.getUint32(40,true)===size-44&&h.getUint32(24,true)===engine.ctx.sampleRate&&h.getUint16(34,true)===24,names.at(-1)+' has a wrong head');assert(wav.subarray(44).some(Boolean),names.at(-1)+' is silent');
    if(names.length===5)for(let i=0;i<alone.length&&44+i*6+6<=size;i++){const k=44+i*6+3,x=(wav[k]|wav[k+1]<<8|wav[k+2]<<24>>8)/8388608;far=Math.max(far,Math.abs(x-alone[i]));}at=from+size;
   }
   assert(far<1e-6,'the file of the pad is not what the pad plays: '+far);assert(names.join()==='01 Kick.wav,02 Open Hat.wav,03 Closed Hat.wav,04 Low _ one.wav,05 Pad.wav,06 Clap.wav,07 Both.wav,08 Thump.wav','the files are '+names.join());
   assert(lengths.size===1&&[...lengths][0]>44+32*engine.stepSeconds*engine.ctx.sampleRate*6,'the lengths are '+[...lengths].join());assert(v.getUint16(bytes.length-14,true)===8,'the list at the end');
   // Cancelled in the middle, nothing is saved.
   press('Export stems');await until(()=>/[1-7] of 8 files ready/.test(told()),'the second file',30000);$('cancelExport').click();await until(()=>!rendering,'the end',10000);assert(saved.length===1&&/cancelled/.test(told()),told());
   assert(stateMark(Project)===mark,'the song changed');
  }finally{setDownload((blob,name)=>{throw Error('A download after the check: '+name);});await back();}
 });
}
