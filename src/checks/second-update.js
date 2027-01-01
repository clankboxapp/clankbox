// Clankbox 1.0.2: notes of the owner and of a first-time tester on 1.0.1.
// ship.mjs moves a real mouse on the Timeline and in the Piano Roll of the shipped page.
import {calm} from './calm.js';
import {MIDI_MAX,TAIL_SECONDS,TAIL_SILENCE} from '../core/limits.js';
import {Project,createProject,makeFx,makePattern,patternClip,pianoNote,stateMark,toDocument} from '../core/project.js';
import {$} from '../ui/dom.js';
import {shippedPage} from './shipped-page.js';
import {createAutomation} from '../ui/automation.js';
import {showDock} from '../ui/dock.js';
import {commitEdit,travelHistory} from '../ui/history.js';
import {arrangement,deleteClips,drawPlaylist,duplicateClips,editPlaylist,layoutPlaylist,plTool,plX,plY,playlistVisible,setRegion,songCanvas,songX,songY,zoomSong} from '../ui/playlist.js';
import {openRoll,pitchScroll,roll,timeScroll} from '../ui/piano-roll.js';
import {held} from '../ui/dock.js';
import {heldInputs} from '../ui/live.js';
import {AutomationPlayback} from '../engine/automation-playback.js';
import {encodeWav,renderAudio,renderSeconds,untilSilent} from '../engine/export.js';
import {exportPanel} from '../ui/export.js';
import {autosave,openRequested,projectKey,rendering,sessionName} from '../ui/projects.js';
import {library} from '../storage/library.js';
import {songMaker} from './wrong-sound.js';
import {convertSteps,gateTake} from '../ui/steps-or-notes.js';
import {addChannel,removeChannel,selectChannel} from '../ui/rack.js';
import {channelFX,mixView,mixerVisible,putEffect,selectStrip} from '../ui/mixer.js';
import {setTempo} from '../ui/transport.js';

