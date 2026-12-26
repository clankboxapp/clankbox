// Surprise me: one or two boxes of a bar change. The first beat stays, its kick above all, so it is still the same song.
// `rows` are {part,boxes}: what kind of drum it is, and which of its boxes are full. Gives [{row,box,on,velocity}].
const LIKES={ // How much each kind of drum likes the four places in a beat, and how loud it is there.
 kick:[[.6,.5,2.4,3],.8],snare:[[.2,2,1,2.6],.42],clap:[[.2,.6,1,1.6],.5],hat:[[1,3,3,3],.55],open:[[0,.2,3,.5],.6],other:[[.7,1.6,1.8,1.6],.6]
};
export const partOf=(type,name)=>{
 const s=(type+' '+name).toLowerCase();
 return /kick|808|\bbd\b/.test(s)?'kick':/snare|rim|\bsd\b/.test(s)?'snare':/clap|snap/.test(s)?'clap':/open|crash|ride/.test(s)?'open':/closed|hat|shaker/.test(s)?'hat':'other';
};
export function surprise(rows,beat,random=Math.random){
 const picks=[],about=1+(random()<.6?1:0),busy=new Map();
 const all=rows.flatMap(({part,boxes},row)=>{
  const [likes,velocity]=LIKES[part]??LIKES.other,full=boxes.filter(Boolean).length/Math.max(1,boxes.length);
  return boxes.map((on,box)=>{
   if(box<beat)return null;
   const place=likes[Math.floor(box%beat/beat*4)];
   // The fuller a row is, the sooner something goes. What stands on a beat of the kick or the snare rarely does.
   return on?{row,box,on:false,velocity:0,weight:full*(box%beat===0&&/kick|snare|clap/.test(part)?.3:1.6)}:{row,box,on:true,velocity,weight:place*(1-full)*(box>=boxes.length-beat?1.6:1)};
  }).filter(Boolean);
 });
 while(picks.length<about){
  // One goes at most, unless every box is full.
  const left=all.filter(q=>q.weight>0&&!picks.includes(q)),adds=left.filter(q=>q.on),open=adds.length&&picks.some(k=>!k.on)?adds:left,weigh=q=>q.weight*.35**(busy.get(q.row)??0),sum=open.reduce((n,q)=>n+weigh(q),0);
  if(!sum)break;
  let at=random()*sum;const next=open.find(q=>(at-=weigh(q))<0)??open.at(-1);picks.push(next);busy.set(next.row,(busy.get(next.row)??0)+1);
 }
 return picks.map(({row,box,on,velocity})=>({row,box,on,velocity}));
}
