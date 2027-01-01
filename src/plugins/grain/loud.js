// How loud a sound is where it is loudest, so that a quiet recording makes a cloud as loud as a strong one.
const PIECE=2048,WANTED=.24,MOST=1.1;
export function levelOf(channels){
 let peak=0,loud=0;
 for(const d of channels)for(let i=0;i<d.length;i+=PIECE){
  let e=0;const end=Math.min(d.length,i+PIECE);for(let k=i;k<end;k++){const v=d[k];e+=v*v;if(v>peak)peak=v;else if(-v>peak)peak=-v;}
  loud=Math.max(loud,Math.sqrt(e/PIECE));
 }
 return peak<1e-5?0:Math.min(WANTED/Math.max(1e-6,loud),MOST/peak);
}
