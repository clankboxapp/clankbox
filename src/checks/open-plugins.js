import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,makeFx,makePattern,patternClip,pianoNote,toDocument} from '../core/project.js';
import {effectTarget,targetInfo} from '../core/automation.js';
import {validateDocument} from '../core/validation.js';
import {engine} from '../engine/audio-engine.js';
import {playbackStatus} from '../engine/status.js';
import {renderAudio} from '../engine/export.js';
import {settings} from '../ui/instrument.js';
import {travelHistory} from '../ui/history.js';
import {mixView,renderMixer} from '../ui/mixer.js';
import {showPane} from '../ui/dock.js';
import {renewOpen} from '../engine/open-node.js';
import {fromState,toState} from '../core/open-plugin.js';
import {licenceTexts,onTrial,pluginFiles,readPlugin,removePlugin,settingsFor,soundsFor,takeFile} from '../storage/open-plugins.js';
import {backupLibrary} from '../ui/storage.js';
import {armCapture,liveDifference} from './live-capture.js';

// The plugins of other people are no part of Clankbox. Whoever starts these checks brings the two files along.
const files=globalThis.openPluginFiles,fileOf=k=>new File([Uint8Array.from(atob(files[k][1]),c=>c.charCodeAt(0))],files[k][0]);
function song(channel,fx,bars=1){
 const p=createProject(true),c={...channel,route:1},q=makePattern('Row',[c],16);p.channels=[c];p.patterns=[q];p.pattern=q.id;p.tempo=120;p.master.volume=1;p.master.slots.fill(null);for(const s of p.mixer)s.slots.fill(null);
 q.notes[c.id]=[[36,0],[36,3],[48,6],[39,8],[43,11.5],[36,14]].map(([key,at])=>pianoNote(key,at,1.7,.8));p.playlist.clips=Array.from({length:bars},(_,i)=>patternClip(q,0,i*16));p.mixer[0].slots[0]=fx;return p;
}
// A plugin file as a person could have it, with sounds in folders. One of them has a name that needs a block of its own.
const tar=entries=>{const parts=[],text=new TextEncoder();for(const [name,data,kind='0'] of entries){const h=new Uint8Array(512),put=(s,at)=>h.set(text.encode(s),at);put(name.slice(0,99),0);put(data.length.toString(8).padStart(11,'0'),124);put(kind,156);put('ustar',257);parts.push(h,data,new Uint8Array((512-data.length%512)%512));}return new Blob([...parts,new Uint8Array(1024)]);};
const fxp=data=>{const b=new Uint8Array(60+data.length),v=new DataView(b.buffer);b.set(new TextEncoder().encode('CcnK'));b.set(new TextEncoder().encode('FPCh'),8);v.setUint32(56,data.length);b.set(data,60);return b;};
const facts=d=>{let top=0,sum=0,bad=0;for(const v of d){if(!Number.isFinite(v))bad++;top=Math.max(top,Math.abs(v));sum+=v*v;}return {top:+top.toFixed(4),rms:+Math.sqrt(sum/d.length).toFixed(4),bad};};
const apart=(a,b)=>{let most=0;for(let i=0;i<Math.min(a.length,b.length);i++)most=Math.max(most,Math.abs(a[i]-b[i]));return most;};
const pitch=(d,from,n,rate)=>{let best=0,at=0;for(let lag=Math.floor(rate/200);lag<rate/40;lag++){let s=0;for(let i=0;i<n;i++)s+=d[from+i]*d[from+i+lag];if(s>best*1.02){best=s;at=lag;}}return rate/at;};
// The same, between two samples as well.
const fine=(d,from,n,rate)=>{let at=Math.round(rate/pitch(d,from,n,rate));const c=lag=>{let s=0;for(let i=0;i<n;i++)s+=d[from+i]*d[from+i+lag];return s;};while(c(at+1)>c(at))at++;while(c(at-1)>c(at))at--;const [x,y,z]=[c(at-1),c(at),c(at+1)];return rate/(at+(x-z)/(2*(x-2*y+z)));};
export async function openPluginChecks({test,assert,log,nap,until,loadDocument}){
 if(!files)return;const big=globalThis.openPluginBig;
 const heard=async(p,scope='pattern')=>{await loadDocument(toDocument(p,'Open',[]));const a=await renderAudio(scope);return {d:a.getChannelData(0).slice(),r:a.getChannelData(1).slice(),rate:a.sampleRate};};
 const bass=async()=>{const f=pluginFiles().find(x=>x.file===files.bass[0])??await takeFile(fileOf('bass'));return {...makeChannel('openInstrument'),...await settingsFor(f,f.plugins[0],{Play:0})};};
 const effect=async part=>{const f=pluginFiles().find(x=>x.file===files.basics[0])??await takeFile(fileOf('basics')),p=f.plugins.find(x=>x.name.toLowerCase().includes(part));if(!p)throw Error('No '+part+' in '+f.plugins.map(x=>x.name));const fx=makeFx('openEffect');Object.assign(fx.values,await settingsFor(f,p));return fx;};
 const live=async(p,name)=>{
  const {d,rate}=await heard(p,'song'),frames=Math.round(rate*3);let at=0;const wanted=new Float32Array(frames);await nap(300);
  let kept;const most=await liveDifference(async()=>{
   // A plugin keeps what it did before, and so begins anew for both.
   engine.halt();await loadDocument(toDocument(p,'Open',[]));await nap(500);const tap=await armCapture(engine.ctx,engine.analyser,frames);
   try{const data=tap.record();data.catch(()=>{});await engine.play();at=Math.round((tap.start-engine.anchor)*rate);if(at<0)throw Error('the song began after the recording, '+at);const got=await data;for(let i=0;i<frames;i++)wanted[i]=d[at+i];kept=got;return got;}finally{tap.close();engine.halt();}
  },wanted,frames,log);
  log('open plugin '+name+' live against export',most);const step=Math.round(rate/10);let worst=0;for(let k=0;(k+1)*step<=frames;k++){let a=0,b=0;for(let i=k*step;i<(k+1)*step;i++){a+=kept[i*2]**2;b+=wanted[i]**2;}const db=b/step>1e-7?10*Math.log10(a/b):0;worst=Math.max(worst,Math.abs(db));}log('open plugin '+name+' loudness apart, dB per tenth of a second at most',worst.toFixed(2));log('open plugin '+name+' loudness',JSON.stringify(facts(wanted)));assert(facts(wanted).rms>.005,name+' is silent');return {most,worst};
 };
 await test('Clankbox plugins · a plugin file opened in the window plays, says who made it, and shows its knobs with its own words',async()=>{
  const bare=song(makeChannel('openInstrument'),null);await loadDocument(toDocument(bare,'Open',[]));const c=Project.channels[0];settings(c);const box=$('dialog').querySelector('.openPlugin');assert(box,'no window');
  const give=new DataTransfer();give.items.add(fileOf('bass'));const input=box.querySelector('.openFile');input.files=give.files;input.dispatchEvent(new Event('change'));
  await until(()=>box.querySelectorAll('[data-knob]').length,'the knobs',12000);const said=box.querySelector('.openAbout').textContent;log('open plugin says',said);
  assert(/OpenRB/i.test(said)&&/GPL 3/.test(said)&&/180 KB/.test(said),'about: '+said);assert(box.querySelectorAll('[data-knob]').length===12,'knobs '+box.querySelectorAll('[data-knob]').length);
  await until(()=>/Notes/.test(box.querySelector('[data-knob=Play] select')?.selectedOptions[0].textContent),'the word Notes');assert(!playbackStatus(engine).issues.length,JSON.stringify(playbackStatus(engine).issues));
  const text=JSON.stringify(toDocument(Project,'Open',[]));log('open plugin song, bytes',text.length);assert(!/https?:/.test(text)&&!text.includes('AGFzbQ'),'the song brings the plugin along');validateDocument(JSON.parse(text));
  const a=await renderAudio('pattern'),first=a.getChannelData(0).slice(),f=facts(first),hz=pitch(first,Math.round(.03*a.sampleRate),3000,a.sampleRate);log('open plugin bass',JSON.stringify(f)+' '+hz.toFixed(1)+' Hz');
  assert(f.rms>.01&&!f.bad,'silent '+JSON.stringify(f));assert(Math.abs(hz-65.4)<1.5,'pitch '+hz);
  assert(apart(first,(await renderAudio('pattern')).getChannelData(0))===0,'the second export is different');
  // A turned knob is heard, and Undo takes it back, in the sound and in the window.
  const id=c.knobs[[...box.querySelectorAll('[data-knob]')].findIndex(x=>x.dataset.knob==='Cutoff')][0],knob=box.querySelector('[data-knob=Cutoff] [role=slider]'),before=c.knobs.find(k=>k[0]===id)[1],shows=box.querySelector('[data-knob=Cutoff] output').textContent;knob.focus();
  for(let i=0;i<12;i++)knob.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',shiftKey:true,bubbles:true}));knob.dispatchEvent(new KeyboardEvent('keyup',{key:'ArrowUp',bubbles:true}));knob.blur();await nap(700);
  const turned=Project.channels[0].knobs.find(k=>k[0]===id)[1];assert(turned!==before,'the knob does not turn');const bright=(await renderAudio('pattern')).getChannelData(0).slice();assert(apart(first,bright)>.01,'the knob is not heard');
  const away=box.querySelector('[data-knob=Cutoff] output').textContent;assert(away!==shows,'the number stays '+away);for(let i=0;i<12;i++)travelHistory(false);await nap(400);assert(Project.channels[0].knobs.find(k=>k[0]===id)[1]===before,'Undo leaves the knob');
  assert($('dialog').querySelector('[data-knob=Cutoff] output').textContent===shows,'Undo leaves the picture');assert(apart(first,(await renderAudio('pattern')).getChannelData(0))===0,'Undo leaves the sound');$('dialog').close();
 });
 await test('Clankbox plugins · the licence and the notices in a plugin file can be read in the window, also after it was kept',async()=>{
  const c=await bass(),f=pluginFiles().find(x=>x.file===files.bass[0]);await loadDocument(toDocument(song(c,null),'Open',[]));settings(Project.channels[0]);const box=$('dialog').querySelector('.openPlugin'),paper=box.querySelector('.openLicence'),button=[...box.querySelectorAll('button')].find(b=>b.textContent==='Licence');
  await until(()=>!button.hidden,'the button');assert(paper.hidden,'open before anybody asked');button.click();await until(()=>paper.querySelector('pre'),'the text');const which=paper.querySelector('select'),words=paper.querySelector('pre'),names=[...which.options].map(o=>o.textContent);log('open plugin licence texts',names.length+': '+names.slice(0,3).join(', '));
  assert(names[0]==='LICENSE'&&/GNU GENERAL PUBLIC LICENSE/.test(words.textContent)&&/END OF TERMS/.test(words.textContent),'first '+names[0]);assert(names.includes('NOTICES.md'),'no notices');
  which.value=String(names.findIndex(n=>/html$/.test(n)));which.dispatchEvent(new Event('change'));assert(words.textContent.length>1000&&!/<(html|div|p)\b/i.test(words.textContent)&&!words.children.length,'the page is no plain text');
  button.click();assert(paper.hidden&&button.getAttribute('aria-expanded')==='false','it does not close');$('dialog').close();
  const now=await licenceTexts(f.sha),kept=await licenceTexts(f.sha,true);assert(kept.length===names.length&&JSON.stringify(kept)===JSON.stringify(now),'kept '+kept.length);
  const fx=await effect('limiter');assert(!(await licenceTexts(fx.values.plugin.sha)).length,'a licence from nowhere');
 });
 await test('Clankbox plugins · live · an open instrument is the same live and in the export',async()=>{const {most}=await live(song(await bass(),null,3),'bass');assert(most<1e-4,'live '+most);});
 await test('Clankbox plugins · live · an open effect is the same live and in the export, and its own delay is counted',async()=>{
  const {most}=await live(song(makeChannel('fmDuo'),await effect('limiter'),3),'limiter');assert(most<1e-4,'live '+most);
  // This one moves by itself from the moment it starts, like our own Chorus. So it can only be as loud, not the same number.
  const crunch=await effect('crunch');assert(crunch.values.plugin.late>0,'no delay');const {worst}=await live(song(makeChannel('fmDuo'),crunch,3),'crunch');assert(worst<.1,'loudness '+worst);
  // Mixed out, it is the plain sound, only later by what it says.
  const plain=await heard(song(makeChannel('fmDuo'),makeFx('gain',0))),p=song(makeChannel('fmDuo'),await effect('limiter'));p.mixer[0].slots[0].mix=0;const out=await heard(p),late=p.mixer[0].slots[0].values.plugin.late;
  log('open plugin limiter late',late);let shift=-1,least=1;for(const by of [0,late]){const n=apart(out.d.subarray(by),plain.d);if(n<least){least=n;shift=by;}}log('open plugin dry sound off by',least+' at '+shift);assert(least<1e-6,'the dry sound changed '+least);
 });
 await test('Clankbox plugins · live · keys: a held note sounds until it is let go, and Stop ends the notes',async()=>{
  await loadDocument(toDocument(song(await bass(),null),'Open',[]));await until(()=>!playbackStatus(engine).issues.length,'the plugin');await nap(300);const box=new Float32Array(2048),loud=()=>{engine.analyser.getFloatTimeDomainData(box);return facts(box).rms;};
  const inst=engine.instruments.get(Project.channels[0].id),v=inst.trigger(36,.8,engine.soon(),undefined,true);await nap(250);const on=loud();await nap(500);v.noteOff(engine.ctx.currentTime);await nap(1200);const off=loud();log('open plugin key',on.toFixed(4)+' then '+off.toFixed(5));assert(on>.005&&off<on/20,'on '+on+' off '+off);
  engine.play();await nap(400);engine.halt();await nap(1200);assert(loud()<on/20,'it goes on after Stop');assert(!engine.voices.size,'voices left '+engine.voices.size);
 });
 await test('Clankbox plugins · a song without its plugin opens, says which file it needs, loses nothing, and plays again with it',async()=>{
  const c=await bass(),fx=await effect('reverb'),p=song(c,fx),both=await heard(p),before=JSON.stringify(Project.channels[0].knobs)+Project.channels[0].state;
  for(const f of [...pluginFiles()])await removePlugin(f.sha);renewOpen();
  await loadDocument(toDocument(p,'Open',[]));await nap(100);const issues=playbackStatus(engine).issues.map(x=>x.text).join(' | ');log('open plugin missing',issues);const told=$('dialog').open?$('content').textContent:'';log('open plugin missing, the window',told);assert($('dialogTitle').textContent==='Missing plugins'&&told.includes(files.bass[0])&&told.includes(files.basics[0]),'the window says '+told);$('dialog').close();assert(issues.includes(files.bass[0])&&issues.includes(files.basics[0]),issues);
  const gone=await renderAudio('pattern');assert(facts(gone.getChannelData(0)).top===0,'it is not silent');assert(JSON.stringify(Project.channels[0].knobs)+Project.channels[0].state===before,'settings lost');
  settings(Project.channels[0]);await until(()=>/needs the plugin file/.test($('dialog').querySelector('.openNote').textContent),'the note');
  const give=new DataTransfer();give.items.add(fileOf('bass'));const input=$('dialog').querySelector('.openFile');input.files=give.files;input.dispatchEvent(new Event('change'));await until(()=>$('dialog').querySelectorAll('[data-knob]').length,'the knobs',12000);$('dialog').close();
  assert(JSON.stringify(Project.channels[0].knobs)+Project.channels[0].state===before,'opening the file changed the settings');await takeFile(fileOf('basics'));renewOpen();const again=await renderAudio('pattern');assert(apart(again.getChannelData(0),both.d)===0,'not as before');
  // The panel of the effect.
  showPane('mixer');mixView.id=1;mixView.slot=0;renderMixer();await until(()=>$('mixDetail').querySelectorAll('[data-knob]').length,'the knobs of the effect',12000);log('open plugin effect says',$('mixDetail').querySelector('.openAbout').textContent);
 });
 await test('Clankbox plugins · live · a pitch between two keys is heard, the same live and in the export, and whole keys sound as before',async()=>{
  const c=await bass(),low=async(pitch,master=0)=>{const p=song({...c,pitch},null);p.master.pitch=master;const {d,rate}=await heard(p);return {d,hz:fine(d,Math.round(.03*rate),3000,rate)};},plain=await low(0),cents=(a,b)=>1200*Math.log2(a.hz/b.hz);
  const up=await low(.5),down=await low(-.3),both=await low(.2,.3),octave=await low(12),more=await low(12.4);log('open plugin pitch +50, -30, +20 and +30 of the song, +40 an octave up, in cents',[cents(up,plain),cents(down,plain),cents(both,plain),cents(more,octave)].map(x=>x.toFixed(1)).join(' · '));
  for(const [got,want,name] of [[cents(up,plain),50,'half a key'],[cents(down,plain),-30,'down'],[cents(both,plain),50,'with the song'],[cents(more,octave),40,'an octave up'],[cents(octave,plain),1200,'the octave']])assert(Math.abs(got-want)<4,name+' '+got.toFixed(1)+' instead of '+want);
  assert(apart((await low(0)).d,plain.d)===0,'without it the sound changed');const {most}=await live(song({...c,pitch:-.4},null,3),'fine pitch');assert(most<1e-4,'live '+most);
  // Turned while it stands, the next note has it.
  await loadDocument(toDocument(song(c,null),'Open',[]));await nap(300);const box=new Float32Array(16384),was=engine.analyser.fftSize,key=async()=>{engine.analyser.fftSize=16384;const v=engine.instruments.get(Project.channels[0].id).trigger(36,.8,engine.soon(),undefined,true);await nap(700);engine.analyser.getFloatTimeDomainData(box);engine.analyser.fftSize=was;v.noteOff(engine.ctx.currentTime);await nap(600);return {hz:fine(box,1000,6000,engine.ctx.sampleRate)};};
  const before=await key();engine.change(()=>Project.channels[0].pitch=.5);const turned=await key();engine.change(()=>Project.channels[0].pitch=0);const back=await key();log('open plugin pitch of a held key, turned up by 50 and back, cents',cents(turned,before).toFixed(1)+' · '+cents(back,before).toFixed(1));assert(Math.abs(cents(turned,before)-50)<4&&Math.abs(cents(back,before))<4,'a held key '+cents(turned,before)+' and '+cents(back,before));
 });
 await test('Clankbox plugins · a plugin that plays or changes notes is refused in words and not kept, and a library backup says what it leaves out',async()=>{
  const raw=new Uint8Array(await new Response(fileOf('bass').stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),text=new TextEncoder(),put=(from,to)=>{const a=text.encode(from),b=text.encode(to);let n=0;for(let i=0;i<raw.length;i++)if(a.every((x,k)=>raw[i+k]===x)){raw.set(b,i);n++;}assert(n===1,from+' stands there '+n+' times');};
  put('\0synthesizer\0','\0note-effect\0');const file=async name=>new File([await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()],name),kept=pluginFiles().length;
  // It plays notes and makes a sound as well, so it stays.
  const f=await takeFile(await file('both.wclap.tar.gz'));assert(f.plugins[0].outs===1&&f.plugins[0].features.includes('note-effect'),JSON.stringify(f.plugins));await removePlugin(f.sha);
  put('\0instrument\0','\0xnstrument\0');await loadDocument(toDocument(song(makeChannel('openInstrument'),null),'Open',[]));settings(Project.channels[0]);const box=$('dialog').querySelector('.openPlugin'),give=new DataTransfer();give.items.add(await file('notes.wclap.tar.gz'));$('toast').hidden=true;const input=box.querySelector('.openFile');input.files=give.files;input.dispatchEvent(new Event('change'));
  await until(()=>!$('toast').hidden&&!box.hasAttribute('aria-busy'),'the answer',12000);assert($('toast').textContent.startsWith('This plugin plays or changes notes. Clankbox can’t use that kind yet.'),$('toast').textContent);assert(pluginFiles().length===kept&&!Project.channels[0].plugin,'it was kept');$('dialog').close();
  await bass();const saved=[];await backupLibrary(async()=>({name:'x.clankerbank',createWritable:async()=>({write:async b=>{saved.push(b);},close:async()=>{},abort:async()=>{}})}));log('open plugin backup says',$('toast').textContent);assert(saved.length&&/Plugins that you opened from a file are not in it/.test($('toast').textContent),$('toast').textContent);
 });
 await test('Clankbox plugins · live · the sounds in a plugin file stand in a list with search and arrows, play when chosen, and Undo takes them back',async()=>{
  const f=pluginFiles().find(x=>x.file===files.bass[0])??await takeFile(fileOf('bass')),plain=await settingsFor(f,f.plugins[0],{Play:0}),state=fromState(plain.state);log('open plugin state of the bass, bytes',state.length);
  // Three sounds: the plugin's own state, the same with other numbers in it, and one that is no state at all.
  const raw=new Uint8Array(await new Response(fileOf('bass').stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),text=new TextEncoder(),long='path=x.wclap/sounds/Leads/'+'Ünusual '.repeat(14)+'name.fxp\n',n=text.encode(long).length+4;
  const sounds=await new Response(tar([['x.wclap/sounds/Basses/Second.fxp',fxp(state)],['x.wclap/sounds/Basses/First.fxp',fxp(state)],['pax',text.encode(n+' '+long),'x'],['short.fxp',fxp(state)],['x.wclap/sounds/Leads/broken.fxp',new Uint8Array(80)]])).arrayBuffer();
  let end=raw.length;while(end&&!raw[end-1])end--;end=Math.ceil(end/512)*512;const file=new File([await new Response(new Blob([raw.subarray(0,end),sounds]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()],'with-sounds.wclap.tar.gz');
  await loadDocument(toDocument(song(makeChannel('openInstrument'),null),'Open',[]));const c=Project.channels[0];settings(c);const box=$('dialog').querySelector('.openPlugin'),give=new DataTransfer();give.items.add(file);const input=box.querySelector('.openFile');await until(()=>/Only open files from people you trust/.test(box.querySelector('.openAbout').textContent),'the warning');input.files=give.files;input.dispatchEvent(new Event('change'));
  await until(()=>box.querySelectorAll('.openSound').length===3,'three sounds',12000);const rows=()=>[...box.querySelectorAll('.openSound')].map(r=>r.textContent),now=()=>box.querySelector('.openSoundNow').textContent;assert(rows()[0]==='FirstBasses'&&rows()[1]==='SecondBasses'&&rows()[2].startsWith('Ünusual'),rows().join('|'));
  const before=engine.voices.size,bare=JSON.stringify(c.knobs);box.querySelectorAll('.openSound')[1].click();await until(()=>c.plugin.sound==='Basses · Second','the sound');assert(engine.voices.size>before,'it does not play');assert(now()==='Basses · Second',now());
  box.querySelector('[title="Previous sound"]').click();await until(()=>c.plugin.sound==='Basses · First','the one before');travelHistory(false);await until(()=>now()==='Basses · Second','Undo in the list');assert(Project.channels[0].plugin.sound==='Basses · Second','Undo in the song');travelHistory(false);await until(()=>now()==='Choose a sound','the start');assert(JSON.stringify(Project.channels[0].knobs)===bare,'Undo leaves other knobs');
  const search=box.querySelector('.openSoundBar input');search.value='üNUS';search.dispatchEvent(new Event('input'));assert(rows().length===1,'search '+rows().length);search.value='nothing like it';search.dispatchEvent(new Event('input'));assert(!rows().length&&/No sound/.test(box.querySelector('.openSoundList').textContent),'no words');$('dialog').close();
  const sha=Project.channels[0].plugin.sha;await removePlugin(sha);assert(await soundsFor(sha)===null,'the sounds stay behind');
 });
 await test('Clankbox plugins · live · a knob of a plugin gets an automation clip, moves the same live and in the export, and Undo gives it back',async()=>{
  await loadDocument(toDocument(song(await bass(),null,3),'Open',[]));let c=Project.channels[0];const plain=(await renderAudio('song')).getChannelData(0).slice();settings(c);let box=$('dialog').querySelector('.openPlugin');await until(()=>box.querySelector('[data-knob=Cutoff] [role=slider]'),'the knob');
  const id=c.knobs[[...box.querySelectorAll('[data-knob]')].findIndex(x=>x.dataset.knob==='Cutoff')][0],stood=c.knobs.find(k=>k[0]===id)[1],menu=()=>{box.querySelector('[data-knob=Cutoff] [role=slider]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));[...$('menu').querySelectorAll('button')].find(b=>b.textContent==='Create automation clip').click();};menu();
  const clip=()=>Project.playlist.clips.find(x=>x.type==='automation');assert(clip()?.target.key==='move1','no clip');c=Project.channels[0];assert(c.moves[0][0]===id&&c.moves[0][1]==='Cutoff','not named '+JSON.stringify(c.moves));const info=targetInfo(clip().target,Project);assert(/Cutoff$/.test(info.label)&&!info.voice,info.label);
  assert(Math.abs(c.moves[0][2]+(c.moves[0][3]-c.moves[0][2])*c.move1-stood)<1e-6,'the knob jumped');const same=(await renderAudio('song')).getChannelData(0);let most=apart(plain,same);log('open plugin automated but flat, against before',most);assert(most<1e-3,'a flat clip changes the sound '+most);
  // From one end to the other over the whole song.
  Object.assign(clip(),{start:0,length:48,offset:0,points:[{step:0,value:0,curve:'linear'},{step:20,value:1,curve:'hold'},{step:30,value:.2,curve:'linear'},{step:48,value:.9,curve:'linear'}]});const p={...JSON.parse(JSON.stringify(Project)),mode:'song'};const moved=(await renderAudio('song')).getChannelData(0);assert(apart(plain,moved)>.01,'the clip is not heard');
  const got=await live(p,'automation');assert(got.most<1e-4,'live '+got.most);
  // An effect, by its address: the level that goes into the limiter.
  const f=pluginFiles().find(x=>x.file===files.basics[0])??await takeFile(fileOf('basics')),which=f.plugins.find(x=>/limiter/i.test(x.name)),k=(await readPlugin(f.sha,which.id)).knobs.find(k=>/gain|input/i.test(k.name)&&k.max>k.min),fx=await effect('limiter');fx.id=77;Object.assign(fx.values,{moves:[[k.id,k.name,k.min,k.max,false]],move1:.5});
  const e={...song(makeChannel('fmDuo'),fx,3),mode:'song'},still=(await heard(e,'song')).d;e.playlist.clips.push({type:'automation',id:991,target:effectTarget(fx,'move1'),track:3,start:0,length:48,offset:0,points:[{step:0,value:.2,curve:'linear'},{step:48,value:.8,curve:'linear'}]});const swept=await live(e,'automated effect');log('open plugin automates',k.name);assert(apart(still,(await heard(e,'song')).d)>.005,'the effect does not move');assert(swept.most<1e-4,'live '+swept.most);
  // The window shows the same knob, and the second knob takes the second place.
  await loadDocument(toDocument(song(await bass(),null,3),'Open',[]));settings(Project.channels[0]);box=$('dialog').querySelector('.openPlugin');await until(()=>box.querySelector('[data-knob=Cutoff] [role=slider]'),'the knob again');menu();travelHistory(false);await nap(200);assert(!clip()&&!Project.channels[0].moves.length&&Project.channels[0].knobs.find(k=>k[0]===id)[1]===stood,'Undo leaves something');
 });
 // A synthesizer of 40 MB with hundreds of knobs, and some sounds from its own file. Only when BIG and SOUNDS are given.
 if(big)await test('Clankbox large plugin · live · it opens, shows its knobs, and is the same live and in the export',async()=>{
  const packed=await (await fetch('/big')).arrayBuffer(),since=t=>Math.round(performance.now()-t);let t=performance.now();const f=await takeFile(new File([packed],big.name));log('open plugin large, opened and tried, ms',since(t));assert(!f.unkept,'not kept: '+f.unkept);
  t=performance.now();const got=await settingsFor(f,f.plugins[0]),of=()=>({...makeChannel('openInstrument'),...got});log('open plugin large, chosen, ms',since(t)+' · '+got.knobs.length+' knobs · state '+got.state.length);
  await loadDocument(toDocument(song(of(),null),'Open',[]));t=performance.now();settings(Project.channels[0]);await until(()=>$('dialog').querySelectorAll('[data-knob]').length,'the knobs',12000);const box=$('dialog').querySelector('.openPlugin'),every=box.querySelector('.openEvery'),top=box.querySelectorAll('[data-knob]').length;assert(top>2&&top<9,'on top '+top);assert(every,'no way to all knobs');every.click();const groups=[...box.querySelectorAll('.openFind option')].map(o=>o.textContent);
  log('open plugin large, window, ms',since(t)+' · '+groups.length+' groups: '+groups.join(', '));assert(groups.length>5,'no groups');every.click();
  // Its own sounds, one after the other with the keyboard. The last one is what the song has and plays.
  const rows=box.querySelectorAll('.openSound').length;log('open plugin large, sounds in the list',rows);
  if(rows){const list=box.querySelector('.openSoundList'),press=key=>list.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));t=performance.now();const some=[...list.children].find(r=>r.textContent.startsWith('Bell Pad'));if(some){some.click();await until(()=>/Bell Pad/.test(Project.channels[0].plugin.sound),'Bell Pad');await nap(300);
    // Its first quick knob stands in the middle, turns, and Undo brings it back to the middle.
    const k=()=>box.querySelector('.quick [role=slider]'),places=()=>[Number(k().getAttribute('aria-valuenow')),box.querySelector('.quick output').textContent];const was=places();log('open plugin large, quick knobs',[...box.querySelectorAll('.quick [data-knob]')].map(x=>x.dataset.knob).join(', '));assert(Math.abs(was[0]-.5)<.001&&was[1]==='0.5','a quick knob at '+was);
    k().focus();k().dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',shiftKey:true,bubbles:true}));k().dispatchEvent(new KeyboardEvent('keyup',{key:'ArrowUp',bubbles:true}));k().blur();await nap(300);const there=places();assert(there[0]>was[0]&&Number(there[1])>.5,'turned '+there);travelHistory(false);await nap(400);assert(String(places())===String(was),'after Undo '+places());}
   t=performance.now();press('Home');for(let i=0;i<12;i++){press('ArrowDown');await nap(60);}const want=box.querySelector('.openSoundNow').textContent;await until(()=>Project.channels[0].plugin.sound===want,'the last sound');log('open plugin large, twelve sounds, ms',since(t));
   await nap(1200);const p=JSON.parse(JSON.stringify(toDocument(Project,'Open',[])));validateDocument(p);assert(p.project.channels[0].plugin.sound===want,'not in the song');const x=(await renderAudio('pattern')).getChannelData(0).slice();await loadDocument(p);assert(apart(x,(await renderAudio('pattern')).getChannelData(0))===0&&facts(x).rms>1e-4,'the song sounds different after opening');}
  if($('dialog').open)$('dialog').close();
  const plain=song({...makeChannel('fmDuo'),volume:0},null,8);await loadDocument(toDocument(plain,'Open',[]));t=performance.now();const none=await renderAudio('song');const base=since(t);
  for(const [name,data] of big.sounds){
   const c=of();c.state=toState(Uint8Array.from(atob(data),x=>x.charCodeAt(0)));c.knobs=[];const p=song(c,null,8);await loadDocument(toDocument(p,'Open',[]));
   t=performance.now();const a=await renderAudio('song'),took=since(t);const x=a.getChannelData(0).slice(),y=(await renderAudio('song')).getChannelData(0);assert(apart(x,y)===0,name+': the second export is different');
   log('open plugin large, '+name,'export of '+a.duration.toFixed(0)+' s took '+took+' ms, '+base+' without · '+JSON.stringify(facts(x)));const {most}=await live(song(c,null,3),name);assert(most<1e-4,name+' live '+most);
  }
  await removePlugin(f.sha);
 });
 await test('Clankbox plugins · a file that is none, or a damaged one, is refused in words',async()=>{
  const said=[];for(const f of [new File(['hello'],'a.wclap.tar.gz'),new File([Uint8Array.from(atob(files.bass[1]),x=>x.charCodeAt(0)).subarray(0,90000)],'cut.wclap.tar.gz')])await takeFile(f).then(()=>said.push('taken'),e=>said.push(e.message));log('open plugin refuses',said.join(' | '));assert(!said.includes('taken'),said.join());assert(!pluginFiles().some(f=>/^(a|cut)/.test(f.file)),'kept');
 });
}