export async function secondUpdateChecks({test,assert,until,nap,loadDocument}){
 const load=async(p,name='Update')=>{await loadDocument(toDocument(p,name,[]));if($('dialog').open)$('dialog').close();$('toast').hidden=true;};
 await test('Clankbox 1.0.2 · the Timeline fits when a song opens and with Fit, and no edit moves or zooms it',async()=>{
  const view=()=>[arrangement.px,plX.scrollLeft,plY.scrollTop].map(v=>+v.toFixed(3)).join(' '),room=$('plView');
  const song=(bars,long=64)=>{const p=createProject(true),q=makePattern('Long',p.channels,long);p.patterns.push(q);p.playlist.clips=Array.from({length:bars},(_,i)=>patternClip(p.patterns[0],0,i*16));p.playlist.region=[0,bars*16];return p;};
  const width=async w=>{room.style.maxWidth=w?w+'px':'';await calm(80);assert(!w||Math.abs(room.clientWidth-w)<3,'the view is '+room.clientWidth+' wide and not '+w);};
  try{
   showDock({mode:'single',first:'arrange',active:'arrange'});playlistVisible(true);await load(song(4));await nap(60);const opened=arrangement.px;
   await load(song(8));await calm(60);assert(Math.abs(arrangement.px-opened/2)<.3,'a longer song is not fitted when it opens: '+opened+' and '+arrangement.px);
   const pl=Project.playlist,far=()=>patternClip(Project.patterns[1],3,40*16);
   // As fitted, and then where someone has zoomed and scrolled to.
   for(const place of ['fitted','zoomed']){
    if(place==='zoomed'){zoomSong(2.2);plX.scrollLeft=140;plY.scrollTop=60;await calm(40);assert(plX.scrollLeft===140&&plY.scrollTop===60,'it does not scroll');}
    const before=view(),edits={
     'a clip beyond the end':()=>editPlaylist('Paint pattern clips',()=>pl.clips.push(far())),Undo:()=>travelHistory(false),Redo:()=>travelHistory(true),
     'copies at the end':()=>{arrangement.selected=new Set([pl.clips.at(-1).id]);duplicateClips();},'deleting the end':()=>{deleteClips();},
     'automation beyond the view':()=>{arrangement.caret=70*16;createAutomation({kind:'strip',id:0,key:'volume'});},
     'a loop region':()=>setRegion(0,90*16),'a longer pattern':()=>{for(const b of $('lengths').children)if(b.textContent==='256')b.click();},
     tempo:()=>setTempo(97),'the time signature':()=>{const s=$('signature');s.value='7/8';if(s.value)s.dispatchEvent(new Event('change',{bubbles:true}));},
     mute:()=>editPlaylist('Mute',()=>{pl.tracks[1].mute=!pl.tracks[1].mute;}),
     'what a recording writes':()=>{pl.clips.push({...far(),start:80*16});commitEdit('Record');layoutPlaylist();},'the Beat Grid and back':()=>{playlistVisible(false);playlistVisible(true);}
    };
    for(const [name,edit] of Object.entries(edits)){edit();if($('dialog').open)$('dialog').close();await calm(40);assert(view()===before,place+', '+name+': '+before+' became '+view());}
    // A new size keeps it too, once something was edited.
    await width(700);assert(view()===before,place+', a resize after an edit: '+view());await width(0);assert(view()===before,place+', back: '+view());
    for(let i=0;i<20;i++)travelHistory(false);await calm(40);assert(view()===before,place+', all undone: '+view());
   }
   $('plFit').click();await nap(60);const fit=arrangement.px;assert(plX.scrollLeft===0&&Math.abs(fit-opened/2)<.5,'Fit: '+view());
   // Nothing touched since: a new size fits again. Zoomed or scrolled: it does not.
   await width(600);assert(arrangement.px<fit*.8,'a resize does not fit an untouched view');await width(0);assert(Math.abs(arrangement.px-fit)<.01,'back to '+arrangement.px);
   zoomSong(1.25);const zoomed=view();await width(600);assert(view()===zoomed,'zoomed: '+view());await width(0);
   $('plFit').click();await nap(40);plX.scrollLeft=30;await nap(40);const moved=view();await width(600);assert(view()===moved,'scrolled: '+view());await width(0);
   await load(song(4));await calm(60);assert(Math.abs(arrangement.px-opened)<.01&&!plX.scrollLeft,'the next song: '+view());
   // A clip that lands outside the view says where it is.
   arrangement.caret=30*16;createAutomation({kind:'strip',id:0,key:'volume'});assert(/Bar 31 on Track \d+, outside the view/.test($('toast').textContent),'it said '+$('toast').textContent);
  }finally{await width(0);plTool('Draw');await load(createProject(true));showDock({mode:'single',first:'rack',active:'rack'});}
 });
 await test('Clankbox 1.0.2 · with the Move tool the tools of both screens still stand in one line at 1366',()=>shippedPage(until,async({at,size,box})=>{
  await size(1366,768);
  for(const [view,row,move] of [['viewRoll','.rollTools','moveNotes'],['viewPlaylist','.heading','clipMove']]){
   at(view).click();await size(1366,768);const line=at(move).closest(row),b=box(line),m=box(at(move));
   assert(b.height<45&&line.scrollWidth<=line.clientWidth+1,row+' is '+b.height+' high and '+line.scrollWidth+' of '+line.clientWidth+' wide');assert(m.width>=24&&m.right<=b.right&&at(move).title==='Move the view (V)'&&at(move).textContent==='Hand',move+' '+m.width);
  }
 }));
 const press=(name,box=$('dialog'))=>{const b=[...box.querySelectorAll('button')].find(b=>b.textContent.trim()===name);assert(b,'no button '+name+' in '+box.textContent.slice(0,80));b.click();};
 const pick=(box,i,value)=>{const s=box.querySelectorAll('select')[i];s.value=value;s.dispatchEvent(new Event('change'));};
 await test('Clankbox 1.0.2 · a song is exported until its echoes are silent, and None still gives the exact length',async()=>{
  const make=URL.createObjectURL,click=HTMLAnchorElement.prototype.click,picker=window.showSaveFilePicker;let file=null;
  const data=async blob=>new Uint8Array(await blob.arrayBuffer()),value=(a,i)=>(a[i]|a[i+1]<<8|a[i+2]<<16)<<8>>8;
  // Chrome itself renders a few samples of one song a last bit up or down from time to time, in 1.0.1 as well.
  const same=(a,b)=>{for(let i=44;i<a.length;i+=3)if(Math.abs(value(a,i)-value(b,i))>1)return false;return a.length===b.length;};
  window.showSaveFilePicker=undefined;URL.createObjectURL=blob=>{file=blob;return make.call(URL,blob);};HTMLAnchorElement.prototype.click=function(){};
  const box=$('content'),tail=()=>box.querySelectorAll('select')[2].value,note=()=>$('exportTail').hidden?'':$('exportTail').textContent;
  const wav=async()=>{file=null;press('Export WAV');await until(()=>file&&!rendering,'the WAV',30000);return data(file);};
  // One drum on the last step, with echoes that have a pause between them.
  const song=async values=>{const fx=values&&Object.assign(makeFx('delay'),{mix:.6});if(fx)Object.assign(fx.values,values);
   await songMaker(loadDocument)([{type:'rim',route:1,steps:[14]}],{size:16,slots:fx?{1:fx}:{},change:p=>{p.playlist.clips=[patternClip(p.patterns[0],0,0)];}});};
  try{
   await song({sync:'Free',time:700,feedback:.5});exportPanel();
   assert(tail()==='auto'&&/until it is silent/.test(note())&&$('exportLength').textContent==='0 min 2 s','it starts with '+tail()+', '+note()+', '+$('exportLength').textContent);
   const own=await wav(),said=note(),shown=$('exportLength').textContent,rate=engineRate(own),frames=(own.length-44)/6;
   pick(box,2,'0');assert(!note(),'None says '+note());const none=await wav();
   assert((none.length-44)/6===2*rate,'None is '+(none.length-44)/6/rate+' s');
   // The same song in front of the echoes, sample for sample.
   assert(same(own.subarray(0,none.length),none),'the song itself changed');
   const added=frames/rate-2;assert(added>2&&added<TAIL_SECONDS&&Math.abs(Number(said.match(/Added ([\d.]+) s/)?.[1])-added)<.06&&shown==='0 min '+Math.round(frames/rate*10)/10+' s',added+' s, and it says '+said+' '+shown);
   // Nothing audible is cut off: the same render with 12 seconds has only silence after it.
   const whole=await renderAudio('song',TAIL_SECONDS),cut=untilSilent(whole,2);let peak=0;for(const c of [0,1])for(const v of whole.getChannelData(c).subarray(cut.length))peak=Math.max(peak,Math.abs(v));
   assert(cut.length===frames&&peak<TAIL_SILENCE&&whole.length-cut.length>rate,'after it '+peak+', '+cut.length+' and '+frames);
   assert(same(await data(await encodeWav(await renderAudio('song'),24)),none),'None is not the plain render');
   // Another range has its exact length, until someone chooses. What was chosen stays.
   $('dialog').close();exportPanel();pick(box,0,'pattern');assert(tail()==='0'&&!note(),'a pattern: '+tail());pick(box,0,'region');assert(tail()==='0','a region: '+tail());pick(box,0,'song');assert(tail()==='auto','back to the song: '+tail());
   pick(box,2,'3');for(const r of ['pattern','song'])pick(box,0,r);assert(tail()==='3','the choice became '+tail());pick(box,2,'auto');pick(box,0,'pattern');assert(tail()==='auto','the choice became '+tail());$('dialog').close();
   // Echoes that hardly fade stop at 12 seconds. A song that ends silent gets nothing, and is the same file as with None.
   await song({sync:'Free',time:270,feedback:.92});exportPanel();assert((await wav()).length===44+6*14*rate&&note()==='Added 12 s at the end, the most there is.','long echoes: '+file.size+' '+note());$('dialog').close();
   await song(null);Project.patterns[0].tracks[Project.channels[0].id].forEach((s,i)=>{s.on=i===0;});exportPanel();const quiet=await wav(),told=note();pick(box,2,'0');assert(same(quiet,await wav())&&/Nothing added/.test(told),'a silent end: '+quiet.length+' '+told);
  }finally{$('dialog').close();window.showSaveFilePicker=picker;URL.createObjectURL=make;HTMLAnchorElement.prototype.click=click;await load(createProject(true));}
  function engineRate(bytes){return new DataView(bytes.buffer).getUint32(24,true);}
 });
 await test('Clankbox 1.0.2 · the first save of a song without a name asks for one, and Ctrl+S twice saves',async()=>{
  const ctrlS=()=>document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'s',code:'KeyS',ctrlKey:true,bubbles:true,cancelable:true}));
  const asks=()=>$('dialog').open&&$('dialogTitle').textContent==='Save in browser',field=()=>$('content').querySelector('input'),keys=[];
  const saved=async name=>{await until(()=>projectKey&&!$('dialog').open&&$('toast').textContent==='Saved '+name+' in this browser','saving '+name);if(!keys.includes(projectKey))keys.push(projectKey);const record=await library.read('projects',projectKey);assert(record?.doc.name===name&&sessionName===name,'it is stored as '+record?.doc.name);return record;};
  const fresh=async(name='Untitled')=>{$('toast').textContent='';await load(createProject(true),name);setTempo(131);};
  try{
   // The copy for Recover last session never asks.
   await fresh();await autosave(true);assert(!$('dialog').open&&(await library.read('sessions','last'))?.doc.name==='Untitled','the recovery copy');
   $('saveNow').click();assert(asks()&&field().value==='Untitled'&&document.activeElement===field()&&field().selectionStart===0&&field().selectionEnd===8,'no question with a marked name');assert(!projectKey,'saved before the answer');
   field().value='My first beat';field().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
   assert((await saved('My first beat')).doc.project.tempo===131,'another song');
   // It has a name now, and is not asked again.
   $('toast').textContent='';setTempo(99);ctrlS();assert(!$('dialog').open,'it asks again');await saved('My first beat');
   for(const typed of ['','Loop two']){await fresh();document.body.focus();ctrlS();assert(asks(),'Ctrl+S does not ask');if(typed)field().value=typed;ctrlS();await saved(typed||'Untitled');}
   // An empty name is no reason to lose the song. Cancel leaves it unsaved, and the next save asks again.
   await fresh();$('saveNow').click();field().value='  ';press('Save');await saved('Untitled');
   await fresh();$('saveNow').click();press('Cancel');assert(!projectKey&&$('saveNow').classList.contains('unsaved'),'Cancel');$('saveNow').click();assert(asks(),'no second question');$('dialog').close();
   // Over another window it saves at once and leaves that window alone.
   exportPanel();ctrlS();await until(()=>projectKey,'the save over a window');assert($('dialog').open&&$('dialogTitle').textContent==='Export audio & MIDI','the window went away');keys.push(projectKey);$('dialog').close();
   // The question about unsaved changes takes the name too. A song with a name saves at once.
   await fresh();openRequested(toDocument(createProject(true),'Next',[]));assert($('dialogTitle').textContent==='Unsaved changes'&&field()?.value==='Untitled','no name in the question');field().value='Left behind';press('Save');await until(()=>sessionName==='Next'&&!$('dialog').open,'the next song');
   const left=(await library.entries('projects')).find(([,r])=>r.doc.name==='Left behind');assert(left?.[1].doc.project.tempo===131,'the song left behind is not stored');keys.push(left[0]);
   await fresh('Named');$('saveNow').click();assert(!$('dialog').open,'a named song asks');await saved('Named');
  }finally{$('dialog').close();for(const key of keys)await library.write(['projects'],s=>{s('projects').delete(key);});await load(createProject(true));}
 });
 await test('Clankbox 1.0.2 · FX on a channel that shares its insert says so before an effect is added',async()=>{
  const line=()=>$('mixDetail').querySelector('.askFirst'),at=name=>Project.channels.find(c=>c.name===name);
  try{
   await load(createProject(true));mixerVisible(true);const kick=at('Kick'),route=kick.route,others=Project.channels.filter(c=>c!==kick&&c.route===route).map(c=>c.name);
   assert(route&&others.length,'the kick is alone on '+route);
   const mark=stateMark(),steps=()=>Project.history.past.length,was=steps();channelFX(kick);
   assert(line()&&others.slice(0,3).every(n=>line().textContent.includes(n))&&!line().textContent.includes('Kick')&&/An effect here changes (them|it) as well/.test(line().textContent),'it says '+line()?.textContent);
   assert([...line().querySelectorAll('button')].map(b=>b.textContent).join()==='Give this one its own track,Use for all of them','the buttons');
   assert(stateMark()===mark&&steps()===was,'opening FX changed the song');
   // One answer keeps the insert, and changes nothing. The other gives this channel one of its own, in one Undo step.
   press('Use for all of them',$('mixDetail'));assert(!line()&&mixView.id===route&&stateMark()===mark&&steps()===was,'Use for all of them changed something');
   putEffect(route,0,'delay');channelFX(kick);assert(line(),'the question is gone the next time');press('Give this one its own track',$('mixDetail'));
   assert(kick.route!==route&&mixView.id===kick.route&&!line()&&!Project.channels.some(c=>c!==kick&&c.route===kick.route),'the kick is on '+kick.route);
   assert(others.every(n=>at(n).route===route)&&steps()===was+2&&/now plays on .*, without the effects of /.test($('toast').textContent),'the others, '+(steps()-was)+' steps, '+$('toast').textContent);
   channelFX(kick);assert(!line(),'asked when it is alone');travelHistory(false);assert(at('Kick').route===route,'Undo leaves '+at('Kick').route);
   // An effect answers it too. A strip opened in the Mixer never asks.
   channelFX(at('Kick'));putEffect(route,1,'eq');assert(!line()&&$('mixDetail').querySelector('.sharedInsert'),'after an effect');selectStrip(0);selectStrip(route);assert(!line(),'without FX');
   // No insert is free: it says so and offers only what works.
   for(const s of Project.mixer)if(s.id<=16&&!s.slots.some(Boolean))s.slots[0]=makeFx('eq');channelFX(at('Kick'));assert(/No insert is free/.test(line().textContent)&&line().querySelectorAll('button').length===1,'none free: '+line().textContent);
   // The question does not stay for the next song. An older copy of this one has the same channels, here straight on Master.
   const copy=structuredClone(toDocument(Project,'Older copy',[]));for(const c of copy.project.channels)c.route=0;await loadDocument(copy);
   assert(mixView.visible&&mixView.id===0&&at('Kick').route===0&&!line(),'the next song asks: '+line()?.textContent);
  }finally{mixerVisible(false);await load(createProject(true));}
 });
 await test('Clankbox 1.0.2 · a row that turned into notes says how to get its boxes back, and has a button for it',async()=>{
  const song=async(steps=[0,4,8],type='tripleOsc')=>{await songMaker(loadDocument)([{type,steps},{type:'kick',steps:[0]}],{size:16});showDock({mode:'single',first:'rack',active:'rack'});await nap(40);return Project.channels[0];};
  const row=c=>$('row'+c.id),inRow=c=>row(c).querySelector('.boxesBack'),boxes=c=>[...row(c).querySelectorAll('.step')].map((b,i)=>b.classList.contains('active')?i:-1).filter(i=>i>=0).join(),offer=()=>$('toast').hidden?null:$('toast').querySelector('button');
  try{
   // A note drawn in the Piano Roll turns the steps of a sound into notes.
   let c=await song();selectChannel(c);openRoll(c);await nap(60);$('drawNotes').click();
   await mouse($('pianoCanvas'),[roll.gutter+12.4*roll.step-timeScroll.scrollLeft,roll.ruler+80],[roll.gutter+12.4*roll.step-timeScroll.scrollLeft,roll.ruler+80]);
   assert(/^3 steps became notes\./.test($('toast').textContent)&&offer()?.textContent==='Get the boxes back','the message: '+$('toast').textContent);
   // Back in the Beat Grid the row has the button, long after the message.
   $('toast').hidden=true;showDock({mode:'single',first:'rack',active:'rack'});await calm(60);assert(!boxes(c)&&inRow(c)?.textContent==='Get the boxes back','no button in the row');
   const b=inRow(c).getBoundingClientRect(),r=row(c).getBoundingClientRect();assert(b.width>60&&b.top>=r.top&&b.bottom<=r.bottom+1&&b.right<=innerWidth,'the button is outside its row');
   const n=row(c).querySelector('.noteBox').getBoundingClientRect();assert(b.top>=n.bottom&&n.height>=22,'the button covers the notes: '+[n.top,n.bottom,b.top].map(Math.round));
   const left=row(c).querySelector('.left').getBoundingClientRect();assert(Math.abs(left.height-r.height)<1,'notes show beside the names when the row is scrolled: '+left.height+' of '+r.height);
   assert(!inRow(Project.channels[1]),'a row with boxes has one too');
   inRow(c).click();if($('dialog').open)press('Convert anyway');await calm(40);assert(boxes(c)==='0,4,8,12'&&!inRow(c),'the boxes are '+boxes(c));
   travelHistory(false);await calm(40);assert(!boxes(c)&&inRow(Project.channels[0]),'Undo of that');travelHistory(false);await calm(40);assert(boxes(Project.channels[0])==='0,4,8'&&!inRow(Project.channels[0]),'Undo of both: '+boxes(Project.channels[0]));
   // Converted by hand, for a recording, and what the step graph says.
   c=await song();convertSteps(c,Project.patterns[0]);if($('dialog').open)press('Convert anyway');assert(offer(),'by hand');offer().click();if($('dialog').open)press('Convert anyway');await calm(40);assert(boxes(c)==='0,4,8','the message brings '+boxes(c));
   c=await song();gateTake(c,Project.patterns[0],()=>{});if($('dialog').open)press('Convert anyway');assert(offer()?.textContent==='Get the boxes back'&&inRow(c),'for a recording');
   $('toast').hidden=true;selectChannel(c);$('resetGraph').click();
   assert(/uses notes here/.test($('toast').textContent)&&offer(),'the step graph: '+$('toast').textContent);
   // Notes that were notes from the start get no button, nor does a song that was opened again.
   await loadDocument(toDocument(Project,'Again',[]));if($('dialog').open)$('dialog').close();await calm(40);assert(!document.querySelector('.boxesBack'),'in a song that was opened');
  }finally{await load(createProject(true));}
 });
 await test('Clankbox 1.0.2 · Save and Export keep their names at 1280 pixels, and the top bar is never too wide',()=>shippedPage(until,async({at,size,box,style})=>{
  const ids=['newProject','openProject','saveNow','saveFile','exportNow'],wrong=[];at('projectName').textContent='A very long name for a song, longer than its place';at('historyCount').textContent='200';at('micTime').textContent='0:12.3 of 2:00';
  for(const [width,names] of [[1920,ids],[1800,ids],[1530,ids],[1529,ids],[1501,ids],[1401,ids],[1366,ids],[1341,ids],[1321,ids],[1320,ids.slice(2)],[1290,ids.slice(2)],[1280,ids.slice(2)],[1200,ids.slice(2)],[1190,['saveNow','exportNow']],[1093,['saveNow','exportNow']],[1060,[]],[1024,[]]])for(const recording of [false,true]){
   at('micPanel').hidden=!recording;await size(width,768);const bar=at('newProject').closest('.topbar'),where=width+(recording?' recording':'');
   const named=ids.filter(id=>parseFloat(style(at(id)).fontSize)>10&&at(id).scrollWidth<=at(id).clientWidth+1);
   if(!recording&&named.join()!==names.join())wrong.push(where+' names '+named);if(bar.scrollWidth>bar.clientWidth)wrong.push(where+' is '+(bar.scrollWidth-bar.clientWidth)+' px too wide');
   for(const id of ids)if(!at(id).textContent.trim()||!at(id).title||box(at(id)).width<24)wrong.push(where+': '+id+' has no name or no room');
  }
  assert(!wrong.length,wrong.join(' | '));
 }));
 await test('Clankbox 1.0.2 · the clips of an open Timeline show every channel that was added, cloned, filled or deleted beside it',async()=>{
  const p=createProject(true),pat=p.patterns[0];for(const c of p.channels.slice(0,3))pat.tracks[c.id].forEach((s,i)=>{s.on=i%4===0;});p.playlist.clips=[patternClip(pat,0,0),patternClip(pat,1,16)];
  const read=()=>songCanvas.getContext('2d').getImageData(0,0,songCanvas.width,songCanvas.height).data.slice(),same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  try{
   await load(p);showDock({mode:'cols',first:'rack',second:'arrange',active:'rack'});playlistVisible(true);await nap(80);
   // A picture that is read is drawn a little differently from then on.
   for(let i=0;i<4;i++){drawPlaylist();read();}
   const edits={'Clone channel':()=>addChannel(Project.channels[0].type,Project.channels[0]),'steps in the row':()=>{const b=$('track'+Project.channels[4].id).querySelector('[data-i="6"]');b.dispatchEvent(new MouseEvent('click',{detail:0,bubbles:true}));},
    'Delete channel':()=>{removeChannel(Project.channels[1]);press('Delete channel');},'Add channel':()=>{addChannel('tripleOsc');if($('dialog').open)$('dialog').close();},Undo:()=>travelHistory(false),Redo:()=>travelHistory(true)};
   let last=read();
   for(const [name,edit] of Object.entries(edits)){edit();await nap(60);const shown=read();drawPlaylist();assert(same(shown,read()),name+': the Timeline shows old clips');if(!/Add|Undo|Redo/.test(name))assert(!same(shown,last),name+' changes no clip, so this proves nothing');last=shown;}
  }finally{await load(createProject(true));showDock({mode:'single',first:'rack',active:'rack'});}
 });
 await test('Clankbox 1.0.2 · U22 a change while an automation line rises or falls does not make it jump',async()=>{
  await load(createProject(true));const rate=48000,c=Project.channels[0],strip=Project.mixer[0];
  // A step lasts 0.1 s. The line runs over one second, and changes come at 0.4 s and 0.42 s, as two quick edits do.
  const render=async(target,from,to,changes)=>{
   const ctx=new OfflineAudioContext(1,rate,rate),source=new ConstantSourceNode(ctx),gain=new GainNode(ctx,{gain:0});source.connect(gain).connect(ctx.destination);source.start();
   const event={automation:{target,step:0,end:10,from,to}},spare=new GainNode(ctx);
   const engine={ctx,voices:new Set(),clock:step=>step*.1,warp:x=>x,frames:{length:10},events:[event],instruments:new Map(),buses:new Map([[c.id,{gain,pan:{pan:spare.gain},audible:true,outs:new Map(),wide:{gain:spare,pan:{pan:spare.gain}}}]]),
    mixer:{strips:Object.assign([],{[strip.id]:{fader:gain,pan:{pan:spare.gain},sends:[]}})}},play=new AutomationPlayback(engine,new WeakMap());
   play.dispatch(event.automation,0,0);for(const at of changes)play.chase(at*10,at,false,0);
   return (await ctx.startRendering()).getChannelData(0);
  };
  const volume={kind:'channel',pluginId:c.pluginId,id:c.id,key:'volume'},fader={kind:'strip',id:strip.id,key:'volume'};
  for(const [name,target,from,to] of [['a channel rises',volume,.1,.9],['a channel falls',volume,.9,.2],['a fader rises',fader,.2,.8],['a fader falls',fader,.9,.1]]){
   const [plain,once,twice]=await Promise.all([[],[.4],[.4,.42]].map(changes=>render(target,from,to,changes)));
   assert(Math.abs(plain[rate*.9]-plain[rate*.1])>.05,name+': the line does nothing');
   for(const [what,data] of [['one change',once],['two changes',twice]]){
    let most=0,where=0;for(let i=0;i<rate;i++){const d=Math.abs(data[i]-plain[i]);if(d>most){most=d;where=i;}}
    assert(most<.002,name+', '+what+': '+most.toFixed(4)+' away from its line at '+(where/rate).toFixed(3)+' s');
   }
  }
 });
 // One press of the mouse on a canvas, in its own pixels.
 async function mouse(canvas,from,to,options={},look=()=>{}){
  const old=canvas.setPointerCapture,r=canvas.getBoundingClientRect();canvas.setPointerCapture=()=>{};
  const send=(type,[x,y])=>canvas.dispatchEvent(new PointerEvent(type,{clientX:r.left+x,clientY:r.top+y,button:0,buttons:type==='pointerup'?0:1,pointerId:6,bubbles:true,cancelable:true,...options}));
  try{send('pointerdown',from);look('down');for(let i=1;i<=6;i++)send('pointermove',from.map((v,k)=>v+(to[k]-v)*i/6));look('moved');send('pointerup',to);await nap(40);}finally{canvas.setPointerCapture=old;}
 }
 const key=k=>document.body.dispatchEvent(new KeyboardEvent('keydown',{key:k,code:'Key'+k.toUpperCase(),bubbles:true,cancelable:true}));
 await test('Clankbox 1.0.2 · the middle button and the Move tool move the view of the Piano Roll and the Timeline and change nothing',async()=>{
  const p=createProject(true),c=p.channels.at(-1),note=pianoNote(60,3,4);p.patterns[0].notes[c.id]=[note];p.playlist.clips=[patternClip(p.patterns[0],1,32)];
  const canvas=$('pianoCanvas'),near=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<=1);
  try{
   await load(p);openRoll(Project.channels.at(-1));await nap(80);
   const notes=()=>Project.patterns[0].notes[c.id],noteBox=()=>[roll.gutter+3.5*roll.step-timeScroll.scrollLeft,roll.ruler+(MIDI_MAX-60+.5)*roll.h-pitchScroll.scrollTop];
   const rest=async()=>{timeScroll.scrollLeft=60;pitchScroll.scrollTop=(MIDI_MAX-60)*roll.h-100;await nap(40);return [timeScroll.scrollLeft,pitchScroll.scrollTop];};
   const at=()=>[timeScroll.scrollLeft,pitchScroll.scrollTop];
   // Down and to the left: later steps and higher keys.
   const drag=async(what,from,options)=>{
    const before=await rest(),mark=stateMark(),count=Project.history.past.length,chosen=[...roll.selection].join();let hand='';if(typeof from==='function')from=from();
    await mouse(canvas,from,[from[0]-90,from[1]+40],options,when=>{if(when==='moved')hand=canvas.style.cursor;});
    assert(near(at(),[before[0]+90,before[1]-40]),what+': the view went from '+before+' to '+at());assert(hand==='grabbing',what+': the pointer is '+hand);
    assert(stateMark()===mark&&Project.history.past.length===count&&[...roll.selection].join()===chosen&&notes().length===1,what+' changed the song or the selection');
   };
   for(const tool of ['draw','paint','select','erase','move']){
    $(tool+'Notes').click();assert(roll.tool===tool&&$(tool+'Notes').classList.contains('on'),'tool '+tool);
    await drag(tool+', middle button, empty place',[roll.gutter+400,roll.ruler+150],{button:1,buttons:4});await drag(tool+', middle button, a note',noteBox,{button:1,buttons:4});
   }
   assert(!held,'moving the view holds the pattern');
   const stop=new MouseEvent('mousedown',{button:1,bubbles:true,cancelable:true});canvas.dispatchEvent(stop);assert(stop.defaultPrevented,'the browser starts its own scrolling');
   await drag('Move, left button',[roll.gutter+400,roll.ruler+150]);await drag('Move, left button, a note',noteBox);await drag('Move with Ctrl',noteBox,{ctrlKey:true});await drag('Move with Shift',[roll.gutter+400,roll.ruler+150],{shiftKey:true});
   // A click with Move, with either button, changes nothing either.
   await rest();const mark=stateMark();await mouse(canvas,noteBox(),noteBox());await mouse(canvas,noteBox(),noteBox(),{button:2,buttons:2});assert(stateMark()===mark&&notes().length===1,'a click with Move changed the notes');
   // The keys at the left still sound, and the ruler still sets the place.
   let sounding=0;await mouse(canvas,[12,roll.ruler+120],[12,roll.ruler+121],{},when=>{if(when==='down')sounding=heldInputs.size;});assert(sounding===1&&!heldInputs.size,'a key with Move: '+sounding);
   await rest();const was=at();await mouse(canvas,[roll.gutter+5*roll.step-60,6],[roll.gutter+5*roll.step-60,6]);assert(Math.abs(roll.caret-5)<.3&&near(at(),was),'the ruler with Move: '+roll.caret);
   // V goes there and back. Draw still draws, and dragging still sets the length.
   $('drawNotes').click();key('v');assert(roll.tool==='move','V');key('v');assert(roll.tool==='draw','V back: '+roll.tool);
   await rest();const spot=[roll.gutter+9*roll.step-60+4,roll.ruler+60],place=at();await mouse(canvas,spot,[spot[0]+3*roll.step,spot[1]]);
   assert(notes().length===2&&Math.abs(notes()[1].length-4)<1.01&&notes()[1].length>2&&near(at(),place),'Draw: '+JSON.stringify(notes()));
   // The same tool in the Timeline, also on a clip.
   showDock({mode:'single',first:'arrange',active:'arrange'});playlistVisible(true);zoomSong(3);await nap(60);plTool('Select');key('v');assert(arrangement.tool==='Move'&&$('clipMove').classList.contains('on'),'V in the Timeline');
   for(const [what,from] of [['an empty place',()=>[400,260]],['a clip',()=>[songX(33),songY(1)+30]]]){
    plX.scrollLeft=80;plY.scrollTop=30;await nap(40);const mark=stateMark(),count=Project.history.past.length,start=from();
    await mouse(songCanvas,start,[start[0]-70,start[1]-20]);assert(near([plX.scrollLeft,plY.scrollTop],[150,50])&&stateMark()===mark&&Project.history.past.length===count&&!arrangement.box,'Timeline, '+what+': '+[plX.scrollLeft,plY.scrollTop]);
   }
   key('v');assert(arrangement.tool==='Select','V back in the Timeline');
  }finally{$('drawNotes').click();plTool('Draw');await load(createProject(true));showDock({mode:'single',first:'rack',active:'rack'});}
 });
}
