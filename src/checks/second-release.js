// What 2.0 brought besides plugins from a file. Those have their own checks in open-plugins.js.
import {Project,createProject,makeChannel,makeFx,makePattern,toDocument} from '../core/project.js';
import {engine} from '../engine/audio-engine.js';
import {AutomationPlayback} from '../engine/automation-playback.js';
import {FADE_GAP} from '../core/limits.js';
import {$} from '../ui/dom.js';
import {effectMenu,mixView,putEffect,renderMixer} from '../ui/mixer.js';
import {showPane} from '../ui/dock.js';
import {travelHistory} from '../ui/history.js';

export async function secondReleaseChecks({test,assert,log,loadDocument}){
 const row=()=>Project.master.slots.map(fx=>fx?.type??'-').join(' ');
 const master=async(...types)=>{const p=createProject(true);p.master.slots.fill(null);types.forEach((t,i)=>{if(t)p.master.slots[i]=makeFx(t);});await loadDocument(toDocument(p,'Master',[]));showPane('mixer');mixView.id=0;renderMixer();$('toast').hidden=true;};
 try{
  await test('Clankbox 2.0 · a new effect on the Master goes in front of the Limiter when that is the last one, and nowhere else',async()=>{
   await master('limiter2');const keeper=Project.master.slots[0];effectMenu(null,0,1);[...$('dialog').querySelectorAll('button')].find(b=>b.dataset.plugin==='vocoder').click();
   assert(row()==='vocoder limiter2 - - - -',row());assert(Project.master.slots[1]===keeper,'the Limiter is another one');assert(mixView.slot===0&&$('mixDetail').querySelector('.fxRow.selected .fxName').textContent==='Vocoder','another effect is open');
   assert(!$('toast').hidden&&/^Vocoder is now in front of Limiter/.test($('toast').textContent),$('toast').textContent);if(engine.mixer)assert(engine.mixer.strips[0].path.effects.filter(Boolean).length===2,'not in the sound');
   travelHistory(false);assert(row()==='limiter2 - - - - -','Undo '+row());travelHistory(true);assert(row()==='vocoder limiter2 - - - -','Redo '+row());
   // With a gap, and with something in front of it already.
   await master('eq7',null,'limiter2');putEffect(0,5,'transient');assert(row()==='eq7 - transient limiter2 - -',row());
   await master('eq7','limiter');putEffect(0,2,'multiband');assert(row()==='eq7 multiband limiter - - -',row());
   // Not the last one, another limiter, a slot in front of it, a slot that is taken, and a track that is not the Master.
   await master('limiter2','eq7');putEffect(0,2,'delay');assert(row()==='limiter2 eq7 delay - - -','not the last '+row());
   await master('limiter2');putEffect(0,1,'finisher');assert(row()==='limiter2 finisher - - - -','another limiter '+row());
   await master(null,'limiter2');putEffect(0,0,'delay');assert(row()==='delay limiter2 - - - -'&&$('toast').hidden,'in front '+row());
   await master('limiter2');putEffect(0,0,'delay');assert(row()==='delay - - - - -','replaced '+row());
   Project.mixer[0].slots[0]=makeFx('limiter2');putEffect(1,1,'delay');assert(Project.mixer[0].slots[0].type==='limiter2'&&Project.mixer[0].slots[1].type==='delay','a track');
  });
  // A plugin reads its automated knobs every 128 samples. A value that came one sample late through rounding was wrong for a whole block.
  await test('Clankbox 2.0 · an automated knob of a plugin stands right on the first sample of the song, wherever the song begins',async()=>{
  const p=createProject(true),c=makeChannel('openInstrument');Object.assign(c,{id:1,moves:[[1,'Cutoff',0,127,false]],move1:.5});p.channels=[c];p.patterns=[makePattern('One',[c],16)];p.pattern=p.patterns[0].id;p.playlist.clips=[];await loadDocument(toDocument(p,'Knobs',[]));
  for(const rate of [44100,48000]){
   const many=300,apart=640,ctx=new OfflineAudioContext(1,(many+2)*apart,rate),source=new ConstantSourceNode(ctx),gain=new GainNode(ctx,{gain:0});source.connect(gain).connect(ctx.destination);source.start();
   let start=0;const engine={ctx,voices:new Set(),clock:step=>start+step*.1,buses:new Map([[1,{}]]),instruments:new Map([[1,{bindings:new Map([['move1',[[gain.gain]]]])}]])},play=new AutomationPlayback(engine,new WeakMap()),target={kind:'channel',pluginId:'openInstrument',id:1,key:'move1'};
   for(let k=1;k<=many;k++){start=k*apart/rate;play.dispatch({target,step:0,end:0,from:.5,to:.5},start-FADE_GAP);play.dispatch({target,step:0,end:0,from:0,to:0},start,0);}
   const heard=(await ctx.startRendering()).getChannelData(0);let late=0;for(let k=1;k<=many;k++)if(heard[k*apart]!==0)late++;
   assert(heard[apart-1]===0,'something before the first');log('knob late on the first sample at '+rate,late+' of '+many);assert(!late,'late '+late+' of '+many+' times at '+rate);
  }
 });
 }finally{if($('dialog').open)$('dialog').close();await loadDocument(toDocument(createProject(true),'Afterwards',[]));}
}
