import {testMode} from '../environment.js';
import {sizes,themeNames,themes} from '../theme.js';
import {clamp} from '../core/math.js';
import {Project,byId,startupChannel} from '../core/project.js';
import {$,el,options,toast,toggle} from './dom.js';
import {mixView,renderMixer,selectStrip} from './mixer.js';
import {roll,syncEditors} from './piano-roll.js';
import {drawGraph} from './rack.js';
import {arrangement,layoutPlaylist} from './playlist.js';
import {actionButton,drag,field,modal} from './controls.js';
import {paintHint} from './transport.js';
import {syncFaults} from './status.js';
import {currentTheme,setTheme} from './themes.js';

let selected=startupChannel();
const current=()=>byId(selected);
const compactScreen=matchMedia('(max-width:1040px)');
const views={Browser:!compactScreen.matches,Rack:true,Master:!compactScreen.matches};
const dockNames={rack:'Beat Grid',roll:'Piano Roll',arrange:'Timeline',mixer:'Mixer'};
const dockKey='clankerstudio.dock'+(testMode?'.test':'');
const defaultDock={mode:'single',first:'rack',second:'roll',ratio:.5,active:'rack'};
function readDock(read=()=>localStorage.getItem(dockKey)){
 try{
  const d=JSON.parse(read());
  if(['single','rows','cols'].includes(d?.mode)&&typeof d.first==='string'&&typeof d.second==='string'&&Object.hasOwn(dockNames,d.first)&&
     Object.hasOwn(dockNames,d.second)&&d.first!==d.second&&Number.isFinite(d.ratio)){
   return {mode:d.mode,first:d.first,second:d.second,ratio:clamp(d.ratio,.22,.78),
    active:d.mode!=='single'&&d.active===d.second?d.second:d.first};
  }
 }catch{}
 return {...defaultDock};
}
const dock=testMode?{...defaultDock}:readDock();
let previousPane='rack';
// The green glow is looks only, so it is kept in this browser and never in a song.
const glowKey=dockKey+'.glow';
function setGlow(on,keep=true){
 document.documentElement.dataset.glow=on?'on':'off';
 if(keep)try{localStorage.setItem(glowKey,on?'on':'off');}catch{}
}
const glowing=()=>document.documentElement.dataset.glow!=='off';
function readGlow(){let kept=null;try{kept=localStorage.getItem(glowKey);}catch{}setGlow(kept!=='off',false);}
function rememberDock(){try{localStorage.setItem(dockKey,JSON.stringify(dock));}catch{}}
function paneActive(name){return dock.active===name;}
function focusPane(name){
 dock.active=name;
 for(const key of Object.keys(dockNames))$(key).classList.toggle('paneFocus',key===name);
}
function divide(ratio){
 dock.ratio=clamp(ratio,.22,.78);
 $('dock').style.setProperty('--first',dock.ratio+'fr');
 $('dock').style.setProperty('--second',1-dock.ratio+'fr');
 $('dockDivider').setAttribute('aria-valuenow',Math.round(dock.ratio*100));
}
function showDock(settings,save=true){
 const was=roll.visible&&[dock.mode,dock.first,dock.second].join();Object.assign(dock,settings);
 const split=dock.mode!=='single',has=id=>dock.first===id||split&&dock.second===id;
 $('dock').dataset.mode=dock.mode;
 $('dockDivider').hidden=!split;
 $('dockDivider').setAttribute('aria-orientation',dock.mode==='rows'?'horizontal':'vertical');
 divide(dock.ratio);
 for(const id of Object.keys(dockNames))$(id).classList.toggle('otherPane',split&&id===dock.second);
 focusPane(has(dock.active)?dock.active:dock.first);
 views.Rack=has('rack');roll.visible=has('roll');arrangement.visible=has('arrange');
 if(!arrangement.visible)arrangement.told=false;
 const openMixer=has('mixer');
 $('layout').classList.toggle('mixing',openMixer&&!split);
 $('mixer').hidden=!openMixer;mixView.visible=openMixer;
 toggle($('viewMixer'),openMixer);toggle($('layoutSwitch'),split);
 updateViews();
 if(openMixer){renderMixer();selectStrip(mixView.id,true);}
 if(roll.visible){if(was!==[dock.mode,dock.first,dock.second].join())roll.open=true;syncEditors();}
 if(arrangement.visible)layoutPlaylist();
 if(save)rememberDock();
}
function showPane(name,keep){
 const split=dock.mode!=='single';
 if(split&&(name===dock.first||name===dock.second)){
  focusPane(name);rememberDock();return;
 }
 if(split){
  const replace=keep===dock.first?'second':keep===dock.second?'first':dock.active===dock.second?'second':'first';
  showDock({[replace]:name,active:name});
 }else{
  if(dock.first!==name)previousPane=dock.first;
  showDock({first:name,second:dock.second===name?previousPane:dock.second,active:name});
 }
}
function hidePane(name){
 if(dock.mode!=='single'&&(dock.first===name||dock.second===name)){
  const other=name===dock.first?dock.second:dock.first;
  showDock({mode:'single',first:other,second:name,active:other});
 }else if(dock.first===name)showPane(name==='mixer'&&previousPane!=='mixer'?previousPane:'rack');
}
// One line per theme: its name and a few of its colours. Arrow keys move the choice.
function themeList(box){
 const list=el('fieldset','themes');list.append(el('legend','','Theme'));
 for(const name of themeNames){
  const row=el('label','themeRow'),pick=el('input'),chips=el('span','themeChips');
  pick.type='radio';pick.name='theme';pick.value=name;pick.checked=name===currentTheme();pick.onchange=()=>setTheme(name);
  for(const key of ['night','panel','button','line','main','on']){const chip=el('i');chip.style.background=themes[name][key];chips.append(chip);}
  row.title=name+' • Changes the colours of Clankbox, not of the song';row.append(pick,el('span','grow',name),chips);list.append(row);
 }
 box.append(list);
}
function chooseDock(){
 const box=modal('Panel layout'),mode=field(box,'Layout',el('select')),first=field(box,'First panel',el('select'));
 const second=field(box,'Second panel',el('select'));
 options(mode,[['single','Single panel'],['rows','Top / bottom'],['cols','Left / right']],dock.mode);
 options(first,Object.entries(dockNames),dock.first);
 options(second,Object.entries(dockNames),dock.second);
 mode.onchange=()=>second.parentElement.hidden=mode.value==='single';mode.onchange();
 first.onchange=()=>{if(second.value===first.value)second.value=Object.keys(dockNames).find(k=>k!==first.value);};
 const glow=field(box,'Glow',el('input'));glow.type='checkbox';glow.checked=glowing();
 glow.title='Green light around buttons that are on and the active panel';glow.onchange=()=>setGlow(glow.checked);
 themeList(box);
 box.append(el('p','infoLine','Glow and Theme work at once and are remembered in this browser, not in the song. Glow is always off when your system asks for reduced motion.'));
 box.append(el('p','infoLine','Drag the divider to resize. Click a panel to direct keyboard shortcuts there. Layout changes leave playback running.'));
 actionButton('Apply layout',()=>{
  if(first.value===second.value){toast('Choose two different panels.');return false;}
  showDock({mode:mode.value,first:first.value,second:second.value,active:first.value});
 });
}
// The step graph starts closed where it would push the nine rows of a new song out of sight.
let graph=null,graphVisible=true,zoom=1,displayed=Project.pattern,activeColumn=-1,activePattern=null;
function updateViews(){
 for(const [name,on] of Object.entries(views)){
  const key=name.toLowerCase();$(key).hidden=!on;
  if($(key+'Grip'))$(key+'Grip').hidden=!on;
  // The Mixer on its own hides the panels at the sides.
  toggle($('view'+name),on&&(key==='rack'||!$('layout').classList.contains('mixing')));
 }
 $('rackClosed').hidden=true;
 $('arrange').hidden=!arrangement.visible;toggle($('viewPlaylist'),arrangement.visible);
 $('roll').hidden=!roll.visible;toggle($('viewRoll'),roll.visible);
 graphVisible=graph??(dock.mode!=='rows'||$('dock').clientHeight*(dock.first==='rack'?dock.ratio:1-dock.ratio)>=sizes.rackWithGraph);
 $('lane').hidden=$('laneGrip').hidden=!graphVisible;
 toggle($('graphBtn'),graphVisible);
 syncFaults();paintHint();requestAnimationFrame(drawGraph);
}
function resizer(handle,panel,property,min,max,sign,vertical=false){
 $(handle).onpointerdown=e=>{
  if(e.button!==0)return;
  const dim=vertical?'offsetHeight':'offsetWidth',axis=vertical?'clientY':'clientX';
  const base=$(panel)[dim];
  drag(e,ev=>document.documentElement.style.setProperty(property,clamp(base+sign*(ev[axis]-e[axis]),min,max)+'px'));
 };
}

