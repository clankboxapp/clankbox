// Clankbox on a phone, on the same song and the same engine. Sideways it has three pages, Drums, Melody and Song, see
// phone-pages.js. Upright it is a player. Where the phone does not turn its picture, the pages stand turned on the upright page.
import * as limits from '../core/limits.js';
import {blend,channelColors,colors,corners} from '../theme.js';
import {Project,barSize,createProject,makeChannel,patternById,patternClip} from '../core/project.js';
import {freeName} from '../core/free-name.js';
import {instrumentFor} from '../core/registry.js';
import {kitDrums} from '../core/kits.js';
import {channelState,inside} from '../core/steps-or-notes.js';
import {linksWork} from '../core/song-link.js';
import {library} from '../storage/library.js';
import {engine} from '../engine/audio-engine.js';
import {$,btn,canvas2d,el,toast,toggle} from './dom.js';
import {askName,confirmAction} from './controls.js';
import {activeColumn,activePattern,displayed,setHeld} from './dock.js';
import {renderRack} from './rack.js';
import {commitEdit,lastPlace,markPlaces,onRestore,travelHistory} from './history.js';
import {releaseInputs} from './live.js';
import {setTempo,startAudio} from './transport.js';
import {needsPrompt,loadDocument,projectDocument,projectKey,saveProject,sessionName,setSessionName,showProjectName} from './projects.js';
import {storageState,updateStorageNotice} from './storage.js';
import {songSeek} from './playlist.js';
import {linkWaiting,showOnStart} from './song-link.js';
import {meetingWaits,meetingsWork,toComputer} from './meet.js';
import {backToWork,buildPages,canLook,clickBeside,closeBeside,closeOld,closeSheet,drawPages,editPlace,go,keepWork,lookCloser,lookingClose,newSong,openSheet,playWhat,pressing,refreshTour,settingsOf,showsNow,slider,surpriseMe,songPage,startAt,told,touring} from './phone-pages.js';
import {safe} from './browser.js';
import {endVoice,voiceLine,voiceSettings} from './voice.js';

const TURN='Turn your phone to make beats',LIGHTS=12,GLOW=1400,KEEP=1500;
let on=false,dirty=true,wide=false,turned=false,lightBar=0;
export const onPhone=()=>on;
export const turnedPage=()=>turned;
// Something of the song or the transport is different. Drawn with the next picture.
export const touchPhone=()=>{dirty=true;};
export const redraw=touchPhone;
const small=matchMedia('(pointer:coarse)');
const wanted=()=>small.matches&&(innerWidth<600||Math.min(screen.width,screen.height)<600);
const pattern=()=>patternById(displayed);
// On Drums and Melody the part on the screen repeats, whatever the song does.
export const keepsView=()=>on&&wide&&!songPage();
export const followsSong=()=>on&&(!wide||songPage());
export function workOn(){if(wide)playWhat();}

