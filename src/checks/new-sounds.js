// Clankbox 1.3: two drum kits and eight sounds, measured for headphones and for a small speaker, and the ways to them.
import {Project,createProject,makeChannel,makePattern,pianoNote,toDocument} from '../core/project.js';
import {drumNames,kit,synthBank,synthKinds} from '../core/registry.js';
import {kitNames,kitSound} from '../core/kits.js';
import {engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {projectDocument} from '../ui/projects.js';
import {firstBeat,setPhone} from '../ui/phone.js';
import {closeSheet,go,openSheet} from '../ui/phone-pages.js';
import {$} from '../ui/dom.js';
import {onPhone} from './phone-pages.js';

const NEW={Bass:['Pavement Bass','Bouncy Bass','Growl Bass'],Chords:['Evening Keys','Window Stab','First Light Pad'],Lead:['Lantern Lead','Paper Whistle']};
export async function newSoundChecks({test,assert,until,loadDocument}){
 const blank=()=>loadDocument(toDocument(createProject(true),'Afterwards',[])),dB=x=>10*Math.log10(x+1e-12);
 async function hear(c,notes){
  const p=createProject(true),q=makePattern('One',[c],8);c.route=0;if(notes)q.notes[c.id]=notes.map(n=>pianoNote(...n));else q.tracks[c.id][0].on=true;
  p.channels=[c];p.patterns=[q];p.pattern=q.id;p.playlist.clips=[];p.mode='pat';p.tempo=118;await loadDocument(toDocument(p,'One sound',[]));engine.sync();engine.invalidateScore();
  const b=await renderAudio('pattern'),rate=b.sampleRate,sides=[0,1].map(i=>b.getChannelData(i)),mono=Array.from(sides[0],(v,i)=>(v+sides[1][i])/2),n=Math.round(.05*rate);
  let peak=0,mean=0,sum=0,best=0;for(const d of sides)for(const v of d)peak=Math.max(peak,Number.isFinite(v)?Math.abs(v):Infinity);
  mono.forEach((v,i)=>{mean+=v/mono.length;sum+=v*v-(i>=n?mono[i-n]**2:0);best=Math.max(best,sum/n);});
  return {peak:dB(peak*peak),mean:Math.abs(mean),wide:dB(best),small:onPhone(mono,rate)};
 }
 const drum=(type,sound)=>Object.assign(makeChannel(type),sound),voice=(name,volume)=>Object.assign(makeChannel('synth'),{synth:structuredClone(synthBank[name]),volume});
 await test('Clankbox 1.3 · every new sound is loud enough on headphones and on a small speaker, and none jumps out',async()=>{
  const wrong=[],say=(name,why,r)=>wrong.push(name+' '+why+' '+Object.entries(r).map(([k,v])=>k+' '+v.toFixed(1)).join(' '));
  // The 808 and the tom are deep by nature. They only have to be no quieter than before.
  const least={kick:-33,snare:-28,clap:-33,closed:-36,open:-33,perc:-30,rim:-30,cowbell:-30,crash:-30,ride:-33,shaker:-33};
  const tune={Bass:[[41,0,3],[36,4,3]],Chords:[60,63,67].map(k=>[k,0,7]),Lead:[[65,0,2],[68,2,2],[72,4,3]]};
  try{
   for(const type of drumNames){
    const was=await hear(drum(type,{}));
    for(const name of kitNames){const r=await hear(drum(type,kitSound(name,type)));if(r.small<(least[type]??was.small-.5))say(name+' '+type,'is quiet on a small speaker',r);if(Math.abs(r.wide-was.wide)>3.5)say(name+' '+type,'is not as loud as the usual one, '+was.wide.toFixed(1),r);if(r.peak>-1||r.mean>.002)say(name+' '+type,'is not clean',r);}
   }
   for(const [kind,names] of Object.entries(NEW))for(const name of names){
    const r=await hear(voice(name,.6),tune[kind]);if(r.small<(kind==='Bass'?-30:-24))say(name,'is quiet on a small speaker',r);if(r.wide<-23||r.wide>-13)say(name,'jumps out or is too quiet',r);
    for(const key of [24,60,96]){const r=await hear(voice(name,.8),(kind==='Chords'?[0,4,7]:[0]).map(k=>[key+k,0,6,1]));if(r.peak>-.9||r.mean>.01)say(name+' at key '+key,'is not clean',r);}
   }
   assert(!wrong.length,wrong.length+' · '+wrong.join(' | '));
  }finally{await blank();}
 });
 const song=()=>JSON.stringify({...projectDocument('Same'),savedBy:''}),rows=()=>[...$('library').querySelectorAll('.sound')],row=name=>rows().find(r=>r.firstChild.textContent.trim()===name),back=async(was,what)=>{document.querySelector('[data-history="Undo"]').click();await until(()=>song()===was,'the song as it was after one Undo of '+what);},show=view=>{const f=$('folderView');f.value=view;f.dispatchEvent(new Event('change'));};
 await test('Clankbox 1.3 · the Browser plays a kit and a sound, uses a kit for the whole song and adds a sound, each with one Undo',async()=>{
  try{
   await loadDocument(toDocument(createProject(),'Kits',[]));const before=song(),drums=JSON.stringify(Project.patterns);show('drums');
   row('Moss').firstChild.click();assert(engine.previews.length===8&&engine.previews.every(v=>v.channel.id===-1),'the kit does not play');const first=engine.previews;
   show('synths');for(const name of Object.values(synthKinds).flat()){row(name).firstChild.click();assert(engine.previews.length&&engine.previews.every(v=>v.channel.id===-1&&v.bus===engine.preview),name+' does not play');}
   assert(first.every(v=>v.cancelled||!v.sources.length),'two previews at once');assert(song()===before,'listening changed the song');
   show('drums');row('Concrete').lastChild.click();const changed=Project.channels.filter(c=>Object.hasOwn(kit,c.type));assert(changed.length&&changed.every(c=>Object.entries(kitSound('Concrete',c.type)).every(([k,v])=>c[k]===v)),'the kit is not in the song');
   assert(JSON.stringify(Project.patterns)===drums,'steps changed');await back(before,'a kit');
   show('synths');row('Growl Bass').lastChild.click();const c=Project.channels.at(-1);assert(c.type==='synth'&&c.name==='Growl Bass'&&c.preset==='Growl Bass'&&JSON.stringify(c.synth)===JSON.stringify(synthBank['Growl Bass']),'the sound is not in the song');
   await back(before,'a sound');
   // No drums in the song: the kit brings the five that a beat needs.
   const p=createProject(true),only=makeChannel('synth');p.channels=[only];for(const q of p.patterns){q.tracks={[only.id]:q.tracks[Object.keys(q.tracks)[0]]};q.notes={[only.id]:[]};}
   await loadDocument(toDocument(p,'No drums',[]));const empty=song();show('drums');row('Moss').lastChild.click();assert(Project.channels.map(c=>c.type).join()==='synth,kick,snare,clap,closed,open','it added '+Project.channels.map(c=>c.type));await back(empty,'five drums');
   const search=$('search'),find=text=>{search.value=text;search.dispatchEvent(new Event('input'));return rows().map(r=>r.firstChild.textContent.trim()).join();};
   assert(find('kit')==='Concrete,Moss','“kit” finds '+find('kit'));show('synths');assert(find('whistle')==='Paper Whistle','“whistle” finds '+find('whistle'));
  }finally{$('search').value='';show('drums');engine.stopPreviews();await blank();}
 });
 await test('Clankbox 1.3 · the phone has the kits and the new sounds, the ones for this voice first, and As it was brings the old ones back',async()=>{
  const press=text=>[...$('ideaSheet').querySelectorAll('button')].find(b=>b.textContent===text).click(),names=()=>[...$('ideaSheet').querySelectorAll('.many:not(#ideaArp) button')].map(b=>b.textContent);
  try{
   await loadDocument(toDocument(createProject(),'Kits',[]));setPhone(true);await until(()=>$('ideaMenu').getClientRects().length,'the phone pages');go('drums');const channels=()=>JSON.stringify(Project.channels),before=channels(),steps=JSON.stringify(Project.patterns);
   openSheet('kit');assert($('ideaSheet').querySelector('.on').textContent==='As it was','it says another kit is in use');press('Moss');assert(channels()!==before&&JSON.stringify(Project.patterns)===steps,'Moss changes nothing, or too much');
   press('Concrete');press('As it was');assert(channels()===before,'As it was is not as it was');press('Moss');press('Done');openSheet('kit');assert($('ideaSheet').querySelector('.on').textContent==='Moss','the kit in use is not shown');closeSheet();
   const find=type=>Project.channels.find(c=>c.type===type);openSheet('sound:'+find('kick').id);assert(names().join()==='Round,Punch,Boom,Concrete,Moss','the kick offers '+names());closeSheet();
   await loadDocument(firstBeat());
   for(const [name,kind] of [['Bass','Bass'],['Chords','Chords'],['Lead','Lead']]){
    const {id}=Project.channels.find(c=>c.name===name);openSheet('sound:'+id);
    assert(names().length===20&&names().slice(0,NEW[kind].length).join()===NEW[kind].join(),name+' offers '+names());press(NEW[kind][0]);assert(JSON.stringify(Project.channels.find(c=>c.id===id).synth)===JSON.stringify(synthBank[NEW[kind][0]]),name+' got another sound');closeSheet();
   }
  }finally{engine.halt();engine.stopPreviews();closeSheet();setPhone(false);await blank();}
 });
}
