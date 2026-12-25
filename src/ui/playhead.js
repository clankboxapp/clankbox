import {Project,barSize,beatSize} from '../core/project.js';
import {pad} from '../core/math.js';
import {engine} from '../engine/audio-engine.js';
import {$} from './dom.js';
import {drawMixer,mixView} from './mixer.js';
import {drawGraphColumn,drawWaiting,moveHeads,showPattern} from './rack.js';
import {activeColumn,activePattern,displayed,dock,held,setActiveColumn,setActivePattern,setDisplayed,views} from './dock.js';
import {drawRollCursor} from './piano-roll.js';
import {drawSongHead} from './playlist.js';
import {moveViews} from './note-box.js';
import {drawPhone,followsSong,onPhone} from './phone.js';
import {drawMeters,drawScope,drawSpectrum,lastDraw,setLastDraw} from './master.js';

function playhead(){
 const phase=engine.at(engine.ctx?.currentTime||0);
 const lead=engine.playing&&Project.record?engine.countEnd-engine.ctx.currentTime:0;
 const label=lead>.05?'Count in '+Math.ceil(lead/(beatSize()*engine.stepSeconds)):'bar : beat : step';
 if($('timeLabel').textContent!==label)$('timeLabel').textContent=label;
 const frame=engine.frame(phase);
 if(!frame)return;
 if(Project.mode==='song'){
  const id=engine.state==='stopped'||held&&!followsSong()?Project.pattern:frame.pattern.id;
  if(displayed!==id){
   // A song transition changes step data, not the channel controls.
   // Avoid rebuilding hundreds of controls during a scheduler tick.
   if(onPhone())setDisplayed(id);else showPattern(id);
  }
 }
 const pos=(engine.frames.origin||0)+Math.floor(phase)%engine.frames.length;
 const time=pad(Math.floor(pos/barSize())+1,3)+':'+pad(Math.floor(pos%barSize()/beatSize())+1)+':'+pad(pos%beatSize()+1);
 if($('time').textContent!==time)$('time').textContent=time;
 const i=engine.state==='stopped'||frame.empty||frame.pattern.id!==displayed?-1:frame.i;
 if(onPhone()){setActiveColumn(i);setActivePattern(displayed);return;}
 moveViews(i<0?null:i+phase%1);
 if(i===activeColumn&&activePattern===displayed)return;
 setActiveColumn(i);setActivePattern(displayed);
 moveHeads(i,frame.pattern);
 for(const b of $('marks').querySelectorAll('.current'))b.classList.remove('current');
 if(i>=0){
  const mark=$('marks').children[i];
  if(mark){
   mark.classList.add('current');
   const scroller=$('rackScroller');
   if(engine.playing&&scroller.scrollWidth>scroller.clientWidth&&!scroller.matches(':hover')){
    const x=mark.getBoundingClientRect().left-scroller.getBoundingClientRect().left;
    const left=getComputedStyle($('ruler').firstChild).position==='sticky'?$('ruler').firstChild.offsetWidth:0;
    if(x<left-1||x+mark.offsetWidth>scroller.clientWidth)scroller.scrollLeft+=x-left;
   }
  }
 }
 drawGraphColumn();
}
function animate(now){
 if(engine.ctx){
  for(const voice of engine.voices){
   // Chokes can be unscheduled while they are still in the lookahead window.
   if(!voice.cancelled&&voice.chokedAt+.016<=engine.ctx.currentTime)voice.stop(engine.ctx.currentTime);
  }
 }
 playhead();
 if(onPhone()){drawPhone();requestAnimationFrame(animate);return;}
 drawWaiting();
 drawSongHead();drawRollCursor();
 drawMixer(now);
 if(views.Master&&(!mixView.visible||dock.mode!=='single')&&now-lastDraw>=30){
  drawScope();drawSpectrum();drawMeters(now);setLastDraw(now);
 }
 requestAnimationFrame(animate);
}

export {animate};