/* Songs save themselves */
// Drums and Melody repeat one part, and that is only the view of the phone. A saved or sent song says what it said when it came.
let came=null;
const itself=()=>({mode:came.mode,loop:came.loop,pattern:patternById(came.pattern)?came.pattern:Project.pattern});
export const asItCame=project=>on&&came&&songOf===Project.history?{...project,...itself()}:project;
export const nowSong=()=>{if(came)came.mode='song';};
function leaveView(){
 if(!came||songOf!==Project.history)return;
 const back=itself();if(back.mode==='song')playWhat(true);if(back.mode==='song'||!engine.playing)Object.assign(Project,back);songOf=null;
}
let songOf=null,kept=null,keeping=null,opened=null,failed=false,blank=null;
const newest=()=>Project.history.past.at(-1)??null;
// A song that came with a link: change one thing and send it back. Until it is sent.
let turnOf=null;
const myTurn=()=>turnOf!==null&&turnOf===Project.history;
export function yourTurn(){turnOf=Project.history;dirty=true;}
export function turnSent(){if(turnOf){turnOf=null;dirty=true;}}
export const sendsBack=()=>on&&myTurn();
export const turnWords=()=>!myTurn()?'':Project.history.past.length?'Now it is yours too. Send it back when you like it.':'Your turn. Change one thing, then send it back.';
// Leaving the page asks nothing when everything is saved. What plays and which part is open is no change.
export const keptAll=()=>on&&songOf===Project.history&&newest()===kept;
// A new beat that nobody has touched is kept nowhere, neither as a song nor as a recovery copy.
export const nothingYet=()=>blank===Project.history&&projectKey===null&&keptAll();
function keepSong(){
 if(!on||keeping||pressing()||fingers||songOf!==Project.history||newest()===kept||!$('overlay').hidden||!library.db||storageState.blocked)return;
 return keeping=keepNow().finally(()=>{keeping=null;});
}
export async function saveFirst(){await keeping;await keepSong();}
async function keepNow(){
 const history=Project.history,now=newest(),was=kept;
 try{
  let name=sessionName;
  // A new song never gets the name of another one. So a song that comes back from a friend stands beside your own.
  if(projectKey===null)name=freeName(name==='Untitled'?'My beat 1':name,new Set((await library.read('projects')).map(r=>r.doc?.name)));
  if(history===Project.history){await saveProject(name,false,true);if(history===Project.history&&kept===was)kept=now;}
 }catch(error){console.warn('The song could not be saved by itself',error);if(!failed){failed=true;toast('This phone could not save the song. Share it to keep it.');}}
}
// A name is no step for Undo, so it says itself that there is something to save. One that is just being saved goes first.
async function rename(to){
 const song=Project.history;await keeping;if(song!==Project.history)return;
 setSessionName(to);showProjectName();kept={};await keepSong();
}
function sameSong(){
 if(songOf===Project.history)return;
 // Work that was brought back and is saved nowhere yet is saved at once. A song from a link only after the first change.
 const lost=needsPrompt()&&!linkWaiting()&&sessionName!=='Night Shift';songOf=Project.history;came={mode:Project.mode,loop:Project.loop,pattern:Project.pattern};kept=lost?{}:newest();opened=projectDocument();failed=false;newSong();if(wide)playWhat();dirty=true;
}
const asOpened=()=>confirmAction('As it was','Go back to how this song was when you opened it? Everything since then is gone.',safe(async()=>{
 const doc=opened,key=projectKey;await loadDocument(doc,key,null,true);sameSong();kept={};opened=doc;
}));
// A beat with the same sounds and nothing in it.
function emptyBeat(){
 const doc=firstBeat();doc.name='Untitled';for(const p of doc.project.patterns)for(const list of Object.values(p.tracks))for(const step of list)step.on=false;return doc;
}
// Three sounds that play, and the others next to them, ready for a tap.
export function firstBeat(){
 const project=createProject(true),rows=[['kick','Kick'],['snare','Snare'],['clap','Clap'],['closed','Hat'],['open','Open hat']],bass=makeChannel('synth'),chords=makeChannel('synth'),lead=makeChannel('synth');
 const drums=rows.map(([type,name])=>Object.assign(makeChannel(type),{name})),bank=instrumentFor(chords).presets,use=(c,name,values)=>{Object.assign(settingsOf(c),structuredClone(bank.find(p=>p.name===values).values));c.name=name;};
 // The 808 is only deep tone, and a phone cannot play that. This one has something above it, and so does the kick.
 use(bass,'Bass','Wobble Bass');Object.assign(settingsOf(bass),{q:2});settingsOf(bass).lfos[0].depth=0;Object.assign(drums[0],{decay:.38,tone:.55,drive:.42});
 use(chords,'Chords','Dusk Pad');use(lead,'Lead','Glass Pluck');Object.assign(bass,{color:channelColors.fizz,route:2,volume:.6});Object.assign(chords,{color:channelColors.orchid,route:3,volume:.55});Object.assign(lead,{color:channelColors.sky,route:3,volume:.6});
 const channels=[...drums,bass,chords,lead],[p]=project.patterns,blank=()=>Array.from({length:p.length},()=>({on:false,velocity:.85,pitch:0,chance:1}));
 project.channels=channels;p.tracks={};p.notes={};p.color=channelColors.tangerine;for(const c of channels){p.tracks[c.id]=blank();p.notes[c.id]=[];}
 for(const [k,steps] of [[0,[0,4,8,12]],[2,[4,12]],[3,[2,6,10,14]]])for(const i of steps)p.tracks[drums[k].id][i].on=true;
 project.tempo=118;project.playlist.clips=[patternClip(p,0,0)];project.mode='song';
 return projectDocument('First beat',project);
}

