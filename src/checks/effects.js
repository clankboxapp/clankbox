import {$} from '../ui/dom.js';
import {createProject,makeFx,newId,stripById,toDocument} from '../core/project.js';
import {effectTarget,newAutomation} from '../core/automation.js';
import {effectLatency} from '../core/routing.js';
import {plugins} from '../core/registry.js';
import {engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {armCapture} from './live-capture.js';
import {songSeek} from '../ui/playlist.js';
import {flushWheel} from '../ui/controls.js';
import {InsertEffect} from '../engine/effects.js';
import {effectMenu,mixerVisible,putEffect} from '../ui/mixer.js';
import {peakOf,renderInsert,rmsOf,sine,toDb,typeInto} from './dynamics.js';

// Share of samples outside one standard deviation, relative to noise. Near 0
// means separate echoes, and 1 means a tail as dense as Gaussian noise.
function echoDensity(d,from,to){
 const s=rmsOf(d,from,to);let n=0;
 for(let i=from;i<to;i++)if(Math.abs(d[i])>s)n++;
 return n/(to-from)/.3173;
}
// Largest value of the band-limited signal between samples, at 4 times the rate.
function peakOver(d){
 let peak=peakOf(d);
 for(let phase=1;phase<4;phase++){
  const taps=Array.from({length:48},(_,j)=>{const x=j-23-phase/4,w=.5+.5*Math.cos(Math.PI*x/24.5);return Math.sin(Math.PI*x)/(Math.PI*x)*w;});
  for(let i=23;i<d.length-25;i++){let y=0;for(let j=0;j<48;j++)y+=taps[j]*d[i+j-23];peak=Math.max(peak,Math.abs(y));}
 }
 return peak;
}
export async function effectChecks({test,assert,nap,log,key,verify,until,change,loadDocument}){
 const rate=engine.ctx.sampleRate,enter=typeInto(key);
 await test('Phase 18 · Reverb High-cut and Diffusion',async()=>{
  const hall=values=>{const slot=makeFx('hall');slot.mix=1;Object.assign(slot.values,{modulation:0,damping:20000,predelay:0},values);return slot;};
  const burst=hz=>i=>i<rate*.1?sine(hz,.5,rate)(i):0,frames=Math.round(rate*.7);
  const tail=async(hz,values)=>toDb(rmsOf(await renderInsert(hall(values),frames,burst(hz)),Math.round(rate*.2),frames));
  const [open,cut,openLow,cutLow]=await Promise.all([tail(8000,{}),tail(8000,{highcut:2000}),tail(500,{}),tail(500,{highcut:2000})]);
  log('Phase 18 High-cut 2 kHz, tail change dB at 8 kHz and 500 Hz',cut-open,cutLow-openLow);
  assert(cut-open<-20,'8 kHz '+(cut-open));assert(Math.abs(cutLow-openLow)<.5,'500 Hz '+(cutLow-openLow));
  const density=[],energy=[];
  for(const diffusion of [0,.25,.5,.75,1]){
   const d=await renderInsert(hall({diffusion}),frames,i=>i===0?1:0);
   density.push(echoDensity(d,Math.round(rate*.1),Math.round(rate*.2)));energy.push(toDb(rmsOf(d,0,frames)));
   assert(d.every(Number.isFinite),'invalid sample');
  }
  log('Phase 18 echo density 100 to 200 ms at Diffusion 0, 25, 50, 75, 100%',...density);
  log('Phase 18 Diffusion impulse energy dB',...energy);
  assert(density[0]<.5*density[2]&&density[4]>1.3*density[2]&&density[4]>.7,'density '+density);
  assert(Math.max(...energy)-Math.min(...energy)<3,'level change '+energy);
  // Sweeps across the bypass points of both controls must not click.
  const sweep=await renderInsert(hall({decay:1}),rate,sine(220,.3,rate),{configure:fx=>{
   for(const [key,a,b] of [['highcut',20000,600],['diffusion',0,1]]){
    const p=fx.processor.parameters.get(key);
    p.setValueAtTime(a,0);p.setValueAtTime(a,.3);p.linearRampToValueAtTime(b,.5);p.setValueAtTime(a,.7);
   }
  }});
  let step=0;for(let i=1;i<rate;i++)step=Math.max(step,Math.abs(sweep[i]-sweep[i-1]));
  log('Phase 18 Reverb sweep largest step',step);assert(step<.03,'click '+step);
 });
 await test('Phase 18 · Reverb presets, Advanced section and return level',async()=>{
  const presets=plugins.get('hall').presets;assert(presets.length>=5,'preset count');
  mixerVisible(true);
  try{
   putEffect(17,0,'hall');assert(stripById(17).slots[0].mix===1,'return is not fully wet');
   const picker=()=>$('mixDetail').querySelector('.presetTools select'),v=()=>stripById(17).slots[0].values;
   for(const {name,values} of presets.filter(p=>p.name!=='Default')){
    await verify('Reverb '+name,()=>change(picker(),[...picker().options].find(o=>o.text===name).value));
    assert(JSON.stringify(v())===JSON.stringify(values)&&stripById(17).slots[0].mix===1,name);
   }
   const inside=[...$('mixDetail').querySelectorAll('details [role=slider]')].map(k=>k.getAttribute('aria-label'));
   assert(inside.join()==='Low-cut,High-cut,Diffusion,Modulation,Width','Advanced '+inside);
  }finally{mixerVisible(false);}
 });
 // Drive a live effect with two tones and read its meters next to analysers.
 async function meterCheck(slot,play){
  const ctx=engine.ctx,fx=new InsertEffect({ctx,engine},slot),silent=ctx.createGain(),taps=[ctx.createAnalyser(),ctx.createAnalyser()];
  silent.gain.value=0;const osc=play(ctx,fx.input);
  fx.input.connect(taps[0]);fx.output.connect(taps[1]).connect(silent).connect(ctx.destination);
  try{
   await nap(900);
   const read=async()=>{fx.telemetry=null;fx.processor.port.postMessage('read');await until(()=>fx.telemetry,'telemetry',2000);return fx.telemetry;};
   await read();await nap(150);const stats=await read();
   const [before,after]=taps.map(a=>{const d=new Float32Array(2048);a.getFloatTimeDomainData(d);return {rms:rmsOf(d,0,2048),peak:peakOf(d)};});
   return {stats,before,after};
  }finally{osc.forEach(o=>{o.stop();o.disconnect();});taps.forEach(a=>a.disconnect());silent.disconnect();fx.dispose();}
 }
 const tone=(hz,level)=>(ctx,input)=>{const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=hz;g.gain.value=level;o.connect(g).connect(input);o.start();return [o];};
 await test('Phase 18 · one Limiter in Essentials with input, reduction and output meters',async()=>{
  const slot=makeFx('limiter2');Object.assign(slot.values,{threshold:-12,ceiling:-3,release:100});
  const {stats,before,after}=await meterCheck(slot,tone(440,.8)),measured=toDb(before.rms/after.rms);
  log('Phase 18 Limiter meter and measured reduction dB, input and output meter error dB',stats.reduction,measured,toDb(stats.input/before.peak),toDb(stats.output/after.peak));
  assert(Math.abs(stats.reduction-measured)<1&&Math.abs(measured-(toDb(.8)+12))<1,'reduction');
  assert(Math.abs(toDb(stats.input/before.peak))<.5&&Math.abs(toDb(stats.output/after.peak))<.5,'level meters');
  mixerVisible(true);
  try{
   effectMenu(null,1,0);
   const listed=[...$('content').querySelectorAll('[data-plugin]')].filter(b=>/limiter/i.test(b.textContent));
   assert(listed.map(b=>b.dataset.plugin+':'+b.dataset.group).sort().join()==='limiter2:Essentials,limiter:Legacy','picker '+listed.map(b=>b.textContent));
   assert(listed.find(b=>b.dataset.plugin==='limiter2').textContent.startsWith('Limiter'),'label');
   listed.find(b=>b.dataset.plugin==='limiter2').click();
   assert(['dynIn','reduction','dynOut'].every(id=>$(id)),'meters missing');
   stripById(1).slots[0].values.threshold=-30;engine.sync();engine.play();
   await until(()=>parseFloat($('reductionText').textContent)>3&&$('dynHint').textContent.includes('turned down'),'visible reduction',4000);
  }finally{engine.halt();mixerVisible(false);}
 });
 const finisher=(amount,mode='A')=>{const slot=makeFx('finisher');Object.assign(slot.values,{amount,mode});return slot;};
 await test('Phase 18 · Finisher levels, ceiling and exact zero',async()=>{
  // The test mix is the starter song without its master limiter, peaking at -3 dBFS.
  const p=createProject();p.master.slots.fill(null);await loadDocument(toDocument(p,'Mix'));
  const song=(await renderAudio('pattern')).getChannelData(0),frames=Math.min(song.length,Math.round(rate*2));
  const trim=10**(-3/20)/peakOf(song,0,frames),mix=i=>i<frames?song[i]*trim:0,delay=15+Math.round(rate*.004);
  const flat=await renderInsert(finisher(0,'B'),frames,mix);let error=0;
  for(let i=delay;i<frames;i++)error=Math.max(error,Math.abs(flat[i]-Math.fround(mix(i-delay))));
  const start=toDb(rmsOf(flat,0,frames));log('Phase 18 Finisher Amount 0 largest sample error, mix RMS dB',error,start);
  assert(error<1e-6,'zero is not neutral '+error);
  await Promise.all(['A','B','C','D'].map(async mode=>{
   const rise=[0];let last;
   for(const amount of [.25,.5,.75,1]){last=await renderInsert(finisher(amount,mode),frames,mix);rise.push(toDb(rmsOf(last,0,frames))-start);}
   const peak=toDb(peakOf(last)),over=toDb(peakOver(last));
   log('Phase 18 Finisher '+mode+' RMS rise dB at 0, 25, 50, 75 and 100%',...rise.map(x=>Number(x.toFixed(2))));
   log('Phase 18 Finisher '+mode+' at 100%, sample peak and 4x peak dBFS',peak,over);
   assert(rise.every((x,i)=>!i||x>=rise[i-1]),mode+' gets quieter '+rise);
   assert(rise[4]>=4,mode+' rise '+rise[4]);assert(peak<=-.3,mode+' peak '+peak);
  }));
 });
 await test('Phase 18 · Finisher latency, aligned dry path, silence and live capture',async()=>{
  const delay=15+Math.round(rate*.004),frames=Math.round(rate*.5);
  assert(effectLatency(finisher(.5),rate)===delay,'reported latency');
  for(const [amount,mix,bypass] of [[0,1,false],[.5,1,false],[1,.5,false],[1,1,true]]){
   const slot=finisher(amount,'C');slot.mix=mix;slot.bypass=bypass;
   const d=await renderInsert(slot,4096,i=>i===1000?.1:0);let at=0;
   for(let i=0;i<d.length;i++)if(Math.abs(d[i])>Math.abs(d[at]))at=i;
   log('Phase 18 Finisher impulse delay, reported',at-1000,delay);assert(Math.abs(at-1000-delay)<=1,'delay '+(at-1000));
  }
  const quiet=await renderInsert(finisher(1,'B'),frames,()=>0);assert(quiet.every(x=>x===0),'noise from silence');
  const fade=await renderInsert(finisher(1,'B'),rate*3,i=>i<rate*.5?sine(60,.8,rate)(i):0);
  assert(fade.every(Number.isFinite)&&peakOf(fade,rate*2,rate*3)===0,'tail '+peakOf(fade,rate*2,rate*3));
  const slot=finisher(.7,'D'),main=i=>.6*Math.sin(2*Math.PI*110*i/rate)*(i%9600<4800?1:.2),n=Math.round(rate*.4);
  const offline=await renderInsert(slot,n,main),ctx=engine.ctx,fx=new InsertEffect({ctx,engine},slot),buffer=ctx.createBuffer(2,n,rate),node=ctx.createBufferSource();
  for(let ch=0;ch<2;ch++){const d=buffer.getChannelData(ch);for(let i=0;i<n;i++)d[i]=main(i);}
  node.buffer=buffer;node.connect(fx.input);let tap;
  try{
   tap=await armCapture(ctx,fx.output,n);node.start(tap.start);const live=await tap.record();let diff=0;
   for(let i=0;i<n;i++)diff=Math.max(diff,Math.abs(live[i*2]-offline[i]));
   log('Phase 18 Finisher live vs offline',diff);assert(diff<1e-4,'difference '+diff);
  }finally{tap?.close();node.disconnect();fx.dispose();}
  // Mode and Amount jumps while sound plays.
  const jump=await renderInsert(finisher(.6),rate,sine(100,.3,rate),{configure:x=>{
   const m=x.processor.parameters;m.get('mode').setValueAtTime(2,.4);m.get('amount').setValueAtTime(.6,.6);m.get('amount').linearRampToValueAtTime(0,.8);
  }});
  let step=0;for(let i=1;i<rate;i++)step=Math.max(step,Math.abs(jump[i]-jump[i-1]));
  log('Phase 18 Finisher largest step across a mode change',step);assert(step<.03,'click '+step);
 });
 await test('Phase 18 · Finisher meters, presets, Mode, typed entry, wheel, reset and automation',async()=>{
  // A low tone below the limiter: only the compressor turns it down.
  const {stats,before,after}=await meterCheck(finisher(1,'A'),tone(440,.8));
  log('Phase 18 Finisher reduction meter, input and output meter error dB',stats.reduction,toDb(stats.input/before.peak),toDb(stats.output/after.peak));
  assert(stats.reduction>6&&Math.abs(toDb(stats.input/before.peak))<.5&&Math.abs(toDb(stats.output/after.peak))<.5,'meters');
  mixerVisible(true);
  try{
   effectMenu(null,0,1);const item=$('content').querySelector('[data-plugin=finisher]');assert(item.dataset.group==='Essentials','group');item.click();
   const knob=()=>$('mixDetail').querySelector('[aria-label=Amount]'),v=()=>stripById(0).slots[1].values;
   assert($('mixDetail').querySelectorAll('.fxPanel .fxParams [role=slider]').length===1,'one knob');
   await verify('Type Amount',()=>enter(knob(),'80%'));assert(v().amount===.8,'typed');
   await verify('Wheel Amount',()=>{knob().dispatchEvent(new WheelEvent('wheel',{deltaY:-100,bubbles:true,cancelable:true}));flushWheel();});assert(v().amount>.8,'wheel');
   await verify('Reset Amount',()=>knob().dispatchEvent(new MouseEvent('dblclick',{bubbles:true})));assert(v().amount===.35,'reset');
   const modes=()=>[...$('mixDetail').querySelectorAll('[role=radio]')];
   assert(modes().length===4&&modes().every(b=>b.title.length>12),'mode help');
   await verify('Choose Mode',()=>modes()[2].click());assert(v().mode==='C'&&modes()[2].getAttribute('aria-checked')==='true','mode');
   const picker=()=>$('mixDetail').querySelector('.presetTools select'),used=new Set();
   for(const {name} of plugins.get('finisher').presets.filter(x=>x.name!=='Default')){
    await verify('Finisher '+name,()=>change(picker(),[...picker().options].find(o=>o.text===name).value));used.add(v().mode);
   }
   assert(used.size===4,'a preset per mode');
   engine.play();await until(()=>parseFloat($('reductionText').textContent)>.5&&$('dynHint').textContent.includes('Peaks')||$('dynHint').textContent.includes('Working'),'visible reduction',4000);engine.halt();
  }finally{engine.halt();mixerVisible(false);}
  const p=createProject(),fx=makeFx('finisher'),target=effectTarget(fx,'amount');p.master.slots[1]=fx;p.mode='song';
  const clip=newAutomation(newId(),target,2,0,16,0);clip.points[1].value=1;p.playlist.clips.push(clip);
  await loadDocument(toDocument(p,'Amount sweep'));songSeek(8);
  const param=engine.mixer.strips[0].path.effects[1].processor.parameters.get('amount');
  await until(()=>Math.abs(param.value-.5)<.02,'automated amount',1500);
 });
}
