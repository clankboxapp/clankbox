import {calm} from './calm.js';
import {$} from '../ui/dom.js';
import {Project,createProject,makeChannel,makeFx,makePattern,patternClip,pianoNote,toDocument} from '../core/project.js';
import {effectTarget} from '../core/automation.js';
import {plugins} from '../core/registry.js';
import {validateDocument} from '../core/validation.js';
import {AudioEngine,engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {projectDocument} from '../ui/projects.js';
import {travelHistory} from '../ui/history.js';
import {mixView,putEffect,renderMixer} from '../ui/mixer.js';
import {showPane} from '../ui/dock.js';
import {setTempo} from '../ui/transport.js';
import {fullRun} from './groups.js';
import {armCapture,liveDifference} from './live-capture.js';
import {pattern} from '../plugins/stutter/curves.js';

const def=()=>plugins.get('stutter'),preset=name=>{const found=def().presets.find(p=>p.name===name);if(!found)throw new Error('Stutter has no preset '+name);return structuredClone(found.values);};
export const stutter=(patterns,settings={})=>{const fx=makeFx('stutter');fx.values.patterns=Array.from({length:12},(_,i)=>patterns[i]??pattern());Object.assign(fx.values,settings);return fx;};
// One bar that is different in every place: a rising row of short tones.
function song(fx,{bars=1,bar=16,notes=null,...edits}={}){
 const p=createProject(true),c={...makeChannel('fmDuo'),route:1},length=[16,32,64,128,256].find(n=>n>=bar*bars),q=makePattern('Row',[c],length);p.channels=[c];p.patterns=[q];p.pattern=q.id;p.tempo=120;p.master.volume=1;p.master.slots.fill(null);for(const s of p.mixer)s.slots.fill(null);
 q.notes[c.id]=notes??Array.from({length},(_,i)=>pianoNote(48+i%24,i,.9,.8));p.playlist.clips=[{...patternClip(q,0,0),length:bar*bars}];p.mixer[0].slots[0]=fx;return Object.assign(p,edits);
}
const heard=async(loadDocument,p,scope='pattern')=>{await loadDocument(toDocument(p,'Stutter',[]));const a=await renderAudio(scope);return {d:a.getChannelData(0).slice(),r:a.getChannelData(1).slice(),rate:a.sampleRate};};
const apart=(a,b,from,to,by=0)=>{let most=0;for(let i=from;i<to;i++)most=Math.max(most,Math.abs(a[i]-b[i-by]));return most;};
export async function stutterChecks({test,assert,log,nap,key,until,loadDocument}){
 await test('Clankbox 1.5 · Stutter plays what its lines say: straight is untouched, a repeat is an exact copy, backwards, half speed and gates',async()=>{
  // Any effect in the slot rounds the last bit, so this compares with one that is mixed out.
  const plain=await heard(loadDocument,song(makeFx('gain',0))),{rate}=plain,beat=rate/2,take=(...a)=>heard(loadDocument,song(stutter(...a)));
  const same=await take([pattern()]);assert(apart(same.d,plain.d,0,same.d.length)<1e-7&&apart(same.r,plain.r,0,same.d.length)<1e-7,'the straight line changes the sound');
  const four=await take([pattern('Repeat quarters')]);for(let k=1;k<4;k++)assert(apart(four.d,plain.d,k*beat+300,(k+1)*beat,k*beat)<1e-6,'beat '+(k+1)+' is no copy of the first');
  assert(apart(four.d,plain.d,0,beat)<1e-6,'the first beat is changed');assert(apart(four.d,plain.d,beat+300,2*beat)>.05,'nothing repeats');
  const back=await take([pattern('Backwards')]);let off=0;for(let i=2*beat+400;i<4*beat-10;i++)off=Math.max(off,Math.abs(back.d[i]-plain.d[4*beat-i]));assert(off<1e-5,'backwards '+off);
  const gate=await take([pattern('Straight','Gate quarters')],{smooth:2});for(let k=0;k<4;k++){assert(apart(gate.d,plain.d,k*beat+120,k*beat+beat/2-20)<1e-6,'open '+k);assert(gate.d.subarray(k*beat+beat/2+120,(k+1)*beat).every(x=>x===0),'closed '+k);}
  const slow=await take([pattern('Half speed')]);let miss=0;for(let i=1000;i<4*beat-1000;i+=2)miss=Math.max(miss,Math.abs(slow.d[i]-plain.d[i/2]));assert(miss<1e-6,'half speed '+miss);
  // Another length, another bar, and a song that does not begin at its first bar.
  const quick=await take([pattern('Repeat halves')],{length:'1/4'});assert(apart(quick.d,plain.d,beat*2.5+300,beat*3,beat/2)<1e-6,'Length 1/4');
  const three=song(stutter([pattern('Repeat quarters')]),{bars:2,bar:12,numerator:3}),bare=song(makeFx('gain',0),{bars:2,bar:12,numerator:3}),a=await heard(loadDocument,three),b=await heard(loadDocument,bare),bar=3*beat,part=bar/4;
  assert(apart(a.d,b.d,bar+part+300,bar+2*part,part)<1e-6,'a bar of three beats');
 });
 await test('Clankbox 1.5 · live · Stutter is the same live and in the export, over the loop, with its pattern switched by automation',async()=>{
  const fx=stutter([pattern('Mixed up','Rave gate'),pattern('Scratch'),pattern('Faster and faster','Pump')]),p=song(fx,{bars:4});p.mode='song';p.loop=true;
  p.playlist.clips.push({id:9001,type:'automation',track:1,start:0,length:64,target:effectTarget(fx,'pattern'),offset:0,name:'x',points:[0,16,32,64].map((step,i)=>({step,value:Math.min(i,2)/11,curve:'hold'}))});
  // What the second round sounds like, with the last note of the first still in it, shows an export of the song twice in a row.
  const twice=structuredClone(p);for(const c of p.playlist.clips)twice.playlist.clips.push({...structuredClone(c),id:c.id+500,start:64});const both=(await heard(loadDocument,twice,'song')).d;
  const doc=JSON.parse(JSON.stringify(toDocument(p,'Stutter',[])));validateDocument(doc);const plain=await heard(loadDocument,song(null,{bars:4}));const {d,rate}=await heard(loadDocument,p,'song'),frames=Math.round(rate*(fullRun()?11:5));assert(apart(both,d,0,8*rate-10)<1e-6,'the first round');
  assert(apart(d,plain.d,4*rate+400,8*rate)>.05,'the pattern was not switched');
  let at=0;const wanted=new Float32Array(frames);
  const most=await liveDifference(async()=>{
   engine.halt();await nap(400);const tap=await armCapture(engine.ctx,engine.analyser,frames);
   try{const data=tap.record();data.catch(()=>{});await engine.play();at=Math.round((tap.start-engine.anchor)*rate);if(at<0){engine.halt();throw Error('the song began after the recording, '+at);}const got=await data;for(let i=0;i<frames;i++)wanted[i]=both[at+i];return got;}finally{tap.close();engine.halt();}
  },wanted,frames,log);
  log('Clankbox 1.5 Stutter live versus export',most);assert(most<1e-4,'live '+most);
 });
 await test('Clankbox 1.5 · live · when the song stops, Stutter lets the sound pass, and Play begins its pattern again',async()=>{
  const fx=stutter([pattern('Repeat sixteenths','Only the last beat')]);await loadDocument(toDocument(song(fx),'Stutter',[]));
  const state=async()=>{const e=engine.mixer.strips[1].path.effects[0];e.telemetry=null;e.processor.port.postMessage('read');await until(()=>e.telemetry,'an answer');return e.telemetry;};
  assert(!(await state()).on,'it runs while nothing plays');engine.play();await nap(300);const now=await state();assert(now.on&&now.x>.05&&now.x<.4,'playing '+JSON.stringify(now));engine.halt();await nap(60);assert(!(await state()).on,'it runs on after Stop');
  // Put in while the song plays, it knows the place at once.
  Project.mixer[0].slots[0]=null;engine.mixer.sync();engine.play();await nap(500);Project.mixer[0].slots[0]=stutter([pattern('Scratch')]);engine.mixer.sync();await nap(120);const late=await state(),x=(engine.at(engine.ctx.currentTime)%16)/16;
  assert(late.on&&Math.abs(late.x-x)<.05,'added while it plays '+JSON.stringify(late)+' '+x);
  // Another tempo while it plays: the lines go on where the song is.
  setTempo(171);await nap(400);const quick=await state(),y=(engine.at(engine.ctx.currentTime)%16)/16,off=Math.abs(quick.x-y);assert(quick.on&&Math.min(off,1-off)<.06,'after a new tempo '+quick.x+' '+y);engine.halt();
 });
 await test('Clankbox 1.5 · every pattern of every Stutter preset: heard, not louder than the sound itself, and no click between its parts',async()=>{
  const names=def().presets.map(p=>p.name),wrong=[];assert(names.length===7,'presets '+names.length);
  for(const name of names){
   const v=preset(name),lines=v.patterns.map(p=>JSON.stringify(p));assert(new Set(lines).size===12,name+' has a pattern twice');assert(lines[0]===JSON.stringify(pattern()),name+' does not begin with a rest');
   // Six in one song, a window each, as one long note that has no steps of its own.
   for(const first of [0,6]){
   const fx=makeFx('stutter');fx.values=v;const bars=v.length==='2 bars'?12:6,p=song(fx,{bars,notes:[pianoNote(48,0,16*bars,.8)]});p.channels[0]={...makeChannel('heldSine'),id:p.channels[0].id,route:1};p.mode='song';
   p.playlist.clips.push({id:9001,type:'automation',track:1,start:0,length:16*bars,offset:0,name:'x',target:effectTarget(fx,'pattern'),points:Array.from({length:6},(_,k)=>({step:k*bars/6*16,value:(first+k)/11,curve:'hold'}))});
   const {d,rate}=await heard(loadDocument,p,'song'),long=bars/6*2*rate;let top=0,own=0;for(let i=2000;i<6*long-10;i++)top=Math.max(top,Math.abs(d[i]));own=top*2*Math.PI*130.82/rate;
   for(let k=0;k<6;k++){let peak=0,step=0,bad=0;for(let i=Math.max(2000,Math.round(k*long));i<(k+1)*long;i++){const x=d[i];if(!Number.isFinite(x))bad++;peak=Math.max(peak,Math.abs(x));step=Math.max(step,Math.abs(x-d[i-1]));}if(bad||peak<top*.3||peak>top*1.03||step>own*2+top*.045)wrong.push(name+' '+(first+k+1)+': peak '+(peak/top).toFixed(2)+' step '+(step/top).toFixed(3)+' of '+(own/top).toFixed(3));}
   }
  }
  assert(!wrong.length,wrong.join(' · '));
 });
 await test('Clankbox 1.5 · every Stutter preset changes a drum loop as soon as it is loaded, and only Default lets it pass',async()=>{
  // Loaded in the window, as people do it, with the drums of a new song.
  const p=createProject(true),q=p.patterns[0],hits={kick:[0,4,8,12],snare:[4,12],closed:[0,2,4,6,8,10,12,14]};for(const c of p.channels){c.route=1;for(const i of hits[c.type]??[])q.tracks[c.id][i].on=true;}
  p.mixer[0].slots[0]=makeFx('stutter');await loadDocument(toDocument(p,'Loop',[]));showPane('mixer');mixView.id=1;renderMixer();await calm(10);
  const pick=()=>$('mixDetail').querySelector('.presetTools select'),line=()=>$('mixDetail').querySelector('.stutter .infoLine'),load=async name=>{pick().value=[...pick().options].find(o=>o.textContent===name).value;pick().dispatchEvent(new Event('change'));await calm(10);},loop=async()=>(await renderAudio('pattern')).getChannelData(0).slice();
  assert(!line().hidden&&/^Pattern 1 lets the sound pass/.test(line().textContent),'a new one says nothing');const plain=await loop(),power=plain.reduce((s,x)=>s+x*x,0),said=[];
  for(const {name} of def().presets){await load(name);const d=await loop(),part=Math.sqrt(d.reduce((s,x,i)=>s+(x-plain[i])**2,0)/power);said.push(name+' '+Math.round(part*100)+'%');assert(name==='Default'?part<1e-5:part>.3,name+' changes '+part);assert(line().hidden===(name!=='Default'),name+' and the line about pattern 1');}
  log('Clankbox 1.5 how much a preset changes a drum loop',said.join(' · '));
 });
 await test('Clankbox 1.5 · the list of presets shows the name of the one that was loaded, in every effect, also after Undo and Redo',async()=>{
  const wrong=[];let count=0;
  for(const [type,d] of plugins)if(d.kind==='effect'){
   // On the second insert: Kick sidechain listens to the first, and no sound can duck itself.
   const p=createProject(true);p.mixer[1].slots[0]=makeFx(type);await loadDocument(toDocument(p,'Names',[]));showPane('mixer');mixView.id=2;renderMixer();await calm(5);
   const pick=()=>$('mixDetail').querySelector('.presetTools select'),shows=()=>pick()?.selectedOptions[0]?.textContent;if(!pick()){wrong.push(type+' has no list');continue;}
   let before=shows();if(before==='Edited patch')wrong.push(type+' is new and says '+before);
   for(const {name} of d.presets){
    const past=Project.history.past.length;pick().value=[...pick().options].find(o=>o.textContent===name).value;pick().dispatchEvent(new Event('change'));await calm(5);count++;if(shows()!==name)wrong.push(d.label+' · '+name+' says '+shows());
    if(Project.history.past.length>past){travelHistory(false);await calm(5);if(shows()!==before)wrong.push(d.label+' · Undo of '+name+' says '+shows());travelHistory(true);await calm(5);if(shows()!==name)wrong.push(d.label+' · Redo of '+name+' says '+shows());}
    before=name;
   }
  }
  engine.stopPreviews?.();assert(count>40&&!wrong.length,count+' presets. '+wrong.join(' | '));
 });
 await test('Clankbox 1.5 · a song with Stutter saves and opens the same, and a line that is broken or plays the future is refused',async()=>{
  const fx=stutter([pattern('Tape stop','Plucks'),{time:[[0,0,.3],[.4,.1,-1],[.4,.4,0],[1,.2,0]],level:[[0,.5,1],[1,0,0]]}],{pattern:2,length:'2 bars',smooth:11}),doc=JSON.parse(JSON.stringify(toDocument(song(fx),'Stutter',[])));
  validateDocument(doc);await loadDocument(doc);const saved=projectDocument();assert(saved.version===9&&!saved.needs.length,'format '+saved.needs);assert(JSON.stringify(Project.mixer[0].slots[0].values)===JSON.stringify(fx.values),'the settings changed');
  for(const change of [v=>v.patterns.pop(),v=>v.patterns[0].time=[[0,0,0],[.5,.6,0],[1,1,0]],v=>v.patterns[0].time=[[0,0,0]],v=>v.patterns[3].level=[[0,1,0],[.9,1,0]],v=>v.patterns[3].level[0][1]=2,v=>v.patterns[1].more=1,v=>v.pattern=1.5,v=>v.patterns[5].time[1][0]=NaN]){
   const bad=structuredClone(doc);change(bad.project.mixer[0].slots[0].values);let said=null;try{validateDocument(bad);}catch(e){said=e;}assert(said,'a broken line got in: '+change);
  }
 });
 await test('Clankbox 1.5 · the window of Stutter: choose, draw, bend and copy patterns by hand and by key, each one Undo step',async()=>{
  await loadDocument(toDocument(song(null),'Stutter window',[]));showPane('mixer');mixView.id=1;putEffect(1,0,'stutter');renderMixer();await calm(10);
  const q=s=>$('mixDetail').querySelector(s),v=()=>Project.mixer[0].slots[0].values,buttons=()=>[...$('mixDetail').querySelectorAll('.stutterPattern')],time=()=>q('.stutterTime'),picks=()=>[...$('mixDetail').querySelectorAll('.stutterHead select')];
  assert(buttons().length===12&&buttons()[0].getAttribute('aria-pressed')==='true'&&/Repeat quarters/.test(buttons()[1].getAttribute('aria-label')),'patterns '+buttons()[1].getAttribute('aria-label'));
  buttons()[3].click();assert(v().pattern===4&&picks()[0].selectedOptions[0].textContent==='Repeat sixteenths','choose '+v().pattern);travelHistory(false);await calm(5);assert(v().pattern===1&&buttons()[0].getAttribute('aria-pressed')==='true','undo');
  // Drawn: a double-click adds a point, which stays under the straight line, and a drag moves it.
  const at=(x,y)=>{const r=time().getBoundingClientRect();return {clientX:r.left+8+x*(r.width-16),clientY:r.top+8+(1-y)*(r.height-16),button:0,buttons:1,pointerId:1,bubbles:true,cancelable:true};},send=(type,x,y)=>time().dispatchEvent(new (type.startsWith('pointer')?PointerEvent:MouseEvent)(type,at(x,y)));
  time().setPointerCapture=()=>{};send('dblclick',.5,.9);
  // Firefox gives a made double-click whole pixels only, so the point may stand up to one pixel beside the middle.
  const drawn=v().patterns[0].time,pixel=1/(time().getBoundingClientRect().width-16);assert(drawn.length===3&&Math.abs(drawn[1][0]-.5)<=pixel&&Math.abs(drawn[1][1]-drawn[1][0])<.002&&drawn[1][1]<=drawn[1][0]+1e-6&&!drawn[1][2]&&JSON.stringify([drawn[0],drawn[2]])==='[[0,0,0],[1,1,0]]','a point '+JSON.stringify(drawn));
  send('pointerdown',.5,.5);send('pointermove',.5,.4);send('pointermove',.75,.12);send('pointerup',.75,.12);assert(JSON.stringify(v().patterns[0].time[1])==='[0.75,0.125,0]','moved '+v().patterns[0].time[1]);assert(picks()[0].selectedOptions[0].textContent==='Drawn','says '+picks()[0].value);
  send('pointerdown',.4,.06);send('pointermove',.4,.3);send('pointerup',.4,.3);assert(v().patterns[0].time[0][2]>.2,'bent '+v().patterns[0].time[0][2]);
  time().focus();key('ArrowUp',{},time());assert(Math.abs(v().patterns[0].time[1][1]-.175)<1e-6&&/point 2 of 3/.test(time().getAttribute('aria-label')),'key '+v().patterns[0].time[1]+' '+time().getAttribute('aria-label'));key('Delete',{},time());assert(v().patterns[0].time.length===2,'delete');
  for(let i=0;i<5;i++)travelHistory(false);await calm(5);assert(JSON.stringify(v().patterns[0])===JSON.stringify(pattern()),'five steps back '+JSON.stringify(v().patterns[0].time));
  // Copied with the menu of a button.
  const menu=async(b,text)=>{b.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:300,clientY:300}));await nap(5);const item=[...$('menu').querySelectorAll('button')].find(x=>x.textContent.startsWith(text));assert(item,'no '+text+' in the menu');item.click();await nap(5);};
  await menu(buttons()[5],'Copy pattern 6');await menu(buttons()[0],'Paste here');assert(JSON.stringify(v().patterns[0])===JSON.stringify(v().patterns[5])&&v().patterns[0]!==v().patterns[5],'paste');await menu(buttons()[0],'Make it straight');assert(JSON.stringify(v().patterns[0])===JSON.stringify(pattern()),'straight');
  const [t,l]=picks();t.value='Tape stop';t.onchange();l.value='Pump';l.onchange();assert(JSON.stringify(v().patterns[0])===JSON.stringify(pattern('Tape stop','Pump')),'ready lines');const length=q('.stutterKnobs select');length.value='2 bars';length.onchange();assert(v().length==='2 bars','length');
  const pick=q('.presetTools select');pick.value=[...pick.options].find(o=>o.textContent==='Turntable').value;pick.dispatchEvent(new Event('change'));await calm(10);assert(JSON.stringify(v().patterns)===JSON.stringify(preset('Turntable').patterns),'preset');
  const wide=q('.stutter');assert(wide.scrollWidth<=wide.clientWidth+1,'too wide '+wide.scrollWidth+' of '+wide.clientWidth);
 });
 await test('Clankbox 1.5 · a point set or moved above the straight line stands on it, and the song still saves and opens',async()=>{
  await loadDocument(toDocument(song(null),'Above the line',[]));showPane('mixer');mixView.id=1;putEffect(1,0,'stutter');renderMixer();await calm(10);
  const time=()=>$('mixDetail').querySelector('.stutterTime'),line=()=>Project.mixer[0].slots[0].values.patterns[0].time,opens=async what=>{for(const [x,y] of line())assert(y<=x,what+' puts a point above the line: '+x+' '+y);const doc=JSON.parse(JSON.stringify(toDocument(Project,'Above',[])));validateDocument(doc);await loadDocument(doc);showPane('mixer');mixView.id=1;renderMixer();await calm(5);};
  const send=(type,x,y,shiftKey=false)=>{const r=time().getBoundingClientRect();time().setPointerCapture=()=>{};time().dispatchEvent(new (type.startsWith('pointer')?PointerEvent:MouseEvent)(type,{clientX:r.left+8+x*(r.width-16),clientY:r.top+8+(1-y)*(r.height-16),button:0,buttons:1,pointerId:1,shiftKey,bubbles:true,cancelable:true}));};
  // Places that lie between two thousandths, where rounding the height could lift it over the line.
  for(const x of [.1237,.2718,.3769,.4976,.6138,.7327,.8816])send('dblclick',x,.98);assert(line().length===9,'points '+line().length);await opens('a double-click');
  for(const [x,to] of [[line()[2][0],.3137],[line()[5][0],.6619]]){const y=line().find(p=>p[0]===x)[1];send('pointerdown',x,y);send('pointermove',(x+to)/2,.9,true);send('pointermove',to,.95,true);send('pointerup',to,.95,true);}await opens('a drag');
  time().focus();for(const k of ['Insert','ArrowRight','ArrowRight','Insert'])key(k,{},time());key('ArrowRight',{shiftKey:true},time());for(let i=0;i<6;i++)key('ArrowUp',{shiftKey:i%2>0},time());await opens('a key');
 });
 await test('Clankbox 1.5 · a pattern switched by automation changes on the sample of its step, never one later',async()=>{
  const fx=stutter([pattern(),pattern('Scratch'),pattern('Mixed up')]),wrong=[];let seen=0;
  for(const tempo of [120,97,133]){
   const p=song(fx,{bars:4});p.tempo=tempo;p.mode='song';p.playlist.clips.push({id:9001,type:'automation',track:1,start:0,length:64,target:effectTarget(fx,'pattern'),offset:0,name:'x',points:[0,16,32,48,64].map((step,i)=>({step,value:(i%3)/11,curve:'hold'}))});await loadDocument(toDocument(p,'Switch',[]));
   const real=AudioEngine.prototype.connectGraph,said=new Map(),undo=[];
   // An export has its audio in a page of its own, with its own kind of control. In Chrome those of a worklet belong to this page.
   const watch=proto=>{const own=proto.setValueAtTime;undo.push(()=>{proto.setValueAtTime=own;});proto.setValueAtTime=function(v,t){if(!said.has(this))said.set(this,[]);said.get(this).push([v,t]);return own.call(this,v,t);};};
   watch(AudioParam.prototype);AudioEngine.prototype.connectGraph=function(){const proto=Object.getPrototypeOf(this.ctx.createGain().gain);if(proto!==AudioParam.prototype)watch(proto);return real.call(this);};
   let rate;try{rate=(await renderAudio('song')).sampleRate;}finally{AudioEngine.prototype.connectGraph=real;for(const back of undo.reverse())back();}
   // The only control that is told 1, 2 and 3 and nothing else.
   const times=[...said.values()].filter(list=>[...new Set(list.map(([v])=>v))].sort().join()==='1,2,3').flat().map(([,t])=>t).filter(t=>t>.01);
   const step=15/tempo;for(const t of times){const n=t/step/16,due=Math.round(n)*16*step*rate;if(Math.abs(n-Math.round(n))>.01)continue;seen++;if(t*rate>=due-1e-7||t*rate<due-.01)wrong.push(tempo+' BPM: '+(t*rate-due));}
  }
  assert(seen>=9&&!wrong.length,seen+' switches. '+wrong.join(' | '));
 });
 await test('Clankbox 1.5 · Stutter costs little: under 3% of a core, with the busiest pattern',async()=>{
  const time=async fx=>{await loadDocument(toDocument(song(fx,{bars:8}),'Cost',[]));let best=Infinity;for(let i=0;i<3;i++){const t=performance.now();await renderAudio('pattern');best=Math.min(best,performance.now()-t);}return best/160;};
  const without=await time(null),bare=await time(makeFx('gain')),with1=await time(stutter([pattern('Scratch all over','Plucks')]));log('Clankbox 1.5 Stutter, percent of one core: without, Gain, Stutter',without,bare,with1);assert(with1-without<3,'costs '+(with1-without));
 });
}