let fingers=0,tallness=0,lastWidth=0,settling=null;
const SETTLE=400;
function countFingers(e){
 fingers=e.touches.length;clearTimeout(settling);
 if(!fingers&&on&&tallness!==innerHeight)settling=setTimeout(()=>{if(!fingers)layout();},SETTLE);
}
// A keyboard on the screen makes an upright window wide, and that is no turn.
const typing=()=>document.activeElement?.matches?.('input:not([type=range]),textarea');
function layout(){
 const flat=innerWidth>innerHeight&&!(typing()&&!wide);if(flat)turned=false;
 // The bar with the address comes and goes. The screen follows it only while no finger is down, so nothing moves away under a tap.
 if(!fingers||Math.abs(innerWidth-lastWidth)>1){tallness=innerHeight;lastWidth=innerWidth;document.documentElement.style.setProperty('--view-high',tallness+'px');}
 const next=flat||turned,{dataset}=document.documentElement;
 if(on)dataset.phone=next?'wide':'tall';else delete dataset.phone;
 document.documentElement.toggleAttribute('data-turned',on&&turned);
 if(next===wide)return;
 // The line that ends a recording stands on the pages.
 if(voiceLine())endVoice();
 fillNext=on&&flat&&!stayOut;
 wide=next;$('phoneDesk').hidden=!wide;$('phonePlayer').hidden=wide;closeSheet();releaseInputs();dirty=true;if(on&&songOf){if(!songPage()){if(wide)backToWork();else keepWork();}playWhat(!wide||songPage());setTimeout(refreshTour,80);offerTour();}
}
function turn(to){turned=to;$('menu').hidden=true;layout();}
const canFill=()=>Boolean(document.fullscreenEnabled&&document.documentElement.requestFullscreen);
const fill=()=>document.documentElement.requestFullscreen({navigationUI:'hide'});
// The first tap after a turn hides the bars of the browser. Whoever has left full screen is not asked again.
let fillNext=false,stayOut=false,filled=false,forFile=false;
// Saving a file can end full screen. Nobody asked for that, so the next tap brings it back.
export const fileComes=()=>{forFile=on&&!!document.fullscreenElement;};
function fillSoon(){if(fillNext&&on&&wide&&!turned&&canFill()&&!document.fullscreenElement){fillNext=false;fill().catch(()=>{});}}
// In full screen some phones hold a page on its side by themselves. Then their own lists stand the right way round too.
// Everywhere else, and where that is refused, the picture is turned.
async function turnForMe(){
 $('playerTurn').inert=true;
 try{
  if(canFill()&&screen.orientation?.lock){
   await fill();await screen.orientation.lock('landscape');
   for(let k=0;k<20&&!wide;k++)await new Promise(ok=>setTimeout(ok,50));
  }
 }catch{}finally{$('playerTurn').inert=false;}
 if(on&&!wide)turn(true);
}
export function setPhone(want){
 if(on===want){if(on)layout();return;}
 if(!want)leaveView();
 on=want;if(!on)turned=false;layout();$('phone').hidden=!on;$('phone').inert=$('studio').inert;
 (on?$('phoneNotice'):$('studio')).insertBefore($('storageNotice'),on?null:document.querySelector('.toolbar'));
 // Later sound costs less than a gap. Edits are heard at once all the same.
 engine.leastAhead=on?limits.LOOKAHEAD_PHONE:limits.LOOKAHEAD_MIN;engine.latencyHint=on?'balanced':'interactive';
 if(on&&navigator.audioSession)navigator.audioSession.type='playback';
 showOnStart();updateStorageNotice();
 dirty=true;releaseInputs();if(!on)renderRack();
}
// A finger along the page would take the browser back to the page before. style.css says which way each list
// scrolls, and that alone keeps the page. But then browsers lose a quick tap right after the swipe, so it is stopped here as well.
function installStay(){
 let from=null;
 document.addEventListener('touchstart',e=>{
  const t=e.touches[0],node=e.target;from=null;if(!on||e.touches.length>1||node.closest?.('input,select,textarea'))return;
  const list=node.closest?.('#ideaWhat,#ideaBars,#ideaLine,#ideaActs,#ideaMix,.ideaPick.many,#ideaSheet,.phoneView,#phonePlayer,#wake,#content,#menu');from={x:t.clientX,y:t.clientY,list,scrolls:list?getComputedStyle(list).touchAction.includes('pan-x')?'x':'y':'',way:''};
 },{passive:true,capture:true});
 document.addEventListener('touchmove',e=>{
  if(!from||e.touches.length>1)return;
  const t=e.touches[0],x=t.clientX-from.x,{list}=from;
  if(!from.way){
   from.way=Math.abs(x)>Math.abs(t.clientY-from.y)?'x':'y';
   // A turned list scrolls along the page, and so does a row of parts. At its end the finger would be the browser's again.
   if(from.way==='x'&&from.scrolls==='x'&&(turned?x>0?list.scrollTop>=list.scrollHeight-list.clientHeight-1:list.scrollTop<=0:x>0?list.scrollLeft<=0:list.scrollLeft>=list.scrollWidth-list.clientWidth-1))from.way='end';
  }
  if(from.way!==from.scrolls&&e.cancelable)e.preventDefault();
 },{passive:false,capture:true});
}
// What the first tap does. A song that came with a link waits for its own button.
export const playsAtOnce=()=>on&&!linkWaiting()&&!meetingWaits();

