// The QR code is read back here by a reader that shares nothing with the drawing but the rules of ISO/IEC 18004.
import test from 'node:test';
import assert from 'node:assert/strict';
import {QR_BYTES,QR_SIZE,checkBytes,formatBits,qr} from '../src/core/qr.js';

const N=QR_SIZE;
function read(on){
 const at=(x,y)=>on[y][x],bits=list=>list.reduce((v,[x,y])=>v<<1|at(x,y),0);
 // The two copies of the format, highest bit first.
 const one=bits([[0,8],[1,8],[2,8],[3,8],[4,8],[5,8],[7,8],[8,8],[8,7],[8,5],[8,4],[8,3],[8,2],[8,1],[8,0]]);
 const two=bits([...Array.from({length:7},(_,i)=>[8,N-1-i]),...Array.from({length:8},(_,i)=>[N-8+i,8])]);
 assert.equal(one,two,'the two formats differ');const plain=one^0b101010000010010;assert.equal(plain>>13,0,'medium safety');
 const mask=plain>>10&7,flip=[(x,y)=>(x+y)%2===0,(x,y)=>y%2===0,x=>x%3===0,(x,y)=>(x+y)%3===0,(x,y)=>(Math.floor(y/2)+Math.floor(x/3))%2===0,(x,y)=>x*y%2+x*y%3===0,(x,y)=>(x*y%2+x*y%3)%2===0,(x,y)=>((x+y)%2+x*y%3)%2===0][mask];
 const taken=(x,y)=>x<9&&y<9||x>=N-8&&y<9||x<9&&y>=N-8||x===6||y===6||Math.abs(x-30)<3&&Math.abs(y-30)<3,stream=[];
 let y=N-1,dir=-1;for(const x of [35,33,31,29,27,25,23,21,19,17,15,13,11,9,7,4,2,0]){for(;y>=0&&y<N;y+=dir)for(const c of [x+1,x])if(!taken(c,y))stream.push(at(c,y)^(flip(c,y)?1:0));dir=-dir;y+=dir;}
 assert.equal(stream.length,134*8+7);const words=Array.from({length:134},(_,i)=>parseInt(stream.slice(i*8,i*8+8).join(''),2));
 const blocks=[0,1].map(b=>[...Array.from({length:43},(_,i)=>words[2*i+b]),...Array.from({length:24},(_,i)=>words[86+2*i+b])]);
 // Every block must be zero at the first 24 powers of 2 in the field.
 const times=(a,b)=>{let v=0;for(;b;b>>=1){if(b&1)v^=a;a=a<<1^(a&128?0x11d:0);}return v;};
 for(const block of blocks)for(let i=0,x=1;i<24;i++,x=times(x,2))assert.equal(block.reduce((v,w)=>times(v,x)^w,0),0,'check '+i);
 const all=blocks.flatMap(b=>b.slice(0,43)).map(b=>b.toString(2).padStart(8,'0')).join('');assert.equal(all.slice(0,4),'0100');const n=parseInt(all.slice(4,12),2);
 return {text:Buffer.from(Array.from({length:n},(_,i)=>parseInt(all.slice(12+8*i,20+8*i),2))).toString(),mask};
}
test('Clankbox 1.5.2 · the QR code reads back as the address, whatever its length',()=>{
 const seen=new Set();
 for(const text of ['https://clankbox.app/studio/#to=k7x2ab.bIvyEzCnMeeCHpqmt32p6w','a','x'.repeat(QR_BYTES),'ä€🎹',...Array.from({length:60},(_,i)=>'https://clankbox.app/studio/#to='+(i*7919).toString(36)+'.'+'q'.repeat(i%30))]){const got=read(qr(text));assert.equal(got.text,text);seen.add(got.mask);}
 assert(seen.size>3,'masks '+[...seen]);assert.throws(()=>qr('x'.repeat(QR_BYTES+1)),/Too long/);
});
test('Clankbox 1.5.2 · the parts every reader looks for are in place, and two published examples come out the same',()=>{
 const on=qr('https://clankbox.app/');assert.equal(on.length,N);assert(on.every(r=>r.length===N&&r.every(v=>v===0||v===1)));
 const corner=['11111110','10000010','10111010','10111010','10111010','10000010','11111110','00000000'],has=(x,y,fx,fy)=>corner.forEach((row,r)=>[...row].forEach((v,c)=>assert.equal(on[fy?y-r:y+r][fx?x-c:x+c],+v)));
 has(0,0);has(N-1,0,true);has(0,N-1,false,true);for(let i=8;i<N-8;i++){assert.equal(on[6][i],1-i%2);assert.equal(on[i][6],1-i%2);}assert.equal(on[N-8][8],1);
 ['11111','10001','10101','10001','11111'].forEach((row,r)=>assert.equal(on[28+r].slice(28,33).join(''),row));
 // HELLO WORLD in version 1 with medium safety, and the format table of the standard for medium safety.
 assert.deepEqual(checkBytes([32,91,11,120,209,114,220,77,67,64,236,17,236,17,236,17],10),[196,35,39,119,235,215,231,226,93,23]);
 assert.deepEqual([0,1,2,3,4,5,6,7].map(m=>formatBits(m).toString(2).padStart(15,'0')),['101010000010010','101000100100101','101111001111100','101101101001011','100010111111001','100000011001110','100111110010111','100101010100000']);
});
