// Draws a text as a QR code, without a library: always version 5 (37 by 37 boxes) with medium safety, which holds 84 bytes.
// That is enough for the one address we show. The steps follow ISO/IEC 18004.
export const QR_SIZE=37, QR_BYTES=84;
const DATA=43,CHECK=24;
const EXP=new Uint8Array(512),LOG=new Uint8Array(256);
for(let i=0,x=1;i<255;i++){EXP[i]=EXP[i+255]=x;LOG[x]=i;x<<=1;if(x&256)x^=0x11d;}
// The check bytes of Reed and Solomon for a block of data.
export function checkBytes(data,count){
 let poly=[1];for(let i=0;i<count;i++){const next=[...poly,0];for(let k=0;k<poly.length;k++)next[k+1]^=EXP[LOG[poly[k]]+i];poly=next;}
 const rest=[...data,...Array(count).fill(0)];
 for(let i=0;i<data.length;i++){const f=rest[i];if(f)for(let k=0;k<poly.length;k++)rest[i+k]^=EXP[LOG[poly[k]]+LOG[f]];}
 return rest.slice(data.length);
}
function words(text){
 const bytes=new TextEncoder().encode(text);if(bytes.length>QR_BYTES)throw new Error('Too long for this QR code.');
 // Four bits for "bytes", eight for how many, then the bytes and four bits for the end.
 const half=[4,bytes.length>>4,bytes.length&15,...[...bytes].flatMap(b=>[b>>4,b&15]),0],data=[];
 for(let i=0;i<half.length;i+=2)data.push(half[i]<<4|half[i+1]);
 for(let i=0;data.length<2*DATA;i++)data.push(i%2?17:236);
 const blocks=[data.slice(0,DATA),data.slice(DATA)],checks=blocks.map(b=>checkBytes(b,CHECK)),mix=(a,n)=>Array.from({length:n},(_,i)=>a.map(b=>b[i])).flat();
 return [...mix(blocks,DATA),...mix(checks,CHECK)];
}
const MASKS=[(r,c)=>(r+c)%2,r=>r%2,(r,c)=>c%3,(r,c)=>(r+c)%3,(r,c)=>((r>>1)+Math.floor(c/3))%2,(r,c)=>r*c%2+r*c%3,(r,c)=>(r*c%2+r*c%3)%2,(r,c)=>((r+c)%2+r*c%3)%2];
export function formatBits(mask){let v=mask<<10;for(let i=14;i>=10;i--)if(v>>i&1)v^=0x537<<i-10;return (mask<<10|v)^0x5412;}
function draw(all,mask){
 const n=QR_SIZE,on=Array.from({length:n},()=>Array(n).fill(null)),put=(r,c,v)=>{if(r>=0&&c>=0&&r<n&&c<n)on[r][c]=v?1:0;};
 const target=(r,c,to)=>{for(let y=-to;y<=to;y++)for(let x=-to;x<=to;x++){const d=Math.max(Math.abs(x),Math.abs(y));put(r+y,c+x,to===4?d<2||d===3:d!==1);}};
 target(3,3,4);target(3,n-4,4);target(n-4,3,4);target(n-7,n-7,2);
 for(let i=8;i<n-8;i++){put(6,i,i%2===0);put(i,6,i%2===0);}
 // Medium safety is 00, so only the mask stands in these bits. They are there twice.
 const f=formatBits(mask),bit=i=>f>>i&1;
 for(let i=0;i<15;i++){
  put(i<6?i:i<8?i+1:n-15+i,8,bit(i));put(8,i<8?n-1-i:i<9?7:14-i,bit(i));
 }
 put(n-8,8,1);
 const fixed=on.map(row=>row.map(v=>v!==null));let at=0;
 for(let right=n-1,up=true;right>0;right-=2,up=!up){
  if(right===6)right--;
  for(let i=0;i<n;i++)for(const c of [right,right-1]){const r=up?n-1-i:i;if(fixed[r][c])continue;const v=at<all.length*8?all[at>>3]>>7-at%8&1:0;at++;on[r][c]=v^(MASKS[mask](r,c)===0?1:0);}
 }
 return on;
}
// How hard a picture is to read: long rows of one colour, full squares, look-alikes of the corners, too dark or too light.
function hard(on){
 const n=QR_SIZE;let sum=0,dark=0;
 for(const lines of [on,on.map((_,i)=>on.map(row=>row[i]))])for(const line of lines){
  const text=line.join('');for(const run of text.match(/0{5,}|1{5,}/g)??[])sum+=run.length-2;
  for(let i=0;i<=n-11;i++)if(['10111010000','00001011101'].includes(text.slice(i,i+11)))sum+=40;
 }
 for(let r=0;r<n;r++)for(let c=0;c<n;c++){dark+=on[r][c];if(r&&c&&on[r][c]===on[r-1][c]&&on[r][c]===on[r][c-1]&&on[r][c]===on[r-1][c-1])sum+=3;}
 return sum+10*Math.floor(Math.abs(dark/n/n-.5)*20);
}
// Rows of 0 and 1. The page adds the quiet edge of four boxes.
export function qr(text){
 const all=words(text);return MASKS.map((_,mask)=>draw(all,mask)).map(on=>({on,score:hard(on)})).sort((a,b)=>a.score-b.score)[0].on;
}
