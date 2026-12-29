// Moves one singing voice to the notes of a scale and keeps its colour. Works on a whole recording, so it can look ahead.
// The steps are generators: they give back how far they are, from 0 to 1, so that a page can draw in between.
import {clamp} from './math.js';
import {scales} from './scale.js';

export const FRAME=.005, LOWEST=62, HIGHEST=1000, FREE_MOST=.25;
// Listening: about 12 kHz are enough, only what lies between BASS and TREBLE counts, and each moment is WINDOW seconds long. A voice
// is there when the sound repeats itself better than VOICED, from 0 to 1. A room and its noise take from that, so the value is low.
const SLOW=12000,BASS=70,TREBLE=1500,WINDOW=.04,VOICED=.28,MANY=10;
// What the way through all moments costs: a pitch below MIDDLE against a higher one per octave, because a tone repeats after two
// swings as well, a jump per octave, and a voice that begins or
// ends. SILENT is how loud a moment has to be against the loud ones, HISS how much of it lies below TREBLE when it is no "s".
const DEEPER=.07,MIDDLE=250,JUMP=1,BEGIN=.14,SILENT=.03,HISS=.12,NEAR=1.4,LASTS=.012,LIKE=.6;
// A voice shorter than LEAST frames is taken for a noise, and one shorter than SHORT if it repeats itself worse than SURE. A change of note costs as much as this many semitone-frames.
const LEAST=10, SHORT=24, SURE=.6, CHANGE=12;
export const noteOf=hz=>69+12*Math.log2(hz/440), hzOf=note=>440*2**((note-69)/12);
export function finish(steps){for(;;){const {done,value}=steps.next();if(done)return value;}}

