import {canvasFont,colors,sizes} from '../theme.js';
import {cutBlocks,drawLevel} from './meter.js';
import * as limits from '../core/limits.js';
import {db} from '../engine/shared.js';
import {clamp} from '../core/math.js';
import {engine} from '../engine/audio-engine.js';
import {$,canvas2d} from './dom.js';

// Visuals read master output independently of scheduling.
const wave=new Float32Array(limits.FFT_SIZE),freq=new Uint8Array(limits.BINS),samples=new Float32Array(limits.FFT_SIZE);
let holds=[-90,-90],expiry=[0,0],levels=[-90,-90],maxPeak=-90,clipped=false,lastDraw=0;
function drawScope(){
 const canvas=$('scope'),w=canvas.clientWidth,h=canvas.clientHeight,g=canvas2d(canvas);
 if(engine.analyser)engine.analyser.getFloatTimeDomainData(wave);
 g.fillStyle=colors.stepOff;
 for(let i=1;i<8;i++)g.fillRect(i*w/8,0,1,h);
 g.fillRect(0,h/2,w,1);
 g.beginPath();
 for(let i=0;i<w;i++){
  const v=wave[Math.floor(i*limits.BINS/w)];g.lineTo(i,h*(.5-.47*v));
 }
 g.strokeStyle=colors.wave;g.lineWidth=1.5;g.stroke();
}
function drawSpectrum(){
 const canvas=$('spectrum'),w=canvas.clientWidth,h=canvas.clientHeight,g=canvas2d(canvas);
 if(engine.analyser)engine.analyser.getByteFrequencyData(freq);
 const n=Math.max(1,Math.floor(w/4));
 const bins=Math.min(limits.BINS,Math.floor(18000*limits.FFT_SIZE/(engine.ctx?.sampleRate||48000)));
 g.fillStyle=colors.wave;
 for(let i=0;i<n;i++){
  const a=Math.floor(bins**(i/n)),b=Math.ceil(bins**((i+1)/n));
  let peak=0;
  for(let j=a;j<b;j++)peak=Math.max(peak,freq[j]);
  const height=1+peak/255*(h-4);g.fillRect(i*w/n,h-height,w/n-1.2,height);
 }
}
function drawMeters(now){
 const canvas=$('meters'),w=canvas.clientWidth,h=canvas.clientHeight,g=canvas2d(canvas);
 const y=d=>14+clamp(-d/60,0,1)*(h-38);
 const color=d=>d>=-3?colors.error:d>=-12?colors.warn:colors.wave;
 g.font=canvasFont();g.textAlign='right';g.fillStyle=colors.quiet;
 for(const d of [0,-6,-12,-18,-24,-36,-48,-60])g.fillText(String(d).replace('-','−'),23,y(d)+4);
 for(const i of [0,1]){
  if(engine.meters){
   if(!clipped){
    engine.preMeters[i].getFloatTimeDomainData(samples);
    for(const sample of samples)if(Math.abs(sample)>=1){clipped=true;break;}
   }
   engine.meters[i].getFloatTimeDomainData(samples);
  }
  let peak=0;
  for(const sample of samples)peak=Math.max(peak,Math.abs(sample));
  const d=db(peak);
  maxPeak=Math.max(maxPeak,d);
  if(peak>=.999)clipped=true;
  if(d>=holds[i]||now>expiry[i]){holds[i]=d;expiry[i]=now+1100;}
  levels[i]=Math.max(d,levels[i]-(now-lastDraw)*.035);
  const x=32+i*17;
  g.fillStyle=colors.stepOff;g.fillRect(x,14,sizes.meterBar,h-38);
  drawLevel(g,x,sizes.meterBar,y,[0,-60],levels[i],[[-12,colors.wave],[-3,colors.warn],[0,colors.error]]);
  cutBlocks(g,x,sizes.meterBar,14,h-24);
  if(holds[i]>-60){g.fillStyle=color(holds[i]);g.fillRect(x,y(holds[i]),sizes.meterBar,2);}
  g.fillStyle=colors.quiet;g.fillText(i?'R':'L',x+9,h-5);
 }
 $('clip').classList.toggle('red',clipped);
 $('clip').textContent=clipped?'CLIP':maxPeak<=-90?'−∞':maxPeak.toFixed(1);
}

function installMaster(){
 $('clip').onclick=()=>{maxPeak=-90;clipped=false;holds=[-90,-90];};
}
function setLastDraw(value){lastDraw=value;}
export {drawMeters,drawScope,drawSpectrum,installMaster,lastDraw,setLastDraw};
