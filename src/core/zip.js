// A zip file that only packs, without making anything smaller: sound hardly shrinks, and every system opens it.
const table=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
// CRC-32, a piece at a time: give the last result back in.
export function crc32(bytes,sum=0){
 let c=~sum;for(let i=0;i<bytes.length;i++)c=table[(c^bytes[i])&255]^(c>>>8);return ~c>>>0;
}
// Without the longer form of the format, sizes and places have 32 bits.
export const ZIP_LIMIT=0xffffffff;
const LOCAL=30,CENTRAL=46,END=22,NEEDS=20,UTF8=0x800;
export const zipSize=files=>files.reduce((n,f)=>n+f.size+LOCAL+CENTRAL+2*new TextEncoder().encode(f.name).length,END);
// What stands before each file and after the last one. `files` have name, size and crc.
export function zipParts(files,when=new Date()){
 if(zipSize(files)>ZIP_LIMIT)throw new Error('This is more than a zip file can hold.');
 const time=when.getHours()<<11|when.getMinutes()<<5|when.getSeconds()>>1,date=Math.max(0,when.getFullYear()-1980)<<9|when.getMonth()+1<<5|when.getDate();
 let at=0;const heads=[],list=[];
 for(const {name,size,crc} of files){
  const text=new TextEncoder().encode(name),make=(length,sign,from)=>{
   const bytes=new Uint8Array(length+text.length),v=new DataView(bytes.buffer);bytes.set(text,length);v.setUint32(0,sign,true);
   [NEEDS,UTF8,0,time,date].forEach((x,i)=>v.setUint16(from+2*i,x,true));[crc,size,size].forEach((x,i)=>v.setUint32(from+10+4*i,x,true));v.setUint16(from+22,text.length,true);
   return {bytes,v};
  };
  const head=make(LOCAL,0x04034b50,4),entry=make(CENTRAL,0x02014b50,6);entry.v.setUint16(4,NEEDS,true);entry.v.setUint32(42,at,true);
  heads.push(head.bytes);list.push(entry.bytes);at+=head.bytes.length+size;
 }
 const end=new DataView(new ArrayBuffer(END)),size=list.reduce((n,b)=>n+b.length,0);
 end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,size,true);end.setUint32(16,at,true);
 return {heads,tail:[...list,new Uint8Array(end.buffer)]};
}
