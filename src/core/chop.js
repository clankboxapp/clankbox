// Chop: a loop is cut into slices. Where the hits are, where to cut, the sound of each slice and the notes that play the loop
// again. Nothing here knows a screen. Each slice becomes a sound of its own on a drum pad, so a song needs no new field.
import * as limits from './limits.js';
import {clamp} from './math.js';

// A hit is looked for every 5 ms, and two hits lie at least 50 ms apart.
const HOP=.005,APART=.05,SHARE=.02;
export const BEATS=[1,2,3,4,6,8,12,16,24,32,64],BEATS_MOST=64;
// A length this near the end of the sound is its end, in seconds.
const NEARLY=.03;

// Every hit with its time in seconds and its strength from 0 to 1. Yields its progress, like the work in pitch.js.
export function* findHits(channels,rate){
 const hop=Math.max(1,Math.round(HOP*rate)),n=Math.floor(channels[0].length/hop),bands=3,loud=Array.from({length:bands},()=>new Float32Array(n));
 // Low, middle and high, so that a soft hat over a long bass counts as well.
 const a=1-Math.exp(-2*Math.PI*180/rate),b=1-Math.exp(-2*Math.PI*2500/rate);const state=channels.map(()=>[0,0]);
 for(let f=0;f<n;f++){
  // Each side is listened to by itself. Added up, a sound that is opposite on both sides would vanish.
  let l=0,m=0,h=0;channels.forEach((sound,c)=>{let [low,mid]=state[c];for(let i=f*hop,end=i+hop;i<end;i++){const v=sound[i];low+=a*(v-low);mid+=b*(v-mid);const x=mid-low,y=v-mid;l+=low*low;m+=x*x;h+=y*y;}state[c]=[low,mid];});
  loud[0][f]=Math.sqrt(l/hop);loud[1][f]=Math.sqrt(m/hop);loud[2][f]=Math.sqrt(h/hop);if(f%400===399)yield f/n;
 }
 // How much louder each band gets against the moment before, on a scale on which soft counts less but not nothing.
 const rise=new Float32Array(n);
 for(const band of loud){
  let top=0;for(const v of band)top=Math.max(top,v);if(top<1e-5)continue;
  const size=v=>Math.log1p(40*v/top);
  for(let f=0;f<n;f++){const before=Math.max(f>0?band[f-1]:0,f>1?band[f-2]:0,f>2?band[f-3]:0);rise[f]+=Math.max(0,size(band[f])-size(before));}
 }
 let most=0;for(const v of rise)most=Math.max(most,v);if(!most)return [];
 const gap=Math.round(APART/HOP),hits=[];
 for(let f=0;f<n;f++){
  if(rise[f]<most*SHARE)continue;let best=true;for(let k=Math.max(0,f-gap);k<=Math.min(n-1,f+gap)&&best;k++)if(rise[k]>rise[f]||rise[k]===rise[f]&&k<f)best=false;
  if(best)hits.push({at:attack(channels,rate,f*hop,hop)/rate,strength:rise[f]/most});
 }
 return hits;
}
// The sample to cut at: so far before the hit leaves what was there that the slice has faded in when it comes.
function attack(channels,rate,near,hop){
 const size=i=>{let p=0;for(const c of channels)p=Math.max(p,Math.abs(c[i]));return p;},from=Math.max(0,near-2*hop),to=Math.min(channels[0].length,near+2*hop);let top=0,floor=0;
 for(let i=from;i<to;i++)top=Math.max(top,size(i));for(let i=Math.max(0,from-hop);i<from;i++)floor=Math.max(floor,size(i));
 let at=from;const enough=Math.max(top*.1,Math.min(top*.9,floor*1.2));while(at<to&&size(at)<enough)at++;
 return Math.max(0,at-Math.round(1.5*limits.CHOP_FADE*rate));
}