/* Upright: the player */
// What sounds in the bar that plays, as lights in the window of the machine.
let shone='',lights=[];
const pages=p=>Math.max(1,Math.ceil(p.length/barSize()));
function playButton(b,playing){toggle(b,playing);if(b.dataset.playing!==String(playing)){b.dataset.playing=playing;b.replaceChildren(...btn(playing?'Stop':'Play','',null,'',playing?'stop':'play').childNodes);}}
function drawPlayer(p){
 $('playerName').textContent=$('projectName').textContent;$('playerWords').textContent=myTurn()?'Your turn. Hold your phone sideways, change one thing and send it back.':TURN;
 playButton($('playerPlay'),engine.playing);
 const size=barSize(),first=lightBar*size,count=Math.min(size,p.length-first),solo=Project.channels.some(c=>c.solo&&instrumentFor(c));shone='';
 // A message stands over the lights, where no button is.
 document.documentElement.style.setProperty('--toast-top',Math.max(8,Math.round($('playerLights').getBoundingClientRect().top)+8)+'px');
 lights=Project.channels.filter(c=>instrumentFor(c)).map(c=>{
  const row=new Float32Array(count);if(c.mute||solo&&!c.solo)return {c,row};
  if(channelState(p,c.id)!=='notes')p.tracks[c.id].slice(first,first+count).forEach((s,i)=>{if(s.on)row[i]=s.velocity;});
  if(channelState(p,c.id)!=='steps')for(const n of p.notes[c.id])if(inside(p,n))for(let i=Math.max(0,Math.floor(n.start-first));i<Math.min(count,n.start+n.length-first);i++)row[i]=Math.max(row[i],n.velocity);
  return {c,row};
 }).filter(({c})=>usesAnything(c)).slice(0,LIGHTS);
}
const usesAnything=c=>Project.patterns.some(p=>channelState(p,c.id)!=='empty');
function shine(){
 const canvas=$('playerLights'),w=canvas.clientWidth,h=canvas.clientHeight,at=activePattern===displayed?activeColumn-lightBar*barSize():-1,key=[at,w,h,colors.night].join();
 if(key===shone||!w||!h)return;
 shone=key;const g=canvas2d(canvas,w,h),count=lights[0]?.row.length??16,x=w/count,y=h/Math.max(4,lights.length),gap=Math.min(4,x/6);
 lights.forEach(({c,row},k)=>row.forEach((v,i)=>{
  const now=i===at,grow=now&&v?gap/2:0;
  g.fillStyle=v?blend(now?colors.text:c.color,now?c.color:colors.night,now?.45:.35+.5*v):now?colors.hover:colors.stepOff;
  g.beginPath();g.roundRect(i*x+gap/2-grow,k*y+gap/2-grow,x-gap+2*grow,y-gap+2*grow,Math.min(corners.small,x/4));g.fill();
 }));
}

