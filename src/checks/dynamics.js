import {$} from '../ui/dom.js';
import {Project,createProject,makeFx,newId,pianoNote,stripById,toDocument} from '../core/project.js';
import {effectTarget,newAutomation,targetInfo} from '../core/automation.js';
import {AudioEngine,disposeGraph,engine} from '../engine/audio-engine.js';
import {renderAudio} from '../engine/export.js';
import {armCapture} from './live-capture.js';
import {songSeek} from '../ui/playlist.js';
import {InsertEffect} from '../engine/effects.js';
import {loadCrusher} from '../engine/worklets.js';
import {flushWheel} from '../ui/controls.js';
import {travelHistory} from '../ui/history.js';
import {effectMenu,mixerVisible,mixView,putEffect,renderInspector,response} from '../ui/mixer.js';

export const toDb=x=>20*Math.log10(Math.max(1e-12,x));
// Analogue prototypes, written independently of the worklet's coefficients.
// x is frequency relative to the band. Returns the designed gain in dB.
export function eqDesign(type,x,gain,q,steep){
 const mag=(re,im)=>Math.hypot(re,im),A=10**(gain/40),low=1-x*x;
 if(type==='Peak')return toDb(mag(low,x*A/q)/mag(low,x/(A*q)));
 const m=Math.sqrt(A)/q*x;
 if(type==='Low shelf')return toDb(A*mag(A-x*x,m)/mag(1-A*x*x,m));
 if(type==='High shelf')return toDb(A*mag(1-A*x*x,m)/mag(A-x*x,m));
 if(type==='Notch')return toDb(Math.abs(low)/mag(low,x/q));
 if(type==='Band-pass'){
  const n=steep?4:2,s=q*Math.sqrt(2**(1/n)-1);
  return n*toDb(x/s/mag(low,x/s));
 }
 return (steep?[.5412,1.3066*q/.70711]:[q]).reduce((sum,r)=>sum+toDb((type==='High-pass'?x*x:1)/mag(low,x/r)),0);
}
// Render one production insert, with an optional key signal.
export async function renderInsert(slot,frames,main,{key=null,rate=engine.ctx.sampleRate,configure}={}){
 const host={ctx:new OfflineAudioContext(2,frames,rate)};
 await loadCrusher(host);
 const ctx=host.ctx,fx=new InsertEffect({ctx,engine:host},slot);
 const play=(fn,input)=>{
  const buffer=ctx.createBuffer(2,frames,rate);
  for(let ch=0;ch<2;ch++){const data=buffer.getChannelData(ch);for(let i=0;i<frames;i++)data[i]=fn(i,ch);}
  const node=ctx.createBufferSource();node.buffer=buffer;node.connect(input);node.start();
 };
 play(main,fx.input);if(key)play(key,fx.keyInput);
 configure?.(fx);fx.output.connect(ctx.destination);
 const result=await ctx.startRendering();
 fx.dispose();return result.getChannelData(0);
}
function gainAt(impulse,hz,rate){
 let re=0,im=0;
 for(let i=0;i<impulse.length;i++){const w=2*Math.PI*hz*i/rate;re+=impulse[i]*Math.cos(w);im-=impulse[i]*Math.sin(w);}
 return toDb(Math.hypot(re,im));
}

