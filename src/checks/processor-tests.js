import {armCapture} from './live-capture.js';
// Exercise the production InsertEffect (including the wet/dry worklet)
// against an identical stereo buffer. The live tap outputs only silence.
export async function processorTests({test,assert,log,engine,makeFx,InsertEffect,loadCrusher}){
 const rate=engine.ctx.sampleRate;
 function signal(seconds,fn){
  const data=new Float32Array(Math.round(seconds*rate));
  for(let i=0;i<data.length;i++)data[i]=fn(i);
  return data;
 }
 function source(ctx,data){
  const buffer=ctx.createBuffer(2,data.length,rate);
  for(let i=0;i<2;i++)buffer.copyToChannel(data,i);
  const node=ctx.createBufferSource();node.buffer=buffer;return node;
 }
 // A page that froze for too long came too late to record. Nothing was measured,
 // so it is measured again.
 async function capture(...args){
  for(let turn=1;;turn++)try{return await once(...args);}catch(error){if(!error.late||turn===3)throw error;}
 }
 async function once(slot,data,live,configure){
  const host=live?engine:{ctx:new OfflineAudioContext(2,data.length,rate)};
  if(!live)await loadCrusher(host);
  assert(host.workletsReady,'AudioWorklet required for processor comparison');
  const ctx=host.ctx,node=source(ctx,data),fx=new InsertEffect({ctx,engine:host},slot);
  node.connect(fx.input);
  let tap;
  try{
   if(live){
    tap=await armCapture(ctx,fx.output,data.length);
    node.start(tap.start);
    return await tap.record();
   }
   configure?.(fx);
   fx.output.connect(ctx.destination);node.start();
   const result=await ctx.startRendering(),out=new Float32Array(data.length*2);
   for(let ch=0;ch<2;ch++){
    const a=result.getChannelData(ch);
    for(let i=0;i<a.length;i++)out[i*2+ch]=a[i];
   }
   return out;
  }finally{
   tap?.close();node.disconnect();fx.dispose();
  }
 }
 async function compare(type,data,values){
  const slot=makeFx(type,1);Object.assign(slot.values,values);
  const live=await capture(slot,data,true),offline=await capture(slot,data,false);
  let diff=0,peak=0;
  for(let i=0;i<offline.length;i++){
   diff=Math.max(diff,Math.abs(live[i]-offline[i]));peak=Math.max(peak,Math.abs(live[i]));
  }
  log('Live vs offline',type,diff,peak,rate);
  assert(diff<1e-4&&peak>.001,type+' mismatch '+diff+' peak '+peak);
  return offline;
 }
 const db=x=>20*Math.log10(Math.max(1e-12,x));
 function rms(data,t0,t1,step=2){
  let count=0,sum=0;
  for(let i=Math.round(rate*t0)*step;i<Math.round(rate*t1)*step;i+=step){sum+=data[i]**2;count++;}
  return Math.sqrt(sum/count);
 }
 await test('Phase 12 · Studio EQ live and offline centre gain',async()=>{
  const input=signal(.28,i=>.1*Math.sin(2*Math.PI*1000*i/rate));
  const output=await compare('eq7',input,{b3Gain:9,b3Q:2});
  const gain=db(rms(output,.1,.26)/rms(input,.1,.26,1));
  log('Bell centre dB',gain);assert(Math.abs(gain-9)<.5,'centre gain '+gain);
 });
 await test('Phase 26.3 · W24 a page that freezes just before a live recording does not record silence',async()=>{
  const input=signal(.28,i=>.1*Math.sin(2*Math.PI*1000*i/rate)),start=AudioBufferSourceNode.prototype.start,post=MessagePort.prototype.postMessage;let froze=0;
  // Freeze once, after every check of the clock and right before the recorder is told to start.
  const freeze=()=>{if(froze++)return;const end=performance.now()+700;while(performance.now()<end);};
  AudioBufferSourceNode.prototype.start=function(...a){if(this.buffer?.length===128)freeze();return start.apply(this,a);};
  MessagePort.prototype.postMessage=function(...a){if(Number.isInteger(a[0]))freeze();return post.apply(this,a);};
  try{await compare('eq7',input,{b3Gain:9,b3Q:2});}finally{AudioBufferSourceNode.prototype.start=start;MessagePort.prototype.postMessage=post;}
  assert(froze>1,'froze '+froze);
 });
 await test('Phase 12 · Limiter live and offline sample ceiling and delay',async()=>{
  const level=10**(12/20),cap=10**(-2/20);
  let seed=47;
  const input=signal(.42,i=>{
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   return level*(i<rate*.18?Math.cos(2*Math.PI*997*i/rate):i%3000<1300?seed/2147483648-1:0);
  });
  const params={threshold:-8,ceiling:-2,lookahead:4,makeup:'On'};
  const check=(output,ms)=>{
   const peak=output.reduce((m,x)=>Math.max(m,Math.abs(x)),0);
   const delay=output.findIndex(x=>Math.abs(x)>.001)/2;
   log('Limiter peak dB and frames',ms,db(peak),delay);
   assert(peak<=cap&&peak>cap*.98&&delay===Math.round(rate*ms/1000),'peak '+peak+' delay '+delay);
  };
  check(await compare('limiter2',input,params),4);
  for(const ms of [0,10]){
   const slot=makeFx('limiter2',1);Object.assign(slot.values,params,{lookahead:ms});
   check(await capture(slot,input,false),ms);
  }
 });
 for(const type of ['limiter2','shape'])await test('Phase 13B · 50% wet notch depth · '+type,async()=>{
  const slot=makeFx(type,.5),limiting=type==='limiter2';
  Object.assign(slot.values,limiting?{threshold:-1,ceiling:-1,makeup:'On',lookahead:4}:
   {drive:0,curve:'Hard',bias:0,tone:20000,output:0,oversample:'On'});
  const input=signal(.04,i=>i===32?.125:0),delay=limiting?Math.round(rate*.004):15;
  // Restore the v6 direct dry branch for the control render. All other
  // parameters, including wet DSP, are identical in the two measurements.
  const before=await capture(slot,input,false,fx=>{
   fx.processor.disconnect(fx.dry,1);fx.input.connect(fx.dry);
  }),after=await capture(slot,input,false);
  function notch(data){
   let dc=0,min=Infinity;
   for(let i=0;i<data.length;i+=2)dc+=data[i];
   assert(dc>.1,'missing impulse response');
   for(let bin=900;bin<=1100;bin++){
    const w=Math.PI*bin/(1000*delay);
    let re=0,im=0;
    for(let i=0;i<data.length;i+=2)if(data[i]){
     re+=data[i]*Math.cos(w*i/2);im-=data[i]*Math.sin(w*i/2);
    }
    min=Math.min(min,Math.hypot(re,im)/dc);
   }
   return Math.max(0,-db(min));
  }
  const old=notch(before),now=notch(after);
  log('Notch depth dB',type,old,now,rate);
  assert(old>30&&now<.5,'notches '+old+' / '+now);
 });
 await test('Phase 15 · Makeup Off limits a hot burst below threshold without flat tops',async()=>{
  const slot=makeFx('limiter2',1),cap=10**(-6/20);
  Object.assign(slot.values,{threshold:-1,ceiling:-6,lookahead:4,makeup:'Off'});
  const input=signal(.35,i=>i<rate*.3?4*Math.sin(2*Math.PI*997*i/rate):0);
  const samples=await capture(slot,input,false);
  let peak=0,flat=0,count=0;
  for(let i=Math.round(.05*rate)*2;i<Math.round(.29*rate)*2;i+=2){
   const x=Math.abs(samples[i]);peak=Math.max(peak,x);
   if(Math.abs(x-cap)<1e-6)flat++;
   count++;
  }
  log('Off limiter steady peak / cap fraction',peak,flat/count);
  assert(peak<=cap+1e-7&&peak>=cap*.97&&flat/count<=.01,'peak '+peak+' flat '+flat/count);
 });
 await test('Phase 13B · auto makeup off is unity below threshold',async()=>{
  const input=signal(.08,i=>.1*Math.sin(2*Math.PI*500*i/rate)),slot=makeFx('limiter2',1);
  for(const [choice,expected] of [['Off',0],['On',5]]){
   slot.values.makeup=choice;
   const data=await capture(slot,input,false),gain=db(rms(data,.02,.06)/rms(input,.02,.06,1));
   log('Auto makeup dB',choice,gain);assert(Math.abs(gain-expected)<.01,'gain '+gain);
  }
 });
 await test('Phase 13B · hall size sweep, decay steps, idle tail and wake',async()=>{
  const slot=makeFx('hall',1);Object.assign(slot.values,{modulation:0,size:.5,decay:.6,predelay:0});
  const input=signal(2.6,i=>i<rate*1.05?.2*Math.sin(2*Math.PI*220*i/rate):i===Math.round(rate*2.35)?.25:0);
  const data=await capture(slot,input,false,fx=>{
   const size=fx.processor.parameters.get('size'),decay=fx.processor.parameters.get('decay');
   size.setValueAtTime(.5,.1);size.linearRampToValueAtTime(2,.8);size.setValueAtTime(.6,.84);
   decay.setValueAtTime(3,.4);decay.setValueAtTime(.2,.9);
  });
  let step=0;
  for(let i=Math.round(.1*rate)*2;i<rate*2;i++)step=Math.max(step,Math.abs(data[i]-data[i-2]));
  log('Hall maximum step',step,rate);
  assert(step>0&&step<.025,'hall sweep step '+step);
  assert(rms(data,2,2.3)===0&&rms(data,2.36,2.58)>1e-5,'idle/wake');
 });
 await test('Phase 13B · static EQ coefficients reused until one band changes',async()=>{
  const ctx=engine.ctx,fx=new InsertEffect({ctx,engine},makeFx('eq7',1));
  const silence=ctx.createGain();silence.gain.value=0;
  const oscillator=ctx.createOscillator();oscillator.connect(fx.input);fx.output.connect(silence).connect(ctx.destination);oscillator.start();
  async function count(){
   fx.telemetry=null;fx.processor.port.postMessage('read');
   for(let i=0;i<100&&!fx.telemetry;i++)await new Promise(r=>setTimeout(r,10));
   return fx.telemetry?.rebuilds;
  }
  try{
   const a=await count(),b=await count();
   fx.processor.parameters.get('b3Gain').value=3;
   await new Promise(r=>setTimeout(r,60));
   const c=await count();log('EQ rebuilds',a,b,c);
   assert(a===7&&a===b&&c===b+1,'coefficient cache');
  }finally{oscillator.stop();oscillator.disconnect();silence.disconnect();fx.dispose();}
 });
 await test('Phase 12 · Hall live and offline RMS decay',async()=>{
  const input=signal(1.7,i=>i===0?.75:0);
  const data=await compare('hall',input,{predelay:0,modulation:0,size:1,damping:20000,decay:1.2,lowcut:20});
  // Fit ten successive 100 ms RMS windows after the initial reflections.
  let xy=0,xx=0;
  for(let i=0;i<10;i++){
   const t=.2+i*.1,x=(i-4.5)*.1;
   xy+=x*db(rms(data,t,t+.1));xx+=x*x;
  }
  const rt=-60*xx/xy;log('Hall RT60 seconds',rt);
  assert(Math.abs(rt-1.2)<=.24,'measured RT60 '+rt);
 });
 await test('Phase 12 · Shaper live and offline folded harmonic suppression',async()=>{
  const size=4096,bin=853;
  const input=signal(4*size/rate,i=>.8*Math.sin(2*Math.PI*i*bin/size));
  const values={curve:'Hard',drive:24,tone:20000,oversample:'On'};
  const oversampled=await compare('shape',input,values);
  const slot=makeFx('shape',1);Object.assign(slot.values,values,{oversample:'Off'});
  const raw=await capture(slot,input,false);
  function level(data,k){
   let x=0,y=0;
   for(let i=0;i<size;i++){
    const a=2*Math.PI*k*i/size,v=data[(i+size)*2];x+=v*Math.cos(a);y+=v*Math.sin(a);
   }
   return Math.hypot(x,y);
  }
  // The 3rd harmonic is above Nyquist. Measure its folded bin relative
  // to the fundamental so a lower overall level cannot pass the test.
  const alias=data=>db(level(data,size-3*bin)/level(data,bin));
  const drop=alias(raw)-alias(oversampled);log('Shaper alias reduction dB',drop,alias(raw),alias(oversampled));
  assert(drop>6,'alias reduction '+drop+' dB');
 });
}