/* Always there */
// The song before it stays in My songs, also one that nobody has changed yet. Only an empty beat is kept nowhere.
export const newBeat=safe(async()=>{if(projectKey===null&&!nothingYet())kept={};await saveFirst();await loadDocument(emptyBeat(),null,null,true);sameSong();blank=Project.history;kept=newest();go('drums');toast('Empty. Your other songs are in My songs.');});
export function phoneMenu(box){
 const tempo=el('div','ideaTempo'),said=el('output','',Project.tempo+' beats a minute'),by=n=>()=>{setTempo(Project.tempo+n);said.textContent=Project.tempo+' beats a minute';};
 const name=el('h2','',$('projectName').textContent);tempo.append(btn('Slower','Slower',by(-4)),said,btn('Faster','Faster',by(4)));
 const all=el('div','ideaMenu'),item=(label,help,action)=>all.append(btn(label,help,()=>{closeSheet();action();}));
 item('New beat','Start an empty beat with the same sounds',newBeat);
 item('My songs','Open a song you made here',()=>$('openProject').click());
 if(meetingsWork())item('To my computer','Go on with this song on your computer',safe(()=>toComputer()));
 item('Mix','A fader for each sound',()=>openSheet('mix'));
 if(kitDrums(Project).length)item('Drum kit','Other sounds for all drums',()=>openSheet('kit'));
 item('Surprise me','Change one or two hits of this beat',()=>{if(showsNow()!=='drums')go('drums');drawPhone();surpriseMe();});
 item('Voice settings','Headphones, and how late this phone is',voiceSettings);
 item('Rename','Give this song a name',()=>askName('Rename song',sessionName,safe(rename)));
 item('As it was','Back to how the song was when you opened it',asOpened);
 if(canFill())item(document.fullscreenElement?'Leave full screen':'Full screen','Hide the bars of the phone',safe(async()=>{stayOut=!!document.fullscreenElement;if(stayOut)await document.exitFullscreen();else await fill();}));
 if(turned)item('Turn it back','Upright again',()=>turn(false));
 const undone=btn(stepWords('Undo',Project.history.past.at(-1)),'Take back your last change, wherever it was',()=>{closeSheet();travelHistory(false);},'ideaStep');undone.disabled=!Project.history.past.length;
 const redo=btn(stepWords('Redo',Project.history.future.at(-1)),'Do again what you took back',()=>{closeSheet();travelHistory(true);},'ideaStep');redo.disabled=!Project.history.future.length;all.append(undone,redo);
 if(canLook())item(lookingClose()?'See the whole bar':'Look closer','Half as many boxes, twice as large',()=>{if(songPage())go('drums');lookCloser(!lookingClose());});
 item('Help','Show me how',()=>openSheet('help'));
 box.append(name,slider('Volume of everything',()=>Project.master.volume,v=>{Project.master.volume=Math.round(v*200)/200;engine.sync();},()=>commitEdit('Adjust Master volume'),limits.CHANNEL_GAIN),tempo,all,el('p','','Songs save themselves in this browser. Share one to keep it somewhere else too.'));
}
const PAGES={drums:'Drums',melody:'Melody',song:'Song'},stepWords=(word,entry)=>entry?word+': '+entry.label+(PAGES[entry.place]?' on '+PAGES[entry.place]:''):word;
// The order of the steps stays as it is. So Undo works where the last one was made, and in the menu for all of them.
const undoHere=()=>!Project.history.past.length||lastPlace()===showsNow();
export function drawPhone(){
 if(!on)return;
 sameSong();const p=pattern();if(!p)return;
 if(!wide){
  const here=activePattern===displayed&&activeColumn>=0?Math.floor(activeColumn/barSize()):0;if(here!==lightBar||lightBar>=pages(p)){lightBar=Math.min(here,pages(p)-1);dirty=true;}
  if(shownPattern!==p.id){shownPattern=p.id;dirty=true;}
  if(dirty){dirty=false;drawPlayer(p);}shine();return;
 }
 if(shownPattern!==p.id){shownPattern=p.id;dirty=true;}
 const fresh=dirty;dirty=false;if(fresh){
  playButton($('phonePlay'),engine.playing);const send=$('phoneShare'),mine=myTurn();
  if(send){send.textContent=mine?'Send it back':shareWord;send.classList.toggle('ready',mine&&Project.history.past.length>0);}
 }drawPages(fresh);
 const undo=$('ideaTop').querySelector('[data-history=Undo]'),far=!undo.disabled&&!undoHere();if(undo.classList.contains('elsewhere')!==far){undo.classList.toggle('elsewhere',far);undo.setAttribute('aria-disabled',String(far));}
}
let shownPattern=null;
export function playHere(){const from=startAt();playWhat();if(from!==null)songSeek(from);setHeld(keepsView());startAudio(true);}
const shareWord=navigator.share?'Share':'Copy link',share=()=>{$('copyLink').click();told('send');};
const TAB={drums:'drumPads',melody:'melody',song:'parts'};
export function installPhone(){
 const root=$('phone'),desk=el('div'),player=el('div'),rail=el('nav'),side=el('section'),top=el('header');
 desk.id='phoneDesk';desk.hidden=true;player.id='phonePlayer';rail.id='ideaRail';rail.setAttribute('aria-label','Pages');side.id='ideaSide';top.id='ideaTop';
 const notice=el('div');notice.id='phoneNotice';
 const play=btn('Play','Play or stop',()=>{
  if(voiceLine())endVoice();else if(engine.playing)engine.halt();else{playHere();told('play');}dirty=true;
 });play.id='phonePlay';rail.append(play);
 for(const [key,label] of [['drums','Drums'],['melody','Melody'],['song','Song']]){const b=btn(label,'Show '+label,()=>go(key),'ideaTab',TAB[key]);b.id='ideaTab-'+key;b.dataset.page=key;rail.append(b);}
 const menu=btn('Menu','Tempo, volume and your songs',()=>openSheet('menu'));menu.id='ideaMenu';menu.setAttribute('aria-expanded','false');rail.append(menu);
 const what=el('div'),tools=el('div'),undo=btn('','Undo',null,'icon','undo');what.id='ideaWhat';tools.id='ideaTools';undo.dataset.history='Undo';undo.addEventListener('click',e=>{
  if(!undoHere()){e.stopImmediatePropagation();const name=PAGES[lastPlace()];toast(name?'Your last change was on '+name+'.':'Your last change was in the menu. You can undo it there.');return;}
  closeSheet();dirty=true;
 },true);
 const send=btn(shareWord,shareWord==='Share'?'Send this song to somebody':'Copy a link to this song',share,'primary');send.id='phoneShare';
 top.append(what,tools,undo,btn('Show me how','Choose what you want to see',()=>openSheet('help')),...(linksWork()?[send]:[]));
 const sheet=el('div');sheet.id='ideaSheet';sheet.hidden=true;side.append(top);buildPages(side);desk.append(rail,side,sheet);
 desk.addEventListener('pointerdown',closeBeside,true);desk.addEventListener('click',clickBeside,true);desk.addEventListener('pointerdown',()=>{if(document.fullscreenElement)forFile=false;},true);markPlaces(()=>on&&wide?editPlace():undefined);
 onRestore(()=>{if(on){closeOld();dirty=true;}});desk.addEventListener('click',fillSoon,true);desk.addEventListener('pointerup',fillSoon);
 document.addEventListener('fullscreenchange',()=>{if(document.fullscreenElement){filled=true;fillNext=false;}else if(filled){filled=false;if(on&&wide&&!stayOut){if(forFile)fillNext=true;else stayOut=true;}forFile=false;}dirty=true;});desk.addEventListener('contextmenu',e=>e.preventDefault());installStay();

 const lamps=el('canvas'),name=el('h2'),start=btn('Play','Play or stop',()=>{if(engine.playing)engine.halt();else{playWhat(true);setHeld(false);startAudio(true);}dirty=true;},'primary');lamps.id='playerLights';lamps.setAttribute('aria-hidden','true');name.id='playerName';start.id='playerPlay';
 const hint=el('div');hint.id='playerTurn';let glow=null;lamps.onclick=()=>{clearTimeout(glow);hint.classList.add('lit');glow=setTimeout(()=>hint.classList.remove('lit'),GLOW);};
 hint.append(document.importNode(btn('','',null,'','turn').firstChild,true),Object.assign(el('p','',TURN),{id:'playerWords'}),btn('Turn it for me','Show the pages sideways on this screen',turnForMe));
 const logo=document.querySelector('.topbar .logo').cloneNode(true),offers=el('div');offers.id='playerMore';offers.append(btn('My songs','Open a song you saved here',()=>$('openProject').click(),'','folder'),...(linksWork()?[btn(shareWord,shareWord==='Share'?'Send this song to somebody':'Copy a link to this song',share,'','link')]:[]));
 player.append(logo,name,lamps,start,offers,hint);
 root.append(notice,desk,player);go('drums');
 // The first tap on a sideways phone also hides the bars of the browser. The menu brings them back.
 $('overlay').addEventListener('click',e=>{if(on&&wide&&!turned&&canFill()&&!document.fullscreenElement&&e.target.closest?.('button'))fill().catch(()=>{});},true);
 new MutationObserver(touchPhone).observe($('projectName'),{childList:true,characterData:true,subtree:true});
 new ResizeObserver(()=>{dirty=true;}).observe(root);
 setInterval(keepSong,KEEP);document.addEventListener('visibilitychange',()=>{if(document.hidden)keepSong();});
 const fits=()=>setPhone(wanted());document.addEventListener('focusout',()=>setTimeout(()=>{if(on)layout();}));for(const type of ['touchstart','touchend','touchcancel'])addEventListener(type,countFingers,{capture:true,passive:true});small.addEventListener('change',fits);addEventListener('resize',fits);
 return fits;
}
// Said once in a browser, to somebody who has the first beat in front of them.
const toldKey='clankbox.phone.shown';
export function offerTour(){
 if(!on||!wide||touring()||sessionName!=='First beat')return;
 try{if(localStorage.getItem(toldKey))return;localStorage.setItem(toldKey,'yes');}catch{return;}
 toast('New here?',[['Show me how',()=>openSheet('help')]]);
}