function installDock(){
 // Tab can move the keyboard into the other pane. Its shortcuts go along.
 let tabbing=false;
 document.addEventListener('keydown',e=>{tabbing=e.key==='Tab';},true);
 document.addEventListener('pointerdown',()=>{tabbing=false;},true);
 $('dock').addEventListener('focusin',e=>{
  const id=e.target.closest('#dock>.panel')?.id;
  if(tabbing&&Object.hasOwn(dockNames,id)&&!paneActive(id)){focusPane(id);rememberDock();}
 });
 for(const id of Object.keys(dockNames)){
  $('dock').append($(id));
  $(id).addEventListener('pointerdown',()=>{if(!paneActive(id)){focusPane(id);rememberDock();}},true);
 }
 readGlow();$('layoutSwitch').onclick=chooseDock;
 $('dockDivider').onpointerdown=e=>{
  if(e.button!==0)return;
  const r=$('dock').getBoundingClientRect();e.preventDefault();
  drag(e,ev=>divide(dock.mode==='rows'?(ev.clientY-r.top)/r.height:(ev.clientX-r.left)/r.width),rememberDock);
 };
 $('dockDivider').onkeydown=e=>{
  if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();divide(dock.ratio+(['ArrowUp','ArrowLeft'].includes(e.key)?-.025:.025));rememberDock();
 };
 compactScreen.addEventListener('change',e=>{views.Master=views.Browser=!e.matches;updateViews();});
 for(const key of Object.keys(views))$('view'+key).onclick=()=>{views[key]=!views[key];updateViews();};
 $('hideBrowser').onclick=()=>$('viewBrowser').click();
 $('restoreRack').onclick=()=>$('viewRack').click();
 $('graphBtn').onclick=()=>{graph=!graphVisible;updateViews();};
 resizer('browserGrip','browser','--sidebar',158,330,1);
 resizer('masterGrip','master','--master',147,290,-1);
 resizer('laneGrip','lane','--lane',95,360,-1,true);
}
function setSelected(value){selected=value;}
function setDisplayed(value){displayed=value;}
// Someone works in the pattern shown, so the song that plays does not change it.
let held=false;
function setHeld(value){held=value;}
function setZoom(value){zoom=value;}
function setActiveColumn(value){activeColumn=value;}
function setActivePattern(value){activePattern=value;}
export {activeColumn,activePattern,current,defaultDock,displayed,dock,dockNames,graphVisible,held,hidePane,
 installDock,paneActive,readDock,resizer,selected,setActiveColumn,setActivePattern,
 setDisplayed,setHeld,setSelected,setZoom,showDock,showPane,updateViews,views,zoom};