// One pole, forth and back, so nothing comes late. What lies below `hz`.
function below(line,hz,rate){
 const a=Math.exp(-2*Math.PI*hz/rate);let v=0;for(let i=0;i<line.length;i++)line[i]=v=a*v+(1-a)*line[i];
 v=0;for(let i=line.length-1;i>=0;i--)line[i]=v=a*v+(1-a)*line[i];return line;
}
// How loud each frame is, as power.
export function loudness(sound,rate){
 const all=new Float32Array(Math.floor(sound.length/rate/FRAME)),half=Math.round(WINDOW/2*rate),sum=new Float64Array(sound.length+1);for(let i=0;i<sound.length;i++)sum[i+1]=sum[i]+sound[i]*sound[i];
 for(let f=0;f<all.length;f++){const m=Math.round(f*FRAME*rate),a=Math.max(0,m-half),b=Math.min(sound.length,m+half);all[f]=(sum[b]-sum[a])/(b-a);}return all;
}
const loudest=power=>power.length?power.slice().sort()[Math.floor(power.length*.97)]:0;
// The pitch in Hz every 5 ms, 0 where nothing is sung. A room, its noise and the words themselves blur a voice, so one moment alone
// says little. Each one names all pitches it could have, by how well the sound repeats itself after that time, and the best way
// through all of them is the voice: it glides, it seldom jumps, and it stays near its own middle.
export function* findPitch(sound,rate){
 const step=Math.max(1,Math.round(rate/SLOW)),slow=rate/step,small=new Float32Array(Math.floor(sound.length/step)),n=small.length,frames=Math.floor(sound.length/rate/FRAME),out=new Float32Array(frames);
 for(let i=0;i<n;i++){let v=0;for(let k=0;k<step;k++)v+=sound[i*step+k];small[i]=v/step;}
 const bass=below(small.slice(),BASS,slow);for(let i=0;i<n;i++)small[i]-=bass[i];below(small,TREBLE,slow);
 const width=Math.round(WINDOW*slow),most=Math.ceil(slow/LOWEST),least=Math.floor(slow/HIGHEST),sum=new Float64Array(n+1);for(let i=0;i<n;i++)sum[i+1]=sum[i]+small[i]*small[i];
 const low=loudness(small,slow),full=loudness(sound,rate),top=loudest(low),lists=[],sure=new Float32Array(frames),same=new Float32Array(most+3);if(top<1e-12)return out;
 for(let f=0;f<frames;f++){
  if(f%100===99)yield f/frames*.9;
  const m=Math.round(f*FRAME*slow),loud=low[f]??0,list=[{hz:0,good:VOICED+.6*Math.max(0,1-Math.sqrt(loud/top)/SILENT)+.6*Math.max(0,1-loud/(full[f]+1e-20)/HISS)}];lists.push(list);
  if(loud<top*1e-5||m-(width+most>>1)-1<0||m+(width+most>>1)+2>=n)continue;
  for(let t=least-1;t<=most+1;t++){const a=m-(width+t>>1);let v=0;for(let i=a;i<a+width;i++)v+=small[i]*small[i+t];same[t]=v/Math.sqrt((sum[a+width]-sum[a])*(sum[a+t+width]-sum[a+t])+1e-20);}
  for(let t=least;t<=most;t++){
   if(!(same[t]>.15&&same[t]>=same[t-1]&&same[t]>same[t+1]))continue;
   // Between two samples: the highest point of the curve through three.
   const bend=same[t-1]-2*same[t]+same[t+1],part=bend<0?.5*(same[t-1]-same[t+1])/bend:0,hz=slow/(t+part);
   // Breath through an open mouth rings too, but only for a moment. A tone is still the same after LASTS, and
   // a low one that glides nearly.
   const times=Math.floor(LASTS*slow/t),again=times*(t+part),near=Math.round(again),lasts=again>t+1?Math.max(same[near-1],same[near],same[near+1]):1,peak=same[t]-.25*(same[t-1]-same[t+1])*part;
   list.push({hz,peak,good:lasts<peak*LIKE?lasts:Math.min(peak,lasts+.12)-DEEPER*Math.log2(MIDDLE/hz)});
  }
  if(list.length>MANY+1)list.splice(1,list.length,...list.slice(1).sort((p,q)=>q.good-p.good).slice(0,MANY));
 }
 const way=near=>{
  const good=k=>k.good-(near&&k.hz?Math.max(0,Math.abs(Math.log2(k.hz/near))-NEAR)*.5:0),back=[];let cost=lists[0].map(k=>-good(k));
  for(let f=1;f<frames;f++){
   const from=lists[f-1],to=new Uint8Array(lists[f].length);
   cost=lists[f].map((k,j)=>{let best=Infinity;for(let i=0;i<from.length;i++){const q=from[i].hz,c=cost[i]+(q&&k.hz?JUMP*Math.abs(Math.log2(q/k.hz)):q||k.hz?BEGIN:0);if(c<best){best=c;to[j]=i;}}return best-good(k);});back.push(to);
  }
  let k=0;for(let j=1;j<cost.length;j++)if(cost[j]<cost[k])k=j;
  for(let f=frames-1;f>=0;f--){out[f]=lists[f][k].hz;sure[f]=lists[f][k].peak??0;if(f)k=back[f-1][k];}
 };
 // The second time it knows the middle of this voice, and what lies far from it needs more proof.
 way(0);yield .93;const sungs=out.filter(Boolean).sort();if(sungs.length)way(sungs[sungs.length>>1]);yield .96;
 for(const [from,to] of sung(out))if(to-from<LEAST||to-from<SHORT&&sure.slice(from,to).sort()[to-from>>1]<SURE)out.fill(0,from,to);
 // Exactly, at the full rate: how much the sound differs from itself around that time.
 const raw=sound,wide=width*step;
 for(let f=0;f<frames;f++){
  if(!out[f])continue;if(f%200===199)yield .96+.04*f/frames;
  const middle=rate/out[f],a=Math.floor(middle-step),b=Math.ceil(middle+step),at=Math.round(f*FRAME*rate)-(wide+Math.round(middle)>>1);if(a<2||at<0||at+wide+b>=raw.length)continue;
  let best=Infinity,k=0;const all=[];for(let t=a;t<=b;t++){let s=0;for(let i=at;i<at+wide;i++){const e=raw[i]-raw[i+t];s+=e*e;}all.push(s);if(s<best){best=s;k=t-a;}}
  if(k&&k<all.length-1){const bend=all[k-1]-2*all[k]+all[k+1];out[f]=rate/(a+k+(bend>0?.5*(all[k-1]-all[k+1])/bend:0));}
 }
 return out;
}
// How much of what is loud in a recording was heard as a voice, from 0 to 1.
export function heardShare(sound,rate,pitch){
 const power=loudness(sound,rate),least=loudest(power)*.01;let all=0,heard=0;for(let f=0;f<pitch.length;f++)if(power[f]>least&&power[f]>1e-9){all++;if(pitch[f])heard++;}return all?heard/all:0;
}
// The stretches in which somebody sings, as [first frame, frame after the last].
function sung(pitch){const all=[];for(let f=0;f<pitch.length;f++)if(pitch[f]){const from=f;while(f<pitch.length&&pitch[f])f++;all.push([from,f]);}return all;}
// An average with soft edges. It looks as far ahead as back, so nothing comes late.
function smooth(line,width){
 if(width<1)return line.slice();
 const reach=Math.ceil(width*2),weight=Array.from({length:reach+1},(_,k)=>Math.exp(-.5*(k/width)**2)),out=new Float32Array(line.length);
 for(let i=0;i<line.length;i++){let sum=0,all=0;for(let j=Math.max(0,i-reach);j<=Math.min(line.length-1,i+reach);j++){const w=weight[Math.abs(i-j)];sum+=w*line[j];all+=w;}out[i]=sum/all;}
 return out;
}
// The key that fits what was sung, for a song without notes.
export function guessKey(pitch){
 const all=Array(12).fill(0);let total=0,best=null;for(const hz of pitch)if(hz){all[(Math.round(noteOf(hz))%12+12)%12]++;total++;}
 for(const mode of ['Minor','Major'])for(let root=0;root<12;root++){const score=scales[mode].reduce((sum,d)=>sum+all[(root+d)%12],0)+.3*all[root]+.1*all[(root+7)%12];if(!best||score>best.score+total*1e-9)best={root,mode,score};}
 return {root:best.root,mode:best.mode};
}
// How many semitones each frame moves, and the note it goes to. `keys` are the notes of the scale, 0 is C. `strict` from 0 to 1:
// at 0 vibrato and slides of the singer stay, at 1 every moment lies exactly on its note.
export function planNotes(pitch,{keys,strict=.5,amount=1}){
 const move=new Float32Array(pitch.length),notes=new Float32Array(pitch.length),width=FREE_MOST*(1-clamp(strict,0,1))/FRAME/2;
 for(const [from,to] of sung(pitch)){
  const line=Float32Array.from(pitch.subarray(from,to),noteOf),n=line.length;let low=Infinity,high=-Infinity;for(const v of line){low=Math.min(low,v);high=Math.max(high,v);}
  const all=[];for(let m=Math.floor(low)-12;m<=high+12;m++)if(keys.includes((m%12+12)%12))all.push(m);
  if(!all.length)continue;
  // The cheapest way through all of them: being far from the voice costs, and so does every change. A slide into a note does
  // not choose another one, because the whole stretch is known.
  const far=(m,v)=>Math.min(2,Math.abs(m-v)),nearest=v=>all.reduce((a,m)=>Math.abs(m-v)<Math.abs(a-v)?m:a),ways=[];let cost=all.map(m=>far(m,line[0])+Math.abs(m-line[0])*1e-3);
  for(let i=1;i<n;i++){
   let best=0;for(let k=1;k<cost.length;k++)if(cost[k]<cost[best])best=k;
   const back=new Uint8Array(all.length),jump=cost[best]+CHANGE;cost=cost.map((c,k)=>{back[k]=c<=jump?k:best;return Math.min(c,jump)+far(all[k],line[i])+Math.abs(all[k]-line[i])*1e-3;});ways.push(back);
  }
  let k=0;for(let j=1;j<cost.length;j++)if(cost[j]<cost[k])k=j;
  const goal=new Float32Array(n);for(let i=n-1;i>=0;i--){goal[i]=all[k]??nearest(line[i]);if(i)k=ways[i-1][k];}
  const own=smooth(line,width),way=smooth(goal,Math.min(width,5));
  for(let i=0;i<n;i++){move[from+i]=(way[i]-own[i])*amount;notes[from+i]=goal[i];}
 }
 return {move,notes};
}
// Every single swing of the voice is cut out as it is, and laid closer to the next one or further away (PSOLA). The shape of a
// swing is the colour of the voice, so a vowel stays a vowel. The cuts are found in all channels together.
export function* movePitch(channels,rate,pitch,move){
 const length=channels[0].length,sum=mono(channels),frame=t=>clamp(Math.round(t/rate/FRAME),0,pitch.length-1),swing=t=>{const p=pitch[frame(t)];return p?rate/p:rate*FRAME;};
 if(!length||!pitch.length||!move.some(Boolean))return channels.map(c=>c.slice());
 const marks=[],plain=sum.slice(),bass=below(sum.slice(),BASS,rate);for(let i=0;i<length;i++)plain[i]-=bass[i];below(plain,TREBLE,rate);let last=-1,inside=false;
 for(let t=0;t<length;){
  const one=swing(t),voice=!!pitch[frame(t)];let m=Math.round(t);
  if(voice){
   // The first cut lies on the highest point. Every other one lies where the swing looks most like the one before, so that a room
   // or a noise cannot pull it aside.
   let best=-Infinity;const reach=one*(inside?.12:.5),half=Math.round(one*.5);
   for(let i=Math.max(last+1,Math.ceil(t-reach));i<=Math.min(length-1,Math.floor(t+reach));i++){
    let v=plain[i];if(inside){v=0;let own=0;for(let k=-half;k<=half;k+=2){const y=plain[i+k]??0;v+=y*(plain[last+k]??0);own+=y*y;}v/=Math.sqrt(own)+1e-9;v*=1-Math.abs(i-t)/one*.1;}
    if(v>best){best=v;m=i;}
   }
  }
  if(m<=last)m=last+1;if(m>=length)break;
  marks.push(m);inside=voice;last=m;t=m+one;
 }
 const out=channels.map(()=>new Float32Array(length)),weight=new Float32Array(length);let i=0,count=0;
 for(let t=marks[0];t<length;){
  if(++count%2000===0)yield t/length;
  while(i<marks.length-1&&Math.abs(marks[i+1]-t)<=Math.abs(marks[i]-t))i++;
  const m=marks[i],left=i?m-marks[i-1]:m+1,right=i<marks.length-1?marks[i+1]-m:length-m,to=Math.round(t);
  for(let k=Math.max(1-left,-to,-m);k<right&&to+k<length&&m+k<length;k++){const w=.5+.5*Math.cos(Math.PI*k/(k<0?left:right));weight[to+k]+=w;for(let c=0;c<out.length;c++)out[c][to+k]+=w*channels[c][m+k];}
  const f=frame(m),by=pitch[f]?move[f]:0;
  if(by){t+=swing(m)/2**(by/12);continue;}
  // Where nothing moves, the pieces go back to their own places, so noises between the notes stay exactly as they were.
  if(to===m&&i<marks.length-1){t=marks[i+1];continue;}
  const next=t+swing(m);let j=i+1;while(j<marks.length&&marks[j]<next-swing(m)/2)j++;
  t=j<marks.length&&Math.abs(marks[j]-next)<swing(m)/2&&!pitch[frame(marks[j])]?marks[j]:next;
 }
 for(let k=0;k<length;k++)if(weight[k]>.3)for(const o of out)o[k]/=weight[k];
 return out;
}
export function mono(channels){if(channels.length===1)return channels[0];const sum=new Float32Array(channels[0].length);for(const c of channels)for(let i=0;i<sum.length;i++)sum[i]+=c[i]/channels.length;return sum;}
