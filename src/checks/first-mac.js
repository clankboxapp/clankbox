// What the first tester on a real Mac stumbled over: Cmd and Ctrl in the Piano Roll and the Timeline, a clip that seems
// stuck, and the tool that moves the view. And two exports of a beat that are the same.
import {calm} from './calm.js';
import {MIDI_MAX} from '../core/limits.js';
import {Project,createProject,makeChannel,makePattern,newId,newStep,patternClip,pianoNote,stateMark,toDocument} from '../core/project.js';
import {effectTarget} from '../core/automation.js';
import {validateDocument} from '../core/validation.js';
import {starter} from '../core/starter.js';
import {renderAudio} from '../engine/export.js';
import {$,erases,keyNames} from '../ui/dom.js';
import {arrangement,plTool,plX,plY,playlistVisible,songCanvas,songX,songY,zoomSong} from '../ui/playlist.js';
import {openRoll,pitchScroll,roll,rollTool,timeScroll} from '../ui/piano-roll.js';
import {showDock} from '../ui/dock.js';
import {commitEdit,travelHistory} from '../ui/history.js';
import {projectDocument} from '../ui/projects.js';

export async function firstMacChecks({test,assert,nap,loadDocument}){
 const steps=()=>Project.history.past.length,load=p=>loadDocument(toDocument(p,'Mac',[]));
 async function mouse(canvas,from,to,options={}){
  const r=canvas.getBoundingClientRect(),send=(type,at,buttons)=>canvas.dispatchEvent(new PointerEvent(type,{clientX:r.left+at[0],clientY:r.top+at[1],button:0,pointerId:7,bubbles:true,cancelable:true,...options,buttons}));
  canvas.setPointerCapture=()=>{};const down=options.button===2?2:1;send('pointerdown',from,down);for(let i=1;i<=6;i++)send('pointermove',[0,1].map(k=>from[k]+(to[k]-from[k])*i/6),down);send('pointerup',to,0);await nap(30);
 }
 // The page believes that it runs on this kind of computer.
 async function on(platform,run){Object.defineProperty(navigator,'platform',{configurable:true,get:()=>platform});try{await run();}finally{delete navigator.platform;}}
 const quiet=()=>{$('toast').hidden=true;$('toast').textContent='';};
 try{
  await test('Clankbox 2.0 · on a Mac, Cmd-drag and Ctrl-drag copy notes, and a Ctrl-click never erases one',async()=>{
   const p=createProject(true),c=p.channels.at(-1);p.patterns[0].notes[c.id]=[pianoNote(60,2,2)];
   const canvas=$('pianoCanvas'),spot=()=>[roll.gutter+3*roll.step-timeScroll.scrollLeft,roll.ruler+(MIDI_MAX-60+.5)*roll.h-pitchScroll.scrollTop],notes=()=>Project.patterns[0].notes[c.id];
   const fresh=async()=>{await load(p);openRoll(Project.channels.at(-1));rollTool('draw');await nap(60);timeScroll.scrollLeft=0;pitchScroll.scrollTop=(MIDI_MAX-60)*roll.h-120;await nap(40);return spot();};
   for(const [platform,options,want] of [['MacIntel',{metaKey:true},2],['MacIntel',{ctrlKey:true},2],['MacIntel',{ctrlKey:true,button:2},2],['Win32',{ctrlKey:true},2],['Win32',{metaKey:true},2]])await on(platform,async()=>{
    const at=await fresh();await mouse(canvas,at,[at[0]+5*roll.step,at[1]],options);assert(notes().length===want&&notes().some(n=>n.start===2)&&notes().some(n=>n.start===7),platform+' '+JSON.stringify(options)+': '+JSON.stringify(notes().map(n=>n.start)));
   });
   await on('MacIntel',async()=>{for(const button of [0,2]){const at=await fresh(),before=steps();await mouse(canvas,at,at,{ctrlKey:true,button});assert(notes().length===1&&steps()===before,'a Ctrl-click with button '+button+' leaves '+notes().length);}});
   // A right click is one, on every computer.
   for(const platform of ['MacIntel','Win32'])await on(platform,async()=>{const at=await fresh();await mouse(canvas,at,at,{button:2});assert(!notes().length,'a right click on '+platform+' erased nothing');});
   await on('Win32',async()=>{assert(erases({button:2,ctrlKey:true})&&keyNames('Ctrl-drag')==='Ctrl-drag','Windows changed');});
  });
  await test('Clankbox 2.0 · on a Mac, the page says Cmd where it says Ctrl elsewhere',async()=>{
   await on('MacIntel',async()=>{
    assert(keyNames('Ctrl / Cmd + S')==='Cmd + S'&&keyNames('Press Ctrl+A.')==='Press Cmd+A.',keyNames('Ctrl / Cmd + S'));
    for(const t of ['draw','select'])rollTool(t),assert(/Cmd-drag/.test($('rollTip').textContent)&&!/Ctrl/.test($('rollTip').textContent),$('rollTip').textContent);
    for(const t of ['Draw','Select'])plTool(t),assert(/Cmd/.test($('plHint').textContent)&&!/Ctrl/.test($('plHint').textContent),$('plHint').textContent);
   });
   plTool('Draw');rollTool('draw');assert(/Ctrl-drag/.test($('rollTip').textContent)&&/Shift-drag/.test($('rollTip').textContent),$('rollTip').textContent);
   rollTool('paint');assert(/Shift-drag/.test($('rollTip').textContent),'Paint does not name the box');rollTool('draw');
  });
  await test('Clankbox 2.0 · a clip that did not follow the mouse says why, Alt moves it freely, and the song can still be saved',async()=>{
   const sound=starter.get('factory:1:mist'),p=createProject(true),far=8*16;
   p.playlist.clips=[patternClip(p.patterns[0],0,far),
    {id:newId(),type:'audio',track:1,start:far,offset:0,length:sound.duration,sampleId:sound.id,name:'x',syncTempo:false,sourceBpm:120},
    {id:newId(),type:'automation',track:2,start:far,length:16,target:effectTarget(p.master.slots.find(Boolean),'mix'),offset:0,name:'x',points:[{step:0,value:.2,curve:'linear'},{step:16,value:.8,curve:'linear'}]}];
   await load(p);commitEdit('The sound joins the list of the song');showDock({mode:'single',first:'arrange',active:'arrange'});playlistVisible(true);zoomSong(2);$('clipSnap').value='bar';await nap(60);
   const at=row=>{plX.scrollLeft=arrangement.px*(far-10);plY.scrollTop=0;return [songX(far)+12,songY(row)+arrangement.h/2];},start=row=>Project.playlist.clips.find(c=>c.track===row).start,said=()=>$('toast').hidden?'':$('toast').textContent;
   for(const tool of ['Draw','Select'])for(const row of [0,1,2]){
    plTool(tool);quiet();let from=at(row);await nap(30);from=at(row);const before=steps(),mark=stateMark(),px=arrangement.px,was=JSON.stringify(Project.playlist.clips[row]);
    await mouse(songCanvas,from,[from[0]+5.3*px,from[1]]);assert(start(row)===far&&steps()===before&&stateMark()===mark,tool+' '+row+': a short drag changed something, start '+(start(row)-far)+', '+JSON.stringify(Project.history.past.at(-1)?.label)+', '+was+' became '+JSON.stringify(Project.playlist.clips[row]));
    assert(said().startsWith('Snap is on Bar. Hold Alt to move freely, or choose a smaller Snap.'),tool+' '+row+' says: '+said());
    quiet();await mouse(songCanvas,from,[from[0]+5.3*px,from[1]],{altKey:true});const now=start(row);
    assert(row?Math.abs(now-far-5.3)<.2&&now%1:now===far+5,tool+' '+row+' with Alt: '+(now-far));assert(!said()&&steps()===before+1,tool+' '+row+' with Alt: '+said()+', steps '+(steps()-before));validateDocument(projectDocument());
    // Back by a whole bar and more: it follows, so nobody has to say anything.
    quiet();Project.playlist.clips.find(c=>c.track===row).start=far;await mouse(songCanvas,from,[from[0]+17*px,from[1]]);assert(start(row)===far+16&&!said(),tool+' '+row+', a bar: '+(start(row)-far)+' '+said());Project.playlist.clips.find(c=>c.track===row).start=far;commitEdit('Back');
   }
   // A click is not a drag.
   quiet();const from=at(0);await mouse(songCanvas,from,from);assert(!said(),'a click says '+said());
   await on('MacIntel',async()=>{const spot=at(2),n=Project.playlist.clips.length;await mouse(songCanvas,spot,spot,{button:2,ctrlKey:true});assert(Project.playlist.clips.length===n,'a Ctrl-click on a Mac erased a clip');});
  });
  await test('Clankbox 2.0 · Paint moves the notes that are selected, and paints over all others as before',async()=>{
   const p=createProject(true),c=p.channels.at(-1);p.patterns[0].notes[c.id]=[];await load(p);openRoll(Project.channels.at(-1));rollTool('paint');$('noteSnap').value='1';$('chord').value='Single';roll.lastLength=null;await nap(60);
   const canvas=$('pianoCanvas'),spot=(t,key=60)=>[roll.gutter+t*roll.step-timeScroll.scrollLeft,roll.ruler+(MIDI_MAX-key+.5)*roll.h-pitchScroll.scrollTop],list=()=>Project.patterns[0].notes[c.id].filter(n=>n.start<16).map(n=>n.start+':'+n.key).sort().join(' '),see=(got,want,what)=>assert(got===want,what+': '+got+' instead of '+want);
   timeScroll.scrollLeft=0;pitchScroll.scrollTop=(MIDI_MAX-60)*roll.h-160;await nap(40);
   const point=async at=>{const r=canvas.getBoundingClientRect();canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:r.left+at[0],clientY:r.top+at[1],buttons:0,bubbles:true}));await nap(5);return canvas.style.cursor;};
   try{
    await mouse(canvas,spot(2.5),spot(5.5));const four='2:60 3:60 4:60 5:60';see(list(),four,'four painted');see(roll.selection.size,4,'selected');
    // One of the four, taken in the middle and right at its edge, where the other tools would change its length.
    for(const x of [3.5,3.97]){const before=steps();see(await point(spot(x)),'move','pointer on a selected note');await mouse(canvas,spot(x),spot(x,64));see(list(),'2:64 3:64 4:64 5:64','dragged up from '+x);assert(Project.patterns[0].notes[c.id].every(n=>n.length===1),'a length changed');see(steps(),before+1,'steps of Undo');travelHistory(false);await nap(30);see(list(),four,'one Undo');roll.selection=new Set(Project.patterns[0].notes[c.id].map(n=>n.id));}
    await mouse(canvas,spot(2.5),spot(4.5,62));see(list(),'4:62 5:62 6:62 7:62','to the side as well');travelHistory(false);await nap(30);
    // A click on a selected note changes nothing.
    roll.selection=new Set(Project.patterns[0].notes[c.id].map(n=>n.id));const still=steps();await mouse(canvas,spot(3.5),spot(3.5));see(list(),four,'a click');see(steps(),still,'steps after a click');
    // Nothing is selected: the same stroke paints, over what is there and on.
    roll.selection=new Set();see(await point(spot(2.5)),'crosshair','pointer on another note');await mouse(canvas,spot(2.5),spot(8.5));see(list(),four+' 6:60 7:60 8:60','painted over');
    // With Ctrl the selection is copied, as with the other tools.
    roll.selection=new Set([Project.patterns[0].notes[c.id].find(n=>n.start===8).id]);await mouse(canvas,spot(8.5),spot(8.5,67),{ctrlKey:true});see(list(),four+' 6:60 7:60 8:60 8:67','copied');
    const tip=$('rollTip');assert(tip.scrollWidth<=tip.clientWidth+1,'the tip line is '+tip.scrollWidth+' of '+tip.clientWidth);
   }finally{$('noteSnap').value='line';rollTool('draw');roll.lastLength=null;}
  });
  await test('Clankbox 2.0 · the tool that moves the view is called Hand, in both screens',async()=>{
   for(const id of ['clipMove','moveNotes'])assert($(id).textContent.trim()==='Hand'&&$(id).title==='Move the view (V)',id+': '+$(id).textContent+', '+$(id).title);
  });
  await test('Clankbox 2.0 · a beat with kicks is the same in every export, down to the end of the last one',async()=>{
   const p=createProject(true),kick=makeChannel('kick');p.channels=[kick];p.patterns=[makePattern('Kicks',[kick],64)];p.pattern=p.patterns[0].id;p.tempo=133;for(let i=0;i<64;i+=i%3?1:2)p.patterns[0].tracks[kick.id][i]={...newStep(),on:true};p.playlist.clips=[patternClip(p.patterns[0],0,0)];await load(p);
   const hear=async()=>(await renderAudio('pattern')).getChannelData(0).slice(),first=await hear();let most=0,loud=0;for(const v of first)loud=Math.max(loud,Math.abs(v));assert(loud>.05,'silent');
   for(let n=0;n<6;n++){const d=await hear();assert(d.length===first.length,'length');for(let i=0;i<d.length;i++)most=Math.max(most,Math.abs(d[i]-first[i]));}
   assert(most<1e-6,'two exports differ by '+most);
  });
 }finally{plTool('Draw');rollTool('draw');quiet();await load(createProject(true));showDock({mode:'single',first:'rack',active:'rack'});await calm(5);}
}