export const peakOf=(d,a=0,b=d.length)=>{let p=0;for(let i=a;i<b;i++)p=Math.max(p,Math.abs(d[i]));return p;};
export const rmsOf=(d,a,b)=>{let s=0;for(let i=a;i<b;i++)s+=d[i]*d[i];return Math.sqrt(s/(b-a));};
export const sine=(hz,level,rate)=>i=>level*Math.sin(2*Math.PI*hz*i/rate);
// Drive two real mixer strips and listen to the master, fully offline.
async function renderStrips(slots,signals,frames,rate){
 const saved=Project.mixer.map(s=>[s.slots,s.mute]),master=Project.master.slots;
 const host=new AudioEngine();host.ctx=new OfflineAudioContext(2,frames,rate);host.noise=engine.noise;
 try{
  Project.master.slots=Array(6).fill(null);
  for(const [id,list] of Object.entries(slots)){
   Project.mixer[id-1].slots=[...list,...Array(6-list.length).fill(null)];Project.mixer[id-1].mute=Number(id)===1;
  }
  Project.master.volume=1;Project.mixer.forEach(s=>s.sends.fill(0));
  await loadCrusher(host);host.connectGraph();
  for(const [id,fn] of Object.entries(signals)){
   const buffer=host.ctx.createBuffer(2,frames,rate);
   for(let ch=0;ch<2;ch++){const d=buffer.getChannelData(ch);for(let i=0;i<frames;i++)d[i]=fn(i);}
   const node=host.ctx.createBufferSource();node.buffer=buffer;node.connect(host.mixer.strips[id].input);node.start();
  }
  return (await host.ctx.startRendering()).getChannelData(0);
 }finally{
  disposeGraph(host);Project.master.slots=master;
  Project.mixer.forEach((s,i)=>{[s.slots,s.mute]=saved[i];});
 }
}

