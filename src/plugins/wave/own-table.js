// A table of your own, kept in the song as text: "name:cycles:base64". Each cycle is OWN_SIZE samples of 16 bits.
import {TABLE_SIZE} from './table-size.js';
export const OWN_SIZE=1024,OWN_FRAMES=32;
const read=new Map();
// Gives {name,cycles} with cycles of TABLE_SIZE samples, or null for text that is no table.
export function readTable(text){
 if(typeof text!=='string')return null;if(read.has(text))return read.get(text);
 const [,name,count,code]=/^([^:]{1,60}):(\d{1,2}):([A-Za-z0-9+/]+={0,2})$/.exec(text)??[],n=Number(count);let table=null;
 if(name&&n>=1&&n<=OWN_FRAMES&&code.length===Math.ceil(n*OWN_SIZE*2/3)*4){
  const bytes=atob(code),at=i=>(bytes.charCodeAt(2*i)|bytes.charCodeAt(2*i+1)<<8)<<16>>16;
  // Twice as many samples: the ones between are blended. What that adds lies far above and is taken out with the harmonics.
  table={name,cycles:Array.from({length:n},(_,f)=>Float64Array.from({length:TABLE_SIZE},(_,i)=>{const a=at(f*OWN_SIZE+(i>>1)),b=at(f*OWN_SIZE+((i>>1)+1)%OWN_SIZE);return (i&1?(a+b)/2:a)/32767;}))};
 }
 if(read.size>=12)read.delete(read.keys().next().value);read.set(text,table);return table;
}
export function writeTable(name,cycles){
 let peak=0;for(const c of cycles)for(const x of c)peak=Math.max(peak,Math.abs(x));if(!(peak>1e-5&&Number.isFinite(peak)))throw new Error('Nothing audible was found in that sound. Choose another one.');
 let bytes='';for(const c of cycles)for(let i=0;i<OWN_SIZE;i++){const v=Math.round(c[i]/peak*32767)&65535;bytes+=String.fromCharCode(v&255,v>>8);}
 return (name.replace(/:/g,' ').trim().slice(0,60)||'Own table')+':'+cycles.length+':'+btoa(bytes);
}
