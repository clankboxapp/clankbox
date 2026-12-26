// Reads a WAV file sample by sample. The browser's own decoder would change the rate, and a cycle its length.
import {OWN_FRAMES,OWN_SIZE} from './own-table.js';
const CYCLE=2048,LONGEST=4096;
const text=(v,at,n)=>Array.from({length:n},(_,i)=>String.fromCharCode(v.getUint8(at+i))).join('');
export function readWav(buffer){
 const v=new DataView(buffer),wrong=()=>new Error('This is not a WAV file that can be read. Save it as WAV with 16, 24 or 32 bit and try again.');
 if(v.byteLength<44||text(v,0,4)!=='RIFF'||text(v,8,4)!=='WAVE')throw wrong();
 let kind=0,channels=0,bits=0,size=0,samples=null;
 for(let at=12;at+8<=v.byteLength;){
  const id=text(v,at,4),length=v.getUint32(at+4,true),from=at+8,end=Math.min(v.byteLength,from+length);
  if(id==='fmt '&&end-from>=16){kind=v.getUint16(from,true);channels=v.getUint16(from+2,true);bits=v.getUint16(from+14,true);if(kind===0xFFFE&&end-from>=26)kind=v.getUint16(from+24,true);}
  // Some files say in here how long one of their cycles is.
  if(id==='clm '&&end-from>=7){const said=parseInt(text(v,from+3,Math.min(5,end-from-3)),10);if(said>=16&&said<=LONGEST)size=said;}
  if(id==='data'){
   const bytes=bits/8,step=bytes*channels,read={'1:8':i=>(v.getUint8(i)-128)/128,'1:16':i=>v.getInt16(i,true)/32768,'1:24':i=>(v.getUint8(i)|v.getInt16(i+1,true)<<8)/8388608,
    '1:32':i=>v.getInt32(i,true)/2147483648,'3:32':i=>v.getFloat32(i,true),'3:64':i=>v.getFloat64(i,true)}[kind+':'+bits];
   if(!read||!channels)throw wrong();
   // Only the first side counts. More than a table can hold is not read.
   samples=Float64Array.from({length:Math.min(Math.floor((end-from)/step),CYCLE*1024)},(_,i)=>read(from+i*step));
  }
  at=from+length+(length&1);
 }
 if(!samples?.length||!samples.every(Number.isFinite))throw wrong();
 return {samples,size};
}
// One cycle in OWN_SIZE samples, made of its harmonics, so that nothing folds back.
function resized(cycle){
 const n=cycle.length,out=new Float64Array(OWN_SIZE),cos=Float64Array.from({length:n},(_,i)=>Math.cos(2*Math.PI*i/n)),sin=Float64Array.from({length:n},(_,i)=>Math.sin(2*Math.PI*i/n)),C=Float64Array.from({length:OWN_SIZE},(_,i)=>Math.cos(2*Math.PI*i/OWN_SIZE)),S=Float64Array.from({length:OWN_SIZE},(_,i)=>Math.sin(2*Math.PI*i/OWN_SIZE));
 for(let h=1;h<OWN_SIZE/2&&h<n/2;h++){
  let a=0,b=0;for(let i=0,k=0;i<n;i++){a+=cycle[i]*cos[k];b+=cycle[i]*sin[k];k+=h;if(k>=n)k-=n;}
  a*=2/n;b*=2/n;if(Math.abs(a)+Math.abs(b)>1e-7)for(let i=0,k=0;i<OWN_SIZE;i++,k=k+h&OWN_SIZE-1)out[i]+=a*C[k]+b*S[k];
 }
 return out;
}
// The cycles of a file: what it says itself, a row of CYCLE samples each, or all of it as one cycle.
export function cyclesOf({samples,size}){
 const n=samples.length,each=size&&n>=size?size:n>LONGEST||n===LONGEST?CYCLE:n;
 if(n<16||!size&&n>LONGEST&&n%CYCLE)throw new Error('Choose a WAV with one cycle of up to '+LONGEST.toLocaleString('en')+' samples, or with cycles of '+CYCLE.toLocaleString('en')+' samples in a row. This one has '+n.toLocaleString('en')+'.');
 const all=Math.floor(n/each),keep=Math.min(all,OWN_FRAMES);
 return Array.from({length:keep},(_,i)=>{const from=(keep>1?Math.round(i*(all-1)/(keep-1)):0)*each;return resized(samples.subarray(from,from+each));});
}