export const typeInto=key=>(node,text)=>{
 node.focus();key('Enter',{},node);
 const input=document.querySelector('.valueBox[open] input');
 input.value=text;key('Enter',{},input);
};
export async function dynamicsChecks({test,assert,nap,log,gesture,key,verify,until,change,loadDocument}){
 const rate=engine.ctx.sampleRate,enter=typeInto(key);
 await test('Phase 17 · EQ band types match their design at centre and one octave away',async()=>{
  let worst=0;
  for(const type of ['Low-pass','Band-pass','High-pass','Notch','Low shelf','Peak','High shelf'])for(const steep of [false,true]){
   if(steep&&!type.endsWith('pass'))continue;
   const slot=makeFx('eq7');
   Object.assign(slot.values,{b3Type:type,b3Hz:1000,b3Gain:9,b3Q:1,b3Slope:steep?'24 dB/oct':'12 dB/oct'});
   const data=await renderInsert(slot,rate/2,i=>i?0:1),row=[];
   for(const x of [.5,1,2]){
    const got=gainAt(data,1000*x,rate),want=eqDesign(type,x,9,1,steep);
    row.push(Number(got.toFixed(3)));
    // A notch has no finite design gain at its centre.
    if(want<-100)assert(got<-60,'notch depth '+got);
    else{worst=Math.max(worst,Math.abs(got-want));assert(Math.abs(got-want)<.5,type+' at '+x+' measured '+got+' design '+want);}
   }
   log('Phase 17 EQ dB at 500, 1000, 2000 Hz',type,steep?24:12,...row);
  }
  log('Phase 17 EQ worst design error dB',worst);
 });
 await test('Phase 17 · EQ solo mutes the other bands and Off passes audio unchanged',async()=>{
  const slot=makeFx('eq7');
  Object.assign(slot.values,{b1Gain:12,b3Hz:1000,b3Gain:6,b5Type:'Low-pass',b5Hz:3000});
  const read=async()=>{const d=await renderInsert(slot,rate/2,i=>i?0:1);return [160,1000,8000].map(hz=>gainAt(d,hz,rate));};
  const all=await read();slot.values.solo='Band 4';
  const solo=await read();slot.values.b3Type='Off';
  const off=await read();
  log('Phase 17 EQ solo dB',all,solo,off);
  assert(all[0]>11&&all[2]<-10,'other bands inactive before solo');
  assert(Math.abs(solo[0])<.2&&Math.abs(solo[1]-6)<.05&&Math.abs(solo[2])<.2,'solo');
  assert(off.every(x=>Math.abs(x)<1e-4),'off band');
 });
 await test('Phase 17 · EQ graph gestures, typed width, reset and undo',async()=>{
  mixerVisible(true);putEffect(1,0,'eq7');await nap(40);
  try{
   const canvas=()=>$('eqCurve'),v=()=>stripById(1).slots[0].values;
   const at=k=>[canvas().clientWidth*Math.log10(v()['b'+k+'Hz']/20)/3,canvas().clientHeight*(.5-v()['b'+k+'Gain']/48)];
   const mouse=(type,k,props={})=>{
    const r=canvas().getBoundingClientRect(),[x,y]=at(k);
    canvas().dispatchEvent(new (type==='wheel'?WheelEvent:MouseEvent)(type,{clientX:r.left+x,clientY:r.top+y,bubbles:true,cancelable:true,...props}));
   };
   const [x,y]=at(3);
   await verify('Drag EQ band',()=>gesture(canvas(),[x,y],[x+30,y-canvas().clientHeight*6/48]));
   assert(canvas().clientHeight>=100,'the graph is '+canvas().clientHeight+' high');
   assert(v().b3Hz>1500&&v().b3Hz<4000&&Math.abs(v().b3Gain-6)<.3,'drag '+v().b3Hz+' '+v().b3Gain);
   const q=v().b3Q;
   await verify('Wheel EQ band',()=>{mouse('wheel',3,{deltaY:-300});flushWheel();});
   assert(v().b3Q<q,'wheel up should widen');
   await until(()=>Math.max(...response)>5.5,'graph follows',3000);
   mouse('contextmenu',3);
   await verify('EQ type menu',()=>[...$('menu').querySelectorAll('button')].find(b=>b.textContent==='High-pass').click());
   assert(v().b3Type==='High-pass','type menu');
   const at3=()=>{const [a,b]=at(3);return [a,canvas().clientHeight*.5];};
   await verify('EQ solo',()=>gesture(canvas(),at3(),at3(),{shiftKey:true}));
   assert(v().solo==='Band 4','shift click');
   gesture(canvas(),at3(),at3(),{shiftKey:true});assert(v().solo==='None','unsolo');
   await verify('EQ band reset',()=>gesture(canvas(),at3(),at3(),{altKey:true}));
   assert(v().b3Type==='Peak'&&v().b3Hz===1000&&v().b3Gain===0&&v().b3Q===1,'alt click reset');
   const width=()=>$('mixDetail').querySelector('[aria-label="Band 4 width"]');
   await verify('Type EQ width',()=>enter(width(),'2 oct'));
   assert(Math.abs(v().b3Q-.6667)<.001,'typed width '+v().b3Q);
   await verify('Reset EQ width',()=>width().dispatchEvent(new MouseEvent('dblclick',{bubbles:true})));
   assert(v().b3Q===1,'exact default after reset');
   const type=$('mixDetail').querySelector('[aria-label="Band 1 type"]');
   change(type,'High-pass');
   assert(!$('mixDetail').querySelector('[aria-label="Band 1 slope"]').disabled,'slope for pass type');
   travelHistory(false);
  }finally{mixerVisible(false);}
 });
 // One bar with a kick on every beat into Insert 1 and a held note on Insert 3.
 function duckProject(){
  const p=createProject(true),pattern=p.patterns[0],kick=p.channels[0],pad=p.channels.at(-1);
  p.tempo=120;p.master.volume=1;p.master.slots.fill(null);p.mixer.forEach(s=>s.sends.fill(0));
  for(const i of [0,4,8,12])pattern.tracks[kick.id][i].on=true;
  Object.assign(pad,{route:3});pad.synth.lfos.forEach(l=>l.depth=0);
  Object.assign(pad.synth.amp,{attack:.001,decay:.001,sustain:1});Object.assign(pad.synth,{amount:0,cutoff:12000});
  pattern.notes[pad.id].push(pianoNote(57,0,16,.8));
  return p;
 }
 await test('Phase 17 · Compressor steady reduction, knees, upward ratio and plain path',async()=>{
  const frames=rate,slot=makeFx('compressor2'),level=10**(-10/20);
  const measure=async(values,options)=>{
   Object.assign(slot.values,{threshold:-30,ratio:4,gain:0,attack:5,release:200,knee:'Hard',sidechain:'None'},values);
   const d=await renderInsert(slot,frames,sine(1000,level,rate),options);
   return [toDb(rmsOf(d,rate*.7|0,frames)/(level/Math.SQRT2)),d];
  };
  for(const [values,want] of [[{},-15],[{knee:'Medium'},-15],[{knee:'Vintage'},-15],[{knee:'Soft'},-15],[{gain:6},-9],
   [{ratio:.5,threshold:-20},10],[{threshold:-5},0],[{ratio:30},-20*29/30]]){
   const [got]=await measure(values);
   log('Phase 17 compressor dB',JSON.stringify(values),want,got);
   assert(Math.abs(got-want)<.5,JSON.stringify(values)+' expected '+want+' got '+got);
  }
  const [,plain]=await measure({}),[,self]=await measure({sidechain:'Insert 1'},{key:sine(1000,level,rate)});
  const [,ignored]=await measure({sidechain:'None'},{key:sine(100,1,rate)});
  let same=0,unused=0;
  for(let i=0;i<frames;i++){same=Math.max(same,Math.abs(plain[i]-self[i]));unused=Math.max(unused,Math.abs(plain[i]-ignored[i]));}
  log('Phase 17 compressor None vs plain max difference',same,unused);
  assert(same===0&&unused===0,'plain path');
 });
 await test('Phase 17 · kick ducks a pad in a song, even from a muted insert',async()=>{
  const p=duckProject(),slot=makeFx('compressor2');
  Object.assign(slot.values,{threshold:-30,ratio:8,attack:2,release:190,sidechain:'Insert 1'});
  const render=async edit=>{edit?.();await loadDocument(toDocument(p,'Duck'));return (await renderAudio('pattern')).getChannelData(0).slice();};
  p.mixer[0].mute=true;
  const dry=await render(),ducked=await render(()=>p.mixer[2].slots[0]=slot);
  const only=await render(()=>{p.mixer[0].mute=false;p.mixer[2].mute=true;p.mixer[2].slots[0]=null;});
  // The expected cut comes from the kick's own peak, not from the processor.
  const peak=toDb(peakOf(only)),formula=(peak+30)*(1-1/8),chosen=12,beat=rate/2;
  let measured=Infinity;
  for(const n of [1,2,3]){
   let deepest=0;
   for(let a=n*beat;a<n*beat+rate*.12;a+=rate*.005)deepest=Math.min(deepest,toDb(rmsOf(ducked,a|0,(a|0)+rate*.01)/rmsOf(dry,a|0,(a|0)+rate*.01)));
   measured=Math.min(measured,-deepest);
  }
  const before=toDb(rmsOf(ducked,2*beat-rate*.02|0,2*beat-10)/rmsOf(dry,2*beat-rate*.02|0,2*beat-10));
  log('Phase 17 kick peak, formula, required and measured duck dB',peak,formula,chosen,measured,'before next kick',before);
  assert(measured>=chosen&&measured<=formula+.5,'duck '+measured+' formula '+formula);
  assert(before>-6,'no recovery between kicks '+before);
 });
 await test('Phase 17 · sidechain live capture matches offline',async()=>{
  const slot=makeFx('compressor2'),frames=Math.round(rate*.4);
  Object.assign(slot.values,{threshold:-28,ratio:6,attack:3,release:60,gain:2,knee:'Soft',sidechain:'Insert 1'});
  const main=sine(330,.3,rate),key=i=>i%Math.round(rate*.1)<rate*.03?.7*Math.sin(2*Math.PI*70*i/rate):0;
  const offline=await renderInsert(slot,frames,main,{key});
  const ctx=engine.ctx,fx=new InsertEffect({ctx,engine},slot),nodes=[main,key].map((fn,n)=>{
   const buffer=ctx.createBuffer(2,frames,rate);
   for(let ch=0;ch<2;ch++){const d=buffer.getChannelData(ch);for(let i=0;i<frames;i++)d[i]=fn(i);}
   const node=ctx.createBufferSource();node.buffer=buffer;node.connect(n?fx.keyInput:fx.input);return node;
  });
  let tap;
  try{
   tap=await armCapture(ctx,fx.output,frames);nodes.forEach(n=>n.start(tap.start));
   const live=await tap.record();let diff=0;
   for(let i=0;i<frames;i++)diff=Math.max(diff,Math.abs(live[i*2]-offline[i]));
   log('Phase 17 sidechain live vs offline',diff);assert(diff<1e-4,'difference '+diff);
  }finally{tap?.close();nodes.forEach(n=>n.disconnect());fx.dispose();}
 });
 await test('Phase 17 · key and audio stay aligned behind processors with latency',async()=>{
  const frames=Math.round(rate*.3),onset=Math.round(rate*.2),step=(a,b)=>i=>i<onset?a:b;
  const fx=(type,values)=>{const f=makeFx(type);Object.assign(f.values,values);return f;};
  const limiter=ms=>fx('limiter2',{threshold:0,ceiling:0,lookahead:ms}),clean=()=>fx('shape',{drive:0,curve:'Hard',output:0,tone:20000});
  const duck=()=>fx('compressor2',{threshold:-40,ratio:30,attack:0,release:4000,knee:'Hard',sidechain:'Insert 1'});
  for(const [name,source,target] of [['none',[],[]],['key late',[limiter(10)],[]],['audio late',[],[limiter(4),limiter(7)]],
   ['both',[limiter(10)],[limiter(3)]],['2x shaper on key',[clean()],[]],['classic compressor on key',[fx('compressor',{threshold:0,ratio:1,knee:0,makeup:0})],[]],
   ['bypassed limiter on key',[Object.assign(limiter(10),{bypass:true})],[]]]){
   const d=await renderStrips({1:source,3:[...target,duck()]},{1:step(0,.5),3:step(.1,.2)},frames,rate);
   // The pad steps from .1 to .2 on the same frame as the key starts. Any
   // sample at .2 is audio ahead of its key, any quiet .1 is audio behind.
   const cut=d.at(-1)/.2;let first=-1,early=0,late=0;
   for(let i=Math.round(rate*.1);i<frames;i++){
    if(Math.abs(d[i]-.2)<.004)early++;
    if(Math.abs(d[i]-.1*cut)<1e-4&&cut<.5)late++;
    if(first<0&&Math.abs(d[i]-.1)>.02)first=i-onset;
   }
   log('Phase 17 key alignment',name,'audio delay',first,'early',early,'late',late,'cut dB',toDb(cut));
   assert(cut<.1&&early<=(name.startsWith('2x')?8:name.startsWith('classic')?1:0)&&late<=(name.startsWith('classic')?1:0),name+' misaligned '+early+' / '+late);
  }
 });
 await test('Phase 17 · reduction meter agrees with measured reduction',async()=>{
  const ctx=engine.ctx,slot=makeFx('compressor2');
  Object.assign(slot.values,{threshold:-30,ratio:4,attack:5,release:200,knee:'Hard',sidechain:'Insert 1'});
  const fx=new InsertEffect({ctx,engine},slot),silent=ctx.createGain(),tapIn=ctx.createAnalyser(),tapOut=ctx.createAnalyser();
  silent.gain.value=0;const osc=[[440,.25],[90,.4]].map(([hz,level],n)=>{
   const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=hz;g.gain.value=level;o.connect(g).connect(n?fx.keyInput:fx.input);o.start();return o;
  });
  fx.input.connect(tapIn);fx.output.connect(tapOut).connect(silent).connect(ctx.destination);
  try{
   await nap(900);
   const read=async()=>{fx.telemetry=null;fx.processor.port.postMessage('read');await until(()=>fx.telemetry,'telemetry',2000);return fx.telemetry;};
   await read();await nap(150);const stats=await read();
   const level=a=>{const d=new Float32Array(2048);a.getFloatTimeDomainData(d);return rmsOf(d,0,2048);};
   const measured=toDb(level(tapIn)/level(tapOut)),want=(toDb(.4)+30)*.75;
   log('Phase 17 meter, measured and expected reduction dB',stats.reduction,measured,want);
   assert(Math.abs(stats.reduction-measured)<1&&Math.abs(measured-want)<1,'meter '+stats.reduction+' measured '+measured);
  }finally{osc.forEach(o=>{o.stop();o.disconnect();});tapIn.disconnect();tapOut.disconnect();silent.disconnect();fx.dispose();}
 });
 await test('Phase 17 · feedback cannot be chosen and links swap safely while running',async()=>{
  mixerVisible(true);
  try{
   putEffect(3,0,'compressor2');
   const picker=()=>$('mixDetail').querySelector('[aria-label=Sidechain]'),listed=()=>[...picker().options].map(o=>o.value);
   assert(listed().length===16&&!listed().includes('Insert 3'),'own insert listed');
   await verify('Choose sidechain',()=>change(picker(),'Insert 1'));
   const link=()=>[...engine.mixer.keys.values()].map(k=>k.from+'>'+k.to).join();
   assert(link()==='1>3','link '+link());
   const output=id=>$('mixStrip'+id).querySelector('select');
   assert([...output(3).options].find(o=>o.value==='1').disabled,'route back is selectable');
   change(output(3),1);assert(stripById(3).output===0,'loop accepted');
   putEffect(1,0,'compressor2');assert(!listed().includes('Insert 3')&&!listed().includes('Insert 1'),'reverse key listed');
   change(output(3),5);putEffect(5,0,'compressor2');
   assert(listed().includes('Insert 3')&&listed().includes('Insert 1'),'valid sources missing');
   mixView.id=1;renderInspector();assert(!listed().includes('Insert 5'),'indirect loop listed');
   // Reverse the link in one edit. The old one must retire before the new.
   stripById(3).slots[0].values.sidechain='None';stripById(1).slots[0].values.sidechain='Insert 3';stripById(1).output=0;
   engine.mixer.sync();await until(()=>link()==='3>1','reversed link',2000);
   stripById(1).slots[0].values.sidechain='None';stripById(1).output=3;engine.mixer.sync();
   await until(()=>engine.mixer.strips[1].route.active.id===3&&!link(),'route after unlink',2000);
   stripById(1).output=0;stripById(3).slots[0].values.sidechain='Insert 1';engine.mixer.sync();
   stripById(3).slots[0].values.sidechain='None';stripById(3).slots[0]=null;stripById(3).output=1;engine.mixer.sync();
   await until(()=>engine.mixer.strips[3].route.active.id===1,'fading key blocks route for ever',2000);
  }finally{mixerVisible(false);}
 });
 await test('Phase 17 · Kick sidechain preset, groups, meter and old plugins',async()=>{
  const p=duckProject();await loadDocument(toDocument(p,'Preset'));mixerVisible(true);
  try{
   effectMenu(null,3,0);
   for(const [id,group] of [['compressor2','Essentials'],['compressor','Legacy'],['duck','Legacy']])
    assert($('content').querySelector('[data-plugin='+id+']').dataset.group===group,'group '+id);
   $('content').querySelector('[data-plugin=compressor2]').click();
   const presets=()=>$('mixDetail').querySelector('.presetTools select');
   const load=()=>change(presets(),[...presets().options].find(o=>o.text==='Kick sidechain').value);
   const music=()=>JSON.stringify([Project.channels,Project.patterns]),before=music();
   const voices=engine.voices.size;
   await verify('Kick sidechain preset',load);
   const v=()=>stripById(mixView.id).slots[0].values;
   assert(v().sidechain==='Insert 1'&&engine.voices.size>=voices&&music()===before,'preset or audition');
   engine.play();await until(()=>parseFloat($('reductionText').textContent)>8,'visible reduction',4000);
   log('Phase 17 visible reduction',$('reductionText').textContent,$('dynHint').textContent);engine.halt();
   // The kick moved, so the factory preset follows it.
   Project.channels[0].route=6;engine.sync();load();
   assert(v().sidechain==='Insert 6'&&presets().selectedOptions[0].text==='Kick sidechain','follow kick '+v().sidechain);
   Project.channels[0].route=1;engine.sync();putEffect(1,0,'compressor2');load();
   assert(v().sidechain==='None'&&$('toast').textContent.includes('cannot control'),'preset on the kick insert');
  }finally{engine.halt();mixerVisible(false);}
 });
 await test('Phase 17 · Compressor typed entry, wheel, reset and automation',async()=>{
  mixerVisible(true);putEffect(3,0,'compressor2');
  try{
   const knob=label=>$('mixDetail').querySelector('[aria-label='+label+']'),v=()=>stripById(3).slots[0].values;
   await verify('Type threshold',()=>enter(knob('Threshold'),'-36 dB'));assert(v().threshold===-36,'typed');
   await verify('Type ratio',()=>enter(knob('Ratio'),'8:1'));assert(v().ratio===8,'typed ratio');
   await verify('Type release',()=>enter(knob('Release'),'1.5 s'));assert(v().release===1500,'typed seconds');
   await verify('Wheel threshold',()=>{knob('Threshold').dispatchEvent(new WheelEvent('wheel',{deltaY:-100,bubbles:true,cancelable:true}));flushWheel();});
   assert(v().threshold>-36,'wheel');
   await verify('Reset threshold',()=>knob('Threshold').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})));
   assert(v().threshold===-20,'reset');
  }finally{mixerVisible(false);}
  const p=createProject(),fx=makeFx('compressor2'),target=effectTarget(fx,'threshold');p.mixer[2].slots[0]=fx;p.mode='song';
  const clip=newAutomation(newId(),target,2,0,16,0);clip.points[1].value=1;p.playlist.clips.push(clip);
  await loadDocument(toDocument(p,'Threshold sweep'));songSeek(8);
  const param=engine.mixer.strips[3].path.effects[0].processor.parameters.get('threshold');
  const want=targetInfo(target,Project).axis.value(.5);
  await until(()=>Math.abs(param.value-want)<.05,'automated threshold '+want,1500);
 });
 await test('Phase 17 · Gate levels, open error and click-free transitions',async()=>{
  const hz=500,loud=.5,quiet=10**(-46/20),a=Math.round(rate*.4),b=Math.round(rate*.9),frames=Math.round(rate*1.8);
  // Phase-continuous, starting each section at a zero crossing.
  const main=i=>(i>=a&&i<b?loud:quiet)*Math.sin(2*Math.PI*hz*i/rate),ahead=Math.round(rate*.002);
  for(const closed of [0,.1,.5,1]){
   const slot=makeFx('gate');Object.assign(slot.values,{threshold:-40,release:80,closed});
   const d=await renderInsert(slot,frames,main);
   const level=(from,to,ref)=>toDb(rmsOf(d,Math.round(from*rate),Math.round(to*rate))/(ref/Math.SQRT2));
   const below=[level(.1,.35,quiet),level(1.4,1.75,quiet)],above=level(.45,.85,loud),want=toDb(closed);
   let step=0,first=0;
   for(let i=ahead+1;i<frames;i++)step=Math.max(step,Math.abs(d[i]-d[i-1]));
   for(let i=a;i<a+rate/hz;i++)first=Math.max(first,Math.abs(d[i+ahead]-main(i)));
   // Steepest slope of the tone plus the steepest slope of the ramp.
   const bound=loud*(2*Math.PI*hz/rate+1.5/ahead);
   log('Phase 17 gate closed level, below dB, above error dB, largest step, bound, first cycle error',closed,below,above,step,bound,first);
   if(closed)assert(below.every(x=>Math.abs(x-want)<.5),'closed level '+below);else assert(below.every(x=>x<-100),'not silent '+below);
   assert(Math.abs(above)<.1&&first<1e-6,'open error '+above+' '+first);
   assert(step<=bound,'step '+step+' bound '+bound);
  }
  // A low note stays open between its peaks.
  const slot=makeFx('gate');Object.assign(slot.values,{threshold:-20,release:5});
  const low=await renderInsert(slot,rate,i=>.2*Math.sin(2*Math.PI*30*i/rate));let worst=0;
  for(let i=Math.round(rate*.1);i<rate;i++)worst=Math.max(worst,Math.abs(low[i]-Math.fround(.2*Math.sin(2*Math.PI*30*(i-ahead)/rate))));
  log('Phase 17 gate 30 Hz error',worst);assert(worst<1e-6,'chatter '+worst);
 });
 await test('Phase 17 · Gate live capture, open lamp, typed entry, wheel and reset',async()=>{
  const slot=makeFx('gate'),frames=Math.round(rate*.4),ctx=engine.ctx;
  Object.assign(slot.values,{threshold:-30,release:40,closed:.2});
  const main=i=>(i%Math.round(rate*.15)<rate*.04?.4:.01)*Math.sin(2*Math.PI*300*i/rate),offline=await renderInsert(slot,frames,main);
  const fx=new InsertEffect({ctx,engine},slot),buffer=ctx.createBuffer(2,frames,rate),node=ctx.createBufferSource();
  for(let ch=0;ch<2;ch++){const d=buffer.getChannelData(ch);for(let i=0;i<frames;i++)d[i]=main(i);}
  node.buffer=buffer;node.connect(fx.input);let tap;
  try{
   tap=await armCapture(ctx,fx.output,frames);node.start(tap.start);const live=await tap.record();let diff=0;
   for(let i=0;i<frames;i++)diff=Math.max(diff,Math.abs(live[i*2]-offline[i]));
   log('Phase 17 gate live vs offline',diff);assert(diff<1e-4,'difference '+diff);
  }finally{tap?.close();node.disconnect();fx.dispose();}
  mixerVisible(true);
  try{
   effectMenu(null,1,0);assert($('content').querySelector('[data-plugin=gate]').dataset.group==='Essentials','group');
   $('content').querySelector('[data-plugin=gate]').click();
   const knob=label=>$('mixDetail').querySelector('[aria-label="'+label+'"]'),v=()=>stripById(1).slots[0].values;
   await until(()=>$('dynLamp').textContent.includes('Closed')&&$('dynHint').textContent.includes('Nothing is playing'),'closed lamp',2000);
   engine.play();await until(()=>$('dynLamp').classList.contains('on'),'open lamp',3000);engine.halt();
   await until(()=>!$('dynLamp').classList.contains('on'),'lamp closes',4000);
   await verify('Type closed level',()=>enter(knob('Closed level'),'25%'));assert(v().closed===.25,'typed percent');
   await verify('Wheel closed level',()=>{knob('Closed level').dispatchEvent(new WheelEvent('wheel',{deltaY:-100,bubbles:true,cancelable:true}));flushWheel();});
   assert(v().closed>.25,'wheel');
   await verify('Reset closed level',()=>knob('Closed level').dispatchEvent(new MouseEvent('dblclick',{bubbles:true})));assert(v().closed===0,'reset');
  }finally{engine.halt();mixerVisible(false);}
 });
}
