import {engine} from '../engine/audio-engine.js';
import {playbackStatus} from '../engine/status.js';
import {$,el,icon,toast} from './dom.js';
import {views} from './dock.js';
import {actionButton,modal} from './controls.js';
import {mixView,renderInspector} from './mixer.js';

const labels={active:'Limiter active',off:'Limiter off',fault:'Limiter not working',waiting:'Audio off'};
let shown='',listed='',count=0;
// The same list in every place that shows it. Null when all is well.
export function playbackIssues(){
 const {issues}=playbackStatus(engine);
 if(!issues.length)return null;
 const box=el('div','playbackIssues warning'),list=el('ul');
 box.append(el('strong','','Not playing as set'),list);
 for(const {text} of issues)list.append(el('li','',text));
 return box;
}
export function syncMasterDisplay(){
 const {limiter,issues}=playbackStatus(engine),badge=$('limiter'),n=issues.length;
 const text=labels[limiter]+(n?' · '+n+(n===1?' fault':' faults'):''),all=JSON.stringify(issues);
 if(text+all!==shown){
  shown=text+all;badge.classList.toggle('fault',n>0);
  // With faults, their number has a line of its own: the panel is too narrow for both.
  if(n)badge.replaceChildren(labels[limiter],el('i','',' · '),el('span','',text.split(' · ')[1]));
  (n?badge.lastChild:badge).innerHTML=icon(n?'fault':'shield')+(n?badge.lastChild.textContent:text);
  badge.title=n?'Not playing as set: '+issues.map(x=>x.text).join(', ')+'. Click for the list':'Effects and instruments play as set';
 }
 count=n;syncFaults();
 if(all!==listed){listed=all;if(mixView.visible)renderInspector();}
}
// The Master panel has its own badge. Warn in the top bar only without it.
export function syncFaults(){
 $('faults').hidden=!count||views.Master;
 const text=count===1?'1 fault':count+' faults';
 if($('faults').textContent!==text)$('faults').innerHTML=icon('fault')+text;
}
// Say once, after any window opens, that a new channel cannot play as set.
export function tellFault(c){
 setTimeout(()=>{
  const issue=playbackStatus(engine).issues.find(x=>x.channel===c.id);
  if(issue)toast(issue.text);
 });
}
export function installStatus(){
 $('limiter').onclick=$('faults').onclick=()=>{
  const box=modal('Playback status');
  box.append(playbackIssues()??el('p','infoLine','Every effect and instrument is playing as set.'));
  if(engine.workletError)box.append(el('p','infoLine','This page could not load its sound processors. Open Clankbox on localhost or in an up-to-date browser.'));
  actionButton('Done',()=>{});
 };
}
