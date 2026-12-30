// Clankbox 1.6: recording along with the song. A made-up microphone plays clicks at known times, so the way from the
// moment they were made to their place in the Timeline can be measured. Nobody's real microphone is asked.
import * as limits from '../core/limits.js';
import {heardLate,middle,statedLate} from '../core/late.js';
import {Project,createProject,toDocument} from '../core/project.js';
import {engine} from '../engine/audio-engine.js';
import {library,projectSamples} from '../storage/library.js';
import {$} from '../ui/dom.js';
import {travelHistory} from '../ui/history.js';
import {arrangement,editPlaylist,playlistVisible,songSeek,splitClip} from '../ui/playlist.js';
import {markClean} from '../ui/projects.js';
import {placeAudio} from '../core/clips.js';
import {FRAME,findPitch,finish,hzOf,noteOf} from '../core/pitch.js';
import {voiceFile} from '../core/voice-take.js';
import {sungOne,tuneWindow} from '../ui/tune.js';
import {stretchWindow} from '../ui/stretch.js';
import {chooseTake} from '../ui/takes.js';
import {forget,unfinished,writeDown} from '../storage/unfinished.js';
import {endVoice,forgetVoice,offerUnfinished,recordVoice,voiceRecording,voiceSettings} from '../ui/voice.js';