// How many beats and which tempo a loop most likely has: its hits lie on the beats, less often between them, and its tempo is near that of the song. Three
// bars are rare, and so are loops slower than 65 or faster than 180. An export goes on fading after its last bar, so a length may end before the sound
// does when only a fading rest is left. `fades` says that this is so, `like` that the tempo is the one of the song.
export function guessLoop(channels,rate,tempo,hits=[]){
 const seconds=channels[0].length/rate,rest=quietAfter(channels,rate),all=[];
 const bars=bpm=>loopAt(seconds,bpm,rest,4);
 const add=(beats,bpm,more=0)=>{
  const length=beats*60/bpm,heard=hits.filter(h=>h.at<length-.01),sum=heard.reduce((n,h)=>n+h.strength,0);if(beats>BEATS_MOST||bpm<limits.TEMPO_MIN||bpm>limits.TEMPO_MAX)return;
  const off=sum?heard.reduce((n,h)=>{const x=h.at/length*beats*4,step=Math.round(x),far=Math.abs(x-step);return n+(far+(far>.2?1:step%4===0?0:step%2?.6:.3))*h.strength;},0)/sum:0;
  all.push({beats,bpm,length,fades:seconds-length>NEARLY,like:bpm===tempo,cost:Math.abs(Math.log2(bpm/tempo))+(beats%3?0:.35)+(Number.isInteger(Math.log2(beats))||beats%3===0?0:.2)+(bpm<65||bpm>180?.4:0)+2*off+more});
 };
 for(const beats of BEATS)add(beats,beats*60/seconds);
 const own=bars(tempo);if(own)add(own,tempo,Math.abs(own*60/tempo-seconds)<NEARLY?-.05:.05);
 // Somebody else's tempo. Only where the sound fades out, since else its length says it already.
 if(hits.length>=8)for(let t=600;t<=1900;t++){const n=bars(t/10);if(n&&seconds-n*600/t>NEARLY)add(n,t/10,t%10?.2:.1);}
 return all.reduce((a,b)=>b.cost<a.cost?b:a,all[0]);
}
// The beats that hold everything but a fading end, in whole bars (`per` 4) or whole beats (`per` 1). 0 when nothing fits.
export function loopAt(seconds,bpm,rest,per){
 const beat=60/bpm;
 for(let n=per;n*beat<=seconds+beat*(per>1?.9:.1);n+=per)if(n*beat>=seconds-NEARLY||rest(n*beat,beat))return n;
 return 0;
}
// Is all that is left after a moment much softer than what came before, and does it only get softer?
export function quietAfter(channels,rate){
 const hop=Math.round(.01*rate),n=Math.floor(channels[0].length/hop),sum=new Float64Array(n+1);
 for(let f=0;f<n;f++){let p=0;for(const c of channels)for(let i=f*hop,end=i+hop;i<end;i++)p+=c[i]*c[i];sum[f+1]=sum[f]+p/hop;}
 const loud=(a,b)=>{const i=clamp(Math.round(a*100),0,n),j=clamp(Math.round(b*100),0,n);return j>i?Math.sqrt((sum[j]-sum[i])/(j-i)):0;};
 return (at,beat)=>{
  const left=n/100-at,before=loud(0,at),pieces=Math.max(2,Math.min(16,Math.floor(left/beat)));let last=before*.5;if(left<=0)return true;
  for(let k=0;k<pieces;k++){const now=loud(at+left*k/pieces,at+left*(k+1)/pieces);if(now>last*1.05+before*.002)return false;last=now;}
  return last<before*.1;
 };
}
export const beatsFit=seconds=>BEATS.filter(b=>b*60/seconds>=limits.TEMPO_MIN&&b*60/seconds<=limits.TEMPO_MAX);

// Where to cut, in seconds. The first slice begins at 0. When there are more hits than pads, the strongest stay.
export function cutsByHits(hits,seconds,sensitivity){
 const least=(1-clamp(sensitivity,0,1))**2,found=hits.filter(h=>h.at>=limits.CHOP_LEAST&&h.at<=seconds-limits.CHOP_LEAST&&h.strength>=Math.max(SHARE,least));
 return [0,...found.sort((a,b)=>b.strength-a.strength).slice(0,limits.PADS-1).map(h=>h.at).sort((a,b)=>a-b)];
}
export function cutsByGrid(length,beats,perBeat,seconds=length){
 const n=Math.min(limits.PADS,Math.max(1,Math.round(beats*perBeat)));return Array.from({length:n},(_,i)=>i*length/n).filter(c=>!c||c<=seconds-limits.CHOP_LEAST);
}
// One cut more, one less or one moved. Never closer together than CHOP_LEAST, and the first stays where it is.
export function addCut(cuts,at,seconds){
 if(cuts.length>=limits.PADS||at<limits.CHOP_LEAST||at>seconds-limits.CHOP_LEAST||cuts.some(c=>Math.abs(c-at)<limits.CHOP_LEAST))return cuts;
 return [...cuts,at].sort((a,b)=>a-b);
}
export const removeCut=(cuts,i)=>i>0?cuts.filter((_,k)=>k!==i):cuts;
export function moveCut(cuts,i,at,seconds){
 if(!i)return cuts;const low=cuts[i-1]+limits.CHOP_LEAST,high=(cuts[i+1]??seconds)-limits.CHOP_LEAST;return low>high?cuts:cuts.map((c,k)=>k===i?clamp(at,low,high):c);
}

// The sound of each slice. Neighbours share a moment in which one fades out and the other in, so that together, at the tempo
// of the loop, they are the loop again, and alone none of them clicks.
export function slices(channels,rate,cuts,seconds){
 const total=Math.min(channels[0].length,Math.round(seconds*rate)),fade=Math.max(1,Math.round(limits.CHOP_FADE*rate)),at=[...cuts.map(c=>Math.min(total,Math.round(c*rate))),total];
 return cuts.map((_,k)=>{
  const from=at[k],to=at[k+1],last=k===cuts.length-1,end=last?to:Math.min(total,to+fade);
  return channels.map(all=>{
   const out=all.slice(from,end);
   if(k)for(let i=0;i<fade&&i<out.length;i++)out[i]*=i/fade;
   if(last)for(let i=0;i<fade&&i<out.length;i++)out[out.length-1-i]*=(i+1)/fade;
   else for(let i=to-from;i<out.length;i++)out[i]*=1-(i-(to-from))/fade;
   return out;
  });
 });
}
// The notes that play the loop again in the tempo of the song, in steps, and the pattern they need. A pattern has set lengths.
export function chopNotes(cuts,seconds,beats){
 const steps=beats*4,scale=steps/seconds;return cuts.map((c,i)=>({pad:i,start:c*scale,length:Math.max(limits.MIN_NOTE,((cuts[i+1]??seconds)-c)*scale)}));
}
export const chopLength=beats=>limits.PATTERN_LENGTHS.find(n=>n>=beats*4)??limits.MAX_STEPS;