export async function voiceChecks({test,assert,until,nap,loadDocument}){
 const press=text=>{const b=[...$('dialogFoot').querySelectorAll('button')].find(b=>b.textContent===text);if(!b)throw Error('no button '+text+' in '+$('dialog').textContent);b.click();};
 const same=(headphones,shift)=>({headphones,shift:{cable:shift,bluetooth:shift,none:shift}});
 const own=Object.getOwnPropertyDescriptor(navigator,'mediaDevices'),settings=value=>localStorage.setItem('clankbox.voice.test',JSON.stringify(value)),made=()=>[...library.index.values()].filter(i=>i.folder===limits.VOICE_FOLDER);
 let asked=[],out=null,refuse=null;
 // Clicks of one sample at the given times of the audio clock.
 const click=(...times)=>{const {ctx}=engine;for(const t of times){const b=ctx.createBuffer(1,64,ctx.sampleRate);b.getChannelData(0).fill(.5);const n=ctx.createBufferSource();n.buffer=b;n.connect(out);n.start(t);}};
 const song=async(change=()=>{},clips=true)=>{
  const p=createProject(true);p.tempo=150;p.loop=false;p.mode='song';p.metronome=false;if(clips)p.playlist.clips=[{id:9001,type:'pattern',track:0,start:0,offset:0,length:64,patternId:p.patterns[0].id}];change(p);
  await loadDocument(toDocument(p,'Voice',[]));if($('dialog').open)$('dialog').close();markClean();arrangement.track=0;
  const hold=engine.ctx.createConstantSource();out=engine.ctx.createMediaStreamDestination();out.channelCount=1;hold.offset.value=1e-5;hold.connect(out);hold.start();
 };
 const start=async()=>{await recordVoice();await until(()=>voiceRecording()&&!$('micStop').disabled,'the start');},ended=()=>until(()=>!voiceRecording(),'the end',8000);
 // Where the clicks of a clip sound in the song, in seconds.
 const places=async clip=>{const b=await library.load(clip.sampleId),x=b.getChannelData(0),all=[];for(let i=0;i<x.length;i++)if(x[i]>.2){all.push(clip.start*engine.stepSeconds+i/b.sampleRate-clip.offset);i+=2000;}return all;};
 // How much of the layer above the Timeline is painted. The playhead alone is a thin line.
 const leftOver=()=>{const c=$('plHead'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;return n/(d.length/4);};
 const voices=()=>Project.playlist.clips.filter(c=>c.type==='audio');

 try{
  Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async want=>{asked.push(want);if(refuse)throw new DOMException('',refuse);return out.stream.clone();}}});
  await test('Clankbox 1.6 · live · a voice sung to the song lies where it was sung, after a count-in, and moves with the setting for this device',async()=>{
   const way=[];
   for(const shift of [0,-60]){
    forgetVoice();settings(same('cable',shift));await song();
    await start();const beat=engine.countEnd;assert(beat>engine.ctx.currentTime,'no count-in');click(beat,beat+.5,beat+1.1);
    await until(()=>engine.ctx.currentTime>beat+1.6,'singing');const n=Project.history.past.length;$('stop').click();await ended();assert(!engine.playing,'the song goes on');
    const [clip]=voices();assert(voices().length===1&&clip.track===1&&Project.history.past.length===n+1,'clips '+JSON.stringify(voices()));
    const at=await places(clip);assert(at.length===3,'heard '+at.length+' clicks');assert(Math.abs(at[1]-at[0]-.5)<.0002&&Math.abs(at[2]-at[0]-1.1)<.0002,'the clicks moved against each other '+at);way.push(at[0]);
    travelHistory(false);assert(!voices().length,'Undo leaves the clip');
   }
   // The way of the made-up microphone itself is a few hundredths of a second. The setting moves exactly by its size.
   assert(Math.abs(way[0])<.12,'off by '+way[0]);assert(Math.abs(way[0]-way[1]-.06)<.012,'60 ms earlier moved it by '+(way[0]-way[1]));
   const {audio}=asked.at(-1);assert(audio.echoCancellation===false&&audio.noiseSuppression===false&&audio.autoGainControl===false,'the browser changes the voice');
  });
  await test('Clankbox 1.6 · live · a voice switched on in the middle, past the end of the song, over a jump and in a loop keeps its place',async()=>{
   forgetVoice();settings(same('none',0));
   await song();engine.play();await until(()=>engine.ctx.currentTime>engine.anchor+.6,'the song');const anchor=engine.anchor;await start();assert(engine.anchor===anchor,'the song started again');
   assert(asked.at(-1).audio.echoCancellation===true,'without headphones the song stays in the voice');
   let t=Math.max(engine.ctx.currentTime+.3,anchor+1.5);click(t);await until(()=>engine.ctx.currentTime>t+.4,'singing');songSeek(2);await ended();
   let [clip]=voices(),[at]=await places(clip);assert(Math.abs(at-(t-anchor))<.12,'in the middle: '+at+' and not '+(t-anchor));assert(clip.start>2,'the jump moved it to '+clip.start);engine.halt();
   // Without a loop the voice may go on after the last beat.
   await song(p=>{p.playlist.clips[0].length=16;});await start();const beat=engine.countEnd,end=beat+16*engine.stepSeconds;click(end+.5);await until(()=>engine.ctx.currentTime>end+1,'the time after the song');assert(voiceRecording()&&!engine.playing,'it ended with the song');
   $('micStop').click();await ended();[clip]=voices();[at]=await places(clip);assert(Math.abs(at-(end+.5-beat))<.12,'after the end: '+at);
   // One round of a loop, no longer than the round.
   await song(p=>{p.loop=true;p.playlist.clips[0].length=16;});await start();const b=engine.countEnd,round=16*engine.stepSeconds;click(b+.2,b+round-.1);await ended();assert(!engine.playing,'the loop goes on');
   [clip]=voices();const both=await places(clip);assert(clip.start>=0&&clip.start<1&&Math.abs(clip.length-round)<1e-6,'the round is '+clip.start+' '+clip.length);assert(Math.abs(both[0]-.2)<.12&&both.length>=2,'in the loop '+both);
  });
  await test('Clankbox 1.6 · live · with Region on every round is a take, one is chosen by listening, another is sung, and split pieces choose for themselves',async()=>{
   forgetVoice();settings(same('cable',0));await song(p=>{p.loop=true;p.playlist.useRegion=true;p.playlist.region=[16,32];});
   playlistVisible(true);await start();const beat=engine.countEnd,round=16*engine.stepSeconds,spots=[.3,.6,.9];spots.forEach((t,k)=>click(beat+k*round+t));
   await until(()=>engine.ctx.currentTime>beat+2*round+1.35,'three rounds');assert(leftOver()>.02,'no red bar while it records: '+leftOver());assert(voiceRecording(),'it ended after a round');const n=Project.history.past.length;$('stop').click();await ended();
   let [clip]=voices();assert(voices().length===1&&clip.takes?.length===3&&Project.history.past.length===n+1,'takes '+JSON.stringify(clip));assert(clip.start===16&&Math.abs(clip.length-round)<1e-9&&clip.sampleId===clip.takes[1],'the last whole round plays: '+JSON.stringify(clip));
   assert(/3 takes/.test($('toast').textContent),$('toast').textContent);
   const at=[];for(const id of clip.takes)at.push(await places({...clip,sampleId:id}));assert(at.every((a,k)=>a.length===1&&Math.abs(a[0]-round-spots[k])<.12),'the rounds lie at '+JSON.stringify(at));
   assert(Math.abs(at[1][0]-at[0][0]-.3)<.0003&&Math.abs(at[2][0]-at[1][0]-.3)<.0003,'the takes moved against each other');
   // The window: choose while it plays, remove, undo.
   assert(leftOver()<.01,'the red bar stays: '+leftOver());assert(!$('clipTakes').disabled,'Takes is off');$('clipTakes').click();const rows=()=>[...$('content').querySelectorAll('.take')];assert(rows().length===3&&rows()[1].firstChild.getAttribute('aria-pressed')==='true','the window '+rows().length);
   press('Listen');await until(()=>engine.playing,'Listen');rows()[0].firstChild.click();await until(()=>voices()[0].sampleId===clip.takes[0],'choosing');await until(()=>[...engine.voices].some(v=>v.clipId===clip.id),'the take in the song');assert(engine.playing,'choosing stops the song');
   const were=[...clip.takes];rows()[0].lastChild.click();const now=voices()[0];assert(rows().length===2&&now.takes.length===2&&now.sampleId===were[1]&&now.offset===limits.VOICE_LEAD,'Remove: '+rows().length+JSON.stringify(now));await travelHistory(false);await until(()=>rows().length===3,'Undo in the window');press('Stop');assert(!engine.playing,'Stop');
   // Another take of the same clip begins alike and ends by itself.
   press('Sing another');await until(()=>voiceRecording()&&!$('micStop').disabled,'another take');const b=engine.countEnd;assert(b>engine.ctx.currentTime,'no count-in for another take');click(b+1.2);await ended();
   [clip]=voices();assert(voices().length===1&&clip.takes.length===4&&clip.sampleId===clip.takes[3]&&/Take 4$/.test(clip.name),'another: '+JSON.stringify(clip));const more=await places(clip);assert(more.length===1&&Math.abs(more[0]-round-1.2)<.12,'another lies at '+more);
   assert((await library.load(clip.sampleId)).length===(await library.load(clip.takes[0])).length,'another take has another length');
   // Each piece of a split clip has its own choice, and the song keeps all of it.
   splitClip(clip,24);const [left,right]=voices().sort((a,b)=>a.start-b.start);await chooseTake(left,left.takes[0]);assert(left.sampleId!==right.sampleId&&right.follow===left.id&&right.takes.length===4,'the pieces');
   $('loop').click();await recordVoice({into:left});await until(()=>!$('micStop').disabled,'a take of a piece');const p=engine.countEnd;await ended();const over=engine.ctx.currentTime-p-8*engine.stepSeconds;assert(over>0&&over<.7&&voices().find(c=>c.id===left.id).takes.length===5&&right.takes.length===4,'a take of a piece ends '+over+' s after it');$('loop').click();
   const doc=toDocument(Project,'Takes',projectSamples(Project));assert(right.takes.every(id=>doc.samples.some(s=>s.id===id&&s.hash)),'the song forgets a take');
   await loadDocument(JSON.parse(JSON.stringify(doc)));if($('dialog').open){const said=$('dialog').textContent;$('dialog').close();assert(!/takes|join/i.test(said),'a message: '+said);}markClean();
   const back=voices().sort((a,b)=>a.start-b.start);assert(back.length===2&&back[0].takes.length===5&&back[1].follow===back[0].id&&library.cache.has(back[1].takes[2]),'opened again: '+JSON.stringify(back));
  });
  await test('Clankbox 1.7 · live · a take sung to a stretched clip fills all of it, the page asks before it is left, and what was sung is saved at once',async()=>{
   const asks=()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true}));forgetVoice();settings(same('cable',0));await song();await library.write(['sessions'],s=>s('sessions').clear());
   assert(!asks(),'it asks without a recording');await start();assert(engine.countEnd>engine.ctx.currentTime&&asks(),'Get ready does not ask');const beat=engine.countEnd;click(beat+.4);await until(()=>engine.ctx.currentTime>beat+1.2,'singing');assert(asks(),'a recording does not ask');
   $('stop').click();let held=0;await until(()=>{if($('micTime').textContent==='Saving…'&&voiceRecording()){held++;assert(asks(),'Saving does not ask');}return !voiceRecording();},'the end',8000);assert(!asks(),'it asks for ever');
   let doc=null;const id=voices()[0].id;await until(()=>{library.read('sessions','last').then(r=>{doc=r?.doc;});return doc?.project.playlist.clips.some(c=>c.id===id);},'the recovery copy',2000);
   // Twice as long, and sung again over all of it.
   const clip=()=>voices()[0],sung=clip().sampleId,plain=clip().length;playlistVisible(true);arrangement.selected=new Set([clip().id]);stretchWindow(library.item(sung),clip());await until(()=>{const b=[...$('dialogFoot').querySelectorAll('button')].find(b=>b.textContent==='Before');return b&&!b.disabled;},'Stretch');
   const speed=$('dialog').querySelector('input[type=range]');speed.value=50;speed.oninput();press('Keep');await until(()=>!$('dialog').open,'the copy');const slow=clip().length,copy=clip().sampleId;assert(Math.abs(slow-2*plain)<1e-6,'stretched '+slow);
   await recordVoice({into:clip()});await until(()=>voiceRecording()&&!$('micStop').disabled,'another take');const again=engine.countEnd;click(again+slow-.2);await ended();
   assert(clip().takes.length===2&&Math.abs(clip().length-slow)<1e-6&&/^Voice \d+ · Take 2$/.test(clip().name),'sung '+slow+' s, in the song '+JSON.stringify(clip()));const at=await places(clip());assert(at.length===1&&Math.abs(at[0]-clip().start*engine.stepSeconds-slow+.2)<.12,'its last word lies at '+at);
   await chooseTake(clip(),sung);assert(clip().sampleId===copy&&Math.abs(clip().length-slow)<1e-6,'the first take: '+JSON.stringify(clip()));await library.write(['sessions'],s=>s('sessions').clear());markClean();playlistVisible(false);
  });
  await test('Clankbox 1.7 · Tune takes a stretched voice as it is heard, and it keeps its length',async()=>{
   const rate=engine.ctx.sampleRate,sound=new Float32Array(Math.round(rate*1.6));let phase=0;for(let i=0;i<sound.length;i++){phase+=hzOf(57.35)/rate;for(let h=1;h<9;h++)sound[i]+=.2*Math.sin(2*Math.PI*phase*h)/h;}
   forgetVoice();await song();const item=await library.add(new Blob(voiceFile(sound,rate),{type:'audio/wav'}),{name:'Voice 17',folder:limits.VOICE_FOLDER,tags:['mic'],licence:'own'});await library.load(item.id);editPlaylist('Place',()=>{const c=placeAudio(item,1,4);arrangement.selected=new Set([c.id]);});playlistVisible(true);
   const button=text=>[...$('dialogFoot').querySelectorAll('button')].find(b=>b.textContent===text),clip=()=>voices()[0];stretchWindow(item,clip());await until(()=>button('Before')&&!button('Before').disabled,'Stretch');const speed=$('dialog').querySelector('input[type=range]');speed.value=80;speed.oninput();press('Keep');await until(()=>!$('dialog').open,'the copy');const was=clip().length,copy=clip().sampleId;assert(Math.abs(was-2)<1e-3,'stretched '+was);
   tuneWindow(clip());await until(()=>button('Keep')&&!button('Keep').disabled,'the notes',15000);press('Keep');await until(()=>clip().takes?.length===2,'the new take',15000);assert(clip().length===was&&clip().sampleId!==copy&&sungOne(clip())===copy,'tuned: '+JSON.stringify(clip()));assert(Math.abs((await library.load(clip().sampleId)).duration-2)<.01,'the sound');
   if($('dialog').open)$('dialog').close();await chooseTake(clip(),item.id);assert(clip().sampleId===copy&&clip().length===was,'back: '+JSON.stringify(clip()));markClean();playlistVisible(false);
  });
  await test('Clankbox 1.6 · live · Measure in Voice settings hears its own clicks and finds how late they come back',async()=>{
   forgetVoice();settings(same('cable',0));await song();const {ctx}=engine,wire=ctx.createDelay(1),real=AudioNode.prototype.connect;wire.delayTime.value=.083;real.call(wire,out);
   const measured=async()=>{const box=()=>$('dialog').querySelector('input[type=number]');voiceSettings();press('Measure');await until(()=>/Measured|not heard/.test($('dialog').textContent),'the measurement',12000);return [$('dialog').textContent,Number(box().value)];};
   try{
    AudioNode.prototype.connect=function(to,...rest){if(to===ctx.destination)real.call(this,wire);return real.call(this,to,...rest);};
    const [text,value]=await measured();assert(/Measured/.test(text),text);
    // What the browser states is taken off, so both together are the wire and the way of the made-up microphone.
    const late=(ctx.outputLatency||ctx.baseLatency||0)*1000-value;assert(late>78&&late<150,'found '+late+' ms');press('Apply');assert(JSON.parse(localStorage.getItem('clankbox.voice.test')).shift.cable===value,'Apply keeps '+localStorage.getItem('clankbox.voice.test'));
   }finally{AudioNode.prototype.connect=real;}
   const [text,value]=await measured();assert(/not heard/.test(text)&&$('micPanel').hidden,'without a wire: '+text+value);press('Measure');await until(()=>voiceRecording(),'the second try');$('dialog').close();await until(()=>!voiceRecording(),'closing the window ends it',1000);
  });
  await test('Clankbox 1.6 · a lateness nobody can mean is not believed, and the last good one counts',()=>{
   const at={baseLatency:.004,outputLatency:.023};assert(heardLate(at)===.023,'the good one');at.outputLatency=10.445;assert(heardLate(at)===.023,'ten seconds: '+heardLate(at));at.outputLatency=0;assert(heardLate(at)===.023,'none');at.outputLatency=.28;assert(heardLate(at)===.28,'wireless');
   const mic=latency=>({getSettings:()=>({latency})});for(const wrong of [10.445,-1,NaN,undefined,0])assert(heardLate({baseLatency:.004,outputLatency:wrong})===.004&&statedLate({baseLatency:.004},mic(wrong))===.004,'at once: '+wrong);
   assert(heardLate({baseLatency:9})===0&&heardLate(null)===0&&Math.abs(statedLate({outputLatency:.027},mic(.04))-.067)<1e-9&&statedLate({outputLatency:.4},mic(.3))===.4&&statedLate({outputLatency:.02},undefined)===.02,'both together');
   const list=[.02,.02,.4,.02,.02];assert(middle(list)===.02&&list[2]===.4&&middle([])===0,'one that jumps');
  });
  await test('Clankbox 1.6 · live · a recording is kept and stays in its place, whatever lateness the browser states',async()=>{
   const {ctx}=engine,say=get=>Object.defineProperty(ctx,'outputLatency',{configurable:true,get});let at=null;
   try{
    for(const [name,get] of [['good',()=>.023],['absurd',()=>10.445],['jumps',()=>ctx.currentTime>at?.41:.023]]){
     forgetVoice();settings(same('cable',0));at=Infinity;say(get);await song();await start();const beat=engine.countEnd;at=beat+1.5;click(beat+.3);await until(()=>ctx.currentTime>beat+1.6,name);
     const began=performance.now();$('micStop').click();await ended();assert(performance.now()-began<3000,name+' made it wait');const [clip]=voices();assert(clip,name+': the recording is gone. '+$('toast').textContent);assert(!/guess/.test($('toast').textContent),name+': its place is a guess');
     const [where]=await places(clip);assert(Math.abs(where-.3)<.12,name+' lies at '+where);
    }
    // A setting that is larger than the recording is long: it goes where the singing began.
    forgetVoice();settings(same('cable',-500));say(()=>.45);await song();await start();const beat=engine.countEnd;click(beat+.2);await until(()=>ctx.currentTime>beat+.45,'a short one');$('micStop').click();await ended();
    const [clip]=voices();assert(clip&&Math.abs(clip.start)<1e-6&&/guess/.test($('toast').textContent),'the short one: '+JSON.stringify(clip)+$('toast').textContent);const [where]=await places(clip);assert(Math.abs(where-.2)<.12,'the short one lies at '+where);
   }finally{delete ctx.outputLatency;}
  });
  await test('Clankbox 1.6 · Tune moves a voice to the notes of the song, as one more take beside the one that was sung',async()=>{
   // A singer who is off by a third of a semitone, on both sides of a stereo recording.
   const rate=engine.ctx.sampleRate,tune=[57,60,64,57],off=[.36,-.3,.33,-.35],each=.6,sound=new Float32Array(Math.round(rate*(tune.length*each+.4)));let phase=0;
   tune.forEach((n,k)=>{for(let i=0;i<each*rate;i++){const t=i/rate;phase+=hzOf(n+off[k])/rate;let v=0;for(let h=1;h<9;h++)v+=Math.sin(2*Math.PI*phase*h)/h;sound[Math.round((.2+k*each)*rate)+i]=v*.2*Math.min(1,t*40,(each-t)*40);}});
   forgetVoice();await song();
   const item=await library.add(new Blob(voiceFile([sound,sound.map(v=>v*.5)],rate),{type:'audio/wav'}),{name:'Voice 7 · Take 2',folder:limits.VOICE_FOLDER,tags:['mic'],licence:'own'});await library.load(item.id);
   editPlaylist('Place',()=>{const c=placeAudio(item,1,4);c.offset=.1;c.length-=.2;arrangement.selected=new Set([c.id]);});playlistVisible(true);const [clip]=voices(),was=JSON.stringify([clip.start,clip.offset,clip.length]);
   assert(!$('clipTune').disabled,'Tune is off');$('clipTune').click();const button=text=>[...$('dialogFoot').querySelectorAll('button')].find(b=>b.textContent===text),ready=()=>until(()=>!button('Keep').disabled,'the notes',15000),selects=()=>[...$('content').querySelectorAll('select')];await ready();
   // The song has no notes, so the key comes from the voice: A, C, E, A.
   assert(selects()[0].value==='9'&&selects()[1].value==='Minor','the key is '+selects().map(s=>s.value));
   const way=name=>[...$('content').querySelectorAll('.tuneWays button')].find(b=>b.textContent===name).click();assert([...$('content').querySelectorAll('.tuneWays button')].map(b=>b.textContent).join()==='As sung,Natural,Hard,Robot','the ways');way('As sung');assert(button('Keep').disabled&&!button('Voice alone').disabled,'as sung can be kept again');way('Hard');
   const heard=async id=>{const b=await library.load(id),pitch=finish(findPitch(b.getChannelData(0),b.sampleRate));return {b,cents:tune.map((n,k)=>{const f=Math.round((.2+(k+.5)*each)/FRAME);return Math.round(100*(noteOf(pitch[f])-n));})};};
   const before=await heard(clip.sampleId);assert(before.cents.every((v,k)=>Math.abs(v-off[k]*100)<4),'sung '+before.cents);
   press('Keep');await until(()=>voices()[0].takes?.length===2,'the new take',15000);
   const [now]=voices(),after=await heard(now.sampleId);assert(after.cents.every(v=>Math.abs(v)<4),'moved to '+after.cents);assert(after.b.length===before.b.length&&after.b.numberOfChannels===2,'another length');assert(JSON.stringify([now.start,now.offset,now.length])===was&&now.takes[0]===item.id&&now.name==='Voice 7 · Take 2 · Tuned','the clip '+JSON.stringify(now));
   const l=after.b.getChannelData(0),r=after.b.getChannelData(1);assert(Math.max(...[.4,.9,1.6].map(t=>Math.abs(l[Math.round(t*rate)]*.5-r[Math.round(t*rate)])))<1e-3,'the sides moved apart');
   // Once more: it begins with what was sung, not with what was moved already.
   assert(sungOne(now)===item.id,'it would correct the correction');tuneWindow(now);await ready();$('dialog').close();travelHistory(false);assert(!voices()[0].takes&&voices()[0].sampleId===item.id,'Undo');
   // Silence says so, and nothing can be kept.
   const none=await library.add(new Blob(voiceFile(new Float32Array(rate),rate),{type:'audio/wav'}),{name:'Voice 8',folder:limits.VOICE_FOLDER,tags:['mic'],licence:'own'});await library.load(none.id);editPlaylist('Place',()=>{voices()[0].sampleId=none.id;});tuneWindow(voices()[0]);await until(()=>/is silent/.test($('dialog').textContent),'silence');assert(button('Keep').disabled&&button('With the beat').disabled,'silence can be kept');$('dialog').close();
   // Only noise: Natural and Hard have nothing to move and say why. Robot works all the same.
   let seed=9;const hiss=Float32Array.from({length:rate},()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32-.5)*.2),noise=await library.add(new Blob(voiceFile(hiss,rate),{type:'audio/wav'}),{name:'Voice 9',folder:limits.VOICE_FOLDER,tags:['mic'],licence:'own'});await library.load(noise.id);editPlaylist('Place',()=>{voices()[0].sampleId=noise.id;});tuneWindow(voices()[0]);
   await until(()=>/can’t hear a clear voice here. Try closer to the microphone/.test($('dialog').textContent),'noise');way('Hard');assert(button('Keep').disabled,'noise can be tuned');way('Robot');assert(!button('Keep').disabled&&/Robot works all the same/.test($('dialog').textContent),'Robot refuses noise');$('dialog').close();
  });
  await test('Clankbox 1.7 · live · Tune plays the voice round and round, alone or with the beat, goes on when the setting changes, and touches nothing in the song',async()=>{
   const {ctx}=engine,rate=ctx.sampleRate,sound=new Float32Array(Math.round(2.4*rate));let phase=0;for(let i=0;i<sound.length;i++){const t=i/rate;phase+=hzOf(47.6+Math.sin(4*t))/rate;let v=0;for(let h=1;h<9;h++)v+=Math.sin(2*Math.PI*phase*h)/h;sound[i]=v*.2*Math.min(1,t*40,(2.4-t)*40);}
   // A song with chords, in the pattern that is open, and not in its Timeline mode.
   forgetVoice();await song(p=>{const c=p.channels[0];p.mode='pat';p.patterns[0].tracks[c.id][0].on=true;});
   const item=await library.add(new Blob(voiceFile(sound,rate),{type:'audio/wav'}),{name:'Voice 10',folder:limits.VOICE_FOLDER,tags:['mic'],licence:'own'});await library.load(item.id);editPlaylist('Place',()=>{const c=placeAudio(item,1,20);arrangement.selected=new Set([c.id]);});playlistVisible(true);markClean();
   const was=JSON.stringify(Project),past=Project.history.past.length,[clip]=voices(),button=text=>[...$('dialogFoot').querySelectorAll('button')].find(b=>b.textContent===text),on=text=>button(text).classList.contains('on'),way=name=>[...$('content').querySelectorAll('.tuneWays button')].find(b=>b.textContent===name).click();
   const mine=()=>[...engine.voices].filter(v=>v.clipId===clip.id&&!v.cancelled&&v.end>ctx.currentTime),others=()=>[...engine.voices].filter(v=>v.clipId!==clip.id&&!v.cancelled&&v.end>ctx.currentTime);
   tuneWindow(clip);await until(()=>!button('Voice alone').disabled,'the notes',15000);way('Hard');press('Voice alone');await until(()=>on('Voice alone')&&mine().length,'the voice alone',15000);
   assert(engine.frames.origin===16&&engine.frames.length===32,'whole bars: '+[engine.frames.origin,engine.frames.length]);const anchor=engine.anchor,step=engine.stepSeconds;await until(()=>engine.at(ctx.currentTime)>6,'the voice');assert(!others().length,'the beat plays along');
   // Another way while it plays: the same beat goes on, and the voice is another one at the same place.
   const first=mine()[0].clipVersion;way('Robot');await until(()=>mine().some(v=>v.clipVersion!==first),'Robot',15000);assert(engine.playing&&Math.abs(engine.anchor-anchor)<.002,'it began anew: '+(engine.anchor-anchor));
   press('With the beat');await until(()=>on('With the beat')&&!on('Voice alone'),'with the beat');await until(()=>others().length,'the beat',4000);assert(Math.abs(engine.anchor-anchor)<.002,'the beat jumped');
   way('As sung');await until(()=>engine.phaseAt(ctx.currentTime)>34,'the second round',8000);assert(engine.playing&&on('With the beat'),'it stopped at the end');await until(()=>mine().length,'the voice in the second round',4000);
   press('With the beat');assert(!engine.playing&&!on('With the beat'),'it goes on');engine.refreshFrames();assert(!engine.frames.clips,'the round is still there');
   press('Voice alone');await until(()=>engine.playing,'once more',8000);$('dialog').close();await until(()=>!engine.playing,'the end with the window',500);
   assert(JSON.stringify(Project)===was&&Project.history.past.length===past,'listening changed the song');engine.play();await until(()=>others().length,'the pattern');assert(!mine().length&&engine.frames.length===Project.patterns[0].length,'the song plays as before');engine.halt();
  });
  await test('Clankbox 1.8 · live · a recording whose page was closed is offered on return, with every second of it, and lies where it was sung',async()=>{
   for(const r of await unfinished())await forget(r.id);forgetVoice();settings(same('cable',0));await song();await start();const beat=engine.countEnd;click(beat+.25,beat+1.5);await until(()=>engine.ctx.currentTime>beat+2.4,'singing');
   assert(!(await unfinished()).length,'a recording that is still running is offered');const before=made().length;await endVoice(true,true);engine.halt();assert(!voices().length&&made().length===before&&!voiceRecording(),'closing keeps it twice');
   const copies=async(n,what)=>{for(let i=0;i<60;i++){if((await unfinished()).length===n)return;await nap(50);}throw Error(what);};await copies(1,'no copy');const [left]=await unfinished();assert(left.parts.length>=2&&left.about.song==='Voice','parts '+left.parts.length+' of '+left.about.song);
   await offerUnfinished();assert($('dialog').open&&/A recording from before/.test($('dialogTitle').textContent)&&/0:0[345]/.test($('content').textContent)&&/into the Timeline/.test($('content').textContent),$('dialog').textContent);
   $('dialog').close();assert((await unfinished()).length===1,'closing the window threw it away');await offerUnfinished();press('Keep');await until(()=>voices().length&&!$('dialog').open,'the clip');
   const at=await places(voices()[0]);assert(at.length===2&&Math.abs(at[0]-.25)<.12&&Math.abs(at[1]-at[0]-1.25)<.0002,'it lies at '+at);await copies(0,'the copy stays');
   // In another song it only goes into the Browser. Throw away throws away.
   const again=writeDown({kind:'voice',rate:48000,song:'Another',began:0,beat:0,step:0,late:0,stepSeconds:.1,track:0});again.add(new Float32Array(48000).fill(.1));await again.leave();const n=voices().length;await offerUnfinished();assert(!/Timeline/.test($('content').textContent),'another song');press('Keep');await until(()=>!$('dialog').open,'the sound');assert(voices().length===n&&made().length===before+2,'it lies in the wrong song');
   const third=writeDown({kind:'voice',rate:48000,song:'Voice',began:0,beat:0,step:0,late:0,stepSeconds:.1,track:0});third.add(new Float32Array(48000));await third.leave();await offerUnfinished();press('Throw away');await until(()=>!$('dialog').open,'the end');assert(!(await unfinished()).length&&made().length===before+2,'thrown away and still there');
   // One that ends as it should leaves nothing behind, and neither does Discard.
   for(const end of [()=>$('stop').click(),()=>$('micDiscard').click()]){await start();await until(()=>engine.ctx.currentTime>engine.countEnd+1.2,'a moment');end();await ended();await copies(0,'a copy stays behind');if(engine.playing)engine.halt();}
  });
  await test('Clankbox 1.6 · live · the voice asks once about headphones, offers a beat for an empty Timeline, says why it cannot, and Discard keeps nothing',async()=>{
   forgetVoice();await song(()=>{},false);asked=[];$('voice').click();await until(()=>$('dialog').open,'the question');assert(/Headphones/.test($('dialogTitle').textContent)&&!asked.length,'the microphone was asked before the question');press('With a cable');
   await until(()=>/Timeline is empty/.test($('dialogTitle').textContent),'the empty Timeline');press('Put my beat there');await until(()=>voiceRecording()&&!$('micStop').disabled,'the start');assert(Project.playlist.clips.length===8&&Project.mode==='song','the beat: '+Project.playlist.clips.length);
   const before=made().length;await until(()=>engine.ctx.currentTime>engine.countEnd+.5,'a moment');$('micDiscard').click();await ended();assert(!voices().length&&made().length===before&&$('micPanel').hidden,'Discard kept something');engine.halt();
   // Too short, and Space ends it instead of pausing the song.
   $('voice').click();await until(()=>voiceRecording()&&!$('micStop').disabled,'the start without questions');document.body.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',key:' ',bubbles:true,cancelable:true}));await ended();assert(!voices().length&&/too short/.test($('toast').textContent),'too short: '+$('toast').textContent);
   for(const [name,words] of [['NotAllowedError',/not allowed/],['NotFoundError',/No microphone/]]){refuse=name;$('toast').hidden=true;$('voice').click();await until(()=>!voiceRecording()&&!$('toast').hidden,'an answer');assert(words.test($('toast').textContent),name+': '+$('toast').textContent);assert($('micPanel').hidden&&!$('voice').disabled&&!engine.playing,name+' leaves something on');}
  });
 }finally{refuse=null;if(own)Object.defineProperty(navigator,'mediaDevices',own);else delete navigator.mediaDevices;forgetVoice();if(engine.playing)engine.halt();for(const i of made())await library.remove(i.id).catch(()=>{});await loadDocument(toDocument(createProject(true),'Afterwards',[]));if($('dialog').open)$('dialog').close();markClean();}
}
